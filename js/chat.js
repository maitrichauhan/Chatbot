/* ============================================================================
   Cogent: shelf behavior
   Open/close, focus management, message flow, and intent matching. Depends on
   window.COPART_KB (js/knowledge.js).
   ========================================================================== */

(function () {
  'use strict';

  const KB = window.COPART_KB;
  const LOOKUP = window.COPART_RETRIEVAL;

  /* Long knowledge base questions make unusable chips, and Vallejo says rewrite
     rather than truncate. These are not ours to rewrite, so the overlong ones
     simply do not become chips. */
  const CHIP_MAX = 46;

  /* Two entry points open the same shelf: the floating launcher, and "Chat now"
     in the Get support band. The floating one is primary: it owns the unread
     pip, and focus returns to whichever was actually used. */
  const launcher    = document.getElementById('chat-launcher');
  const launchers   = Array.prototype.slice.call(
    document.querySelectorAll('#chat-launcher, #chat-launcher-inline')
  );
  const shelf       = document.getElementById('chat-shelf');
  const scrim       = document.getElementById('chat-scrim');
  const closeBtn    = document.getElementById('chat-close');
  const endBtn      = document.getElementById('chat-end');
  const confirm     = document.getElementById('chat-confirm');
  const confirmCard = confirm.querySelector('.chat-confirm-card');
  const confirmNo   = document.getElementById('chat-confirm-cancel');
  const confirmYes  = document.getElementById('chat-confirm-end');
  const body        = document.getElementById('chat-body');
  const log         = document.getElementById('chat-log');
  const suggestions = document.getElementById('chat-suggestions');
  const empty       = document.getElementById('chat-empty');
  const emptyTitle  = document.getElementById('chat-empty-title');
  const emptyBody   = document.getElementById('chat-empty-body');
  const form        = document.getElementById('chat-form');
  const input       = document.getElementById('chat-input');
  const sendBtn     = document.getElementById('chat-send');
  const attachBtn   = document.getElementById('chat-attach');
  const daystamp    = document.getElementById('chat-daystamp');
  const shelfTitle  = document.getElementById('chat-shelf-title');
  const subtitle    = document.getElementById('chat-subtitle');
  const disclaimer  = document.getElementById('chat-disclaimer');
  const wrapActions = document.getElementById('chat-wrapup-actions');
  const footer      = shelf.querySelector('.shelf-footer');
  const shelfHead   = shelf.querySelector('.shelf-header');
  const avatar      = document.querySelector('.chat-avatar');

  const backdropRegions = [
    document.querySelector('.cp-header'),
    document.getElementById('main')
  ].filter(Boolean);

  /* The shelf's own three regions, inerted behind the end-chat confirmation. */
  const shelfPanes = Array.prototype.slice.call(
    shelf.querySelectorAll('.shelf-header, .shelf-body, .shelf-footer')
  );

  const STORAGE_KEY = 'copart-assistant-transcript';
  const MODE_KEY = 'copart-assistant-mode';
  const CHIPS_KEY = 'copart-assistant-chips';
  const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let isOpen = false;
  let lastFocused = null;
  let pendingReply = null;
  let queueHeartbeat = null;
  let confirmOpen = false;

  /* Modes: 'bot' is Cogent answering, 'queued' is waiting for an agent, and
     'agent' means a person is on the line. Escalation only ever moves bot -> queued -> agent,
     and ending the chat returns to bot. */
  let mode = 'bot';

  /* --- A message that arrives while the panel is closed ---------------------
     Closing the panel does not end a chat with a person: the transcript and the
     agent both survive it, so a member can walk away mid-conversation and the
     agent can still say something. Nothing carried that back to them until now.

     Three signals, and deliberately no fourth. A count on the launcher, because
     that is the only part of the shelf still on screen. A `(n)` on the tab title,
     which is how you reach someone who has switched tabs and is the honest
     alternative to the thing everyone reaches for instead. And a live region, for
     whom the first two are invisible.

     **No sound.** The member is on a help centre, not in a messaging app they
     live in, and an unannounced noise from a web page is the behaviour people
     complain about most. It would also play reliably rather than rarely: the
     browser's autoplay gate is a user gesture and they have already made several
     by chatting, so the usual accident of it being blocked would not save us.
     There is no `prefers-reduced-sound` to read either, so there is no way to
     honour someone who does not want it, which leaves off as the only default
     that cannot be wrong. If it is ever wanted it belongs behind a member setting
     that starts off and only fires while `document.hidden`, never at somebody
     sitting looking at the page. */
  let unread = 0;
  let awayTimer = 0;
  const pageTitle = document.title;
  const awayStatus = document.getElementById('chat-away-status');
  const unreadBadge = document.getElementById('chat-unread');
  const launchLabel = launcher.getAttribute('aria-label');

  function showUnread() {
    if (unreadBadge) {
      unreadBadge.textContent = String(unread);
      unreadBadge.hidden = false;
    }
    /* The count goes in the button's name as well as on its face. The badge is
       aria-hidden, so without this the only control on screen would announce
       itself as "Open Cogent" with nothing to say that anything had happened. */
    launcher.setAttribute('aria-label', launchLabel + ', ' + unread + ' new ' +
      (unread === 1 ? 'message' : 'messages'));
    /* Prefixed, not replaced: the tab still has to say which page it is. */
    document.title = '(' + unread + ') ' + pageTitle;
    if (awayStatus) {
      awayStatus.textContent = KB.ESCALATION.agent.name + ' sent a message. ' +
        'Open Cogent to read it.';
    }
  }

  function clearUnread() {
    unread = 0;
    window.clearTimeout(awayTimer);
    if (unreadBadge) {
      unreadBadge.hidden = true;
      unreadBadge.textContent = '';
    }
    launcher.setAttribute('aria-label', launchLabel);
    /* The attract dot is a different state and clears on its own terms. */
    launcher.removeAttribute('data-unread');
    document.title = pageTitle;
    if (awayStatus) awayStatus.textContent = '';
  }

  /* Scheduled on close, cancelled on open. The delay is short so the state can
     actually be seen in a demo; a real one would be the agent's own typing. */
  function scheduleAwayMessage() {
    window.clearTimeout(awayTimer);
    awayTimer = window.setTimeout(function () {
      if (isOpen || mode !== 'agent') return;
      addMessage('agent', KB.ESCALATION.awayReply);
      unread += 1;
      showUnread();
    }, 6000);
  }
  let missStreak = 0;
  let replyIndex = 0;

  /* Which status Cogent last asked for a lot number about, so the reply answers
     the question the member actually posed rather than dumping both. */
  let pendingLookup = null;

  /* Interval that advances the thinking label while a reply composes. */
  let thinkingTimer = null;

  /* Two forms. A non-modal popup on desktop, a modal sheet below 600px. The
     expanded Shelf panel is gone: see the note in chat-shelf.css. */

  /* The sheet is modal whatever the desktop form says. */
  const sheetForm = window.matchMedia('(max-width: 599px)');

  function isModal() {
    return sheetForm.matches;
  }

  /* --- Time ---------------------------------------------------------------- */

  /* 12-hour clock with a timezone, per the Vallejo writing guide. */
  const timeFormat = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  });

  function stampNow() {
    return timeFormat.format(new Date());
  }

  function dayLabel() {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date());
  }

  /* --- Transcript state ---------------------------------------------------- */

  /* Each entry: { role: 'bot' | 'member' | 'agent', html, time }. The current
     chips are persisted alongside it, under CHIPS_KEY. */
  let transcript = [];

  function loadTranscript() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function saveTranscript() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(transcript));
    } catch (err) {
      /* Storage is a convenience: a full or blocked store must not break chat. */
    }
  }

  /* --- Rendering ----------------------------------------------------------- */

  function renderMessage(entry) {
    const li = document.createElement('li');
    li.className = 'chat-msg chat-msg-' + entry.role;

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.innerHTML = entry.html;
    li.appendChild(bubble);

    if (Array.isArray(entry.links) && entry.links.length) {
      const list = document.createElement('ul');
      list.className = 'chat-links';
      entry.links.forEach(function (link) {
        const item = document.createElement('li');
        const anchor = document.createElement('a');
        anchor.className = 'chat-link';
        anchor.href = link.href;
        anchor.textContent = link.label;
        item.appendChild(anchor);
        list.appendChild(item);
      });
      bubble.appendChild(list);
    }

    /* Only the time shows. Bubble shape and side carry the speaker visually, but
       neither reaches a screen reader, so the name goes in as hidden text. */
    const meta = document.createElement('p');
    meta.className = 'chat-meta';
    const who = document.createElement('span');
    who.className = 'sr-only';
    who.textContent = entry.role === 'member' ? 'You, '
      : entry.role === 'agent' ? KB.ESCALATION.agent.name + ', '
      : 'Cogent, ';
    meta.appendChild(who);
    meta.appendChild(document.createTextNode(entry.time));

    /* Cogent's turns carry a thumb pair beside the stamp. Only Cogent's: a
       person's replies are rated once at the end by the survey, and putting a
       thumb on Maya's lines would ask the member to grade someone while they are
       still in the room. The member's own turns have nothing to rate. */
    if (entry.role === 'bot') meta.appendChild(ratingControls(li));

    li.appendChild(meta);

    log.appendChild(li);
    return li;
  }

  /* One vote per answer, and the two are exclusive: pressing the other side
     switches, pressing the same side again withdraws. aria-pressed carries the
     state, which is what a toggle is, rather than aria-checked, which would
     claim these are a radio group across the whole transcript.
     The vote goes to console.info and nowhere else. There is no backend: see the
     note in CLAUDE.md. */
  /* The thank-you belongs to the current rating rather than to the transcript,
     so it can be taken back. It used to be appended once per session and left
     there, which meant voting up and then switching to down left a thank-you
     sitting above a card asking what went wrong. */
  let thanksNote = null;

  function clearThanks() {
    if (thanksNote) thanksNote.remove();
    thanksNote = null;
  }

  function showThanks() {
    clearThanks();
    thanksNote = addNote(KB.RATING.thanks);
  }

  function ratingControls(li) {
    const wrap = document.createElement('span');
    wrap.className = 'chat-rate';

    [['up', KB.RATING.up, '#icon-thumb-up'],
     ['down', KB.RATING.down, '#icon-thumb-down']
    ].forEach(function (spec) {
      const btn = document.createElement('button');
      btn.className = 'icon-btn chat-rate-btn';
      btn.type = 'button';
      btn.dataset.vote = spec[0];
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', spec[1]);
      /* Vallejo's Tooltip rather than the title attribute: title renders the
         browser's own chrome, on the browser's own delay, in a style the system
         has no say over. aria-hidden because aria-label already carries the same
         words, and a screen reader should not hear the name twice. */
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<use href="' + spec[2] + '"></use></svg>' +
        '<span class="tooltip tooltip-top chat-rate-tip" aria-hidden="true">' +
        spec[1] + '</span>';
      btn.addEventListener('click', function () {
        const wasOn = btn.getAttribute('aria-pressed') === 'true';
        /* The icon stays an outline in both states. What changes is the ground:
           a tinted disc behind it, which is how Gemini marks the chosen thumb.
           Filling the glyph was the other option and it loses at 16px, where a
           solid thumb-down and a solid thumb-up are one blob apiece and the
           direction stops reading. A disc says "this one" without touching the
           shape that carries the meaning. */
        clearReasons();
        clearThanks();
        Array.prototype.forEach.call(wrap.children, function (sibling) {
          sibling.setAttribute('aria-pressed', 'false');
          sibling.classList.remove('is-voted');
        });
        if (!wasOn) {
          btn.setAttribute('aria-pressed', 'true');
          btn.classList.add('is-voted');
          if (window.console && console.info) {
            console.info('[Cogent] answer rated', spec[0]);
          }
          /* Up thanks and stops. Down thanks nobody yet: it asks what went
             wrong, and the thank-you waits until the member has answered that.
             Saying it the moment the thumb goes down closes a question that is
             still open on screen. */
          if (spec[0] === 'down') {
            /* And the suggestion row goes, for good on this answer. The reasons
               card already hides it while it is open, by a CSS rule off the
               card's presence, but the row came straight back when the card
               closed: a member who has just said the answer was wrong was handed
               three more things to ask, under a "Thanks for the feedback".
               Cleared on the thumb rather than in `submitReason`, so it covers
               the member who closes the card without picking a reason. The thumb
               is the feedback; the reason is only the detail.
               Not restored if the vote is taken back, and it does not need to be:
               the next answer sets its own chips, and an empty row is not wrong. */
            setSuggestions(null);
            showReasons(li);
          } else showThanks();
        }
      });
      wrap.appendChild(btn);
    });

    return wrap;
  }

  /* The reasons card, under the answer it is about. One at a time: a second
     thumbs-down elsewhere in the transcript closes the first, because two open
     questions about two different answers is a form, not a reaction.
     Built from Vallejo's Chip and the same white-with-a-hairline card the
     escalation offer uses, since both interrupt a live transcript. */
  function clearReasons() {
    const open = document.getElementById('chat-rate-reasons');
    if (open) open.remove();
  }

  function showReasons(afterRow) {
    clearReasons();
    const R = KB.RATING.reasons;

    const card = document.createElement('li');
    card.className = 'chat-rate-reasons';
    card.id = 'chat-rate-reasons';

    const head = document.createElement('div');
    head.className = 'chat-rate-reasons-head';

    const titles = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'chat-rate-reasons-title';
    title.textContent = R.title;
    const body = document.createElement('p');
    body.className = 'chat-rate-reasons-body';
    body.textContent = R.body;
    titles.appendChild(title);
    titles.appendChild(body);

    const close = document.createElement('button');
    close.className = 'icon-btn icon-btn-close';
    close.type = 'button';
    close.setAttribute('aria-label', R.close);
    close.title = R.close;
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<use href="#icon-close"></use></svg>';
    /* Closing keeps the vote. The member said the answer was bad; declining to
       say why does not withdraw that. */
    close.addEventListener('click', clearReasons);

    head.appendChild(titles);
    head.appendChild(close);

    const row = document.createElement('div');
    row.className = 'chat-rate-reasons-chips';

    /* The free-text field, built up front and revealed by "Other". Kept in the
       card rather than appended on demand so the chip that owns it can toggle
       one element instead of creating and destroying one. */
    const other = document.createElement('div');
    other.className = 'chat-rate-other';
    other.hidden = true;

    const field = document.createElement('input');
    field.className = 'input input-sm chat-rate-other-input';
    field.type = 'text';
    field.maxLength = 200;
    field.placeholder = R.otherPlaceholder;
    field.setAttribute('aria-label', R.otherPlaceholder);

    /* Disabled until something is typed. "Other" names no reason on its own, so
       submitting it empty files a thumbs-down that says only "not one of the
       three", which is what the card was opened to avoid. */
    const send = document.createElement('button');
    send.className = 'btn btn-primary btn-sm';
    send.type = 'button';
    send.textContent = R.otherSubmit;
    send.disabled = true;

    field.addEventListener('input', function () {
      send.disabled = !field.value.trim();
    });

    other.appendChild(field);
    other.appendChild(send);

    function submitReason(label, note) {
      if (window.console && console.info) {
        console.info('[Cogent] answer rated down', note ? label + ': ' + note : label);
      }
      clearReasons();
      showThanks();
    }

    R.options.forEach(function (label) {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.type = 'button';
      chip.textContent = label;
      chip.addEventListener('click', function () {
        /* Every other reason is complete on its own, so picking one answers the
           question and closes the card. "Other" is the exception: it names no
           reason, so it stays selected and hands over to the field. */
        if (label !== R.otherLabel) {
          submitReason(label);
          return;
        }
        const wasOn = chip.getAttribute('aria-pressed') === 'true';
        chip.setAttribute('aria-pressed', wasOn ? 'false' : 'true');
        chip.classList.toggle('is-picked', !wasOn);
        other.hidden = wasOn;
        if (!wasOn) field.focus();
      });
      if (label === R.otherLabel) chip.setAttribute('aria-pressed', 'false');
      row.appendChild(chip);
    });

    send.addEventListener('click', function () {
      submitReason(R.otherLabel, field.value.trim());
    });
    /* Enter is what a member reaches for in a one-line field, and it is held to
       the same rule as the button beside it. */
    field.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!field.value.trim()) return;
      submitReason(R.otherLabel, field.value.trim());
    });

    card.appendChild(head);
    card.appendChild(row);
    card.appendChild(other);
    afterRow.insertAdjacentElement('afterend', card);
    scrollToLatest();
  }

  /* Returns the rendered row, so a caller that has something to hang inside the
     turn it just added can do so without going looking for it in the log. */
  function addMessage(role, html, links) {
    const entry = { role: role, html: html, time: stampNow(), links: links || null };
    transcript.push(entry);
    saveTranscript();
    const li = renderMessage(entry);
    setEmpty(false);
    scrollToLatest();
    return li;
  }

  /* The blank conversation sits on the gray canvas; the body flips to white the
     moment there is a transcript to read. */
  function setEmpty(isEmpty) {
    body.classList.toggle('is-empty', isEmpty);
    empty.hidden = !isEmpty;
    daystamp.hidden = isEmpty;
  }

  /* Both waits are labelled, and the label is the difference. Cogent narrates
     the work, because a machine pause is a lookup the member cannot see and the
     phase says which one. A person has only one thing to report, so Maya's line
     is "Maya is typing" and stays there: she is composing a sentence, not
     fetching an account, and a human turn that claimed to be "Checking records"
     would be the bot wearing her name. Naming her in the line itself means a
     member reading the transcript rather than the header still knows who it is.
     The dots run under both. They are the only evidence someone is still there,
     which matters more for the person, whose delay is unpredictable, than for
     Cogent, whose reply is quick and certain.
     One visible label carries the whole line for the agent, exposed rather than
     aria-hidden: it already names her, so role="status" reads "Maya is typing"
     once and the separate screen-reader line the row used to carry is gone. */
  function showTyping(role) {
    /* Clear any row still standing. A member can send again before the last
       reply lands, and respond() cancels the pending turn but used to leave its
       indicator behind: two nodes then shared id="chat-typing", and hideTyping's
       getElementById only ever removed the first, so the other stayed in the
       transcript for the rest of the session. */
    hideTyping();

    const isAgent = role === 'agent';
    const li = document.createElement('li');
    li.className = 'chat-msg chat-msg-' + (isAgent ? 'agent' : 'bot') + ' chat-typing';
    li.id = 'chat-typing';
    li.innerHTML =
      '<div class="chat-bubble">' +
      (isAgent
        ? '<span class="chat-typing-label">' +
            KB.ESCALATION.typing(KB.ESCALATION.agent.name) + '</span>'
        : '<span class="chat-typing-label">' + KB.THINKING[0] + '</span>') +
      '<span class="chat-typing-dot"></span>' +
      '<span class="chat-typing-dot"></span>' +
      '<span class="chat-typing-dot"></span>' +
      '</div>';
    li.setAttribute('role', 'status');
    log.appendChild(li);
    scrollToLatest();

    window.clearInterval(thinkingTimer);
    if (isAgent) return;

    /* Walk the phases while the reply composes. A short answer lands on the
       first one and never advances, which is correct: it did not take longer. */
    const label = li.querySelector('.chat-typing-label');
    let phase = 0;
    thinkingTimer = window.setInterval(function () {
      phase += 1;
      if (phase >= KB.THINKING.length) {
        window.clearInterval(thinkingTimer);
        return;
      }
      label.textContent = KB.THINKING[phase];
    }, 450);
  }

  function hideTyping() {
    window.clearInterval(thinkingTimer);
    const el = document.getElementById('chat-typing');
    if (el) el.remove();
  }

  /* Two frames: the first lets the appended node lay out, the second scrolls
     against the settled height. Easing lives in CSS (scroll-behavior), because a
     scrollTo({behavior:'smooth'}) animation started while the typing indicator
     is being swapped out targets a height that no longer exists and stops short. */
  function scrollToLatest() {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        body.scrollTop = body.scrollHeight;
        updateScrollState();
      });
    });
  }

  /* Vallejo's .shelf-scrolled boolean: reveals the hairline under the header
     and above the footer once the body has content to scroll. */
  function updateScrollState() {
    const overflows = body.scrollHeight - body.clientHeight > 1;
    shelf.classList.toggle('shelf-scrolled', overflows);
  }

  /* --- Suggestion chips ---------------------------------------------------- */

  /* Three at a time, whatever the source offers. Five starter prompts wrapped
     onto four rows in the 400px popup, which stops being a row of suggestions
     and starts being a menu the member has to read before they can type. Three
     fits two rows at the widest, and a suggestion the member has to scan past
     is not helping them ask their question.
     Capped here rather than at each source, so the greeting, the fallbacks and
     the knowledge base chips are all held to it without any of them having to
     remember. */
  const CHIP_LIMIT = 3;

  /* Five cards in the strip, however many lots the knowledge base holds. The
     sentence above them calls these the recent ones, and a strip that keeps
     going stops being "your most recent" and starts being inventory: the
     "View more lots" link is the way into that. Capped here rather than by the
     length of `LOTS`, so the copy's promise is enforced by the thing that draws
     the cards and not by whoever last edited the data. */
  const LOT_LIMIT = 5;

  function setSuggestions(labels) {
    suggestions.textContent = '';
    suggestions.classList.remove('chat-actions');

    /* Deduped before capping, not after, or a repeat eats one of the three
       slots. Eleven question strings in the knowledge base sit on more than one
       entry ("Can a Pre-bid be retracted?" is on two), so retrieval can return
       two distinct entries whose chips read identically. Same choke point as the
       cap, for the same reason: no source has to remember. */
    const shown = labels
      ? labels.filter(function (label, i) { return labels.indexOf(label) === i; })
              .slice(0, CHIP_LIMIT)
      : labels;

    /* Saved with the transcript. Reload used to re-derive these by matching the
       last bot turn against every intent body, which fails for any generated
       answer (a lot status is not a fixed string) and fell through to the
       fallback chips, putting the handoff under an answered question. */
    try {
      sessionStorage.setItem(CHIPS_KEY, JSON.stringify(shown || []));
    } catch (err) {
      /* Storage is a convenience: see saveTranscript. */
    }

    if (!shown || !shown.length) {
      suggestions.hidden = true;
      return;
    }

    shown.forEach(function (label) {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.type = 'button';
      chip.textContent = label;
      chip.addEventListener('click', function () {
        submitMessage(label, true);
      });
      suggestions.appendChild(chip);
    });

    suggestions.hidden = false;
  }

  /* --- Intent matching ----------------------------------------------------- */

  function normalize(text) {
    return text
      .toLowerCase()
      .replace(/[’']/g, '’')
      .replace(/[^a-z0-9’\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const WEIGHT = { phrases: 6, strong: 4, terms: 2 };

  function scoreIntent(intent, text, tokens) {
    let score = 0;

    (intent.phrases || []).forEach(function (phrase) {
      if (text.indexOf(normalize(phrase)) !== -1) score += WEIGHT.phrases;
    });

    ['strong', 'terms'].forEach(function (tier) {
      (intent[tier] || []).forEach(function (term) {
        if (tokens.indexOf(normalize(term)) !== -1) score += WEIGHT[tier];
      });
    });

    return score;
  }

  function match(message) {
    const text = normalize(message);
    const tokens = text.split(' ');

    let best = null;
    let bestScore = 0;

    KB.INTENTS.forEach(function (intent) {
      const score = scoreIntent(intent, text, tokens);
      if (score > bestScore) {
        bestScore = score;
        best = intent;
      }
    });

    /* Two weak token hits are not an answer, fall back rather than guess. */
    return bestScore >= 2 ? best : null;
  }

  /* --- Conversation flow --------------------------------------------------- */

  /* Chips that do something rather than say something. Keyed by label, and only
     honoured when the click came from a chip, typing the same words is a
     message, and echoing it is what the member expects to see.
     "End chat" used to live here. It is a session control rather than a thing to
     say, and every other chip in that row is a sentence the member could utter,
     so it moved to the header. */
  function chipAction(label) {
    const E = KB.ESCALATION;
    if (label === E.offlineChips[0]) return keepAsking;
    return null;
  }

  function keepAsking() {
    mode = 'bot';
    missStreak = 0;
    setSuggestions(KB.GREETING.chips);
  }

  function submitMessage(raw, fromChip) {
    const message = String(raw || '').trim();
    if (!message) return;

    /* Typing past an unanswered offer is an answer to it: they chose neither.
       Not while queued, though: the composer stays live during the wait on
       purpose, and a question asked while waiting must not silently cancel the
       request the member is waiting on. Only the cancel button does that. */
    if (mode !== 'queued') clearEscalate();

    /* The lot strip is deliberately *not* cleared here, where the escalation
       offer is. The offer is a question, so typing past it answers it and it
       goes. The strip stopped being a question when the cards started carrying
       the status instead of waiting to be pressed for it, and an answer stays
       in the transcript the way every other answer does: a member who asked
       about their title, then about payment, can scroll back to the first strip
       and it is still there, statuses and all. Clearing it was the last thing
       left over from when it was a picker.
       That means several strips can be on screen at once, which is why the
       block carries no id (see `renderLotPicker`). */

    /* An action chip performs its action instead of posting as a turn, "End
       chat" is not something the member said. */
    const action = fromChip && chipAction(message);
    if (action) {
      setSuggestions(null);
      resetComposer();
      action();
      return;
    }

    addMessage('member', escapeToParagraph(message));
    setSuggestions(null);
    resetComposer();
    reply(message);
  }

  /* A short pause reads as considered rather than canned. */
  function thinkingDelay(message) {
    return reducedMotion.matches ? 0 : 420 + Math.min(message.length * 12, 480);
  }

  /* A person is slower than a lookup, and the gap is most of what sells the
     handoff: Cogent answering in 600ms and Maya answering in 600ms are the same
     entity with two names on it. So the agent's wait is built from what a person
     actually does, reading the question and then typing an answer, and scales
     with the reply they are typing rather than with the message they were sent.
     Compressed, not literal. Real typing is nearer 3 characters a second, which
     would put a one-line reply past fifteen seconds: true to life and useless to
     sit through. This lands between about 1.5 and 4 seconds, long enough to feel
     like someone at a keyboard and short enough to demo.
     Reduced motion still skips the wait, matching thinkingDelay: the setting is
     about movement, and the dots are the movement. */
  function agentDelay(message, answer) {
    if (reducedMotion.matches) return 0;
    const reading = Math.min(message.length * 8, 500);
    const typing  = Math.min(answer.length * 30, 2800);
    return 1200 + reading + typing;
  }

  /* Runs a turn as `role` after a typing pause. */
  function respond(role, delay, build) {
    window.clearTimeout(pendingReply);
    showTyping(role);
    pendingReply = window.setTimeout(function () {
      hideTyping();
      build(role);
    }, delay);
  }

  function reply(message) {
    /* A person is on the line, Cogent stays out of the way. */
    if (mode === 'agent') {
      const line = KB.ESCALATION.replies[replyIndex % KB.ESCALATION.replies.length];
      replyIndex += 1;
      respond('agent', agentDelay(message, line), function (role) {
        addMessage(role, line);
      });
      return;
    }

    /* A bare lot number is an answer to Cogent's own question, so it is checked
       before intent matching. Digits alone score nothing against any intent and
       would otherwise land in the generic miss. */
    const lot = message.match(KB.LOT_NUMBER.pattern);
    if (lot) {
      const want = pendingLookup;
      pendingLookup = null;
      answerLotNumber(lot[1].replace(/[\s-]/g, ''), want, message);
      return;
    }

    const intent = match(message);

    /* Explicitly asked for a person, offer the handoff, don't answer. */
    if (intent && intent.escalate) {
      missStreak = 0;
      respond('bot', thinkingDelay(message), function () {
        offerAgent(null);
      });
      return;
    }

    if (intent) {
      missStreak = 0;

      /* A lot number named in the same breath as the question, "what is the title
         status of lot#1234565", answers that one lot rather than putting up the
         whole strip of recent ones: the member has already said which lot they
         mean. Gated on `cards`, so only the two intents that draw lots read a
         number out of the question. Bid eligibility wants a number too but carries
         no status card, and every other intent has no business reading stray
         digits as a lot. */
      if (intent.cards) {
        const named = KB.LOT_NUMBER.find(message);
        if (named) {
          answerLotNumber(named, intent.lookup, message);
          return;
        }
      }

      /* Off the intent, not off its id. Four intents cannot answer without a lot
         number now and they want the number read four different ways, so which
         one it is belongs in the data beside the phrases that trigger it rather
         than in a ternary chain here. */
      pendingLookup = intent.lookup || null;

      respond('bot', thinkingDelay(message), function (role) {
        const turn = addMessage(role, intent.body, intent.links);
        setSuggestions(intent.chips);
        /* `cards`, not `pendingLookup`. The three status intents put the strip up;
           bid eligibility wants a lot number and no strip, since the five cards
           are lots already won and the one it is being asked about is not among
           them.
           `order()` before the slice, not after: payment runs highest owed first,
           and sorting a list that has already been cut to five would be ordering
           the wrong five the moment `LOTS` grows. */
        if (intent.cards) {
          const shown = KB.LOT_PICKER.order(KB.LOTS, pendingLookup).slice(0, LOT_LIMIT);
          renderLotPicker(shown, pendingLookup, turn, false);
        }
      });
      return;
    }

    /* Nothing in the control set, so ask the knowledge base. */
    const found = LOOKUP && LOOKUP.answer(message);
    if (found) {
      missStreak = 0;
      pendingLookup = null;
      respond('bot', thinkingDelay(message), function (role) {
        addMessage(role, found.entry.html);
        setSuggestions(found.related
          .map(function (e) { return e.question; })
          .filter(function (q) { return q.length <= CHIP_MAX; }));
      });
      return;
    }

    /* Missed. The first miss offers topics; a second in a row leads with the
       handoff rather than making the member ask for it. */
    missStreak += 1;
    const miss = missStreak >= 2 ? KB.FALLBACK_REPEAT : KB.FALLBACK;

    respond('bot', thinkingDelay(message), function (role) {
      if (miss.escalate) {
        offerAgent(miss.body);
      } else {
        addMessage(role, miss.body, miss.links);
        setSuggestions(miss.chips);
      }
    });
  }

  /* --- Live agent handoff --------------------------------------------------- */

  /* Demo switch: the hours gate is off, so the handoff always offers. A stake-
     holder opening the link at 9pm should see the escalation flow, not the
     closed message, and the closed path is the one thing a demo cannot show on
     request because it depends on the clock.
     Nothing else was removed. `hours`, `hoursLabel` and the offline copy all
     stay in knowledge.js, and the check below still works: flip this to false
     and the gate is back, no other edit needed.
     Turn it back on before this is anything but a demo. Offering a person
     outside the hours a person exists is a promise the product cannot keep. */
  const IGNORE_SUPPORT_HOURS = true;

  /* True inside member support hours, read in the support team's own timezone
     so it does not drift with the member's clock. */
  function agentAvailable() {
    if (IGNORE_SUPPORT_HOURS) return true;

    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: KB.ESCALATION.timeZone,
      weekday: 'short',
      hour: 'numeric',
      hour12: false
    }).formatToParts(new Date());

    const dayNames = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const day = dayNames[parts.find(function (p) { return p.type === 'weekday'; }).value];
    const hour = Number(parts.find(function (p) { return p.type === 'hour'; }).value) % 24;

    const window_ = KB.ESCALATION.hours[day];
    return Boolean(window_) && hour >= window_[0] && hour < window_[1];
  }

  /* The offer: never connect without asking, so a member who only wanted the
     phone number is not dropped into a queue. The wait comes with the offer:
     a choice between waiting and reading an article isn't one you can make
     without knowing what waiting costs. */
  function offerAgent(body) {
    if (!agentAvailable()) {
      addMessage('bot', KB.ESCALATION.offline, KB.ESCALATION.offlineLinks);
      setSuggestions(KB.ESCALATION.offlineChips);
      return;
    }

    /* An explanation only when there is something to explain, which is the
       repeat-miss path. Asking for a person needs no reply saying an agent can
       help: the connecting card says that. */
    if (body) addMessage('bot', body);

    connectAgent();
  }

  /* The queue, rendered in the transcript rather than as a turn: what is
     happening, the wait and a way out, centred, with no timestamp. It is not
     something anyone said, so stamping it invites the member to read it as
     another message.

     There used to be a decision before it, the same card offering "Cancel" and
     "Wait" first and retitling itself in place once Wait was pressed. The
     designer cut that step: a member who asked for a person has already
     decided, so the card opens on "Connecting you to a live agent", and the
     cancel is the back-out the offer's first button used to be.
     `role="status"` is set on an empty node that is in the document before any
     content goes in: a live region filled before it is attached is never
     announced. */
  function renderQueue() {
    clearEscalate();

    const block = document.createElement('li');
    block.className = 'chat-escalate is-waiting';
    block.id = 'chat-escalate';
    block.setAttribute('role', 'status');
    log.appendChild(block);

    /* Text first, dots after it: the wave trails the words rather than leading
       them, so "Connecting you to a live agent" reads before the movement it is
       waiting on, the way the typing indicator sits after the speaker. */
    const title = document.createElement('p');
    title.className = 'chat-escalate-title';
    title.id = 'chat-escalate-title';
    const dots = document.createElement('span');
    dots.className = 'chat-escalate-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.innerHTML = '<span></span><span></span><span></span>';
    title.appendChild(document.createTextNode(KB.ESCALATION.connecting));
    title.appendChild(dots);

    const wait = document.createElement('p');
    wait.className = 'chat-escalate-wait';
    wait.id = 'chat-escalate-wait';
    wait.textContent = KB.ESCALATION.waitLabel;

    const row = document.createElement('div');
    row.className = 'chat-escalate-actions';
    row.id = 'chat-escalate-actions';

    /* A wait you cannot leave is a trap, so it keeps a cancel, and the composer
       stays live, because a member waiting on a live agent may still want
       Cogent to answer something else in the meantime. */
    const cancel = document.createElement('button');
    cancel.className = 'btn btn-secondary btn-sm';
    cancel.type = 'button';
    cancel.dataset.action = 'cancel';
    cancel.textContent = KB.ESCALATION.cancelLabel;
    cancel.addEventListener('click', cancelQueue);
    row.appendChild(cancel);

    block.appendChild(title);
    block.appendChild(wait);
    block.appendChild(row);
    setEmpty(false);
    scrollToLatest();
  }

  function clearEscalate() {
    const block = document.getElementById('chat-escalate');
    if (block) block.remove();
  }

  /* --- Lot list ---------------------------------------------------------------
     "Which lot?" answered without asking. Shown under the title and transport
     answers, which are the only two intents that need a lot number before they
     can say anything useful, so the status each row shows is always the one the
     member asked about: title statuses under a title question, transport under a
     transport one.
     It was a picker: three buttons, press one, get the status back as a new turn.
     Putting the status on the row deleted the reason to press it. The member asked
     where their car is, and all three answers are now on screen at once, which is
     a round trip and a bubble cheaper than pressing to be told one of them.
     What the press used to add has gone with it, in two directions. The
     explanation moved into the ⓘ beside each status, which is why the transport
     statuses grew notes they never had. The yard and its hours moved into a panel
     behind the location, on the same `visit` rule the sentence used. The
     per-lot "View details" link is the one thing genuinely dropped: the link at
     the foot of the list covers it, one level coarser.
     So nothing here is pressable except the two things that open a panel. No
     radio, no selected state, no hover border on the row: it is a record, and
     drawing it as a target promises something that no longer happens.
     ------------------------------------------------------------------------- */

  /* `host` is the bot turn the strip belongs to. It goes inside that turn, ahead
     of the stamp, so the timestamp and thumbs close the whole turn instead of
     splitting the sentence from the cards that finish it. The stamp and thumbs
     rate the answer, and the cards are part of the answer, so the one must sit
     under the other.
     That used to be an argument about outliving: the rows went the moment one
     was pressed and the stamp had to survive them. They no longer go at all, so
     it is now the simpler claim, that this is one turn. */
  /* `items` is the list of lots to draw and `single` says which of two answers
     this is. The strip under a title or transport question passes all five recent
     lots; a lot number the member typed passes the one lot it names, drawn full
     width with no "view all lots" foot, since a single named lot is not the strip
     of recent ones and does not stand in for it. Same card either way, built by
     the same loop, so the two cannot drift apart. */
  function renderLotPicker(items, want, host, single) {
    /* A div, not an li: this nests inside the message row rather than sitting
       beside it in the log, and only list items belong in an <ol>.
       No id on it. There used to be one, `chat-lots`, and it was how the
       previous strip was found and removed; now that strips persist there can
       be several in the log at once and an id would be duplicated across all of
       them. Everything that styles or finds a strip keys off the class. */
    const block = document.createElement('div');
    block.className = single ? 'chat-lots chat-lots--single' : 'chat-lots';

    /* A real list, and now a horizontal one. The cards stopped being controls
       the moment they started carrying the status, so a <ul> of <li> says what
       they are and nothing draws a target. The label names the set, so a screen
       reader landing on the last card knows what it is in the middle of.
       Five cards side by side rather than five rows down: the strip is one
       gesture the member already knows, and it costs the thing the vertical list
       was for, which was every status on screen at once. Roughly one and a half
       cards are visible in a 400px panel. That is the trade the reference makes,
       and the clipped card at the panel edge is what says there are more. */
    const group = document.createElement('ul');
    group.className = 'chat-lots-group';
    group.setAttribute('aria-label', single
      ? KB.LOT_PICKER.oneLegend(items[0].lot)
      : KB.LOT_PICKER.legend);

    items.forEach(function (item) {
      /* Resolved through the knowledge base, never here, so the card and the
         answer to the same number typed in cannot disagree.
         The band leads with the title status when no question fixes which one it
         is (a bare number answers both in the text below), and with the asked-for
         status when a title, transport or payment question set `want`.
         `want` goes through untouched: defaulting an unset one to title is
         `statusFor`'s job, and it used to be done here as well. A second copy of
         that decision is precisely the drift the resolver exists to prevent, and
         with three axes the copy here would have had to name every one of them to
         keep working. */
      const status = KB.LOT_PICKER.statusFor(item.lot, want);
      const yard = KB.LOT_PICKER.yardFor(item.lot);

      const card = document.createElement('li');
      card.className = 'chat-lot';

      /* The vehicle, then everything else identifying the lot on one line under
         it. This was three lines: number, then vehicle, then yard behind a pin.
         The design promotes the vehicle to the card's title and folds the number
         and the yard into one quiet line beneath, which is the order the strip is
         read in anyway. Five cards are told apart by the vehicle; the number is
         what a member checks once they have found the one they meant. */
      const head = document.createElement('span');
      head.className = 'chat-lot-head';

      /* The title now, so it takes the weight and the ink of one: semibold on
         primary, where it was regular on secondary while it sat second. */
      const vehicle = document.createElement('span');
      vehicle.className = 'chat-lot-vehicle';

      /* "Lot 84330933 · TX-Dallas", in tertiary ink, and no pin.
         The pin went with the yard's own line. It existed because the yard name
         sat under the model name in the same ink at the same size and read as a
         third line of it; with the number beside it and the title above it in a
         heavier weight, there is nothing left for it to be mistaken for.
         `lotPrefix` spells the word out where it was "Lot #". The hash was
         shown-not-spoken, needing an aria-hidden span and an sr-only "Lot " so a
         screen reader would not say "number sign". Spelled out it is simply read,
         and the three nodes collapse into one. */
      const meta = document.createElement('span');
      meta.className = 'chat-lot-meta';

      /* The vehicle is the title, and the number and yard fold into one quiet line
         beneath it. Every card names a vehicle: a won lot from its own row, a lot
         number the member typed in from the same hash its status and yard come
         from (see `vehicleFor`). So the card is the same three-part shape whether
         the lot is one of the five or one the member went looking for. */
      vehicle.textContent = item.vehicle;
      meta.textContent = KB.LOT_PICKER.lotPrefix + item.lot +
        KB.LOT_PICKER.metaSeparator + yard.name;

      head.appendChild(vehicle);
      head.appendChild(meta);

      /* The vehicle's photo. Empty alt because the title under it already names
         the car, and a screen reader hearing it twice per card in a strip of five
         is noise. Lazy, since all but the first two cards start off screen. */
      const photo = document.createElement('img');
      photo.className = 'chat-lot-photo';
      photo.src = KB.LOT_PICKER.photoFor(item.lot);
      photo.alt = '';
      photo.loading = 'lazy';
      photo.decoding = 'async';
      photo.width = 480;
      photo.height = 320;

      /* The answer, and now also the way in. A band across the foot of the card
         carrying the status label, a chevron beside it, and whatever qualifies the
         status on the line below. The chevron, not the external-link glyph the band
         used to carry: the band opens the lot's details in the same portal, so the
         mark that reads "there is more of this to see" fits it better than one that
         promises leaving the site, and the shelf's links are inert besides.
         It replaced a gray band plus a full-width "View" button under it. One
         target instead of two elements: the band was already the thing a member
         reads the card for, so making it the thing they press removes a control
         without removing an action, and the card goes back to three parts.
         Tinted with --interactive-selected-wash rather than the canvas gray it
         used to carry. In this shelf blue means "you can act on this", which is
         what the band now is; gray said "here is a fact" and the fact is now a
         link. It is still the one tint on the card.
         An anchor, not a button: it goes somewhere, and the shelf's rule is that a
         link keeps its href for semantics and focus while chat.js swallows the
         click. Its accessible name carries the lot number, since five bands all
         reading "Transporter scheduled" name nothing.
         Two lines and not one wrapping run. Every label in both lists holds a line
         on its own, and the qualifier under it is a fact standing on its own
         rather than the tail of a sentence. `whenLine()` rewrites it for that
         position, since the stored form is written to run on from the label in a
         sentence. */
      const state = document.createElement('a');
      state.className = 'chat-lot-status';
      state.href = KB.LOT_PICKER.detailsHref;

      /* The label and the glyph share a line, the glyph pushed to the far edge of
         the band. Not against the last word: the labels differ in length across
         five cards and a mark that moved with each one would read as five
         different affordances. */
      const line = document.createElement('span');
      line.className = 'chat-lot-line';

      const label = document.createElement('span');
      label.className = 'chat-lot-state';
      label.textContent = status.label;
      line.appendChild(label);

      line.insertAdjacentHTML('beforeend',
        '<svg viewBox="0 0 16 16" aria-hidden="true"><use href="#icon-chevron-right-fill">' +
        '</use></svg>');
      state.appendChild(line);

      if (status.when) {
        const when = document.createElement('span');
        when.className = 'chat-lot-when';
        when.textContent = KB.LOT_PICKER.whenLine(status);
        state.appendChild(when);
      }

      /* Last, so the name reads in the order it would be spoken: the status, then
         when, then which lot. Inside the label it came out as
         "...84330933Sep 8, 2:00 PM CT", the number running straight into the date. */
      const forLot = document.createElement('span');
      forLot.className = 'sr-only';
      forLot.textContent = KB.LOT_PICKER.detailsLabel(item.lot);
      state.appendChild(forLot);

      /* The band and anything under it travel as one block, and the block is what
         is pushed to the floor of the card. Always built, even on the title and
         transport cards where it holds only the band, so there is one code path
         and those two axes draw exactly what they drew before.
         It exists because of `Pay now`. The band used to carry `margin-top: auto`
         itself; inside a flex column with a button after it, a band still carrying
         that would push itself up off its own button. */
      const foot = document.createElement('span');
      foot.className = 'chat-lot-foot';
      foot.appendChild(state);

      /* The second target, on the payment axis only and only where something is
         owed. This is a deliberate exception to "the status band is the card's one
         target", made by the designer and drawn that way in all three payment
         frames: the old "View" button was the band's own action spelled twice,
         and paying is a different act from looking. A paid card has nothing to
         pay, so it keeps the band alone and the strip's buttons mark exactly the
         cards that need one.
         An anchor, so it inherits the shelf's inertness from the delegated swallow
         rather than needing a handler, and SM because that is the in-card button
         size everywhere else here.
         Payment answers only. `Mail hold` and `Delivery hold` say they are
         waiting on payment, and for a while they carried the button too; the
         designer took it back off, so a title or transport card is the band alone
         and paying is offered where the member asked about paying. */
      if (status.owed) {
        const pay = document.createElement('a');
        pay.className = 'btn btn-primary btn-sm chat-lot-pay';
        pay.href = KB.LOT_PICKER.detailsHref;
        pay.textContent = 'Pay now';
        /* Five buttons all reading "Pay now" name nothing on their own, the same
           problem the band's own `sr-only` lot number solves. */
        pay.setAttribute('aria-label', 'Pay now for lot ' + item.lot);
        foot.appendChild(pay);
      }

      /* Photo first, then what the lot is, then the answer that is also the link.
         The photo led the card in the reference and it earns the position: five
         cards in a strip are told apart by the vehicle before anything else is
         read, and a member scanning for their truck finds it faster than they
         find its number. */
      card.appendChild(photo);
      card.appendChild(head);
      card.appendChild(foot);

      group.appendChild(card);
    });

    block.appendChild(group);

    /* The way out of a strip that is only ever five cards long. Under the cards
       rather than in the sentence above them, where it competed with them for the
       same glance. A single named lot is not the strip of recent ones, so it
       carries no "view all lots" foot: the member asked about one lot and got it,
       and that line would send them somewhere they did not ask to go. */
    if (!single) {
      const more = document.createElement('p');
      more.className = 'chat-lots-more';
      /* Only the page name is the anchor. "Go to" before it and "to view all
         lots." after it are the sentence around it, in body ink, and the thing the
         member presses is the place they are being sent, which is the pair the
         member portal draws.
         Nodes rather than one innerHTML string, so the page label goes in as text
         and the ampersand in "Payments & logistics" is escaped by the DOM instead
         of relying on a bare & parsing the way it happens to today. */
      more.appendChild(document.createTextNode(KB.LOT_PICKER.more + ' '));

      const moreLink = document.createElement('a');
      moreLink.href = KB.LOT_PICKER.moreHref;
      moreLink.textContent = KB.LOT_PICKER.moreLink;
      more.appendChild(moreLink);

      /* The tail of the sentence, after the link, in body ink. No glyph beside the
         page name: the mark the reference draws promises an external jump, and
         every link here is inert, so the words carry the destination on their
         own. */
      more.appendChild(document.createTextNode(' ' + KB.LOT_PICKER.moreTail));
      block.appendChild(more);
    }

    host.insertBefore(block, host.querySelector('.chat-meta'));
    scrollToLatest();
  }

  /* A lot record for a number, whether or not it is one of the member's five won
     lots. A won lot brings its vehicle and yard; anything else typed in is a
     stand-in the card draws with the number as its title, since the prototype has
     no vehicle for an arbitrary number and does not invent one. The status and
     yard still resolve, off the same hash the typed answer uses, so the card and
     the sentence agree. */
  function lotItemFor(number) {
    const known = KB.LOTS.filter(function (item) {
      return item.lot === number;
    })[0];
    /* A won lot is drawn from its own row; a typed number that is not one of the
       five gets a hash-derived vehicle, the way its status and yard already are,
       so the card names a vehicle rather than sitting under the bare lot number.
       `vehicleFor` returns the known lot's own vehicle for a number in the list,
       so this and the strip cannot disagree about the same lot. */
    return known || { lot: number, vehicle: KB.LOT_PICKER.vehicleFor(number) };
  }

  /* A lot number the member gave, bare or named in a question. The text answers
     the status the way it always has, and a single card for that one lot goes in
     alongside it, so a typed number gets the same card the strip draws for a won
     lot. Eligibility is the exception: it is a different question about the same
     number and its answer carries no status card, so none is drawn. */
  function answerLotNumber(number, want, message) {
    missStreak = 0;
    pendingLookup = null;
    respond('bot', thinkingDelay(message), function (role) {
      const turn = addMessage(role, KB.LOT_NUMBER.reply(number, want));
      if (want !== 'eligibility') {
        renderLotPicker([lotItemFor(number)], want, turn, true);
      }
      setSuggestions(KB.LOT_NUMBER.chipsFor(want));
    });
  }


  /* The yard as a link that opens where it is and when it is open, the way the
     member portal opens its own location panel from the same word.
     Address and phone are deliberately absent: the portal shows both, and this
     prototype holds neither. Inventing a street a member could drive to is a
     worse fake than an incomplete panel. */
  /* Collapse the card into the note that replaces it, rather than removing it
     and appending the note somewhere else. Both exits used to jump the
     transcript by the card's full height; on arrival that mattered most,
     because the note is the payoff for the wait, and a payoff that appears
     somewhere other than where you were looking is not one. */
  function collapseEscalate(done) {
    const card = document.getElementById('chat-escalate');
    if (!card) {
      done();
      return;
    }
    card.removeAttribute('id');
    if (reducedMotion.matches || !card.animate) {
      card.remove();
      done();
      return;
    }

    const height = card.getBoundingClientRect().height;
    card.classList.add('is-morphing');
    const anim = card.animate(
      [
        { height: height + 'px', opacity: 1, marginBottom: '0px' },
        { height: '0px', opacity: 0, marginBottom: 'calc(var(--space-4) * -1)' }
      ],
      { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)' }
    );
    const finish = function () {
      card.remove();
      done();
    };
    anim.finished.then(finish).catch(finish);
  }

  function connectAgent() {
    /* Re-check at the moment of connecting, the shelf may have sat open. */
    if (!agentAvailable()) {
      addMessage('bot', KB.ESCALATION.offline, KB.ESCALATION.offlineLinks);
      setSuggestions(KB.ESCALATION.offlineChips);
      return;
    }

    mode = 'queued';
    setSuggestions(null);
    renderQueue();

    /* Reassurance once the wait stops feeling brief. Real threshold, so under
       the scripted 5.6s handoff below it never fires: lengthen that wait to see
       it. Kept even under reduced motion, because this one is information
       rather than decoration. */
    window.clearTimeout(queueHeartbeat);
    queueHeartbeat = window.setTimeout(function () {
      const line = document.getElementById('chat-escalate-wait');
      if (line) line.textContent = KB.ESCALATION.stillWaiting;
    }, 45000);

    /* The reduced-motion path stays short. It is there to get someone who has
       asked for less movement past a wait that is only scenery, and a second
       spent on realism is exactly what they opted out of. */
    const wait = reducedMotion.matches ? 400 : 5600;
    window.clearTimeout(pendingReply);
    pendingReply = window.setTimeout(function () {
      mode = 'agent';
      replyIndex = 0;
      setAgentChrome(true);
      /* The card collapses into the line that replaces it, so the receipt lands
         where the member was already looking. */
      window.clearTimeout(queueHeartbeat);
      collapseEscalate(function () {
        addNote(KB.ESCALATION.received(KB.ESCALATION.agent.name), true);
        /* The opener types like everything else Maya sends. Landing it in the
           same frame as the join note was the other place the person read as a
           script firing: nobody joins a chat and has a sentence already on the
           screen. Shorter than a real reply, and no reading time in it, because
           the opener is the one line an agent has ready before they read
           anything. */
        respond('agent', reducedMotion.matches ? 0 : 1400, function (role) {
          addMessage(role, KB.ESCALATION.greeting(KB.ESCALATION.agent.name));
        });
      });
      /* The exit lives in the header now, so the chip row is free to keep
         suggesting things during the agent chat. */
      setSuggestions(null);
    }, wait);
  }

  function cancelQueue() {
    window.clearTimeout(pendingReply);
    window.clearTimeout(queueHeartbeat);
    mode = 'bot';
    missStreak = 0;
    collapseEscalate(function () {
      addNote(KB.ESCALATION.cancelled);
    });
    setSuggestions(KB.GREETING.chips);
  }

  function endAgentChat() {
    window.clearTimeout(pendingReply);
    window.clearTimeout(queueHeartbeat);
    window.clearTimeout(thinkingTimer);
    hideTyping();
    mode = 'bot';
    missStreak = 0;
    setAgentChrome(false);
    enterWrapUp();
  }

  /* --- Wrap-up state ----------------------------------------------------------
     The panel takes the shelf. Everything the chat was holding goes: the
     transcript behind it, the chips, and the composer, because there is nothing
     to say to a chat that has ended and a live composer under a closing screen
     invites someone to type into a conversation nobody is reading.
     The turns are hidden rather than deleted. They are still the record of what
     happened, "Start new chat" is one click away, and rebuilding them from
     storage to un-hide them would be work to lose information. Marking them is
     also what lets the panel's own notes stay visible after it is submitted:
     only what predates the wrap-up is hidden, so the thank-you that replaces it
     is not. */
  let wrapUp = false;

  /* Set once the survey is answered, so a close from any route resets the
     session: the header X and the panel's own Close both land on a fresh chat,
     rather than leaving the shelf to reopen on a spent thank-you. */
  let wrapUpSubmitted = false;

  function enterWrapUp() {
    wrapUp = true;
    /* No tagging of the turns behind it. The CSS states the wrap-up as
       "everything in the log except the panel", so a turn that arrives after
       this point is hidden too. Tagging on entry could only reach what had
       already landed, and the agent's join sequence finishes through an
       animation callback: ending the chat mid-join left the join note and a
       typing row sitting inside the survey. */
    shelf.classList.add('is-wrapup');
    setSuggestions(null);
    /* renderSurvey fills the footer bar, which is where "Start new chat" lives
       now, so the header control stands down rather than offering it twice. */
    setSessionControl(null);
    renderSurvey();
  }

  /* Back to a blank conversation with Cogent. No confirmation: the chat is
     already over, and the transcript it clears is one the member has just been
     shown the end of. */
  function startNewChat(takeFocus) {
    wrapUp = false;
    wrapUpSubmitted = false;
    shelf.classList.remove('is-wrapup');
    wrapActions.innerHTML = '';
    wrapActions.hidden = true;
    wrapActions.classList.remove('is-docked');
    footer.appendChild(wrapActions);
    clearSurvey();
    log.innerHTML = '';
    transcript = [];
    saveTranscript();
    mode = 'bot';
    missStreak = 0;
    replyIndex = 0;
    pendingLookup = null;
    setAgentChrome(false);
    setEmpty(true);
    setSuggestions(KB.GREETING.chips);
    setSessionControl(null);
    /* Skipped when the reset is on the way out: focusing a composer in a shelf
       that is closing pulls focus off the launcher it is about to return to. */
    if (takeFocus !== false) input.focus();
  }

  /* Where the actions live depends on the form, so this moves the node rather
     than drawing it twice.
     On the sheet they dock: a phone shows a slice of a panel this tall, and an
     action that scrolls off the bottom of a sheet is one the member has to go
     hunting for. The footer is already sticky, so docking is just a matter of
     putting them in it.
     In the popup they scroll with the panel. The desktop shelf is 720px and
     shows the whole thing at once, so pinning them buys nothing and costs a
     permanent bar across the bottom of a window that has no other chrome. They
     read better as the end of the form they complete.
     Appended to the body after the log rather than into it: the log is an <ol>
     and only list items belong in one, and sitting outside it means submitting
     the survey can remove the panel without taking the actions with it. */
  function placeWrapActions() {
    if (!wrapUp) return;
    (isModal() ? footer : body).appendChild(wrapActions);
    wrapActions.classList.toggle('is-docked', isModal());
    layoutWrapActions();
  }

  /* The two buttons at the end of the wrap-up: **a stack, primary on top, in both
     forms**. One layout everywhere, which is why there is so little here.
     Both pairs were rows once, and each for its own reason. The survey's pair was
     side by side on the phone on the argument that a quiet button under a primary
     one at the same width reads as a second, lesser submit rather than a way out;
     docked it is an outlined `btn-secondary`, which does not have that problem, and
     stacked at full width the primary is unmissable. The post-submit pair was a row
     in the popup because it sits directly under the receipt alert and a row is
     compact there; stacked it still sits directly under it, and it now agrees with
     every other button pair the member has met in this panel.
     What is still different by form is only where the stack lives and what the exit
     weighs: docked in the sticky footer with an outlined exit on the phone, in the
     body with a quiet one in the popup.
     Order is set in the DOM and never with `order`, so focus follows what the eye
     follows. Keyed off the primary rather than a data-act so it covers both pairs:
     only the survey's own carries data-act. */
  function layoutWrapActions() {
    const primary = wrapActions.querySelector('.btn-primary');
    if (!primary) return;
    const other = Array.prototype.filter.call(wrapActions.children, function (el) {
      return el !== primary;
    })[0];
    if (!other) return;

    /* The survey's exit swaps weight by form. The post-submit pair has no data-act
       and keeps the outlined one it was built with. */
    const newChat = wrapActions.querySelector('[data-act="new"]');
    if (newChat) {
      newChat.className = 'btn btn-md ' +
        (wrapActions.classList.contains('is-docked') ? 'btn-secondary' : 'btn-quiet');
    }

    wrapActions.appendChild(primary);
    wrapActions.appendChild(other);
  }

  /* One header control, three states: absent while Cogent is answering, "End
     chat" while a person is, "Start new chat" once the chat is over. */
  function setSessionControl(state) {
    if (!state) {
      endBtn.hidden = true;
      return;
    }
    endBtn.hidden = false;
    endBtn.textContent = state === 'new'
      ? KB.ESCALATION.newChatLabel
      : KB.ESCALATION.endLabel;
    endBtn.dataset.state = state;
  }

  /* --- Post-chat wrap-up -----------------------------------------------------
     Still an <li> in the transcript, because the transcript is the only scroll
     region in the shelf and a panel this tall has to scroll. It is the only one
     left visible: enterWrapUp hides the rest, so it reads as the screen rather
     than as a card in a conversation.
     Built from Vallejo's Field, Textarea and Button. The rating rows are the one
     thing the system has no component for.
     -------------------------------------------------------------------------- */

  /* How long a transcript receipt stays up. Long enough to read a line and an
     address without hurrying, short enough that it is gone before the member
     finishes the ratings under it. */
  const RECEIPT_MS = 4000;

  /* One panel, so one counter is enough to keep every id in it unique. Reusing a
     fixed id would collide if a member ran a second agent chat in one session. */
  let surveyCount = 0;

  function renderSurvey() {
    clearSurvey();

    const S = KB.ESCALATION.survey;
    const agentName = KB.ESCALATION.agent.name;
    surveyCount += 1;
    const uid = 'survey-' + surveyCount;
    const answers = {};

    const card = document.createElement('li');
    card.className = 'chat-survey';
    card.id = 'chat-survey';

    const title = document.createElement('p');
    title.className = 'chat-survey-title';
    title.id = uid + '-title';
    title.textContent = S.title;

    /* --- Transcript actions ------------------------------------------------ */
    /* One row: the label on the left, its two actions on the right. The other
       three groups stack a label over its control because a star row and a
       textarea need the full width; two 32px buttons do not, and putting them
       on the label's line saves a row of height on the tallest screen in the
       shelf. */
    /* The receipt for the two transcript actions, directly above the box they
       belong to. It used to be a status note appended to the bottom of the log,
       which put the answer to a button press several inches from the button and
       left it there for the rest of the session, so two presses stacked two
       permanent badges under an unrelated question.
       One slot, reused: pressing the other button retitles it and restarts the
       clock rather than adding a second alert. */
    /* role="status" lives on this wrapper, which is never removed, rather than on
       the alert inside it. A live region has to be in the document before its
       contents change to be announced reliably; hidden while empty via CSS
       :empty, so it costs no space and still keeps its place in the tree. */
    const receipt = document.createElement('div');
    receipt.className = 'chat-survey-receipt';
    receipt.setAttribute('role', 'status');

    let receiptTimer = null;
    function clearReceipt() {
      window.clearTimeout(receiptTimer);
      receipt.textContent = '';
    }

    function showReceipt(text) {
      /* Replaced rather than retyped, so pressing a button twice announces
         twice: same text written over itself is not a change to announce. */
      clearReceipt();
      const alert = document.createElement('div');
      alert.className = 'alert alert-success';
      /* Text only, no .alert-title: Vallejo sets that at 15px and nothing in
         this shelf is 15px. .alert-text is already 14/20. */
      alert.innerHTML =
        '<svg class="alert-icon" viewBox="0 0 24 24" aria-hidden="true">' +
          '<use href="#icon-check-circle"></use></svg>' +
        '<div class="alert-body"><p class="alert-text"></p></div>';
      alert.querySelector('.alert-text').textContent = text;

      /* Vallejo's own .alert-dismiss. The alert still goes on its own, so this is
         for the member who has read it and wants the space back rather than the
         only way out of it. */
      const dismiss = document.createElement('button');
      dismiss.className = 'alert-dismiss';
      dismiss.type = 'button';
      dismiss.setAttribute('aria-label', S.transcript.dismiss);
      dismiss.title = S.transcript.dismiss;
      dismiss.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<use href="#icon-close"></use></svg>';
      dismiss.addEventListener('click', clearReceipt);
      alert.appendChild(dismiss);

      receipt.appendChild(alert);

      const arm = function () {
        window.clearTimeout(receiptTimer);
        receiptTimer = window.setTimeout(clearReceipt, RECEIPT_MS);
      };
      /* The countdown holds while the alert is under the pointer or holds focus.
         Without this the dismiss button is a target that leaves while it is being
         aimed at, and what sits directly under it once the alert collapses is the
         first star of "Was the information helpful?": a missed close would have
         set a rating the member never chose. */
      alert.addEventListener('mouseenter', function () { window.clearTimeout(receiptTimer); });
      alert.addEventListener('focusin', function () { window.clearTimeout(receiptTimer); });
      alert.addEventListener('mouseleave', arm);
      alert.addEventListener('focusout', arm);
      arm();
    }

    const transcriptBox = document.createElement('div');
    transcriptBox.className = 'chat-survey-transcript';

    /* Vallejo's .field-label, the same style the two questions carry. It heads a
       group of controls exactly as they do, and at 12/16 secondary it read as a
       caption on the box rather than a label for what is in it. */
    const transcriptHeading = document.createElement('p');
    transcriptHeading.className = 'field-label';
    transcriptHeading.id = uid + '-transcript';
    transcriptHeading.textContent = S.transcript.heading;

    const transcriptRow = document.createElement('div');
    transcriptRow.className = 'chat-survey-transcript-actions';
    transcriptRow.setAttribute('aria-labelledby', uid + '-transcript');

    [['download', S.transcript.download, S.transcript.downloaded, '#icon-download'],
     ['email',    S.transcript.email,    S.transcript.emailed(S.memberEmail), '#icon-mail']
    ].forEach(function (spec) {
      /* Vallejo's Icon Button, in the interactive hue rather than its tertiary
         default: that default is drawn for a close X, and these two are actions
         on the transcript, which is what the blue text said before the labels
         came off. The name goes in aria-label and title, because an icon with
         nothing beside it is a picture until something says what it does.
         Download is the system's own tray-and-arrow now, not the bare arrow-down
         that stood in for it: a lone arrow is a direction, and next to an
         envelope it read as "scroll" rather than "save this". */
      const btn = document.createElement('button');
      btn.className = 'icon-btn chat-survey-transcript-btn';
      btn.type = 'button';
      btn.setAttribute('aria-label', spec[1]);
      btn.title = spec[1];
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="' +
        spec[3] + '"></use></svg>';
      /* Not disabled after the first press. Downloading a copy and then wanting
         another, or mailing it once the receipt has scrolled past, are both
         ordinary; a control that spends itself makes the member start the whole
         chat again to get a second copy. The receipt is the feedback, and it
         restarts on every press. */
      btn.addEventListener('click', function () {
        showReceipt(spec[2]);
      });
      transcriptRow.appendChild(btn);
    });
    transcriptBox.appendChild(transcriptHeading);
    transcriptBox.appendChild(transcriptRow);

    /* --- Ratings ------------------------------------------------------------ */
    const fields = document.createElement('div');
    fields.className = 'chat-survey-fields';

    const submit = document.createElement('button');

    S.questions.forEach(function (question, index) {
      const field = document.createElement('div');
      field.className = 'field';

      const label = document.createElement('p');
      label.className = 'field-label';
      label.id = uid + '-q' + index;
      label.textContent = typeof question.label === 'function'
        ? question.label(agentName)
        : question.label;

      /* A radiogroup, not five loose buttons: one question with one answer. The
         group takes the question as its name, so a screen reader hears "Was the
         information helpful? 4 stars, Good" rather than five unlabelled controls
         in a row. */
      const row = document.createElement('div');
      row.className = 'chat-survey-stars';
      row.setAttribute('role', 'radiogroup');
      row.setAttribute('aria-labelledby', label.id);

      /* Stars fill cumulatively, which is what the shape means everywhere it is
         used: picking the fourth lights four, not the fourth alone. paint()
         drives both the hover preview and the committed value, so the row can
         never show one and mean the other. */
      function paint(upTo, isPreview) {
        Array.prototype.forEach.call(row.children, function (star, i) {
          const lit = i < upTo;
          star.classList.toggle('is-on', lit && !isPreview);
          star.classList.toggle('is-preview', lit && isPreview);
          /* The <use>, not the <svg> that wraps it: href on the svg is inert. */
          star.querySelector('use').setAttribute('href', lit ? '#icon-star-filled' : '#icon-star');
        });
      }

      S.options.forEach(function (option) {
        const star = document.createElement('button');
        star.className = 'chat-survey-star';
        star.type = 'button';
        star.setAttribute('role', 'radio');
        star.setAttribute('aria-checked', 'false');
        /* A count and a word. "4 stars" alone leaves the member working out
           whether four is good, and the word alone loses the position. */
        star.setAttribute('aria-label',
          (option.value === 1 ? '1 star, ' : option.value + ' stars, ') + option.label);
        star.title = option.label;
        star.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
          '<use href="#icon-star"></use></svg>';

        star.addEventListener('mouseenter', function () {
          if (!answers[question.id]) paint(option.value, true);
        });
        star.addEventListener('focus', function () {
          if (!answers[question.id]) paint(option.value, true);
        });
        star.addEventListener('click', function () {
          answers[question.id] = option.value;
          Array.prototype.forEach.call(row.children, function (sibling, i) {
            sibling.setAttribute('aria-checked', i === option.value - 1 ? 'true' : 'false');
          });
          paint(option.value, false);
          submit.disabled = S.questions.some(function (q) { return !answers[q.id]; });
        });
        row.appendChild(star);
      });

      /* Leaving the row unpicked resets it, so a stray hover does not read as a
         rating the member never gave. Once picked, the committed value holds. */
      row.addEventListener('mouseleave', function () {
        paint(answers[question.id] || 0, false);
      });

      /* Which end is which, without making the member hover five controls to
         find out. aria-hidden because every star already carries its own word:
         to a screen reader these two would be a second reading of the same
         scale. */
      const ends = document.createElement('div');
      ends.className = 'chat-survey-ends';
      ends.setAttribute('aria-hidden', 'true');
      ends.innerHTML = '<span>' + S.scale.low + '</span><span>' + S.scale.high + '</span>';

      /* The stars and their two captions share a wrapper so the captions can be
         held to the ends of the star row rather than the ends of the column. The
         row is only as wide as five stars now, and "Outstanding" has to come
         back with it or it points at nothing. */
      const scale = document.createElement('div');
      scale.className = 'chat-survey-scale';
      scale.appendChild(row);
      scale.appendChild(ends);

      field.appendChild(label);
      field.appendChild(scale);
      fields.appendChild(field);
    });

    /* --- Comments ----------------------------------------------------------- */
    const commentField = document.createElement('div');
    commentField.className = 'field chat-survey-comment-field';

    const commentLabel = document.createElement('label');
    commentLabel.className = 'field-label';
    commentLabel.setAttribute('for', uid + '-comments');
    /* "(Optional)" as plain inline text, which is Vallejo's rule and the reason
       the two required questions carry no asterisk. */
    commentLabel.innerHTML = S.comments.label +
      ' <span class="field-optional">' + S.comments.optional + '</span>';

    const comments = document.createElement('textarea');
    comments.className = 'textarea chat-survey-comments';
    comments.id = uid + '-comments';
    comments.rows = 3;
    comments.maxLength = 300;
    comments.placeholder = S.comments.placeholder;

    commentField.appendChild(commentLabel);
    commentField.appendChild(comments);

    /* --- Actions ------------------------------------------------------------
       In the sticky footer, not at the foot of the panel. The panel is taller
       than the shelf on a short viewport, and an action that scrolls away is one
       the member has to go looking for.
       MD, not the SM the cards use: that rule is about controls sitting inside a
       card in the transcript, and this is the shelf's own action bar.
       Submit is disabled until both ratings are in, which is what the
       reference's required asterisks were doing. A disabled control says the
       same thing without putting an error in front of someone who has not done
       anything wrong yet. */
    submit.className = 'btn btn-primary btn-md';
    submit.type = 'button';
    submit.textContent = S.submit;
    submit.disabled = true;
    submit.dataset.act = 'submit';
    submit.addEventListener('click', function () {
      answerSurvey(answers, comments.value.trim());
    });

    /* Weight and position are set by layoutWrapActions, which reads the
       breakpoint: quiet and stacked under Submit in the popup, secondary and
       beside it in the sheet. Built in the desktop arrangement, since that is
       what the class here says and layoutWrapActions runs before paint. */
    const newChat = document.createElement('button');
    newChat.className = 'btn btn-quiet btn-md';
    newChat.type = 'button';
    newChat.textContent = KB.ESCALATION.newChatLabel;
    newChat.dataset.act = 'new';
    newChat.addEventListener('click', startNewChat);

    wrapActions.innerHTML = '';
    wrapActions.appendChild(submit);
    wrapActions.appendChild(newChat);
    wrapActions.hidden = false;
    placeWrapActions();

    card.appendChild(title);
    card.appendChild(receipt);
    card.appendChild(transcriptBox);
    card.appendChild(fields);
    card.appendChild(commentField);
    log.appendChild(card);
    setEmpty(false);
    scrollToLatest();
  }

  /* Submitting replaces the panel with two plain notes. Leaving a filled-in form
     on screen invites a second, pointless decision, and the closing line is the
     part worth keeping in the transcript.
     The ratings and the comment go nowhere: there is no backend. Logged so the
     demo can show that the values were captured rather than merely collected. */
  function answerSurvey(answers, comment) {
    clearSurvey();
    wrapUpSubmitted = true;
    if (window.console && console.info) {
      console.info('[Cogent] survey', { ratings: answers, comment: comment || null });
    }
    /* Vallejo's Alert, success tone, in place of the status badges. A badge is
       for a session event ("Maya joined"); this is the system answering
       something the member just did, which is what Alert is for.
       Text only, no .alert-title: Vallejo sets that at 15px, and nothing in this
       shelf is 15px. .alert-text is already 14/20, so dropping the title keeps
       the component intact rather than overriding it.
       No dismiss either. It has 2.6 seconds to live. */
    const done = document.createElement('li');
    done.className = 'chat-survey-done alert alert-success';
    done.setAttribute('role', 'status');
    done.innerHTML =
      '<svg class="alert-icon" viewBox="0 0 24 24" aria-hidden="true">' +
        '<use href="#icon-check-circle"></use></svg>' +
      '<div class="alert-body"><p class="alert-text">' +
        KB.ESCALATION.survey.submitted + '</p></div>';
    log.appendChild(done);
    scrollToLatest();

    /* Two ways out, and the member picks. This closed itself after 2.5 seconds
       once, which was wrong for a reason worth keeping written down: a panel that
       leaves on a timer decides for someone who might still be reading, and it
       gives a slow reader no way to hold it. Naming both exits costs one row and
       takes the guess out. */
    const stay = document.createElement('button');
    stay.className = 'btn btn-secondary btn-md';
    stay.type = 'button';
    stay.textContent = KB.ESCALATION.survey.newChat;
    stay.addEventListener('click', function () { startNewChat(); });

    const leave = document.createElement('button');
    leave.className = 'btn btn-primary btn-md';
    leave.type = 'button';
    leave.textContent = KB.ESCALATION.survey.close;
    leave.addEventListener('click', closeShelf);

    wrapActions.innerHTML = '';
    wrapActions.appendChild(stay);
    wrapActions.appendChild(leave);
    wrapActions.hidden = false;
    placeWrapActions();
    leave.focus();
  }

  function clearSurvey() {
    const card = document.getElementById('chat-survey');
    if (card) card.remove();
  }

  /* The header identifies who you are talking to and how to leave, so both swap
     with the mode. "End chat" is a control rather than a thing to say, which is
     why it is here and not in the row of suggested questions. */
  function setAgentChrome(isAgent) {
    const agent = KB.ESCALATION.agent;
    try {
      sessionStorage.setItem(MODE_KEY, isAgent ? 'agent' : 'bot');
    } catch (err) {
      /* Storage is a convenience: see saveTranscript. */
    }
    shelfTitle.textContent = isAgent ? agent.name : KB.ASSISTANT.name;

    /* The subtitle says what is on the other end, in both modes: "AI chatbot"
       under Cogent, "Live agent" under Maya. Same slot, same 12/16 line, so the
       header keeps one shape across the handoff and only the words change. The
       presence dot is the agent's alone, by the designer's call: it reports a
       person being there, and a chatbot is always there. */
    subtitle.textContent = isAgent ? agent.role : KB.ASSISTANT.role;
    subtitle.hidden = false;
    subtitle.classList.toggle('chat-subtitle-live', isAgent);

    /* Two lines in both modes now, so the header always aligns the avatar to the
       first line's cap height rather than centring it. */
    shelfHead.classList.add('has-subtitle');

    /* Hidden while a person is answering. "AI responses may be inaccurate" is
       not true of anything Maya types, and a disclaimer that outlives what it
       disclaims teaches the member to stop reading it. */
    disclaimer.textContent = isAgent ? '' : KB.ASSISTANT.subtitle;
    disclaimer.hidden = isAgent;

    /* The control belongs to setSessionControl, which knows about the wrap-up
       state as well. Leaving endBtn.hidden here would hide "Start new chat" the
       moment the agent chrome came off. */
    if (!wrapUp) setSessionControl(isAgent ? 'end' : null);
    avatar.classList.toggle('chat-avatar-agent', isAgent);
    avatar.innerHTML = isAgent
      ? agent.initials
      : '<svg viewBox="0 0 1100 1100"><use href="#icon-cogent"></use></svg>';
    input.placeholder = isAgent ? 'Message ' + agent.name : 'Ask a question';

    /* Attach sits in the field only while a person is on the other end: sending a
       file to Cogent has nowhere to go, and offering it would promise an upload the
       prototype does not have. Hidden collapses it and takes it out of the tab order
       in one move, the same way the disclaimer above is handled. */
    attachBtn.hidden = !isAgent;
  }

  /* Centred status line. Not a turn in the conversation, so it stays out of the
     transcript and its log.
     The pair that brackets the agent stretch uses this and nothing else: the
     opening line carries the handoff reassurance and the closing one ends the
     session, but they are the same kind of thing, so they take the same shape.
     No glyph on either. A tick on one half of a matched pair makes them read as
     two different objects, and the line already says what happened. */
  /* An <li> rather than a <p>: the transcript is an <ol>, and only list items
     are valid children of one. */
  function addNote(text, marker) {
    const note = document.createElement('li');
    /* Two kinds of note share this row. The quiet ones (thanks, cancelled) are
       Vallejo's Badge, Neutral tone: a system aside as a centred grey pill, the
       fill, the ink and Caption 1 all from the component rather than rebuilt
       here. The agent joining is the one live event in the transcript, and the
       Figma draws it not as a badge but as Marker / Separator: a centred label
       flanked by two hairline rules that fill the width, the thread quietly
       marking that something happened between turns rather than a chip dropped
       into it. `marker` selects that treatment and `.chat-note-marker` in the
       shelf CSS carries it, so the class is the whole switch and the styling
       stays a property of the note rather than a set of values passed in here. */
    note.className = marker
      ? 'chat-note chat-note-marker'
      : 'chat-note badge badge-neutral';
    note.textContent = text;
    log.appendChild(note);
    setEmpty(false);
    scrollToLatest();
    return note;
  }


  function escapeToParagraph(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return '<p>' + div.innerHTML + '</p>';
  }

  /* --- Composer ------------------------------------------------------------ */

  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  function resetComposer() {
    input.value = '';
    input.style.height = 'auto';
    sendBtn.disabled = true;
  }

  input.addEventListener('input', function () {
    autoGrow();
    sendBtn.disabled = input.value.trim().length === 0;
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitMessage(input.value);
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    submitMessage(input.value);
  });

  /* --- Scroll hairlines ---------------------------------------------------- */

  body.addEventListener('scroll', updateScrollState, { passive: true });
  window.addEventListener('resize', updateScrollState);

  /* --- Focus management ---------------------------------------------------- */

  function focusableInShelf() {
    /* The confirmation owns focus while it is open: everything behind it is
       inert, so the trap has to run inside the card rather than the shelf. */
    const scope = confirmOpen ? confirmCard : shelf;
    return Array.prototype.filter.call(
      scope.querySelectorAll(FOCUSABLE),
      function (el) {
        return el.offsetParent !== null || el === document.activeElement;
      }
    );
  }

  function trapFocus(event) {
    if (event.key !== 'Tab') return;
    /* Only the modal forms trap. Tabbing out of a popup onto the page is
       correct: the page is still usable, so the tab order should reach it.
       The confirmation is modal in every form, so it always traps. */
    if (!isModal() && !confirmOpen) return;

    const items = focusableInShelf();
    if (!items.length) return;

    const first = items[0];
    const last = items[items.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      /* Escape answers the innermost question. Closing the whole shelf out from
         under an open confirmation would be a strange way to say "no". */
      if (confirmOpen) closeConfirm(true);
      else closeShelf();
      return;
    }
    trapFocus(event);
  }

  /* --- End-chat confirmation ------------------------------------------------
     The only control in the shelf whose result the member cannot undo by
     clicking again: the agent is gone once they leave. Everything else here is
     reversible, which is why nothing else asks. */

  function openConfirm() {
    if (confirmOpen) return;
    confirmOpen = true;
    confirm.hidden = false;
    /* Inert rather than hidden: the transcript stays readable behind the scrim,
       which is the point of dimming it instead of replacing it, but nothing
       behind can be clicked or reached by a screen reader. */
    shelfPanes.forEach(function (el) { el.inert = true; });
    /* Focus lands on the way out, not on the way through. */
    confirmNo.focus();
  }

  function closeConfirm(returnFocus) {
    if (!confirmOpen) return;
    confirmOpen = false;
    confirm.hidden = true;
    shelfPanes.forEach(function (el) { el.inert = false; });
    /* Back to the control that asked the question, unless the answer was yes:
       that button is about to be hidden, so focus would land nowhere. */
    if (returnFocus && !endBtn.hidden) endBtn.focus();
  }

  /* --- Form: popup or sheet -------------------------------------------------
     The mobile sheet is modal: it covers the page, so the page behind it is
     inert, scrolling is locked, and focus is trapped. The popup is none of those
     things. It floats over a page that stays usable, which is the whole point of
     a popup, and locking the page behind one would take away the thing it was
     chosen for. */

  function applyModality() {
    const modal = isModal();

    scrim.classList.toggle('is-modal', modal);
    shelf.setAttribute('aria-modal', String(modal));

    document.body.style.overflow = modal ? 'hidden' : '';
    backdropRegions.forEach(function (el) { el.inert = modal; });
  }

  function releaseModality() {
    document.body.style.overflow = '';
    backdropRegions.forEach(function (el) { el.inert = false; });
    scrim.classList.remove('is-modal');
  }

  /* Rotating a phone across the breakpoint changes whether the sheet is in
     play, and with it whether the page behind should be inert. */
  sheetForm.addEventListener('change', function () {
    if (isOpen) applyModality();
    /* Rotating mid-survey must not leave the actions docked on a desktop width
       or floating loose on a phone. */
    placeWrapActions();
  });

  /* --- Open / close -------------------------------------------------------- */

  /* `trigger` is the launcher that was used, so focus returns to the control the
     member actually pressed. Reading document.activeElement instead is unreliable,
     because it is <body> whenever the button was activated without first taking
     focus. */
  function openShelf(trigger) {
    if (isOpen) return;
    isOpen = true;
    lastFocused = trigger || document.activeElement;

    scrim.hidden = false;
    shelf.hidden = false;
    shelf.classList.remove('is-closing');
    scrim.classList.remove('is-closing');

    launchers.forEach(function (el) { el.setAttribute('aria-expanded', 'true'); });
    /* Opening is reading: the count, the tab title and the announcement all go
       together, and the pending away message is cancelled rather than left to
       land on a member who is already looking at the transcript. */
    clearUnread();

    applyModality();
    document.addEventListener('keydown', onKeydown);

    /* A blank conversation shows the empty state and its starter prompts. */
    if (!transcript.length) {
      setEmpty(true);
      setSuggestions(KB.GREETING.chips);
    }

    /* Move focus synchronously: deferring it to rAF loses the race against the
       browser's own focus handling for the click that opened the shelf.
       Desktop lands on the composer; touch lands on the minimize control so the
       on-screen keyboard stays down until the member taps in. */
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    (coarse ? closeBtn : input).focus();

    scrollToLatest();
  }

  /* Minimizing always leaves the circle, never the pill.
     Closed, the launcher unfurls into "Ask Cogent" on hover, and that is a plain
     CSS `:hover` rule guarded only on the open state. So the instant `closeShelf`
     drops `aria-expanded`, a pointer resting on the button satisfies it and the
     pill snaps open under the cursor, which is exactly where the cursor is when
     the button is what was just pressed. The member asked to put the panel away
     and got "Ask Cogent" offered back in the same gesture, which reads as the
     panel bouncing rather than closing. `data-quiet` holds the unfurl back until
     the pointer has been somewhere else: leaving and returning is a fresh
     approach and gets the label, so nothing is lost but the rebound.
     It is set on every close, including the header's minus and Escape, and taken
     off by the first pointer event that lands outside the button. That is the
     cheap way round not being able to ask reliably whether the pointer is on the
     button at close time: `matches(':hover')` answers, but setting the attribute
     only when it says yes means a close with the mouse elsewhere never arms it,
     and if that read were ever wrong the attribute would be armed with nothing
     to disarm it and the label would be gone for the rest of the visit. Arming
     it always and disarming on the first move away cannot get stuck, because the
     disarming event is one the member cannot avoid producing.
     `pointermove` and `pointerdown` rather than the launcher's own
     `pointerleave`: a leave never fires if the pointer was never there, and a
     touch tap latches `:hover` with no leave until something else is touched, so
     the down is what releases it on a phone. Capture phase so a handler that
     stops propagation cannot strand it. The listener only exists while the
     attribute does, and re-adding the same reference is a no-op, so a close
     while already quiet does not stack. */
  function quietLauncher() {
    launcher.setAttribute('data-quiet', '');
    document.addEventListener('pointermove', unquietLauncher, true);
    document.addEventListener('pointerdown', unquietLauncher, true);
  }

  function unquietLauncher(event) {
    if (launcher.contains(event.target)) return;
    launcher.removeAttribute('data-quiet');
    document.removeEventListener('pointermove', unquietLauncher, true);
    document.removeEventListener('pointerdown', unquietLauncher, true);
  }

  function closeShelf() {
    if (!isOpen) return;
    /* Answered surveys do not survive a close, however the close was reached. */
    if (wrapUpSubmitted) startNewChat(false);
    closeConfirm(false);
    isOpen = false;

    /* Only mid-conversation with a person. Cogent has nothing to say to a
       closed panel: it answers questions and there is nobody asking. */
    if (mode === 'agent') scheduleAwayMessage();

    document.removeEventListener('keydown', onKeydown);
    launchers.forEach(function (el) { el.setAttribute('aria-expanded', 'false'); });
    releaseModality();

    quietLauncher();

    const finish = function () {
      shelf.hidden = true;
      scrim.hidden = true;
      shelf.classList.remove('is-closing');
      scrim.classList.remove('is-closing');
    };

    if (reducedMotion.matches) {
      finish();
    } else {
      shelf.classList.add('is-closing');
      scrim.classList.add('is-closing');
      window.setTimeout(finish, 300);
    }

    /* Focus must land somewhere outside the shelf. It is about to be hidden, and
       leaving focus on a descendant drops it to <body>. */
    const target = (lastFocused && document.contains(lastFocused) && !shelf.contains(lastFocused))
      ? lastFocused
      : launcher;
    target.focus();
  }

  launchers.forEach(function (el) {
    el.addEventListener('click', function () {
      isOpen ? closeShelf() : openShelf(el);
    });
  });

  closeBtn.addEventListener('click', closeShelf);
  endBtn.addEventListener('click', openConfirm);
  confirmNo.addEventListener('click', function () { closeConfirm(true); });
  confirmYes.addEventListener('click', function () {
    closeConfirm(false);
    endAgentChat();
  });
  /* Clicking the dimmed transcript is a soft "no", the same as Escape. Clicks
     inside the card must not count, so this only fires on the scrim itself. */
  confirm.addEventListener('click', function (event) {
    if (event.target === confirm) closeConfirm(true);
  });
  scrim.addEventListener('click', closeShelf);

  /* Prototype: every link in the shelf is inert. They stay real anchors so they
     keep link semantics, keyboard focus, and the styling that marks them as
     destinations, but nothing navigates, because there is nowhere to navigate to
     yet. Delegated, so links inside answers rendered later are covered too. */
  shelf.addEventListener('click', function (event) {
    const link = event.target.closest('a[href]');
    if (link) event.preventDefault();
  });

  /* --- Boot ---------------------------------------------------------------- */

  daystamp.textContent = dayLabel();
  endBtn.textContent = KB.ESCALATION.endLabel;
  subtitle.textContent = KB.ASSISTANT.subtitle;
  emptyTitle.textContent = KB.GREETING.title;
  emptyBody.textContent = KB.GREETING.body;

  transcript = loadTranscript();
  transcript.forEach(renderMessage);
  setEmpty(transcript.length === 0);

  /* A reload mid-handoff must not leave agent turns under Cogent's header. */
  try {
    if (sessionStorage.getItem(MODE_KEY) === 'agent') mode = 'agent';
  } catch (err) {
    /* Storage unavailable: start as Cogent, which is the safe default. */
  }

  /* Run for both modes, not just the agent restore. The header and the notice
     under the composer are now filled from knowledge.js rather than shipped in
     the markup, so Cogent's own chrome has to be applied too. */
  setAgentChrome(mode === 'agent');

  if (mode === 'agent') {
    setSuggestions(null);
  } else if (transcript.length) {
    let saved = [];
    try {
      saved = JSON.parse(sessionStorage.getItem(CHIPS_KEY)) || [];
    } catch (err) {
      saved = [];
    }
    setSuggestions(Array.isArray(saved) ? saved : []);
  } else {
    setSuggestions(KB.GREETING.chips);
    launcher.setAttribute('data-unread', 'true');
  }
})();
