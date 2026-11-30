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
| **The shelf runs on Vallejo 7.0's colours; the host page stays on 1.2** | The chatbot was ported from Vallejo 1.2 to 7.0 as "refresh the values, keep the structure": the class names, measured px, type ladder and every standing rule below survive, and only the colour token *values* moved to 7.0. A second pass then brought the **components** onto 7.0 as well, still under 1.2's class names and still scoped to the shelf: SM buttons take 7.0's 16px inset and MD 24px, both at -0.01em tracking; disabled is gray-100 ground, gray-600 label, no border, no shadow; primary and destructive carry `--shadow-xs` (`0 1px 2px 0 5%`) where 1.2 had a bevelled gradient; quiet hover keeps a transparent ground and deepens the label. Chips are 14px inset, 500 weight, -0.01em, with `--shadow-xs` and a gray-50 hover; a picked reason chip is blue-100 / blue-800 / blue-300. Fields lose 1.2's hover, focus is a 2px `--border-focus` outline at 2px offset with the border left at `--border-control` (now gray-300), and the composer takes `--radius-md`. Alerts take 14/12 padding, `--radius-lg` and an 18px icon. What did **not** move is the type: MD and chips stay 14/20 rather than 7.0's 16/24, alerts stay 14/20, and the modal title stays 18/28, because the three-style rule below outranks the system here. Two token moves matter for anyone editing colour: 7.0 puts `--text-tertiary` on gray-500, which is 3.73:1 on white and fails AA for text, so the shelf adds **`--text-inactive`** (gray-600, 5.39:1) and every readable line that used tertiary (day stamp, timestamps, note marker, typing label, lot line, disclaimer) reads inactive instead; tertiary is left to icons (rate thumbs, attach), where 3:1 is the bar. `vendor/tokens.css` + `vendor/vallejo.css` (1.2) stay linked for the host Copart page and for the tokens 7.0 dropped (motion `--duration-*`/`--ease-*`, z-index `--layer-*`, `--radius-pill`, the bevelled `--elevation-*`/`--shadow-*` system, `--gold`, `--gray-150`). The move lives in one block at the top of `css/chat-shelf.css`, scoped to the three chatbot roots (`.cp-fab#chat-launcher, #chat-scrim, #chat-shelf`), which redeclares 7.0's primitive rungs under 1.2's NAMES (`--gray-*` carry neutral's hexes) **and** repeats the whole semantic layer so its `var()`s re-resolve against them. Both layers are needed because a custom property substitutes where it is declared, not where it is used, so 1.2's `:root` semantics baked in 1.2's rungs before this file loads. `.vds-*` classes were deliberately NOT adopted, which is what let every rule here stand. Two 7.0 gaps: `--gray-150` (member bubble) → neutral-100 `#edeff2`, same to the eye; the shelf title takes neutral-800 and the confirm-modal title neutral-900, both at the kept 18/28. Do not "upgrade" the host page or adopt vds classes without the designer's call. |
| **No em dashes anywhere** | Overrides Vallejo, which mandates them for joining clauses. Use a comma, colon, or full stop. En dashes in ranges (`1–2 min`, `Aug 21–23`) are fine and required. |
| **Every size and space is even, and off the scale is worse than off by one** | Vallejo's type scale contains odd sizes (11, 13, 15); this shelf uses none of them. Note 15 is not a body size in Vallejo at all: all nine of its 15px rules are titles, and every one that sets a leading sets 20, so the 15/22 this file used to carry existed nowhere in the system. Spacing comes from `--space-*` only. Where an optical correction wants a half-step, round to the token, because a number only one rule knows is a number every later edit has to work around. (The header avatar used to be the example, taking 8px where it wanted 7.5px to sit on the title's cap height; it is now 40px and centred on the name and the line under it, so the offset is gone.) |
| **The shelf sets only three type styles** | **12/16** for timestamps, day stamp, subtitle and status badges. **14/20** (Vallejo Body Small) for everything a member reads or presses: messages, card titles at 600, the wait line, chips, buttons. **18/28** for the shelf title and the confirm-modal title. Vallejo's Body (16/24) is inherited by wrappers but set on nothing, because it is drawn for a page column and this is a 400 to 520px panel. Card titles match the body size deliberately: weight, centring and the wash separate them, and a title set a step above the answers it interrupts oversells an optional question. |
| **Buttons inside chat cards are SM** | 32px, in the queue, the survey and `Pay now` on an unpaid lot card. MD's 40px is a page-level size and reads as heavy stacked inside a card in the transcript. The queue button stays SM through `morphEscalate()` too: a control that resizes mid-morph reads as a different control. `Pay now` keeps the variant's shadow, which under 7.0 is only `--shadow-xs`. It used to be flattened by a `.chat-lot .btn` rule, because 1.2's `.btn-primary` shipped `--elevation-primary-rest`, two insets plus a `0 4px 12px -2px` ambient, and a lifted button in a flat card in a strip of five was the "ten shadows" the card rule refuses. 7.0 replaced that with a single contact shadow, `0 1px 2px 0 5%`, which is within a pixel of the `0 1px 1px rgba(0,0,0,0.05)` the Figma draws on this button, so the override was removed rather than kept fighting the system for a difference nobody can see. |
| **Nothing is 13px** | Everything that was Footnote is 12px/16. The 0.13 tracking went with it: it exists to open up 13px. Includes a local override of Vallejo's `.avatar-sm`. |
| **Links: blue, semibold, never underlined** | Applies to chat and host page. |
| **Links are inert** | Prototype: real `<a href>` for semantics and focus, but `chat.js` swallows the click. No `target="_blank"`, and no "opens in a new tab" text, because neither would be true. The external-link glyph the reference draws on these links is gone, at the designer's call: every link here is inert, so the mark promised something no link keeps, and it was making that promise on both the lot strip's foot and every lot card's status band. The strip's foot now carries only words ("Go to **Payments & logistics** to view all lots.", body ink with only the page name pressable, the way the member portal draws the pair), and the status band carries a chevron instead (see below). `#icon-external` stays page-local in `index.html`, rendered by nothing now. Note what is and is not the link at the strip's foot: "Go to" and "to view all lots." are body ink and only "Payments & logistics" is pressable. `PAGES` labels are plain text for that reason, escaped by whichever end writes HTML rather than pre-escaped in the copy. |
| **No handoff chip on an answered question** | "Talk to a live agent" appears only where Cogent has *not* answered: first miss, second miss, or an explicit ask. Check all intents if you add one. |
| **The end-chat confirmation names what is ending** | "End chat with live agent?", not "End this chat?". The control only exists in agent mode, so the thing being ended is the conversation with a person, and the old title left a member to infer which of two chats it meant. It keeps the standing noun rather than the agent's name: the name belongs to the turns in the transcript, and a title reading "End chat with Maya?" would make the same control read differently from one session to the next. |
| **One noun for the people: "live agent"** | Every control and status line in the escalation flow. "member support" is the *department*, in sentences only, never on a button. A name is the *person*, once there is one. The matcher at `knowledge.js` keeps its "agent" phrases: members type them, so Cogent recognises them and never echoes them. |
| **Cards in the transcript are white, hairline, `--elevation-key`** | The escalation card and the wrap-up panel. They were on `--interactive-selected-wash`, which did two jobs at once, marking "the system is asking you to act" and separating the card from the transcript, and on a white body the second shouted. An edge and a lift separate without tinting. Blue survives where it means something: the primary button, lit stars, links. The old wash-contrast rule (nothing under 14px or below `--text-secondary` on it) no longer binds, since gray-600 clears AA on white at 5.39:1 on Vallejo 7.0 (it was 5.75:1 under 1.2's `#62666F`). Note that gray-600 is now `--text-inactive`, not `--text-tertiary`: 7.0 moved tertiary to gray-500, which does not clear AA, so nothing readable is set in it. |
| **Vallejo has no star, no external link and no map pin, so the shelf drew three** | `#icon-star` / `#icon-star-filled` and `#icon-external` are drawn to the system's own conventions: 24px box, `currentColor`, 1.5 stroke with round joins, solid fill for a filled state, matching the `icon-heart` pair. `#icon-pin`, on the yard line of a lot card, is different: it is **supplied artwork**, so it keeps the 16px box and the 1.3 stroke it came with rather than being redrawn at 24/1.5, the way Cogent's mark keeps the 1100 box that came with it. Anything rendering it has to keep the outer `<svg>` viewBox at 16 to match, and must not set `stroke-width` in CSS: the paths carry `stroke` and `stroke-width` as presentation attributes, which beat what a `<use>` inherits, and a CSS width would overwrite the weight it was drawn at. Its only edit from the source is the standing one, `#343A42` to `currentColor`, since that hex sits between gray/700 and gray/800 and belongs to no token here. All four live page-local in `index.html`; `vendor/icons.svg` stays untouched. The shelf may extend the system; it does not edit it. |
| **No required asterisk, ever** | Vallejo says so in the source, beside `.field-optional`: "(Optional)" is plain inline text, NEVER a required star. So the optional field is the one marked and everything else is required by default. In the wrap-up panel a disabled Submit carries what the reference's red asterisks were carrying. |
| **At most 3 suggestion chips at once** | `CHIP_LIMIT` in `chat.js` caps every source, so the greeting, the fallbacks and the KB chips are all held to it. Five wrapped onto four rows in the popup and read as a menu rather than a nudge. |
| **One control per lot card: "View details"** | The card itself is a record. It was a button once (press one, get its status back as a new turn), then a record with two ⓘ on it, one for the yard's hours and one for the status note. Both are gone: an `<a>` drawn as Vallejo's secondary button at SM, full width at the foot of the card, is the one thing on it a member can press. Nothing the ⓘ held is lost, because neither was the only home for its words: `statusLine()` still carries the note and `yardLine()` still carries the hours in the typed answer, which is where a member who asked in words gets them. The border and radius on the card are back, which the vertical rows deliberately dropped: in a column three bordered boxes read as three targets and a hairline divider said "list" instead, but side by side there is no divider to say it and the border is what makes one card one thing. Card and band are flat, where the escalation card and the wrap-up panel take `--elevation-key`: those are one card each asking for something, and five lifted cards each holding a lifted button in a strip this narrow is ten shadows. `aria-label` went with the old button; "#" is a shown-not-spoken glyph and "Lot" is both, since a screen reader says "number sign". **One exception, and only on the payment axis**: see the row below. |
| **The status band is the card's one target** | It was a gray band plus a full-width "View" button under it; before that, a record with two ⓘ on it. Now the band itself is an `<a>`: the status label, a chevron at the far edge of the same line, and the qualifier underneath. One target instead of two elements, because the band was already the thing a member reads the card for, so making it the thing they press removes a control without removing an action and puts the card back to three parts. It is `--interactive-selected-wash` rather than the canvas gray it used to carry, because in this shelf blue means "you can act on this" and gray said "here is a fact". Still the one tint on the card. The mark is a chevron, not the external-link glyph the band used to carry: the band opens the lot's details, so "there is more of this to see" fits it better than a promise of leaving the site, and the shelf's links are inert besides. It is supplied artwork, `#icon-chevron-right-fill`, page-local in `index.html` at the 16 box and solid fill it came with (the `#icon-pin` convention), hex swapped to `currentColor` so the band's link colour drives it; it is a filled glyph, so `.chat-lot-line svg` fills rather than strokes. The glyph sits at the band's far edge rather than against the last word: the labels differ in length across five cards, and a mark that moved with each one would read as five different affordances. Hover deepens the wash to `--blue-100` rather than changing the type, because it is a surface you press, not a phrase you follow. |
| **…except on a lot that owes money, where there are two** | A due or overdue payment card carries the band **and** a full-width `Pay now` under it, by the designer's call and following the Figma frames. This is the one place the rule above is broken, and the reason it is not the old "View details" button coming back is that paying is a different act from looking. The removed button was the band's own action spelled twice, so the card said one thing with two controls; `Pay now` is a second action the band does not offer, and a member who owes money should not have to read a details page to find out where to settle it. A **paid** card keeps the band alone, so the button's presence is itself the signal. **The button belongs to the payment answer only.** Title and transport cards never carry it, the two holds included: `Mail hold` and `Delivery hold` say they are waiting on payment and carried the button for a while (through a `pay: true` flag on those entries), but the designer took it back off, so paying is offered where the member asked about paying and a title or transport card is the band alone. `renderLotPicker` appends it when the status carries an amount owed, which only a payment status does. It is inert like every link here, for free, via the delegated swallow in `chat.js`. Its accessible name carries the lot number (`aria-label`, "Pay now for lot 61015838"), because five buttons reading "Pay now" in a row name five different debts, and `aria-label` rather than an `sr-only` span because `.sr-only` is `position: absolute` and would have sat outside the button's flex flow anyway. |
| **The band reclaims its own type from the link rule** | `#chat-log a:not(.chat-link):not(.btn)` paints every anchor in the log blue and semibold, which would have turned the label and its qualifier into two lines of link text. `.chat-lot-status` sets `color` and `font-weight` back explicitly, so only the glyph reads as blue. Its accessible name carries the lot number in an `sr-only` span appended **last**, after the qualifier: inside the label it came out as "…84330933Sep 8, 2:00 PM CT", the number running straight into the date. |
| **The portal's per-status action lists are not reproduced** | The member portal offers a different action set per status: mostly one link, several with two, and three with none at all. Those lists are recorded under [What the portal actually offers](#what-the-portal-actually-offers) because they are the only written record of the source. The shelf shows one target per card instead, so five cards in a strip carry one repeated affordance rather than a ragged row of Track / Edit / View doc / Cancel order, and a member reads the strip for its statuses rather than for its controls. |
| **A `.btn` in the log keeps the variant's colours, not the link rule's** | `#chat-log a:not(.chat-link):not(.btn)` is the link rule. Without that last exclusion an anchor carrying a Vallejo button variant came out with the link's blue semibold label inside the variant's gray edge, which is neither the system's secondary nor its quiet and looked deliberate. One exclusion in the rule rather than a colour override on every anchor-button a later component draws. |
| **The strip is a carousel, five cards, and it bleeds** | `LOT_LIMIT` in `chat.js` holds it to five however long `LOTS` gets, for the reason `CHIP_LIMIT` exists: the sentence above calls these the recent ones, and a strip that keeps going stops being "your most recent" and starts being inventory, which is what the Payments & logistics link is for. Cards are a fixed 240px, so one and a half are visible at the panel's 400px floor and in the 375px sheet alike, and two at its 520px ceiling; the clipped card at the panel edge is the affordance either way. That means giving up what the vertical list was for, every status on screen at once. The strip escapes the body's 20px inline padding with a negative margin and takes it back as its own padding, so the first card lines up with the sentence and the last runs under the panel edge. **A visible scrollbar, and no hairline**: the bar is the affordance. It was hidden for a while, on the argument that every app shipping this pattern hides it and lets the clipped card carry the signal, which is true on a touch screen and false with a mouse, where sideways scrolling means holding shift. The hidden bar was then replaced by a pair of chevrons, and those had to overlap the cards, because a strip that bleeds to both panel edges leaves no room beside it: the right-hand one sat on the second card's lot number and model name. A bar under the cards covers nothing. It is drawn thin with a thumb on no track, `scrollbar-width` and `scrollbar-color` for Gecko and the `::-webkit-scrollbar` parts for Blink, so it reads as belonging to the strip rather than as a panel of chrome under it. The `border-top` that used to separate the "View more lots" line from the strip stays gone: a full-width 1px rule directly under a horizontal scroller reads as a scrollbar track, and now that there is a real one there it would read as a second. Its 12px of padding still does the separating. The keyboard never depended on any of it: every card holds a focusable link, so tabbing scrolls each one into view. Do not widen it past that: `.chat-body` has `overflow-y: auto`, so its `overflow-x` is `auto` too, and anything wider puts a second scrollbar across the whole shelf. |
| **The strip stays in the transcript** | It is part of an answer, so it lives as long as the answer does. `submitMessage()` used to call `clearLots()` alongside `clearEscalate()`, on the reasoning that anything typed while the strip is up settles the question it was asking. That reasoning died when the cards started carrying the status: the escalation offer really is a question and typing past it chooses neither, but the strip answers, and no other answer in the log is deleted because a second question followed it. A member who asks about their title and then about payment can scroll back and the title strip is still there, statuses and all. `clearLots()` is gone entirely, along with its other caller at the top of `renderLotPicker`. **So the block carries no `id`.** It had one, `chat-lots`, which was only ever how the previous strip was found and removed; with several strips live at once an id would be duplicated across all of them. Everything that styles or finds a strip keys off the class, `.chat-lots` / `.chat-lots-group`, and `.chat-msg:has(.chat-lots)` is per-turn so each strip still claims the full column of its own row. Nothing suppresses the chip row off the strip's presence (that rule keys on `.chat-rate-reasons` only), so lingering strips do not silently swallow suggestions. |
| **The popup is fluid; the sheet is not** | `width: clamp(400px, 30vw, 520px)` and `height: clamp(640px, 82dvh, 880px)`. It was a fixed 400×780, which was drawn for a laptop and stayed 400 on a 27in display, where it read as a phone taped to the corner while the answers inside wrapped every second line. 400 is the floor because every measurement in this file was tuned against it and it is what the sheet takes over from below 600px; 520 is the ceiling because a chat column wider than that stops being a panel beside the page and starts being a second page. It was 32vw with a 560 ceiling for a moment, which was a little wider than it needed to be at every size. `vw` rather than a container query, because the panel is fixed to the viewport and the viewport is what it shares. Below 600px the sheet's own rules override both, so the phone is untouched. |
| **The end-chat confirmation is a fixed 320px, not panel-width** | It carried `max-width: 100%`, which cancelled `.modal-sm`'s own 400px cap and let the card grow with the shelf: once the panel became fluid the card followed it out to the ceiling and filled the width edge to edge, reading as a step in the conversation rather than a card over it. 320 rather than the system's 400, and this is the one place the shelf cannot take a Vallejo size: the panel's floor is 400 and the scrim insets it 16 each side, so a 400px card has 368px to live in and fills it whatever the modal class says. 320 leaves scrim down both sides at every panel width. Inside it the card is 7.0's modal: 24px padding, a 16px gap, an inset gray-100 hairline instead of a drop shadow, a 10px title-to-body step, body on `--text-inactive`, and a 50% gray-950 scrim. The footer is two buttons sharing the width at 8px apart, SM class at 7.0's 36px modal-button height; the title stays 18/28 and the body 14/20. |
| **Four things in a lot card, in this order** | Taken from the Figma at `287:3350`. The photo first, full width at 3:2: five cards in a strip are told apart by the vehicle before anything else is read. Full width because at 240px there is no room for a photo beside the text. Then the **vehicle as the card's title**, semibold on `--text-primary`, and under it **one quiet line carrying everything else that identifies the lot**, `Lot 84330933 · TX-Dallas` on `--text-inactive`. That replaced three lines, number then vehicle then yard, and with it the mono lot number, the `Lot #` prefix and the pin. The title is the same 14/20 as the line beneath it: weight and ink separate them, and a title set a step above the answer it introduces would outrank the status band, which is what the card is read for. Then the status, in a band on the blue wash, which is also the card's link. Every colour comes off the semantic ladder, `--text-inactive` included: the design draws that line at `#626B78`, which on the Vallejo 7.0 ladder the shelf now runs on is exactly gray-600 (7.0's neutral-600), so `--text-inactive` carries it precisely. It read `--text-tertiary` until 7.0 moved tertiary down to gray-500. Under 1.2 gray-600 was `#62666F` and the ladder merely already had a rung close enough; the 7.0 colour refresh made it exact. `align-items: stretch` on the strip and `margin-top: auto` on the card's **foot block** put every card's last element on the floor of its card, so the cards line up along their **bottom** edge, which is the edge each one ends on. The auto margin used to sit on the band itself, and moved when the foot gained a second child: a band keeping its own `margin-top: auto` inside a flex column would have pushed itself away from the button under it. The foot is always drawn, even on a title or transport card where it holds only the band, so there is one code path and the two older axes render exactly as they did. What the alignment now means is worth stating, because it is not what it was: a paid card's **band** lines up with a due card's **button**, not with its band. That is the right reading, since the thing being levelled is where the card ends. Amounts in the typed sentence take `--error-accent` when overdue (`.chat-amount-overdue`); the design draws `#c3251a`, and on Vallejo 7.0 `--error-accent` is `--error-600` is exactly `#c3251a`. Under 1.2 error-600 was `#C20022` and this was an approximation onto the semantic ladder, the same treatment `#626B78` got; the 7.0 refresh retired the approximation and the red is now the frame's own hex. Colour is not carrying it alone: the word "overdue" is in the sentence and in the band. The band **hugs its content**, one line or two: it carried a `min-height` of 64 to match the design, which holds its second line open with a zero-width space, and that is right only if every status has a qualifier. Several of the portal's labels have none, and "Mail ordered" or "Take action" alone sat at the top of 64px with half a band of empty wash under it. Inside the band the status is the label with the glyph at the far edge, and whatever qualifies it on the line underneath, never beside. `whenLine()` in `knowledge.js` rewrites the qualifier for that position. |
| **The yard is the tail of the lot line, not a link and not a target** | It was blue and semibold and it never navigated: it opened a panel, so a link-coloured word promised a place and delivered a tooltip. Then plain text with an ⓘ. Then the third line of the record, behind `#icon-pin`, because the name alone sat under the vehicle name in the same ink at the same size and read as a third line of the model. It is now the second half of `Lot 84330933 · TX-Dallas`, and **the pin is gone**: the glyph existed to stop that confusion, and with the number beside it and a semibold title above it there is nothing left to confuse it with. The hours are still reachable in the typed answer, gated on `visit`. `#icon-pin` stays in the sprite in `index.html` and is currently rendered by nothing; its entry above is kept because what it records is how to carry *any* supplied artwork, not just this glyph. Yard names keep the portal's state-first form, `TX-Dallas`: the Figma writes `Vallejo, CA`, which is mock content, and the pattern it specifies is `Lot {number} · {yard}`, not a renaming of the yards. |
| **Four intents want a lot number; only three want the cards** | `lookup` on an intent says how a bare lot number sent next should be read (`title`, `transport`, `payment`, `eligibility`), and `cards` says whether the strip goes up. They are separate fields because bid eligibility wants the number and not the strip: those five cards are lots the member has already **won**, and a lot they cannot bid on is not among them. Both used to be a ternary chain on the intent id in `chat.js`, so adding a lookup meant editing the flow instead of the data. Payment was the first axis added after the split and it cost two data edits and one line of flow, which is the whole argument for the fields. `statusFor(lot, want)` in `knowledge.js` is the one resolver, and **title is its explicit default**, not its else-branch: it read `want === 'title' ? TITLE : TRANSPORT` until payment arrived, which would have made a third `want` silently return a transport status. Nothing had ever hit that branch only because both call sites defaulted to `'title'` themselves, one of them a duplicate of the resolver's own ternary in the other file. |
| **The intro names which status the cards carry, and the order they are in** | "Below is the transport status for your most recently won lots", or the title status, or "their payment status, most urgent first". The intents put up an identical strip, so the only thing saying which one the member is looking at used to be the question they had already stopped looking at. Payment extends it: it is the one axis that reorders the strip, so a sentence naming only the axis would leave the reordering unexplained. **The sort is state first, then amount**: every overdue lot, then every due one, then the paid ones, with the larger figure first inside each state. It ranked on amount alone at first, which floated a large *due* lot above a small *overdue* one, and that is the wrong advice: what makes a payment urgent is that its date has passed, not that the figure is big, so a $20.34 overdue lot that is blocking a title today outranks a $2,211.55 due lot that is blocking nothing yet. That is also why the sentence says "most urgent" and not "most owed", which would be a promise the sort does not keep. `PAYMENT_RANK` holds the sequence, kept separate from the hashed `PAYMENT_ORDER` because reordering that one would silently reassign every typed lot's state. `LOT_PICKER.order()` does the sorting, in `knowledge.js` beside the data it orders, and it returns a **copy** so `LOTS` is never mutated. It runs **before** `LOT_LIMIT` slices to five in `chat.js`, never after: sorting a list that has already been cut would be ordering the wrong five the moment `LOTS` grows. |
| **Whatever is asking has the floor** | While the reasons card is open, the suggestion row is hidden: it asks a question, its own chips are the answers, and a second row underneath offered two sets of the same control doing unrelated things, one answering and one changing the subject. The lot strip used to be in this rule and has left it. Its cards carry the status instead of waiting to be pressed for it, so they answer rather than ask, and the chips under them follow on from what they said. One CSS rule off the card's presence in the log, not a class every open and close path has to remember. **And on a thumbs down the row does not come back.** The CSS only covers the card being open, so the chips reappeared the moment it closed, which put three more things to ask directly under a "Thanks for the feedback" on an answer the member had just called wrong. `setSuggestions(null)` runs on the down-vote itself rather than in `submitReason`, so it covers closing the card without picking a reason too: the thumb is the feedback and the reason is only the detail. It is not restored if the vote is taken back, because the next answer sets its own chips and an empty row is not wrong. A thumbs up is untouched: it thanks and stops, and it has not said the answer was bad. Add to the `:has()` list if you add a second. |
| **The wrap-up's two buttons are a stack with the primary on top, in both forms** | Submit over "Start new chat" in the survey, Close over "Start new chat" after it. One layout everywhere, so a member meets the same pair shape wherever they are. Both were rows once and each had its own reason: the survey's pair sat side by side on the phone because a *quiet* button under a primary one at the same width reads as a second, lesser submit rather than a way out, and the post-submit pair was a row in the popup because it sits directly under the receipt alert where a row is compact. Neither survives the change: docked, the exit is an outlined `btn-secondary` and not a quiet one, so it does not read as a lesser submit; and stacked, the post-submit pair still sits directly under the alert. `is-pair` and its CSS are gone, used by nothing. What still differs by form is only where the stack lives and what the exit weighs: docked in the footer with an outlined exit on the phone, in the body with a quiet one in the popup. The footer is Vallejo's `position: sticky; bottom: 0`, so docking is what pins the stack across the bottom of the sheet. Order is DOM order, never `order`, so focus follows the eye, and `layoutWrapActions()` keys off `.btn-primary` rather than a `data-act` because only the survey's own pair carries one. |
| **"End chat" is a header control, not a chip** | The chip row is for things the member could *say*; ending a session is not one. It lives in `.shelf-header`, secondary at SM, shown in agent mode only. |
| **The panel control minimizes, it does not close** | The header's `#chat-close` button drew an × labelled "Close Cogent", but pressing it ends nothing: the transcript survives and, in agent mode, so does the agent, which can still speak to a closed panel (see the "message arriving on a closed panel" rule). An × reads as "discard"; the button only tucks the panel back into the launcher. It is now a minus, `#icon-minus`, labelled "Minimize Cogent", the window-minimize idiom. The glyph is `#icon-plus` with its vertical stroke removed, so it keeps the system's 24 box and 1.5 round-capped weight rather than being drawn fresh. This sharpens the split the row above draws: "End chat" is the one hard stop, worded and agent-mode only, and the minus is the soft put-away. **The launcher (`.cp-fab`) stays on screen when open and its mark crossfades to a minus**, so pressing it minimizes too (the launcher click calls `closeShelf()` when open, and the crossfade is pure CSS off `aria-expanded`: `.cp-fab-icon-close` fades and rotates in as `.cp-fab-icon` fades and rotates out). That gives **two minimize controls, the launcher and the header, by the designer's call** (see the screenshot the change came from). This reverses an earlier pass that removed the launcher toggle to avoid exactly that redundancy: at that point the launcher was `display: none` when open and the panel took its corner (`transform-origin: bottom right`) so the bubble read as becoming the panel. Now the panel parks **above** the launcher instead (`.chat-shelf` `bottom: calc(56px + var(--space-4) * 2)`), leaving the minus pressable in its corner rather than hidden behind the panel. The open-state glyph is the **minus** (`#icon-minus`), not the X (`#icon-close`) the toggle originally carried: the launcher minimizes, it does not discard, so it takes the header's own minimize idiom. The id stays `chat-close`; the launcher's `aria-label` stays "Open Cogent" with `aria-expanded` carrying the open/collapsed state (the header button is the one labelled "Minimize Cogent"). **Minimizing always leaves the circle, never the "Ask Cogent" pill**, by the designer's call. The pill is a plain CSS `:hover` rule, so the instant `closeShelf()` drops `aria-expanded` a pointer resting on the launcher satisfies it and the label snaps open under the cursor, which is exactly where the cursor is when the launcher is what was just pressed: the member asks to put the panel away and is offered "Ask Cogent" back in the same gesture, which reads as a bounce rather than a close. `closeShelf()` sets `data-quiet` on the launcher and both hover rules in `copart.css` are guarded on `:not([data-quiet])`, so the button still darkens (it really is under the pointer) but does not unfurl. It is armed on **every** close, the header's minus and Escape included, and cleared by the first capture-phase `pointermove` or `pointerdown` landing outside the launcher, so leaving and coming back is a fresh approach and gets the label. Arm-always-disarm-on-leave rather than arming only when `matches(':hover')` says the pointer is there: a wrong read there would leave the attribute armed with nothing to disarm it and the label gone for the rest of the visit, where the disarming event here is one the member cannot avoid producing. `pointermove`/`pointerdown` and not the launcher's own `pointerleave`, because a leave never fires if the pointer was never there, and a touch tap latches `:hover` with no leave until something else is touched. |
| **A message arriving on a closed panel is a count, a tab title and a live region, and no sound** | Closing the panel does not end a chat with a person: the transcript and the agent both survive it, so a member can walk away and the agent can still speak. Three signals carry it. A **count on the launcher**, which is the only part of the shelf still on screen: `.cp-fab[data-unread]` already drew a 12px ringed dot for the first-visit attract state, and a *numeric* value now renders a **circle**: 18 square, `--radius-full`, mono 12/16 at 500, `--text-inverse` on `.badge-count-error`'s `--error-accent`, plus the ring so it reads on the blue gradient. That is `.badge-count` in everything but shape, and the shape is a deliberate departure: Vallejo draws it as a pill with `min-width: 18` and `--space-1-5` each side so it can widen into a line of text, which is right on a bell and wrong on a round button, where an oval reads as a circle that failed. Two digits still fit, since mono at 12px is 7.2px a character; at three it wants a "9+" rather than a wider badge. Both forms are anchored on the circle's edge with offsets that count the 2px ring, because the drawn box is 22px and not 18, and placing either from the unringed size puts it inside the button on top of the mark. Dot means "you have never opened this", a number means "somebody said something", which is the same split the page's own header bell draws between phone and desktop. A **`(n)` prefix on `document.title`**, which is how you reach a member who has changed tabs. And a page-level `aria-live` region, because the first two are silent to a screen reader; it sits outside the shelf because the panel is `hidden` while closed and a live region in a hidden subtree announces nothing. **No sound, and that is a decision rather than an omission.** This is a help centre, not a messaging app a member lives in; the autoplay gate is a user gesture and chatting has already provided several, so it would fire reliably rather than being harmlessly blocked; and there is no `prefers-reduced-sound` to read, so nobody who does not want it can be honoured. If it is ever wanted it belongs behind a member setting that starts off and fires only while `document.hidden`. Opening the panel is reading: `clearUnread()` takes down all three and cancels the pending message. |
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

**The escalation card opens on the queue.** Asking for a person, or a second miss, puts up
`.chat-escalate` already reading "Connecting you to a live agent", the wait line under it and a
single `Cancel request`, built by `renderQueue()`. There used to be a decision step first, the
same card titled "Talk to a live agent" with a Cancel / Wait pair, retitled in place by
`showQueue()` and resized by `morphEscalate()` once Wait was pressed. The designer cut it: a
member who asked for a person has already decided, and the queue's cancel is the way back out,
so both functions went with it. `collapseEscalate()` still collapses the card into the note
that replaces it, on arrival and on cancel, so neither exit jumps the transcript. The waiting
signal is the **typing dots**, not Vallejo's spinner, because a 700ms spinner is a
sub-ten-second affordance and the member has already learned those dots mean a reply is coming.

**Answers come from the knowledge base**, not hand-written copy. `tools/build-kb.js` parses the
markdown into `js/kb-data.js`; `js/retrieval.js` scores against it. `INTENTS` in
`knowledge.js` holds only what the KB cannot answer: lot status, escalation, greeting, thanks.
Everything topical was deleted from it deliberately, so there is one source per answer.

**Escalation** connects straight away now, at the designer's call (it used to offer first). The
queue is cancellable, because a wait you cannot leave is a trap, and the composer stays live
while it runs. Out of support hours there is no queue at all: the offline message answers instead.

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
- **Payment status**, `PAYMENT_STATES` and the `payment` record on each row of `LOTS`. Three
  states, `paid` / `due` / `overdue`, from the designer's frames rather than from the member
  portal, which is why this one is keyed by name where title and transport are indexed lists:
  two of the three labels embed the lot's own amount, so they cannot be static strings.
  Amounts are **integer cents** so the sort is exact and the formatting is one `Intl` call
  pinned to `en-US`. Nothing is ever charged: `Pay now` is inert like every other link here.
  The two unpaid notes say what being unpaid **blocks**, which is the same claim `Mail hold` and
  `Delivery hold` make from their own side, but **not in the same words**: they read "arrange
  transport" where the transport note reads "book delivery", at the designer's call, because
  payment is read before anything has been arranged and "book" presumes an order that may not
  exist yet. Both unpaid notes carry the phrasing, so a due card and an overdue card in one strip
  cannot say the same thing two ways; reword them together or not at all.
  The overdue note deliberately names **no late fee**: no penalty is modelled anywhere,
  and a charge a member might plan around is not ours to invent, the same reason the pending
  document carries no turnaround time. Typed lot numbers outside the five hash through
  `pickStatus` at **salt 13** for the state and a second derivation off the same hash for a
  stable amount, so a given number always names the same figure. Two traps in that one line.
  The modulus is 499000, deliberately **not** a multiple of 3, or the amount would carry the
  state's own residue. And the hash is **remixed before the modulus** rather than used raw:
  `lotHash` is the times-31 rolling hash, so two lot numbers differing in the last digit differ
  by exactly 1 and the modulus preserves it, which had 10000001 and 10000002 owing $111.12 and
  $111.13. `Math.imul(hash, 2654435761) >>> 0` avalanches the low bits; `imul` and not `*`
  because the product exceeds the 53 bits a JS number holds exactly. Across 400 hashed lots
  that gives 253 distinct dollar figures and an even state split, and it is still pure, so a
  retry names the same figure.
- **The member's lots**, `LOTS` in `knowledge.js`: five vehicles in one metro, in the carousel
  under the title, transport and payment answers. No inventory lookup exists. Their numbers are
  chosen to hash to a different status on *both* **hashed** lists, so no two cards answer the
  same on either axis; check a new lot against both, and recheck all five if either list changes
  length. **Payment is not in that invariant and cannot be**: three states across five lots
  makes a repeat arithmetically forced, so payment is authored per row rather than hashed, and
  what constrains it instead is a **cross-axis** rule. Payment is the first axis that makes
  claims about the other two. `TITLE_STATUSES` has `Mail hold`, whose qualifier is "awaiting lot
  payment" and whose note reads "We cannot mail the title until the lot is paid in full";
  `TRANSPORT_STATUSES` has `Delivery hold`, "awaiting payment", "We cannot book delivery until
  the lot is paid in full". Any lot whose title or transport hash lands on one of those **must**
  be unpaid, and that is what fixes the current mix at two unpaid (61015838, 47230006) and three
  paid, rather than any aesthetic call about the strip. This trap is nastier than the
  distinctness one above, because a collision does not look like a bug: it shows up only as a
  card reading "Paid" beside a note saying we cannot mail the title until the lot is paid. If
  you change a lot number, rehash all three axes and recheck this, not just distinctness. The
  photos are real auction shots supplied by the designer, in `img/lots/` (cropped to 3:2,
  480x320 webp), and they are **reused**: six pictures across five won lots and every typed
  number, which the designer accepted for a prototype. The vehicle names were changed to match
  the pictures, so a card's title and its photo always name the same car; `photoFor()` reads the
  same row or the same hash as `vehicleFor()` for that reason, and `VEHICLES` entries carry both. `statusFor()` is the one resolver both the cards and a typed
  number go through, so the two cannot disagree about the same lot.
  A lot number the member types in that is **not** one of these five still gets a card, and its
  **vehicle is hash-derived too**, from `VEHICLES` via `vehicleFor()`, the same way its status
  and yard are, so the card names a car ("2018 Volkswagen Jetta S") rather than sitting under a
  bare lot number and a given number names the same car on every retry. The card used to leave
  the number as its own title for a typed lot and invent nothing; the designer's call is that
  every card is the same three-part shape, so the fake now extends to the vehicle. `VEHICLES`
  holds none of the five won lots' own cars, because a won number is answered from its row by
  `vehicleFor` before the hash is reached, and the split keeps a colliding typed number from
  being dressed as a lot the member already owns.
- **The live agent** is scripted. No backend, no queue, no person. Replies cycle through four lines.
- **The agent's message to a closed panel** is a single scripted line on a 6 second
  timer, `ESCALATION.awayReply`, fired by `scheduleAwayMessage()` when the panel is
  closed while `mode === 'agent'`. Nothing is listening and nobody is typing: the
  delay is short so the state can be seen in a demo rather than waited out. It is
  the one line the agent says that is not a reply to something, and it promises
  nothing about how long the chat stays open, because no timeout is modelled and a
  number a member might rely on is not ours to invent. The count only ever reaches
  1, since one message is scheduled and reopening cancels it; the badge is built to
  count because a real one would.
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

## Where the payment frames were not followed

The payment answer comes from three Figma frames in the Chatbot file, `366:3053` (paid),
`366:2911` (due) and `366:2982` (overdue). Three departures from them are **deliberate**, taken
at the designer's call so the axis matches the two already here rather than the frames. Do not
"fix" them back.

1. **Sentence case.** The frames write `is Paid.`; the shelf writes `Lot 84330933 is paid.` This
   is the standing sentence-case rule, which already overrides the live Copart page's Title Case,
   and a status capitalised mid-sentence on one axis only would be the odd one out.
2. **The overdue band reads `overdue`, not `due`.** The frame labels the overdue band
   `$20.34 due`, the same word the due band uses, which leaves the two states distinguishable
   only by the red. The band is the one line a member reads the card for, and it now says which
   state it is in.
3. **Dates take the shelf's form.** `Dec 12`, not the frame's `12/12/2026`. Every other date in
   the shelf is written this way, and a numeric date beside them would read as a different kind
   of fact. It also drops a year the fixture has no reason to assert.

One thing the frames specify that **was** followed against a standing rule is the `Pay now`
button, which gives an unpaid card two targets. That is recorded in the standing rules table.

---

## The design handoff

A second deliverable lives at **https://cogent-handoff.vercel.app**, from its own directory,
`~/Downloads/Code/cogent-handoff`. It documents every shelf state with the computed styles
measured off this build, so **it goes stale whenever the shelf's UI changes** and has to be
regenerated from the running prototype rather than edited by hand.

**It is current as of 2026-10-26**: 16 scenes, the payment strip and the three launcher states
included, with the alignment gate passing. The "Handoff offer" scene was retired when the offer
step was cut, and the queue scene now reaches the card by sending the question and waiting for
`.chat-escalate.is-waiting` rather than clicking Wait. Every header scene documents the
subtitle line ("AI chatbot" / "Live agent") and the 40px avatar. Any later UI change makes it
stale again.

The handoff's `.venv` (Pillow, for the generator) breaks the **chatbot's** deploy even though
`.vercelignore` lists `cogent-handoff/`: the CLI rejects its `bin/python3` symlink before the
ignore applies, with "is not a valid symlink". Move `.venv` out of the tree for the chatbot
deploy and put it back afterwards.

`tools/` in that directory is the generator, `tools/capture-all.sh` runs all 16 scenes with the
arguments each needs, and `tools/verify-alignment.py index.html` is the gate: it decodes the
image each section ships, finds landmarks by pixel scan, and fails if one drifts more than
1.5px. Run it before deploying. Its README carries the traps, which are numerous and all of the
"looks fine, is wrong" kind. Set `HANDOFF_WORK` to a scratch directory first, or a capture
drops its artefacts next to the generator.

The Foundations section is gone at the designer's call, so the token scales are reachable
only through the header's link to Vallejo; the spec panels still name the tokens they use.
Region annotations hatch their padding the way Figma's inspector does, and deliberately do
not hatch the gap: the gap value is measured but the children's positions are not.

Every shelf state now has a section, the end-chat confirmation and the unread launcher
included. The launcher one is framed on the launcher rather than the page, since a 56px
button in a 1440px shot is a sliver of picture; its crop has to be exactly that 56px box at
2x, because hotspots are percentages of the frame and a larger crop slides them all. Two things worth
knowing about that pass. The gate's landmarks were all in the top half of their frames, and a
check that only looks at the top cannot see a panel that is the **wrong height**: `dvh`
resolved against `innerHeight` when the rects were read and against the window box when the
frame was rasterised, so everything anchored to the panel's bottom had shipped about 14px
below its own hotspot in seven sections. `settle()` pins the panel's box now, and the gate
carries a bottom-half landmark. And the confirmation is the first thing in the shelf with a
translucent ground and the first documented region whose colour is a gradient, so the
generator had been reporting the scrim as opaque ink and the one blue button on the screen as
having no ground at all.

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
