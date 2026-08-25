# Cogent: working notes

Claude Code loads this file automatically in any session opened in this repo. It exists so a
fresh chat can continue without re-deriving decisions or re-breaking settled rules.

Read `README.md` for how the thing is built. This file is what you would otherwise have to be
told: the standing rules, the reasoning behind the non-obvious choices, and what is still fake.

---

## What this is

A chat assistant called **Cogent**, in a Vallejo Shelf, on a static mock of the Copart help
centre. No build step for the app, no framework, no backend.

```bash
node dev-server.js     # http://localhost:4321
```

Live: **https://chatbot-puce-sigma-84.vercel.app**

---

## Standing rules

These came from the designer during the build. They override defaults, including Vallejo in
two places. Do not quietly revert them.

| Rule | Notes |
| --- | --- |
| **No em dashes anywhere** | Overrides Vallejo, which mandates them for joining clauses. Use a comma, colon, or full stop. En dashes in ranges (`1–2 min`, `Aug 21–23`) are fine and required. |
| **Every size and space is even, and off the scale is worse than off by one** | Vallejo's type scale contains odd sizes (11, 13, 15); this shelf uses none of them. Note 15 is not a body size in Vallejo at all: all nine of its 15px rules are titles, and every one that sets a leading sets 20, so the 15/22 this file used to carry existed nowhere in the system. Spacing comes from `--space-*` only. Where an optical correction wants a half-step, round to the token: `.chat-avatar` wants 7.5px to sit on the title's cap height and takes 8px, because a number only one rule knows is a number every later edit has to work around. |
| **The shelf sets only three type styles** | **12/16** for timestamps, day stamp, subtitle and status badges. **14/20** (Vallejo Body Small) for everything a member reads or presses: messages, card titles at 600, the wait line, chips, buttons. **18/28** for the shelf title and the confirm-modal title. Vallejo's Body (16/24) is inherited by wrappers but set on nothing, because it is drawn for a page column and this is a 400 to 520px panel. Card titles match the body size deliberately: weight, centring and the wash separate them, and a title set a step above the answers it interrupts oversells an optional question. |
| **Buttons inside chat cards are SM** | 32px, in the escalation offer, the queue and the survey. MD's 40px is a page-level size and reads as heavy stacked inside a card in the transcript. The queue button stays SM through `morphEscalate()` too: a control that resizes mid-morph reads as a different control. |
| **Nothing is 13px** | Everything that was Footnote is 12px/16. The 0.13 tracking went with it: it exists to open up 13px. Includes a local override of Vallejo's `.avatar-sm`. |
| **Links: blue, semibold, never underlined** | Applies to chat and host page. |
| **Links are inert** | Prototype: real `<a href>` for semantics and focus, but `chat.js` swallows the click. No `target="_blank"`, and no "opens in a new tab" text, because neither would be true. One exception, at the designer's call: the page name at the foot of the lot strip carries the reference's external-link glyph, `#icon-external`, drawn page-local in `index.html`. It is now also on every lot card's status band, at the designer's call. Worth knowing what it costs: every link in this prototype is inert, so the glyph promises something no link here keeps, and it is now making that promise six times on one screen rather than once. Note what is and is not the link there: "View more lots in" is body ink and only "Payments & logistics" is pressable, the way the member portal draws the pair. `PAGES` labels are plain text for that reason, escaped by whichever end writes HTML rather than pre-escaped in the copy. |
| **No handoff chip on an answered question** | "Talk to a live agent" appears only where Cogent has *not* answered: first miss, second miss, or an explicit ask. Check all intents if you add one. |
| **The end-chat confirmation names what is ending** | "End chat with live agent?", not "End this chat?". The control only exists in agent mode, so the thing being ended is the conversation with a person, and the old title left a member to infer which of two chats it meant. It keeps the standing noun rather than the agent's name: the name belongs to the turns in the transcript, and a title reading "End chat with Maya?" would make the same control read differently from one session to the next. |
| **One noun for the people: "live agent"** | Every control and status line in the escalation flow. "member support" is the *department*, in sentences only, never on a button. A name is the *person*, once there is one. The matcher at `knowledge.js` keeps its "agent" phrases: members type them, so Cogent recognises them and never echoes them. |
| **Cards in the transcript are white, hairline, `--elevation-key`** | The escalation card and the wrap-up panel. They were on `--interactive-selected-wash`, which did two jobs at once, marking "the system is asking you to act" and separating the card from the transcript, and on a white body the second shouted. An edge and a lift separate without tinting. Blue survives where it means something: the primary button, lit stars, links. The old wash-contrast rule (nothing under 14px or below `--text-secondary` on it) no longer binds, since gray-600 clears AA on white at 5.75:1. |
| **Vallejo has no star, no external link and no map pin, so the shelf drew three** | `#icon-star` / `#icon-star-filled` and `#icon-external` are drawn to the system's own conventions: 24px box, `currentColor`, 1.5 stroke with round joins, solid fill for a filled state, matching the `icon-heart` pair. `#icon-pin`, on the yard line of a lot card, is different: it is **supplied artwork**, so it keeps the 16px box and the 1.3 stroke it came with rather than being redrawn at 24/1.5, the way Cogent's mark keeps the 1100 box that came with it. Anything rendering it has to keep the outer `<svg>` viewBox at 16 to match, and must not set `stroke-width` in CSS: the paths carry `stroke` and `stroke-width` as presentation attributes, which beat what a `<use>` inherits, and a CSS width would overwrite the weight it was drawn at. Its only edit from the source is the standing one, `#343A42` to `currentColor`, since that hex sits between gray/700 and gray/800 and belongs to no token here. All four live page-local in `index.html`; `vendor/icons.svg` stays untouched. The shelf may extend the system; it does not edit it. |
| **No required asterisk, ever** | Vallejo says so in the source, beside `.field-optional`: "(Optional)" is plain inline text, NEVER a required star. So the optional field is the one marked and everything else is required by default. In the wrap-up panel a disabled Submit carries what the reference's red asterisks were carrying. |
| **At most 3 suggestion chips at once** | `CHIP_LIMIT` in `chat.js` caps every source, so the greeting, the fallbacks and the KB chips are all held to it. Five wrapped onto four rows in the popup and read as a menu rather than a nudge. |
| **One control per lot card: "View details"** | The card itself is a record. It was a button once (press one, get its status back as a new turn), then a record with two ⓘ on it, one for the yard's hours and one for the status note. Both are gone: an `<a>` drawn as Vallejo's secondary button at SM, full width at the foot of the card, is the one thing on it a member can press. Nothing the ⓘ held is lost, because neither was the only home for its words: `statusLine()` still carries the note and `yardLine()` still carries the hours in the typed answer, which is where a member who asked in words gets them. The border and radius on the card are back, which the vertical rows deliberately dropped: in a column three bordered boxes read as three targets and a hairline divider said "list" instead, but side by side there is no divider to say it and the border is what makes one card one thing. Card and button are both flat, where the escalation card and the wrap-up panel take `--elevation-key`: those are one card each asking for something, and five lifted cards each holding a lifted button in a strip this narrow is ten shadows. `aria-label` went with the old button; "#" is a shown-not-spoken glyph and "Lot" is both, since a screen reader says "number sign". |
| **The status band is the card's one target** | It was a gray band plus a full-width "View" button under it; before that, a record with two ⓘ on it. Now the band itself is an `<a>`: the status label, an external-link glyph at the far edge of the same line, and the qualifier underneath. One target instead of two elements, because the band was already the thing a member reads the card for, so making it the thing they press removes a control without removing an action and puts the card back to three parts. It is `--interactive-selected-wash` rather than the canvas gray it used to carry, because in this shelf blue means "you can act on this" and gray said "here is a fact". Still the one tint on the card. The glyph sits at the band's far edge rather than against the last word: the labels differ in length across five cards, and a mark that moved with each one would read as five different affordances. Hover deepens the wash to `--blue-100` rather than changing the type, because it is a surface you press, not a phrase you follow. |
| **The band reclaims its own type from the link rule** | `#chat-log a:not(.chat-link):not(.btn)` paints every anchor in the log blue and semibold, which would have turned the label and its qualifier into two lines of link text. `.chat-lot-status` sets `color` and `font-weight` back explicitly, so only the glyph reads as blue. Its accessible name carries the lot number in an `sr-only` span appended **last**, after the qualifier: inside the label it came out as "…84330933Sep 8, 2:00 PM CT", the number running straight into the date. |
| **The portal's per-status action lists are not reproduced** | The member portal offers a different action set per status: mostly one link, several with two, and three with none at all. Those lists are recorded under [What the portal actually offers](#what-the-portal-actually-offers) because they are the only written record of the source. The shelf shows one target per card instead, so five cards in a strip carry one repeated affordance rather than a ragged row of Track / Edit / View doc / Cancel order, and a member reads the strip for its statuses rather than for its controls. |
| **A `.btn` in the log keeps the variant's colours, not the link rule's** | `#chat-log a:not(.chat-link):not(.btn)` is the link rule. Without that last exclusion an anchor carrying a Vallejo button variant came out with the link's blue semibold label inside the variant's gray edge, which is neither the system's secondary nor its quiet and looked deliberate. One exclusion in the rule rather than a colour override on every anchor-button a later component draws. |
| **The strip is a carousel, five cards, and it bleeds** | `LOT_LIMIT` in `chat.js` holds it to five however long `LOTS` gets, for the reason `CHIP_LIMIT` exists: the sentence above calls these the recent ones, and a strip that keeps going stops being "your most recent" and starts being inventory, which is what the Payments & logistics link is for. Cards are a fixed 240px, so one and a half are visible at the panel's 400px floor and in the 375px sheet alike, and two at its 520px ceiling; the clipped card at the panel edge is the affordance either way. That means giving up what the vertical list was for, every status on screen at once. The strip escapes the body's 20px inline padding with a negative margin and takes it back as its own padding, so the first card lines up with the sentence and the last runs under the panel edge. **A visible scrollbar, and no hairline**: the bar is the affordance. It was hidden for a while, on the argument that every app shipping this pattern hides it and lets the clipped card carry the signal, which is true on a touch screen and false with a mouse, where sideways scrolling means holding shift. The hidden bar was then replaced by a pair of chevrons, and those had to overlap the cards, because a strip that bleeds to both panel edges leaves no room beside it: the right-hand one sat on the second card's lot number and model name. A bar under the cards covers nothing. It is drawn thin with a thumb on no track, `scrollbar-width` and `scrollbar-color` for Gecko and the `::-webkit-scrollbar` parts for Blink, so it reads as belonging to the strip rather than as a panel of chrome under it. The `border-top` that used to separate the "View more lots" line from the strip stays gone: a full-width 1px rule directly under a horizontal scroller reads as a scrollbar track, and now that there is a real one there it would read as a second. Its 12px of padding still does the separating. The keyboard never depended on any of it: every card holds a focusable link, so tabbing scrolls each one into view. Do not widen it past that: `.chat-body` has `overflow-y: auto`, so its `overflow-x` is `auto` too, and anything wider puts a second scrollbar across the whole shelf. |
| **The popup is fluid; the sheet is not** | `width: clamp(400px, 30vw, 520px)` and `height: clamp(640px, 82dvh, 880px)`. It was a fixed 400×780, which was drawn for a laptop and stayed 400 on a 27in display, where it read as a phone taped to the corner while the answers inside wrapped every second line. 400 is the floor because every measurement in this file was tuned against it and it is what the sheet takes over from below 600px; 520 is the ceiling because a chat column wider than that stops being a panel beside the page and starts being a second page. It was 32vw with a 560 ceiling for a moment, which was a little wider than it needed to be at every size. `vw` rather than a container query, because the panel is fixed to the viewport and the viewport is what it shares. Below 600px the sheet's own rules override both, so the phone is untouched. |
| **The end-chat confirmation is a fixed 320px, not panel-width** | It carried `max-width: 100%`, which cancelled `.modal-sm`'s own 400px cap and let the card grow with the shelf: once the panel became fluid the card followed it out to the ceiling and filled the width edge to edge, reading as a step in the conversation rather than a card over it. 320 rather than the system's 400, and this is the one place the shelf cannot take a Vallejo size: the panel's floor is 400 and the scrim insets it 16 each side, so a 400px card has 368px to live in and fills it whatever the modal class says. 320 leaves scrim down both sides at every panel width. |
| **Four things in a lot card, in this order** | The photo first, full width at 5:3: five cards in a strip are told apart by the vehicle before anything else is read, and a member scanning for their truck finds it faster than they find its number. Full width because at 240px there is no room for a photo beside the text, and the model name wrapped to three lines next to a thumbnail too small to tell one silver crossover from another. Then number, vehicle, yard: three tight lines that say what the card is. Then the status, in a band on the blue wash, which is also the card's link. Every colour on the card comes off the semantic ladder: the two describing lines were on the `--gray-800` primitive for a while, on the argument that the ladder had no name for the shade between gray/900 and gray/700, and they are `--text-secondary` now. A primitive reached for past the ladder is a shade no other rule in the shelf can be consistent with. The band is the one tint on the card and it earns it twice: it holds the answer apart from the lines that only describe the lot, and it puts the answer in the same place on every card so five can be read down the strip without hunting. `margin-top: auto` on the band and `align-items: stretch` on the strip are what keep the band's bottom edge on the same line across cards when a long model name pushes one card's text to an extra line. Nothing sits below the band now, so nothing has to reserve space beneath it. Inside the band the status is the label with the glyph at the far edge, and whatever qualifies it, a date, a time, a hold, on the line underneath. Always underneath, never beside: a qualifier that sits beside the label on short statuses and drops below on long ones is the same fact in two places across cards read as a set. `whenLine()` in `knowledge.js` rewrites the qualifier for that position, since the stored form is written to run on from the label in a sentence. |
| **The yard is text with a pin, not a link and not a target** | It was blue and semibold and it never navigated: it opened a panel, so a link-coloured word was promising a place and delivering a tooltip. Then it was plain text with an ⓘ beside it. It is now the third line of the record and nothing more, which leaves the card with one control. The hours are still reachable, in the typed answer, gated on `visit`. It carries `#icon-pin` at 16px in front of it, 4px away, because the name alone sat under the vehicle name in the same ink at the same size and read as a third line of the model. A glyph rather than a heavier weight or a darker shade: either of those would have made the yard compete with the status band for the eye, and the mark says "place" without touching the type. |
| **Three intents want a lot number; only two want the cards** | `lookup` on an intent says how a bare lot number sent next should be read (`title`, `transport`, `eligibility`), and `cards` says whether the strip goes up. They are separate fields because bid eligibility wants the number and not the strip: those five cards are lots the member has already **won**, and a lot they cannot bid on is not among them. Both used to be a ternary chain on the intent id in `chat.js`, so adding the third lookup meant editing the flow instead of the data. |
| **The intro names which status the cards carry** | "Below is the transport status for your most recently won lots", or the title status. The two intents put up an identical strip, so the only thing saying which one the member is looking at used to be the question they had already stopped looking at. |
| **Whatever is asking has the floor** | While the reasons card is open, the suggestion row is hidden: it asks a question, its own chips are the answers, and a second row underneath offered two sets of the same control doing unrelated things, one answering and one changing the subject. The lot strip used to be in this rule and has left it. Its cards carry the status instead of waiting to be pressed for it, so they answer rather than ask, and the chips under them follow on from what they said. One CSS rule off the card’s presence in the log, not a class every open and close path has to remember, so the row returns however it leaves. Add to the `:has()` list if you add a second. |
| **"End chat" is a header control, not a chip** | The chip row is for things the member could *say*; ending a session is not one. It lives in `.shelf-header`, secondary at SM, shown in agent mode only. |
| **Timestamps show the time only** | No "Cogent ·" / "You ·" prefix. Speaker goes in as `sr-only` text, since bubble shape and side do not reach a screen reader. |
| **Sentence case** | Kept even though the live Copart page uses Title Case. Vallejo mandates it. |

