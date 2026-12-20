/**
 * The Music page's styles.
 *
 * @packageDocumentation
 */

/** The Music page's style sheet, in its shadow root. */
export const MUSIC_STYLE = `
:host { display: block; }
.mu { --bg: #14181d; --panel: #191e24; --card: #232930; --raised: #2c333b; --tile: #1b2026; --line: #353c45; --outline: #737d89; --tx: var(--house-view-primary-text-color, #e9edf2); --tx2: #b6c0cc; --tx3: var(--house-view-secondary-text-color, #9aa5b3);
  --amber: var(--house-view-accent-color, #f2b45c); --onamber: var(--house-view-text-accent-color, #2a1a05); --track: #6c7684; --red: #ff6b5b;
  position: relative; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; background: var(--bg); color: var(--tx); border: 0; border-radius: 0; box-shadow: none;
  transition: none; /* HA's ha-card eases all it changes over .3 s: the page's height, fitted to the screen, would be measured half way */
  font-family: var(--ha-font-family-body, Roboto, Roboto, Noto, sans-serif); font-size: 16px; line-height: 1.25; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
.mu *, .mu *::before, .mu *::after { box-sizing: border-box; }
:where(.mu) button { font: inherit; color: inherit; cursor: pointer; margin: 0; -webkit-tap-highlight-color: transparent; touch-action: manipulation; } /* :where - no weight, so each button's own colour wins */
:where(.mu) button:disabled, :where(.mu) button[aria-disabled="true"] { cursor: default; }
.mu :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.mu svg { flex: none; display: block; }
.mu h1, .mu h2, .mu h3, .mu p { margin: 0; }
.scroll { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.scroll > * { flex: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
/* the top row: the way home (as in the room view), then Stop all music */
.top { flex: none; display: flex; align-items: center; gap: 16px; padding: 20px 24px 0; }
.top .sp { flex: 1; }
.home { width: 56px; height: 56px; padding: 0; border-radius: 50%; border: 0; background: var(--amber); color: var(--onamber); display: grid; place-items: center; box-shadow: 0 2px 10px #0008; }
.btn { height: 56px; padding: 0 24px 0 18px; border-radius: 28px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-weight: 500; font-size: 18px; white-space: nowrap; }
.btn.light { background: var(--tx); color: var(--bg); border-color: var(--tx); }
.btn:disabled { background: transparent; border-color: #4a525c; color: var(--tx3); }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: clamp(320px, 40%, 560px) minmax(0, 1fr); gap: 24px; padding: 16px 24px; }
/* Rooms: every room in the order of the configuration, with what plays or is ready there */
.list { container: list / inline-size; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding-bottom: 4px; }
/* a narrow list (a small window): the rows take the phone's sizes, so the song and the rooms keep some room */
@container list (max-width: 420px) { .mu:not(.compact) .gw { font-size: 16px; column-gap: 10px; } .mu:not(.compact) .gq { font-size: 15px; } .mu:not(.compact) .gc { font-size: 14px; } .mu:not(.compact) .cover { width: 56px; height: 56px; } .mu:not(.compact) .gmain { gap: 10px; } .mu:not(.compact) .grow .rb { width: 48px; height: 48px; }
  .mu:not(.compact) .who .av, .mu:not(.compact) .who .ring { width: 40px; height: 40px; font-size: 17px; } }
.lh { font-size: 18px; font-weight: 600; color: var(--tx2); }
.lh.more { margin-top: 8px; }
.srow, .grow { display: flex; align-items: center; gap: 10px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); padding: 10px 13px 10px 10px; }
.srow { padding: 11px 12px 11px 16px; gap: 14px; }
.grow.sel { border: 2px solid var(--amber); padding: 9px 12px 9px 9px; }
.grow.idle { background: var(--tile); } .grow.idle .gmain { min-height: 52px; }
.grow.idle .cover { width: 48px; height: 48px; border-radius: 50%; color: var(--tx2); }
.grow.off { border-style: dashed; background: transparent; } .grow.off .gt, .grow.off .cover { color: var(--tx3); } .grow.off .cover { background: var(--tile); }
.gmain, .smain { flex: 1; min-width: 0; min-height: 82px; display: flex; align-items: center; gap: 14px; padding: 0; border: 0; background: transparent; text-align: left; }
.smain { min-height: 48px; }
.cover { width: 64px; height: 64px; border-radius: 10px; background: var(--raised) center / cover no-repeat; color: #6c7684; display: grid; place-items: center; flex: none; overflow: hidden; }
.cover img, .art img, .tart img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gtx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.gt { font-size: 20px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* where (each room: its area's icon and name) above what plays there - both read at a glance */
.gw { display: flex; flex-wrap: wrap; align-items: center; column-gap: 14px; row-gap: 2px; min-width: 0; font-size: 18px; font-weight: 600; color: var(--tx); }
.rmn { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }
.rmn > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.rmn ha-icon, .chip ha-icon { --mdc-icon-size: 22px; display: inline-flex; flex: none; color: var(--tx2); } .rmn > svg { color: var(--tx2); }
.cover ha-icon { --mdc-icon-size: 26px; display: inline-flex; }
.gq { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 16px; color: #d3dae2; }
.gq .gt { font-size: inherit; font-weight: 400; min-width: 0; } .gq .by { color: var(--tx3); } .gq .sti { color: var(--amber); }
.rb:disabled, .pp:disabled { cursor: default; }
.gc { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 15px; color: var(--tx3); } .gc svg { flex: none; } .gc > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.t3 { display: flex; align-items: center; gap: 8px; font-size: 17px; color: var(--tx2); min-width: 0; } .t3 svg { flex: none; } .t3 span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.grow.idle .gq, .gq.none { color: var(--tx3); } .grow.idle .gq .gt, .gq.none .gt { font-weight: 400; }
.ph .pt.gw { display: flex; flex-wrap: nowrap; overflow: hidden; font-size: 20px; font-weight: 500; }
.gr { display: flex; align-items: flex-start; gap: 6px; color: var(--tx2); }
.gr svg { margin-top: 1px; } .gr .eq { color: var(--amber); } .gr .pz { color: var(--tx3); }
.nw { white-space: nowrap; } .gr > span:last-child { min-width: 0; }
.gr .nw { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; } /* a room name longer than the line ends in … instead of running under the avatar */
.who { flex: none; display: grid; place-items: center; } /* who plays: the picture only */
.who .av, .who .ring { width: 48px; height: 48px; font-size: 20px; }
.av { width: 56px; height: 56px; border-radius: 50%; background: #3a424c; display: grid; place-items: center; font-size: 22px; font-weight: 600; flex: none; object-fit: cover; color: var(--tx); }
.av.q { background: var(--raised); color: var(--tx2); }
.ring { width: 56px; height: 56px; border-radius: 50%; border: 2.5px dashed var(--tx3); flex: none; animation: spin 2.4s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .ring, .spin { animation: none !important; } }
.rb { width: 56px; height: 56px; padding: 0; border-radius: 50%; border: 1.5px solid var(--outline); background: var(--raised); display: grid; place-items: center; flex: none; }
.sico { width: 48px; height: 48px; border-radius: 50%; background: var(--raised); color: var(--tx2); display: grid; place-items: center; flex: none; }
.stx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.stx b { font-size: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stx span { color: var(--tx3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pill { height: 48px; padding: 0 16px 0 12px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 8px; font-weight: 500; white-space: nowrap; flex: none; }
.pill.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
/* Music on the right, always; Now playing slides up over it from the bar, and closes again with its ⌄ */
.pane { container: pane / inline-size; position: relative; min-height: 0; min-width: 0; display: flex; flex-direction: column; border-radius: 18px; background: var(--panel); border: 1px solid var(--raised); padding: 22px 24px; }
.mus { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; }
.sheet { position: absolute; inset: -1px; z-index: 3; display: flex; flex-direction: column; gap: 16px; padding: 22px 24px; border-radius: 18px; background: #1d232a; border: 1px solid var(--line); box-shadow: 0 -12px 40px #000a; animation: shup .28s cubic-bezier(.2, .7, .2, 1) both; }
.sheet[hidden] { display: none; }
.hassheet .mus { visibility: hidden; } /* under the sheet: kept as it was (its scroll too), out of reach of the keyboard and screen readers */
@keyframes shup { from { transform: translateY(40px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
.npc svg { rotate: 90deg; }
/* in progress (see _pend): a ring turning around a round button, a spinner in place of a pill's or chip's icon, a spinner over a tile */
.rb, .pp, .tb, .ib, .rm { position: relative; }
.rb.busy::after, .pp.busy::after, .tb.busy::after, .ib.busy::after, .rm.busy::after { content: ''; position: absolute; inset: -5px; border-radius: 50%; border: 3px solid transparent;
  border-top-color: var(--amber); border-right-color: var(--amber); animation: spin .9s linear infinite; animation-delay: var(--bd, 0s); pointer-events: none; }
.btn.busy > svg, .pill.busy > svg, .chip.busy > svg, .chip.busy > ha-icon { display: none; }
.btn.busy::before, .pill.busy::before, .chip.busy::before { content: ''; flex: none; width: 20px; height: 20px; border-radius: 50%; border: 2.5px solid #4a525c; border-top-color: var(--amber);
  animation: spin .9s linear infinite; animation-delay: var(--bd, 0s); }
.tart { position: relative; }
.tile.busy .tart, .tile.now .tart { outline: 3px solid var(--amber); outline-offset: 3px; }
.tst { position: absolute; inset: 0; display: grid; place-items: center; background: #000a; }
.tst .spin { width: 44px; height: 44px; border-width: 4px; border-color: #ffffff33; border-top-color: var(--amber); animation-duration: .9s; }
.tst.on { background: transparent; place-items: end start; padding: 8px; }
.teq { width: 40px; height: 40px; border-radius: 50%; background: var(--amber); color: var(--onamber); display: grid; place-items: center; box-shadow: 0 2px 8px #0008; }
.tile.busy .ts, .tile.now .ts { color: var(--amber); }
.qn .spin { width: 22px; height: 22px; }
/* a press shows at once */
:where(.mu) button:not(:disabled):not([aria-disabled="true"]):active { transform: scale(.96); }
:where(.mu) button { transition: transform .08s ease; }
@media (prefers-reduced-motion: reduce) { .busy::after, .busy::before, .tst .spin { animation: none !important; } :where(.mu) button:active { transform: none; } }
/* the bar along the bottom: the chosen room's music */
.np { flex: none; display: flex; align-items: center; gap: 16px; min-height: 96px; padding: 12px 24px calc(12px + env(safe-area-inset-bottom)); background: var(--panel); border-top: 1px solid var(--raised); }
.np:empty { display: none; }
.npi { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 0; border: 0; background: transparent; text-align: left; }
.npi .cover { width: 64px; height: 64px; }
.nptr { flex: none; display: flex; align-items: center; gap: 4px; } .nptr .pp { width: 64px; height: 64px; }
.npv { flex: none; width: clamp(200px, 24%, 340px); display: flex; align-items: center; gap: 8px; } .npv .vp { width: 48px; }
.npx svg { rotate: -90deg; transition: rotate .2s; } .npx[aria-expanded="true"] svg { rotate: 90deg; }
.ph { flex: none; display: flex; align-items: center; gap: 10px; min-width: 0; }
.ph .pt { flex: 1; min-width: 0; font-size: 20px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ph .sub { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .ph .sub small { color: var(--tx3); font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pb { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; }
.ib { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 1px solid var(--outline); background: var(--raised); display: grid; place-items: center; flex: none; }
.ib.flat { border: 0; background: transparent; }
.ib.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
.hero { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.art { width: 216px; height: 216px; border-radius: 14px; background: var(--raised); color: #6c7684; display: grid; place-items: center; flex: none; overflow: hidden; }
.info { flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.t1 { font-size: 30px; font-weight: 500; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.t2 { font-size: 18px; color: var(--tx2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wl { display: flex; align-items: center; gap: 12px; margin-top: 2px; min-width: 0; }
.wl .wt { display: flex; flex-direction: column; min-width: 0; } .wl b { font-size: 20px; font-weight: 500; } .wl small { color: var(--tx3); font-size: 16px; }
.live { display: flex; align-items: center; gap: 8px; font-size: 18px; color: var(--tx2); } .live i { width: 10px; height: 10px; border-radius: 50%; background: var(--amber); }
.seek { display: flex; align-items: center; gap: 12px; margin-top: 2px; }
.tc { width: 48px; color: var(--tx2); font-variant-numeric: tabular-nums; } .tc.end { text-align: right; }
.tr { display: flex; align-items: center; justify-content: space-between; padding: 0 24px; margin-top: 4px; }
.tr.solo { justify-content: flex-start; padding: 0; }
.tb { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 0; background: transparent; color: var(--tx2); display: grid; place-items: center; flex: none; }
.tb.big { width: 56px; height: 56px; color: var(--tx); }
.tb.on { background: var(--amber); color: var(--onamber); }
.pp { width: 72px; height: 72px; padding: 0; border-radius: 50%; border: 0; background: var(--tx); color: var(--bg); display: grid; place-items: center; flex: none; }
.sh { font-size: 18px; font-weight: 600; color: var(--tx2); margin-bottom: -6px; }
.vrows { display: flex; flex-direction: column; gap: 8px; }
.vrow { height: 60px; border-radius: 12px; background: var(--tile); display: flex; align-items: center; gap: 8px; padding: 0 8px 0 16px; }
.vrow.grp { background: var(--card); }
.vrow .vn { width: 130px; font-size: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: none; } .vrow.grp .vn { font-weight: 500; }
.vp { width: 56px; text-align: right; color: var(--tx2); font-variant-numeric: tabular-nums; flex: none; white-space: nowrap; }
.vx { width: 48px; flex: none; }
.rm { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 0; background: transparent; color: var(--tx2); display: grid; place-items: center; flex: none; }
/* a narrow pane (a small window): the buttons in its head go to a line of their own, the cover shrinks, and what plays goes under the cover when there is no room beside it */
.mus > .ph, .sheet > .ph { flex-wrap: wrap; row-gap: 10px; } .mus > .ph .pt, .sheet > .ph .pt { flex: 1 1 120px; }
@container pane (max-width: 600px) { .hero { gap: 16px; } .art { width: 140px; height: 140px; } .tr { padding: 0; } .vrow .vn { width: 96px; } .vp { width: 46px; } }
@container pane (max-width: 440px) { .vrow [data-act$="vdn"], .vrow [data-act$="vup"] { display: none; } .vrow .vn { width: 84px; } } /* the slider alone: no room for - and + */
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.chips .lbl { color: var(--tx3); margin-right: 2px; }
.chip { height: 48px; padding: 0 18px 0 12px; border-radius: 24px; border: 1px solid var(--outline); background: transparent; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; max-width: 100%; }
.chip.nob { padding: 0 18px; }
.chip .c3 { color: var(--tx3); overflow: hidden; text-overflow: ellipsis; }
.chip.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); font-weight: 500; } .chip.on .c3 { color: inherit; font-weight: 400; }
.chip:disabled { border-style: dashed; color: var(--tx3); }
input[type=range] { -webkit-appearance: none; appearance: none; background: transparent; height: 48px; margin: 0; cursor: pointer; flex: 1; min-width: 0; touch-action: none; --v: 0%; }
input[type=range]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--amber) var(--v), var(--track) var(--v)); }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; margin-top: -9px; border-radius: 50%; background: var(--amber); border: 3px solid var(--panel); }
input[type=range]::-moz-range-track { height: 6px; border-radius: 3px; background: var(--track); }
input[type=range]::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--amber); }
input[type=range]::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: var(--amber); border: 3px solid var(--panel); }
input[type=range]:disabled { opacity: .45; cursor: default; }
/* Play music */
.ptitle { font-size: 20px; font-weight: 500; }
.h3 { font-size: 18px; font-weight: 600; color: var(--tx2); margin-top: 4px; }
.seg { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 30px; border: 1px solid var(--outline); background: var(--tile); max-width: 100%; min-width: 0; }
.seg button { height: 52px; padding: 0 22px; border-radius: 26px; border: 0; background: transparent; font-weight: 500; font-size: 18px; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; flex: 1 1 auto; overflow: hidden; }
.seg button span { overflow: hidden; text-overflow: ellipsis; }
.seg button.on { background: var(--amber); color: var(--onamber); }
.seg button small { font-size: 16px; font-weight: 400; color: var(--tx2); } .seg button.on small { color: inherit; }
.hint { color: var(--tx2); }
.pchip { height: 56px; padding: 0 20px 0 8px; border-radius: 28px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 10px; font-weight: 500; font-size: 18px; }
.pchip .av { width: 40px; height: 40px; font-size: 17px; }
.pchip.on { background: var(--amber); color: var(--onamber); border-color: var(--amber); } .pchip.on .av:not(img) { background: var(--onamber); color: var(--amber); }
.tabs { display: flex; gap: 8px; border-bottom: 1px solid var(--raised); margin-top: 4px; overflow-x: auto; scrollbar-width: none; }
.tabs button { height: 48px; padding: 0 16px; border: 0; border-bottom: 3px solid transparent; background: transparent; font-weight: 500; font-size: 18px; white-space: nowrap; }
.tabs button[aria-selected="true"] { border-bottom-color: var(--amber); }
.tabs button[aria-disabled="true"] { color: var(--tx3); font-weight: 400; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
.tw { position: relative; min-width: 0; display: flex; } .tw > .tile { flex: 1; min-width: 0; }
.tmore { position: absolute; top: 4px; right: 4px; width: 44px; height: 44px; border-radius: 22px; border: 0; padding: 0; background: rgba(18, 20, 23, .72); color: #fff; display: grid; place-items: center; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.spacts { display: flex; gap: 10px; align-items: center; margin-top: 12px; flex-wrap: wrap; } .spacts .pill.pri { background: var(--amber); color: var(--onamber); border-color: var(--amber); }
.spacts .pill.ico { padding: 0; width: 48px; justify-content: center; }
.dlg.msheet { gap: 4px; padding: 18px 10px 10px; } .msheet h2, .msheet .dsub { padding: 0 12px; } .msheet .dsub { margin-bottom: 8px; }
.mopt { display: flex; align-items: center; gap: 16px; min-height: 56px; padding: 0 14px; border: 0; border-radius: 12px; background: transparent; color: var(--tx); font-size: 18px; text-align: left; }
.mopt:hover, .mopt:focus-visible { background: var(--raised); } .mopt svg { color: var(--tx2); flex: none; }
.msheet .acts { margin-top: 4px; }
.tile { display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: transparent; text-align: left; min-width: 0; }
.tile[aria-disabled="true"] { opacity: .45; }
.tart { width: 100%; aspect-ratio: 1; border-radius: 12px; background: var(--raised); color: #6c7684; display: grid; place-items: center; overflow: hidden; }
.tile .tn { font-weight: 500; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.tile .ts { color: var(--tx3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.crumb { align-self: flex-start; height: 48px; padding: 0 16px 0 8px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; gap: 6px; font-weight: 500; }
.crumb svg { transform: rotate(180deg); }
.note2 { color: var(--tx3); }
.state { height: 64px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); display: flex; align-items: center; gap: 12px; padding: 0 8px 0 14px; }
.state > span:not(.sic) { flex: 1; display: flex; flex-direction: column; gap: 2px; } .state small { color: var(--tx3); font-size: 16px; } .state b { font-weight: 500; }
.sic { width: 40px; height: 40px; border-radius: 50%; background: var(--raised); display: grid; place-items: center; flex: none; } .sic.err { color: var(--red); }
.spin { width: 24px; height: 24px; border-radius: 50%; border: 2.5px solid #4a525c; border-top-color: var(--tx); animation: spin 1s linear infinite; }
/* the queue */
.qrow { display: flex; align-items: center; gap: 4px; border-radius: 12px; }
.qrow.cur { background: var(--card); border: 2px solid var(--amber); }
.qmain { flex: 1; min-width: 0; min-height: 64px; display: flex; align-items: center; gap: 14px; padding: 0 8px 0 10px; border: 0; background: transparent; text-align: left; }
.qn { width: 48px; height: 48px; border-radius: 8px; background: var(--raised); color: var(--tx3); display: grid; place-items: center; flex: none; font-variant-numeric: tabular-nums; }
.qrow.cur .qn { color: var(--amber); }
.qt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .qt b { font-size: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .qt small { color: var(--tx2); font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* phone: Rooms with the bar (mini) and Play music / Stop all music at the bottom; Music and Now playing are screens over it */
.bar { display: none; }
.layer { position: absolute; inset: 0; z-index: 5; background: var(--panel); display: flex; flex-direction: column; }
.layer.nlayer { z-index: 7; }
.mlayer .pb { padding-bottom: calc(96px + env(safe-area-inset-bottom)) !important; } /* the mini bar stays over Music */
.layer[hidden] { display: none; }
.mu.compact .top { display: none; }
.mu.compact .cols { grid-template-columns: minmax(0, 1fr); padding: 12px 16px 0; gap: 0; }
.mu.compact .pane { display: none; }
.mu.compact .list { gap: 8px; padding-bottom: calc(176px + env(safe-area-inset-bottom)); }
.mu.compact .np { position: absolute; left: 0; right: 0; bottom: calc(80px + env(safe-area-inset-bottom)); z-index: 6; min-height: 72px; padding: 8px 8px 8px 12px; gap: 8px; }
.mu.compact .npi .cover { width: 48px; height: 48px; } .mu.compact .npi .gw { font-size: 16px; } .mu.compact .npi .gq { font-size: 15px; } .mu.compact .npi .gc { display: none; }
.mu.compact .npv { display: none; } .mu.compact .nptr .pp { width: 48px; height: 48px; }
.mu.compact.hasmusic .np { bottom: 0; padding-bottom: calc(8px + env(safe-area-inset-bottom)); }
.mu.compact.haslayer .np { display: none; }
.mu.compact .lh { font-size: 16px; }
.mu.compact .bar { display: flex; gap: 8px; position: absolute; left: 0; right: 0; bottom: 0; z-index: 4; padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); background: var(--bg); border-top: 1px solid var(--raised); }
.mu.compact .bar .btn { flex: 1; min-width: 0; padding: 0 12px; font-size: 18px; }
.mu.compact .grow { padding: 6px 8px 6px 6px; } .mu.compact .grow.sel { padding: 5px 7px 5px 5px; }
.mu.compact .gmain { min-height: 68px; gap: 10px; }
.mu.compact .cover { width: 56px; height: 56px; }
.mu.compact .gt { font-size: 18px; } .mu.compact .gw { font-size: 16px; column-gap: 10px; } .mu.compact .gq { font-size: 15px; } .mu.compact .gc { font-size: 14px; } .mu.compact .rmn ha-icon { --mdc-icon-size: 20px; }
.mu.compact .av:not(.big) { width: 40px; height: 40px; font-size: 17px; } .mu.compact .who .ring { width: 40px; height: 40px; }
.mu.compact .ring:not(.big) { width: 40px; height: 40px; }
.mu.compact .rb { width: 48px; height: 48px; }
.mu.compact .srow { padding: 6px 8px 6px 12px; gap: 10px; } .mu.compact .stx b { font-size: 16px; }
.layer .ph { height: 56px; padding: 0 8px; gap: 8px; }
.layer .ph h1 { font-size: 20px; font-weight: 500; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.layer .pb { padding: 0 16px 24px; gap: 12px; }
.layer .pb.wide { padding: 0 20px 24px; }
.layer .pt1 { font-size: 20px; font-weight: 500; }
.layer .hero { gap: 16px; align-items: center; } .layer .art { width: 120px; height: 120px; border-radius: 12px; }
.layer .t1 { font-size: 20px; } .layer .t2 { font-size: 16px; }
.layer .wl b { font-size: 18px; } .layer .av.big, .layer .ring.big { width: 40px; height: 40px; font-size: 17px; }
.layer .tr { padding: 0; }
.layer .full { width: 100%; height: 48px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-weight: 500; font-size: 18px; }
.vcard { border-radius: 12px; background: var(--card); border: 1px solid var(--line); padding: 6px 8px 6px 14px; display: flex; flex-direction: column; gap: 6px; }
.vcard .vl1 { display: flex; align-items: center; gap: 16px; min-height: 40px; } .vcard .vl1 .vn { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vcard.grp .vl1 .vn { font-weight: 500; }
.vcard .vl1 .vp { width: auto; padding-right: 8px; } .vcard .vl1 .ib.flat { margin: -4px 0; }
.vcard .vl2 { display: flex; align-items: center; gap: 8px; }
.srow2 { min-height: 64px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); display: flex; align-items: center; gap: 12px; padding: 0 8px 0 14px; text-align: left; width: 100%; }
.srow2 > .st { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .srow2 small { color: var(--tx3); font-size: 16px; } .srow2 b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.srow2[aria-expanded="true"] > svg:last-child { transform: rotate(90deg); }
.srow2 .av { width: 40px; height: 40px; font-size: 17px; }
.layer .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.layer .tabs button { flex: 1; padding: 0 8px; font-size: 16px; }
/* dialogs, the snackbar, the reconnect banner */
.scrim { position: absolute; inset: 0; z-index: 20; background: #000000a6; display: grid; place-items: center; padding: 16px; }
.scrim[hidden] { display: none; }
.dlg { width: min(560px, 100%); border-radius: 14px; background: #262b31; border: 1px solid #383c41; box-shadow: 0 16px 40px #000a; padding: 22px 22px 18px; display: flex; flex-direction: column; gap: 10px; }
.dlg h2 { font-size: 20px; font-weight: 500; } .dlg p { font-size: 18px; line-height: 1.4; color: var(--tx2); } .dlg .dsub { color: var(--tx3); }
.dlg .acts { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 8px; flex-wrap: wrap; }
.dlg .acts .st { flex: 1; color: var(--tx2); }
.dbtn { height: 48px; padding: 0 20px; border-radius: 24px; border: 1px solid var(--outline); background: var(--raised); font-weight: 500; }
.dbtn.pri { background: var(--tx); color: var(--bg); border-color: var(--tx); }
.snack { position: absolute; left: 16px; bottom: 112px; z-index: 15; width: min(560px, calc(100% - 32px)); min-height: 64px; border-radius: 12px; background: var(--tx); color: var(--bg); box-shadow: 0 8px 24px #0009;
  display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 18px; }
.snack[hidden] { display: none; }
.mu:not(.compact) .snack { left: auto; right: 24px; } /* a tablet: over Music's corner, not over the rooms */
.snack span { flex: 1; line-height: 1.3; }
.snack button { height: 48px; padding: 0 16px; border-radius: 24px; border: 0; background: transparent; color: var(--bg); font-weight: 700; font-size: 18px; flex: none; }
.mu.compact .snack { bottom: calc(168px + env(safe-area-inset-bottom)); } .mu.compact.hasmusic .snack { bottom: calc(88px + env(safe-area-inset-bottom)); } .mu.compact.haslayer .snack { bottom: calc(16px + env(safe-area-inset-bottom)); }
.banner { position: absolute; left: 16px; right: 16px; top: 16px; z-index: 16; border-radius: 12px; background: var(--raised); border: 1px solid #383c41; padding: 12px 16px; display: flex; align-items: center; gap: 12px; box-shadow: 0 8px 24px #0009; }
.banner[hidden] { display: none; }
`;
