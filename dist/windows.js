// Windows a tap opens, put together in the YAML (windows: { <name>: { title, hero, status, blocks } }, an item opens one with
// tap: window, window: <name>; an appliance with window: <name>). The code only knows how to draw: a picture at the top (a
// hero - airflow, tank, timer, rooms), a status line, and generic blocks (tiles, levels, options, stepper, switches,
// buttons, list, settings, group, device). Every entity comes from the YAML; nothing is found by its name. Any hero or block
// takes visibility: and a control disabled_if:, both in Home Assistant's own condition syntax (as on its dashboards).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CHEV = '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>';
const arr = (v) => (v == null ? [] : [].concat(v));
// a picture, wherever an icon or image is set: an icon (mdi:x), an image (/local/x.png, https://...) or an entity - its picture
// (an image entity, a person, a media player's cover), else its own icon. Entities are filled in on every update (data-pe).
const isUrl = (v) => /^(\/|https?:\/\/|data:image\/)/.test(String(v));
const isEnt = (v) => /^[a-z_]+\.[a-z0-9_]+$/.test(String(v));
function pic(v, cls = '') {
  if (!v) return '';
  if (isUrl(v)) return `<img class="wpic ${cls}" src="${esc(v)}" alt="">`;
  if (/^brand:/.test(v)) return `<img class="wpic ${cls}" data-brand="${esc(v)}" alt="">`;
  if (/^tint:./.test(v)) return `<span class="wpic pic tint ${cls}" data-tint="${esc(String(v).slice(5))}"></span>`;
  if (isEnt(v)) return `<span class="wpe ${cls}" data-pe="${esc(v)}"></span>`;
  return `<ha-icon class="${cls}" icon="${esc(v)}"></ha-icon>`;
}
function fillPics(c, root) {
  for (const el of root.querySelectorAll('img[data-brand]')) c.card._brandImg(el);
  for (const el of root.querySelectorAll('[data-tint]')) c.card._tint(el);
  for (const el of root.querySelectorAll('[data-pe]')) { const s = c.st(el.dataset.pe), src = s?.attributes?.entity_picture, ic = s?.attributes?.icon, key = src || ic || '';
    if (el.dataset.k === key) continue; el.dataset.k = key;
    el.innerHTML = src ? `<img class="wpic" src="${esc(src)}" alt="">` : `<ha-icon icon="${esc(ic || c.card._ic('no_icon'))}"></ha-icon>`; }
}
const ent = (x) => (typeof x === 'string' ? { entity: x } : x && typeof x === 'object' ? x : null);

const CSS = `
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
  .wlist { margin-bottom: 16px; } .wlvl { margin: 0 0 16px; padding: 14px 8px 8px; border-radius: 20px; background: #ffffff08; } .wlvl .nilfan { border-top: 0; padding-top: 0; margin-top: 0; }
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

// parts the card adds of its own (the charger's, the car's): heroes, blocks, and badges - what a tab says beside its title
const BADGES = {};
export function registerParts({ heroes = {}, blocks = {}, badges = {} } = {}) { Object.assign(HEROES, heroes); Object.assign(BLOCKS, blocks); Object.assign(BADGES, badges); }

// ---------- the window ----------
// status, hero and blocks; or tabs: each its own status, hero and blocks under a title (and a badge: what it says beside it),
// only the chosen one built. opts.tab: the tab to open on (its key); opts.key: the address of a tab (default window:<name>:<key>)
export function openWindow(card, name, w, fallbackId, opts = {}) {
  if (!w) { console.warn(`house-view-card: no window called ${name}`); return fallbackId ? card._moreInfo(fallbackId) : undefined; }
  const root = card.shadowRoot; if (!root.querySelector('style[data-windows]')) { const st = document.createElement('style'); st.dataset.windows = ''; st.textContent = CSS; root.appendChild(st); }
  const tabs = arr(w.tabs).filter((t) => t && typeof t === 'object'), tkey = (t, i) => String(t.key ?? (t.car != null ? t.car : i));
  const keyOf = (k) => (opts.key ? opts.key(k) : tabs.length ? `window:${name}:${k}` : `window:${name}`);
  let cur = tabs.length ? (tabs.some((t, i) => tkey(t, i) === String(opts.tab)) ? String(opts.tab) : tkey(tabs[0], 0)) : null;
  const body = card._sheet(w.title || name, keyOf(cur)); body.parentElement.classList.add('pnx', ...arr(opts.cls));
  const t = body.parentElement.querySelector('h3 > span'); if (w.picture && t) { t.classList.add('wtt'); t.insertAdjacentHTML('afterbegin', `<span class="wtpic">${pic(w.picture)}</span>`); }
  const c = kit(card); const host = document.createElement('div'); host.className = 'pn'; body.appendChild(host);
  // signal: { entity, min, max, lost } - how well it is heard, as five bars in the title bar (a tab's own, else the window's); a tap
  // opens it. Its range in the YAML (default 0-5): its lowest one bar, its highest five; one bar in yellow; struck through in red when it is not heard at all
  // (lost, a binary sensor, on); greyed while unknown
  const sig = document.createElement('button'); sig.type = 'button'; sig.className = 'wsig'; sig.hidden = true;
  sig.innerHTML = `<svg viewBox="0 0 20 16" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<rect x="${i * 4.2}" y="${(16 - (i + 1) * 3.2).toFixed(1)}" width="3" height="${((i + 1) * 3.2).toFixed(1)}" rx="1"/>`).join('')}<path class="sl" d="M1.5 15 L18.5 1.5"/></svg>`;
  body.parentElement.querySelector('h3 .x')?.before(sig); let sigQ = null; sig.addEventListener('click', () => sigQ && card._moreInfo(sigQ.entity));
  const paintSig = (q) => { sigQ = q && (typeof q === 'string' ? { entity: q } : q); sig.hidden = !sigQ?.entity; if (sig.hidden) return; const v = c.num(sigQ.entity), lo = +(sigQ.min ?? 0), hi = +(sigQ.max ?? 5), n = Number.isFinite(v) ? 1 + Math.max(0, Math.min(4, Math.round(((v - lo) / (hi - lo || 1)) * 4))) : 0; /* heard at all is one bar: the lowest value is weak, not gone */
    sig.querySelectorAll('rect').forEach((r, i) => r.classList.toggle('on', i < n)); const lost = c.st(sigQ.lost)?.state === 'on'; // unavailable is HA not hearing the controller, not the device: unknown, not lost
    if (lost) sig.querySelectorAll('rect').forEach((r) => r.classList.remove('on')); sig.classList.toggle('lost', lost); sig.classList.toggle('low', !lost && Number.isFinite(v) && n <= 1); sig.classList.toggle('na', !lost && !Number.isFinite(v));
    const t = lost ? 'No signal' : Number.isFinite(v) ? `Signal ${c.nf(v, 0)} of ${hi}` : 'Signal unknown'; sig.title = t; sig.setAttribute('aria-label', t); };
  const fill = (into, x, list) => { // a status line, a hero, the blocks
    if (x.status != null) { const s = statusLine(c, into, x.status); if (s) list.push(s); }
    if (x.hero) { const H = HEROES[x.hero.type]; if (H) list.push(wrap(c, into, x.hero, (el) => H(c, el, x.hero, x))); else console.warn(`house-view-card: window ${name}: unknown hero ${x.hero.type}`); }
    for (const b of arr(x.blocks)) list.push(block(c, into, b, name));
  };
  const draws = []; fill(host, w, draws);
  let tdraws = [], paint = () => {}, openTab = null;
  if (tabs.length) {
    const bar = document.createElement('div'); bar.className = 'wtabs'; bar.setAttribute('role', 'tablist'); bar.hidden = tabs.length < 2;
    const pane = document.createElement('div'); pane.className = 'wtabp pn'; pane.setAttribute('role', 'tabpanel'); host.append(bar, pane);
    // filled in place, never rebuilt: HA updates the window many times a second, and a tap whose element is replaced under
    // the finger is lost
    const btns = tabs.map((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.k = tkey(x, i);
      b.innerHTML = '<i class="dot none"></i><span></span><small></small>'; b.children[1].textContent = x.title ?? ''; b.addEventListener('click', () => show(b.dataset.k)); bar.appendChild(b); return [x, b]; });
    paint = () => { for (const [x, b] of btns) { const on = b.dataset.k === cur; b.classList.toggle('cur', on); b.setAttribute('aria-selected', on);
      const [dot, val] = (x.badge && BADGES[x.badge]?.(c, x)) || ['none', '']; const d = `dot ${dot ?? 'none'}`.trim(); /* '' a grey dot, 'none' none */ if (b.children[0].className !== d) b.children[0].className = d; c.set(b.children[2], val || ''); } };
    const show = (k) => { cur = k; if (opts.key || tabs.length) { card._sheetKey = keyOf(k); card._navSoon(); } pane.classList.remove('in'); void pane.offsetWidth; pane.classList.add('in'); pane.innerHTML = ''; tdraws = [];
      const i = tabs.findIndex((x, j) => tkey(x, j) === k); fill(pane, tabs[i] || {}, tdraws); draw(); };
    openTab = () => show(cur);
  }
  const draw = () => { if (!body.isConnected && body.dataset.shown) return c.done(); body.dataset.shown = '1'; paint(); paintSig((tabs.length ? tabs[tabs.findIndex((x, j) => tkey(x, j) === cur)]?.signal : null) ?? w.signal); for (const d of [...draws, ...tdraws]) d && d(); fillPics(c, body.parentElement); };
  c.onChange(draw); card._sheetRenders.push(draw); if (openTab) openTab(); else draw();
}

// a hero or block in its own element, hidden while its visibility: conditions do not all hold
function wrap(c, host, cfg, make) {
  const el = document.createElement('div'); el.className = 'wb'; host.appendChild(el); const d = make(el) || (() => {});
  return () => { const vis = c.holds(cfg.visibility, true); el.hidden = !vis; if (vis) d(); };
}
function block(c, host, b, name) {
  const B = BLOCKS[b?.type]; if (!B) { console.warn(`house-view-card: window ${name}: unknown block ${b?.type}`); return null; }
  return wrap(c, host, b, (el) => {
    // collapse: true folds the block away under its title (closed), collapse: open shows it unfolded
    if (b.collapse && b.type !== 'settings') { const d = document.createElement('details'); d.className = 'c9adv'; d.open = b.collapse === 'open';
      d.innerHTML = `<summary class="cr">${pic(b.icon || c.card._ic('section'), 'cri')}<span class="crl">${esc(b.title || '')}</span><span class="crv"></span>${CHEV}</summary><div class="c9advb"></div>`;
      el.appendChild(d); return B(c, d.querySelector('.c9advb'), { ...b, title: b.type === 'group' ? null : b.title }, name); }
    if (b.title && b.type !== 'group' && b.type !== 'settings') el.insertAdjacentHTML('afterbegin', `<div class="wbh">${esc(b.title)}</div>`); return B(c, el, b, name); });
}