---

## Shape of the thing

**Two forms.** Popup is the desktop default: a fluid card above the launcher, **non-modal**
(no scrim, page not `inert`, not `aria-modal`, Tab can leave). That is the point of a popup and
the reason it carries no scrim. Below 600px it is overridden by a **full-height sheet** at
100dvh, square-cornered, which is modal, has no handle and no drag. `applyModality()` in
`chat.js` keeps the two consistent, and now does nothing but read the breakpoint.

The sheet stopped at 88dvh until it did not. The strip of page it left above bought nothing on
a phone: too short to read, too thin to aim at, and inert anyway because the sheet is modal.
The transcript is the one thing here that always wants more room. At full height the leading
corners square off, since rounded corners are for a sheet that shows something behind them, and
the shelf takes `env(safe-area-inset-top)` so its header clears a notch the way the footer
already cleared the home indicator.

There used to be a third, an **expanded** 420px full-height Shelf panel behind a header toggle.
It is gone. Expand asked the member to manage a window instead of asking their question, it was
the only control that changed nothing about the conversation, and it carried the most complexity
in the component: toggling it moved focus trapping, `aria-modal`, the scrim and page inertness
underneath someone who only wanted more room. Removing it also freed the 40px the header needed
for "End chat". If long knowledge base answers ever feel cramped in the popup, shorten
the answer rather than bringing the panel back.

