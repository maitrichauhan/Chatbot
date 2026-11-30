/* Capture harness for the design handoff. Not part of the prototype: it lives only
   in the scratch copy the screenshots are taken from.

   One scene per section. Each names the interaction that produces the state, what
   the region percentages are measured against, and the regions to measure. Drive it
   with ?scene=<name>; the measurements come back in a <pre id="measure"> so a single
   Chrome invocation can emit the screenshot and the numbers from the same layout. */
(function () {
  const scene = new URLSearchParams(location.search).get('scene');
  if (!scene) return;

  const SCENES = {
    /* Each scene is the interaction that produces the state, the box the region
       percentages are measured against, and the regions themselves. The region
       lists are taken verbatim from the sections they replace, so nothing that was
       documented before is lost. */
    frame: {
      ref: 'shelf', isolate: true, steps: [],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Footer', ".chat-footer"],
      ['Composer', ".chat-composer"],
      ['Input', ".chat-input"],
      ['Send', ".chat-send"],
      ['Disclaimer', ".chat-disclaimer"],
      ['Title 1', ".shelf-title, .shelf-header h2, .shelf-header p"],
      ['Empty state', ".chat-empty"],
      ['Mark', ".empty-state-icon"],
      ['Empty title', ".empty-state-title"],
      ['Empty body', ".empty-state-body"],
      ['Suggestion row', "#chat-suggestions"],
      ['Chip', "#chat-suggestions .chip", 3]
      ]
    },

    picker: {
      ref: 'shelf', isolate: true, steps: [['ask', 'where is my lot']],
      regions: [
      ['Shelf', '.chat-shelf'],
      ['Header', '.shelf-header'],
      ['Avatar', '.chat-avatar, .chat-avatar-agent'],
      ['Header titles', '.shelf-titles'],
      ['Header name', '.shelf-title'],
      ['Close', '.shelf-header .icon-btn-close'],
      ['Body', '#chat-body'],
      ['Log', '#chat-log'],
      ['Footer', '.chat-footer'],
      ['Composer', '.chat-composer'],
      ['Input', '.chat-input'],
      ['Send', '.chat-send'],
      ['Disclaimer', '.chat-disclaimer'],
      ['Member turn', '.chat-msg-member'],
      ['Member bubble', '.chat-msg-member .chat-bubble'],
      ['Member text', '.chat-msg-member .chat-bubble p'],
      ['Member stamp', '.chat-msg-member .chat-meta'],
      ['Bot turn', '.chat-msg-bot'],
      ['Answer', '.chat-msg-bot .chat-bubble'],
      ['Strip', '.chat-lots-group'],
      ['Card', '.chat-lot', 2],
      ['Photo', '.chat-lot-photo', 2],
      ['Car glyph', '.chat-lot-photo svg', 2],
      ['Card text', '.chat-lot-head', 2],
      /* Two lines now, not three. The card leads with the vehicle as its title and
         folds the lot number and the yard into one line under it, so the separate
         Lot number, Yard and Pin regions have nothing left to point at. */
      ['Vehicle', '.chat-lot-vehicle', 2],
      ['Lot and yard', '.chat-lot-meta', 2],
      ['Status band', '.chat-lot-status', 2],
      ['Status label', '.chat-lot-state', 2],
      ['Status glyph', '.chat-lot-line svg', 2],
      ['Qualifier', '.chat-lot-when', 2],
      ['More line', '.chat-lots-more'],
      ['More link', '.chat-lots-more a'],
      ['External glyph', '.chat-lots-more a svg'],
      ['Stamp', '.chat-msg-bot .chat-meta'],
      ['Thumbs', '.chat-rate'],
      ['Thumb', '.chat-rate-btn', 2]
      ]
    },

    /* The payment axis: the same strip, resorted most-urgent-first, with a fourth
       lot-card state and the one card in the shelf that carries two targets. The
       first two cards after the sort are both unpaid (the cross-axis rule fixes
       the mix at two unpaid, three paid), so both visible cards here show the band
       AND the `Pay now` button under it, which is exactly the state this scene
       exists to document. `.chat-lot-foot` is the block the alignment now levels:
       a paid card's band lines up with an owing card's button, because the thing
       being levelled is where the card ends. */
    payment: {
      ref: 'shelf', isolate: true, steps: [['ask', 'payment status']],
      regions: [
      ['Shelf', '.chat-shelf'],
      ['Header', '.shelf-header'],
      ['Avatar', '.chat-avatar, .chat-avatar-agent'],
      ['Header titles', '.shelf-titles'],
      ['Header name', '.shelf-title'],
      ['Close', '.shelf-header .icon-btn-close'],
      ['Body', '#chat-body'],
      ['Log', '#chat-log'],
      ['Footer', '.chat-footer'],
      ['Composer', '.chat-composer'],
      ['Input', '.chat-input'],
      ['Send', '.chat-send'],
      ['Disclaimer', '.chat-disclaimer'],
      ['Member turn', '.chat-msg-member'],
      ['Member bubble', '.chat-msg-member .chat-bubble'],
      ['Member text', '.chat-msg-member .chat-bubble p'],
      ['Member stamp', '.chat-msg-member .chat-meta'],
      ['Bot turn', '.chat-msg-bot'],
      ['Answer', '.chat-msg-bot .chat-bubble'],
      ['Strip', '.chat-lots-group'],
      ['Card', '.chat-lot', 2],
      ['Photo', '.chat-lot-photo', 2],
      ['Car glyph', '.chat-lot-photo svg', 2],
      ['Card text', '.chat-lot-head', 2],
      ['Vehicle', '.chat-lot-vehicle', 2],
      ['Lot and yard', '.chat-lot-meta', 2],
      /* The foot is the levelled block, band plus button. On these two owing cards
         it holds both; on a paid card it holds the band alone, and both kinds end
         on the same floor. */
      ['Foot', '.chat-lot-foot', 2],
      ['Status band', '.chat-lot-status', 2],
      ['Status label', '.chat-lot-state', 2],
      ['Status glyph', '.chat-lot-line svg', 2],
      ['Qualifier', '.chat-lot-when', 2],
      ['Pay now', '.chat-lot-pay', 2],
      ['More line', '.chat-lots-more'],
      ['More link', '.chat-lots-more a'],
      ['Stamp', '.chat-msg-bot .chat-meta'],
      ['Thumbs', '.chat-rate'],
      ['Thumb', '.chat-rate-btn', 2]
      ]
    },

    status: {
      ref: 'shelf', isolate: true, steps: [['ask', '10000032']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Day stamp', ".chat-daystamp"],
      ['Log', "#chat-log"],
      ['Footer', ".chat-footer"],
      ['Composer', ".chat-composer"],
      ['Input', ".chat-input"],
      ['Send', ".chat-send"],
      ['Disclaimer', ".chat-disclaimer"],
      ['Thumbs', ".chat-rate"],
      ['Bot turn', ".chat-msg-bot"],
      ['Answer', ".chat-msg-bot .chat-bubble"],
      ['Status name', ".chat-msg-bot .chat-bubble strong", 2],
      ['Yard link', ".chat-bubble a[href^=\"/locations\"]"],
      ['Details link', ".chat-bubble a[href^=\"/payments\"]", 2],
      ['Status paragraph', ".chat-msg-bot .chat-bubble p", 4],
      ['Member turn', ".chat-msg-member", 2],
      ['Member bubble', ".chat-msg-member .chat-bubble"],
      ['Member text', ".chat-msg-member .chat-bubble p"],
      ['Member stamp', ".chat-msg-member .chat-meta"],
      ['Stamp', ".chat-msg-bot .chat-meta"],
      ['Thumb', ".chat-rate-btn", 2]
      ]
    },

    queue: {
      ref: 'shelf', isolate: true,
      /* This state has a window rather than an end: asking for a person puts the
         card up already queued (there is no offer step any more), and it is
         removed the moment the agent joins. Under reduced motion that handoff is
         400ms, so `until` catches the card as soon as it exists and the tail is
         zero. */
      tail: 0,
      steps: [['send', 'talk to a person'], ['until', '.chat-escalate.is-waiting']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Day stamp', ".chat-daystamp"],
      ['Log', "#chat-log"],
      ['Footer', ".chat-footer"],
      ['Composer', ".chat-composer"],
      ['Input', ".chat-input"],
      ['Send', ".chat-send"],
      ['Disclaimer', ".chat-disclaimer"],
      ['Member turn', ".chat-msg-member"],
      ['Member bubble', ".chat-msg-member .chat-bubble"],
      ['Card', ".chat-escalate"],
      ['Title', ".chat-escalate-title"],
      ['Wait line', ".chat-escalate-wait"],
      ['Dots', ".chat-escalate-dots"],
      ['Cancel', ".chat-escalate .btn-secondary"],
      ['Actions', ".chat-escalate-actions"]
      ]
    },

    agent: {
      ref: 'shelf', isolate: true,
      /* The agent's arrival is on a timer in chat.js, so this waits for the turn
         to exist rather than guessing a delay. */
      steps: [['ask', 'talk to a person'],
              ['until', '.chat-msg-agent']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Day stamp', ".chat-daystamp"],
      ['Log', "#chat-log"],
      ['Footer', ".chat-footer"],
      ['Composer', ".chat-composer"],
      ['Input', ".chat-input"],
      ['Send', ".chat-send"],
      ['End chat', "#chat-end"],
      ['Agent turn', ".chat-msg-agent"],
      ['Agent bubble', ".chat-msg-agent .chat-bubble"],
      ['Note', ".chat-note"]
      ]
    },

    /* The one state the sheet did not cover. It is reached the same way the survey
       is, but stops one click earlier: End chat opens the confirmation and nothing
       has ended yet. `until` watches the hidden attribute rather than the button,
       because #chat-confirm-end is in the static markup and is there from load, so
       a poll for the button resolves before the dialog has opened. */
    confirmEnd: {
      ref: 'shelf', isolate: true,
      steps: [['ask', 'talk to a person'],
              ['until', '.chat-msg-agent'], ['click', '#chat-end'],
              ['until', '#chat-confirm:not([hidden])']],
      regions: [
      /* No Shelf region, which every other panel scene leads with. The scrim is
         inset:0 inside the shelf, so the two measure the same 480x863 box and the
         second of them would be a hotspot nothing can reach. The scrim is the one
         kept because it is what this scene is for: the shelf's own numbers are in
         seven other sections and the scrim's are in none, and the containing block
         and the padding are the only two things here the shelf changed. Its own
         size row still reports the panel's box. */
      ['Scrim', ".chat-confirm"],
      ['Card', ".chat-confirm-card"],
      /* Bare .modal-* rather than descendants of the card. This is the only modal
         in the page, so they are unambiguous, and deep_panel reads provenance off
         the first class in the selector: ".chat-confirm-card .modal-footer" would
         have every part of the dialog citing the card's own rule instead of its. */
      ['Card header', ".modal-header"],
      ['Title', ".modal-title"],
      ['Body', ".modal-body"],
      ['Footer', ".modal-footer"],
      ['Cancel', "#chat-confirm-cancel"],
      ['End chat', "#chat-confirm-end"]
      ]
    },

    reasons: {
      ref: 'shelf', isolate: true,
      steps: [['ask', 'where is my lot'],
              ['click', '.chat-rate-btn:nth-of-type(2)'],
              ['until', '.chat-rate-reasons'],
              ['clickText', '.chat-rate-reasons-chips .chip', 'Other'],
              ['until', '.chat-rate-other']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Day stamp', ".chat-daystamp"],
      ['Log', "#chat-log"],
      ['Footer', ".chat-footer"],
      ['Composer', ".chat-composer"],
      ['Input', ".chat-input"],
      ['Send', ".chat-send"],
      ['Disclaimer', ".chat-disclaimer"],
      ['Thumbs', ".chat-rate"],
      ['Card', ".chat-rate-reasons"],
      ['Head', ".chat-rate-reasons-head"],
      ['Title', ".chat-rate-reasons-title"],
      ['Chip row', ".chat-rate-reasons-chips"],
      ['Chip', ".chat-rate-reasons-chips .chip", 4],
      ['Other field', ".chat-rate-other"],
      ['Submit', ".chat-rate-other .btn"]
      ]
    },

    survey: {
      ref: 'shelf', isolate: true,
      steps: [['ask', 'talk to a person'],
              ['until', '.chat-msg-agent'], ['click', '#chat-end'],
              ['until', '#chat-confirm-end'], ['click', '#chat-confirm-end'],
              ['until', '.chat-survey']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Log', "#chat-log"],
      ['Panel', ".chat-survey"],
      ['Title', ".chat-survey-title"],
      ['Transcript row', ".chat-survey-transcript"],
      ['Transcript label', ".chat-survey-transcript .field-label"],
      ['Download', ".chat-survey-transcript-btn", 2],
      ['Questions', ".chat-survey-fields"],
      ['Question', ".chat-survey-fields .field", 2],
      ['Question label', ".chat-survey-fields .field-label", 2],
      ['Star row', ".chat-survey-stars", 2],
      ['Star', ".chat-survey-star", 10],
      ['Scale ends', ".chat-survey-ends", 2],
      ['Comment field', ".chat-survey-comment-field"],
      ['Textarea', ".chat-survey-comment-field textarea"],
      ['Actions', ".chat-wrapup-actions"],
      ['Submit', ".chat-wrapup-actions .btn-primary"],
      ['Start new chat', ".chat-wrapup-actions .btn-quiet"],
      ['Scale caption', ".chat-survey-ends span", 4]
      ]
    },

    sheetSurvey: {
      /* Below 600px the panel is a full-height sheet, so it is the viewport that is
         captured and measured against, not a floating card. */
      ref: 'viewport', isolate: false,
      steps: [['ask', 'talk to a person'],
              ['until', '.chat-msg-agent'], ['click', '#chat-end'],
              ['until', '#chat-confirm-end'], ['click', '#chat-confirm-end'],
              ['until', '.chat-survey']],
      regions: [
      ['Shelf', ".chat-shelf"],
      ['Header', ".shelf-header"],
      ['Avatar', ".chat-avatar, .chat-avatar-agent"],
      ['Header titles', ".shelf-titles"],
      ['Header name', ".shelf-title"],
      ['Subtitle', ".chat-subtitle"],
      ['Close', ".shelf-header .icon-btn-close"],
      ['Body', "#chat-body"],
      ['Log', "#chat-log"],
      ['Footer', ".chat-footer"],
      ['Panel', ".chat-survey"],
      ['Title', ".chat-survey-title"],
      ['Transcript row', ".chat-survey-transcript"],
      ['Question', ".chat-survey-fields .field", 2],
      ['Question label', ".chat-survey-fields .field-label", 2],
      ['Star row', ".chat-survey-stars", 2],
      ['Star', ".chat-survey-star", 10],
      ['Comment field', ".chat-survey-comment-field"],
      ['Textarea', ".chat-survey-comment-field textarea"],
      ['Docked actions', ".chat-wrapup-actions"],
      ['Start new chat', ".chat-wrapup-actions .btn-secondary"],
      ['Submit', ".chat-wrapup-actions .btn-primary"]
      ]
    },

    /* A message that lands while the panel is closed. The subject is the launcher
       and the count on it, which is all of the shelf still on screen, so the frame
       is the launcher's own box rather than the page: at 1440 wide a 60px button
       renders about 12px in this document's stage and the badge disappears.
       `isolate: 'launcher'` pins it to the origin and hides everything else, which
       is the same trick the panel scenes use on the shelf.
       The away message is on a 6 second timer in chat.js, so this waits for the
       badge to exist rather than guessing: `freeze()` kills every timer the moment
       measuring starts, and a step that guessed short would freeze the page before
       the message had arrived. */
    closedUnread: {
      ref: 'launcher', isolate: 'launcher',
      steps: [['ask', 'talk to a person'],
              ['until', '.chat-msg-agent'], ['click', '#chat-launcher'],
              ['until', '#chat-unread:not([hidden])']],
      regions: [
      ['Launcher', '#chat-launcher'],
      ['Mark', '.cp-fab-mark'],
      ['Unread count', '#chat-unread']
      ]
    },

    /* The launcher at rest, which is the state before anything happens: the circle
       with the mark knocked out of it and nothing else. run() opens the panel to
       reach the shelf, so `forceAttr` puts aria-expanded back to false (the crossfade
       is pure CSS off that attribute, so this is the whole difference between the
       mark and the minus), and `clearAttr` drops the two attributes that would put
       something on the circle: the cold-load attract dot (data-unread, which chat.js
       sets when there is no transcript) and data-quiet, which a close would leave
       on. No `force`, because rest is the button's own default once those are off. */
    launcherRest: {
      ref: 'launcher', isolate: 'launcher', steps: [],
      forceAttr: { 'aria-expanded': 'false' },
      clearAttr: ['data-unread', 'data-quiet'],
      regions: [
      ['Launcher', '#chat-launcher'],
      ['Figure', '.cp-fab-figure'],
      ['Mark', '.cp-fab-mark']
      ]
    },

    /* The hover pill: closed, a pointer on the launcher grows the circle into a
       stadium and the word "Ask Cogent" rides out beside the mark. Headless Chrome
       never fires :hover, so `force` reproduces exactly what the pill rule sets,
       the side padding and the label's unfurl, and aria-expanded is forced false so
       the rule's own guard is honoured rather than sidestepped. The frame widens
       with the label, so this scene crops to its measured box (crop mode "frame")
       rather than to a fixed square. */
    launcherPill: {
      ref: 'launcher', isolate: 'launcher', steps: [],
      forceAttr: { 'aria-expanded': 'false' },
      clearAttr: ['data-unread', 'data-quiet'],
      force: '.cp-fab{padding:0 var(--space-4)!important}' +
             '.cp-fab-label{max-width:160px!important;' +
             'margin-left:var(--space-2)!important;opacity:1!important}',
      regions: [
      ['Launcher', '#chat-launcher'],
      ['Figure', '.cp-fab-figure'],
      ['Mark', '.cp-fab-mark'],
      ['Label', '.cp-fab-label']
      ]
    },

    /* The open state, where the launcher stays in its corner and its mark has
       crossfaded to a minus, so pressing it minimizes the panel. run() opens the
       panel on its own, which sets aria-expanded="true" and triggers the crossfade
       natively; isolate:'launcher' then hides the open panel and leaves the button
       showing the minus. No forcing needed: this is the state the harness is already
       in after opening, captured on the launcher instead of the panel. */
    launcherMinus: {
      ref: 'launcher', isolate: 'launcher', steps: [],
      regions: [
      ['Launcher', '#chat-launcher'],
      ['Figure', '.cp-fab-figure'],
      ['Minus', '.cp-fab-icon-close']
      ]
    },

    desktop: {
      ref: 'viewport', isolate: false,
      steps: [['ask', 'what documents need attention']],
      regions: [
      ['Shelf', '.chat-shelf'],
      ['Shelf header', '.shelf-header'],
      ['Body', '#chat-body'],
      ['Footer', '.chat-footer'],
      ['Composer', '.chat-composer'],
      /* The launcher, which is the close control while the panel is open. It was
         left out on the assumption the open panel covered it; it does not, it sits
         clear below the panel's bottom right corner. */
      ['Launcher', '.chat-launcher, #chat-launcher']
      ]
    },

    /* The same idea below 600px, where the panel is a modal full-height sheet
       rather than a popup. The page cannot sit beside it, so what the section
       documents is the modality: the scrim over the page, and the sheet filling the
       viewport with square leading corners and the safe-area inset. */
    mobileContext: {
      ref: 'viewport', isolate: false,
      steps: [['ask', 'what documents need attention']],
      regions: [
      /* No Scrim region. It measures 390x844, exactly the sheet's own box, so its
         hotspot would cover the whole image and sit on nothing visible. The scrim
         is named in the lede instead. */
      ['Sheet', '.chat-shelf'],
      ['Sheet header', '.shelf-header'],
      ['Body', '#chat-body'],
      ['Footer', '.chat-footer'],
      ['Composer', '.chat-composer']
      ]
    }
  };

  const conf = SCENES[scene];
  if (!conf) return;

  /* If a region is an icon, resolve it back to the <symbol> it points at and build
     a standalone SVG from it, so the sheet can hand the file over instead of
     leaving someone to dig it out of the sprite. currentColor is kept rather than
     baked to a hex: these are design-system glyphs and the whole point of them is
     that they take the ink of whatever they sit in. */
  function icon(el) {
    /* Only a region that IS the glyph, or a control whose whole content is one
       glyph. Without this the first descendant svg was claimed by every container
       above it, so the shelf, the body, the log and a lot card each offered the car
       placeholder as their asset. */
    const isSvg = el.tagName.toLowerCase() === 'svg';
    if (!isSvg) {
      const svgs = el.querySelectorAll('svg');
      const r = el.getBoundingClientRect();
      const ownText = [].slice.call(el.childNodes)
        .some(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
      if (svgs.length !== 1 || ownText || r.width > 48 || r.height > 48) return null;
    }
    const svg = isSvg ? el : el.querySelector('svg');
    if (!svg) return null;
    const use = svg.querySelector('use');
    const href = use && (use.getAttribute('href') || use.getAttribute('xlink:href'));
    if (!href || href.charAt(0) !== '#') return null;
    const sym = document.getElementById(href.slice(1));
    if (!sym) return null;
    const vb = sym.getAttribute('viewBox') || svg.getAttribute('viewBox') || '';
    /* Exported at the viewBox's own size, not the rendered box. The send arrow
       renders 14x20 inside a 0 0 24 24 viewBox, and a file declaring 14x20 against
       that viewBox hands over a squashed glyph. The rendered size is reported
       separately in the panel, where it belongs. */
    const r = svg.getBoundingClientRect();
    const vbn = vb.split(/[\s,]+/).map(Number);
    const natural = vb && vbn.length === 4 && vbn[2] && vbn[3];
    const w = natural ? vbn[2] : (Math.round(r.width) || 24);
    const h = natural ? vbn[3] : (Math.round(r.height) || 24);
    const body = sym.innerHTML.replace(/\s+/g, ' ').trim();
    const out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
      '"' + (vb ? ' viewBox="' + vb + '"' : '') + ' fill="none">' + body + '</svg>';
    return { id: href.slice(1), viewBox: vb, w: w, h: h, svg: out,
             renderedW: +r.width.toFixed(2), renderedH: +r.height.toFixed(2) };
  }

  function deep(el, cs) {
    const px = v => Math.round(parseFloat(v) || 0);
    const raw = v => (parseFloat(v) || 0);
    const own = [].slice.call(el.childNodes)
      .some(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    /* What the eye reads, with the sr-only spans taken out. The lot cards' buttons
       carry "View" plus an sr-only " for lot 84330933": the whole string is the
       accessible name and only the first word is on screen, and a panel headed
       "Text content" showing the accessible name would be describing the wrong
       one. Both are reported. */
    let visible = text;
    if (el.querySelector && el.querySelector('.sr-only')) {
      const c = el.cloneNode(true);
      [].slice.call(c.querySelectorAll('.sr-only')).forEach(function (n) { n.remove(); });
      visible = (c.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return {
      w: Math.round(el.getBoundingClientRect().width),
      h: Math.round(el.getBoundingClientRect().height),
      wExact: +el.getBoundingClientRect().width.toFixed(2),
      hExact: +el.getBoundingClientRect().height.toFixed(2),
      pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(px),
      margin: [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].map(raw),
      gap: [px(cs.rowGap), px(cs.columnGap)],
      radius: px(cs.borderTopLeftRadius),
      radii: [cs.borderTopLeftRadius, cs.borderTopRightRadius,
              cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(px),
      fontSize: px(cs.fontSize), lineHeight: px(cs.lineHeight),
      weight: cs.fontWeight, family: cs.fontFamily.split(',')[0].replace(/['"]/g, ''),
      familyFull: cs.fontFamily,
      tracking: cs.letterSpacing === 'normal' ? 0 : +parseFloat(cs.letterSpacing).toFixed(2),
      transform: cs.textTransform, align: cs.textAlign, decoration: cs.textDecorationLine,
      whiteSpace: cs.whiteSpace,
      color: cs.color, bg: cs.backgroundColor,
      /* Vallejo paints .btn-primary with a linear-gradient, so its
         background-color is genuinely transparent and the sheet reported the
         one blue button on the screen as having no ground at all. Read
         separately because it is a separate property: a region can have both. */
      bgImage: cs.backgroundImage === 'none' ? null : cs.backgroundImage,
      border: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(px),
      borderColor: cs.borderTopColor,
      borderColors: [cs.borderTopColor, cs.borderRightColor,
                     cs.borderBottomColor, cs.borderLeftColor],
      shadow: cs.boxShadow === 'none' ? null : cs.boxShadow,
      display: cs.display, dir: cs.flexDirection,
      alignItems: cs.alignItems, justifyContent: cs.justifyContent,
      flex: cs.flexGrow + ' ' + cs.flexShrink + ' ' + cs.flexBasis,
      overflow: cs.overflowX + ' ' + cs.overflowY,
      position: cs.position, zIndex: cs.zIndex,
      opacity: cs.opacity, cursor: cs.cursor,
      minWidth: cs.minWidth, minHeight: cs.minHeight,
      aspect: cs.aspectRatio,
      tag: el.tagName.toLowerCase(),
      classes: (el.getAttribute('class') || ''),
      role: el.getAttribute('role') || '',
      ariaLabel: el.getAttribute('aria-label') || '',
      href: el.getAttribute('href') || '',
      icon: icon(el),
      ownsText: own,
      text: text.slice(0, 160),
      textVisible: visible.slice(0, 160),
      srOnly: visible !== text,
      textLong: text.length > 160
    };
  }


  /* --- Step runner ---------------------------------------------------------
     Steps are sequential and each one settles before the next. `until` polls for
     an element rather than guessing a delay, which matters for the agent's
     arrival and the survey panel: both are on timers inside chat.js. */

  function wait(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function until(sel, timeout) {
    const deadline = Date.now() + (timeout || 20000);
    return new Promise(function (resolve, reject) {
      (function poll() {
        if (document.querySelector(sel)) return resolve();
        if (Date.now() > deadline) return reject(new Error('timed out waiting for ' + sel));
        setTimeout(poll, 100);
      }());
    });
  }

  async function run(steps) {
    document.querySelector('[aria-label="Open Cogent"]').click();
    await wait(300);
    for (const step of steps) {
      const [kind, a, b] = step;
      if (kind === 'ask') {
        const input = document.querySelector('[placeholder="Ask a question"]');
        input.value = a;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        await wait(2600);
      } else if (kind === 'send') {
        /* Submit and return at once, for a state that only lives for a moment
           after the answer (the queue card under reduced motion). */
        const input = document.querySelector('[placeholder="Ask a question"]');
        input.value = a;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
      } else if (kind === 'click') {
        const el = document.querySelector(a);
        if (!el) throw new Error('no element to click: ' + a);
        el.click();
        await wait(b || 900);
      } else if (kind === 'clickText') {
        const el = [].slice.call(document.querySelectorAll(a))
          .filter(function (n) { return n.textContent.trim() === b; })[0];
        if (!el) throw new Error('no element with text "' + b + '" for ' + a);
        el.click();
        await wait(700);
      } else if (kind === 'until') {
        await until(a);
        await wait(600);
      }
    }
    await wait(conf.tail === undefined ? 1200 : conf.tail);
  }

  /* --- Measure -------------------------------------------------------------- */

  function settle() {
    /* Four things have to be still before anything is read or rasterised. The open
       animation is a scale(0.98) that does not always finish under
       --virtual-time-budget, and left running it reports a 400x780 panel as
       392x764. The composer keeps focus after a submit and chat.js puts it back,
       and the focus ring is a transient state this sheet does not document. The log
       is still smooth-scrolling. And for the shelf scenes the panel is pinned to the
       origin so the crop needs no offset, with the page hidden by visibility rather
       than removed, because the icon sprite is an inline <svg> in the body and
       taking it out leaves every <use> resolving to nothing. */
    const css = ['.chat-shelf{transform:none!important;animation:none!important}',
      '.chat-input:focus,.chat-input:focus-visible{outline:none!important;' +
      'border-color:var(--border-strong,#83868D)!important;box-shadow:none!important}'];
    if (conf.isolate === 'launcher') {
      /* The launcher instead of the panel. Pinned to the origin so the crop needs
         no offset, and everything else hidden by visibility rather than removed,
         for the same reason the shelf scenes do it: the icon sprite is an inline
         <svg> in the body and taking it out leaves every <use> resolving to
         nothing. The badge sits inside the button's own 60px box, so the frame
         does not have to allow for an overhang. */
      css.push('.cp-fab{position:fixed!important;top:0!important;left:0!important;' +
        'right:auto!important;bottom:auto!important;margin:0!important}');
      css.push('body > *:not(.cp-fab):not(svg){visibility:hidden!important}');
      css.push('html,body{background:#fff!important}');
      /* A per-scene forced state, for the launcher states no DOM step can reach.
         Headless Chrome never fires :hover, so the pill's own rule
         (.cp-fab:hover:not([aria-expanded]):not([data-quiet])) can only be had by
         reproducing what it sets, and the minus wants aria-expanded on the button
         with the panel it belongs to kept off screen, which the isolate above
         already does. `force` is CSS appended after the pins so it can override
         them, and `forceAttr`/`clearAttr` set or drop an attribute on .cp-fab
         before the box is measured, so emit()'s launcher frame reads the forced
         geometry. The rest scene clears data-unread this way, since a cold load
         sets the attract dot and this state is the button with nothing on it. */
      if (conf.forceAttr) {
        const fab = document.querySelector('.cp-fab');
        Object.keys(conf.forceAttr).forEach(function (k) {
          fab.setAttribute(k, conf.forceAttr[k]);
        });
      }
      if (conf.clearAttr) {
        const fab = document.querySelector('.cp-fab');
        conf.clearAttr.forEach(function (k) { fab.removeAttribute(k); });
      }
      if (conf.force) css.push(conf.force);
    } else if (conf.isolate) {
      css.push('.chat-shelf{position:fixed!important;top:0!important;left:0!important;' +
        'right:auto!important;bottom:auto!important;margin:0!important}');
      css.push('body > *:not(.chat-shelf):not(svg){visibility:hidden!important}');
      css.push('html,body{background:#fff!important}');
    }
    /* The panel's own box, pinned to what it measures right now. The shelf's height
       is a clamp on dvh, and dvh does not resolve to the same number twice here:
       --window-size is 1140 while innerHeight reports 1053, so at measure time the
       clamp came back 863.45 and at raster time it resolved against the window box
       and hit its 880 ceiling. Nothing at the top of the panel showed it, which is
       why it went unnoticed, but everything anchored to the bottom rendered 16.5px
       below its own hotspot and the confirmation's card, being centred, rendered
       half of that. Pinning makes the measured box and the rasterised box the same
       box, which is what petrify() already does for the DOM. Read before the style
       is appended, so it is the live value being frozen rather than the frozen one. */
    const panel = document.querySelector('.chat-shelf');
    if (panel) {
      const pr = panel.getBoundingClientRect();
      css.push('.chat-shelf{width:' + pr.width + 'px!important;height:' + pr.height +
        'px!important;min-width:0!important;max-width:none!important;' +
        'min-height:0!important;max-height:none!important}');
    }

    const style = document.createElement('style');
    style.textContent = css.join('');
    document.head.appendChild(style);

    try { document.activeElement.blur(); } catch (e) { /* nothing focused */ }

    const body = document.getElementById('chat-body');
    if (body) { body.style.scrollBehavior = 'auto'; body.scrollTop = body.scrollHeight; }

    /* The host page can end up scrolled by the time the scene is ready: submitting
       the composer scrolls its form into view. The shelf is fixed so it does not
       move, but the page behind it does, and the in-context capture lost the logo
       and the search bar off the top. Only matters for the scenes that keep the
       page. */
    if (!conf.isolate) {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
    }
  }

  /* Chrome rasterises --screenshot at the END of --virtual-time-budget, not when
     this script finishes, so a budget generous enough for the slowest scene let
     every other scene run on past the state being documented: the queue capture
     drifted into the agent state and came back byte-identical to it. Freezing the
     page the moment the scene is ready decouples the two. Every pending timer is
     cleared and no new one can be scheduled, so whenever the frame is taken it is
     the frame that was measured. */
  function freeze() {
    const last = setTimeout(function () {}, 0);
    for (let id = last; id >= 0; id -= 1) {
      clearTimeout(id);
      clearInterval(id);
    }
    window.setTimeout = function () { return 0; };
    window.setInterval = function () { return 0; };
    window.requestAnimationFrame = function () { return 0; };
    document.getAnimations && document.getAnimations().forEach(function (a) {
      try { a.cancel(); } catch (e) { /* already gone */ }
    });
  }

  /* Chrome rasterises --screenshot at the END of --virtual-time-budget, not when
     this script finishes. Clearing pending timers was not enough: the queue capture
     still ended up showing the agent state, byte-identical to the agent capture.
     So the panel is replaced with a deep clone of itself. A detached clone has no
     handlers and nothing holds a reference to it, so no timer in chat.js can move
     it, and whenever the frame is finally taken it is the frame that was measured.
     Everything below measures the clone, for the same reason. */
  function petrify() {
    const live = document.querySelector('.chat-shelf');
    if (!live) return;
    const still = live.cloneNode(true);
    live.parentNode.insertBefore(still, live);
    live.remove();
  }

  function emit() {
    petrify();
    freeze();
    settle();

    const shelfEl = document.querySelector('.chat-shelf');
    /* For a viewport-referenced scene the frame is the window, not what
       clientHeight reports. Headless Chrome lays fixed elements out against the
       full --window-size box while clientHeight comes back 87px shorter, so a panel
       anchored to the bottom sits 87px lower in the raster than the rect says and
       the launcher fell outside the crop entirely. The capture script passes the
       real frame in as ?vw/?vh, which is the one number both the screenshot and the
       layout agree on. */
    const q = new URLSearchParams(location.search);
    const ref = conf.ref === 'viewport'
      ? { left: 0, top: 0,
          width: +q.get('vw') || document.documentElement.clientWidth,
          height: +q.get('vh') || document.documentElement.clientHeight }
      /* The launcher's own box, for the one scene whose subject is the launcher.
         Percentages then resolve against a 60px frame instead of a 1440px one,
         which is what makes an 18px badge a readable region rather than a speck. */
      : conf.ref === 'launcher'
      ? (function (r) { return { left: r.left, top: r.top, width: r.width, height: r.height }; }
         (document.querySelector('.cp-fab').getBoundingClientRect()))
      : (function (r) { return { left: r.left, top: r.top, width: r.width, height: r.height }; }
         (shelfEl.getBoundingClientRect()));

    const out = [];
    conf.regions.forEach(function (row) {
      const label = row[0], sel = row[1], take = row[2];
      const all = [].slice.call(document.querySelectorAll(sel));
      if (!all.length) { out.push({ label: label, sel: sel, missing: true }); return; }
      const n = take ? Math.min(take, all.length) : 1;
      for (let i = 0; i < n; i += 1) {
        const el = all[i];
        const r = el.getBoundingClientRect();
        const sp = deep(el, getComputedStyle(el));
        sp.label = take ? label + ' ' + (i + 1) : label;
        sp.sel = take ? sel + '  (' + (i + 1) + ' of ' + all.length + ')' : sel;
        sp.box = {
          left: (r.left - ref.left) / ref.width * 100,
          top: (r.top - ref.top) / ref.height * 100,
          width: r.width / ref.width * 100,
          height: r.height / ref.height * 100
        };
        out.push(sp);
      }
    });

    const pre = document.createElement('pre');
    pre.id = 'measure';
    pre.style.cssText = 'display:none'  /* not left:-9999px: the payload is one 200KB line and a <pre> does not wrap, so the box ran from -9999px clear across the viewport and printed itself over the capture. The isolated scenes hid it by accident, the two that keep the page did not. */
    const payload = JSON.stringify({
      scene: scene,
      shelf: { left: ref.left, top: ref.top, w: ref.width, h: ref.height },
      env: { innerW: innerWidth, innerH: innerHeight, dpr: devicePixelRatio },
      regions: out
    });
    pre.textContent = payload;
    document.body.appendChild(pre);
    /* --dump-dom prints the top document only, so a framed run has to post its
       measurements out to the wrapper. */
    if (window.parent !== window) {
      parent.postMessage({ kind: 'measure', payload: payload }, '*');
    }
  }

  window.addEventListener('load', function () {
    setTimeout(function () {
      /* .then(emit).catch, not .then(emit, handler): the two-argument form runs the
         handler only on a run() rejection, so a synchronous throw inside emit itself
         escaped as an unhandled rejection and the capture came back with neither a
         measure pre nor a measure-error one. Chaining catch after emit catches both. */
      run(conf.steps).then(emit).catch(function (err) {
        const pre = document.createElement('pre');
        pre.id = 'measure-error';
        pre.textContent = (err && err.stack) || String(err);
        document.body.appendChild(pre);
        if (window.parent !== window) {
          parent.postMessage({ kind: 'measure', error: 1,
            payload: pre.textContent }, '*');
        }
      });
    }, 400);
  });
}());