// what every part uses: states, numbers and values as HA shows them, conditions, labels
function kit(card) {
  const h = () => card._hass, L = () => h().locale?.language || [];
  // a time as HA is set to show it: 12 or 24 hours, else as its language does
  const hour12 = () => { const f = h().locale?.time_format; return f === '12' ? true : f === '24' ? false : undefined; };
  const st = (id) => (id ? h().states[id] : undefined);
  const num = (id) => { const v = parseFloat(st(id)?.state); return Number.isFinite(v) ? v : NaN; };
  const nf = (v, dg = 0) => (Number.isFinite(v) ? v.toLocaleString(L(), { maximumFractionDigits: dg, minimumFractionDigits: dg }) : '–');
  const on = (id) => st(id)?.state === 'on', ok = (id) => { const s = st(id)?.state; return s != null && !['unknown', 'unavailable', ''].includes(s); };
  const set = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  const fmt = (id) => card._fmtState(id);
  // a value split into its number and unit for a tile ("135,750 L" -> "135,750", "L")
  // precision: from the YAML wins over the entity's display precision in HA
  const val = (id, p) => { const s = st(id); if (!s) return ['–', '']; const u = s.attributes?.unit_of_measurement || '', n = parseFloat(s.state);
    if (p != null && Number.isFinite(n) && /^-?[\d.]+$/.test(s.state)) return [nf(n, +p), u];
    const t = fmt(id); return u && t.endsWith(u) ? [t.slice(0, -u.length).trim(), u] : [t, '']; };
  const ago = (iso) => { const t = Date.parse(iso); if (!Number.isFinite(t)) return '–'; const m = (Date.now() - t) / 60000;
    return m < 0 ? new Date(t).toLocaleTimeString(L(), { hour: '2-digit', minute: '2-digit' }) : m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 36 * 60 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(L(), { day: 'numeric', month: 'short' }); };
  // a timestamp sensor as "29 h ago"; anything else as HA shows it
  const show = (id) => (st(id)?.attributes?.device_class === 'timestamp' ? ago(st(id).state) : fmt(id));
  const label = (x) => x.label ?? st(x.entity)?.attributes?.friendly_name ?? x.entity;
  // conditions as Home Assistant's dashboards write them (visibility:, the conditional card): a list holds when every one does.
  // state (entity, state | state_not), numeric_state (entity, above, below), screen (media_query), user (users), location
  // (locations: the viewer's person in one of these zones), time (after, before, weekdays), zone (entity_id, zone), sun (after,
  // before, after_offset, before_offset), template (value_template, worked out by HA), and | or | not (conditions).
  // Without condition: (as the conditional card's older form) above/below is numeric_state, else state, and state defaults to on.
  const warned = new Set(), tmpl = new Map(); let redraw = null;
  const one = (q) => {
    if (!q || typeof q !== 'object') return false;
    const type = q.condition || (q.above != null || q.below != null ? 'numeric_state' : 'state'), id = q.entity ?? q.entity_id;
    switch (type) {
      case 'and': return arr(q.conditions).every(one);
      case 'or': return arr(q.conditions).some(one);
      case 'not': return !arr(q.conditions).some(one);
      case 'state': { const s = st(id); if (!s) return false; const want = q.state ?? (q.state_not == null && !q.condition ? 'on' : null);
        if (want != null && !arr(want).map(String).includes(s.state)) return false; if (q.state_not != null && arr(q.state_not).map(String).includes(s.state)) return false; return true; }
      case 'numeric_state': { const v = parseFloat(st(id)?.state); if (!Number.isFinite(v)) return false;
        const lim = (x) => (typeof x === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(x) ? parseFloat(st(x)?.state) : +x); // a limit may be another entity, as in HA
        if (q.above != null && !(v > lim(q.above))) return false; if (q.below != null && !(v < lim(q.below))) return false; return true; }
      case 'screen': return !!q.media_query && window.matchMedia(q.media_query).matches;
      case 'user': return arr(q.users).includes(h().user?.id);
      case 'location': { const me = Object.values(h().states).find((x) => x.entity_id.startsWith('person.') && x.attributes?.user_id === h().user?.id); if (!me) return false;
        const z = String(me.state).toLowerCase(), zn = String(h().states[`zone.${me.state}`]?.attributes?.friendly_name || '').toLowerCase();
        return arr(q.locations).some((l) => { const x = String(l).toLowerCase(); return x === z || (zn && x === zn); }); }
      case 'time': { const d = new Date(), mins = d.getHours() * 60 + d.getMinutes(), tm = (t) => { const [hh, mm] = String(t).split(':').map(Number); return hh * 60 + (mm || 0); };
        if (q.weekdays && !arr(q.weekdays).includes(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()])) return false;
        const a = q.after != null ? tm(q.after) : null, b = q.before != null ? tm(q.before) : null;
        if (a != null && b != null) return a <= b ? mins >= a && mins < b : mins >= a || mins < b; return (a == null || mins >= a) && (b == null || mins < b); }
      case 'zone': { // every entity in the zone: zone.home is 'home', another zone its name
        const z = q.zone, zs = z === 'zone.home' ? 'home' : h().states[z]?.attributes?.friendly_name; if (!zs) return false;
        return arr(q.entity_id ?? q.entity).every((e) => String(st(e)?.state).toLowerCase() === String(zs).toLowerCase()); }
      case 'sun': { // after / before sunrise or sunset, with after_offset / before_offset ("-01:00"); today's times from sun.sun
        const sun = h().states['sun.sun']?.attributes; if (!sun) return false;
        const today = (k) => { const t = Date.parse(sun[k === 'sunrise' ? 'next_rising' : 'next_setting']); if (!Number.isFinite(t)) return NaN; const d = new Date(t), n = new Date();
          return d.toDateString() === n.toDateString() ? t : t - 864e5; }; // already past today: tomorrow's, a day back (within minutes)
        const off = (o) => { if (!o) return 0; const m = String(o).match(/^(-)?(\d+):(\d+)(?::(\d+))?$/); return m ? (m[1] ? -1 : 1) * ((+m[2] * 60 + +m[3]) * 60 + +(m[4] || 0)) * 1000 : 0; };
        const now = Date.now(); if (q.after && !(now >= today(q.after) + off(q.after_offset))) return false; if (q.before && !(now < today(q.before) + off(q.before_offset))) return false; return true; }
      case 'template': { // HA works it out (as on its own dashboards) and tells again when it changes
        const tpl = q.value_template ?? q.template; if (!tpl) return false; let t = tmpl.get(tpl);
        if (!t) { t = { v: false }; tmpl.set(tpl, t); card._hass.connection?.subscribeMessage((r) => { const v = r?.result, b = v === true || /^(true|on|yes|1)$/i.test(String(v).trim()) || (typeof v === 'number' && v !== 0);
            if (b !== t.v) { t.v = b; redraw?.(); } }, { type: 'render_template', template: tpl, variables: { user: h().user?.name } }).then((u) => { t.unsub = u; }).catch((e) => console.warn('house-view-card: template condition', e)); }
        return t.v; }
      default: if (!warned.has(type)) { warned.add(type); console.warn(`house-view-card: the ${type} condition is not supported in windows`, q); } return false;
    }
  };
  const holds = (q, dflt) => (q == null ? dflt : arr(q).every(one));
  const done = () => { for (const t of tmpl.values()) t.unsub?.(); tmpl.clear(); };
  // shared: what the parts of one window keep together (the charger's: what was just chosen); redraw: every part again, now
  return { card, h, L, hour12, st, num, nf, on, ok, set, fmt, val, ago, show, label, holds, onChange: (f) => { redraw = f; }, redraw: () => redraw?.(), shared: {}, done };
}

// ---------- the status line: the first rule that holds, else the default ----------
function statusLine(c, host, rules) {
  const { card, set } = c, list = arr(rules), dflt = list.find((r) => r && r.default != null) || null, rs = list.filter((r) => r && (r.entity || r.conditions));
  const s = document.createElement('div'); s.className = 'pnst'; s.innerHTML = '<i></i><span></span>'; host.appendChild(s);
  const al = document.createElement('div'); al.className = 'pnal'; al.hidden = true; al.innerHTML = '<b></b><button type="button" class="pnbtn"></button>'; host.appendChild(al);
  const btn = al.querySelector('button'); let cur = null;
  // the rule's action: a tap turns its entity on (or presses it), a hold for what can't be undone
  // the tap comes through _hold, as a finger's or a mouse's click after it is swallowed there; the keyboard's comes as a click
  const tap = () => { if (!cur || cur.hold) return; const id = cur.tap, dom = id?.split('.')[0]; if (!id) return;
    card._svc(/button/.test(dom) ? dom : 'homeassistant', /button/.test(dom) ? 'press' : 'turn_on', { entity_id: id }); card._ok(btn); };
  btn.addEventListener('click', (e) => { if (e.detail === 0) tap(); });
  card._hold(btn, tap, () => { if (!cur?.hold) return; const id = cur.hold; card._svc(id.split('.')[0], /button/.test(id) ? 'press' : 'turn_on', { entity_id: id }); card._ok(btn); });
  const LV = { critical: 'bad', warning: 'att', ok: 'ok', info: '' };
  return () => {
    // a rule holds when its own entity does (state, state_not, above, below; on by default) and all its conditions: do
    const hit = (x) => (x.entity ? c.holds({ entity: x.entity, state: x.state, state_not: x.state_not, above: x.above, below: x.below }, false) : true) && c.holds(x.conditions, true);
    const line = (x) => [x.text, x.value && c.ok(x.value) ? c.fmt(x.value) : ''].filter(Boolean).join(c.st(x.value)?.attributes?.unit_of_measurement ? ' · ' : ': '); // "Alarm: …", "Drying · 1,820 W"
    // the first rule that holds, else the default; append: true rules add their words to it ("Running · winter mode")
    const r = rs.find((x) => !x.append && hit(x)) || null; cur = r;
    const adds = rs.filter((x) => x.append && hit(x)).map(line).filter(Boolean);
    const text = [r ? line(r) : dflt ? String(dflt.default) : '', ...adds].filter(Boolean).join(' · ');
    s.hidden = !text; s.className = 'pnst ' + (LV[r ? r.level || 'warning' : dflt?.level || 'ok'] ?? '');
    set(s.querySelector('span'), text);
    const act = r && (r.tap || r.hold) && r.action; al.hidden = !act; if (act) { set(al.querySelector('b'), text); set(btn, r.action); al.classList.toggle('pnoff', (r.level || 'warning') === 'info'); }
  };
}