**The escalation card is one element in two states.** `.chat-escalate` holds title, wait, and
actions, and `showQueue()` retitles it **in place** rather than swapping one node for another,
so waiting reads as a continuation of deciding. `morphEscalate()` animates the height by
measurement; `collapseEscalate()` collapses it into the note that replaces it, so neither exit
jumps the transcript. The wait line never moves between the two states: it is the fixed point
the rest of the card turns around. The waiting signal is the **typing dots**, not Vallejo's
spinner, because a 700ms spinner is a sub-ten-second affordance and the member has already
learned those dots mean a reply is coming.

**Answers come from the knowledge base**, not hand-written copy. `tools/build-kb.js` parses the
markdown into `js/kb-data.js`; `js/retrieval.js` scores against it. `INTENTS` in
`knowledge.js` holds only what the KB cannot answer: lot status, escalation, greeting, thanks.
Everything topical was deleted from it deliberately, so there is one source per answer.

**Escalation** offers rather than connects, always. The offer and the queue share one card by a
single CSS rule so they cannot drift apart. The queue is cancellable, because a wait you cannot
leave is a trap.

---

## What is fake

Say so when it comes up. Do not let these be mistaken for working features.

- **Lot status** is derived from a hash of the lot number. No lookup exists. Same lot gives the
  same answer, which is deliberate: a demo that contradicts itself on a retry is worse than none.
