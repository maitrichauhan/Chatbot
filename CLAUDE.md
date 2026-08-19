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
| **The shelf sets only three type styles** | **12/16** for timestamps, day stamp, subtitle and status badges. **14/20** (Vallejo Body Small) for everything a member reads or presses: messages, card titles at 600, the wait line, chips, buttons. **18/28** for the shelf title and the confirm-modal title. Vallejo's Body (16/24) is inherited by wrappers but set on nothing, because it is drawn for a page column and this is a 400px panel. Card titles match the body size deliberately: weight, centring and the wash separate them, and a title set a step above the answers it interrupts oversells an optional question. |
| **Buttons inside chat cards are SM** | 32px, in the escalation offer, the queue and the survey. MD's 40px is a page-level size and reads as heavy stacked inside a card in the transcript. The queue button stays SM through `morphEscalate()` too: a control that resizes mid-morph reads as a different control. |
| **Nothing is 13px** | Everything that was Footnote is 12px/16. The 0.13 tracking went with it: it exists to open up 13px. Includes a local override of Vallejo's `.avatar-sm`. |
| **Links: blue, semibold, never underlined** | Applies to chat and host page. |
| **Links are inert** | Prototype: real `<a href>` for semantics and focus, but `chat.js` swallows the click. No `target="_blank"`, and no "opens in a new tab" text, because neither would be true. |
| **No handoff chip on an answered question** | "Talk to a live agent" appears only where Cogent has *not* answered: first miss, second miss, or an explicit ask. Check all intents if you add one. |
| **One noun for the people: "live agent"** | Every control and status line in the escalation flow. "member support" is the *department*, in sentences only, never on a button. A name is the *person*, once there is one. The matcher at `knowledge.js` keeps its "agent" phrases: members type them, so Cogent recognises them and never echoes them. |
| **Cards in the transcript are white, hairline, `--elevation-key`** | The escalation card and the wrap-up panel. They were on `--interactive-selected-wash`, which did two jobs at once, marking "the system is asking you to act" and separating the card from the transcript, and on a white body the second shouted. An edge and a lift separate without tinting. Blue survives where it means something: the primary button, lit stars, links. The old wash-contrast rule (nothing under 14px or below `--text-secondary` on it) no longer binds, since gray-600 clears AA on white at 5.75:1. |
| **Vallejo has no star, so the shelf drew one** | `#icon-star` / `#icon-star-filled`, page-local in `index.html` beside the other three, to the system's own icon conventions: 24px box, `currentColor`, 1.5 stroke with round joins for the outline, solid fill for the on state, matching the `icon-heart` pair. `vendor/icons.svg` stays untouched. The shelf may extend the system; it does not edit it. |
| **No required asterisk, ever** | Vallejo says so in the source, beside `.field-optional`: "(Optional)" is plain inline text, NEVER a required star. So the optional field is the one marked and everything else is required by default. In the wrap-up panel a disabled Submit carries what the reference's red asterisks were carrying. |
| **At most 3 suggestion chips at once** | `CHIP_LIMIT` in `chat.js` caps every source, so the greeting, the fallbacks and the KB chips are all held to it. Five wrapped onto four rows in the popup and read as a menu rather than a nudge. |
| **The lot picker rows are buttons, not radios** | A radio means "choose, then something happens to your choice", and it carries a selected state because acting comes later. Here the click is the answer: the row is pressed, the picker goes, the status arrives, and nothing is ever left chosen-and-waiting. So no radio and no selected outline. The spoken name is an explicit `aria-label`, since the three visible lines are adjacent spans and "Lot#" is heard as "lot pound". Rows are full width of the log, never the reference's 408px, which was the width of the Figma frame it was drawn in. |
| **Whatever is asking has the floor** | While the reasons card or the lot picker is open, the suggestion row is hidden. Each asks a question and its own rows are the answers; a second row of chips under it offered two sets of the same control doing unrelated things, one answering and one changing the subject. One CSS rule off their presence in the log, not a class every open and close path has to remember, so the row returns however they leave. Add to the `:has()` list if you add a third. |
| **"End chat" is a header control, not a chip** | The chip row is for things the member could *say*; ending a session is not one. It lives in `.shelf-header`, secondary at SM, shown in agent mode only. |
| **Timestamps show the time only** | No "Cogent ·" / "You ·" prefix. Speaker goes in as `sr-only` text, since bubble shape and side do not reach a screen reader. |
| **Sentence case** | Kept even though the live Copart page uses Title Case. Vallejo mandates it. |

---

## Shape of the thing

**Two forms.** Popup is the desktop default: a 400×780 card above the launcher, **non-modal**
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
for "End chat". If long knowledge base answers ever feel cramped in the 400×780 popup, shorten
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
- **Document status** is the hardcoded list from the Documents & forms design.
- **Title and transport statuses** are the member portal's own lists, 14 and 12 of them, label
  and date for label and date. The sentence under each is ours: the source shows a badge and a
  "View doc" link, not an explanation. An earlier pass had invented "Pickup ready", "Mail or
  pickup ready" and "Archived" for titles and "Unavailable" for transport, none of which exist.
  `visit` marks the three where the member still collects in person, and it is the only thing
  the yard line keys off, so a renamed label cannot silently change the behaviour.
- **Yard location and opening hours**, `YARDS` in `knowledge.js`, closing a lot status answer
  when `visit` is set. No locations service exists. The hours are identical across the three on purpose:
  inventing a difference to make the demo look richer is inventing a fact a member might turn
  up on. `yardFor()` gives a lot from the picker the yard its own card showed, and falls back
  to the status hash for a typed number, so a lot never moves between the card and the answer
  or between two retries.
- **The member's lots**, `LOTS` in `knowledge.js`: three vehicles in one metro, offered by the
  picker under the title and transport answers. No inventory lookup exists. Their numbers are
  chosen to hash to different statuses so the three rows do not all answer the same. The
  photos are placeholders, a wash and the system's car glyph, deliberately not stock images
  pretending to be these lots.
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
npx vercel deploy --prod --yes --archive=tgz
```

`--prod` is required. Without it Vercel produces a throwaway preview URL instead.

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
