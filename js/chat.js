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
          if (spec[0] === 'down') showReasons(li);
          else showThanks();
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
     is "Typing" and stays "Typing": she is composing a sentence, not fetching an
     account, and a human turn that claimed to be "Checking records" would be the
     bot wearing her name.
     The dots run under both. They are the only evidence someone is still there,
     which matters more for the person, whose delay is unpredictable, than for
     Cogent, whose reply is quick and certain.
     The visible label is aria-hidden and a screen-reader line carries the name
     beside it. role="status" reads the whole row, so without that the agent's
     turn would announce "Typing" with no indication of who, and with both
     exposed it would announce the word twice. */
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
        ? '<span class="sr-only">' + KB.ESCALATION.agent.name + ' is typing</span>' +
          '<span class="chat-typing-label" aria-hidden="true">' +
            KB.ESCALATION.typingLabel + '</span>'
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

    /* Same reasoning for the lot picker, and no exception needed: anything the
       member types once it is up settles the question it was asking, whether
       that is the number itself or a change of subject. */
    clearLots();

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
      missStreak = 0;
      const number = lot[1].replace(/[\s-]/g, '');
      const want = pendingLookup;
      pendingLookup = null;
      respond('bot', thinkingDelay(message), function (role) {
        addMessage(role, KB.LOT_NUMBER.reply(number, want));
        setSuggestions(KB.LOT_NUMBER.chipsFor(want));
      });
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
      /* Off the intent, not off its id. Three intents cannot answer without a lot
         number now and they want the number read three different ways, so which
         one it is belongs in the data beside the phrases that trigger it rather
         than in a ternary chain here. */
      pendingLookup = intent.lookup || null;

      respond('bot', thinkingDelay(message), function (role) {
        const turn = addMessage(role, intent.body, intent.links);
        setSuggestions(intent.chips);
        /* `cards`, not `pendingLookup`. The two status intents put the strip up;
           bid eligibility wants a lot number and no strip, since the five cards
           are lots already won and the one it is being asked about is not among
           them. */
        if (intent.cards) renderLotPicker(pendingLookup, turn);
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
       help: the offer itself says that, and a sentence restating it just pushes
       the decision down the screen. */
    if (body) addMessage('bot', body);

    setSuggestions(null);
    renderOffer();
  }

  /* The decision, rendered in the transcript rather than as a turn: the offer,
     the wait and the two buttons, centred, with no timestamp. It is not
     something anyone said, so stamping it invites the member to read it as
     another message instead of as the choice it is.

     One element for both states. Deciding and waiting are the same card in the
     same three slots, and the card is retitled in place rather than removed and
     rebuilt, so the second state can be seen to be a continuation of the first.
     `role="status"` is set here, on an empty node, and the node is in the
     document before any of its content changes: a live region filled before it
     is attached is never announced. */
  function renderOffer() {
    clearEscalate();

    const block = document.createElement('li');
    block.className = 'chat-escalate';
    block.id = 'chat-escalate';
    block.setAttribute('role', 'status');
    log.appendChild(block);

    const title = document.createElement('p');
    title.className = 'chat-escalate-title';
    title.id = 'chat-escalate-title';
    title.textContent = KB.ESCALATION.offerTitle;

    const wait = document.createElement('p');
    wait.className = 'chat-escalate-wait';
    wait.id = 'chat-escalate-wait';
    wait.textContent = KB.ESCALATION.waitLabel;

    const row = document.createElement('div');
    row.className = 'chat-escalate-actions';
    row.id = 'chat-escalate-actions';

    KB.ESCALATION.offerActions.forEach(function (spec) {
      const btn = document.createElement('button');
      btn.className = 'btn ' + spec.variant + ' btn-sm';
      btn.type = 'button';
      btn.dataset.action = spec.action;
      btn.textContent = spec.label;
      /* The visible label leans on the card's title for its subject; the
         accessible name does not get to assume that context. */
      if (spec.aria) btn.setAttribute('aria-label', spec.aria);
      btn.addEventListener('click', function () {
        if (spec.action === 'connect') connectAgent();
        else {
          clearEscalate();
          keepAsking();
        }
      });
      row.appendChild(btn);
    });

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

  function clearLots() {
    const block = document.getElementById('chat-lots');
    if (block) block.remove();
  }

  /* `host` is the bot turn that asked the question. The picker goes inside it,
     ahead of the stamp, so the timestamp and thumbs close the whole turn instead
     of splitting the answer from the rows that finish it.
     Inside the turn rather than after it, because the stamp and thumbs outlive
     the picker: the rows go the moment one is pressed, and the answer stays in
     the transcript to be rated afterwards. Moving the stamp itself below a
     transient element would have taken the thumbs down with it. */
  function renderLotPicker(want, host) {
    clearLots();

    /* A div, not an li: this nests inside the message row rather than sitting
       beside it in the log, and only list items belong in an <ol>. */
    const block = document.createElement('div');
    block.className = 'chat-lots';
    block.id = 'chat-lots';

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
    group.setAttribute('aria-label', KB.LOT_PICKER.legend);

    KB.LOTS.slice(0, LOT_LIMIT).forEach(function (item) {
      /* Resolved through the knowledge base, never here, so the card and the
         answer to the same number typed in cannot disagree. */
      const status = KB.LOT_PICKER.statusFor(item.lot, want);
      const yard = KB.LOT_PICKER.yardFor(item.lot);

      const card = document.createElement('li');
      card.className = 'chat-lot';

      /* Number, vehicle, yard: what the card is, in three lines tight enough to
         read as one block, above the photo rather than beside it. The card is
         220px wide, and a photo taking a column out of that left the model name
         wrapping to three lines. */
      const head = document.createElement('span');
      head.className = 'chat-lot-head';

      /* "#" is fine to look at and wrong to hear: screen readers say "number
         sign" or "pound". The hash is shown and not spoken, "Lot" is both, and
         the number belongs to both.
         This used to be fixed by an aria-label on the row, which a plain <li>
         has no business carrying. */
      const number = document.createElement('span');
      number.className = 'chat-lot-number';
      number.innerHTML = '<span aria-hidden="true">' + KB.LOT_PICKER.lotPrefix +
        '</span><span class="sr-only">Lot </span>';
      number.appendChild(document.createTextNode(item.lot));

      const vehicle = document.createElement('span');
      vehicle.className = 'chat-lot-vehicle';
      vehicle.textContent = item.vehicle;

      /* Which yard the lot is at, in body ink and nothing more. It was a blue
         link the member pressed for the hours, then plain text with an ⓘ beside
         it, and it is now the third line of the record.
         Both of those were a control on a card that has one control. The hours
         are not lost: they still close a typed status answer, gated on `visit`,
         which is where a member asking about collection gets them.
         On every card and not only the ones the member still has to collect
         from, because a delivered lot was still somewhere, and it is doing the
         job the portal's Location column does: telling two lots of the same
         model apart. */
      const where = document.createElement('span');
      where.className = 'chat-lot-where';
      /* A pin in front of it, because the name on its own did not say what kind
         of fact it was: "TX-Dallas" sat under "2022 Volvo XC90 T6 Momentum" in the
         same ink at the same size and read as a third line of the model name.
         A glyph rather than a heavier weight or a darker shade, both of which
         would have made the yard compete with the status for the eye. The mark
         says "place" at a glance and changes nothing about the type.
         aria-hidden: the pin is what the yard name already is, and "image" in
         front of it is noise. */
      where.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true">' +
        '<use href="#icon-pin"></use></svg>';

      const yardName = document.createElement('span');
      yardName.textContent = yard.name;
      where.appendChild(yardName);

      head.appendChild(number);
      head.appendChild(vehicle);
      head.appendChild(where);

      /* The photo is decoration standing in for one: a silhouette on a wash, not
         a vehicle. aria-hidden because the lines above it are what actually
         identify the card, and "image" on a placeholder is noise. */
      const photo = document.createElement('span');
      photo.className = 'chat-lot-photo';
      photo.setAttribute('aria-hidden', 'true');
      photo.innerHTML = '<svg viewBox="0 0 24 24"><use href="#icon-car"></use></svg>';

      /* The answer, and now also the way in. A band across the foot of the card
         carrying the status label, an external-link glyph beside it, and whatever
         qualifies the status on the line below.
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
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-external">' +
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

      /* Photo first, then what the lot is, then the answer that is also the link.
         The photo led the card in the reference and it earns the position: five
         cards in a strip are told apart by the vehicle before anything else is
         read, and a member scanning for their truck finds it faster than they
         find its number. */
      card.appendChild(photo);
      card.appendChild(head);
      card.appendChild(state);

      group.appendChild(card);
    });

    block.appendChild(group);

    /* The way out of a strip that is only ever five cards long. Under the cards
       rather than in the sentence above them, where it competed with them for the
       same glance. */
    const more = document.createElement('p');
    more.className = 'chat-lots-more';
    /* Only the page name is the anchor. "View more lots in" is the sentence
       around it, in body ink, and the thing the member presses is the place they
       are being sent, which is the pair the member portal draws.
       Nodes rather than one innerHTML string, so the page label goes in as text
       and the ampersand in "Payments & logistics" is escaped by the DOM instead
       of relying on a bare & parsing the way it happens to today. */
    more.appendChild(document.createTextNode(KB.LOT_PICKER.more + ' '));

    const moreLink = document.createElement('a');
    moreLink.href = KB.LOT_PICKER.moreHref;
    moreLink.textContent = KB.LOT_PICKER.moreLink;

    /* The glyph goes inside the anchor, so it takes the link's blue and moves
       with it rather than sitting beside it as a second thing on the line.
       aria-hidden: it is the same claim the words already make, and this shelf
       has no "opens in a new tab" wording to pair it with. */
    moreLink.insertAdjacentHTML('beforeend',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-external">' +
      '</use></svg>');
    more.appendChild(moreLink);
    block.appendChild(more);

    host.insertBefore(block, host.querySelector('.chat-meta'));
    scrollToLatest();
  }


  /* The yard as a link that opens where it is and when it is open, the way the
     member portal opens its own location panel from the same word.
     Address and phone are deliberately absent: the portal shows both, and this
     prototype holds neither. Inventing a street a member could drive to is a
     worse fake than an incomplete panel. */
  /* Height by measurement: read, mutate, read, animate the difference. The card
     is the same node throughout, so the only thing that has to be animated is
     the gap between what it was and what it became. */
  function morphEscalate(mutate) {
    const card = document.getElementById('chat-escalate');
    if (!card) {
      mutate();
      return;
    }
    if (reducedMotion.matches || !card.animate) {
      mutate();
      return;
    }

    const from = card.getBoundingClientRect().height;
    mutate();
    const to = card.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1) return;

    card.classList.add('is-morphing');
    const anim = card.animate(
      [{ height: from + 'px' }, { height: to + 'px' }],
      { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
    );
    anim.finished
      .then(function () { card.classList.remove('is-morphing'); })
      .catch(function () { card.classList.remove('is-morphing'); });
  }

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
    showQueue();

    /* Reassurance once the wait stops feeling brief. Real threshold, so under
       the scripted 3.6s handoff below it never fires: lengthen that wait to see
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
    const wait = reducedMotion.matches ? 400 : 3600;
    window.clearTimeout(pendingReply);
    pendingReply = window.setTimeout(function () {
      mode = 'agent';
      replyIndex = 0;
      setAgentChrome(true);
      /* The card collapses into the line that replaces it, so the receipt lands
         where the member was already looking. */
      window.clearTimeout(queueHeartbeat);
      collapseEscalate(function () {
        addNote(KB.ESCALATION.received(KB.ESCALATION.agent.name));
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

  /* Waiting is the same card, retitled. A wait you cannot leave is a trap, so it
     keeps a cancel, and the composer stays live, because a member waiting on a
     live agent may still want Cogent to answer something else in the meantime. */
  function showQueue() {
    const card = document.getElementById('chat-escalate');
    if (!card) return;

    const title = document.getElementById('chat-escalate-title');
    const row = document.getElementById('chat-escalate-actions');
    const taken = row.querySelector('[data-action="connect"]');

    /* Collapse the taken action's width instead of removing it outright: the row
       should close the gap rather than jump. */
    if (taken && taken.animate && !reducedMotion.matches) {
      const width = taken.getBoundingClientRect().width;
      taken.style.overflow = 'hidden';
      taken.animate(
        [
          { width: width + 'px', opacity: 1, paddingLeft: '16px', paddingRight: '16px' },
          { width: '0px', opacity: 0, paddingLeft: '0px', paddingRight: '0px' }
        ],
        { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
      ).finished.then(function () { taken.remove(); }).catch(function () { taken.remove(); });
    } else if (taken) {
      taken.remove();
    }

    morphEscalate(function () {
      card.classList.add('is-waiting');
      title.textContent = '';
      const dots = document.createElement('span');
      dots.className = 'chat-escalate-dots';
      dots.setAttribute('aria-hidden', 'true');
      dots.innerHTML = '<span></span><span></span><span></span>';
      title.appendChild(dots);
      title.appendChild(document.createTextNode(KB.ESCALATION.connecting));

      const decline = row.querySelector('[data-action="dismiss"]');
      if (decline) {
        decline.textContent = KB.ESCALATION.cancelLabel;
        /* Stays SM. It is the same button in the same card, so it keeps the same
           height, radius and type: a control that resizes mid-morph reads as a
           new control, which is the opposite of what one card in two states is
           for. Only the label and the width change. */
        decline.className = 'btn btn-secondary btn-sm';
        decline.dataset.action = 'cancel';
        decline.replaceWith(decline.cloneNode(true));
        row.querySelector('[data-action="cancel"]').addEventListener('click', cancelQueue);
      }
    });

    scrollToLatest();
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
    wrapActions.classList.remove('is-docked', 'is-pair');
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

  /* Submit and "Start new chat" arrange differently by form.
     In the sheet they share a row, the secondary on the left and the primary on
     the right, which is the order every other pair in this shelf takes. Docked
     on a phone the two were a stack of full-width buttons pinned across the
     bottom, and a quiet button directly under a primary one at the same width
     reads as a second, lesser submit rather than a way out. Side by side they
     are plainly two different things, and the bar costs one row instead of two.
     In the popup they stay stacked and the exit stays quiet: there is no pinned
     bar to pay for there, and the actions read as the end of the form.
     Order is set in the DOM rather than with `order`, so focus follows what the
     eye follows. Only the survey's own pair carries data-act, so the post-submit
     Close / Start new chat pair falls through untouched: it is already a row. */
  function layoutWrapActions() {
    const submit = wrapActions.querySelector('[data-act="submit"]');
    const newChat = wrapActions.querySelector('[data-act="new"]');
    if (!submit || !newChat) return;

    const docked = wrapActions.classList.contains('is-docked');
    wrapActions.classList.toggle('is-pair', docked);
    newChat.className = 'btn btn-md ' + (docked ? 'btn-secondary' : 'btn-quiet');
    wrapActions.appendChild(docked ? newChat : submit);
    wrapActions.appendChild(docked ? submit : newChat);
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
    wrapActions.classList.remove('is-pair');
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
    wrapActions.classList.add('is-pair');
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

    /* The subtitle is now the agent's role and nothing else. The AI notice moved
       under the composer, so in Cogent's own mode the slot is empty and the name
       stands alone. Empty means hidden, not blank: a 16px line of nothing still
       takes 16px and would leave the title floating off-centre. */
    subtitle.textContent = isAgent ? agent.role : '';
    subtitle.hidden = !isAgent;
    subtitle.classList.toggle('chat-subtitle-live', isAgent);

    /* One line centres on the avatar; two align to the first line's cap height.
       The class carries which case we are in so the CSS does not have to guess. */
    shelfHead.classList.toggle('has-subtitle', isAgent);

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
  function addNote(text) {
    const note = document.createElement('li');
    /* Vallejo's Badge, Neutral tone. A session event is a changing system state,
       which is exactly what Badge is for, so the pill, the fill, the ink and
       Caption 1 all come from the component rather than being rebuilt here. */
    note.className = 'chat-note badge badge-neutral';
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
    launcher.removeAttribute('data-unread');

    applyModality();
    document.addEventListener('keydown', onKeydown);

    /* A blank conversation shows the empty state and its starter prompts. */
    if (!transcript.length) {
      setEmpty(true);
      setSuggestions(KB.GREETING.chips);
    }

    /* Move focus synchronously: deferring it to rAF loses the race against the
       browser's own focus handling for the click that opened the shelf.
       Desktop lands on the composer; touch lands on Close so the on-screen
       keyboard stays down until the member taps in. */
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    (coarse ? closeBtn : input).focus();

    scrollToLatest();
  }

  function closeShelf() {
    if (!isOpen) return;
    /* Answered surveys do not survive a close, however the close was reached. */
    if (wrapUpSubmitted) startNewChat(false);
    closeConfirm(false);
    isOpen = false;

    document.removeEventListener('keydown', onKeydown);
    launchers.forEach(function (el) { el.setAttribute('aria-expanded', 'false'); });
    releaseModality();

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