- **Document status**, `DOCUMENTS` in `knowledge.js`: two documents, a photo ID that is
  `Rejected` and a dealer license that is `Pending review`. Those two labels are the only
  statuses here and there is deliberately no approved one, because the list only holds what
  needs action: a member asking about their documents is asking what is wrong, and rows saying
  "fine" bury the ones that are not. The answer closes by saying the rest are on file, which is
  the one sentence those rows were worth. The rejection reason is not invented, it is one of the
  Veriff partial-approval reasons in the knowledge base ("screen shot upload"); the pending one
  carries no turnaround time, because the knowledge base does not give one and a number a member
  might plan around is not ours to make up. Sentence case, like every other status in the shelf;
  the source writes it "Pending Review".
- **Bid eligibility**, `LICENCES` and `ELIGIBILITY` in `knowledge.js`. The licence a lot needs is
  the lot number hashed against the knowledge base's own four business licence types (Dealer,
  Dismantler, Exporter, General business). Keyed to the lot on purpose: eligibility is decided by
  the member's licence type, the state the lot is in and its title type, so a member can be
  eligible for one lot and not the next, and an account-level answer cannot explain that. The
  answer names the licence, then says where the member stands on it by joining to `DOCUMENTS`,
  which is why the pending dealer license gets "yours is in review" instead of being told to
  upload something twice. **Every lot is a lot the member cannot bid on**: the knowledge base's
  "No License Required" category and the broker route are real and are not modelled here, so
  trying more lot numbers never produces an eligible one.
