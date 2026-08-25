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
    title: 'Where should we start?',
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
  /* Who is speaking, and the one caveat that comes with them. The AI notice
     lives in the header subtitle rather than under the composer: it belongs
     next to the name it qualifies, not at the far end of the panel, and it
     swaps cleanly for the agent's role the moment a person takes over. One slot,
     one job, always answering "who am I talking to". */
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
       one thing to report. The name is not in it because the header two lines up
       already carries it, and the screen-reader line supplies it separately. */
    typingLabel: 'Typing',

    /* The offer. Shown when the member asks for a person, or after a repeat miss.
       Buttons rather than chips: this is a commitment with a cost, not one more
       suggestion, and the pair carries the primary/secondary hierarchy that says
       which way we'd lean. The card states its own subject now, so the offer is
       no longer carried entirely by a button label. */
    offerTitle: 'Talk to a live agent',
    /* Short labels, because the two lines above them already carry the subject:
       the title names the live agent and the wait line names the wait, so the
       buttons were repeating both back. "Wait for live agent" and "Keep asking
       Cogent" filled 134px of a 148px half-row, which is what made the pair read
       as crammed rather than as two choices.
       Dropping the noun does not break the one-noun rule: that rule bans a
       competing word for the people on a control, and these name no one. The
       full phrase stays as the accessible name, since a screen reader reaching
       the button does not necessarily carry the title with it.
       "Cancel" was rejected once, on the grounds that it cancelled nothing and
       read as leaving the conversation. That objection was raised when the card
       had no title and the buttons carried the whole offer. The title now names
       what is being cancelled, and the queue state's "Cancel request" makes the
       pair read as one back-out at two stages. The accessible name still says
       what actually happens, since "Cancel" alone does not.

       Dismiss first, connect second: the primary sits on the right, which is
       where this shelf already puts it in the end-chat confirmation and where
       a member's eye lands last before committing. Order here is presentation
       only. showQueue() finds the button it collapses by [data-action], not by
       position, so the morph is unaffected by the swap. */
    offerActions: [
      { label: 'Cancel', aria: 'Cancel and keep asking Cogent',
        action: 'dismiss', variant: 'btn-secondary' },
      { label: 'Wait', aria: 'Wait for a live agent',
        action: 'connect', variant: 'btn-primary' }
    ],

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
        ? '<p>' + head + ' It came back because ' + escapeHtml(d.why) + '. ' +
          uploadLink('Upload a replacement') + '</p>'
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
         "Or you may type a lot number" stays, and stays second, because a member
         holding the number should not have to hunt a strip for it, and the strip
         is only the most recent five. */
      body:
        '<p>Below is the title status for your most recently won lots, or you ' +
        'may type a lot number below.</p>',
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
      body:
        '<p>Below is the transport status for your most recently won lots, or ' +
        'you may type a lot number below.</p>',
      chips: ['When can I pick up?', 'Can Copart ship it?']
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

  /* Derived from the lot number rather than drawn at random, so asking about the
     same lot twice gives the same answer, the way a real lookup would. */
  function pickStatus(list, lot, salt) {
    let hash = 0;
    for (let i = 0; i < lot.length; i += 1) {
      hash = (hash * 31 + lot.charCodeAt(i)) >>> 0;
    }
    return list[(hash + salt) % list.length];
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
     lists, not just the one you happen to be looking at. */
  const LOTS = [
    { lot: '84330933', vehicle: '2022 Volvo XC90 T6 Momentum', where: 'TX-Dallas' },
    { lot: '61015838', vehicle: '2019 Toyota RAV4 LE',         where: 'TX-Grand Prairie' },
    { lot: '61039595', vehicle: '2021 Ford F-150 XLT',         where: 'TX-Fort Worth' },
    { lot: '47230006', vehicle: '2018 Nissan Altima 2.5 SV',   where: 'TX-Dallas' },
    { lot: '52841001', vehicle: '2020 Chevrolet Equinox LT',   where: 'TX-Grand Prairie' }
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

  /* One resolver for both places a status is read: the lot rows, which now show
     it on the card, and the answer to a typed number. The salts used to live at
     the single call site; with two, a copy of `pickStatus(TITLE_STATUSES, lot, 0)`
     in the other file is how the card and the sentence end up disagreeing about
     the same lot after somebody edits one of them. */
  function statusFor(lot, want) {
    return want === 'title'
      ? pickStatus(TITLE_STATUSES, lot, 0)
      : pickStatus(TRANSPORT_STATUSES, lot, 7);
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
     status itself stays scannable. */
  function statusLine(lot, term, status) {
    const link = '<a href="' + PAGES.paymentsLogistics.href + '">View details' +
      '<span class="sr-only"> for lot ' + lot + '</span></a>';

    const head = 'For lot #' + lot + ' the ' + term + ' is <strong>' + status.label +
      '</strong>' + (status.when ? ', ' + status.when : '') + '.';

    return status.note
      ? '<p>' + head + '</p><p>' + status.note + ' ' + link + '</p>'
      : '<p>' + head + ' ' + link + '</p>';
  }

  /* A bare lot number, sent in reply to "give me your lot number". `want` is
     whichever status the member originally asked about, so the answer addresses
     the question they actually posed; with no context, both are given. */
  const LOT_NUMBER = {
    pattern: /^[#\s]*(\d[\d\s-]{5,11}\d)[#\s]*$/,
    reply: function (lot, want) {
      /* Eligibility is a different question about the same number, so it answers
         first and returns: the status lines below would tell a member who cannot
         bid on a lot where its title is, which is not what they asked. */
      if (want === 'eligibility') return ELIGIBILITY.reply(lot);

      const title = want !== 'transport' ? statusFor(lot, 'title') : null;
      const transport = want !== 'title' ? statusFor(lot, 'transport') : null;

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
    lotPrefix: 'Lot #',
    /* Both resolvers, so the rows and a typed number cannot answer differently
       about the same lot. */
    statusFor: statusFor,
    yardFor: yardFor,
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

    /* The way out of a list that is only ever three rows long. It replaces the
       "you can also check this yourself" paragraph that used to sit under the
       rows: an escape from a list reads better at the foot of that list than in
       a sentence above it, where it competed with the rows for the same glance.
       Two strings, because only the second is the link. "View more lots in" is
       the sentence the member reads and the page name is the thing they can
       press, which is how the member portal draws it and how it was drawn in the
       reference. It was one anchor over the whole line, and a blue semibold
       "View more lots in" was claiming the verb is pressable too.
       The external-link glyph the reference draws is on it, at the designer's
       call. Worth knowing what it costs: every link in this prototype is inert,
       so the icon is the one part of the row making a promise nothing keeps. It
       is drawn page-local in `index.html` as `#icon-external`, and it is the
       markup in `chat.js` that carries it, not this string, since a string that
       held an <svg> would be content and layout in one place. */
    more: 'View more lots in',
    moreLink: PAGES.paymentsLogistics.label,
    moreHref: PAGES.paymentsLogistics.href
  };

  return { ALIASES, ASSISTANT, RATING, THINKING, GREETING, FALLBACK, FALLBACK_REPEAT,
           ESCALATION, LOT_NUMBER, LOTS, LOT_PICKER, INTENTS };
})();
