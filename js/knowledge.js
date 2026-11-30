/* ============================================================================
   Cogent: intents
   Every string here follows the Vallejo UX writing guide: sentence case, active
   voice, second person, no hedging, no exclamation marks, no em dashes, en dash
   for ranges, numerals for money, lots, and counts.
   ========================================================================== */

window.COPART_KB = (function () {
  'use strict';

  /* ---- Linked destinations ------------------------------------------------
     Cogent links to a page when the member needs to *do* or *check* something
     there, never as a "read more" appendix to an answer it already gave. The
     Payments & logistics page carries Title status and Transport status per
     lot, which is why the status intents point at it.
     Swap `href` for the real member portal route. It is referenced in one place
     so no intent carries a URL of its own. */
  /* Labels are plain text, not pre-escaped HTML. They were '&amp;', which was
     right while `pageLink()` was the only thing reading them and wrong the moment
     the lot list wanted the same string as a text node: it printed "Payments
     &amp; logistics" on the row. Escaping belongs at whichever end writes HTML,
     not in the copy, so the one string can be read either way. */
  const PAGES = {
    paymentsLogistics: {
      label: 'Payments & logistics',
      href: '/payments-logistics'
    },
    documents: {
      label: 'Documents & forms',
      href: '/account/documents-forms'
    },
    /* Where a rejected or missing document gets replaced. Its own route rather
       than the Documents & forms page, because the two answers that link here
       are telling the member to do something, not to go and look. */
    upload: {
      label: 'Upload a document',
      href: '/account/documents-forms/upload'
    }
  };

  function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* Prototype: links are inert. They keep their href so they stay real links to
     keyboard and screen-reader users, and chat.js swallows the click. No
     target="_blank" and no "opens in a new tab", because neither would be true. */
  function pageLink(page) {
    return '<a href="' + page.href + '">' + escapeHtml(page.label) + '</a>';
  }

  /* ---- Retrieval aliases --------------------------------------------------
     How members phrase a question rarely matches how the knowledge base titles
     it. "Why can't I bid" shares only the word "bid" with "How does bidding
     eligibility work?", which is not enough for scoring to find it among the
     dozens of other entries containing "bid".

     Each alias pins a phrasing to the entry that actually answers it. Kept
     small and deliberate: it covers the questions members phone in about, and
     everything else goes through retrieval on its own merits. */
  const ALIASES = [
    /* The bid-eligibility alias that used to sit here is gone. Every phrase on it
       is now on the `bid-eligibility` intent, and intents are matched before
       retrieval, so the alias could never have fired again: leaving it would have
       been a second source for one question that never answers it. The knowledge
       base entry it pointed at is still reachable by its own wording, which is
       what retrieval is for. Cogent asking "which lot?" and naming the licence is
       the better answer anyway, since the generic article cannot say where the
       member's own documents stand. */
    { phrases: ['why was my payment rejected', 'payment rejected', 'payment declined',
                'payment failed', 'card declined', 'card was declined',
                'my payment didn\u2019t go through', 'my payment didnt go through'],
      entry: 'payment-rejections-overview' },

    { phrases: ['how do i renew my membership', 'renew my membership', 'membership renewal',
                'cancel my membership', 'upgrade my membership', 'buy a membership',
                'how much is membership', 'membership cost'],
      entry: 'membership-type-fees-overview' }
  ];

  /* What the wait is spent on, advanced while Cogent composes. Phrased as the
     activity rather than "Cogent is thinking": the member knows who they are
     talking to, and the useful part is what is happening to their question. */
  const THINKING = ['Thinking', 'Fetching your account', 'Checking records'];

  /* The empty state, shown before the member's first message rather than as an
     opening turn: an unanswered greeting bubble reads as a message that needs
     replying to, which is not what a blank conversation is. */
  /* The starter prompts are the reasons members phone Copart most, so the empty
     state opens on what they were most likely about to ask. Each one is phrased
     to match its intent exactly, since tapping a chip sends the label verbatim. */
  const GREETING = {
    title: 'What can I help with, Maitri?',
    body: 'Ask about your account, bidding, payments, titles, or transport.',
    chips: [
      'Why can’t I bid?',
      'Where is my title?',
      'Where is my lot?',
      'Why was my payment rejected?',
      'How do I renew my membership?'
    ]
  };

  /* Fallback when nothing scores above the match threshold. */
  /* First miss: offer the topics Cogent does cover, with the agent as an out. */
  const FALLBACK = {
    body:
      '<p>I don’t have an answer for that one. Pick a topic below, or ask ' +
      'about registration, bidding, fees, payment, titles, or pickup.</p>',
    chips: [
      'How do I register?',
      'What fees will I pay?',
      'When is payment due?',
      'Talk to a live agent'
    ]
  };

  /* Second miss in a row, stop suggesting topics and lead with the handoff.
     Two failures is enough evidence that the member wants something Cogent
     does not hold, and making them ask for a person is where support chat
     earns its bad reputation. */
  const FALLBACK_REPEAT = {
    body:
      '<p>That’s still outside what I can answer.</p>',
    escalate: true,
    chips: []
  };

  /* ---- Live agent handoff -------------------------------------------------
     Member support hours are Monday–Friday, 6:00 AM–8:00 PM CT and Saturday,
     8:00 AM–5:00 PM CT. `hours` drives the availability check in chat.js, so
     the routing and the copy can never disagree. Sunday is absent = closed. */
  /* Who is speaking. The header subtitle names it in both modes, "AI chatbot"
     under Cogent and "Live agent" under Maya: one slot, one job, always answering
     "who am I talking to". The caveat, "AI responses may be inaccurate", sits
     under the composer and goes away while a person is answering. */
  /* Per-answer feedback, on Cogent's turns only. A person's replies are rated
     once at the end by the survey; rating Maya line by line would be asking a
     member to grade someone mid-conversation. */
  const RATING = {
    up: 'Good response',
    down: 'Bad response',
    /* Said once, quietly, and only after the first vote of a session: an
       acknowledgement on every thumb turns a one-tap signal into a dialogue. */
    thanks: 'Thanks for the feedback',

    /* Thumbs down opens a card and asks what went wrong; thumbs up says thank
       you and stops. That asymmetry is deliberate and is what Gemini does: a
       good answer needs no explanation, and a bad one is only useful if we know
       which way it was bad.
       Four reasons, and they are ours rather than Gemini's: "offensive" and
       "personalisation" describe a general assistant, and the ways this one
       fails a member are being wrong, being off-topic, or being unclear.
       "Out of date" was a fifth and is gone: a member cannot tell a stale answer
       from a wrong one, so it collected the same votes as "Not accurate" while
       reading like a question about our documentation rather than about the
       answer they just got. "Other" catches the rest without pretending the list
       is complete.
       These are Chips, but they are not suggestions, so CHIP_LIMIT does not
       apply: a suggestion chip is a thing the member could say, and capping
       those at three keeps the row from reading as a menu. This is a menu. */
    reasons: {
      title: 'What went wrong?',
      body: 'Your feedback helps us improve Cogent.',
      close: 'Close',
      options: [
        'Not accurate',
        'Didn’t answer my question',
        'Hard to understand',
        'Other'
      ],
      /* "Other" is the one reason that says nothing on its own, so it is the one
         that opens a field instead of closing the card. Everything else is the
         answer; this one is only the start of it. */
      otherLabel: 'Other',
      otherPlaceholder: 'Tell us what went wrong',
      otherSubmit: 'Submit'
    }
  };

  const ASSISTANT = {
    name: 'Cogent',
    /* Under the name in the header, where the agent's own role goes once a
       person takes over. Sentence case, like "Live agent". */
    role: 'AI chatbot',
    subtitle: 'AI responses may be inaccurate.'
  };

  const ESCALATION = {
    agent: { name: 'Maya', initials: 'M', team: 'Member support', role: 'Live agent' },

    timeZone: 'America/Chicago',
    hours: { 1: [6, 20], 2: [6, 20], 3: [6, 20], 4: [6, 20], 5: [6, 20], 6: [8, 17] },
    hoursLabel: 'Monday–Friday, 6:00 AM–8:00 PM CT and Saturday, 8:00 AM–5:00 PM CT',

    /* One noun for the people, and it is "live agent". The escalation matcher
       below already listens for "live agent", "talk to an agent" and "speak to
       an agent", because those are the phrases members actually type: the flow
       was recognising the member's word and then answering in a different one.
       Three nouns, three jobs, no overlap. "live agent" is the role and goes on
       every control and status line here. "member support" is the department and
       appears in sentences only, never on a button. The name is the person, and
       takes over once there is one. */

    /* Stating the wait up front is what makes the choice a real one. Nobody can
       decide between waiting and reading an article without knowing the cost.
       It stays on its own line in both states rather than moving onto the
       button: a number that moves is a number you have to find again. */
    waitLabel: 'Estimated wait: 1–2 min',

    /* What the agent's typing row says. Not a phase like Cogent's, which names
       the lookup it is doing: a person is composing a sentence and there is only
       one thing to report. It names her, "Maya is typing", so a member reading
       the transcript rather than the header still knows who is on the other end,
       and the one line serves both the eye and the screen reader. A function so
       the name comes from agent.name and cannot drift from the header's, the way
       `received` and `greeting` take it. */
    typing: function (name) {
      return name + ' is typing';
    },

    /* No offer step: asking for a person, or a repeat miss, opens straight on
       the connecting card. It used to ask first, "Talk to a live agent" with a
       Cancel / Wait pair, and the designer cut it, since a member who asked has
       already decided and the queue's own cancel is the way back out. */
    connecting: 'Connecting you to a live agent',

    /* A heartbeat, not a progress bar. The wait is an estimate, so a bar that
       fills to the end and keeps waiting is a broken promise, which is worse
       than no promise. The wait line updates instead: same 14/20 line, same
       height, nothing reflows, and it claims nothing about progress. */
    stillWaiting: 'Still in the queue, thanks for waiting',
    cancelLabel: 'Cancel request',
    cancelled: 'Request cancelled',

    /* Reassurance the member's typing was not wasted, said by the product rather
       than claimed by the person they just met. It replaces the middle of the
       greeting, which is why the greeting below is one line shorter.

       It is also the opening bracket of the agent stretch, so there is no
       separate "started" note: this line already says a person joined, and a
       second centred line under it saying the same thing was just noise. Its
       closing half is `ended` below, matched on the name. */
    received: function (name) {
      /* Short enough to sit on one line inside the badge. The full sentence
         wrapped to two, and a two-line pill reads as a paragraph someone typed
         rather than a system event. */
      return name + ' joined and can see your chat';
    },

    greeting: function (name) {
      return '<p>Hi, I’m ' + name + ' from member support. What can I help you sort out?</p>';
    },

    /* Closed: routing has to send them somewhere that still works. */
    offline:
      '<p>Member support is closed right now. We’re open ' +
      'Monday–Friday, 6:00 AM–8:00 PM CT and Saturday, 8:00 AM–5:00 PM CT.</p>' +
      '<p>Raise a ticket and member support will reply when we open.</p>',
    offlineChips: ['Keep asking Cogent'],
    offlineLinks: [
      { label: 'Create a support ticket', href: '#main' },
      { label: 'Email member support', href: '#main' }
    ],

    /* No backend: the agent side is scripted. Replies cycle so a demo
       conversation does not repeat the same line twice in a row. */
    /* The one line the agent says that is not a reply to anything. It goes out
       when the member closes the panel mid-conversation, which is what a person
       on the other end would actually do: check whether someone is still there.
       It promises nothing about how long the chat stays open, because nothing
       here models a timeout and a number a member might rely on is not ours to
       invent. */
    awayReply: 'Are you still there? Let me know if you would like me to keep looking into this.',

    replies: [
      '<p>Thanks. Let me pull that up on your account.</p>',
      '<p>Understood. Can you give me the lot number so I can check the record?</p>',
      '<p>I’ve made a note of that. Give me a moment while I check with the yard.</p>',
      '<p>That one I can sort out for you. I’ll follow up by email once it’s done.</p>'
    ],

    /* The label on the header control. Not a chip: ending a chat is something
       you do to the session, not something you say to the person. */
    ended: function (name) { return 'Chat with ' + name + ' ended'; },

    /* ---- Post-chat wrap-up -------------------------------------------------
       Shown once, after the agent stretch closes, because that is the thing
       being rated. Never after a Cogent-only conversation: the member did not
       agree to a session with anyone, so there is nothing to score.

       Rebuilt from the live Copart end-of-chat screen. Four departures from it,
       each one a rule this shelf already follows:

       No exclamation mark on the title. The Vallejo writing guide rules them
       out, and a thank-you does not need one to be warm.

       No red asterisk on the required questions. Vallejo says so in the source,
       beside .field-optional: "(Optional)" is plain inline text, NEVER a
       required star. So the optional field is the one that gets marked and the
       rest are required by default, which is the smaller amount of ink either
       way, since two of three fields here are required.

       Sentence case throughout, so "RATE YOUR EXPERIENCE" is "Rate your
       experience".

       The questions are shorter and active. "Are you satisfied with the
       information provided during the chat session?" is passive, and it says
       "chat session" to someone already looking at the chat session.

       Five stars, low to high, as in the reference. Vallejo ships no star, so the
       pair is drawn page-local in index.html to the system's icon conventions
       rather than added to the vendored sprite: the shelf may extend the system,
       but it does not edit it.
       Stars fill cumulatively, which is what the shape means everywhere else:
       picking the fourth lights four. Each one still carries a word as well as a
       count, because "4 stars" alone leaves the member deciding whether four is
       good. The end captions come from the reference and earn their place: they
       say which end is which without making anyone hover to find out. */
    survey: {
      title: 'Thanks for chatting with us',

      /* Both fake. No file is written and no mail is sent: see the note in
         CLAUDE.md. They behave as though they worked, which is how every other
         stub in this prototype behaves.
         The address is a placeholder on the RFC 2606 reserved domain, and it is
         deliberately not a copart.com one: a receipt naming a plausible internal
         mailbox is the kind of fake that gets mistaken for a real integration.
         It is the member's own address in the real thing, read from the session
         rather than written here, and it matches the name in the page header so
         the demo does not contradict itself. */
      memberEmail: 'a.castellano@example.com',
      transcript: {
        heading: 'Chat transcript',
        /* Accessible names now, not visible labels: the controls are icon-only,
           so these are the whole of what a screen reader gets and they have to
           say what the icon is only implying. */
        download: 'Download transcript',
        email: 'Email transcript to me',
        downloaded: 'Transcript downloaded',
        /* Naming the address is the whole point of the receipt: "sent to your
           email" tells a member nothing they can check, and the one thing they
           would want to know is which of their addresses it went to. */
        emailed: function (address) { return 'Transcript sent to ' + address; },
        dismiss: 'Dismiss'
      },

      scale: { low: 'Poor', high: 'Excellent' },
      questions: [
        { id: 'information', label: 'Was the information helpful?' },
        { id: 'agent', label: function (name) { return 'How did ' + name + ' do?'; } }
      ],
      options: [
        { label: 'Very poor', value: 1 },
        { label: 'Poor', value: 2 },
        { label: 'Okay', value: 3 },
        { label: 'Good', value: 4 },
        { label: 'Excellent', value: 5 }
      ],

      comments: {
        label: 'Anything else?',
        optional: '(Optional)',
        placeholder: 'Tell us more'
      },

      submit: 'Submit',
      /* One line, and the last thing the shelf says. It replaces a pair of status
         badges: two of them for one event read as two events, and the second
         ("ask Cogent any time") was inviting someone back into a panel that is
         about to close itself. */
      submitted: 'Thank you for your feedback',
      /* What is left to do once the feedback is in. Close is the primary and
         sits on the right, where this shelf puts every primary: the member ended
         the chat, then answered the questions we asked on the way out, so
         leaving is what they are almost certainly here to do. Making the second
         chat the prominent one would be optimising for another conversation over
         the one intention they have actually stated. */
      close: 'Close',
      newChat: 'Start new chat'
    },
    endLabel: 'End chat',
    /* Replaces "End chat" in the header once the chat has ended. Same slot, same
       button: it is the one control that acts on the session as a whole, and
       what that means changes with the state the session is in. */
    newChatLabel: 'Start new chat'
  };

  /* Each intent scores against the member's message:
       phrases (6): a whole question stem, so near-unambiguous
       strong  (4): a token that identifies THIS intent and no other
       terms   (2): a token that is merely related to it
     The strong tier exists because topic nouns are shared across intents while
     intent verbs are not: "can I cancel a bid" carries both "cancel" and "bid",
     and without the split the two intents tie and array order decides. */
  /* This block sits above INTENTS deliberately. `document-status` builds its body
     from DOCUMENTS at load, and a `const` declared further down the file is in its
     temporal dead zone when INTENTS is constructed: putting these after INTENTS
     threw "Cannot access 'DOCUMENTS' before initialization" and took the whole
     shelf down with it. `pickStatus` is safe to call from here because it is a
     function declaration and hoists; a const would not be. */
  /* ---- Documents and bid eligibility -------------------------------------
     Two use cases that share one set of facts: what the member has on file.
     Fake, like the rest. In the real thing this is the account's document
     record, read from the session.
     ---------------------------------------------------------------------- */

  /* Only the documents that need something done to them, which is the whole
     list this shelf carries. Copart holds more than this on an account, a photo
     ID and whichever business licence applies, and the ones that are approved
     and on file are not worth a line each: a member asking about their documents
     is asking what is wrong, and a list where most rows say "fine" buries the two
     that do not. The answer closes by saying the rest are on file, which is the
     one sentence those rows were worth.
     Two statuses, `Rejected` and `Pending review`, and no third. There is no
     approved state here because nothing approved appears in this list.
     Sentence case, like every other status label in the shelf, including the
     portal's own title and transport lists. The source writes this one
     "Pending Review".
     `why` is only on the rejected one, and it is not invented: the reasons a
     photo ID comes back are in the knowledge base under Veriff partial approval,
     and "screen shot upload" is one of them. There is deliberately no "reviews
     take N days" on the pending one, because the knowledge base does not say and
     a number a member might plan around is not ours to make up. */
  const DOCUMENTS = [
    { name: 'Government-issued photo ID', status: 'Rejected', when: 'Aug 18',
      why: 'the file uploaded was a screenshot' },
    { name: 'Dealer license', status: 'Pending review', when: 'Aug 20' }
  ];

  /* The business licence types, which are the knowledge base's own four:
     "Dealer | Dismantler | Exporter | General business". Hashed by lot number
     the way the statuses are, so the same lot always needs the same licence and
     two lots can need different ones, which is true to how it works: eligibility
     is decided by the member's licence type, the state the lot is in and its
     title type, not by anything about the member alone. */
  const LICENCES = [
    'Dealer license',
    'Dismantler license',
    'Exporter license',
    'General business license'
  ];

  function licenceFor(lot) {
    return pickStatus(LICENCES, lot, 5);
  }

  /* Whether the member already has the licence a lot wants, and in what state.
     Returns undefined when it is not in DOCUMENTS at all, which is the answer
     "you do not have one on file". */
  function docFor(name) {
    return DOCUMENTS.filter(function (d) { return d.name === name; })[0];
  }

  /* The upload link, a plain inert link in both places it appears: mid-sentence
     in the eligibility answer ("Upload your X and we will review it") and on its
     own line under a rejected document ("Upload a replacement here"), where the
     caller puts it after a <br>. It used to draw a trailing chevron on the
     documents line, the lot-card band's "go here" mark; that is gone at the
     designer's call, so the link carries the direction in its words ("here")
     rather than a glyph, the way every other link in the shelf does. */
  function uploadLink(text) {
    return '<a href="' + PAGES.upload.href + '">' + escapeHtml(text) + '</a>';
  }

  /* What the member has outstanding. Built once, at load, because DOCUMENTS does
     not change: an intent `body` is a string, and this is the one intent whose
     string comes from data rather than from copy. */
  function documentLines() {
    const rows = DOCUMENTS.map(function (d) {
      const head = '<strong>' + escapeHtml(d.name) + '</strong> is <strong>' +
        escapeHtml(d.status) + '</strong>, ' + escapeHtml(d.when) + '.';
      return d.why
        ? '<p>' + head + ' It came back because ' + escapeHtml(d.why) + '.<br>' +
          uploadLink('Upload a replacement here') + '</p>'
        : '<p>' + head + ' Nothing to do while it is in review.</p>';
    });

    /* Spelled out, because it opens the sentence: "2 documents on your account"
       is the one place in the shelf a digit would start a line of prose. Falls
       back to the numeral above five, which this list will not reach and which
       reads fine mid-sentence anyway. */
    const words = ['no', 'One', 'Two', 'Three', 'Four', 'Five'];
    const n = DOCUMENTS.length;
    const count = n === 1
      ? 'One document on your account needs attention.'
      : (words[n] || n) + ' documents on your account need attention.';

    return '<p>' + count + '</p>' + rows.join('') +
      '<p>Everything else is on file.</p>';
  }

  /* Why one lot will not take a bid. Keyed to the lot, because that is where the
     answer lives: the licence a lot wants comes from its state and its title
     type, so the member can be eligible for one lot and not the next, and an
     account-level answer cannot explain that.
     It names the licence, says where the member stands on it, and sends them to
     upload. Three sentences, in that order, because that is the order the
     question is asked in. */
  const ELIGIBILITY = {
    reply: function (lot) {
      const name = licenceFor(lot);
      const held = docFor(name);

      const head = '<p>Bidding on lot #' + lot + ' needs an active <strong>' +
        escapeHtml(name) + '</strong>. Which licence a lot asks for comes from ' +
        'the state it is in and its title type, so it can differ from one lot ' +
        'to the next.</p>';

      /* Two endings, and the difference is whether we are already holding it.
         Telling a member to upload a licence that is sitting in review is how a
         demo sends someone to do a thing twice. */
      const rest = held
        ? '<p>Yours is <strong>' + escapeHtml(held.status) + '</strong>, ' +
          escapeHtml(held.when) + '. You will be able to bid on this lot once ' +
          'it is approved.</p>'
        : '<p>You do not have one on file. ' +
          uploadLink('Upload your ' + name) + ' and we will review it.</p>';

      return head + rest;
    },
    chips: ['What documents need attention?']
  };

  /* ---- Control intents ----------------------------------------------------
     What the knowledge base cannot answer. Account status is about one member's
     lot, escalation is a flow rather than a fact, and the social turns are not
     questions. Everything topical is retrieved from the knowledge base instead,
     so there is one source for it and no second copy to drift.
     Matched before retrieval; see match() in chat.js. */
  const INTENTS = [
    {
      id: 'title-status',
      /* What a bare lot number sent next should be read as, and whether this
         intent puts the lot strip up. They were a chain of ternaries on the
         intent id in chat.js, which meant adding a third lookup meant editing
         the flow rather than the data. `cards` is separate from `lookup` because
         the third one, eligibility, wants the number and not the strip: those
         five cards are lots the member has already won, and a lot they cannot
         bid on is not among them. */
      lookup: 'title',
      cards: true,
      phrases: ['where is my title', 'wheres my title', 'where\u2019s my title',
                'my title status', 'title status', 'status of my title',
                'havent received my title', 'have not received my title',
                'when will my title arrive', 'track my title'],
      /* Naming what the cards are is the point: "pick one below" left a member
         wondering why these and not the lot they were thinking of.
         It names the status too, which it did not before. The two intents put up
         the same strip of cards and the cards look identical either way, so the
         only thing saying whether these are title statuses or transport ones was
         the question the member had already stopped looking at.
         The typed route stays, and stays second, because a member holding the
         number should not have to hunt a strip for it, and the strip is only the
         most recent five.
         Two sentences rather than one joined by "or", because the line was doing
         two jobs: saying what is on screen and saying what else can be done. It
         also said "below" twice, pointing at two different places, the cards for
         the first and the composer for the second, so a member sent below once
         was sent below again to somewhere else. Both are gone. Vallejo's writing
         guide asks for active voice and names "Below is..." style inversion as
         what to avoid, and it asks for the imperative on an instruction, which
         is why "you may type" is now "enter": "may" grants permission nobody
         needs and reads as the hedging the guide rules out.
         No number in it. "Five" would be accurate today and is a promise about
         two constants at once, LOTS here and LOT_LIMIT in chat.js, so a sixth lot
         or a changed limit would make the sentence wrong. "Most recently" already
         carries the ordering, which is the part that answers "why these?". */
      body:
        '<p>These are your most recently won lots and their title status. ' +
        'To check a different lot, enter its number.</p>',
      chips: ['When do I get the title?']
    },

    {
      id: 'lot-status',
      lookup: 'transport',
      cards: true,
      phrases: ['where is my lot', 'where is my vehicle', 'where is my car',
                'wheres my car', 'where\u2019s my car', 'my transport status',
                'transport status', 'delivery status', 'track my vehicle',
                'track my delivery', 'when will my vehicle arrive',
                'when will my car be delivered', 'has my car shipped'],
      /* The title intent's line, with the status renamed. The two are deliberately
         one sentence apart: the strip is identical either way, so the status name
         is the only thing telling a member which axis they are reading. */
      body:
        '<p>These are your most recently won lots and their transport status. ' +
        'To check a different lot, enter its number.</p>',
      chips: ['When can I pick up?', 'Can Copart ship it?']
    },

    {
      id: 'payment-status',
      lookup: 'payment',
      cards: true,
      /* `phrases` only, and that is the whole safety argument for this intent.
         Intents are matched before the knowledge base is reached, phrases are
         unanchored substrings worth 6 against a threshold of 2, and payment is
         the single largest topic in the KB, roughly eighty entries. One loose
         `strong` or `terms` token here, `payment` or `pay` or `fee` or `balance`,
         would shadow all of them permanently and there would be nothing in the
         logs to say why.
         So every phrase below is possessive and lot-scoped, and three substrings
         are specifically forbidden however tempting they look. `payment due`
         would swallow the "When is payment due?" chip, which is a KB question and
         is offered by this very intent. `my payment` would swallow the
         payment-rejection alias and with it the "Why was my payment rejected?"
         chip. And any bare money word would swallow the policy answers about
         methods, fees and deadlines, which are the questions most members asking
         about payment are actually asking. */
      phrases: ['payment status', 'my payment status', 'payment status for my lot',
                'how much do i owe', 'what do i owe', 'is my lot paid',
                'have i paid for my lot', 'amount due on my lot', 'my lot balance',
                'outstanding balance', 'my lot invoice', 'is my vehicle paid for'],
      /* Names the axis, like its two neighbours, and then the ordering, which they
         do not have to. Their strips are the account's own order, so there is
         nothing to explain; this one is resorted, and a member who reads "most
         recently won" above five cards that are plainly not in that order is owed
         the sentence that says so.
         "Most urgent first" rather than "most owed first": the sort leads on
         state, not amount, so a sentence promising the biggest figure first would
         be wrong the moment a small overdue lot outranks a large due one, which is
         exactly the case the ordering exists to produce. */
      body:
        '<p>These are your most recently won lots and their payment status, ' +
        'most urgent first. To check a different lot, enter its number.</p>',
      /* Both point back out at the knowledge base, which is where payment policy
         lives: this intent answers what one lot owes and nothing else. Neither
         string substring-matches any phrase above, so pressing one reaches the KB
         and the rejection alias rather than looping back here. */
      chips: ['When is payment due?', 'Why was my payment rejected?']
    },

    {
      id: 'bid-eligibility',
      /* The lot number is the whole answer here, so this intent asks for one and
         reads the next bare number as an eligibility question. No strip: the five
         cards are lots already won, and a lot the member cannot bid on is not one
         of them, so putting them up would answer a question nobody asked. */
      lookup: 'eligibility',
      phrases: ['i am not eligible', 'i\u2019m not eligible', 'im not eligible',
                'not eligible to bid', 'not eligible for this lot', 'bid eligibility',
                'why am i not eligible', 'why can\u2019t i bid', 'why cant i bid',
                'unable to bid', 'cannot bid', 'can\u2019t place a bid',
                'cant place a bid', 'bidding is blocked', 'not allowed to bid',
                'why am i blocked', 'can\u2019t bid on this lot',
                'cant bid on this lot', 'what license do i need'],
      /* Asks for the number rather than guessing. Every one of these phrasings
         arrives without one, since the member is looking at a lot page and the
         shelf cannot see it. Naming what the number buys them is what stops the
         question reading as a stall. */
      body:
        '<p>Which lot? Send me the lot number and I will tell you which licence ' +
        'it needs and where yours stands.</p>',
      chips: ['What documents need attention?']
    },

    {
      id: 'document-status',
      phrases: ['my documents', 'document status', 'what documents need attention',
                'are my documents approved', 'is my id approved', 'my id status',
                'my license status', 'was my document rejected',
                'why was my document rejected', 'document rejected',
                'my license was rejected', 'pending review', 'upload a document',
                'how do i upload a document'],
      /* Built from DOCUMENTS at load, not written out here, so the list and the
         answer cannot drift. It is the only intent body in this file that is
         computed rather than copy. */
      body: documentLines(),
      chips: ['Why am I not eligible to bid?']
    },

    {
      id: 'human',
      phrases: ['talk to a person', 'speak to someone', 'customer service', 'contact support',
                'real person', 'live agent', 'live chat', 'phone number', 'talk to an agent',
                'speak to an agent', 'connect me to', 'human being'],
      strong: ['agent', 'representative', 'support', 'phone', 'human', 'someone'],
      terms: ['rep', 'call', 'email', 'person', 'operator', 'advisor'],
      /* Handled by the escalation flow in chat.js, which renders the offer
         block directly. Asking for a person needs no reply restating that a
         person is available. */
      escalate: true,
      body: '',
      chips: []
    },

    {
      id: 'thanks',
      phrases: ['thank you', 'thanks', 'that helps', 'got it', 'appreciate it'],
      strong: ['thanks'],
      terms: ['thankyou', 'cheers', 'perfect'],
      body: '<p>Glad that helped. Ask any time. I’m here whenever you need a hand.</p>',
      chips: ['How does bidding work?', 'What fees will I pay?']
    },

    {
      id: 'greeting',
      phrases: ['hello', 'hi there', 'good morning', 'good afternoon', 'hey there'],
      strong: ['hello'],
      terms: ['hi', 'hey', 'yo'],
      body: '<p>Hi. Ask me about registration, bidding, fees, payment, titles, or pickup.</p>',
      chips: ['How do I register?', 'How does bidding work?', 'When is payment due?']
    }
  ];

  /* ---- Lot status ---------------------------------------------------------
     Title statuses and their explanations come from the Title status verbiage
     doc, which is the source of truth for both the displayed name and the info
     tooltip. `when` is the date the row carries; `note` is the tooltip, lightly
     rewritten into Vallejo's voice (active, "we" for Copart, "you" for the
     member) without changing what it says.

     Transport statuses still come from the Payments & logistics design, since
     the verbiage doc covers titles only. */
  /* The title ladder, from the member portal's own status list. Every label and
     every date is the design's; the sentence under each is ours, since the source
     shows a badge and a "View doc" link rather than an explanation.
     "N/A;" is dropped from the last one. It is the table saying the column does
     not apply to a lot that sells on a bill of sale, and in "the title status is
     N/A; Bill of sale only" it is read twice.
     'visit' marks the one state where the member can still collect the title from
     the yard, which is what decides whether the answer ends with an address. */
  const TITLE_STATUSES = [
    { label: 'Awaiting from seller',
      note: 'We\u2019re waiting for the title document from the seller. Processing takes 30 days from the sale date.' },
    { label: 'Awaiting from state', when: 'expected by Aug 20',
      note: 'We\u2019re waiting for the title document from the state. Processing takes 30 days from the sale date.' },
    /* The one that can still end at the yard: the other Take action is mail only,
       which is the whole difference between them in the source. */
    { label: 'Take action', visit: true,
      note: 'Your title is ready. Choose whether to collect it from the yard or have it mailed.' },
    { label: 'Take action', when: 'mail only',
      note: 'Your title is ready. This one can only be mailed, not collected.' },
    { label: 'Mail hold', when: 'awaiting lot payment',
      note: 'We cannot mail the title until the lot is paid in full.' },
    { label: 'Mail ordered',
      note: 'We\u2019ve processed the title and started the mailing process.' },
    { label: 'Fedex label created', when: 'Aug 20',
      note: 'We\u2019ve created the shipping label for your title.' },
    { label: 'In transit to member', when: 'arriving Aug 21\u201323',
      note: 'We\u2019ve mailed the title and it is on its way to you.' },
    { label: 'In transit to lender', when: 'arriving Aug 21\u201323',
      note: 'We\u2019ve mailed the title to your lender, since the lot is financed.' },
    { label: 'Delivered to member', when: 'Sep 6',
      note: 'We\u2019ve delivered the title to you.' },
    { label: 'Delivered to lender', when: 'Sep 6',
      note: 'We\u2019ve delivered the title to your lender, since the lot is financed.' },
    { label: 'Member picked up', when: 'Sep 6',
      note: 'You or an authorized representative collected the title from the sale yard.' },
    { label: 'Transporter picked up', when: 'Sep 6',
      note: 'Your transporter collected the title from the sale yard.' },
    { label: 'Bill of sale only',
      note: 'This lot is not title-eligible, so it sells on a bill of sale.' }
  ];

  /* Every one carries a note now, where before none did. The lot rows put the
     status on the card and an info button beside it, and a button that appears on
     a title row and never on a transport row reads as broken rather than as
     "there is nothing to add". Written to match the title notes above: each one
     says what the label means, and none of them introduces a fact the label did
     not already carry. Like those, they are ours, not the source's. */
  const TRANSPORT_STATUSES = [
    /* "delivery $100.34 or pickup", not "delivery costs $100.34, or collect it
       yourself". This one `when` is the only one carrying a choice rather than a
       date, and written out it was the longest line on any row by half again,
       wrapping to two and burying the number the member is deciding on. The terse
       form is the portal's own register for a cell, and the sentence under it,
       "pay for delivery, or arrange to collect it yourself", is where the words
       belong. Lower case like every other `when`, so `statusLine()` still runs it
       on from the label and `whenLine()` still raises it for a line of its own. */
    { label: 'Take action', when: 'delivery $100.34 or pickup', visit: true,
      note: 'Choose how this lot leaves the yard: pay for delivery, or arrange to collect it yourself.' },
    { label: 'Self pickup scheduled', when: 'for Sep 28, 2:00 PM CT', visit: true,
      note: 'You have an appointment to collect this lot from the yard yourself.' },
    { label: 'Self pickup complete', when: 'Sep 10',
      note: 'You or an authorized representative collected this lot from the yard.' },
    { label: 'Transporter emailed', when: 'yet to be scheduled',
      note: 'We\u2019ve sent your transporter the lot details. They book the time with the yard.' },
    { label: 'Transporter scheduled', when: 'for Sep 8, 2:00 PM CT',
      note: 'Your transporter has an appointment to collect this lot from the yard.' },
    { label: 'Transporter arrived', when: 'Sep 6, 2:00 PM CT',
      note: 'Your transporter reached the yard and collection is under way.' },
    { label: 'Transporter complete', when: 'Sep 6',
      note: 'Your transporter collected this lot from the yard.' },
    { label: 'Delivery hold', when: 'awaiting payment',
      note: 'We cannot book delivery until the lot is paid in full.' },
    { label: 'Delivery ordered',
      note: 'We\u2019ve received your delivery order and are assigning a carrier.' },
    { label: 'Delivery carrier assigned', when: 'arriving Aug 21\u201323',
      note: 'A carrier has taken the job and is booked to deliver this lot.' },
    { label: 'Delivery in transit', when: 'arriving Aug 21\u201323',
      note: 'This lot has left the yard and is on its way to you.' },
    { label: 'Delivered', when: 'Aug 1',
      note: 'This lot reached the delivery address.' }
  ];

  /* The third axis, and the only one that is not the portal's own list. Title and
     transport are 14 and 12 labels transcribed from the member portal; payment is
     three states from the design, so it is keyed by name rather than indexed.
     That is not a stylistic difference. Two of the three labels read "$2,211.55
     due" and "$20.34 overdue", so the label is the lot's own amount and cannot be
     a stored string the way "Mail ordered" can. Only the note is fixed per state,
     and `paymentFor()` builds the rest.
     The two unpaid notes say what being unpaid **blocks**, and it is the same
     claim the other two axes already make from their own side: 'Mail hold' and
     'Delivery hold' in the lists above carry "We cannot mail the title until the
     lot is paid in full" and "We cannot book delivery until the lot is paid in
     full". It names both, because the state cannot know which of the two is
     holding this lot. The wording is **not** quoted from them, at the designer's
     call: the second half reads "arrange transport", where `Delivery hold` says
     "book delivery". Deliberate, and both unpaid notes carry it, so the two cards
     in one strip cannot say the same thing two ways. Payment is the axis a member
     reads before anything has been arranged, so "book" presumes a delivery that
     may not be ordered yet, while the transport status is by definition already on
     a lot with an order in flight. If those notes are reworded, reword them
     together.
     What the overdue note does **not** name is a penalty. No late fee is modelled
     anywhere here, and a charge a member might plan around is not ours to invent,
     for the same reason the pending document carries no turnaround time. */
  const PAYMENT_STATES = {
    /* No note: `paymentLine()` writes the paid answer as one sentence. */
    paid: {},
    due: { note: 'We cannot mail the title or arrange transport until the lot is paid in full.' },
    overdue: { note: 'The due date has passed. We cannot mail the title or arrange transport ' +
      'until the lot is paid in full.' }
  };

  /* For a number the member typed in that is not one of their five won lots. The
     order is the list `pickStatus` indexes into, so it is data, not decoration. */
  const PAYMENT_ORDER = ['due', 'overdue', 'paid'];

  /* Dates for a hashed lot's due state. Authored literals picked by the same hash,
     like every other date in these fixtures: nothing here computes a date, and a
     due date counted forward from today would make the demo read differently in
     a month. */
  const PAYMENT_DATES = ['Dec 12', 'Jan 9', 'Feb 6'];

  /* How urgent each state is, and so what order the strip runs in: overdue, then
     due, then paid, with the amount only breaking ties inside a state. Separate
     from `PAYMENT_ORDER` above, which exists to be indexed by a hash and whose
     sequence means nothing. Two lists rather than one sorted by rank, because
     reordering the hashed one would silently reassign every typed lot's state. */
  const PAYMENT_RANK = { overdue: 0, due: 1, paid: 2 };

  const MONEY = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD'
  });

  /* Amounts are stored as integer cents so the strip's sort is exact and a
     rounding error cannot put two cards in the wrong order. This is the one place
     they become words. */
  function money(cents) {
    return MONEY.format(cents / 100);
  }

  /* Derived from the lot number rather than drawn at random, so asking about the
     same lot twice gives the same answer, the way a real lookup would.
     Split out from `pickStatus` because the payment axis needs the raw number as
     well as a list index: it hashes once for the state and again for the amount,
     and recomputing the loop in a second place is how the two drift apart. */
  function lotHash(lot) {
    let hash = 0;
    for (let i = 0; i < lot.length; i += 1) {
      hash = (hash * 31 + lot.charCodeAt(i)) >>> 0;
    }
    return hash;
  }

  function pickStatus(list, lot, salt) {
    return list[(lotHash(lot) + salt) % list.length];
  }

  /* The member's most recently won lots, for the carousel that answers "which
     lot?" when they do not have the number to hand. Fake, like every other record
     here: in the real thing this is the account's own won inventory, newest
     first, read from the session.
     Five, and `LOT_LIMIT` in `chat.js` is what holds the strip to five however
     long this list gets. There is a ceiling on it for the same reason there is
     one on the chips: the sentence above calls these the recent ones, which is a
     promise about ordering and length, and a strip long enough to keep scrolling
     stops being "your most recent" and starts being inventory. That is what the
     Payments & logistics link is for. They are all in one metro because the
     account in the page header is one buyer.
     The numbers matter more than they look: LOT_NUMBER hashes them for status, so
     each of these gives a stable answer, and they are chosen so all five differ on
     both axes, no two cards carrying the same title status or the same transport
     status. It is a real trap and it has been hit twice: when 'Unavailable' left
     TRANSPORT_STATUSES the list went from 13 to 12, the numbers collided mod 12,
     and every row answered 'Transporter scheduled'. Recheck the whole set if
     either list changes length again, and when adding a lot check it against both
     lists, not just the one you happen to be looking at.
     That invariant binds **title and transport only**, and payment replaces it
     with a harder one. Three payment states cannot give five lots five distinct
     answers, so payment is written on the row rather than hashed, the way `where`
     and `vehicle` already are; a number the member types in still hashes.
     What the row is not free to say is the part worth reading twice. **Payment is
     the first axis that makes a claim about the other two**, and two statuses in
     the lists above already make the same claim back: TITLE_STATUSES 'Mail hold'
     (awaiting lot payment) says "We cannot mail the title until the lot is paid in
     full", and TRANSPORT_STATUSES 'Delivery hold' (awaiting payment) says the same
     about booking delivery. So a lot hashing to either of those cannot be marked
     paid, and a lot whose title is already mailed or whose delivery is already
     booked cannot be marked unpaid. Run against the hashes those two rules leave
     no choice at all: 61015838 lands on Delivery hold and 47230006 on Mail hold,
     so those two are the unpaid ones, and the other three are paid because their
     titles are out and their transport is booked.
     That makes this the nastier of the two traps on this list. A collision on the
     distinctness rule announces itself as two cards saying the same thing; a
     collision on this one shows up only as a card reading "Paid" beside a note
     saying we cannot mail the title until the lot is paid. It has to be rechecked
     for the same reason and at the same moment as the other: which lot lands on a
     hold status is a function of the two list lengths.
     `owed` is in **integer cents** so the strip's sort is exact: the payment
     answer orders the cards by it, highest first, and a float would be the one
     thing that could put two cards in the wrong order. `turns` is the date a due
     payment goes overdue and belongs only to the due state. The two amounts are
     the design's own figures, so both payment frames can be read back off the
     running prototype rather than only off Figma. */
  const LOTS = [
    { lot: '84330933', vehicle: '2016 BMW 640i Gran Coupe',     where: 'TX-Dallas',
      photo: 'img/lots/bmw-6-gran-coupe.webp',
      payment: { state: 'paid',    owed: 0 } },
    { lot: '61015838', vehicle: '2019 Toyota Highlander LE',    where: 'TX-Grand Prairie',
      photo: 'img/lots/toyota-highlander.webp',
      payment: { state: 'due',     owed: 221155, turns: 'Dec 12' } },
    { lot: '61039595', vehicle: '2014 Chevrolet Silverado LTZ', where: 'TX-Fort Worth',
      photo: 'img/lots/chevrolet-silverado.webp',
      payment: { state: 'paid',    owed: 0 } },
    { lot: '47230006', vehicle: '2017 Ford Fusion Titanium',    where: 'TX-Dallas',
      photo: 'img/lots/ford-fusion.webp',
      payment: { state: 'overdue', owed: 2034 } },
    { lot: '52841001', vehicle: '2016 BMW X5 xDrive35i',        where: 'TX-Grand Prairie',
      photo: 'img/lots/bmw-x5.webp',
      payment: { state: 'paid',    owed: 0 } }
  ];

  /* The yards these lots sit in. Fake, like the rest: real yard pages and real
     opening hours come from the locations service.
     Hours are the same across the three because Copart yards largely keep the
     same weekday shift, and inventing a difference to make the demo look richer
     is inventing a fact a member might act on. They hang off each yard rather
     than sitting in one constant so the shape is right for the day they differ. */
  /* Named the way the member portal names them, state first: 'TX-Dallas', not
     'Dallas, TX'. It is the label on a Copart yard everywhere else the member
     meets one, on the lot page and in the locations list, so a shelf that renamed
     it to ordinary prose would be the one place in the account calling the same
     yard something else. It sorts by state as a side effect, which is why the
     portal draws it that way. */
  const YARDS = [
    { name: 'TX-Dallas',        href: '/locations/dallas-tx',
      hours: 'Monday–Friday, 8:00 AM–4:30 PM CT' },
    { name: 'TX-Grand Prairie', href: '/locations/grand-prairie-tx',
      hours: 'Monday–Friday, 8:00 AM–4:30 PM CT' },
    { name: 'TX-Fort Worth',    href: '/locations/fort-worth-tx',
      hours: 'Monday–Friday, 8:00 AM–4:30 PM CT' }
  ];

  /* Vehicles for a lot number the member types in that is not one of their five
     won lots. Fake and hash-derived, the way the status and the yard already are:
     a typed number has no record here, so `vehicleFor` picks one of these by the
     same hash the statuses use, and the card names a vehicle instead of leaving
     its title as the bare lot number. Keyed to the number so a lot names the same
     vehicle across retries, which is the whole reason the statuses are hashed and
     not random. Deliberately none of the five won lots' own vehicles: those are
     returned directly by `vehicleFor`, and the split keeps a typed number that
     happens to collide from being dressed as a lot the member already owns. */
  const VEHICLES = [
    { name: '2015 Toyota Camry LE',          photo: 'img/lots/toyota-camry.webp' },
    { name: '2013 BMW 650i Gran Coupe',      photo: 'img/lots/bmw-6-gran-coupe.webp' },
    { name: '2018 BMW X5 xDrive40e',         photo: 'img/lots/bmw-x5.webp' },
    { name: '2017 Toyota Highlander XLE',    photo: 'img/lots/toyota-highlander.webp' },
    { name: '2015 Chevrolet Silverado LT',   photo: 'img/lots/chevrolet-silverado.webp' },
    { name: '2018 Ford Fusion SE',           photo: 'img/lots/ford-fusion.webp' },
    { name: '2013 Toyota Camry SE',          photo: 'img/lots/toyota-camry.webp' }
  ];

  /* One resolver for both places a status is read: the lot rows, which now show
     it on the card, and the answer to a typed number. The salts used to live at
     the single call site; with two, a copy of `pickStatus(TITLE_STATUSES, lot, 0)`
     in the other file is how the card and the sentence end up disagreeing about
     the same lot after somebody edits one of them.
     Title is the default rather than an arm of a two-way ternary, and that is
     load-bearing now there are three axes. A bare lot number with no pending
     lookup arrives here with `want` unset, and the old shape sent it to the
     transport list; nothing hit it because both call sites defaulted to 'title'
     themselves before calling. One of those was in the other file, which is the
     duplicate this function exists to prevent, so the default lives here and the
     caller passes `want` through untouched. */
  function statusFor(lot, want) {
    if (want === 'payment') return paymentFor(lot);
    if (want === 'transport') return pickStatus(TRANSPORT_STATUSES, lot, 7);
    return pickStatus(TITLE_STATUSES, lot, 0);
  }

  /* A lot in the list is shown its own yard, so that is the yard the answer has
     to name. Anything typed in falls back to the hash the statuses use, which
     keeps an unknown number stable across retries.
     Without the first branch the demo contradicts itself in the space of two
     turns: the TX-Fort Worth row, then told the lot is in TX-Dallas. */
  function yardFor(lot) {
    const known = LOTS.filter(function (item) { return item.lot === lot; })[0];
    if (known) {
      const named = YARDS.filter(function (y) { return y.name === known.where; })[0];
      if (named) return named;
    }
    return pickStatus(YARDS, lot, 3);
  }

  /* The vehicle a card names. A won lot carries its own, read straight off the
     row. A number the member typed in that is not one of the five has no vehicle
     here, so it falls back to the same hash the statuses and the yard use, which
     keeps an unknown number naming one stable vehicle across retries. Salt 11,
     clear of the salts already in use (0 title, 7 transport, 3 yard, 5 licence),
     though with a list of its own length the salt only shifts the index. */
  function vehicleFor(lot) {
    const known = LOTS.filter(function (item) { return item.lot === lot; })[0];
    if (known) return known.vehicle;
    return pickStatus(VEHICLES, lot, 11).name;
  }

  /* The photo that goes with `vehicleFor`'s answer, off the same row or the same
     hash, so a card's picture and its title always name the same car. The photos
     are real auction shots reused across lots: this is a prototype, and a
     repeated picture is a smaller lie than a car that does not match its title. */
  function photoFor(lot) {
    const known = LOTS.filter(function (item) { return item.lot === lot; })[0];
    if (known) return known.photo;
    return pickStatus(VEHICLES, lot, 11).photo;
  }

  /* What a lot owes. Same shape as the other two axes, `{ label, note }`, so the
     status band draws it without knowing which axis it is looking at, plus the
     `state` and `owed` the sentence and the strip's ordering read.
     Known lots answer from their own row (see the note on LOTS); a typed number
     hashes, salt 13, clear of the salts in use (0 title, 7 transport, 3 yard,
     5 licence, 11 vehicle). The amount is derived from the same hash rather than
     a second one, so one number is all a lot needs to name the same figure on
     every retry, and the range runs $10.00 to about $5,000 to sit alongside the
     authored five without any of them looking like the odd one out. 499000 is not
     a multiple of 3, and that is the reason it is not a round 500000: the state is
     the hash mod 3, and a modulus keeping a factor of 3 would leave the amount
     carrying the state's own residue, so the two would stop being independent the
     moment somebody added a fourth state.
     No `when` on any of the three. The design draws all three bands as a single
     line, and the band hugs its content, so leaving the field off is the whole of
     it: there is no second line to suppress. */
  function paymentFor(lot) {
    const known = LOTS.filter(function (item) { return item.lot === lot; })[0];
    const record = known ? known.payment : hashedPayment(lot);

    return {
      state: record.state,
      owed: record.owed,
      turns: record.turns,
      /* "$2,211.55 due" and "$20.34 overdue": the state word is the qualifier,
         which is why it belongs in the label rather than on a second line. The
         design writes "due" on the overdue band too; this says overdue, because
         two bands reading the same word for two different states is the one thing
         a member scanning the strip cannot recover from. */
      label: record.state === 'paid' ? 'Paid' : money(record.owed) + ' ' + record.state,
      note: PAYMENT_STATES[record.state].note
    };
  }

  function hashedPayment(lot) {
    const state = pickStatus(PAYMENT_ORDER, lot, 13);
    if (state === 'paid') return { state: 'paid', owed: 0 };
    return {
      state: state,
      /* Remixed before the modulus, not hashed straight. `lotHash` is the
         classic times-31 rolling hash, so two lot numbers differing in the last
         digit differ by exactly 1, and `% 499000` preserves that: 10000001 and
         10000002 owed $111.12 and $111.13, which is a tell no real pair of
         invoices would show. Knuth's multiplicative constant through `Math.imul`
         avalanches the low bits so adjacent numbers land far apart, and `imul`
         rather than `*` because the product overflows the 53 bits a JS number
         keeps exactly and would quietly round. Still pure, so a given lot still
         names the same figure on every retry. 499000 stays deliberately not a
         multiple of 3, or the amount would carry the state's own residue. */
      owed: 1000 + (Math.imul(lotHash(lot), 2654435761) >>> 0) % 499000,
      turns: state === 'due' ? pickStatus(PAYMENT_DATES, lot, 13) : undefined
    };
  }

  /* Where it is and when you can get to it. Emitted once per answer even when
     both statuses are given, because the lot is in one place either way. */
  function yardLine(lot) {
    const yard = yardFor(lot);
    return '<p><a href="' + yard.href + '">' + yard.name + '</a> is open ' +
      yard.hours + '.</p>';
  }

  /* The status name is bold. Unmarked it dissolves into the sentence, and "the
     title status is Mail ordered, Aug 20" is a sentence you have to read twice
     to find the answer in. The explanation follows as its own line so the
     status itself stays scannable.
     No "View details" link on the sentence: this answer always comes with the
     lot's card under it, and the card's status band is itself that link, so a
     link in the text would be the same destination twice, an inch apart. */
  function statusLine(lot, term, status) {
    const head = 'For lot #' + lot + ' the ' + term + ' is <strong>' + status.label +
      '</strong>' + (status.when ? ', ' + status.when : '') + '.';

    return status.note
      ? '<p>' + head + '</p><p>' + status.note + '</p>'
      : '<p>' + head + '</p>';
  }

  /* Payment gets its own sentence rather than going through `statusLine()`, and
     not for style. That builds "For lot #N the payment status is <strong>{label}
     </strong>", and this axis's labels are amounts, so it would read "the payment
     status is $2,211.55 due", which says the status is a number. It has nowhere
     to put the date clause either, and nowhere to mark the overdue figure red.
     What is bold here is the **amount**, where the other two bold the label: the
     amount is the answer, and the state word after it is what qualifies it.
     Sentence case throughout, per the shelf, so "is paid." rather than the
     design's "is Paid.", and the date takes the shelf's own short form, "Dec 12"
     rather than "12/12/2026", the way every other date in these fixtures is
     written. The opener is "Lot 84330933", not the "For lot #84330933" the other
     two use: the sentence is the design's, and it matches the "Lot 84330933 ·
     TX-Dallas" line already on the card under it. */
  function paymentLine(lot) {
    const payment = paymentFor(lot);

    /* One sentence, not a headline and a note: "is paid." followed by "This lot
       is paid in full" said the same thing twice. The unpaid states keep the
       pair, because their note says what being unpaid blocks, which the
       headline does not. */
    if (payment.state === 'paid') {
      return '<p>Lot ' + lot + ' is paid in full, so nothing is outstanding on it.</p>';
    }

    const note = '<p>' + payment.note + '</p>';

    const overdue = payment.state === 'overdue';
    const amount = '<strong' + (overdue ? ' class="chat-amount-overdue"' : '') + '>' +
      money(payment.owed) + '</strong>';
    const tail = overdue
      ? ' overdue.'
      : ' due, which turns overdue on ' + payment.turns + '.';

    return '<p>Lot ' + lot + ' has a payment of ' + amount + tail + '</p>' + note;
  }

  /* A bare lot number, sent in reply to "give me your lot number". `want` is
     whichever status the member originally asked about, so the answer addresses
     the question they actually posed; with no context, both are given. */
  const LOT_NUMBER = {
    /* The whole message is a lot number, on its own. An optional "lot" leads it
       so "lot#84330933" and "lot 84330933" read the same as the bare digits: the
       composer's own placeholder asks for a number, but a member who types the
       word in front of it means the same thing and used to fall to the generic
       miss because the letters failed the digits-only anchor. */
    pattern: /^(?:lot)?[#\s]*(\d[\d\s-]{4,11}\d)[#\s]*$/i,
    /* A lot number named inside a question, "what is the title status of
       lot#1234565", so a member who gives the number in the same breath as the
       question gets that one lot back rather than the whole strip of their won
       lots. Scoped by its caller to messages that already matched a lot intent,
       so a stray figure in some other question is not read as a lot. The floor is
       six digits: real lot numbers run six and up ("lot#145676"), and six sits
       above the four-digit model years a member types in the same breath ("my
       2022 volvo"), so a year is never mistaken for a lot. Digits with dashes but
       no spaces, since an embedded number is typed in one run; the bare pattern
       above keeps the looser spacing for a lone number. */
    find: function (message) {
      const m = message.match(/(\d[\d-]{4,11}\d)/);
      return m ? m[1].replace(/-/g, '') : null;
    },
    reply: function (lot, want) {
      /* Eligibility is a different question about the same number, so it answers
         first and returns: the status lines below would tell a member who cannot
         bid on a lot where its title is, which is not what they asked. */
      if (want === 'eligibility') return ELIGIBILITY.reply(lot);

      /* Payment likewise: its own sentence, and it returns before the yard line
         below can fire. No payment state carries `visit`, and none should: a
         balance is settled in the account, not collected at a gate, so opening
         hours under "you owe $2,211.55" would be answering a question nobody
         asked with an address that cannot help. */
      if (want === 'payment') return paymentLine(lot);

      /* One status, the one asked for. A bare number carries no question, so it
         falls to the title status, which is also what the card's band shows when
         nothing was asked: the sentence and the band say the same thing rather
         than the sentence answering both while the band answers one. */
      const title = want !== 'transport' ? statusFor(lot, 'title') : null;
      const transport = want === 'transport' ? statusFor(lot, 'transport') : null;

      /* The yard closes the answer only when the member is the one collecting and
         has not done it yet, which is what `visit` marks. Delivered, mailed,
         picked up and every other finished state needs no address: the errand is
         over, and printing opening hours under it reads as one more thing to do.
         Nor do the states where somebody else is doing the collecting, or where
         there is nothing to collect yet. "Unavailable" matters most here, since
         it says pickup is from an offsite location: naming this yard under it
         would not be noise but wrong.
         Once, not per status, since the lot is in one place either way. */
      const visit = (title && title.visit) || (transport && transport.visit);

      return (title ? statusLine(lot, 'title status', title) : '') +
             (transport ? statusLine(lot, 'transport status', transport) : '') +
             (visit ? yardLine(lot) : '');
    },
    /* Chips follow the question the number answered, not the number. After a
       status there is nothing obvious to ask next, so the row stays empty rather
       than offering a change of subject; after an eligibility answer the next
       question really is "what about my other documents". */
    chipsFor: function (want) {
      return want === 'eligibility' ? ELIGIBILITY.chips : [];
    }
  };


  const LOT_PICKER = {
    /* Named by what the rows are, matching the sentence above them so the list a
       screen reader announces is the one the answer just described. */
    legend: 'Your most recently won lots',
    /* The photo is a placeholder, so it is not announced: a screen reader gains
       nothing from "image" on a car silhouette, and the lines beside it are the
       whole of what identifies the row. */
    /* Shown as "Lot #48394906" and heard as "Lot 48394906". The hash is in the
       shown half only: a screen reader says "number sign" or "pound", which is
       noise in front of eight digits. It used to be set solid, "Lot#", and the
       reference sets the word and the number apart with the hash against the
       digits, which is how the member portal writes it. */
    /* Spelled out, not "Lot #". The hash had to be hidden from a screen reader,
       which says "number sign", so it took an aria-hidden span and an sr-only
       "Lot " beside it to read correctly. The word carries both jobs on its own. */
    lotPrefix: 'Lot ',
    /* Between the number and the yard on the card's second line. A middot with a
       space each side, which is how the member portal separates the pair. */
    metaSeparator: ' \u00B7 ',
    /* Both resolvers, so the rows and a typed number cannot answer differently
       about the same lot. */
    statusFor: statusFor,
    yardFor: yardFor,
    vehicleFor: vehicleFor,
    photoFor: photoFor,
    paymentFor: paymentFor,
    /* What order the strip runs in. Title and transport are the account's own
       won inventory, newest first, and the list is already in that order, so they
       get it back untouched.
       Payment is the one axis that reorders, and it ranks by **state first, then
       amount**: every overdue lot, then every due lot, then the paid ones, and
       within each of those the larger amount first. It sorted on amount alone
       first, which put a large due lot above a small overdue one, and that is the
       wrong advice: a member asking what they owe is asking what to deal with
       first, and what makes a payment urgent is that its date has passed, not
       that the figure is big. A $20.34 overdue lot is blocking a title today; a
       $2,211.55 due lot is not blocking anything yet. Amount only breaks ties
       inside a state, where the dates are equally passed or equally not.
       `PAYMENT_RANK` is that order, and it is a lookup rather than a comparator
       chain so the sequence is stated in one readable place. Paid is last by
       rank rather than by its zero, so a paid lot stays last even if some later
       state carries a zero amount too.
       Here rather than in the renderer because the rule is about the data, and a
       **copy**, because `LOTS` is the one list every other answer reads and an
       in-place `sort()` would leave the title strip permanently reordered by
       whatever the member last asked about payment. */
    order: function (items, want) {
      if (want !== 'payment') return items;
      return items.slice().sort(function (a, b) {
        const one = paymentFor(a.lot);
        const two = paymentFor(b.lot);
        if (PAYMENT_RANK[one.state] !== PAYMENT_RANK[two.state]) {
          return PAYMENT_RANK[one.state] - PAYMENT_RANK[two.state];
        }
        return two.owed - one.owed;
      });
    },
    /* Openings for the two panels a row can open. The status one is named after
       the label it explains, so three info buttons in a list are three distinct
       names rather than three "More info". */
    /* The `when` written for a line of its own instead of for the end of a
       sentence. On a row the qualifier now sits under the status rather than
       running on from it, and the sentence forms do not survive the move: "for
       Sep 8, 2:00 PM CT" opens with a word that needs the label in front of it,
       and "arriving Aug 21–23" opens lower case in a position that reads as a
       sentence of its own. Drop a leading "for", raise the first letter, and the
       same datum stands on its own line.
       Derived, not stored. A second field would be the same fact typed twice, and
       that is how the row and the typed answer end up disagreeing about one lot
       after somebody edits one of them. `statusLine()` keeps the phrasal form it
       needs and this is the only other reading of it. */
    whenLine: function (status) {
      if (!status.when) return '';
      const text = status.when.replace(/^for /, '');
      return text.charAt(0).toUpperCase() + text.slice(1);
    },
    /* Where a card goes when it is pressed, and the lot number for its accessible
       name. There is no shown label any more: the status band is the target, so
       the words the member reads are the status itself.
       The portal offers a different action set per status, mostly one link and
       sometimes two. Those lists are in CLAUDE.md; the shelf shows one target per
       card instead, so five cards carry one repeated affordance rather than a
       ragged row of Track, Edit, View doc and Cancel order. */
    detailsLabel: function (lot) {
      return ' for lot ' + lot;
    },
    detailsHref: PAGES.paymentsLogistics.href,

    /* The group label when one lot is shown on its own, in answer to a number the
       member typed, rather than the five recent lots. "Your most recently won
       lots" is a promise about the set, and a single named lot is not that set,
       so it names the lot instead. */
    oneLegend: function (lot) {
      return 'Lot ' + lot;
    },

    /* The way out of a list that is only ever three rows long. It replaces the
       "you can also check this yourself" paragraph that used to sit under the
       rows: an escape from a list reads better at the foot of that list than in
       a sentence above it, where it competed with the rows for the same glance.
       Three strings, because only the middle one is the link: "Go to " and " to
       view all lots." are the sentence the member reads and the page name is the
       thing they can press, which is how the member portal draws the pair. It was
       one anchor over the whole line once, and a blue semibold verb was claiming
       the sentence is pressable too.
       No glyph on it any more. The reference draws an external-link mark here, but
       every link in this prototype is inert, so the icon was the one part of the
       row making a promise nothing keeps; the words carry the destination without
       it. `chat.js` assembles the three, since a string that held an <svg> would
       be content and layout in one place. */
    more: 'Go to',
    moreLink: PAGES.paymentsLogistics.label,
    moreTail: 'to view all lots.',
    moreHref: PAGES.paymentsLogistics.href
  };

  return { ALIASES, ASSISTANT, RATING, THINKING, GREETING, FALLBACK, FALLBACK_REPEAT,
           ESCALATION, LOT_NUMBER, LOTS, LOT_PICKER, INTENTS };
})();