- **Title and transport statuses** are the member portal's own lists, 14 and 12 of them, label
  and date for label and date. The sentence under each is ours: the source shows a badge and a
  "View doc" link, not an explanation. An earlier pass had invented "Pickup ready", "Mail or
  pickup ready" and "Archived" for titles and "Unavailable" for transport, none of which exist.
  `visit` marks the three where the member still collects in person, and it is the only thing
  the yard sentence keys off, so a renamed label cannot silently change the behaviour. The
  per-status action links are not reproduced at all: every card draws one "View". Two labels in
  the source are not reproduced either: the title list's
  `N/A; Bill of sale only` is stored here as `Bill of sale only`, and transport's `Unavailable`
  was removed from this list earlier and is not coming back without rechecking the lot-number
  hashes, since it is what took the list from 13 to 12. Every
  transport status carries a `note` as well, where none did. The ⓘ that first made them
  necessary is gone from the card, but they are still read by `statusLine()` in the typed
  answer, and a status that explains itself where its neighbour does not is worse there than
  it was on a card.
- **Yard location and opening hours**, `YARDS` in `knowledge.js`. Named the portal's way,
  state first: `TX-Dallas`, not `Dallas, TX`. That is the label on a Copart yard everywhere
  else the member meets one, so a shelf rewriting it as prose would be the one place in the
  account calling the same yard something else. `LOTS[].where` matches the names exactly, since
  `yardFor()` joins the two on that string. No locations service exists.
  The hours are identical across the three on purpose: inventing a difference to make the demo
  look richer is inventing a fact a member might turn up on. Read in two places now, and the
  `visit` rule separates them. On a row the yard is on every lot, doing the job the portal's
  Location column does, telling two lots of the same model apart; a delivered lot was still
  somewhere. The hours behind it are gated on nothing, because a press is a member asking. In
  the typed answer the yard is still a sentence nobody asked for, so it stays gated on `visit`.
  `yardFor()` gives a lot in the list the yard its own row showed and falls back to the status
  hash for a typed number, so a lot never moves between the row and the answer or between two
  retries.