// ---------- heroes ----------
const HEROES = {
  hvac(...a) { return HEROES.airflow(...a); }, // the same picture, by the name of what it shows
  // ventilation through the walls (Duka, Blauberg Vento, Lunos): an arrow through each wall where a unit sits, in or out as the mode says -
  // one in and one out, both in, both out, or turn about (heat recovery); the same unit in the middle as hvac
  wall(c, el, x) { return HEROES.airflow(c, el, { ...x, layout: 'wall' }); },
  // ventilation with heat recovery: outside -> to the rooms, from the rooms -> out, the heat kept in the middle; level: under it
  airflow(c, el, x) {
    const { card, num, nf, set } = c, wall = x.layout === 'wall', id = { out: x.outside, sup: x.supply, ext: x.extract, exh: x.exhaust, eff: x.efficiency ?? x.value, in: x.inside };
    const effLabel = () => { const l = x.efficiency_label ?? x.value_label; return l && isEnt(l) && c.st(l) ? c.fmt(l) : l || (wall ? '' : 'heat kept'); };
    const speeds = arr(x.speeds).map(ent).filter(Boolean), fans = arr(x.fans).map(ent).filter(Boolean).slice(0, 2);
    const fl = document.createElement('div'); fl.className = 'nilflow'; el.appendChild(fl);
    const house = x.house !== false; // the house drawn around the unit and the rooms: the wall between outside and in
    // a band with an arrowhead, from x0 to x1 at y: its tail round, its head pointed
    const band = (x0, x1, y, w = 6, hw = 11, hl = 20) => { const d = Math.sign(x1 - x0), h = x1 - d * hl; return `M${x0} ${y - w} H${h} V${y - hw} L${x1} ${y} L${h} ${y + hw} V${y + w} H${x0} A${w} ${w} 0 0 ${d > 0 ? 1 : 0} ${x0} ${y - w} Z`; };
    const FX = [124, 396], FY = 117; // the fans in the walls
    const wallSvg = () => `<path class="house" d="M124 222 V14 L260 -36 L396 14 V222 Z"/>
      ${fans.map((f, i) => { const o = i ? 1 : -1, xo = FX[i] + o * 54, xi = FX[i] - o * 50; // outside end, inside end
        // one arrow through each fan: in, out, or with a head at each end when it turns about (heat recovery)
        const both = `M${xo + (xi > xo ? 18 : -18)} ${FY - 6} H${xi - (xi > xo ? 18 : -18)} V${FY - 11} L${xi} ${FY} L${xi - (xi > xo ? 18 : -18)} ${FY + 11} V${FY + 6} H${xo + (xi > xo ? 18 : -18)} V${FY + 11} L${xo} ${FY} L${xo + (xi > xo ? 18 : -18)} ${FY - 11} Z`;
        return `<g class="wf" data-f="${i}"><path class="air win" d="${band(xo, xi, FY)}"/><path class="run win" d="M${xo} ${FY} H${xi + o * 22}"/>
          <path class="air wout" d="${band(xi, xo, FY)}"/><path class="run wout" d="M${xi} ${FY} H${xo - o * 22}"/><path class="air wbi" d="${both}"/>
          <g class="tp" data-k="fan${i}" role="button"><rect x="${FX[i] - 50}" y="40" width="100" height="34"/><text class="wdir" x="${FX[i]}" y="60" text-anchor="middle">${esc(f.name || '')}</text></g>
          <text class="l wrpm" x="${FX[i]}" y="184" text-anchor="middle"></text></g>`; }).join('')}`; // the words inside the house, clear of its walls
    // the icon and the readings over the unit are HTML laid over the drawing, not in it: Safari on an iPhone draws an icon in an
    // SVG foreignObject in the wrong place (outside the unit). They keep the drawing's units, scaled with it (--k)
    const VB = wall ? [44, -44, 432, 272] : house ? [0, -44, 520, 272] : [0, 12, 520, 210];
    const over = (cls, x0, y0, w, h, html) => `<div class="${cls}" style="left:${(x0 - VB[0]) / VB[2] * 100}%;top:${(y0 - VB[1]) / VB[3] * 100}%;width:${w}px;height:${h}px">${html}</div>`;
    fl.innerHTML = `<div class="nilsv"><svg viewBox="${VB.join(' ')}" role="img" aria-label="Air through the unit">
      ${wall ? wallSvg() : house ? '<path class="house" d="M172 222 V14 L344 -36 L508 14 V222 Z"/>' : ''}
      <defs><linearGradient id="nilIn" gradientUnits="userSpaceOnUse" x1="40" x2="480" y1="0" y2="0"><stop class="ga" offset="0"/><stop class="ga" offset=".38"/><stop class="gb" offset=".62"/><stop class="gb" offset="1"/></linearGradient>
        <linearGradient id="nilOut" gradientUnits="userSpaceOnUse" x1="480" x2="40" y1="0" y2="0"><stop class="gc" offset="0"/><stop class="gc" offset=".38"/><stop class="gd" offset=".62"/><stop class="gd" offset="1"/></linearGradient>
        <linearGradient id="nilByp" gradientUnits="userSpaceOnUse" x1="192" x2="328" y1="0" y2="0"><stop class="ga" offset="0"/><stop class="gb" offset="1"/></linearGradient></defs>
      ${wall ? '' : `<path class="air" d="M40 78 H466 V73 L486 84 L466 95 V90 H40 A6 6 0 0 1 40 78 Z" fill="url(#nilIn)" stroke="url(#nilIn)"/><path class="run" d="M40 84 H462"/>
      <path class="air" d="M480 144 H54 V139 L34 150 L54 161 V156 H480 A6 6 0 0 0 480 144 Z" fill="url(#nilOut)" stroke="url(#nilOut)"/><path class="run" d="M480 150 H58"/>`}
      <g class="ux" data-k="eff" role="button" aria-label="${esc(wall ? 'the unit' : x.efficiency_label || 'heat kept')}"><rect class="unit" x="192" y="26" width="136" height="184" rx="24"/>
      <path class="ring" pathLength="100" d="M260 26 H304 A24 24 0 0 1 328 50 V186 A24 24 0 0 1 304 210 H216 A24 24 0 0 1 192 186 V50 A24 24 0 0 1 216 26 Z"/>
      <g class="utx"><text class="eff" data-r=".eff" x="260" y="120" text-anchor="middle"></text><text class="effl" data-r=".effl" x="260" y="144" text-anchor="middle"></text>
      </g>
      <path class="thru" d="M192 84 H328" stroke="url(#nilByp)"/><path class="thru run" d="M192 84 H328"/></g>
      ${wall ? '' : `<g class="tp" data-k="out" role="button"><rect x="30" y="14" width="130" height="56"/><text class="l" x="40" y="34">Outside</text><text class="t tout" x="40" y="60"></text></g>
      <g class="tp" data-k="sup" role="button"><rect x="360" y="14" width="130" height="56"/><text class="l" x="480" y="34" text-anchor="end">To the rooms</text><text class="t tsup" x="480" y="60" text-anchor="end"></text></g>
      <g class="tp" data-k="ext" role="button"><rect x="360" y="166" width="130" height="52"/><text class="l" x="480" y="183" text-anchor="end">From the rooms</text><text class="t text" x="480" y="209" text-anchor="end"></text></g>
      <g class="tp" data-k="exh" role="button"><rect x="30" y="166" width="130" height="52"/><text class="l" x="40" y="183">Out</text><text class="t texh" x="40" y="209"></text></g>`}
    </svg>${over('mic', 236, 32, 48, 42, '<ha-icon></ha-icon>')}${over('uinfo', 198, 142, 124, 64, '<div class="urows"></div>')}</div>`;
    if (wall) fl.classList.add('wall');
    { const sv = fl.querySelector('.nilsv'); new ResizeObserver(() => sv.style.setProperty('--k', sv.clientWidth / VB[2])).observe(sv); }
    const modes = arr(x.modes).map(ent).filter(Boolean), readings = arr(x.readings).map(ent).filter(Boolean); let mode = null;
    fl.querySelectorAll('[data-k]').forEach((g) => g.addEventListener('click', () => { const f = /^fan(\d)$/.exec(g.dataset.k), k = f ? fans[+f[1]].rpm || x.direction || x.fan : g.dataset.k === 'eff' && mode ? mode.entity : id[g.dataset.k] || (g.dataset.k === 'eff' ? x.direction || x.fan : null); if (k) card._moreInfo(k); }));
    // which way the fans blow, by the mode's state: in, out, through (in at one and out at the other - drawn in on the left, as
    // which unit is which does not matter) or alternate (each turns about: an arrow with a head at each end; when, the unit does
    // not say)
    // a state may also have its own icon over the unit: directions: { heat_recovery: { flow: alternate, icon: mdi:heat-wave } }
    const DIRS = Object.fromEntries(Object.entries(x.directions || {}).map(([k, v]) => [k, typeof v === 'string' ? { flow: v } : v || {}]));
    const dirOf = () => DIRS[x.direction ? c.st(x.direction)?.state : null] || null;
    const lv = x.level ? levels(c, fl, { entity: x.level, label: x.level_label, speeds: wall ? [] : speeds, manual: x.level_manual }) : null;
    const drawWall = (moving) => {
      const how0 = dirOf()?.flow || x.default_direction || 'through', how = how0 === 'opposite' ? 'through' : how0, alt = how === 'alternate';
      const cin = Number.isFinite(num(id.out)) ? tempColor(num(id.out), x.temp_colors) : '#9aa5b3', cout = Number.isFinite(num(id.in)) ? tempColor(num(id.in), x.temp_colors) : '#9aa5b3';
      fans.forEach((f, i) => { const g = fl.querySelector(`.wf[data-f="${i}"]`); if (!g) return;
        const lit = alt || how === 'both' ? 'bi' : how === 'through' ? (i ? 'out' : 'in') : how; // through the house: in at the first, out at the second
        g.classList.toggle('in', lit === 'in'); g.classList.toggle('out', lit === 'out'); g.classList.toggle('bi', lit === 'bi');
        g.querySelector('.air.win').setAttribute('fill', cin); g.querySelector('.air.win').setAttribute('stroke', cin); g.querySelector('.air.wout').setAttribute('fill', cout); g.querySelector('.air.wout').setAttribute('stroke', cout);
        g.querySelector('.wbi').setAttribute('fill', cin); g.querySelector('.wbi').setAttribute('stroke', cin);
        set(g.querySelector('.wrpm'), f.rpm && c.ok(f.rpm) ? c.fmt(f.rpm) : ''); }); };
    return () => {
      const t = (k) => (Number.isFinite(num(id[k])) ? `${nf(num(id[k]), 1)}°` : '–');
      // each end of each stream in the colour of its own temperature (cold blue, mild grey, warm amber): the picture says what the
      // air really is - cold air into the house while it defrosts or bypasses in winter, warm air in on a summer day
      if (!wall) { for (const [cls, k] of [['ga', 'out'], ['gb', 'sup'], ['gc', 'ext'], ['gd', 'exh']]) { const col = tempColor(num(id[k]), x.temp_colors);
        fl.querySelectorAll('.' + cls).forEach((e) => e.setAttribute('stop-color', col)); }
      set(fl.querySelector('.tout'), t('out')); set(fl.querySelector('.tsup'), t('sup')); set(fl.querySelector('.text'), t('ext')); set(fl.querySelector('.texh'), t('exh')); }
      // a mode that makes the efficiency meaningless (defrosting, bypass) takes its place, every mode shown alike: its icon and
      // name, then why - its value against the limit it crossed (71 % > 61 %) - and for how long; otherwise the efficiency and
      // the readings (humidity, CO2), each a small icon and its value
      // a mode holds while its entity has its state (default on), or is above / below a number (a counter that runs while it lasts)
      const on = (m) => (m.above != null || m.below != null ? c.holds({ condition: 'numeric_state', entity_id: m.entity, above: m.above, below: m.below }, false) : c.holds({ entity: m.entity, state: m.state ?? 'on' }, false));
      mode = modes.find((m) => on(m) && c.holds(m.conditions, true)) || null;
      fl.classList.toggle('mode', !!mode); fl.classList.toggle('bypass', !!mode?.bypass); if (mode) fl.classList.remove('named');
      const mi = fl.querySelector('.mic ha-icon'), ico = mode ? mode.icon || c.card._ic('mode') : x.icon === false ? '' : (wall && dirOf()?.icon) || x.icon || (wall ? c.card._ic('ventilation') : id.eff ? c.card._ic('heat_recovery') : '');
      fl.classList.toggle('hasic', !!ico); if (mi.getAttribute('icon') !== ico) mi.setAttribute('icon', ico);
      const T = (k) => fl.querySelector(`[data-r="${k}"]`), put = (k, text, y) => { const t = T(k); set(t, text); t.setAttribute('y', y); t.style.fontSize = ''; };
      const v = (e, p) => c.val(e, p).join(' ').trim(), lim = (l, p, u) => { if (l == null) return ''; if (!(typeof l === 'string' && c.st(l))) return String(l); const [n, lu] = c.val(l, p); return lu && lu !== u ? `${n} ${lu}` : String(n); };
      const rows = [];
      if (mode) {
        // how long: a counter in minutes or a timestamp (since:), else since the mode's entity turned on
        // since: an entity that only turns on and off counts from its last change (a humidity flag: since it went over, or back under)
        const sv = mode.since && c.st(mode.since), sn = parseFloat(sv?.state), since = sv && !Number.isFinite(sn) ? (Number.isFinite(Date.parse(sv.state)) ? Date.parse(sv.state) : Date.parse(sv.last_changed)) : Date.parse(c.st(mode.entity)?.last_changed);
        const m = sv && Number.isFinite(sn) ? Math.round(sn * ({ h: 60, s: 1 / 60 }[sv.attributes?.unit_of_measurement] || 1)) : Number.isFinite(since) ? Math.max(0, Math.round((Date.now() - since) / 60000)) : NaN;

        // the heat is still kept unless the fresh air goes past the exchanger (bypass, defrost): then the number means nothing
        // how long is left: remaining: (minutes, or the time it ends), or duration: (minutes in all, an entity or a number) minus
        // what has run; without them, how long it has run
        const mins = (e) => { const x = c.st(e), n = parseFloat(x?.state); if (!x) return Number.isFinite(+e) ? +e : NaN; if (!Number.isFinite(n) || /T|:/.test(x.state)) { const t = Date.parse(x.state); return Number.isFinite(t) ? (t - Date.now()) / 60000 : NaN; }
          return n * ({ h: 60, s: 1 / 60 }[x.attributes?.unit_of_measurement] || 1); };
        // with after_limit: true the time runs from when the value is back on the right side of its limit (a boost that goes on a
        // set time after the humidity falls below it); until then it says so
        const over = mode.value && mode.limit != null && (() => { const a = parseFloat(c.st(mode.value)?.state), b = typeof mode.limit === 'string' && c.st(mode.limit) ? parseFloat(c.st(mode.limit).state) : +mode.limit; return (mode.compare || '>') === '<' ? a < b : a > b; })();
        const waits = mode.after_limit && over;
        // the value against its limit, with the sign as it really stands now (71 % > 60, then 57 % < 60 while it runs on)
        if (mode.value) { const sign = mode.limit == null ? '' : over ? mode.compare || '>' : (mode.compare || '>') === '<' ? '>' : '<';
          rows.unshift([mode.value_icon || c.card._ic('value'), v(mode.value, mode.precision), mode.limit != null ? `${sign} ${lim(mode.limit, mode.precision, c.val(mode.value, mode.precision)[1])}` : '']); }
        // duration: how long it runs; max: the longest it may (it stops earlier by itself - a defrost, a humidity timeout)
        const isMax = mode.duration == null && mode.max != null, total = mode.duration != null ? mins(mode.duration) : isMax ? mins(mode.max) : NaN, left = waits ? NaN : mode.remaining ? mins(mode.remaining) : Number.isFinite(total) && Number.isFinite(m) ? total - m : NaN;
        const dur = (n) => (n < 60 ? `${Math.max(1, Math.round(n))} min` : n < 24 * 60 ? `${Math.floor(n / 60)} h ${Math.round(n % 60)} min` : `${Math.round(n / 1440)} days`);
        // the time: how long it has run, and of how long when that is known (33 / 55 min); while it waits for the value to come
        // back under its limit: how long so far, then its set time. The amber outline is the time still to go: whole while it
        // waits, its head going round clockwise to the top as it runs out
        const ran = Number.isFinite(total) && Number.isFinite(left) ? total - left : m, ring = fl.querySelector('.ring');
        const frac = Number.isFinite(total) && total > 0 && Number.isFinite(ran) && !waits ? Math.max(0, Math.min(1, ran / total)) : null;
        const togo = frac != null ? 1 - frac : waits && Number.isFinite(total) ? 1 : null;
        fl.classList.toggle('ringed', togo != null && togo > 0.005); if (togo != null) { ring.setAttribute('stroke-dasharray', `${(togo * 100).toFixed(1)} 100`); ring.setAttribute('stroke-dashoffset', ((togo - 1) * 100).toFixed(1)); }
        const n = (x) => Math.max(0, Math.round(x)), unit = (x) => (x >= 120 ? `${Math.round(x / 60)} h` : `${n(x)} min`);
        if (mode.remaining && Number.isFinite(left)) rows.push([c.card._ic('time_left'), `${unit(left)} left`, '']); // the time left, when the device says it, is exact; a max is only a bound
        else if (frac != null && isMax) rows.push([c.card._ic('time_run'), unit(ran), `· max ${total >= 120 ? unit(total) : n(total)}`]);
        else if (frac != null) rows.push([c.card._ic('time_run'), total >= 120 ? `${unit(ran)} / ${unit(total)}` : `${n(ran)} / ${n(total)} min`, '']);
        else if (waits) rows.push([c.card._ic('time_run'), Number.isFinite(m) ? unit(m) : '', Number.isFinite(total) ? `+${unit(total)}` : '']); // so far, and its set time after
        else if (Number.isFinite(left)) rows.push([c.card._ic('time_left'), `${unit(left)} left`, '']);
        else if (Number.isFinite(m)) rows.push([c.card._ic('time_run'), unit(m), '']);
        const keep = id.eff && !mode.bypass; fl.classList.toggle('keep', !!keep);
        if (keep) { put('.effl', mode.label || c.label(mode), 94); put('.eff', v(id.eff, x.efficiency_precision ?? x.value_precision), 128); } // the heat is still kept: the number stays where it always is, the mode's name over it
        else { put('.eff', mode.label || c.label(mode), 128); put('.effl', mode.detail || '', 94); }
        const t = T(keep ? '.effl' : '.eff'), w = t.getComputedTextLength?.() || 0; if (w > 126) t.style.fontSize = `${Math.max(8, parseFloat(getComputedStyle(t).fontSize) * 126 / w)}px`; // a long word fits in the unit
      } else { fl.classList.remove('keep');
        for (const r of readings.slice(0, 2)) rows.push([r.icon || c.card._ic('reading'), v(r.entity, r.precision), r.label || '']);
        const named = wall && !id.eff; fl.classList.toggle('named', named); // no number: its state's name is the big line (Heat recovery)
        // the name fits the unit: measured with the font itself, as the drawing may not be laid out yet (a window still opening)
        if (named) { put('.eff', effLabel(), 128); put('.effl', '', 94); const t = T('.eff'); t.style.fontSize = '';
          const cs = getComputedStyle(t), cx = (HEROES._cx ||= document.createElement('canvas').getContext('2d')), px = parseFloat(cs.fontSize) || 21;
          cx.font = `${cs.fontWeight || 600} ${px}px ${cs.fontFamily || 'sans-serif'}`; const w = cx.measureText(t.textContent).width; if (w > 124) t.style.fontSize = `${Math.max(8, px * 124 / w)}px`; }
        else { put('.effl', id.eff ? effLabel() : '', 94); put('.eff', id.eff ? v(id.eff, x.efficiency_precision ?? x.value_precision) : '', 128); }
      }
      const ur = fl.querySelector('.urows'), key = JSON.stringify(rows);
      if (ur.dataset.k !== key) { ur.dataset.k = key; ur.style.fontSize = ''; ur.innerHTML = rows.map(([i, a, b]) => `<div class="ur"><ha-icon icon="${esc(i)}"></ha-icon><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</div>`).join('');
        // each row fits the unit: smaller, down to 10 px (the icon keeps its size, so step by step); still too long, its grey
        // part (a limit) goes on a line of its own; and the rows together smaller still if they are too tall
        const W = 122, shrink = (r) => { for (let f = 13, k = 0; k < 6 && r.scrollWidth > W && f > 10; k++) { f = Math.max(10, f * W / r.scrollWidth - 0.2); r.style.fontSize = `${f}px`; } };
        for (const r of ur.children) { shrink(r); if (r.scrollWidth > W && r.querySelector('span')) { r.classList.add('two'); r.style.fontSize = ''; shrink(r); } }
        for (let f = 13, k = 0; k < 4 && ur.scrollHeight > ur.clientHeight + 0.5; k++) { f -= 1; ur.style.fontSize = `${f}px`; } }
      const sp = Math.max(0, ...speeds.map((s) => num(s.entity)).filter(Number.isFinite)), moving = !c.holds(x.stopped_if, false) && (speeds.length ? sp > 0 : true);
      fl.classList.toggle('off', !moving); fl.style.setProperty('--sp', `${Math.max(0.8, Math.min(6, 120 / (sp || 20)))}s`);
      if (wall) { fl.style.setProperty('--fs', `${Math.max(0.4, Math.min(3, 1200 / (sp || 600)))}s`); drawWall(moving); }
      lv?.(moving);
    };
  },
  // a fill level (salt, water, pellets): the tank with its percentage, a line under the heading, and from -> to
  tank(c, el, x) {
    const { card, num, nf, set } = c, low = Number.isFinite(+x.low) ? +x.low : 20;
    el.innerHTML = `<div class="bwtx wtank"><div class="bwtank" role="img"><i></i><span></span></div><div class="bwsalt"><b></b><small class="sd"></small>${x.from || x.to ? `<div class="bwh"><span>${esc(x.from_to_label || '')}</span><b class="hi"></b><span class="ar">→</span><b class="ho"></b></div>` : ''}</div></div>`;
    el.querySelector('.bwtank').addEventListener('click', () => x.entity && card._moreInfo(x.entity));
    return () => {
      const v = num(x.entity), tank = el.querySelector('.bwtank'), isLow = v < low;
      tank.style.setProperty('--s', Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 0); tank.classList.toggle('low', isLow); tank.classList.toggle('crit', v < low / 2); tank.classList.toggle('full', v >= 55);
      set(tank.querySelector('span'), Number.isFinite(v) ? `${nf(v)}%` : '–'); tank.setAttribute('aria-label', `${x.label || ''} ${c.fmt(x.entity)}`.trim());
      const b = el.querySelector('.bwsalt b'); set(b, isLow ? x.low_text || x.label || '' : x.label || ''); b.classList.toggle('low', isLow);
      set(el.querySelector('.sd'), x.detail ? [x.detail_label, c.show(x.detail)].filter(Boolean).join(' ') : '');
      if (x.from) set(el.querySelector('.hi'), c.fmt(x.from)); if (x.to) set(el.querySelector('.ho'), c.fmt(x.to));
    };
  },
  // a machine's program: its door with the time left, the phase and where in the program it is, start / pause / stop
  timer(c, el, x) {
    const { card, st, on, set, num } = c, S = { run: arr(x.running ?? 'run').map(String), pause: arr(x.paused ?? 'pause').map(String) };
    const C = { start: 'run', pause: 'pause', stop: 'stop', ...(x.commands || {}) }, PH = arr(x.phases).filter((p) => p && p.name);
    const hm = (t) => new Date(t).toLocaleTimeString(c.L(), { hour: '2-digit', minute: '2-digit', hour12: c.hour12() });
    const opt = (eid, v) => { try { const f = c.h().formatEntityState?.(st(eid), v); if (f && f !== v) return f; } catch (e) { /* older HA */ } return String(v).replace(/_/g, ' ').replace(/^./, (y) => y.toUpperCase()); };
    el.innerHTML = '<div class="lnhero"><div class="lndoor" role="img"><div class="lt"></div></div><div class="lninfo"><b></b><small></small><div class="lnph"></div></div></div><div class="lnbtns"></div><div class="lnhint"></div>';
    const hero = el.querySelector('.lnhero'), btns = el.querySelector('.lnbtns'), hint = el.querySelector('.lnhint');
    hero.querySelector('.lndoor').addEventListener('click', () => (x.end || x.state) && card._moreInfo(x.end || x.state));
    // command: a select whose options start, pause and stop it; or buttons: { start, pause, stop, resume } (resume: default start)
    const B = x.buttons && typeof x.buttons === 'object' ? x.buttons : null, cdom = x.command?.split('.')[0];
    const send = (o) => { if (B) { const id = o === C.start ? B.start : o === C.pause ? B.pause : o === C.stop ? B.stop : o === 'resume' ? B.resume || B.start : null; if (id) card._svc('button', 'press', { entity_id: id }); }
      else card._svc(cdom, 'select_option', { entity_id: x.command, option: o }); };
    const canCmd = !!(x.command || B);
    if (canCmd) {
      btns.innerHTML = `<button type="button" class="qs go"><ha-icon icon="${c.card._ic('start')}"></ha-icon><span><b></b></span></button><button type="button" class="qs stop"><ha-icon icon="${c.card._ic('stop')}"></ha-icon><span><b>Stop</b><small>Hold to stop</small></span></button>`;
      const go = btns.querySelector('.go'), stop = btns.querySelector('.stop');
      go.addEventListener('click', () => { const m = st(x.state)?.state; send(S.run.includes(m) ? C.pause : S.pause.includes(m) && B ? 'resume' : C.start); card._ok(go); });
      card._hold(stop, () => card._ok(stop), () => { send(C.stop); card._ok(stop); });
    }
    const doneH = Number.isFinite(+x.done_hours) ? +x.done_hours : 3;
    return () => {
      const m = st(x.state)?.state, job = st(x.phase)?.state, fin = Date.parse(st(x.end)?.state), now = Date.now(), left = Number.isFinite(fin) ? Math.round((fin - now) / 60000) : NaN;
      const down = !st(x.state) || m === 'unavailable', run = S.run.includes(m), pause = S.pause.includes(m), after = on(x.finishing);
      const done = !run && !pause && !down && Number.isFinite(fin) && fin <= now && now - fin < doneH * 3600000;
      const jobTxt = job && c.ok(x.phase) && job !== 'none' ? opt(x.phase, job) : '', remote = x.remote ? on(x.remote) : true;
      hero.className = 'lnhero' + (run ? ' run' : pause ? ' pause' : after ? ' att' : done ? ' done' : '');
      const lt = hero.querySelector('.lt'), dur = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${Math.max(0, left)} min`;
      const key = run || pause ? `t|${dur}|${pause}` : done || after ? 'done' : down ? 'down' : 'off';
      if (lt.dataset.k !== key) { lt.dataset.k = key; lt.innerHTML = run || pause ? `<b>${esc(Number.isFinite(left) && left > 0 ? dur : '–')}</b><small>${pause ? 'paused' : 'left'}</small>`
        : `${done || after || down || !x.picture ? `<ha-icon icon="${c.card._ic(done || after ? 'machine_done' : down ? 'offline' : 'machine_off')}"></ha-icon>` : pic(x.picture, 'door')}<small>${done || after ? 'Done' : down ? 'Unavailable' : 'Off'}</small>`; }
      const cur = PH.findIndex((p) => arr(p.states).map(String).includes(job));
      set(hero.querySelector('.lninfo b'), run || pause ? jobTxt || (pause ? 'Paused' : 'Running') : after ? c.label({ entity: x.finishing, label: x.finishing_label }) : done ? 'Done' : down ? 'Unavailable' : 'Off');
      set(hero.querySelector('.lninfo > small'), (run || pause) && Number.isFinite(fin) && left > 0 ? `Ready at ${hm(fin)}` : done ? `Finished at ${hm(fin)}` : !after && Number.isFinite(fin) && !down ? `Last run finished ${c.ago(new Date(fin).toISOString())}` : '');
      const ph = hero.querySelector('.lnph'), pk = run || pause ? `${cur}|${job}` : '';
      if (ph.dataset.k !== pk) { ph.dataset.k = pk; ph.innerHTML = run || pause ? PH.map((p, i) => `<div class="${i < cur ? 'past' : i === cur ? 'now' : ''}"><i></i>${esc(p.name)}</div>`).join('') : ''; }
      if (canCmd) { const go = btns.querySelector('.go'), stop = btns.querySelector('.stop'); go.querySelector('ha-icon').setAttribute('icon', c.card._ic(run ? 'pause' : 'start'));
        set(go.querySelector('b'), run ? 'Pause' : pause ? 'Continue' : 'Start'); go.disabled = down || !remote; stop.disabled = down || !remote || !(run || pause); }
      set(hint, down || remote || !canCmd ? '' : x.remote_off_text || 'Remote control is off on the machine. Turn it on there to start, pause or change it from here.');
    };
  },
  // a room's climate on a dial, as Home Assistant's own: what it is set to large, with − / + under it (a climate entity: entity),
  // whether it heats - the ring lit (heating: { entity, is }, else the climate's hvac_action) - or is held back by the floor
  // (limited: { entity, is }); the air and floor temperatures in it, humidity (judged indoors against comfort:, default 40-60 %,
  // with the dew point) and CO2 (against co2_high / co2_very_high) by it, each on its scale. Without a climate entity (a sensor
  // outside, a shed) the temperature it measures is the large one, and nothing is set
  // a motion sensor: occupied (or motion) or clear, and for how long; under it each of its sensors - the IR, the mmWave - lit while
  // it sees someone, else when it last did. occupancy: the one that covers them all; sensors: [{ entity, label }]
  presence(c, el, x) {
    const { card, st, on, set } = c, sensors = arr(x.sensors).map(ent).filter(Boolean), main = x.occupancy || sensors[0]?.entity, ss = sensors.map((s) => s.entity);
    const w = document.createElement('div'); w.className = 'pres'; el.appendChild(w);
    w.innerHTML = `<div class="prs"><span class="pri">${pic(x.icon || card._ic('motion'))}</span><div><b></b><small></small></div></div>
      <div class="prsn">${sensors.map((s, i) => `<button type="button" class="prc" data-i="${i}"><i></i><span></span><small></small></button>`).join('')}</div>`;
    w.querySelector('.prs').addEventListener('click', () => main && card._moreInfo(main));
    w.querySelectorAll('.prc').forEach((b) => b.addEventListener('click', () => card._moreInfo(sensors[+b.dataset.i].entity)));
    const dur = (ms) => { const m = Math.floor(ms / 60000); return m < 1 ? 'less than a minute' : m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim() : `${Math.floor(m / 1440)} days`; };
    const since = (id) => Date.parse(st(id)?.last_changed), down = (id) => !st(id) || ['unavailable', 'unknown'].includes(st(id).state);
    let tm = 0;
    return () => {
      // without an occupancy of its own: occupied while any sensor sees someone - since the first of those that does, else since
      // the last one stopped
      const own = !!x.occupancy, up = own ? [] : ss.filter((id) => !down(id)), off = own ? down(main) : !up.length, yes = !off && (own ? on(main) : up.some(on));
      const t = own ? since(main) : yes ? Math.min(...up.filter(on).map(since)) : Math.max(...up.map(since));
      w.classList.toggle('on', yes); w.classList.toggle('off', off);
      set(w.querySelector('.prs b'), off ? 'Offline' : yes ? 'Occupied' : 'Clear');
      set(w.querySelector('.prs small'), off ? 'The sensor doesn\'t answer' : Number.isFinite(t) ? `${yes ? 'For' : 'Clear for'} ${dur(Date.now() - t)}` : '');
      w.querySelectorAll('.prc').forEach((b) => { const s = sensors[+b.dataset.i], d = down(s.entity), o = !d && on(s.entity), ts = since(s.entity);
        b.classList.toggle('on', o); b.classList.toggle('off', d); set(b.querySelector('span'), s.label ?? c.label(s));
        set(b.querySelector('small'), d ? 'Offline' : o ? 'Sees someone' : Number.isFinite(ts) ? `Seen ${c.ago(st(s.entity).last_changed)}` : '–'); });
      // the minutes count on while the window is open: once more when the next one is up
      clearTimeout(tm); if (Number.isFinite(t) && w.isConnected) tm = setTimeout(() => w.isConnected && c.redraw(), 60000 - ((Date.now() - t) % 60000) + 50);
    };
  },
  thermostat(c, el, x) {
    const { card, st, num, nf, set } = c, cl = typeof x.entity === 'string' && x.entity.startsWith('climate.') ? x.entity : null, tid = x.temperature || null;
    el.innerHTML = `<div class="thero"><div class="talert"></div><div class="tin"><div class="tdial"><svg viewBox="0 0 200 200" aria-hidden="true"><path class="tk"/><path class="tf"/><circle class="tcur" r="3.2"/><circle class="tknob" r="9"/></svg>
        <div class="tmid"><small class="tst"></small><div class="tbig"><span class="ti">–</span><span class="tu"><small class="tun"></small><small class="tdec"></small></span></div><div class="tsub"></div></div>
        ${cl ? '<div class="tset"><button type="button" class="tstep" data-d="-1" aria-label="Lower">−</button><button type="button" class="tstep" data-d="1" aria-label="Higher">+</button></div>' : ''}</div>
      <div class="tq"></div></div></div>`;
    const A0 = 135, SW = 270, R = 86, P = (a) => [100 + R * Math.cos((a * Math.PI) / 180), 100 + R * Math.sin((a * Math.PI) / 180)];
    const arc = (a, b) => { if (b - a < 0.01) return ''; const [x0, y0] = P(a), [x1, y1] = P(b); return `M${x0.toFixed(2)},${y0.toFixed(2)}A${R},${R} 0 ${b - a > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`; };
    el.querySelector('.tk').setAttribute('d', arc(A0, A0 + SW));
    el.querySelector('.tmid').addEventListener('click', () => card._moreInfo(cl || tid));
    // in the dial: the air (a climate's own temperature, or temperature:) and the floor, with their icons
    const sub = el.querySelector('.tsub'), air = cl ? tid || null : null, mk = (ic, id) => { const e = document.createElement('span'); e.innerHTML = `<ha-icon icon="${ic}"></ha-icon><b></b>`; if (id) e.addEventListener('click', (ev) => { ev.stopPropagation(); card._moreInfo(id); }); sub.appendChild(e); return e; };
    const sAir = cl ? mk(card._ic('air_temperature'), air || cl) : null, sFlr = x.floor ? mk(card._ic('floor_temperature'), x.floor) : null;
    // by it: humidity and CO2, each with its scale
    const Q = [['humidity', card._ic('humidity'), 'Humidity'], ['co2', card._ic('co2'), 'CO₂']].filter(([k]) => x[k]), q = el.querySelector('.tq'), qi = {}; q.style.setProperty('--n', Q.length);
    for (const [k, ic, label] of Q) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tqi'; b.setAttribute('aria-label', label);
      b.innerHTML = `<ha-icon icon="${ic}"></ha-icon><b>–</b><span class="x"></span><span class="bar"></span>`; b.addEventListener('click', () => card._moreInfo(x[k])); q.appendChild(b); qi[k] = b; }
    const [cLo, cHi] = arr(x.comfort).length === 2 ? arr(x.comfort).map(Number) : [40, 60], coHi = x.co2_high ?? 1000, coVh = x.co2_very_high ?? 1400;
    const bar = (b, lo, hi, v, zones) => { const e = b.querySelector('.bar'), at = (w) => `${(100 * (Math.max(lo, Math.min(hi, w)) - lo)) / (hi - lo)}%`; e.style.visibility = Number.isFinite(v) ? '' : 'hidden'; if (!Number.isFinite(v)) return;
      const z = zones.map(([a, z2, col]) => `<i style="left:${at(a)};width:calc(${at(z2)} - ${at(a)});background:${col}"></i>`).join(''); if (e.dataset.z !== z) { e.innerHTML = z + '<i class="mk"></i>'; e.dataset.z = z; } e.querySelector('.mk').style.left = at(v); };
    let pend = null; // a target just set shows at once, until HA has it
    const tgt = () => { const a = st(cl)?.attributes || {}, v = +a.temperature; if (pend && (Math.abs(v - pend.v) < 1e-6 || Date.now() - pend.t > 15000)) pend = null; return pend ? pend.v : v; };
    el.querySelectorAll('.tstep').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const s = st(cl); if (!s || s.state === 'unavailable') return; const a = s.attributes, step = +a.target_temp_step || (a.temperature_unit === '°F' ? 1 : 0.5);
      const t = tgt(); if (!Number.isFinite(t)) return; const v = Math.max(+a.min_temp || 7, Math.min(+a.max_temp || 35, Math.round((t + step * +b.dataset.d) / step) * step));
      pend = { v, t: Date.now() }; card._svc('climate', 'set_temperature', { entity_id: cl, temperature: v }); card._ok?.(b); c.redraw(); }));
    const is = (w, dflt) => { if (!w) return dflt; const s = typeof w === 'string' ? { entity: w } : w, v = st(s.entity)?.state; return v != null && arr(s.is ?? (String(s.entity).startsWith('binary_sensor.') ? 'on' : 'heating')).map(String).includes(v); };
    const shown = (e, v) => { e.style.display = v ? '' : 'none'; return v; }; // SVG elements have no hidden
    // the unit's top level with the digits' top and the decimal's baseline with theirs, measured from the font in use: the boxes
    // of text in two sizes do not line up by themselves
    const fit = () => { const ti = el.querySelector('.ti'), un = el.querySelector('.tun'), de = el.querySelector('.tdec'), tu = el.querySelector('.tu'); if (!ti.isConnected || !ti.offsetHeight) return;
      const cx = (fit.cx ||= document.createElement('canvas').getContext('2d')), m = (e, t) => { const cs = getComputedStyle(e); cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const r = cx.measureText(t), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize);
        const base = (lh - (r.fontBoundingBoxAscent + r.fontBoundingBoxDescent)) / 2 + r.fontBoundingBoxAscent; return { top: base - r.actualBoundingBoxAscent, base, lh }; };
      const I = m(ti, '0'), U = m(un, '°C'), D = m(de, '0'); tu.style.paddingTop = `${Math.max(0, I.top - U.top).toFixed(1)}px`; tu.style.paddingBottom = `${Math.max(0, (I.lh - I.base) - (D.lh - D.base)).toFixed(1)}px`; };
    document.fonts?.ready.then(() => requestAnimationFrame(fit)); let fitted = false;
    return () => {
      if (!fitted && el.isConnected && el.offsetHeight) { fitted = true; requestAnimationFrame(fit); }
      const s = st(cl), a = s?.attributes || {}, cur = air ? num(air) : cl ? +a.current_temperature : num(tid), t = cl ? tgt() : NaN, na = cl ? !s || s.state === 'unavailable' : !st(tid) || !Number.isFinite(cur);
      const heat = !!cl && is(x.heating, a.hvac_action === 'heating'), held = is(x.limited, false), off = !!cl && s?.state === 'off';
      // alerts: what is wrong with the thermostat (its warning, error, battery, a sensor not answering), while on
      { const box = el.querySelector('.talert'), onA = arr(x.alerts).map(ent).filter((w) => w?.entity && st(w.entity)?.state === 'on'), k = onA.map((w) => w.entity).join(); if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = '';
        for (const w of onA) { const b = document.createElement('button'); b.type = 'button'; b.className = w.level === 'warning' ? 'warning' : ''; b.innerHTML = `<ha-icon icon="${esc(w.icon || card._ic('alert'))}"></ha-icon><span></span>`; b.children[1].textContent = c.label(w); b.addEventListener('click', () => card._moreInfo(w.entity)); box.appendChild(b); } } }
      // the large number: what it is set to (a climate), else what it measures; the unit over the decimal, as HA does
      const big = cl ? t : cur, u = cl ? a.temperature_unit || '°C' : st(tid)?.attributes?.unit_of_measurement || '°C', dec = cl ? ((+a.target_temp_step || 0.5) < 1 ? 1 : 0) : 1;
      if (Number.isFinite(big)) { const [ip, dp] = nf(big, dec).split(/[.,](?=\d+$)/); set(el.querySelector('.ti'), ip); set(el.querySelector('.tdec'), dp ? `${nf(1.5, 1).replace(/\d/g, '')}${dp}` : ''); } else { set(el.querySelector('.ti'), '–'); set(el.querySelector('.tdec'), ''); }
      set(el.querySelector('.tun'), Number.isFinite(big) ? u : '');
      const ts = el.querySelector('.tst'); set(ts, na ? 'Unavailable' : off ? 'Off' : held ? 'Floor-limited' : heat ? 'Heating' : cl ? 'Idle' : x.state_text || ''); ts.classList.toggle('att', held);
      if (sAir) set(sAir.querySelector('b'), Number.isFinite(cur) ? `${nf(cur, 1)}°` : '–');
      if (sFlr) { set(sFlr.querySelector('b'), Number.isFinite(num(x.floor)) ? `${nf(num(x.floor), 1)}°` : '–'); sFlr.classList.toggle('on', heat); }
      // the ring: to what it is set to, lit while it heats; for a sensor, to what it measures in its own colour
      const vals = [cur, t].filter(Number.isFinite), lo = Math.floor(Math.min(x.min ?? (cl ? Math.max(+a.min_temp || 5, 10) : Math.min(...vals) - 8), ...vals)),
        hi = Math.ceil(Math.max(x.max ?? (cl ? Math.min(+a.max_temp || 35, 30) : Math.max(...vals) + 8), ...vals)), ang = (v) => A0 + (SW * (Math.max(lo, Math.min(hi, v)) - lo)) / (hi - lo || 1);
      const f = el.querySelector('.tf'), cc = el.querySelector('.tcur'), kn = el.querySelector('.tknob'), col = off || na ? '#ffffff40' : held ? '#ffcf5c' : heat ? '#f2b45c' : '#f2b45c66';
      if (cl && Number.isFinite(t)) { f.setAttribute('d', arc(A0, ang(t))); f.style.stroke = col; }
      else if (Number.isFinite(cur)) { f.setAttribute('d', arc(A0, ang(cur))); f.style.stroke = tempColor(cur, x.colors); } else f.setAttribute('d', '');
      if (shown(cc, Number.isFinite(cur) && !!cl)) { const [px, py] = P(ang(cur)); cc.setAttribute('cx', px); cc.setAttribute('cy', py); }
      if (shown(kn, Number.isFinite(t))) { const [px, py] = P(ang(t)); kn.setAttribute('cx', px); kn.setAttribute('cy', py); kn.style.stroke = off || na ? '#8d99a8' : held ? '#ffcf5c' : '#f2b45c'; }
      el.querySelectorAll('.tstep').forEach((b) => { b.disabled = na || !Number.isFinite(t) || (+b.dataset.d > 0 ? t >= (+a.max_temp || 35) : t <= (+a.min_temp || 7)); });
      // humidity with the dew point (worked out when no sensor gives it), CO2: the number in the colour of what it means
      const hum = num(x.humidity), dew = x.dew_point ? num(x.dew_point) : Number.isFinite(cur) && hum > 0 ? (() => { const g = Math.log(hum / 100) + (17.62 * cur) / (243.12 + cur); return (243.12 * g) / (17.62 - g); })() : NaN; // Magnus
      const put = (k, v, d, uu, w, extra) => { const b = qi[k]; if (!b) return; b.querySelector('b').innerHTML = Number.isFinite(v) ? `${nf(v, d)}<small>${uu}</small>` : '–'; b.className = 'tqi' + (w ? ' ' + w[1] : ''); b.title = w?.[0] || ''; set(b.querySelector('.x'), extra || ''); };
      if (qi.humidity) { const w = !Number.isFinite(hum) ? null : hum < cLo - 10 ? ['Very dry', 'r'] : hum < cLo ? ['Dry', 'y'] : hum <= cHi ? ['Comfortable', 'g'] : hum <= cHi + 10 ? ['Humid', 'y'] : ['Very humid', 'r'];
        put('humidity', hum, 0, '%', w, Number.isFinite(dew) ? `dew point ${nf(dew, 1)}°` : ''); bar(qi.humidity, 0, 100, hum, [[cLo, cHi, '#4ade8066']]); }
      if (qi.co2) { const v = num(x.co2), w = !Number.isFinite(v) ? null : v >= coVh ? ['Very high', 'r'] : v >= coHi ? ['High', 'y'] : v >= coHi - 200 ? ['Fair', ''] : ['Good', 'g'];
        put('co2', v, 0, 'ppm', w, w?.[0] || ''); bar(qi.co2, 400, coVh + 400, v, [[400, coHi, '#4ade8059'], [coHi, coVh, '#ffcf5c66'], [coVh, coVh + 400, '#ff8a7a73']]); }
    };
  },
  // climate entities as a grid: each room's temperature, target and whether it heats now; a line with how many do
  rooms(c, el, x) {
    const { card, st, nf, set } = c, rooms = arr(x.entities).map(ent).filter(Boolean);
    el.innerHTML = `<div class="sehero"><ha-icon></ha-icon><div><b></b><small></small></div></div><div class="serooms">${rooms.map((r, i) => `<button type="button" class="seroom" data-i="${i}"><small></small><b></b><em></em></button>`).join('')}</div>`;
    // a room opens its own window (its climate marker's), else HA's dialog
    el.querySelectorAll('[data-i]').forEach((e) => e.addEventListener('click', () => { const id = rooms[+e.dataset.i].entity, m = card._climates?.find((k) => k.it.climate.includes(id));
      if (m && !m.it.window && m.it.tap !== 'more-info') { card._drill(); return card._openClimate(m.it, String(m.it.climate.indexOf(id))); } return card._moreInfo(id); }));
    const hero = el.querySelector('.sehero'); hero.addEventListener('click', () => x.mode && card._moreInfo(x.mode));
    return () => {
      const act = (r) => st(r.entity)?.attributes?.hvac_action, heat = rooms.filter((r) => act(r) === 'heating').length, cool = rooms.filter((r) => act(r) === 'cooling').length, off = c.holds(x.off_if, false), isCool = cool > heat;
      hero.className = 'sehero' + (isCool ? ' cool' : '') + (off ? ' stby' : '');
      const ic = hero.querySelector('ha-icon'), want = card._ic(off ? 'heating_off' : isCool ? 'cooling' : 'heating'); if (ic.getAttribute('icon') !== want) ic.setAttribute('icon', want);
      set(hero.querySelector('b'), off ? x.off_text || 'Off' : x.mode && c.ok(x.mode) ? c.fmt(x.mode) : isCool ? 'Cooling' : 'Heating');
      set(hero.querySelector('small'), rooms.length ? `${isCool ? cool : heat} of ${rooms.length} rooms ${isCool ? 'cooling' : 'heating'} now` : '');
      el.querySelectorAll('[data-i]').forEach((e) => { const r = rooms[+e.dataset.i], s = st(r.entity), a = s?.attributes || {}, cur = +a.current_temperature, tgt = +a.temperature, ac = a.hvac_action;
        set(e.querySelector('small'), c.label(r)); set(e.querySelector('b'), Number.isFinite(cur) ? `${nf(cur, 1)}°` : '–');
        set(e.querySelector('em'), `${ac === 'heating' ? 'Heating' : ac === 'cooling' ? 'Cooling' : 'Idle'}${Number.isFinite(tgt) ? ` · ${nf(tgt, 1)}°` : ''}`);
        e.classList.toggle('on', ac === 'heating' || ac === 'cooling'); e.classList.toggle('bad', !s || s.state === 'unavailable'); });
    };
  },
};

// a temperature as a colour: cold blue, mild grey, warm amber, hot red (temp_colors: [[°C, colour], ...] in the YAML instead)
const TEMP_COLORS = [[-10, '#7aa7ff'], [5, '#5cc8ff'], [14, '#9aa5b3'], [20, '#f2b45c'], [30, '#ff7a59']];
function tempColor(t, scale) {
  const sc = (Array.isArray(scale) && scale.length > 1 ? scale : TEMP_COLORS).map(([a, col]) => [+a, col]).sort((p, q) => p[0] - q[0]);
  if (!Number.isFinite(t)) return '#7f8fa3';
  if (t <= sc[0][0]) return sc[0][1]; if (t >= sc[sc.length - 1][0]) return sc[sc.length - 1][1];
  const i = sc.findIndex(([a]) => a >= t), [a0, c0] = sc[i - 1], [a1, c1] = sc[i], f = (t - a0) / (a1 - a0);
  // mixed in OKLab, as CSS mixes by default: a mix in sRGB goes muddy between a grey and a colour
  const A = oklab(c0), B = oklab(c1); return srgb(A.map((v, k) => v + (B[k] - v) * f));
}
const oklab = (h) => {
  const [r, g, b] = [1, 3, 5].map((k) => { const c = parseInt(h.slice(k, k + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const srgb = ([L, a, b]) => {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + lin.map((c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'); }).join('');
};
// rising bars, one tap per level: a select's or input_select's options, a number's steps, or a climate entity's fan modes
function levels(c, host, x) {
  const { card, st, set } = c, id = x.entity, dom = id.split('.')[0], speeds = arr(x.speeds).map(ent).filter(Boolean);
  // manual: { option, entity }: the choice that means "the speed set by hand" is not a bar but a slider of its own, the number
  // it sets; moving it also makes that choice
  const man = x.manual && x.manual.entity ? { option: String(x.manual.option ?? 'manual'), entity: x.manual.entity, label: x.manual.label || 'Manual' } : null;
  const opts = () => { const a = st(id)?.attributes || {};
    if (/select/.test(dom)) return (a.options || []).filter((o) => !man || o !== man.option); if (dom === 'climate') return a.fan_modes || [];
    if (/number/.test(dom) && Number.isFinite(+a.min) && Number.isFinite(+a.max)) { const o = [], stp = +a.step || 1; for (let v = +a.min; v <= +a.max + 1e-9 && o.length < 12; v += stp) o.push(String(+v.toFixed(3))); return o; } return []; };
  const now = () => { const s = st(id); if (!s) return undefined; return dom === 'climate' ? s.attributes?.fan_mode : /number/.test(dom) ? String(+parseFloat(s.state).toFixed(3)) : s.state; };
  const put = (o) => (/select/.test(dom) ? card._svc(dom, 'select_option', { entity_id: id, option: o }) : dom === 'climate' ? card._svc('climate', 'set_fan_mode', { entity_id: id, fan_mode: o }) : card._svc(dom, 'set_value', { entity_id: id, value: +o }));
  const el = document.createElement('div'); el.className = 'nilfan'; host.appendChild(el);
  el.innerHTML = `<div class="nfh">${pic(x.icon || card._ic('ventilation'))}<b>${esc(x.label || 'Level')} <span class="fv"></span></b><small></small></div><div class="bars" role="radiogroup" aria-label="${esc(x.label || 'Level')}"></div>
    ${man ? `<label class="nfm"><span>${esc(man.label)}</span><input type="range" aria-label="${esc(man.label)}"><b></b></label>` : ''}`;
  el.addEventListener('click', (e) => { const b = e.target.closest('.bars button'); if (!b || b.classList.contains('on') || b.disabled) return; put(b.dataset.o); card._ok(b); });
  const rg = el.querySelector('.nfm input');
  if (rg) { const mdom = man.entity.split('.')[0];
    rg.addEventListener('input', () => set(el.querySelector('.nfm b'), c.val(man.entity)[1] ? `${rg.value} ${c.val(man.entity)[1]}` : rg.value));
    rg.addEventListener('change', () => { card._svc(mdom, 'set_value', { entity_id: man.entity, value: +rg.value }); if (now() !== man.option && /select/.test(dom)) put(man.option); card._ok(el.querySelector('.nfm')); }); }
  return (moving = true) => {
    const v = String(now()), fo = opts(), o = fo.length ? fo : st(id) ? [v] : [], key = o.join('|'), cur = o.indexOf(v), bars = el.querySelector('.bars'), lock = c.holds(x.disabled_if, false);
    if (bars.dataset.k !== key) { bars.dataset.k = key; bars.innerHTML = o.map((y, i) => `<button type="button" role="radio" data-o="${esc(y)}" aria-label="${esc(x.label || 'Level')} ${esc(y)}"><i style="--h:${Math.round(18 + (82 * i) / Math.max(1, o.length - 1))}%"></i><span>${esc(x.names?.[y] ?? optText(c, id, y))}</span></button>`).join(''); }
    bars.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i === cur); b.classList.toggle('fill', i < cur); b.setAttribute('aria-checked', i === cur); b.disabled = lock || !fo.length || !c.ok(id); });
    const isMan = !!man && v === man.option;
    if (rg) { const s = st(man.entity), a = s?.attributes || {}, n = parseFloat(s?.state); el.querySelector('.nfm').classList.toggle('on', isMan);
      if (document.activeElement !== rg && c.card.shadowRoot?.activeElement !== rg) { rg.min = a.min ?? 0; rg.max = a.max ?? 100; rg.step = a.step ?? 1; if (Number.isFinite(n)) rg.value = n; set(el.querySelector('.nfm b'), c.fmt(man.entity)); }
      rg.disabled = lock || !c.ok(man.entity); }
    set(el.querySelector('.fv'), st(id) ? (isMan ? `${man.label} · ${c.fmt(man.entity)}` : optText(c, id, v)) : '–');
    set(el.querySelector('small'), speeds.map((s) => [s.label, c.val(s.entity, s.precision).join(' ').trim()].filter(Boolean).join(' ')).join(' · '));
    el.classList.toggle('idle', !moving || cur <= 0); el.style.setProperty('--fs', `${Math.max(0.5, 3.2 - cur * 0.6)}s`);
  };
}

// ---------- blocks ----------
// a choice as HA's translation names it, else readable ("rinse_hold" -> "Rinse hold"); a number as it is
function optText(c, id, v) { try { const f = c.h().formatEntityState?.(c.st(id), v); if (f && f !== v) return f; } catch (e) { /* older HA */ } return /^\d+$/.test(v) ? v : String(v).replace(/_/g, ' ').replace(/^./, (y) => y.toUpperCase()); }
// one control row: a select as a row of choices, a number with − / +, a switch; greyed while its disabled_if: conditions hold
function controlRow(c, host, x, dflt) {
  const { card, st, on, ok, set, nf } = c, id = x.entity, dom = id.split('.')[0], kind = x.as || dflt || (/select/.test(dom) ? 'options' : /number/.test(dom) ? 'stepper' : 'switch');
  const o = document.createElement('div'); host.appendChild(o);
  const lock = () => c.holds(x.disabled_if, false);
  if (kind === 'options') { o.className = 'lnopt'; o.innerHTML = '<span></span><div class="sgx" role="radiogroup"></div>';
    o.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.classList.contains('on') || b.disabled) return; card._svc(dom, 'select_option', { entity_id: id, option: b.dataset.o }); card._ok(b); });
    return () => { set(o.querySelector('span'), c.label(x)); const s = st(id), l = s?.attributes?.options || [], g = o.querySelector('.sgx'), key = l.join('|'), dis = lock() || !ok(id);
      if (g.dataset.k !== key) { g.dataset.k = key; g.classList.toggle('many', l.length > 6); g.classList.toggle('few', l.length <= 4); // many choices (a machine's programs): a grid of names, not one row; a few: equal parts of one row, never wrapped
        g.innerHTML = l.map((v) => `<button type="button" role="radio" data-o="${esc(v)}">${esc(x.options?.[v] ?? optText(c, id, v))}</button>`).join(''); }
      const quiet = arr(x.quiet ?? ['off', 'none']).map(String); // the choices that mean nothing is on: shown chosen, but not lit
      g.querySelectorAll('button').forEach((b) => { const sel = b.dataset.o === s?.state; b.classList.toggle('on', sel); b.classList.toggle('quiet', quiet.includes(b.dataset.o)); b.setAttribute('aria-checked', sel); b.disabled = dis; }); }; }
  if (kind === 'stepper') { o.className = 'lnopt row'; o.innerHTML = '<span></span><div class="stp"><button type="button" class="c7st" data-d="-1" aria-label="Less">−</button><b></b><button type="button" class="c7st" data-d="1" aria-label="More">+</button></div>';
    o.addEventListener('click', (e) => { const b = e.target.closest('.c7st'); if (!b || b.disabled) return; const s = st(id), a = s?.attributes || {}, v = parseFloat(s?.state), stp = +a.step || 1; if (!Number.isFinite(v)) return;
      card._svc(dom, 'set_value', { entity_id: id, value: Math.max(Number.isFinite(+a.min) ? +a.min : -Infinity, Math.min(Number.isFinite(+a.max) ? +a.max : Infinity, Math.round((v + stp * +b.dataset.d) / stp) * stp)) }); card._ok(b); });
    return () => { set(o.querySelector('span'), c.label(x)); const s = st(id), a = s?.attributes || {}, v = parseFloat(s?.state), u = a.unit_of_measurement || '', dis = lock();
      set(o.querySelector('b'), Number.isFinite(v) ? `${nf(v, (+a.step || 1) < 1 ? 1 : 0)}${u ? ' ' + u : ''}` : '–');
      o.querySelector('[data-d="-1"]').disabled = dis || !(v > +a.min); o.querySelector('[data-d="1"]').disabled = dis || !(v < +a.max); }; }
  o.className = 'lnopt row c7sw'; o.setAttribute('role', 'switch'); o.innerHTML = '<span><em></em><small class="sn"></small></span><i class="tg"></i>';
  o.addEventListener('click', () => { if (o.classList.contains('dis')) return; card._svc('homeassistant', on(id) ? 'turn_off' : 'turn_on', { entity_id: id }); card._ok(o); });
  return () => { set(o.querySelector('em'), c.label(x)); set(o.querySelector('.sn'), card._sinceText(st(id))); o.classList.toggle('on', on(id)); o.setAttribute('aria-checked', on(id)); o.classList.toggle('dis', lock() || !ok(id)); };
}
// one line of words that doesn't fit its box: smaller until it does (never below 12 px) - a number cut short reads as another number
function fitLine(e) {
  if (!e) return; e.style.fontSize = ''; if (!e.clientWidth) return;
  for (let i = 0; i < 2 && e.scrollWidth > e.clientWidth + 1; i++) e.style.fontSize = `${Math.max(12, Math.floor(parseFloat(getComputedStyle(e).fontSize) * e.clientWidth / e.scrollWidth))}px`;
}
const items = (b) => arr(b.items ?? b.entities).map(ent).filter((x) => x && typeof x.entity === 'string');
const BLOCKS = {
  // icon, number and label; secondary: a second value under it (a timestamp as "29 h ago"); warn_if: yellow
  tiles(c, el, b) {
    const its = items(b), g = document.createElement('div'); g.className = 'c9stats'; el.appendChild(g);
    const ts = its.map((x) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'c9s'; t.innerHTML = `${pic(x.icon)}<b></b><small></small>${x.secondary ? '<small class="sec"></small>' : ''}`;
      g.appendChild(t); t.addEventListener('click', () => c.card._moreInfo(x.entity)); return { x, t }; });
    const fitAll = () => ts.forEach(({ t }) => fitLine(t.querySelector('b'))); new ResizeObserver(fitAll).observe(g); // a number is made smaller, never cut
    return () => { for (const { x, t } of ts) { const [v, u] = c.val(x.entity, x.precision), h = `${esc(v)}${u ? `<span>${esc(u)}</span>` : ''}`, b = t.querySelector('b'); if (b.innerHTML !== h) { b.innerHTML = h; fitLine(b); } t.classList.toggle('att', c.holds(x.warn_if, false));
      c.set(t.querySelector('small'), c.label(x)); if (x.secondary) c.set(t.querySelector('.sec'), [x.secondary_label, c.show(x.secondary)].filter(Boolean).join(' ')); } };
  },
  levels(c, el, b) { const w = document.createElement('div'); w.className = 'wlvl'; el.appendChild(w); const d = levels(c, w, b); return () => d(!c.holds(b.stopped_if, false)); },
  options(c, el, b) { const w = document.createElement('div'); w.className = 'wgrp'; el.appendChild(w); return controlRow(c, w, b, 'options'); },
  stepper(c, el, b) { const w = document.createElement('div'); w.className = 'wgrp'; el.appendChild(w); return controlRow(c, w, b, 'stepper'); },
  // a room's lamps as big tiles: a tap switches one, a hold opens HA's dialog (brightness, colour); All off while one is on; and the
  // way into the room (room: its id)
  lamps(c, el, b) {
    const { card, st, on, ok } = c, its = items(b), room = card._rooms?.find((r) => r.id === b.room), rname = room && card._roomName(room);
    const bar = document.createElement('div'); bar.className = 'lmpbar'; el.appendChild(bar);
    const off = document.createElement('button'); off.type = 'button'; off.className = 'lmpall'; off.textContent = 'All off'; bar.appendChild(off);
    off.addEventListener('click', () => { const ids = its.map((x) => x.entity).filter(on); if (!ids.length) return; card._svc('homeassistant', 'turn_off', { entity_id: ids }); card._ok(off); });
    if (room) { const go = document.createElement('button'); go.type = 'button'; go.className = 'lmpgo'; go.textContent = `Open ${rname}`; bar.appendChild(go);
      go.addEventListener('click', () => { card._closeSheet(); card._openRoomSoon(room); }); }
    const g = document.createElement('div'); g.className = 'lmps'; el.appendChild(g);
    const ts = its.map((x) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'lmp'; t.dataset.entity = x.entity;
      t.innerHTML = '<span class="lmpi"></span><b></b><small></small>'; g.appendChild(t);
      const si = card._iconEl(t.querySelector('.lmpi'), x.icon, 'ceiling'); // the icon the plan shows: the YAML's, else the lamp's own in HA
      card._hold(t, () => { if (!ok(x.entity)) return; card._svc('homeassistant', on(x.entity) ? 'turn_off' : 'turn_on', { entity_id: x.entity }); card._ok(t); }, () => card._moreInfo(x.entity));
      return { x, t, si }; });
    return () => {
      for (const { x, t, si } of ts) { const s = st(x.entity), lit = on(x.entity), br = s?.attributes?.brightness;
        if (si && si.stateObj !== s) { si.hass = card._hass; si.stateObj = s; }
        c.set(t.querySelector('b'), c.label(x)); c.set(t.querySelector('small'), !ok(x.entity) ? 'Unavailable' : lit ? (br != null ? `On · ${Math.round(br / 2.55)} %` : 'On') : 'Off');
        t.classList.toggle('on', lit); t.classList.toggle('dis', !ok(x.entity)); t.setAttribute('aria-pressed', String(lit)); }
      off.disabled = !its.some((x) => on(x.entity));
    };
  },
  switches(c, el, b) { const w = document.createElement('div'); w.className = 'wgrp'; el.appendChild(w); const ds = items(b).map((x) => controlRow(c, w, x, 'switch')); return () => ds.forEach((d) => d()); },
  // a group of controls under one heading (a washer's program): each row as its entity suits, or as: options | stepper | switch
  group(c, el, b) { const w = document.createElement('div'); w.className = 'wgrp'; el.appendChild(w); if (b.title) w.insertAdjacentHTML('beforeend', `<div class="wbh">${esc(b.title)}</div>`);
    const ds = items(b).map((x) => controlRow(c, w, { ...x, disabled_if: x.disabled_if ?? b.disabled_if })); return () => ds.forEach((d) => d()); },
  // big buttons: a switch on/off, a button pressed, a script run; hold: true for what can't be undone
  buttons(c, el, b) {
    const { card, on, set } = c, w = document.createElement('div'); w.className = 'wbtns'; el.appendChild(w);
    const bs = items(b).map((x) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'qs' + (x.hold ? ' hold' : ''); t.innerHTML = `${pic(x.icon || card._ic('button'))}<span><b></b>${x.hold ? '<small>Hold</small>' : ''}</span>`; w.appendChild(t);
      const dom = x.entity.split('.')[0], go = () => { if (/button/.test(dom)) card._svc(dom, 'press', { entity_id: x.entity }); else if (dom === 'script' || dom === 'scene') card._svc(dom, 'turn_on', { entity_id: x.entity }); else card._svc('homeassistant', on(x.entity) ? 'turn_off' : 'turn_on', { entity_id: x.entity }); card._ok(t); };
      if (x.hold) card._hold(t, () => card._ok(t), go); else t.addEventListener('click', go); return { x, t }; });
    return () => { for (const { x, t } of bs) { set(t.querySelector('b'), c.label(x)); t.classList.toggle('on', on(x.entity)); t.disabled = c.holds(x.disabled_if, false) || !c.st(x.entity) || c.st(x.entity).state === 'unavailable'; } };
  },
  // rows: a name and its value; a tap opens it
  list(c, el, b) {
    const box = document.createElement('div'); box.className = 'c3list wlist'; el.appendChild(box);
    const rs = items(b).map((x) => { const r = document.createElement('button'); r.type = 'button'; r.className = 'cr'; r.innerHTML = `${pic(x.icon, 'cri')}<span class="crl"></span><span class="crv"></span>${CHEV}`; box.appendChild(r);
      r.addEventListener('click', () => c.card._moreInfo(x.entity)); return { x, r }; });
    return () => { for (const { x, r } of rs) { c.set(r.querySelector('.crl'), c.label(x)); c.set(r.querySelector('.crv'), c.show(x.entity)); } };
  },
  // folded away: numbers with − / +, switches, choices, commands only with a hold, values
  settings(c, el, b) {
    const { card, st, on, ok, set, nf } = c, det = document.createElement('details'); det.className = 'c9adv pnset'; el.appendChild(det);
    det.innerHTML = `<summary class="cr">${pic(b.icon || c.card._ic('settings'), 'cri')}<span class="crl">${esc(b.title || 'Settings')}</span><span class="crv"></span>${CHEV}</summary><div class="c9advb"><div class="c3list"></div></div>`;
    const box = det.querySelector('.c3list');
    const rows = items(b).map((x) => { const id = x.entity, dom = id.split('.')[0], r = document.createElement(/number/.test(dom) ? 'div' : 'button'); if (r.tagName === 'BUTTON') r.type = 'button';
      r.className = 'cr' + (/switch|input_boolean/.test(dom) ? ' c7sw' : /button/.test(dom) ? ' tap hold' : ' tap');
      r.innerHTML = `<span class="crl"><em></em><small class="sn"></small></span>${/number/.test(dom) ? '<button type="button" class="c7st" data-d="-1" aria-label="Less">−</button><b></b><button type="button" class="c7st" data-d="1" aria-label="More">+</button>' : /switch|input_boolean/.test(dom) ? '<i class="tg"></i>' : '<span class="crv"></span>'}`; box.appendChild(r);
      if (/number/.test(dom)) r.addEventListener('click', (e) => { const bt = e.target.closest('.c7st'); if (!bt) return; const s = st(id), a = s?.attributes || {}, stp = +a.step || 1, v = parseFloat(s?.state); if (!Number.isFinite(v)) return;
        card._svc(dom, 'set_value', { entity_id: id, value: Math.max(Number.isFinite(+a.min) ? +a.min : -Infinity, Math.min(Number.isFinite(+a.max) ? +a.max : Infinity, Math.round((v + stp * +bt.dataset.d) / stp) * stp)) }); card._ok(bt); });
      else if (/switch|input_boolean/.test(dom)) r.addEventListener('click', () => { if (!ok(id)) return; card._svc('homeassistant', on(id) ? 'turn_off' : 'turn_on', { entity_id: id }); card._ok(r); });
      else if (/button/.test(dom)) card._hold(r, () => card._moreInfo(id), () => { if (st(id)?.state === 'unavailable') return; card._svc(dom, 'press', { entity_id: id }); card._ok(r); }); // HA cannot reach it: nothing to run
      else r.addEventListener('click', () => card._moreInfo(id));
      return { x, id, dom, r }; });
    return () => { for (const { x, id, dom, r } of rows) { set(r.querySelector('.crl em'), c.label(x)); r.classList.toggle('na', /button/.test(dom) ? st(id)?.state === 'unavailable' : !ok(id)); // a command never pressed is unknown, and can be
      const s0 = st(id), word = s0 && !/number|button/.test(dom) && !Number.isFinite(parseFloat(s0.state)) && s0.attributes?.device_class !== 'timestamp' && !Number.isFinite(Date.parse(s0.state)); // a state: since when
      set(r.querySelector('.sn'), word ? card._sinceText(s0) : '');
      if (/number/.test(dom)) { const s = st(id), u = s?.attributes?.unit_of_measurement || '', v = parseFloat(s?.state), a = s?.attributes || {}; set(r.querySelector('b'), Number.isFinite(v) ? `${nf(v, (+a.step || 1) < 1 ? 1 : 0)}${u ? ' ' + u : ''}` : '–');
        r.querySelector('[data-d="-1"]').disabled = !(v > +a.min) && Number.isFinite(+a.min); r.querySelector('[data-d="1"]').disabled = !(v < +a.max) && Number.isFinite(+a.max); }
      else if (/switch|input_boolean/.test(dom)) { r.classList.toggle('on', on(id)); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', on(id)); }
      else set(r.querySelector('.crv'), /button/.test(dom) ? (st(id)?.state === 'unavailable' ? 'Unavailable' : 'Hold') : c.show(id)); } };
  },
  // a day (hours:) of values as lines: one chart for each unit (the temperatures together, humidity under them), the times a
  // state held shaded (shade: { entity, is, label }: when it heated); drag across to read. Asked of HA's history once, then
  // the new states added as they come
  history(c, el, b) {
    const { card, st, nf, set } = c, ln = arr(b.entities).map(ent).filter((x) => x?.entity), sh = b.shade && (typeof b.shade === 'string' ? { entity: b.shade } : b.shade);
    if (!ln.length) return null;
    // the period: hours: (default a day); periods: a choice of them over the chart
    const per = arr(b.periods).map(Number).filter((h) => h > 0); let H = +b.hours || per[0] || 24;
    const pname = (h) => (h > 24 && h % 24 === 0 ? `${h / 24} d` : `${h} h`), ptitle = (h) => (h === 1 ? 'Last hour' : h % 24 === 0 && h > 24 ? `Last ${h / 24} days` : `Last ${h} hours`);
    const PAL = ['#eef2f6', '#ff9f6b', '#5cc8ff', '#b39dfa', '#7ee0a8'], col = (x, i) => x.color || PAL[i % PAL.length], shc = sh?.color || '#f2b45c55';
    el.innerHTML = `<div class="hist"><div class="hh"><b></b><small></small></div>${per.length > 1 ? `<div class="hper" role="group">${per.map((h) => `<button type="button" data-h="${h}">${pname(h)}</button>`).join('')}</div>` : ''}<div class="hw"><div class="charts"><div class="none">Loading…</div></div><i class="cur" hidden></i><div class="tip" hidden></div></div><div class="hk"></div>${sh?.list ? '<div class="hlist"></div>' : ''}</div>`;
    const unit = (x) => x.unit || st(x.entity)?.attributes?.unit_of_measurement || '';
    el.querySelector('.hk').innerHTML = ln.map((x, i) => `<span><i style="background:${col(x, i)}"></i>${esc(c.label(x))}</span>`).join('') + (sh ? `<span><i class="sq" style="background:${esc(shc)}"></i>${esc(sh.label || 'Heating')}</span>` : '');
    const data = new Map(); let loaded = false, geo = [], gen = 0, key = '';
    const add = (id, t, v) => { const a = data.get(id) || []; if (!a.length || t > a[a.length - 1].t) { a.push({ t, v }); data.set(id, a); } };
    const ids = [...new Set([...ln.map((x) => x.entity), sh?.entity].filter(Boolean))];
    const load = () => { const g = ++gen; data.clear(); loaded = false; key = ''; set(el.querySelector('.hh b'), b.title || ptitle(H));
      el.querySelectorAll('.hper button').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.h === H)));
      card._hass.connection.sendMessagePromise({ type: 'history/history_during_period', start_time: new Date(Date.now() - H * 3600e3).toISOString(), entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false })
        .then((r) => { if (g !== gen) return; for (const id of ids) for (const row of r?.[id] || []) add(id, (row.lu ?? row.lc ?? Date.parse(row.last_changed) / 1000) * 1000, row.s ?? row.state); loaded = true; c.redraw(); })
        .catch((e) => { if (g !== gen) return; console.warn('house-view-card: history', e); loaded = true; c.redraw(); }); };
    el.querySelectorAll('.hper button').forEach((x) => x.addEventListener('click', () => { if (+x.dataset.h === H) return; H = +x.dataset.h; load(); }));
    load();
    const charts = el.querySelector('.charts'), tip = el.querySelector('.tip'), cur = el.querySelector('.cur'), lang = () => card._hass.locale?.language || [];
    const hm = (t) => new Date(t).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit', hour12: c.hour12() });
    // drag (or hover): every line's value at that moment
    const at = (e) => { if (!geo.length) return; const r = charts.getBoundingClientRect(), g = geo[0], x = Math.min(Math.max(e.clientX - r.left, g.G), r.width), t = g.t0 + ((x - g.G) / (r.width - g.G)) * (g.t1 - g.t0);
      const val = (id) => { const a = data.get(id) || []; let v = null; for (const p of a) { if (p.t > t) break; v = p.v; } return v; };
      tip.innerHTML = `<small>${H > 24 ? new Date(t).toLocaleString(lang(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: c.hour12() }) : `${new Date(t).toLocaleDateString(lang(), { weekday: 'short' })} ${hm(t)}`}</small>` // over days: the date too + ln.map((x, i) => { const v = parseFloat(val(x.entity)); return Number.isFinite(v) ? `<div><b style="color:${col(x, i)}">${nf(v, 1)}</b> ${esc(unit(x))} · ${esc(c.label(x))}</div>` : ''; }).join('');
      cur.hidden = tip.hidden = false; cur.style.left = `${x}px`; const w = tip.offsetWidth; tip.style.left = `${Math.min(Math.max(x - w / 2, 0), r.width - w)}px`; };
    const hw = el.querySelector('.hw'); let hideT = 0;
    hw.addEventListener('pointerdown', (e) => { clearTimeout(hideT); at(e); }); hw.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) at(e); });
    const end = (e) => { if (e.pointerType === 'mouse') cur.hidden = tip.hidden = true; else hideT = setTimeout(() => { cur.hidden = tip.hidden = true; }, 1800); };
    hw.addEventListener('pointerup', end); hw.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') cur.hidden = tip.hidden = true; });
    return () => {
      if (!loaded) return; const now = Date.now(), t0 = now - H * 3600e3, t1 = now;
      for (const id of ids) { const s = st(id); if (s) add(id, Math.max(Date.parse(s.last_changed), t0), s.state); }
      const groups = new Map(), u0 = unit(ln[0]); ln.forEach((x, i) => { const u = unit(x) || u0; /* a value with no unit goes with the first chart */ if (!groups.has(u)) groups.set(u, []); groups.get(u).push([x, i]); });
      const W = Math.max(260, Math.round(charts.getBoundingClientRect().width) || 520), G = 30;
      const k = [...ids.map((id) => (data.get(id) || []).length + ':' + (data.get(id) || []).slice(-1)[0]?.v), Math.floor(now / 300e3), W].join('|'); if (k === key) return; key = k;
      // the shading: when the state held (heating), from the history of its entity
      const shades = []; if (sh) { const a = data.get(sh.entity) || [], ok = (v) => arr(sh.is ?? (String(sh.entity).startsWith('binary_sensor.') ? 'on' : 'heating')).map(String).includes(String(v));
        a.forEach((p, i) => { if (ok(p.v) && (a[i + 1]?.t ?? t1) > t0) shades.push([Math.max(p.t, t0), a[i + 1]?.t ?? t1]); }); }
      let html = ''; geo = [];
      const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 1440, 2880, 10080].map((m) => m * 60e3), stp0 = STEPS.find((m) => ((t1 - t0) / m) * 64 <= W - G) || 10080 * 60e3; // labels some 64 px apart
      const ticks = []; if (stp0 >= 864e5) { const d = new Date(t0); d.setHours(24, 0, 0, 0); for (let t = d.getTime(); t < t1; ) { ticks.push(t); const n = new Date(t); n.setDate(n.getDate() + stp0 / 864e5); t = n.getTime(); } } else for (let t = Math.ceil(t0 / stp0) * stp0; t < t1; t += stp0) ticks.push(t);
      const tl = (t) => (stp0 > 864e5 ? new Date(t).toLocaleDateString(lang(), { day: 'numeric', month: 'short' }) : stp0 === 864e5 ? new Date(t).toLocaleDateString(lang(), { weekday: 'short' }) : hm(t)); // days apart: their dates
      [...groups.entries()].forEach(([u, list], gi) => {
        const last = gi === groups.size - 1, H0 = (gi === 0 ? 92 : 52) + (last ? 16 : 0), top = 6, bot = last ? 18 : 4, pts = list.map(([x]) => (data.get(x.entity) || []).map((p) => ({ t: Math.max(p.t, t0), v: parseFloat(p.v) })).filter((p) => Number.isFinite(p.v)));
        const vs = pts.flat().map((p) => p.v); if (!vs.length) return;
        let mn = Math.min(...vs), mx = Math.max(...vs); if (mx - mn < 2) { const m = (mx + mn) / 2; mn = m - 1; mx = m + 1; } const pad = (mx - mn) * 0.08; mn -= pad; mx += pad;
        const X = (t) => G + ((t - t0) / (t1 - t0)) * (W - G), Y = (v) => top + (1 - (v - mn) / (mx - mn)) * (H0 - top - bot);
        let g = shades.map(([a, z]) => `<rect class="sh" style="fill:${esc(shc)}" x="${X(a).toFixed(1)}" y="${top}" width="${Math.max(1, X(z) - X(a)).toFixed(1)}" height="${H0 - top - bot}"/>`).join('');
        const raw = (mx - mn) / 3, mag = 10 ** Math.floor(Math.log10(raw || 1)), stp = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || 10 * mag;
        for (let v = Math.ceil(mn / stp) * stp; v <= mx; v += stp) g += `<path class="yg" d="M${G},${Y(v).toFixed(1)}H${W}"/><text class="yl" x="${G - 5}" y="${(Y(v) + 3.5).toFixed(1)}">${nf(Math.abs(v) < stp / 1e6 ? 0 : v, stp < 1 ? 1 : 0)}</text>`;
        if (gi === groups.size - 1) for (const h of ticks) if (X(h) < W - 28 && X(h) > G + 10) g += `<text class="xl" x="${X(h).toFixed(1)}" y="${H0 - 3}" text-anchor="middle">${esc(tl(h))}</text>`;
        list.forEach(([x, i], j) => { let a = pts[j]; if (!a.length) return; const step = x.step ?? /target|setpoint/.test(x.entity);
          // more points than the chart has room for (a week of a fridge's power): the mean every 2 px as the line, its range as a band
          const per = (2 * (t1 - t0)) / (W - G); if (!step && a.length > (W - G) / 2) { const bk = new Map(); for (let n = 0; n < a.length; n++) { const p = a[n], z = a[n + 1]?.t ?? t1, k = Math.floor((p.t - t0) / per);
              for (let q = k; q <= Math.floor((Math.min(z, t1) - 1 - t0) / per); q++) { const e = bk.get(q) || { s: 0, w: 0, lo: Infinity, hi: -Infinity }; const w = Math.min(z, t0 + (q + 1) * per) - Math.max(p.t, t0 + q * per); if (w <= 0) continue; e.s += p.v * w; e.w += w; e.lo = Math.min(e.lo, p.v); e.hi = Math.max(e.hi, p.v); bk.set(q, e); } }
            const ks = [...bk.keys()].sort((u, v2) => u - v2); a = ks.map((q) => ({ t: t0 + (q + 0.5) * per, v: bk.get(q).s / bk.get(q).w }));
            g += `<path class="band" style="fill:${col(x, i)}" d="${ks.map((q, n) => `${n ? 'L' : 'M'}${X(t0 + (q + 0.5) * per).toFixed(1)},${Y(bk.get(q).hi).toFixed(1)}`).join('')}${ks.slice().reverse().map((q) => `L${X(t0 + (q + 0.5) * per).toFixed(1)},${Y(bk.get(q).lo).toFixed(1)}`).join('')}Z"/>`; }
          const d = a.map((p, n) => (n ? (step ? `H${X(p.t).toFixed(1)}V${Y(p.v).toFixed(1)}` : `L${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`) : `M${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`)).join('') + `H${X(t1).toFixed(1)}`;
          g += `<path class="ln${step ? ' dash' : ''}" style="stroke:${col(x, i)}" d="${d}"/>`; });
        html += `<svg viewBox="0 0 ${W} ${H0}" data-u="${esc(u)}">${g}</svg>`; geo.push({ G, t0, t1 });
      });
      charts.innerHTML = html || '<div class="none">No history yet</div>';
      const span = (id) => { const a = (data.get(id) || []).map((p) => parseFloat(p.v)).filter(Number.isFinite); return a.length ? [Math.min(...a), Math.max(...a)] : null; };
      const r0 = span(ln[0].entity); set(el.querySelector('.hh small'), r0 ? `${nf(r0[0], 1)} – ${nf(r0[1], 1)} ${unit(ln[0])}` : '');
      const hl = el.querySelector('.hlist'); if (hl) { // when the shaded state held, newest first: the times a plug was off, say
        const when = (t) => new Date(t).toLocaleString(lang(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: c.hour12() }), dur = (ms) => (ms < 60e3 ? `${Math.max(1, Math.round(ms / 1e3))} s` : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${nf(ms / 3600e3, 1)} h`);
        const rows = shades.slice().reverse(), L = String(sh.label || 'Heating');
        hl.classList.toggle('none', !rows.length);
        hl.innerHTML = rows.length ? `<b>${esc(L)} ${rows.length === 1 ? 'once' : `${rows.length} times`} in the ${esc(ptitle(H).toLowerCase())}</b>` + rows.slice(0, 8).map(([a, z]) => `<div><span>${esc(when(a))}${z >= t1 ? ' – now' : ''}</span><span>${dur(z - a)}</span></div>`).join('') + (rows.length > 8 ? `<div class="more">and ${rows.length - 8} more</div>` : '')
          : `<b>Not ${esc(L.toLowerCase())} in the ${esc(ptitle(H).toLowerCase())}</b>`; }
    };
  },
  // the device's own list of values (as HA's device page), opened from a row
  device(c, el, b) { if (!b.entity) return null; const box = document.createElement('div'); box.className = 'c3list'; box.innerHTML = `<button type="button" class="cr"><ha-icon class="cri" icon="${c.card._ic('all_values')}"></ha-icon><span class="crl">${esc(b.label || 'All values')}</span><span class="crv"></span>${CHEV}</button>`;
    el.appendChild(box); box.querySelector('button').addEventListener('click', () => { c.card._drill(); c.card._openDevice(b.entity, { readOnly: b.read_only === true }); }); return null; },
};
