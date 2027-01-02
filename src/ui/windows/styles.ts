/**
 * The look of the windows put together in the YAML, added once to the card's shadow root.
 *
 * @packageDocumentation
 */

/** The windows' style sheet. */
export const WINDOW_CSS = `
  .pn .lmpbar { display: flex; gap: 8px; margin-bottom: 12px; } .pn .lmpbar button { flex: 1; min-height: 44px; border-radius: 22px; border: 1px solid #ffffff24; background: #ffffff12; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
  .pn .lmpbar button:disabled { opacity: .45; cursor: default; }
  .pn .lmps { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
  .pn .lmp { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 12px; align-items: center; text-align: left; min-height: 72px; padding: 12px 14px; border-radius: 18px;
    border: 1px solid #ffffff1a; background: #ffffff0b; color: #eef2f6; font: inherit; cursor: pointer; min-width: 0; }
  .pn .lmp .lmpi { grid-row: span 2; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: #ffffff12; color: #9aa6b5; --mdc-icon-size: 22px; }
  .pn .lmp .lmpi > svg { width: 22px; height: 22px; fill: currentColor; }
  .pn .lmp b { font-weight: 600; min-width: 0; overflow-wrap: anywhere; } .pn .lmp small { color: #9aa6b5; }
  .pn .lmp.on { background: #f2b45c1f; border-color: #f2b45c88; } .pn .lmp.on .lmpi { background: #f2b45c; color: #1b1405; } .pn .lmp.on small { color: #f2d7a8; }
  .pn .lmp.dis { opacity: .5; }
  .sheet .box.pnx { width: min(560px, 92%); max-width: 92%; } .narrow .sheet .box.pnx { width: 100%; max-width: 100%; }
  .pn { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; color: #eef2f6; font-size: 14px; }
  .wtabs { display: flex; gap: 6px; padding: 4px; border-radius: 14px; background: #ffffff0d; margin-bottom: 12px; }
  .wtabs button { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; column-gap: 8px; row-gap: 2px; text-align: center; font: 600 14px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #9aa6b5; background: none; border: 0; border-radius: 10px; padding: 11px 10px; cursor: pointer; }
  .wtabs button.cur { background: #ffffff1f; color: #e9edf2; } .wtabs small { color: #9aa6b5; font: 500 14px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; } .wtabs span { overflow-wrap: anywhere; } /* a long name and its state take two lines, never cut */
  .wtabs .dot { align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #5f6b78; flex: none; } .wtabs .dot.on { background: #4ade80; box-shadow: 0 0 8px #4ade80; } .wtabs .dot.mid { background: #5cc8ff; } .wtabs .dot.none { display: none; }
  /* presence: a motion sensor - occupied or clear, for how long, and each of its sensors */
  .pres { display: grid; gap: 14px; margin: 0 0 12px; padding: 16px; border-radius: 22px; background: #ffffff08; }
  .pres .prs { display: flex; align-items: center; gap: 14px; } .pres .pri { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 28px; background: #ffffff0f; color: #8d99a8; flex: none; transition: background .3s, color .3s; }
  .pres .pri ha-icon { --mdc-icon-size: 30px; display: flex; } .pres.on .pri { background: #f2b45c; color: #1b1406; } .pres.off .pri { opacity: .5; }
  .pres .prs b { display: block; font: 600 24px/1.15 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #eef2f6; } .pres.on .prs b { color: #f2b45c; }
  .pres .prs small { display: block; margin-top: 2px; font-size: 14px; color: #9aa6b5; font-variant-numeric: tabular-nums; }
  .pres .prsn { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; } .pres .prsn:empty { display: none; }
  .pres .prc { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 10px; padding: 10px 12px; border: 0; border-radius: 16px; background: #0000002e; color: #c3ccd7; text-align: left; cursor: pointer; font: inherit; }
  .pres .prc i { grid-row: span 2; width: 12px; height: 12px; border-radius: 6px; background: #ffffff26; transition: background .3s, box-shadow .3s; } .pres .prc.on i { background: #f2b45c; box-shadow: 0 0 10px #f2b45c99; }
  .pres .prc span { font: 600 15px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #eef2f6; overflow-wrap: anywhere; } /* a long name takes another line, never cut */ .pres .prc small { font-size: 13px; color: #9aa6b5; font-variant-numeric: tabular-nums; }
  .pres .prc.off { opacity: .55; }
  .thero { container-type: inline-size; display: grid; gap: 10px; margin: 0 0 12px; padding: 12px; border-radius: 22px; background: #ffffff08; }
  .tin { display: grid; justify-items: center; gap: 10px; }
  /* a tablet: humidity and CO2 to the right of the dial, rather than under it */
  @container (min-width: 500px) { .tin { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 20px; } .tin .tq { grid-template-columns: 1fr; gap: 16px; } }
  .tdial { position: relative; width: min(236px, 66vw); aspect-ratio: 1; }
  .tdial > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .tdial .tk { fill: none; stroke: #ffffff17; stroke-width: 13; stroke-linecap: round; } .tdial .tf { fill: none; stroke-width: 13; stroke-linecap: round; transition: stroke .4s; }
  .tdial .tcur { fill: #eef2f6; } .tdial .tknob { fill: #fff; stroke-width: 4; }
  .tmid { position: absolute; inset: 14% 12% 26%; display: grid; place-content: center; justify-items: center; gap: 2px; text-align: center; cursor: pointer; }
  .tmid .tst { font-size: 14px; font-weight: 500; color: #a9b4c0; } .tmid .tst.att { color: #ffcf5c; }
  .tbig { display: flex; align-items: stretch; line-height: 1; color: #eef2f6; } .tbig .ti { font-size: 56px; font-weight: 400; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
  .tbig .tu { display: flex; flex-direction: column; justify-content: space-between; padding: 0 0 0 2px; font-size: 17px; font-weight: 400; line-height: 1; } .tbig .tun { font-size: 16px; color: #c3ccd7; } .tbig .tdec { font-size: 24px; font-variant-numeric: tabular-nums; margin-left: -1px; }
  .tsub { display: flex; gap: 12px; margin-top: 4px; font-size: 14px; color: #a9b4c0; font-variant-numeric: tabular-nums; } .tsub:empty { display: none; }
  .tsub span { display: flex; align-items: center; gap: 3px; } .tsub ha-icon { --mdc-icon-size: 17px; display: flex; color: #8d99a8; } .tsub .on ha-icon { color: #f2b45c; }
  .tset { position: absolute; left: 50%; bottom: 2%; transform: translateX(-50%); display: flex; gap: 20px; }
  .tstep { width: 46px; height: 46px; border-radius: 50%; border: 1.5px solid #ffffff40; background: none; color: #eef2f6; font-size: 24px; font-weight: 300; line-height: 1; cursor: pointer; } .tstep:disabled { opacity: .35; cursor: default; } .tstep:active { background: #ffffff14; }
  .talert { width: 100%; display: grid; gap: 6px; } .talert:empty { display: none; } .talert button.warning { background: #ffcf5c1a; color: #ffd98a; } .talert button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 14px; border: 0; border-radius: 14px; background: #ff8a7a1f; color: #ffb4a8; font: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer; } .talert ha-icon { --mdc-icon-size: 18px; display: flex; }
  .tq { display: grid; grid-template-columns: repeat(var(--n, 2), minmax(0, 1fr)); gap: 18px; width: 100%; padding: 2px 6px 4px; box-sizing: border-box; } .tq:empty { display: none; }
  @container (max-width: 320px) { .tq { grid-template-columns: 1fr; gap: 14px; } } /* the smallest phones: humidity over CO2, not squeezed side by side */
  .tqi { display: grid; grid-template-columns: auto 1fr auto; align-items: center; column-gap: 6px; min-width: 0; padding: 0; border: 0; background: none; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; }
  .tqi ha-icon { --mdc-icon-size: 20px; display: flex; color: #8d99a8; } .tqi b { font-size: 17px; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; } .tqi b small { font-size: 12px; color: #a9b4c0; margin-left: 2px; font-weight: 500; }
  .tqi .x { font-size: 12.5px; color: #8d99a8; white-space: nowrap; font-variant-numeric: tabular-nums; } .tqi.g b { color: #4ade80; } .tqi.y b { color: #ffcf5c; } .tqi.r b { color: #ff8a7a; }
  .tqi .bar { grid-column: 1 / -1; position: relative; height: 4px; margin-top: 8px; border-radius: 2px; background: #ffffff14; }
  .tqi .bar i { position: absolute; top: 0; bottom: 0; border-radius: 2px; } .tqi .bar .mk { top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #eef2f6; box-shadow: 0 0 0 3px #23272d; transition: left .4s; }
  .hist { margin: 0 0 12px; padding: 10px 12px 6px; border-radius: 20px; background: #ffffff08; }
  .hist .hh { display: flex; justify-content: space-between; align-items: baseline; margin: 0 4px 6px; } .hist .hh b { font-size: 13px; font-weight: 600; color: #8d99a8; } .hist .hh small { font-size: 12px; color: #8d99a8; }
  .hist .hw { position: relative; touch-action: pan-y; } .hist svg { display: block; width: 100%; height: auto; overflow: visible; }
  .hist .yl, .hist .xl { fill: #8d99a8; font-size: 10px; font-variant-numeric: tabular-nums; } .hist .yl { text-anchor: end; } .hist .yg { stroke: #ffffff12; stroke-width: 1; } .hist .sh { fill: #f2b45c38; } .hist .band { opacity: .14; stroke: none; }
  .hist .ln { fill: none; stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; } .hist .ln.dash { stroke-dasharray: 5 4; stroke-width: 1.5; }
  .hist .hper { display: inline-flex; gap: 2px; padding: 2px; margin: 0 4px 8px; border-radius: 999px; background: #ffffff0f; } .hist .hper button { font: inherit; font-size: 12px; font-weight: 600; color: #8d99a8; background: none; border: 0; border-radius: 999px; padding: 5px 12px; cursor: pointer; } .hist .hper button[aria-pressed="true"] { color: #e9edf2; background: #ffffff1f; }
  .hist .hlist { margin: 10px 4px 2px; display: grid; gap: 4px; text-align: left; justify-items: stretch; font-size: 12px; color: #c4ccd6; } .hist .hlist b { font-weight: 600; color: #ff8a7a; margin-bottom: 2px; } .hist .hlist.none b { color: #7ee0a8; } .hist .hlist div { display: flex; justify-content: space-between; gap: 12px; font-variant-numeric: tabular-nums; } .hist .hlist .more { color: #8d99a8; }
  .hist .hk { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 6px 4px 2px; font-size: 12px; color: #8d99a8; } .hist .hk i { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; } .hist .hk i.sq { height: 10px; border-radius: 3px; }
  .hist .tip { position: absolute; top: -6px; padding: 6px 9px; border-radius: 10px; background: #1b1e23f0; box-shadow: 0 4px 14px #0007; font-size: 12px; color: #eef2f6; pointer-events: none; white-space: nowrap; transform: translateY(-100%); }
  .hist .tip small { display: block; color: #8d99a8; } .hist .cur { position: absolute; top: 0; bottom: 0; width: 1px; background: #ffffffaa; pointer-events: none; } .hist .tip[hidden], .hist .cur[hidden] { display: none; }
  .hist .none { padding: 18px 6px; color: #8d99a8; font-size: 13px; text-align: center; }
  .wsig { margin: 0 6px 0 auto; padding: 6px; border: 0; background: none; color: #eef2f6; cursor: pointer; display: flex; } .wsig[hidden] { display: none; } .wsig svg { width: 20px; height: 16px; fill: #ffffff2e; } .wsig .on { fill: currentColor; } .wsig.low { color: #ffcf5c; } .wsig.na svg { opacity: .4; } .wsig .sl { display: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; } .wsig.lost { color: #ff8a7a; } .wsig.lost .sl { display: block; }
  .wtabp.in { animation: wtin .22s ease; } @keyframes wtin { from { opacity: 0; transform: translateX(8px); } }
  .pnset .cr .crl { flex: 1 1 auto; min-width: 0; white-space: normal; overflow-wrap: anywhere; line-height: 1.25; padding: 6px 0; }
  .pnst { display: flex; align-items: center; gap: 8px; margin: 2px 4px 12px; font-size: 15px; font-weight: 500; color: #c3ccd7; }
  .pnst i { width: 9px; height: 9px; border-radius: 50%; background: #8d99a8; flex: none; } .pnst.ok i { background: #4ade80; box-shadow: 0 0 8px #4ade8099; }
  .pnst.att { color: #ffcf5c; } .pnst.att i { background: #ffcf5c; } .pnst.bad { color: #ff8a7a; } .pnst.bad i { background: #ff6b5c; box-shadow: 0 0 8px #ff6b5c99; }
  .pnal { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; padding: 10px 12px; border-radius: 14px; background: #ff6b5c1f; box-shadow: inset 0 0 0 1px #ff6b5c66; color: #ffb4a8; }
  .pnal[hidden] { display: none; } .pnal b { flex: 1; font-weight: 600; } .pnal.pnoff { background: #ffffff0d; box-shadow: inset 0 0 0 1px #ffffff26; color: #c3ccd7; }
  .pnbtn { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #e9edf2; background: #ffffff14; border: 1px solid #ffffff26; border-radius: 999px; padding: 9px 14px; cursor: pointer; white-space: nowrap; }
  .pn .c9stats { margin-bottom: 16px; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); } .narrow .pn .c9s b { font-size: 20px; } .narrow .pn .c9s { padding: 12px; } .pn .c9s.att b { color: #ffcf5c; }
  .pn h5 { margin: 4px 8px 8px; font-size: 13px; font-weight: 600; color: #8d99a8; }
  .pn .c3list { margin-bottom: 14px; } .pn .cr .crv { max-width: 55%; }
  .pnset .cr { cursor: default; } .pnset .cr.tap { cursor: pointer; } .pnset .cr .c7st { width: 36px; height: 36px; font-size: 20px; flex: none; }
  .pnset .cr > b { min-width: 4.4em; text-align: center; font-variant-numeric: tabular-nums; } .pnset .cr.na { opacity: .45; }
  .pnset .c7sw .tg { flex: none; } .pnset .hold .crv { color: #ffcf5c; }
  /* Nilan: the air through the unit */
  .nilflow { margin: 0 0 16px; padding: 10px 6px; border-radius: 20px; background: radial-gradient(120% 120% at 50% 50%, #ffffff0a, #0000); }
  .nilflow svg { display: block; width: 100%; height: auto; overflow: visible; } .nilflow .nilsv { position: relative; --k: 1; }
  .nilflow .nilsv > .mic, .nilflow .nilsv > .uinfo { position: absolute; transform: scale(var(--k)); transform-origin: 0 0; pointer-events: none; } .nilflow .uinfo > .urows { height: 100%; align-content: start; }
  .nilflow .unit { fill: #1b222c; stroke: #ffffff26; stroke-width: 1.5; }
  .nilflow .air { stroke-width: 3; stroke-linejoin: round; opacity: var(--air, .85); } .nilflow .run { fill: none; stroke: #ffffffb0; stroke-width: 2.2; stroke-linecap: round; stroke-dasharray: 2 16; animation: pnflow var(--sp, 2.4s) linear infinite; }
  .nilflow.off .run { animation: none; opacity: 0; } .nilflow .t { font: 600 22px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #eef2f6; } .nilflow .l { font: 500 12.5px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #8d99a8; }
  .nilflow .eff { font: 700 32px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #4ade80; } .nilflow .effl { font: 500 12px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #8d99a8; }
  .nilflow .tp, .nilflow .ux { cursor: pointer; } .nilflow .tp rect { fill: transparent; } .nilflow .tp:hover .t, .nilflow .ux:hover .unit { opacity: .85; }
  .nilfan { margin: 6px 12px 6px; padding-top: 14px; border-top: 1px solid #ffffff14; }
  .nilfan .nfh { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; } .nilfan .nfh b { font-size: 17px; font-weight: 600; } .nilfan .nfh small { margin-left: auto; color: #8d99a8; font-size: 13px; font-variant-numeric: tabular-nums; }
  .nilfan .nfh ha-icon { --mdc-icon-size: 24px; display: flex; color: #f2b45c; animation: pnspin var(--fs, 2s) linear infinite; } .nilfan.idle .nfh ha-icon { color: #8d99a8; animation: none; }
  .nilfan .bars { display: flex; align-items: flex-end; gap: 8px; height: 92px; }
  .nilfan .nfm { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 10px 14px; border-radius: 16px; background: #ffffff0a; color: #8d99a8; font-size: 14px; font-weight: 600; } .nilfan .nfm.on { background: #f2b45c1f; color: #f2b45c; }
  .nilfan .nfm input { flex: 1; min-width: 0; accent-color: #8d99a8; } .nilfan .nfm.on input { accent-color: #f2b45c; } .nilfan .nfm:not(.on) b { color: #8d99a8; } /* the manual speed is lit only while it is the one used */ .nilfan .nfm b { min-width: 3em; text-align: right; color: #eef2f6; font-variant-numeric: tabular-nums; }
  .nilfan .bars button { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; gap: 6px; padding: 0; border: 0; background: none; color: #8d99a8; font: 600 14px var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .nilfan .bars i { display: block; height: var(--h); min-height: 10px; border-radius: 10px; background: #ffffff17; transition: background .25s, box-shadow .25s; }
  .nilfan .bars button:hover i { background: #ffffff26; } .nilfan .bars button.fill i { background: #f2b45c8c; } .nilfan .bars button.on i { background: #f2b45c; box-shadow: 0 0 18px #f2b45c55; }
  .nilfan .bars button.on { color: #f2b45c; } .nilfan .bars button:disabled { cursor: default; } .nilfan .bars button:disabled:not(.on) i { opacity: .5; }
  .nilfan .bars button:focus-visible { outline: 2px solid #f2b45c; outline-offset: 3px; border-radius: 10px; }
  /* Washer and dryer: the door with the time left, the phases, the program */
  .lnhero { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 24px; margin: 0 0 16px; padding: 18px 20px; border-radius: 20px; background: #ffffff08; }
  .lndoor { position: relative; width: 156px; height: 156px; border-radius: 50%; display: grid; place-items: center; text-align: center; cursor: pointer;
    background: radial-gradient(circle at 50% 50%, #0d1218 0 58%, #232b36 59% 100%); box-shadow: inset 0 0 0 2px #ffffff1f, 0 6px 20px #0006; }
  .lndoor::before { content: ''; position: absolute; inset: 15px; border-radius: 50%; border: 2px dashed #ffffff1a; }
  .lnhero.run .lndoor::before { border-color: #5cc8ff99; animation: pnspin 6s linear infinite; } .lnhero.pause .lndoor::before { border-color: #ffffff40; }
  .lnhero.done .lndoor { box-shadow: inset 0 0 0 2px #4ade8099, 0 6px 20px #0006; } .lnhero.att .lndoor { box-shadow: inset 0 0 0 2px #ffcf5c, 0 6px 20px #0006; }
  .lndoor b { display: block; font-size: 32px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.05; } .lndoor small { display: block; margin-top: 4px; color: #8d99a8; font-size: 12.5px; }
  .lndoor ha-icon { --mdc-icon-size: 40px; display: flex; justify-content: center; color: #8d99a8; } .lnhero.done .lndoor ha-icon { color: #4ade80; }
  .lnhero.run .lndoor b { color: #eef2f6; } .lnhero.pause .lndoor b { color: #c3ccd7; }
  .lninfo b { display: block; font-size: 24px; font-weight: 600; } .lninfo > small { display: block; margin-top: 3px; color: #8d99a8; font-size: 14px; }
  .lnph { display: flex; align-items: flex-start; margin-top: 16px; } .lnph:empty { display: none; }
  .lnph > div { flex: 1; display: grid; justify-items: center; gap: 6px; position: relative; color: #8d99a8; font-size: 12.5px; min-width: 0; text-align: center; }
  .lnph > div::before { content: ''; position: absolute; top: 6px; right: 50%; width: 100%; height: 2px; background: #ffffff1f; } .lnph > div:first-child::before { display: none; }
  .lnph i { position: relative; width: 14px; height: 14px; border-radius: 50%; background: #1b222c; box-shadow: inset 0 0 0 2px #ffffff33; }
  .lnph .past { color: #c3ccd7; } .lnph .past i { background: #5cc8ff; box-shadow: none; } .lnph .past::before, .lnph .now::before { background: #5cc8ff; }
  .lnph .now { color: #eef2f6; font-weight: 600; } .lnph .now i { background: #0d1218; box-shadow: inset 0 0 0 3px #5cc8ff, 0 0 0 4px #5cc8ff33; }
  .lnbtns { display: flex; gap: 10px; flex-wrap: wrap; margin: 0 0 8px; } .lnbtns .qs { flex: 1 1 160px; } .lnbtns .qs:disabled { opacity: .45; cursor: default; }
  .lnbtns .qs.go { background: #5cc8ff26; } .lnbtns .qs.go ha-icon { color: #5cc8ff; } .lnbtns .qs.stop ha-icon { color: #ff8a7a; }
  .lnhint { margin: 0 6px 16px; color: #8d99a8; font-size: 13px; } .lnhint:empty { display: none; }
  .lnprog { margin: 0 0 16px; padding: 6px 0; border-radius: 20px; background: #ffffff08; } .lnprog h5 { margin: 10px 16px 4px; }
  .lnopt em, .crl em { font-style: normal; } .lnopt .sn, .crl .sn { display: block; font-size: 11.5px; font-weight: 500; color: #8d99a8; margin-top: 1px; } .lnopt .sn:empty, .crl .sn:empty { display: none; }
  .lnopt { display: grid; gap: 8px; padding: 10px 16px; } .lnopt + .lnopt { border-top: 1px solid #ffffff0d; } .lnopt > span { font-size: 14px; font-weight: 600; color: #c3ccd7; }
  .lnopt .sgx { display: flex; gap: 4px; padding: 3px; border-radius: 22px; background: #0000002e; overflow-x: auto; scrollbar-width: none; }
  .lnopt .sgx.many { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 4px; border-radius: 18px; padding: 4px; } .lnopt .sgx.many button { border-radius: 14px; white-space: normal; line-height: 1.15; height: 42px; padding: 0 8px; }
  .lnopt .sgx button { flex: 1 0 auto; min-width: 44px; height: 38px; padding: 0 10px; border: 0; border-radius: 19px; background: none; color: #c3ccd7; font: 600 14px var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; transition: background .2s, color .2s; }
  .lnopt .sgx button.on { background: #f2b45c; color: #1b1406; } .lnopt .sgx button.on.quiet { background: #ffffff24; color: #eef2f6; } /* a choice that means nothing on (Off): shown chosen, not lit */ .lnopt .sgx button:disabled:not(.on) { opacity: .45; cursor: default; }
  .lnopt.row { display: flex; align-items: center; justify-content: space-between; } .lnopt.row .tg { flex: none; cursor: pointer; } .lnopt.row.dis { opacity: .5; }
  .lnopt.row .stp { display: flex; align-items: center; gap: 8px; } .lnopt.row .stp b { min-width: 2.5em; text-align: center; font-size: 17px; font-variant-numeric: tabular-nums; }
  .lnopt .sgx.few, .narrow .lnopt .sgx.few { flex-wrap: nowrap; width: 100%; box-sizing: border-box; } .lnopt .sgx.few button, .narrow .lnopt .sgx.few button { flex: 1 1 0; min-width: 0; padding: 4px 8px; height: auto; min-height: 38px; overflow: hidden; white-space: normal; line-height: 1.15; overflow-wrap: anywhere; } /* a long name takes two lines, never cut */ .narrow .lnopt .sgx.few button { padding: 4px 6px; font-size: 13px; letter-spacing: -.01em; }
  .narrow .lnopt .sgx:not(.few) { flex-wrap: wrap; border-radius: 20px; gap: 2px; } .narrow .lnopt .sgx button { flex: 1 0 auto; min-width: 36px; padding: 0 7px; font-size: 13.5px; }
  .narrow .lnhero { gap: 16px; padding: 14px; } .narrow .lndoor { width: 124px; height: 124px; } .narrow .lndoor b { font-size: 26px; } .narrow .lninfo b { font-size: 20px; }
  .wbh { margin: 6px 8px 8px; font-size: 13px; font-weight: 600; color: #8d99a8; }
  .wgrp { margin: 0 0 16px; padding: 6px 0; border-radius: 20px; background: #ffffff08; } .wgrp > .wbh { margin: 10px 16px 4px; } .wgrp > .lnopt:first-of-type { border-top: 0; }
  .wbtns { display: flex; gap: 10px; flex-wrap: wrap; margin: 0 0 16px; } .wbtns .qs { flex: 1 1 160px; } .wbtns .qs:disabled { opacity: .45; cursor: default; }
  .wbtns .qs.on { background: #f2b45c; color: #1b1406; } .wbtns .qs.on small { color: #3a2a10; } .wbtns .qs.hold ha-icon { color: #ff8a7a; }
  .wlist { margin-bottom: 16px; } .pn .wlist .crl { flex: 1 1 0; min-width: 0; white-space: normal; overflow-wrap: anywhere; line-height: 1.25; } .pn .wlist .crv { flex: none; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere; padding-right: 14px; margin-right: -14px; } .wlist .cr { padding-block: 8px; } .wlvl { margin: 0 0 16px; padding: 14px 8px 8px; border-radius: 20px; background: #ffffff08; } .wlvl .nilfan { border-top: 0; padding-top: 0; margin-top: 0; }
  .wtank .bwsalt .bwh .ar { color: #5cc8ff; }
  .pn img, .sheet h3 img { position: static; inset: auto; pointer-events: auto; } .pnst[hidden] { display: none; }
  .wpic, .wpe img { display: block; width: 22px; height: 22px; object-fit: contain; border-radius: 4px; } .wpe { display: inline-flex; } .wpe ha-icon { display: flex; }
  .c9s .wpic, .c9s .wpe img { width: 22px; height: 22px; margin-bottom: 6px; } .cr .wpic.cri, .cr .wpe.cri img { width: 24px; height: 24px; }
  .wtt { display: inline-flex; align-items: center; } .wtpic { display: inline-flex; vertical-align: middle; margin-right: 10px; } .wtpic .wpic, .wtpic .wpe img { width: 30px; height: 30px; border-radius: 6px; } .wtpic ha-icon { --mdc-icon-size: 26px; color: #c3ccd7; }
  .lndoor .door, .lndoor .door img { width: 78px; height: 78px; object-fit: contain; border-radius: 8px; } .lndoor ha-icon.door { --mdc-icon-size: 56px; }
  .nilflow .thru { fill: none; stroke-width: 12; opacity: 0; } .nilflow .thru.run { stroke: #ffffffb0; stroke-width: 2.2; }
  .nilflow.bypass .thru { opacity: var(--air, .85); } .nilflow.bypass .thru.run { opacity: 1; } .nilflow.bypass .mic ha-icon { --mdc-icon-size: 32px; } .nilflow .mic { display: none; } .nilflow.hasic .mic { display: flex; justify-content: center; align-items: flex-start; }
  .nilflow .house { fill: #ffffff07; stroke: #ffffff2e; stroke-width: 1.5; stroke-linejoin: round; } .nilflow .effv { font: 600 14px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #eef2f6; } .nilflow .urows { display: grid; gap: 4px; justify-items: center; overflow: hidden; font: 600 13px var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #eef2f6; }
  .nilflow .ur { display: flex; align-items: center; gap: 4px; white-space: nowrap; font-variant-numeric: tabular-nums; } .nilflow .ur ha-icon { --mdc-icon-size: 16px; display: flex; color: #8d99a8; }
  .nilflow .ur span { color: #8d99a8; font-weight: 500; } .nilflow .ur.two { flex-wrap: wrap; justify-content: center; row-gap: 0; } .nilflow .ur.two span { flex-basis: 100%; text-align: center; overflow: hidden; text-overflow: ellipsis; } .nilflow.mode .ur:first-child ha-icon { color: #f2b45c; }
  .nilflow .mic ha-icon { --mdc-icon-size: 34px; color: #f2b45c; }
  .nilflow.mode .unit { stroke: #f2b45c; stroke-width: 2.5; } .nilflow .mic ha-icon { --mdc-icon-size: 38px; } .nilflow:not(.mode) .mic ha-icon { color: #8d99a8; } .nilflow.mode .eff { font-size: 21px; fill: #f2b45c; } .nilflow.mode .effl, .nilflow.mode .effl2 { font-size: 12px; }
  .nilflow.mode.keep .eff { fill: #4ade80; font-size: 32px; } .nilflow.mode.keep .effl { font: 700 14px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #f2b45c; } .nilflow .effl { font-size: 13px; }
  .nilflow .ring { fill: none; stroke: #f2b45c; stroke-width: 2.5; stroke-linecap: round; opacity: 0; transition: stroke-dasharray .6s, stroke-dashoffset .6s; pointer-events: none; }
  .nilflow.mode.ringed .ring { opacity: 1; } .nilflow.mode.ringed .unit { stroke: #ffffff26; stroke-width: 1.5; }
  .nilflow .effl2 { font: 500 12px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #c3ccd7; }
  .nilflow.wall .wf .win, .nilflow.wall .wf .wout, .nilflow.wall .wf .wbi { transition: opacity .5s; } .nilflow.wall .wf:not(.in) .win, .nilflow.wall .wf:not(.out) .wout, .nilflow.wall .wf:not(.bi) .wbi { opacity: 0; }
  .nilflow.wall .wfan { fill: #1b222c; stroke: #ffffff40; stroke-width: 1.5; } .nilflow.wall .wfi div { display: flex; } .nilflow.wall .wfi ha-icon { --mdc-icon-size: 28px; display: flex; color: #c9d1dc; animation: pnspin var(--fs, 2s) linear infinite; }
  .nilflow.wall.off .wfi ha-icon { animation: none; color: #8d99a8; } .nilflow.wall .wdir { font: 600 14px var(--ha-font-family-body, Roboto, Noto, sans-serif); fill: #eef2f6; } .nilflow.wall.off .run { opacity: 0 !important; } .nilflow.wall.off .air { opacity: .35; }
  .nilflow.named .eff { font-size: 21px; fill: #eef2f6; }
  @keyframes pnflow { to { stroke-dashoffset: -36; } } @keyframes pnspin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .nilflow .run, .nilfan .nfh ha-icon { animation: none; } }
  /* A heating unit with heat exchangers: its faults, its water, its circuits, its readings */
  .hxf { display: grid; gap: 8px; } .hxf:not(:empty) { margin-bottom: 12px; }
  .hx button, .hxf button, .hxa button, .hxt button { font: inherit; color: inherit; text-align: left; border: 0; padding: 0; margin: 0; background: none; cursor: pointer; min-width: 0; -webkit-tap-highlight-color: transparent; } .hx button:disabled, .hxf button:disabled, .hxa button:disabled, .hxt button:disabled { cursor: default; }
  .hx button:focus-visible, .hxf button:focus-visible, .hxa button:focus-visible, .hxt button:focus-visible { outline: 2px solid #f2b45c; outline-offset: 2px; border-radius: 8px; }
  .hxf .hxw { display: flex; align-items: center; gap: 10px; border-radius: 12px; padding: 9px 12px; line-height: 1.3; } .hxw span { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; } .hxw b { font-weight: 600; } .hxw small { font-size: 12px; opacity: .8; } .hxw ha-icon { --mdc-icon-size: 24px; display: flex; flex: none; } .hxw .cv { width: 18px; height: 18px; flex: none; opacity: .6; }
  .hxf .hxw.hxwarn { background: #ffcf5c; color: #211a06; } .hxf .hxw.hxcrit { background: #ff5a4f; color: #fff; }
  .hx { position: relative; overflow: hidden; margin: 0 0 12px; border-radius: 14px; background: #ffffff0d; box-shadow: inset 0 0 0 1px #ffffff14; font-variant-numeric: tabular-nums; line-height: 1.3; } .hx svg { position: absolute; left: 0; top: 0; }
  .hxo, .hxp, .hxr, .hxl { fill: none; stroke-linejoin: round; } .hxo { stroke: #0a0e14; stroke-width: 15; } .hxp { stroke-width: 10; transition: stroke .4s; }
  .hxr { stroke: #fff; stroke-opacity: .75; stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: 2 16; animation: pnflow var(--s, 1.6s) linear infinite; }
  .hxl { stroke: #8d99a8; stroke-opacity: .22; stroke-width: 2; stroke-linecap: round; } .hxl.on { stroke: #fff; stroke-opacity: .5; } .hxu { fill: #18212c; stroke: #ffffff38; }
  .hx .hxd { position: absolute; left: 14px; display: grid; } .hxd small, .hxk small { color: #9aa6b5; font-size: 12px; } .hxd b { font-size: 22px; font-weight: 600; letter-spacing: -.3px; } .hxd.no b { color: #8d99a8; }
  .hx .hxk { position: absolute; transform: translate(-50%, -50%); text-align: center; background: #0b0f15e6; box-shadow: inset 0 0 0 1px #ffffff30; border-radius: 12px; padding: 6px 9px; line-height: 1.15; } .hxk small { display: block; font-size: 11px; } .hxk b { font-size: 17px; font-weight: 600; }
  .hx .hxm { position: absolute; width: 26px; height: 26px; margin: -13px 0 0 -13px; display: grid; place-items: center; border-radius: 50%; background: #18212c; box-shadow: inset 0 0 0 2px #5a6573; color: #8d99a8; } .hx .hxm.run { box-shadow: inset 0 0 0 2px #4ade80; color: #eef2f6; } .hxm ha-icon { --mdc-icon-size: 16px; display: flex; } .hxm::before { content: ''; position: absolute; inset: -9px -3px; }
  .hxc { position: absolute; right: 10px; box-sizing: border-box; display: flex; flex-direction: column; border-radius: 12px; padding: 10px 12px; background: #0d131bcc; box-shadow: inset 0 0 0 1px #ffffff1a; transition: box-shadow .3s; } .hxc.on { box-shadow: inset 0 0 0 1px var(--c); } .hxc.hxcrit { box-shadow: inset 0 0 0 1px #ff5a4f; }
  .hxn { display: flex; align-items: center; gap: 7px; font-weight: 600; } .hxn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hxn ha-icon { --mdc-icon-size: 20px; display: flex; flex: none; }
  .hx .hxb { font-size: 27px; font-weight: 600; line-height: 1.15; margin-top: 3px; letter-spacing: -.4px; white-space: nowrap; } .hxb u { margin-left: 2px; color: #9aa6b5; font-size: 14px; font-weight: 500; text-decoration: none; } .hxc:not(.on) .hxb { color: #8d99a8; }
  .hxs { display: flex; align-items: center; gap: 6px; margin: 2px 0 auto; font-size: 13px; color: #9aa6b5; white-space: nowrap; } .hxs span { overflow: hidden; text-overflow: ellipsis; } .hxs i { width: 9px; height: 9px; flex: none; border-radius: 50%; background: #8d99a8; } .hxc.on .hxs { color: #eef2f6; } .hxc.on .hxs i { background: #4ade80; } .hxc.hxcrit .hxs { color: #ff8b82; } .hxc.hxcrit .hxs i { background: #ff5a4f; }
  .hxc .hxq { display: flex; justify-content: space-between; gap: 6px; font-size: 12px; color: #9aa6b5; white-space: nowrap; } button.hxq, .hxv { position: relative; pointer-events: none; } button.hxq::after, .hxv::after { content: ""; position: absolute; inset: calc(-1px * var(--up, 4)) 0 calc(-1px * var(--down, 4)); pointer-events: auto; } button.hxq:disabled::after, .hxv:disabled::after { pointer-events: none; } .hxq > span { overflow: hidden; text-overflow: ellipsis; } .hxq em { flex: none; font-style: normal; color: #eef2f6; }
  .hxg { display: block; height: 6px; margin: 5px 0 4px; overflow: hidden; border-radius: 3px; background: #ffffff1c; } .hxg i { display: block; height: 100%; border-radius: 3px; background: var(--c); transition: width .4s; }
  .hxt { display: grid; grid-template-columns: repeat(var(--n, auto-fit), minmax(min(150px, 100% / var(--n, 1) - 1px), 1fr)); gap: 1px; margin: 0 0 16px; overflow: hidden; border-radius: 14px; background: #ffffff0d; } .hxt:empty { display: none; }
  .hxt .hxi { display: flex; align-items: center; gap: 9px; padding: 10px; box-shadow: 0 0 0 1px #ffffff14; } .hxi ha-icon { --mdc-icon-size: 26px; display: flex; flex: none; color: #c9d1dc; } .hxi > span:last-child { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; } .hxi small { color: #9aa6b5; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hxi b { font-size: 16px; font-weight: 600; } .hxi em { margin-left: 7px; font-style: normal; font-size: 12px; font-weight: 500; }
  .pn [style*="hyphens"] { hyphenate-limit-chars: 6 3 3; -webkit-hyphenate-limit-before: 3; -webkit-hyphenate-limit-after: 3; }
  .hxt.small .hxi { flex-direction: column; align-items: stretch; gap: 3px; }
  .hxt .hxi.hxwarn { box-shadow: inset 0 0 0 1.5px #ffcf5c; border-radius: 14px; } .hxt .hxi.hxcrit { box-shadow: inset 0 0 0 1.5px #ff5a4f; border-radius: 14px; }
  .hxd.hxwarn b, .hxd.no.hxwarn b, .hxq.hxwarn em, .hxv.hxwarn em, .hxi.hxwarn b, .hxi.hxwarn ha-icon, .hxc .hxb.hxwarn { color: #ffcf5c; } .hxd.hxcrit b, .hxd.no.hxcrit b, .hxq.hxcrit em, .hxv.hxcrit em, .hxi.hxcrit b, .hxi.hxcrit ha-icon, .hxc .hxb.hxcrit { color: #ff8b82; }
  .hx .hxm.hxwarn { box-shadow: inset 0 0 0 2px #ffcf5c; } .hx .hxm.hxcrit { box-shadow: inset 0 0 0 2px #ff5a4f; }
  /* Floor heating: the rooms on the pipe that feeds them */
  .hx.bare { overflow: visible; background: none; box-shadow: none; }
  .fh .hxo { stroke-width: 13; } .fh .hxp { stroke-width: 9; } .fh.top { pointer-events: none; } .fhl { fill: none; stroke-width: 3; } .fh.top .hxr { stroke-width: 1.8; }
  .hx .fhr { position: absolute; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; gap: 1px; border-radius: 12px; padding: 6px 8px; background: #18212c; box-shadow: inset 0 0 0 1px #ffffff1f; line-height: 1.3; }
  .fhn { display: flex; align-items: center; gap: 4px; font-size: 12.5px; font-weight: 600; letter-spacing: -.1px; white-space: nowrap; } .fhn > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; } .fhn b { font-size: 16px; font-weight: 600; letter-spacing: -.3px; } .fhr ha-icon { --mdc-icon-size: 16px; display: flex; flex: none; } .fhn ha-icon { color: #aab4c1; }
  .fhs { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 11.5px; color: #9aa6b5; white-space: nowrap; } .fhs span { min-width: 0; } .fhs em { font-style: normal; color: #d5dce5; } .fhs.say { justify-content: flex-start; } .fhs ha-icon { --mdc-icon-size: 14px; }
  .hx .fhr.on { background: #3a2a1a; box-shadow: none; } .fhr.on .fhn ha-icon { color: #ffb45c; } .fhr.on .fhs { color: #d3bfa8; } .fhr.on .fhs em { color: #fff; } .fhr.wait .fhs, .fhr.hxwarn .fhs.say, .fhr.w.hxwarn b { color: #ffcf5c; } .fhr.no b { color: #8d99a8; } .hx .fhr.w { background: #0d131b; } .fhr.w.hot .fhn ha-icon { color: #f2a04c; }
  .hx .fhr.hxwarn { box-shadow: inset 0 0 0 1.5px #ffcf5c; } .hx .fhr.hxcrit { box-shadow: inset 0 0 0 1.5px #ff5a4f; } .fhr.hxcrit .fhs.say, .fhr.w.hxcrit b { color: #ff8b82; } .fhr.hxcrit:not(.w) b { color: #8d99a8; }
  .small .fhn ha-icon { display: none; } .small .fhs:not(.say) { display: grid; gap: 0; }
  .hx .fhr.wide { padding: 6px 13px; } .wide .fhn { gap: 8px; font-size: 14.5px; } .wide .fhn b { font-size: 20px; } .wide .fhn ha-icon { --mdc-icon-size: 20px; } .wide .fhs { font-size: 12.5px; }
  /* A water softener: its columns, and the salt between them */
  .ws .hxo { stroke-width: 14; } .ws .hxp { stroke-width: 10; } .wsg { fill: #f2b45c; opacity: .35; } .wsg circle { animation: wsrise var(--s) var(--d) linear infinite; } @keyframes wsrise { from { transform: translateY(0); } to { transform: translateY(-90px); } }
  .hx .wsl { position: absolute; display: flex; align-items: center; gap: 8px; line-height: 1.2; } .wsl ha-icon { --mdc-icon-size: 28px; display: flex; flex: none; color: #c9d1dc; } .wsl span { display: grid; white-space: nowrap; } .wsl small { font-size: 12px; color: #9aa6b5; } .wsl b { font-size: 19px; font-weight: 600; } .wsl b u { margin-left: 3px; font-size: 13px; font-weight: 500; text-decoration: none; color: #9aa6b5; } .wsl.no b { color: #8d99a8; } .hx .wsl.r { text-align: right; }
  .hx .wsv { position: absolute; display: grid; grid-template-columns: minmax(0, 100%); align-content: start; justify-items: center; padding: 11px 5px 0; text-align: center; text-shadow: 0 1px 3px #000c; line-height: 1.2; } .wsv > * { max-width: 100%; white-space: nowrap; } .wsv strong { font-size: 13px; font-weight: 600; } .wsv b { margin-top: 8px; font-size: 22px; font-weight: 600; letter-spacing: -.4px; } .wsv b u { margin-left: 2px; font-size: 13px; font-weight: 500; text-decoration: none; } .wsv span { font-size: 11.5px; color: #dbe3ec; } .wsv span.e { margin-top: 10px; } .wsv span.y { margin-top: 14px; font-size: 12.5px; color: #ffc46b; } .wsv.no b { color: #aab4c1; } .wsv.salt b { margin-top: 3px; }
  .wsv.hxcrit span.s, .wsv.salt.hxcrit b { color: #ff9d95; } .wsv.hxwarn span.s, .wsv.salt.hxwarn b { color: #ffcf5c; }
  /* When things were on, and what was used each day */
  .dy { display: grid; gap: 5px; margin: 0 0 16px; padding: 12px 14px; border-radius: 14px; background: #ffffff0d; line-height: 1.3; font-variant-numeric: tabular-nums; } .dyh { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 3px; font-size: 14px; } .dyh small { font-size: 12px; color: #9aa6b5; white-space: nowrap; } .dyh small b { font-size: 14px; font-weight: 600; color: #eef2f6; } .dy .none { padding: 12px 0; text-align: center; font-size: 13px; color: #8d99a8; }
  .dyr { display: grid; grid-template-columns: minmax(84px, 27%) 1fr 46px; align-items: center; gap: 8px; font-size: 12.5px; color: #c9d1dc; white-space: nowrap; } .dyr > span { overflow: hidden; text-overflow: ellipsis; } .dyr > span:first-child { white-space: normal; overflow-wrap: anywhere; line-height: 1.2; } .dyr > span:last-child { text-align: right; color: #9aa6b5; } .dyr i { position: relative; height: 11px; border-radius: 4px; background: #ffffff12; overflow: hidden; } .dyr i s { position: absolute; top: 0; bottom: 0; background: var(--c); } .dyr.ax i { height: 14px; background: none; overflow: visible; } .dyr.ax s { bottom: auto; background: none; text-decoration: none; transform: translateX(-50%); font-size: 11px; font-style: normal; color: #8d99a8; }
  .dy { container-type: inline-size; } @container (max-width: 250px) { .dyp button:nth-last-child(even) span { visibility: hidden; } }
  .dyb { display: grid; grid-template-columns: auto 1fr; gap: 7px; margin-top: 5px; } .dyy { position: relative; display: grid; height: 116px; } .dyy span { font-size: 11px; color: #9aa6b5; white-space: nowrap; text-align: right; grid-area: 1 / 1; align-self: end; transform: translateY(50%); position: relative; } .dyp { position: relative; height: 116px; } .dyp hr { position: absolute; left: 0; right: 0; margin: 0; border: 0; border-top: 1px solid #ffffff1f; }
  .dyp > div { position: absolute; inset: 0; display: flex; gap: 4px; } .dyp button { flex: 1; min-width: 0; height: 100%; display: grid; align-content: end; justify-items: center; gap: 3px; padding: 0; border: 0; background: none; font: inherit; font-size: 10.5px; line-height: 14px; color: #8d99a8; cursor: pointer; -webkit-tap-highlight-color: transparent; } .dyp button i { display: block; width: 100%; border-radius: 4px 4px 0 0; background: var(--c); opacity: .6; } .dyp button span { height: 14px; white-space: nowrap; } .dyp button[aria-pressed="true"] { color: #eef2f6; } .dyp button[aria-pressed="true"] i { opacity: 1; }
  .sheet .wgrp.two { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0; padding: 6px 0; } .wgrp.two .lnopt { padding: 4px 12px; } .wgrp.two .lnopt .sn { display: none; } @media (max-width: 380px) { .wgrp.two .lnopt { padding: 4px 8px; gap: 6px; } } @media (max-width: 350px) { .wgrp.two .lnopt .wsi { display: none; } } .lnopt .wsi ~ span { flex: 1; min-width: 0; } .wgrp.two > .lnopt + .lnopt { border-top: 0; border-left: 1px solid #ffffff14; } .lnopt .wsi { --mdc-icon-size: 22px; flex: none; margin-right: 1px; color: #c9d1dc; }
  /* A UPS: how long its battery lasts, over the mains, the load and the battery */
  .hxa .upt { display: flex; align-items: center; gap: 14px; width: 100%; margin: 0 0 12px; padding: 13px 16px; border-radius: 14px; background: #ffffff0d; box-shadow: inset 0 0 0 1px #ffffff14; line-height: 1.3; } .upt ha-icon { --mdc-icon-size: 34px; display: flex; flex: none; color: #4cd07d; } .upt span { display: grid; min-width: 0; } .upt small { font-size: 13px; color: #9aa6b5; } .upt b { font-size: 32px; font-weight: 600; line-height: 1.1; letter-spacing: -.6px; font-variant-numeric: tabular-nums; } .upt b u { margin-left: 4px; font-size: 17px; font-weight: 500; text-decoration: none; color: #c9d1dc; } .upt em { margin-top: 2px; font-size: 13px; font-style: normal; color: #c9d1dc; }
  .hxa .upt.cut { background: #ff5a4f26; box-shadow: inset 0 0 0 1px #ff5a4f; } .upt.cut ha-icon { color: #ff5a4f; } .upt.no b, .upt.no ha-icon { color: #8d99a8; }
  .ups .hxo { stroke-width: 12; } .ups .hxp { stroke-width: 7; }
  .hx .upm { position: absolute; display: grid; justify-items: center; gap: 5px; transform: translateX(-50%); text-align: center; white-space: nowrap; } .upm i { display: grid; place-items: center; width: 54px; height: 54px; border-radius: 50%; background: #18212c; box-shadow: inset 0 0 0 2.5px var(--c); } .upm ha-icon { --mdc-icon-size: 30px; display: flex; } .upm span { display: grid; } .upm small { font-size: 12px; color: #9aa6b5; } .upm b { font-size: 16px; font-weight: 600; } .upm.cut b, .upm.cut ha-icon { color: #ff8b82; } .upm.no b, .upm.no ha-icon { color: #8d99a8; }
  .hx .upl { position: absolute; left: 12px; font-size: 12px; line-height: 1.25; color: #c9d1dc; } .upl b { display: block; font-weight: 600; }
  .hx .upb { position: absolute; display: grid; place-items: center; font-size: 19px; font-weight: 700; color: #fff; text-shadow: 0 0 3px #0b0f15, 0 0 3px #0b0f15, 0 1px 5px #0b0f15; } .upb.no { color: #8d99a8; }
  .upe { position: absolute; right: 10px; top: 10px; bottom: 10px; box-sizing: border-box; display: grid; align-content: space-between; border-radius: 12px; padding: 10px 12px; background: #0d131bcc; box-shadow: inset 0 0 0 1px var(--c); } .upe.no { box-shadow: inset 0 0 0 1px #ffffff1a; } .hx .upr { position: relative; width: 112px; height: 112px; margin: 0 auto; } .upr svg { width: 100%; height: 100%; } .upr circle { fill: none; stroke-width: 11; stroke-linecap: round; transition: stroke-dasharray .4s; } .upr span { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; } .upr b, .upr small { max-width: 68px; text-align: center; white-space: nowrap; } .upr b { font-size: 25px; font-weight: 600; line-height: 1.1; } .upr b u { margin-left: 2px; font-size: 14px; font-weight: 500; text-decoration: none; color: #9aa6b5; } .upr small { font-size: 11.5px; color: #9aa6b5; } .upe.no .upr b { color: #8d99a8; } .upe .hxq { display: flex; justify-content: space-between; gap: 6px; font-size: 12.5px; color: #9aa6b5; white-space: nowrap; }
  .upb.hxcrit, .upb.hxwarn { color: #fff; } .upm.hxwarn b, .upr.hxwarn b, .upt.hxwarn b { color: #ffcf5c; } .upm.hxcrit b, .upr.hxcrit b, .upt.hxcrit b { color: #ff8b82; }
  @media (prefers-reduced-motion: reduce) { .hxr, .wsg circle { animation: none; } }
  /* BWT: salt and water */
  .bwtx { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 22px; margin: 0 0 16px; padding: 14px 18px; border-radius: 20px; background: #ffffff08; }
  .bwtank { position: relative; flex: none; width: 84px; height: 118px; border-radius: 14px 14px 18px 18px; box-shadow: inset 0 0 0 2.5px #8d99a8; overflow: hidden; }
  .bwtank i { position: absolute; left: 5px; right: 5px; bottom: 5px; height: calc((100% - 10px) * var(--s, 0)); min-height: 3px; border-radius: 4px 4px 12px 12px; background: linear-gradient(#f4f7fa, #c3ccd7); transition: height .6s; }
  .bwtank.low i { background: linear-gradient(#ffe08a, #ffcf5c); } .bwtank.crit i { background: linear-gradient(#ffb4a8, #ff6b5c); }
  .bwtank span { position: absolute; inset: 0; display: grid; place-items: center; font: 700 21px var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; color: #eef2f6; text-shadow: 0 1px 3px #0009; } .bwtank.full span { color: #1b222c; text-shadow: none; }
    .bwsalt b { display: block; font-size: 30px; font-weight: 600; letter-spacing: -.02em; } .bwsalt small { display: block; color: #8d99a8; font-size: 13.5px; margin-top: 2px; } .bwsalt .low { color: #ffcf5c; }
  .bwh { display: flex; align-items: center; gap: 10px; margin-top: 14px; font-size: 14px; color: #c3ccd7; } .bwh b { font-size: 20px; color: #eef2f6; font-variant-numeric: tabular-nums; } .bwh .ar { color: #5cc8ff; font-size: 18px; }
  .bwcol { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; }
  .bwcol > div { padding: 12px 14px; border-radius: 18px; background: #ffffff0b; } .bwcol small { display: block; color: #8d99a8; font-size: 12.5px; } .bwcol b { display: block; font-size: 20px; font-weight: 600; margin: 4px 0 2px; font-variant-numeric: tabular-nums; }
  /* Sentio: the rooms */
  .sehero { display: flex; align-items: center; gap: 16px; margin: 0 0 16px; padding: 14px 18px; border-radius: 20px; background: #ffffff08; }
  .sehero ha-icon { --mdc-icon-size: 40px; display: flex; color: #f2b45c; } .sehero.cool ha-icon { color: #5cc8ff; } .sehero.stby ha-icon { color: #8d99a8; }
  .sehero b { display: block; font-size: 24px; font-weight: 600; } .sehero small { display: block; color: #8d99a8; font-size: 13.5px; margin-top: 2px; }
  .serooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; margin-bottom: 16px; }
  .seroom { display: grid; gap: 2px; padding: 11px 12px; border: 0; border-radius: 16px; background: #ffffff0b; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; min-width: 0; }
  .seroom small { color: #8d99a8; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .seroom b { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .seroom em { font-style: normal; color: #8d99a8; font-size: 12.5px; } .seroom.on { background: #f2b45c1f; box-shadow: inset 0 0 0 1.5px #f2b45c88; } .seroom.on em { color: #f2b45c; }
  .seroom.bad { box-shadow: inset 0 0 0 1.5px #ffcf5c; }
`;