- **The member's lots**, `LOTS` in `knowledge.js`: five vehicles in one metro, in the carousel
  under the title and transport answers. No inventory lookup exists. Their numbers are chosen
  to hash to a different status on *both* lists, so no two cards answer the same on either
  axis; check a new lot against both, and recheck all five if either list changes length. The
  photos are placeholders, a wash and the system's car glyph, deliberately not stock images
  pretending to be these lots. `statusFor()` is the one resolver both the cards and a typed
  number go through, so the two cannot disagree about the same lot.
- **The live agent** is scripted. No backend, no queue, no person. Replies cycle through four lines.
- **Every link** goes nowhere, on purpose.
- **Transcript "Download" and "Email it to me"** in the wrap-up panel write no file and
  send no mail. Each raises a success Alert above the transcript box for 4 seconds, which is
  how every other stub here behaves, but nothing lands in a real inbox. Neither button
  disables: wanting a second copy is ordinary, and a control that spends itself would make
  the member start another chat to get one.
- **The member's email address**, `survey.memberEmail` in `knowledge.js`, named in the mail
  receipt. It is on the RFC 2606 reserved `example.com` and deliberately not a `copart.com`
  address: a receipt naming a plausible internal mailbox is the kind of fake that gets
  mistaken for a real integration. In the real thing it is the member's own, read from the
  session. It matches the name in the page header so the demo does not contradict itself.
- **The survey ratings and comment** go to `console.info` and nowhere else.
- **Per-answer thumbs** and the reason behind a thumbs down go to `console.info` too.
- **`PAGES` hrefs** are placeholder routes. Real member portal URLs swap in one place.

## Open

- **KB answers are in the source's voice**, not Vallejo's. They carry internal vocabulary
  ("Decision Manager", "Cyber source"). Rewriting 189 answers is a content pass for someone with
  authority over the material; it cannot be done safely by paraphrase.
- **`licensing-documents`** states what two of three documents block, and deliberately does not
  guess at the third. There is a TODO at the point of use. An earlier version claimed a blanket
  bidding block, which was wrong: an unsigned power of attorney only stops the title being mailed.
- **`cannot-bid`** carries the same risk, listing "ID and licensing documents approved" as one
  prerequisite. If the real rules are more granular, it needs the same treatment.
- **Bid eligibility has no eligible outcome.** Every lot number produces a licence the member
  does not hold or has in review. The real flow has two more endings that the knowledge base
  documents and this does not: lots marked "No License Required", which any Basic or Premier
  member can bid on with a deposit and a photo ID, and buying through a Copart-approved broker.
  Adding either means deciding how a lot hashes to "you are fine", which is a product question.
- **The `bid-eligibility` intent took every "why can't I bid" phrasing from `ALIASES`.** The
  alias pointing at `bid-eligibility-revised-how-does-bidding-eligibility-work` was deleted
  rather than left to never fire, since intents are matched before retrieval. That entry is
  still reachable by its own wording. If the generic article is wanted back for some phrasings,
  take those phrases off the intent rather than restoring the alias, or both will match.

---

## What the portal actually offers

Transcribed from the member portal's own title and transport lists. **Nothing reads this**: the
shelf draws one "View" on every card (see the standing rule). It is here because it is the only
written record of the source, and because the shape of it is the argument for the
simplification: the action is nearly always some flavour of "look at this", the exceptions are
rare, and three statuses offer nothing at all.

| Title status | Offers |
| --- | --- |
| Awaiting from seller | nothing |
| Awaiting from state | nothing |
| Take action | View doc |
| Take action (mail only) | View doc |
| Mail hold | Edit, View doc |
| Mail ordered | View doc |
| Fedex label created | Track, View doc |
| In transit to member | Track, View doc |
| In transit to lender | Track |
| Delivered to member | Track, View doc |
| Delivered to lender | Track |
| Member picked up | View doc |
| Transporter picked up | View doc |
| Bill of sale only | View doc |

| Transport status | Offers |
| --- | --- |
| Take action | nothing |
| Delivery hold | View, Cancel order |
| every other one | View |

Two notes on fidelity. "View doc" is not a shorter "View": the portal uses it where the thing
behind the link is the title document, and it appears *beside* Track and *beside* Edit to tell
them apart, so the two words are two destinations. And the transport list in the source ends
with `Unavailable` (Pickup from offsite location), which is not in `TRANSPORT_STATUSES` here.

---

## The design handoff

A second deliverable lives at **https://cogent-handoff.vercel.app**, from its own directory,
`~/Downloads/Code/cogent-handoff`. It documents every shelf state with the computed styles
measured off this build, so **it goes stale whenever the shelf's UI changes** and has to be
regenerated from the running prototype rather than edited by hand.

`tools/` in that directory is the generator, `tools/capture-all.sh` runs all 11 scenes with the
arguments each needs, and `tools/verify-alignment.py index.html` is the gate: it decodes the
image each section ships, finds landmarks by pixel scan, and fails if one drifts more than
1.5px. Run it before deploying. Its README carries the traps, which are numerous and all of the
"looks fine, is wrong" kind.

The one state it does not cover is the end-chat confirmation dialog.

---

## Deploying, keeping the same URL

The production alias **https://chatbot-puce-sigma-84.vercel.app** belongs to the Vercel project
`chatbot` under `maitrichauhann-8070s-projects`.

`.vercel/project.json` is what ties this directory to that project. If it is missing, a deploy
creates a *new* project and a *new* URL. Link it once:

```bash
npx vercel link --yes --project chatbot
```

Then redeploy to the same URL with:

```bash
npx vercel deploy --prod --yes --archive=tgz --scope maitrichauhann-8070s-projects
```

`--prod` is required. Without it Vercel produces a throwaway preview URL instead.

`--scope` is required too, and the failure is misleading: without it the deploy returns
`"reason": "deploy_failed", "message": "Not authorized"`, which reads like a login problem and
is not one. `vercel whoami` answers, `vercel project ls` lists `chatbot` with the right
production URL, and the deploy still refuses. The team is `maitrichauhann-8070s-projects`,
which also holds `miticket-prototype` and `cogent-handoff`.

The deploy sends the **working tree**, not `HEAD`, so a dirty tree ships uncommitted work.
That is usually what is wanted here and it means live and `HEAD` can differ: checksumming a
live asset against `git show HEAD:` is not a reliable way to tell whether a change shipped.

**The deployment is public.** The knowledge base is readable by anyone with the link. Its own
header calls it customer-facing, but it carries internal detail. If that is not wanted, turn on
Settings → Deployment Protection → Vercel Authentication.

`.vercelignore` keeps `.claude/`, `tools/`, `dev-server.js`, and `README.md` out of the deploy.

---

## Rebuilding the knowledge base

```bash
node tools/build-kb.js ~/Downloads/knowledge-base.md
```

The parser strips what is written for the people maintaining the document rather than for
members: "Process purpose" and "Process scope" blocks, the author byline, and the topic title
echoed under its own heading.

It also strips the source's **Q&A notation**, which is page layout rather than content: a
question written `**Q: ...**` or enumerated `**1- ...**` / `**2. ...**`, and the `A: ` opening
the answer under it. Both strings are member-facing, so this leaked twice over: a bubble that
opened "A: Yes, if they are at the same yard" and a suggestion chip reading "Q: What if I'm
late?". 27 questions and 11 answers carried it.

Two traps if you touch that code. A letter is matched only against a **colon**, never a full
stop, because `A.` `B.` `C.` in this source is a lettered list of tracking methods whose first
item is not an answer. And the enumerator is capped at two digits so a question opening with a
year or a dollar figure keeps it. The `A:` strip applies to the first non-empty line of an
answer only, since that is where the notation lives and a later line beginning that way is
content.

Check the output for leakage before shipping. All three should be empty:

```bash
grep -i "purpose of this document" js/kb-data.js
grep -oE '"question":"(Q *:|[0-9]{1,2} *[-.)]) ' js/kb-data.js
grep -oE '"html":"<p>A *: ' js/kb-data.js
```

Rebuilding is deterministic, so the safest way to review a parser change is to keep a copy of
`js/kb-data.js`, rebuild, and diff: before this change the current parser reproduced the
committed file byte for byte, which is what made it obvious that the only entries the fix
touched were the 38 it was meant to.
