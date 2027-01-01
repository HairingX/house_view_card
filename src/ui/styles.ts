/**
 * The card's style sheet.
 *
 * @packageDocumentation
 */

/**
 * The style sheet of the card's shadow root.
 *
 * @param height - The card's height when it fits the screen: `ui.height`, or what is left below
 *   Home Assistant's header.
 */
export function cardStyles(height: string): string {
  return `
        :host { display: block;
          /* the card's palette; a Home Assistant theme may set any of them */
          --hv-text: var(--house-view-primary-text-color, #e9edf2); --hv-text2: var(--house-view-secondary-text-color, #9aa6b5);
          --hv-accent: var(--house-view-accent-color, #f2b45c); --hv-on-accent: var(--house-view-text-accent-color, #2a1a05); } ha-icon.icmiss { color: #ff5c5c !important; --icon-primary-color: #ff5c5c; }
        /* fit: the whole house fits the screen below HA's header (no scrolling); letterbox if the screen is a different shape */
        ha-card { position: relative; isolation: isolate; overflow: hidden; background: #000; transition: background-color 2s ease, box-shadow .3s ease; }
        /* Card-level UI (top bar, warnings, toolbar, sheets): pinned to the card corners, not to the picture */
        .ui { position: absolute; inset: 0; pointer-events: none; z-index: 6; }
        .ui > * { pointer-events: auto; }
        /* Marker scale follows the size of the house on screen (set from JS as --k) */
        .ico, .cov, .wpin, .tmp, .croom, .mot, .ent { scale: var(--k, 1); }
        .tmp, .croom, .mot { transform-origin: 0 0; }
        /* Tap feedback, as the platforms do it: the button gives a little under the finger, a ripple spreads from where it was
           touched, and a done action gets a short green edge - the button and its label stay readable the whole time */
        /* pressed: a little smaller. The markers drawn at the picture's scale (--k) shrink from that; anything else from its own size -
           a press must never shrink a thing to the picture's scale, the finger would end beside it and the tap go nowhere */
        .it.gone { display: none !important; } /* unavailable, and may leave the house while it is: _gone() */
        .press { filter: brightness(1.12); scale: .95 !important; transition: scale .1s ease, filter .1s ease; }
        :is(.ico, .cov, .wpin, .tmp, .croom, .mot, .ent).press { scale: calc(var(--k, 1) * .95) !important; }
        .ui .press, .sheet .press { scale: .96 !important; }
        .ripw { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
        .rip { position: absolute; border-radius: 50%; background: #ffffff; opacity: 0; transform: scale(0); animation: rip .55s ease-out; pointer-events: none; }
        @keyframes rip { 0% { opacity: .22; transform: scale(0); } 100% { opacity: 0; transform: scale(1); } }
        .ok { animation: okedge .8s ease-out; }
        @keyframes okedge { 0% { box-shadow: inset 0 0 0 2px #4ade80, 0 0 0 0 #4ade8066; } 100% { box-shadow: inset 0 0 0 2px #4ade8000, 0 0 0 6px #4ade8000; } }
        @media (prefers-reduced-motion: reduce) { .rip { animation: none; } .ok { animation: none; } }
        /* overlays also darken the letterbox bars beside the house (same tint as the overlay itself) */
        ha-card.dim-cam { box-shadow: inset 0 0 0 100vmax #05080cad; }
        /* sheets live in the card-level .ui layer, so their own backdrop already covers the letterbox bars (a card-wide inset shadow under a blurred box broke painting) */
        ha-card.fit { height: ${height}; container-type: size; display: flex; align-items: center; justify-content: center; border-radius: 0; border: 0; }
        ha-card.fit .stage { flex: none; width: min(100cqw, calc(100cqh * var(--aw) / var(--ah))); }
        .world { position: absolute; container-type: inline-size; } /* cqw: a size on the picture (the battery painted on a car roof) */
        .stage { position: relative; width: 100%; aspect-ratio: var(--aw) / var(--ah); overflow: hidden; background: #000; touch-action: none; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
        img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; user-select: none; -webkit-user-drag: none; pointer-events: none; }
        .day { transition: opacity 2s ease; }
        /* rooms: the floor is the button on the plan; an open room hides the plan's tab layers, warnings and corner buttons */
        .rhit { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
        .rhit polygon { fill: #ffffff00; stroke: none; stroke-width: 0; pointer-events: fill; cursor: pointer; transition: fill .2s; } /* fill only: in a 0..1 viewBox the default stroke would be the whole picture wide */ .rhit polygon:active { fill: #ffffff1a; }
        .roomview .rhit { display: none; }
        .cfgnote { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 50; border: 0; border-radius: 12px; padding: 8px 12px; background: rgba(28,30,34,.92); color: var(--warning-color, var(--hv-accent)); font: 500 13px/1 inherit; box-shadow: 0 4px 16px #0006; pointer-events: auto; cursor: pointer; }
        .cfgissues { margin: 8px 0 0; padding-left: 18px; font: 12px/1.5 ui-monospace, monospace; }
        .postool { position: absolute; left: 12px; bottom: 12px; z-index: 50; display: flex; gap: 6px; align-items: center; padding: 6px; border-radius: 14px; background: rgba(28,30,34,.92); box-shadow: 0 4px 16px #0006; pointer-events: auto; max-width: calc(100% - 24px); }
        .postool button { border: 0; border-radius: 10px; padding: 8px 12px; background: #ffffff14; color: #e8eaed; font-family: inherit; font-size: 13px; font-weight: 500; line-height: 1; cursor: pointer; white-space: nowrap; }
        .postool .ppick[aria-pressed=true] { background: var(--hv-accent); color: #1c1300; }
        .postool button:disabled { opacity: .4; cursor: default; }
        .postool .pv { min-width: 0; width: 22em; border: 0; border-radius: 10px; padding: 8px 10px; background: #0006; color: #e8eaed; font: 12px/1.2 ui-monospace, monospace; }
        .pospin { position: absolute; z-index: 49; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; border: 2px solid var(--hv-accent); box-shadow: 0 0 0 2px #0008; pointer-events: none; }
        .pospin::after { content: ''; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px; border-radius: 50%; background: var(--hv-accent); }
        .rimg { position: absolute; isolation: isolate; display: none; } .rimg.on { display: block; }
        .roomtop .world > img, .roomtop .glow { visibility: hidden; }
        ha-card.roomview, ha-card.padded { box-sizing: border-box; }
        .roomview .warn, .roomview .cfab, .roomview .wpin, .roomview .croom { display: none !important; }
        .rpanel { position: absolute; top: 0; right: 0; width: var(--rpw, 360px); height: var(--rph, 100%); box-sizing: border-box; display: flex; flex-direction: column; background: #0b0f15e6; border-left: 1px solid #ffffff22;
          color: var(--hv-text); font: 500 14px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
        /* the room's panel slides in from the screen edge with the room growing out of the plan, and back out when it shrinks */
        .rpanel { animation: rpin .5s cubic-bezier(.2, .7, .2, 1) both; } .rpanel.out { animation: rpout .45s cubic-bezier(.4, 0, .6, 1) both; pointer-events: none; }
        .rbottom .rpanel { animation-name: rpinb; } .rbottom .rpanel.out { animation-name: rpoutb; }
        @keyframes rpin { from { translate: 100% 0; } } @keyframes rpout { to { translate: 100% 0; } }
        @keyframes rpinb { from { translate: 0 100%; } } @keyframes rpoutb { to { translate: 0 100%; } }
        .stage { will-change: transform; }
        .rbottom .rpanel { top: auto; bottom: 0; border-left: 0; border-top: 1px solid #ffffff22; }
        .rpanel .rh { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 14px 14px 8px 18px; font-size: 18px; font-weight: 600; }
        /* hide / show the room's panel: the picture gets the whole screen; the button to bring it back sits where the panel's button was */
        .rpanel .rtog, .rshow { width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 1px solid #ffffff2e; background: #ffffff12; color: var(--hv-text); cursor: pointer; flex: none; display: grid; place-items: center; }
        .rpanel .rtog svg, .rshow svg { width: 28px; height: 28px; display: block; transition: rotate .2s; } .rbottom .rpanel .rtog svg, .rbottom .rshow svg { rotate: 90deg; }
        .rshow { position: absolute; top: 14px; right: 14px; z-index: 5; background: #0b0f15a6; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); box-shadow: 0 2px 10px #0006; animation: rsin .3s ease both; }
        .rbottom .rshow { top: auto; bottom: 14px; }
        @keyframes rsin { from { opacity: 0; scale: .6; } }
        .rpanel .rscroll { flex: 0 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; } .rpanel .rb { padding: 0 14px 16px; }
        .rpanel .rn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .rpanel .rall { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: #ffffff12; border: 1px solid #ffffff1c; flex: none; }
        .rpanel .rall[hidden] { display: none; }
        .rpanel .rall button { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text2); background: none; border: 0; border-radius: 999px; padding: 9px 13px; cursor: pointer; }
        .rpanel .rall button.cur { background: #ffffff24; color: var(--hv-text); }
        .rpanel h4 { margin: 14px 4px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); }
        .rpanel .hint { color: #ffcf5c; margin: 8px 4px; }
        .rpanel .rsc { display: flex; flex-wrap: wrap; gap: 8px; } .rpanel .rsc button.all { background: none; border-style: dashed; color: #c9d1db; }
        .sheet .scq { width: 100%; box-sizing: border-box; min-height: 44px; margin-bottom: 10px; padding: 0 14px; border-radius: 22px; border: 1px solid #ffffff2a; background: #ffffff0d; color: inherit; font: inherit; }
        .sheet .scl { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
        .sheet .scl button { min-height: 44px; text-align: left; padding: 8px 12px; border-radius: 12px; border: 1px solid #ffffff1f; background: #ffffff10; color: var(--hv-text); font: inherit; cursor: pointer; overflow-wrap: anywhere; }
        .sheet .scl button[hidden] { display: none; }
        .rpanel .rsc button { font: inherit; color: var(--hv-text); background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 999px; padding: 10px 14px; cursor: pointer; position: relative; overflow: hidden; }
        .rpanel .rrow { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
        .rpanel .ri { width: 42px; height: 42px; flex: none; border-radius: 50%; border: 1.5px solid #ffffff33; background: #ffffff10; color: #c9d1dc; display: grid; place-items: center; cursor: pointer; padding: 0; position: relative; overflow: hidden; }
        .rpanel .ri ha-icon, .rpanel .ri ha-state-icon { --mdc-icon-size: 22px; display: flex; } .rpanel .ri svg { width: 20px; height: 20px; }
        .rpanel .ri.on { background: var(--hv-accent); color: var(--hv-on-accent); border-color: var(--hv-accent); } .rpanel .ri.unavailable { opacity: .4; }
        .rpanel .rt { flex: 1; min-width: 0; display: grid; text-align: left; font: inherit; color: inherit; background: none; border: 0; padding: 6px 0; cursor: pointer; }
        .rpanel .rt span, .rpanel .rt small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rpanel .rt small { color: var(--hv-text2); font-size: 12px; }
        .layer { mix-blend-mode: screen; opacity: 0; visibility: hidden; transition: opacity .45s ease, visibility 0s linear .45s; } .layer.lit { visibility: visible; transition: opacity .45s ease, visibility 0s; will-change: opacity; } /* only a lit layer gets its own GPU layer */ /* screen: overlapping lights compress instead of clipping to white */
        .ico { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; border: 1.5px solid #ffffff40;
          background: #0b0f15cc; color: #8d99aa; display: grid; place-items: center; cursor: pointer; padding: 0; touch-action: manipulation;
          transition: background .25s, color .25s, box-shadow .25s; -webkit-tap-highlight-color: transparent; }
        .ico svg { width: 16px; height: 16px; }
        .ico ha-icon, .ico ha-state-icon { --mdc-icon-size: 17px; display: flex; color: inherit; }
        .ico { box-shadow: 0 1px 4px #000a; }
        .ico.on { background: var(--tint, var(--hv-accent)); color: var(--hv-on-accent); border: 2px solid #1a1206; box-shadow: 0 0 0 2px #fffc, 0 2px 8px #000c; }
        .ico.unavailable { opacity: .35; }
        .ico:focus-visible { outline: 2px solid var(--primary-color, var(--hv-accent)); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .layer, .day, .ico { transition: none; } }
        /* Layer switch (Lights / Climate). Only the chosen layer's markers are shown; the light rendering stays. */
        .modes { position: absolute; display: flex; flex-wrap: wrap; max-width: calc(100% - 24px); gap: 6px; padding: 5px; border-radius: 999px; background: #0b0f15a6; border: 1px solid #ffffff2e; z-index: 5; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); }
        .modes button { font: 500 15px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 50%; width: 58px; height: 58px; padding: 0;
          display: grid; place-items: center; cursor: pointer; touch-action: manipulation; }
        .modes button ha-icon { --mdc-icon-size: 30px; display: flex; pointer-events: none; }
        .modes button[aria-pressed="true"] { background: var(--hv-accent); color: var(--hv-on-accent); }
        .modes.collapsed button:not([aria-pressed="true"]) { display: none; }
        .modes.inroom button:not([aria-pressed="true"]) { display: none !important; } .modes.inroom button::after { content: none !important; } /* in a room: only the tab it was opened from - the way back to it */
        .modes.collapsed button[aria-pressed="true"]::after { content: ''; position: absolute; right: 3px; bottom: 3px; width: 9px; height: 9px; border-radius: 50%; background: var(--hv-on-accent); box-shadow: 0 0 0 2px var(--hv-accent); }
        .modes button { position: relative; transition: scale .08s ease; flex: none; } /* round, never squeezed: the bar wraps instead */
        .compact .modes button { width: 46px; height: 46px; }
        .compact .modes button ha-icon { --mdc-icon-size: 24px; }
        .tmp { position: absolute; transform: translate(-50%, -50%); display: grid; justify-items: start; gap: 2px; padding: 5px 7px; border-radius: 10px; cursor: pointer;
          font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; color: var(--hv-text); background: #0b0f15e0;
          border: 1px solid #ffffff2e; box-shadow: 0 2px 8px #000b; -webkit-tap-highlight-color: transparent; white-space: nowrap; }
        .tmp .main { display: inline-flex; align-items: center; gap: 3px; font-size: 15px; font-weight: 600; line-height: 1; margin-bottom: 1px; }
        .tmp .sub { display: grid; gap: 2px; font-size: 10px; font-weight: 500; line-height: 1; color: var(--hv-text2); }
        .tmp .sub span { display: inline-flex; align-items: center; gap: 3px; }
        .tmp .sub b { font-weight: 500; }
        .tmp .sub svg { width: 9px; height: 9px; opacity: .8; flex: none; }
        .tmp .sub i { font-style: normal; font-size: 8px; font-weight: 600; opacity: .8; } .tmp .co2r.hi b { color: #ffcf5c; } .tmp .co2r.vhi b { color: #ff6b5c; }
        .tmp .fl { display: none; color: #ff8a3d; width: 15px; height: 15px; }
        .tmp.heating { border-color: #ff8a3d99; }
        .tmp.app .ai { display: inline-flex; } .tmp.app .ai ha-icon { --mdc-icon-size: 17px; color: var(--hv-text2); }
        .tmp.app.running { border-color: #5cc8ff99; } .tmp.app.running .ai ha-icon { color: #5cc8ff; }
        .tmp.app.done { border-color: #7ddc8a99; } .tmp.app.done .ai ha-icon { color: #7ddc8a; }
        .tmp.heating .fl { display: inline-flex; }
        .tmp.unavailable { opacity: .4; }
        .compact .tmp .sub { display: none; }
        .compact .tmp { padding: 4px 6px; }
        /* Covers layer */
        .tmp.ev .main { font-size: 14px; }
        .sheet .box.evx { width: min(560px, 92%); max-width: 92%; }
        .sheet > .box > .body { overscroll-behavior: contain; } .sheet { overscroll-behavior: contain; } /* a window scrolled to its end must not carry on scrolling the page behind it */
        .narrow .sheet { padding: 8px; box-sizing: border-box; } .narrow .sheet .box { box-sizing: border-box; max-width: 100%; max-height: 100%; } .narrow .sheet .box.evx { width: 100%; } .evx [hidden] { display: none !important; }
        .evprice { padding: 12px 14px 8px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; margin-top: 10px; }
        .evprice .ph { display: flex; align-items: flex-start; gap: 18px; } .evprice .ph > div { display: grid; gap: 2px; } .evprice .ph small { color: var(--hv-text2); font-size: 11px; }
        .evprice .now { font-size: 26px; font-variant-numeric: tabular-nums; } .evprice .now small { font-size: 12px; font-weight: 500; color: var(--hv-text2); } .evprice .now.lo { color: #4ade80; } .evprice .now.mid { color: #ffcf5c; } .evprice .now.hi { color: #ff6b5c; }
        .evprice .cheap b { font-size: 15px; } .evprice .cheap span { color: var(--hv-text2); font-size: 12px; }
        .pchart { width: 100%; height: 120px; display: block; margin-top: 6px; overflow: visible; }
        .pchart .ra { fill: url(#pg); } .pchart .rl { fill: none; stroke: var(--hv-accent); stroke-width: 1.6; vector-effect: non-scaling-stroke; }
        .pchart .fa { fill: color-mix(in srgb, var(--hv-text2) 13%, transparent); } .pchart .fl2 { fill: none; stroke: var(--hv-text2); stroke-width: 1.4; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; }
        .pchart .day { stroke: #ffffff1c; stroke-width: 1; vector-effect: non-scaling-stroke; } .pchart .dl { fill: #6f7b88; font-size: 10px; }
        .pchart .win { fill: #4ade8026; stroke: #4ade80; stroke-width: 1; vector-effect: non-scaling-stroke; } .pchart .nowl { stroke: var(--hv-text); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
        .pleg { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; color: var(--hv-text2); font-size: 11px; margin-top: 4px; } .pleg i { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
        .pleg .d { background: repeating-linear-gradient(90deg, #5cc8ff 0 4px, transparent 4px 7px); } .pchart .yg { stroke: #ffffff12; stroke-width: 1; } .pchart .yz { stroke: #ffffff30; stroke-width: 1; }
        .pchart .yl { fill: var(--hv-text2); font-size: 10px; text-anchor: end; font-variant-numeric: tabular-nums; }
        .pleg .r { background: var(--hv-accent); } .pleg .f { background: repeating-linear-gradient(90deg, var(--hv-text2) 0 3px, transparent 3px 6px); } .pleg .c { background: #4ade80; } .pleg .hint { margin-left: auto; color: #6f7b88; font-size: 11px; }
        .pleg .fct { display: inline-flex; align-items: center; gap: 7px; font: inherit; font-size: 12px; color: var(--hv-text2); background: #ffffff0d; border: 1px solid #ffffff1c; border-radius: 999px; padding: 5px 10px 5px 6px; cursor: pointer; }
        .pleg .fct::before { content: ''; flex: none; width: 24px; height: 14px; border-radius: 7px; background: #ffffff26 radial-gradient(circle at 7px 7px, #c9d1dc 4.5px, #0000 5px); transition: background .2s; }
        .pleg .fct.on { color: var(--hv-text); } .pleg .fct.on::before { background: var(--hv-accent) radial-gradient(circle at 17px 7px, #241703 4.5px, #0000 5px); } .pleg .fct i { display: none; }
        .pwrap { position: relative; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none; }
        .scrub { position: absolute; inset: 0; pointer-events: none; } .scrub i { position: absolute; top: 2px; bottom: 16px; width: 1.5px; margin-left: -.75px; background: var(--hv-text); }
        .scrub span { position: absolute; top: -6px; display: grid; gap: 2px; padding: 5px 9px; border-radius: 9px; background: #0b0f15f2; border: 1px solid #ffffff33; white-space: nowrap; font-size: 12px; color: #c9d1dc; box-shadow: 0 2px 8px #000a; }
        .scrub span b { font-size: 15px; color: var(--hv-text); } .scrub span small { color: var(--hv-text2); font-size: 11px; }
        .pcar { display: flex; align-items: center; gap: 10px; margin-top: 10px; } .pcar small { color: var(--hv-text2); font-size: 11px; } .pcar .cs { display: flex; gap: 6px; flex-wrap: wrap; }
        .pcar button { font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: #ffffff10; border: 1px solid #ffffff22; border-radius: 999px; padding: 7px 11px; cursor: pointer; } .pcar button.cur { color: #0b0f15; background: var(--hv-text); border-color: var(--hv-text); }
        /* charge mode: the choice and its value are one card; the panel under the buttons points at the chosen one. Blue like the
           Ready by line in the price chart (green there is the cheapest window) */
        .evmc { margin-top: 2px; } .evmc .card { --nx: 12%; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; padding: 4px; }
        .evmc .seg { display: flex; gap: 4px; } .evmc .seg button { flex: 1 1 0; min-width: 0; font: 600 14px/1.15 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 12px; padding: 11px 6px 10px; cursor: pointer; display: grid; gap: 4px; justify-items: center; align-content: center; position: relative; overflow: hidden; text-align: center; }
        .evmc .seg button small { font-size: 12px; font-weight: 500; color: var(--hv-text2); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .evmc .seg button.cur { background: #5cc8ff22; color: var(--hv-text); box-shadow: inset 0 0 0 1px #5cc8ff88; } .evmc .seg button.cur small { color: #a9e2ff; } .evmc .seg button:disabled { opacity: .45; cursor: default; }
        .evmc .opt { position: relative; display: grid; gap: 6px; margin-top: 9px; padding: 12px 14px; border-radius: 12px; background: #5cc8ff12; border: 1px solid #5cc8ff55; }
        .evmc .opt::before { content: ''; position: absolute; top: -7px; left: var(--nx); width: 12px; height: 12px; margin-left: -6px; transform: rotate(45deg); background: #172a38; border-left: 1px solid #5cc8ff55; border-top: 1px solid #5cc8ff55; }
        .evmc .opt label { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .evmc .rrow { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; } .evmc .rto { display: flex; align-items: center; gap: 6px; } .evmc .rto[hidden] { display: none; }
        .evmc .opt .rto > span { color: var(--hv-text); font-size: inherit; margin-right: 4px; } .evset .evsetb { padding: 8px 2px 4px; } .evset .evtop { margin-top: 12px; padding: 0 2px; min-height: 56px; } .evset .evtop[hidden], .evset .rrow[hidden], .evset .rhint[hidden] { display: none; }
        .evset .evprl, .evset .evday { margin-top: 12px; } .evset :is(.evprl, .evday) > span:first-child { display: grid; gap: 2px; } .evset :is(.evprl, .evday) small { color: var(--hv-text2); font-size: 12px; font-weight: 400; }
        .evset .evpin { display: flex; align-items: center; gap: 8px; color: var(--hv-text2); } .evset .evpin i { font-style: normal; min-width: 64px; } /* the inputs line up, whatever their unit */
        .evset input:is(.mp2, .rp2) { font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #0b0f1566; border: 1px solid #ffffff2a; border-radius: 10px; padding: 9px 10px; width: 90px; }
        .evset .evtop .crl { display: grid; gap: 2px; white-space: normal; flex: 1 1 auto; min-width: 0; } .evset .evtop .tg { flex: none; } .evset .evtop small { color: var(--hv-text2); font-size: 12px; font-weight: 400; } .evset .rrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; color: var(--hv-text); }
        .evset .rto { display: flex; align-items: center; gap: 6px; } .evset .rto b { min-width: 3.4em; text-align: center; font-size: 16px; font-variant-numeric: tabular-nums; } .evset .rhint { display: block; margin-top: 8px; color: var(--hv-text2); font-size: 12px; }
        .evset .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; }
        .evset .rclr { width: 32px; height: 32px; border-radius: 50%; border: 0; background: none; color: var(--hv-text2); font: 400 20px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 0; } .evset .rclr[hidden], .evset[hidden] { display: none; }
        .evmc .c7st:disabled { opacity: .35; cursor: default; }
        .evmc .rgo > span { display: grid; line-height: 1.15; } .evmc .rga, .evmc .rgo2 { display: flex; align-items: center; gap: 6px; } .evmc .rga[hidden], .evmc .rgo2[hidden] { display: none; }
        .evmc .rga b { min-width: 0; margin-right: 4px; } .evmc .rset:disabled { opacity: .4; cursor: default; } .evmc .rset { font: 600 14px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #ffffff14; border: 1px solid #ffffff26; border-radius: 999px; padding: 10px 16px; cursor: pointer; }
        .evmc .rgo.ovr .rgo2 { padding: 3px; border-radius: 26px; box-shadow: inset 0 0 0 1.5px var(--hv-accent); background: color-mix(in srgb, var(--hv-accent) 8%, transparent); } .evmc .rgo.ovr .rgv { color: var(--hv-accent); } .evmc .rgo.ovr small { color: var(--hv-accent); } .evmc .rgo > span small { color: var(--hv-text2); font-size: 11.5px; font-weight: 500; }
        .evmc .rinfo { display: block; margin-top: 4px; }
        .rbar { position: relative; height: 10px; margin: 10px 0 22px; border-radius: 5px; background: #ffffff14; }
        .rbar > i:not(.rk) { position: absolute; top: 0; bottom: 0; } .rbar .r0 { left: 0; border-radius: 5px 0 0 5px; background: #c3ccd7; } .rbar .r1 { background: #4ade80; }
        .rbar .r2 { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--hv-accent) 40%, transparent) 0 4px, color-mix(in srgb, var(--hv-accent) 13%, transparent) 4px 8px); border-radius: 0 5px 5px 0; }
        .rbar .rk { position: absolute; top: -3px; height: 16px; width: 2px; margin-left: -1px; background: var(--hv-text); border-radius: 1px; } .rbar .rk.now { background: none; }
        .rbar .rk span { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); font: 600 11.5px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text2); white-space: nowrap; font-variant-numeric: tabular-nums; }
        .rbar .rk.to span { color: #4ade80; top: -17px; } .rbar { margin-top: 22px !important; } .rbar .rk.lim span { color: var(--hv-accent); } .rbar .rk.now span { left: 0; transform: none; }
        .rsum { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: var(--hv-text2); font-size: 12.5px; font-variant-numeric: tabular-nums; } .evmc .rsum .rc { color: var(--hv-accent); }
        .evmc .rclr { width: 32px; height: 32px; border-radius: 50%; border: 0; background: none; color: var(--hv-text2); font: 400 20px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 0; } .evmc .rclr[hidden] { display: none; }
        .evmc .rto b { min-width: 3.4em; text-align: center; font-size: 16px; font-variant-numeric: tabular-nums; }
        .evmc .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; } .evmc .opt span { color: var(--hv-text2); font-size: 12px; }
        .evmc .opt input { font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #0b0f1566; border: 1px solid #ffffff2a; border-radius: 10px; padding: 9px 10px; width: 110px; color-scheme: dark; }
        .evmc .seg button b { white-space: nowrap; } @media (max-width: 520px) { .evmc .seg button { font-size: 13px; padding: 10px 2px 9px; } .evmc .seg button small { font-size: 11px; } }
        .evmc.over .card { opacity: .5; } .evmc.off, .evovr.off { opacity: .4; pointer-events: none; }
        /* override: Normal follows the charge mode, Force charges now, Pause stops - always one tap away */
        .evovr { margin-top: 12px; display: grid; gap: 8px; } .evovr .seg3 { display: flex; gap: 4px; padding: 3px; border-radius: 12px; background: #0b0f1555; }
        .evovr .seg3 button { flex: 1; font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: none; border: 0; border-radius: 9px; padding: 10px 6px; cursor: pointer; position: relative; overflow: hidden; }
        .evovr .seg3 button.cur { background: #ffffff1f; color: var(--hv-text); } .evovr.on .seg3 button.cur { background: #4ade80; color: #0b0f15; } .evovr.pause .seg3 button.cur { background: #ffcf5c; color: #0b0f15; }
        .evovr .ovn { color: #c9d1dc; font-size: 12px; } .evovr .ovn:empty { display: none; } .evovr.on .ovn { color: #a7f3c0; } .evovr.pause .ovn { color: #ffe08a; }
        .evtop { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        /* "More about ...": grouped lists, a phase table */
        .evlist h5 { margin: 14px 4px 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); }
        .evlist .grp { border-radius: 12px; background: #ffffff0a; border: 1px solid #ffffff12; overflow: hidden; }
        .evlist .r { display: flex; justify-content: space-between; align-items: baseline; gap: 14px; padding: 10px 12px; cursor: pointer; } .evlist .r + .r { border-top: 1px solid #ffffff10; }
        .evlist .r span { color: #c9d1dc; } .evlist .r b { font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; } .evlist .r.w b { color: #ffcf5c; } .evlist .r:hover { background: #ffffff08; }
        .evph { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; } .evph th, .evph td { padding: 9px 10px; text-align: right; } .evph th { color: var(--hv-text2); font-weight: 500; font-size: 12px; }
        .evph tr > th:first-child { text-align: left; color: #c9d1dc; font-size: 14px; } .evph tr + tr { border-top: 1px solid #ffffff10; } .evph td { cursor: pointer; font-weight: 600; }
        .evlist .rest { margin-top: 14px; } .evlist .rest summary { cursor: pointer; color: var(--hv-text2); font-size: 13px; padding: 6px 4px; } .evlist .rest .grp { margin-top: 6px; } .evlist .rest .r span { font-size: 13px; }
        .pchart .dll { stroke: #5cc8ff; stroke-width: 1.5; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
        .evx .dot { width: 8px; height: 8px; border-radius: 50%; background: #5f6b78; flex: none; } .evx .dot.on { background: #4ade80; box-shadow: 0 0 8px #4ade80; } .evx .dot.mid { background: #5cc8ff; }
        .evx h4 { margin: 14px 2px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); }
        .evhero { display: grid; gap: 0; padding: 14px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; }
        .evhero.on { border-color: #4ade8099; background: #4ade8014; } .evhero.mid { border-color: #5cc8ff66; }
        .evbig { display: flex; align-items: center; gap: 12px; min-width: 0; } .evbig > div { display: grid; gap: 3px; min-width: 0; } .evbig b { font-size: 20px; text-transform: capitalize; } .evbig small { color: var(--hv-text2); }
        .evico ha-icon, .evico2 ha-icon { --mdc-icon-size: 30px; display: flex; color: var(--hv-text2); } .evico .pic { position: static; display: block; height: 30px; width: auto; max-width: 88px; object-fit: contain; } .evico .pic.tint { color: var(--hv-text2); } .evhero.on .evico .pic.tint { color: #4ade80; } .evhero.on .evico ha-icon { color: #4ade80; }
        .evkw { display: grid; justify-items: end; gap: 3px; } .evkw b { font-size: 26px; font-variant-numeric: tabular-nums; white-space: nowrap; } .evkw small { color: var(--hv-text2); }
        .evgrid.cost { grid-template-columns: repeat(2, 1fr); }
        .evsess, .evgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; } .evsess { margin-top: 8px; }
        .evt { display: grid; gap: 3px; text-align: left; font: inherit; color: var(--hv-text); background: #ffffff0d; border: 1px solid #ffffff14; border-radius: 12px; padding: 10px 12px; cursor: pointer; }
        .evt small { color: var(--hv-text2); font-size: 11px; } .evt b { font-size: 17px; font-variant-numeric: tabular-nums; } .evt span { color: var(--hv-text2); font-size: 12px; min-height: 1em; white-space: pre-line; }
        .evt.evwarn { border-color: #ffcf5c99; } .evt.evwarn b { color: #ffcf5c; }
        .everr { margin-top: 8px; padding: 10px 12px; border-radius: 12px; background: #ff6b5c22; border: 1px solid #ff6b5c66; color: #ffb4a8; }
        .evcar { padding: 14px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; }
        .evbat { position: relative; height: 54px; border-radius: 14px; background: #ffffff12; overflow: hidden; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; }
        .evbat .fill { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #2f9e5e, #4ade80); transition: width .6s ease; }
        .evbat.low .fill { background: linear-gradient(90deg, #b45309, #f59e0b); } .evbat.on .fill { background-size: 200% 100%; background-image: linear-gradient(90deg, #2f9e5e, #4ade80, #2f9e5e); animation: evflow 2.4s linear infinite; }
        @keyframes evflow { to { background-position: -200% 0; } }
        .evbat .tgt { position: absolute; top: 0; bottom: 0; width: 28px; margin-left: -14px; padding: 0; border: 0; background: none; cursor: pointer; z-index: 1; }
        .evbat .tgt::before { content: ''; position: absolute; left: 13px; top: 6px; bottom: 6px; width: 2px; background: color-mix(in srgb, var(--hv-text) 85%, transparent); border-radius: 1px; }
        .evbat .tgt span { position: absolute; right: 18px; top: 50%; transform: translateY(-50%); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); white-space: nowrap; text-shadow: 0 1px 3px #000b; }
        .evbat b, .evbat span { position: relative; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px #0009; } .evbat span { font-size: 12px; font-weight: 600; color: #c9d1dc; margin-right: 6px; }
        .evline { font-size: 15px; }
        .evline { margin-top: 10px; color: #c9d1dc; } .evcar + .evgrid { margin-top: 10px; }
        .evpills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } .evpills .pl { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #c9d1dc; background: #ffffff10; border: 1px solid #ffffff1c; border-radius: 999px; padding: 8px 12px; cursor: pointer; }
        .evpills .pl.warn2 { color: #ffcf5c; border-color: #ffcf5c88; background: #ffcf5c14; }
        .evmore { margin-top: 10px; } .evcost { margin-top: 14px; } .evcost + .evmore { margin-top: 2px; } .evmore summary { cursor: pointer; color: var(--hv-text2); font-size: 13px; padding: 6px 2px; list-style: none; } .evmore summary::before { content: '▸ '; } .evmore[open] summary::before { content: '▾ '; } .evmore .evgrid { margin-top: 6px; }
        .evupd { display: block; margin-top: 10px; color: #6f7b88; font-size: 11px; text-align: right; }
        /* the car */
        .car3 { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; color: #eef2f6; } /* one column as wide as the window, never as wide as what is in it */
        .car3 .c3name { margin: 6px 0 0; font-size: 20px; font-weight: 600; letter-spacing: .01em; text-align: center; }
        .c3none { --mdc-icon-size: 120px; color: #2c3644; position: relative; z-index: 1; }
        .c3list { border-radius: 16px; background: #ffffff0a; overflow: hidden; }
        .cr { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 0 12px 0 16px; font: inherit; font-size: 15px; color: #eef2f6; background: none; border: 0; text-align: left; cursor: pointer; box-sizing: border-box; }
        .cr[hidden] { display: none; } .c3list > * + * { border-top: 1px solid #ffffff10; }
        .crl { flex: 1 0 auto; white-space: nowrap; } .crv { flex: 0 1 auto; min-width: 0; color: #8d99a8; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cr .cv { width: 20px; height: 20px; color: #5d6876; flex: none; transition: transform .2s; }
        .c3more { margin: 0; } .car3 .c3more > summary.cr { list-style: none; font-size: 15px; color: #eef2f6; padding: 0 12px 0 16px; } .c3more summary::-webkit-details-marker { display: none; } .c3more summary::before { content: none !important; }
        .c3more[open] summary .cv { transform: rotate(90deg); } .c3more .evlist { padding: 4px 12px 12px; }
        .cr .cri { --mdc-icon-size: 20px; display: flex; color: #8d99a8; flex: none; }
        .c7head { position: relative; z-index: 2; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 0 12px; padding: 4px 4px 0; pointer-events: none; } .c7head .c7sum { pointer-events: auto; } .c7head > * { min-width: 0; } /* a narrow phone: "Updated" goes under the name, never wider than the window */
        .car7 .c7car { margin-top: calc(6px - var(--lift, 0px)); } .car7.lifted .c7head { text-shadow: 0 1px 6px #000c; } /* image_lift: the picture slides up under the name */
        .c7t { min-width: 0; } .car7 .c3name { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -.01em; text-align: left; }
        .c7upd { color: #6f7b88; font-size: 12.5px; white-space: nowrap; margin-top: 8px; }
        .c7sum { display: flex; align-items: center; gap: 8px; margin-top: 6px; font: inherit; color: #eef2f6; background: none; border: 0; padding: 0; cursor: pointer; }
        .c7sum b { font-size: 19px; font-weight: 600; font-variant-numeric: tabular-nums; } .car7.on .c7sum b, .car7.on .c7bolt { color: #30d158; }
        .c7cell { position: relative; width: 30px; height: 15px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #8d99a8; margin-right: 3px; }
        .c7cell::after { content: ''; position: absolute; right: -4px; top: 4px; width: 2.5px; height: 7px; border-radius: 0 2px 2px 0; background: #8d99a8; }
        .c7cell i { position: absolute; left: 3px; top: 3px; bottom: 3px; width: calc((100% - 6px) * var(--bat, 0)); min-width: 2px; border-radius: 2px; background: #eef2f6; }
        .car7.on .c7cell i { background: #30d158; } .car7.low:not(.on) .c7cell i { background: #ffcf5c; }
        .c7bolt { --mdc-icon-size: 18px; display: flex; } .c7bolt[hidden] { display: none; }
        .c7say { margin: 4px 0 0; font-size: 14.5px; color: #8d99a8; }
        .c7car { position: relative; height: 250px; display: grid; place-items: center; background: none; border: 0; padding: 0; margin: 6px 0 2px; cursor: pointer; }
        .c7car::after { content: ''; position: absolute; left: 18%; right: 18%; bottom: 10px; height: 26px; border-radius: 50%; background: radial-gradient(closest-side, #000000a6, #0000); }
        .c7pic { position: relative; z-index: 1; max-width: 100%; max-height: 240px; object-fit: contain; } .c7pic[hidden] { display: none; }
        .c7bar { position: relative; display: block; width: calc(100% - 8px); height: 8px; margin: 4px 4px 30px; padding: 0; border: 0; border-radius: 4px; background: #ffffff1a; cursor: pointer; }
        .c7bar .f { position: absolute; left: 0; top: 0; bottom: 0; width: calc(100% * var(--bat, 0)); border-radius: 4px; background: #eef2f6; transition: width .6s ease; }
        .car7.on .c7bar .f { background: linear-gradient(90deg, #1f9d55, #30d158 60%, #8af0ac 80%, #30d158); background-size: 300% 100%; animation: c7flow 2.6s linear infinite; }
        .car7.low:not(.on) .c7bar .f { background: #ffcf5c; }
        @keyframes c7flow { from { background-position: 100% 0; } to { background-position: -200% 0; } }
        @media (prefers-reduced-motion: reduce) { .car7.on .c7bar .f { animation: none; background: #30d158; } }
        .c7bar .k { position: absolute; top: 50%; left: calc(100% * var(--lim, 1)); width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: #c3ccd7; box-shadow: 0 0 0 3px #1c2129; }
        .c7bar .k[hidden] { display: none; }
        .c7bar { margin-bottom: 40px; touch-action: none; outline: none; } .c7bar:focus-visible .k { box-shadow: 0 0 0 3px #1c2129, 0 0 0 5px var(--hv-accent); }
        .c7bar .k { width: 22px; height: 22px; margin: -11px 0 0 -11px; cursor: grab; } .c7bar.drag .k { cursor: grabbing; transform: scale(1.15); background: #fff; }
        .c7bar .kt { position: absolute; top: 18px; left: calc(100% * var(--lim, 1)); transform: translateX(-50%); font-size: 14px; font-weight: 600; color: #c3ccd7; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
        .c7bar .kt[hidden] { display: none; } .c7bar.drag .kt { color: #fff; }
        .c9adv { margin-bottom: 18px; border-radius: 16px; background: #ffffff0a; min-width: 0; max-width: 100%; contain: inline-size; } /* its width is the window's, never what it holds (WebKit sized it by its folded content) */ .c9adv > summary { list-style: none; } .c9adv > summary::-webkit-details-marker { display: none; }
        .c9adv[open] > summary .cv { transform: rotate(90deg); } .c9advb { padding: 6px 12px 4px; } .c9advb .c9tog { margin-bottom: 14px; }
        .c7st { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #ffffff12; color: #eef2f6; font: 400 22px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; display: grid; place-items: center; padding: 0; }
        .c7st:disabled { opacity: .35; cursor: default; }
        .c7ctl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin: 0 0 18px; }
        .qs { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 0 16px; border-radius: 32px; border: 0; background: #ffffff12; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; min-width: 0; transition: background .2s, color .2s; }
        .qs ha-icon { --mdc-icon-size: 24px; display: flex; flex: none; color: #c3ccd7; } .qs span { display: grid; min-width: 0; }
        .qs b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .qs small { font-size: 13px; color: #8d99a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qs.on { background: var(--hv-accent); color: #241703; } .qs.on ha-icon, .qs.on small { color: #241703; } .qs.on small { opacity: .75; }
        .qs:disabled { opacity: .4; cursor: default; }
        .c7sec h5 { margin: 0 8px 8px; font-size: 13px; font-weight: 600; color: #8d99a8; }
        .c7sw .tg { position: relative; flex: none; width: 44px; height: 26px; border-radius: 13px; background: #ffffff26; transition: background .2s; }
        .c7sw .tg::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #eef2f6; box-shadow: 0 1px 3px #0006; transition: transform .2s; }
        .c7sw.on .tg { background: var(--hv-accent); } .c7sw.on .tg::after { transform: translateX(18px); }
        .c7sw.na, .c7tmp.na { opacity: .45; } .c7sw .crv:empty { display: none; }
        .c7tmp { cursor: default; gap: 4px; }
        .c7looks { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 4px; margin: 0 0 18px; padding: 4px; border-radius: 22px; background: #ffffff08; }
        .c7l[aria-selected="true"] { background: #ffffff17; box-shadow: inset 0 0 0 1px #ffffff14; }
        .c7li { position: relative; display: flex; } .c7l.oppend .c7li::after { content: ''; position: absolute; left: -9px; top: -3px; width: 7px; height: 7px; border-radius: 50%; background: var(--hv-accent); animation: oppulse 1.2s ease-in-out infinite; }
        .qs.opgo { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--hv-accent) 60%, transparent); } .qs.opgo small, .c9dial.opgo .out, .c7bar.opgo .kt, .c7upd.opgo { color: var(--hv-accent); } .qs.opok small { color: #4ade80; } .qs.opbad small, .c7upd.opbad { color: #ff6b6b; }
        .qs.opgo small::before, .c7upd.opgo::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 6px; vertical-align: -1px; border: 2px solid color-mix(in srgb, var(--hv-accent) 27%, transparent); border-top-color: var(--hv-accent); border-radius: 50%; animation: opspin .9s linear infinite; }
        .c9t.opgo { box-shadow: 0 0 0 2px var(--hv-accent); animation: oppulse 1.2s ease-in-out infinite; } .c7bar.opgo .k { background: var(--hv-accent); animation: oppulse 1.2s ease-in-out infinite; }
        .qs.on.opgo, .qs.on.opok, .qs.on.opbad { box-shadow: none; } .qs.on.opgo small, .qs.on.opok small, .qs.on.opbad small { color: #241703; opacity: 1; font-weight: 600; } .qs.on.opgo small::before { border-color: #24170333; border-top-color: #241703; }
        @keyframes opspin { to { transform: rotate(360deg); } } @keyframes oppulse { 50% { opacity: .45; } }
        @media (prefers-reduced-motion: reduce) { .qs.opgo small::before, .c7upd.opgo::before, .c7l.oppend .c7li::after, .c9t.opgo, .c7bar.opgo .k { animation: none; } }
        .c7li em { position: absolute; top: -4px; right: -10px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 9px; background: #ffcf5c; color: #2a1f00; font: 700 11.5px/18px var(--ha-font-family-body, Roboto, Noto, sans-serif); font-style: normal; text-align: center; } .c7li em[hidden] { display: none; }
        .c9stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-bottom: 18px; }
        .c9s[hidden] { display: none; } .c9s { display: grid; justify-items: start; gap: 2px; padding: 12px 14px; border: 0; border-radius: 18px; background: #ffffff0b; color: #eef2f6; font: inherit; text-align: left; cursor: pointer; min-width: 0; }
        .c9s ha-icon { --mdc-icon-size: 20px; display: flex; color: #8d99a8; margin-bottom: 6px; }
        .c9s b { font-size: 24px; font-weight: 600; letter-spacing: -.01em; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-variant-numeric: tabular-nums; }
        .c9s b span { font-size: 14px; font-weight: 500; color: #8d99a8; margin-left: 4px; } .c9s small { font-size: 12.5px; color: #8d99a8; }
        .c9tog { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 12px 6px; margin-bottom: 20px; }
        .c9t { display: grid; justify-items: center; gap: 7px; padding: 0; border: 0; background: none; color: #c3ccd7; font: inherit; cursor: pointer; min-width: 0; }
        .c9t > span { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: #ffffff12; transition: background .2s, color .2s; }
        .c9t ha-icon { --mdc-icon-size: 26px; display: flex; } .c9t small { font-size: 12.5px; line-height: 1.2; text-align: center; color: #8d99a8; }
        .c9t.on > span { background: var(--hv-accent); color: #241703; } .c9t.on small { color: var(--hv-accent); } .c9t.na { opacity: .35; cursor: default; }
        .c9dial { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; margin: 4px 4px 18px; text-align: center; container-type: inline-size; }
        .c9dial b { display: block; font-size: min(56px, 17cqw); font-weight: 300; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; } .c9dial.on b { color: var(--hv-accent); }
        .c9dial small { display: block; margin-top: 6px; font-size: 13.5px; color: #8d99a8; } .c7st.c9big { width: 56px; height: 56px; font-size: 28px; }
        .c9car { position: relative; width: 190px; margin: 0 auto 6px; } .c9car.spic { width: auto; height: 300px; display: grid; place-items: center; }
        .c9car.spic img.c9stat { position: static; inset: auto; width: auto; height: auto; max-height: 300px; max-width: 100%; object-fit: contain; cursor: pointer; pointer-events: auto; } /* not the card's full-size picture rule */ .c9car.spic .c9lock { left: auto; right: 4px; top: 6px; transform: none; } .c9top { display: block; width: 100%; height: auto; overflow: visible; }
        .c9top .body { fill: #ffffff0d; stroke: #8d99a8; stroke-width: 1.5; } .c9top .wh { fill: #2c3644; } .c9top .glass { fill: #ffffff14; }
        .c9top .pt { cursor: pointer; transition: transform .35s ease, fill .2s, stroke .2s; } .c9top .pt.none { display: none; }
        .c9top .hood, .c9top .boot { fill: #ffffff08; stroke: #5d6876; stroke-width: 1; } .c9top .roof { fill: #ffffff12; stroke: #5d6876; stroke-width: 1; }
        .c9top .hood.open, .c9top .boot.open, .c9top .roof.open { fill: #ffcf5c40; stroke: #ffcf5c; stroke-width: 2; }
        .c9top .door { stroke: #c3ccd7; stroke-width: 5; stroke-linecap: round; } .c9top .door.open { stroke: #ffcf5c; }
        .c9top .door.open[data-p$="left"] { transform: rotate(32deg); } .c9top .door.open[data-p$="right"] { transform: rotate(-32deg); }
        .c9top .win { stroke: #5d6876; stroke-width: 3; stroke-linecap: round; } .c9top .win.open { stroke: #ffcf5c; stroke-dasharray: 4 4; }
        .c9top .lamp { fill: #3a4452; } .c9top .lamp.open { fill: var(--hv-accent); filter: drop-shadow(0 0 4px var(--hv-accent)); }
        .c9lock { position: absolute; left: 50%; top: 56%; transform: translate(-50%, -50%); width: 46px; height: 46px; border-radius: 50%; border: 0; display: grid; place-items: center; background: #1c2129; color: #c3ccd7; box-shadow: 0 0 0 1.5px #5d6876; cursor: pointer; z-index: 1; }
        .c9lock[hidden] { display: none; } .c9lock ha-icon { --mdc-icon-size: 22px; display: flex; } .c9lock.c3alert { color: #ffcf5c; box-shadow: 0 0 0 2px #ffcf5c; }
        .c9say { margin: 6px 0 18px; text-align: center; font-size: 15px; color: #c3ccd7; } .c9say.c3alert { color: #ffcf5c; }
        .c9hint { margin: -10px 6px 18px; font-size: 12.5px; line-height: 1.35; color: #8d99a8; }
        .c9foot { margin: -6px 4px 14px; font-size: 12.5px; color: #6f7b88; } .c9foot:empty { display: none; }
        .c7sec[hidden] { display: none; } .c7sec > * + * { margin-top: 0; } .c7sec .c3list { margin-bottom: 18px; } .c7vals .cr.c3alert .crv { color: #ffcf5c; }
        .c7l { display: grid; justify-items: center; align-content: start; gap: 3px; padding: 10px 2px 8px; font: inherit; color: #eef2f6; background: none; border: 0; border-radius: 14px; cursor: pointer; min-width: 0; } .c7l[hidden] { display: none; }
        .c7l ha-icon { --mdc-icon-size: 28px; display: flex; color: #c3ccd7; } .c7li { margin-bottom: 6px; }
        .c7l b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .c7l small { font-size: 13px; color: #8d99a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; min-height: 1.25em; }
        .c7l.c3on ha-icon, .c7l.c3on b { color: var(--hv-accent); } .c7l.c3alert ha-icon, .c7l.c3alert b, .c7l.c3alert small { color: #ffcf5c; } .c7l.c7go ha-icon, .c7l.c7go small { color: #30d158; }
        .c7l:focus-visible { outline: 2px solid var(--hv-accent); outline-offset: 2px; }
        .compact .c7car { height: 190px; } .compact .c7pic { max-height: 182px; } .compact .car7 .c7car { margin-top: calc(6px - var(--lift, 0px) * .76); } .compact .car7 .c3name { font-size: 22px; } .compact .c7l ha-icon { --mdc-icon-size: 26px; }
        .door { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 1; }
        .door polygon { pointer-events: all; cursor: pointer; vector-effect: non-scaling-stroke; stroke-linejoin: round; transition: fill-opacity .4s ease, stroke-opacity .4s ease; }
        .door.shut polygon { fill: #4a515b; fill-opacity: 1; stroke: #14181e; stroke-opacity: 1; stroke-width: 1.5; } /* closed: a solid door, no light rim (that read as an opening) */
        .door.open polygon { fill: #4a515b; fill-opacity: calc(var(--o, 0) * .9); stroke: #ffffff; stroke-opacity: 1; stroke-width: 2.5; } /* open: a bright white rim round the opening - not to be missed */
        .door.moving polygon { fill: #23272d; fill-opacity: .55; stroke: #ffcf5c; stroke-width: 2; stroke-dasharray: 5 4; animation: doorpulse 1.2s ease-in-out infinite; }
        @keyframes doorpulse { 50% { fill-opacity: .2; } }
        .door.unavailable polygon { fill: #23272d; fill-opacity: .4; stroke: #ff6b5c; stroke-width: 1.5; stroke-dasharray: 2 3; }
        .cov.hasdoor { opacity: 0; pointer-events: none; }
        .cov { position: absolute; width: 44px; height: 48px; margin: -24px 0 0 -22px; border: 0; border-radius: 10px; background: none; display: grid; place-items: center; padding: 0;
          cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cov svg { width: 28px; height: 36px; overflow: visible; filter: drop-shadow(0 0 1.5px #000) drop-shadow(0 2px 3px #000c); }
        .cov { transition: opacity .2s; } .cov.hl { background: color-mix(in srgb, var(--hv-accent) 20%, transparent); outline: 2.5px solid var(--hv-accent); outline-offset: 1px; } .cov.dim, .door.dim { opacity: .28; } /* the curtains the chosen side moves */
        .compact .cov svg { scale: .55 .8; } /* small screens: slimmer shades so neighbours don't overlap; the tap area stays full size */
        .croom { position: absolute; transform: translate(-50%, -50%); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text);
          background: #0b0f15e6; border: 1px solid #9fd3ff88; border-radius: 999px; padding: 6px 10px; cursor: pointer; white-space: nowrap; box-shadow: 0 2px 6px #000a; }
        /* Curtain shortcuts: one button in the corner -> panel (house + compass ring, open/close, scenes) */
        .cfab[hidden] { display: none; }
        .cfab { position: absolute; width: 60px; height: 60px; border-radius: 50%; border: 1px solid #ffffff33; background: #0b0f15a6; color: var(--hv-text); -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5);
          display: grid; place-items: center; padding: 0; cursor: pointer; pointer-events: auto; box-shadow: 0 3px 12px #000b; touch-action: manipulation; -webkit-tap-highlight-color: transparent; z-index: 7; }
        .cfab svg { width: 40px; height: 40px; }
        .compact .cfab.on { display: none; } /* phone: the panel sits in the bar; tap outside closes it */
        .cfab.on { background: var(--hv-accent); border-color: var(--hv-accent); } .cfab.on svg g:first-child { stroke: var(--hv-on-accent); }
        .compact .cfab { width: 48px; height: 48px; } .compact .cfab svg { width: 32px; height: 32px; }
        .cpanel { position: absolute; pointer-events: auto; z-index: 8; background: #10161fb8; border: 1px solid #ffffff2e; box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); color: var(--hv-text);
          font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); display: grid; gap: 12px; padding: 14px; box-sizing: border-box; --mini: 250px;
          }
        .cpanel.pop { width: 560px; grid-template-columns: auto 1fr; align-items: center; column-gap: 18px; border-radius: 22px; transform-origin: 30px 100%; animation: cpop .18s ease-out; }
        .cpanel.bottom { left: 0; right: 0; bottom: 0; border-radius: 22px 22px 0 0; padding-bottom: 18px; --mini: min(46vw, 220px); grid-template-columns: auto 1fr; align-items: center; animation: cup .2s ease-out; }
        .cpanel.bottom .mini, .cpanel.pop .mini { grid-row: span 2; } .cpanel.pop .tgt { align-self: end; } .cpanel.pop .big { align-self: start; }
        .cpanel.side { left: 0; top: 0; bottom: 0; width: 200px; border-radius: 0 22px 22px 0; --mini: 168px; align-content: center; gap: 8px; padding: 10px 14px; animation: cside .2s ease-out; }
        @keyframes cpop { from { opacity: 0; scale: .85; } } @keyframes cup { from { translate: 0 100%; } } @keyframes cside { from { translate: -100% 0; } }
        .cpanel .mini { position: relative; width: var(--mini); height: var(--mini); justify-self: center; }
        .cpanel .ring { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
        .cpanel .mh { position: absolute; left: 50%; top: 50%; width: 66%; translate: -50% -50%; overflow: hidden; border-radius: 8px; cursor: pointer; border: 0; padding: 0; background: none;
          transition: filter .2s; filter: brightness(.75) saturate(.8); }
        .cpanel .mh.sel { filter: none; outline: 2.5px solid var(--hv-accent); outline-offset: 3px; }
        .cpanel .mh .mw { position: absolute; } .cpanel .mh img { width: 100%; height: 100%; display: block; }
        .cpanel .dir { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 2px solid #c9d1dc; background: #0b0f15; color: var(--hv-text);
          font: 800 17px/1 Roboto, Noto, sans-serif; display: grid; place-items: center; padding: 0; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cpanel .dir.sel { background: var(--hv-accent); border-color: var(--hv-accent); color: var(--hv-on-accent); box-shadow: 0 0 0 5px color-mix(in srgb, var(--hv-accent) 25%, transparent); }
        .cpanel .sun { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; pointer-events: none; }
        .cpanel .tgt { text-align: center; font-size: 13px; font-weight: 600; color: var(--hv-accent); letter-spacing: .02em; }
        .cpanel .big { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .cpanel .big button { position: relative; height: 76px; border-radius: 18px; border: 1px solid #ffffff14; background: #ffffff1c; color: var(--hv-text); display: grid; place-items: center; align-content: center; gap: 4px;
          font: 600 12px/1 Roboto, Noto, sans-serif; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .cpanel .big button:disabled { opacity: .3; cursor: default; }
        .cpanel.plain { grid-template-columns: 1fr; width: auto; min-width: 280px; } .cpanel .big button ha-icon { --mdc-icon-size: 30px; }
        .cpanel .big button svg { width: 32px; height: 40px; overflow: visible; }
        .cpanel .scn { display: flex; justify-content: center; gap: 10px; border-top: 1px solid #ffffff1a; padding-top: 10px; }
        .cpanel .scn button { position: relative; display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px 0 10px; border-radius: 999px; border: 1px solid #ffffff26;
          background: #ffffff0d; color: var(--hv-text); font: 600 13px/1 Roboto, Noto, sans-serif; cursor: pointer; }
        .cpanel .scn button.last { border-color: #9fd3ff; background: #9fd3ff1f; }
        .cpanel .scn svg { width: 24px; height: 24px; }
        .cpanel.side .big button { height: 54px; font-size: 11px; } .cpanel.side .big button svg { width: 22px; height: 28px; } .cpanel.side .big { gap: 6px; } .cpanel.side .scn { padding-top: 6px; } .cpanel.side .tgt { display: none; }
        /* Cameras layer */
        .stage:not(.camopen) .camdim { display: none; } /* dim the house only while one camera is maximised */
        .camdot { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px #000a; pointer-events: none; }
        .camdim { position: absolute; inset: 0; background: #05080cad; pointer-events: none; }
        .camlines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
        .cam { position: absolute; width: 17%; aspect-ratio: 16 / 9; transform: translate(-50%, -50%); border-radius: 10px; overflow: hidden; background: #0b0f15;
          border: 1.5px solid #ffffffcc; box-shadow: 0 4px 14px #000c; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
          z-index: 4; } /* a picture is on top of everything on the plan: the garage doors (1), the charger's label (3) */
        .cam .v, .camfull .v { position: absolute; inset: 0; pointer-events: none; }
        .cam .v > *, .camfull .v > * { width: 100%; height: 100%; display: block; --ha-card-border-radius: 0; --ha-card-border-width: 0; }
        .cam img, .camfull img { width: 100%; height: 100%; object-fit: cover; }
        .cam .n, .camfull .n { position: absolute; left: 6px; bottom: 6px; font: 600 11px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #fff;
          background: #000a; padding: 4px 7px; border-radius: 999px; }
        .cam .off { position: absolute; inset: 0; display: none; place-items: center; align-content: center; gap: 6px; background: repeating-linear-gradient(135deg, #151b24 0 10px, #10151c 10px 20px);
          color: #ff8a80; font: 600 12px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; }
        .cam.unavailable .off { display: grid; }
        .cam.unavailable { border-color: #ff8a8099; cursor: default; }
        .camfull { position: absolute; inset: 4% 3%; border-radius: 14px; overflow: hidden; background: #000; z-index: 11; box-shadow: 0 10px 40px #000; cursor: pointer; }
        .camfull .n { font-size: 14px; left: 12px; bottom: 12px; padding: 6px 10px; }
        .camfull .x { position: absolute; right: 10px; top: 10px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: #000a; color: #fff; font-size: 22px; cursor: pointer; }
        /* Motion layer */
        .mot { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer;
          touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .mot .d { width: 16px; height: 16px; border-radius: 50%; border: 2px solid #ffffffaa; background: #0b0f15cc; box-shadow: 0 1px 4px #000c; position: relative; }
        .mot.occ .d { background: #3fc1c9; border-color: #e6fbfc; }
        .mot.mov .d::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 3px solid var(--hv-accent); animation: mpulse 1.4s ease-out infinite; }
        @keyframes mpulse { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
        .mot .t { font: 600 10px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #0b0f15cc; padding: 3px 6px; border-radius: 999px; white-space: nowrap; }
        .mot .t:empty { display: none; }
        .mot.unavailable .d { background: #0b0f15cc; border: 2px dashed #ff8a80; }
        .mot.unavailable .t { color: #ff8a80; }
        /* Warnings pinned on the house (rule.place -> manifest.places) */
        .wpin { position: absolute; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; border: 2px solid #fff; background: #ffcf5c; color: var(--hv-on-accent);
          display: grid; place-items: center; padding: 0; cursor: pointer; box-shadow: 0 2px 8px #000c; z-index: 4; }
        .wpin.crit { background: #ff6b5c; color: #fff; } .wpin.off { background: #b8c4d2; color: #14202e; }
        .wpin .pcnt { position: absolute; top: -7px; right: -7px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; border-radius: 9px; background: #fff; color: #14202e;
          font: 700 11px/18px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .wpin::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 3px solid currentColor; opacity: 0; animation: wpulse 2s ease-out infinite; }
        .wpin.crit::after { border-color: #ff6b5c; } .wpin:not(.crit)::after { border-color: #ffcf5c; } .wpin.off::after { border-color: #b8c4d2; }
        @keyframes wpulse { from { transform: scale(.8); opacity: .9; } to { transform: scale(1.8); opacity: 0; } }
        .wpin ha-icon { --mdc-icon-size: 20px; display: flex; }
        /* a pin that only shows is a bare symbol on the picture, like a sign on a map: no disc, no rim, no shadow box, no pulse -
           nothing that looks like a button. Offline is always the same grey "disconnected" symbol. Sized like the other markers. */
        .wpin.ind { width: 30px; height: 30px; margin: -15px 0 0 -15px; border: 0; border-radius: 0; background: none; box-shadow: none; color: #ffcf5c;
          cursor: default; pointer-events: none; z-index: 3; }
        .wpin.ind::after { display: none; } .wpin.ind.crit { color: #ff6b5c; background: none; } .wpin.ind.off { color: #d5dce5; background: none; }
        .wpin.ind ha-icon { --mdc-icon-size: 26px; filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 3px #000d); }
        /* the count in the icon's lower right corner, under an "-alert" icon's exclamation mark: by the symbol, not beside it */
        .wpin.ind .pcnt { top: 21px; right: auto; left: 20px; min-width: 0; height: auto; padding: 0; background: none; box-shadow: none; color: inherit;
          font: 700 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); text-shadow: 0 0 2px #000, 0 0 4px #000; }
        .it.ind { pointer-events: none !important; cursor: default; }
        /* the car's battery painted on its roof (style: roof): a decal in the roof's plane; amber under 40 %, red under 20 %, green while charging */
        .evroof { position: absolute; transform-origin: 0 0; white-space: nowrap; pointer-events: none; font: 700 1em/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          color: var(--hv-text); background: #0b0f15b8; padding: .14em .4em .12em; border-radius: .35em; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
        .evroof.lo { color: #ffcf5c; } .evroof.vlo { color: #ff6b5c; } .evroof.chg { color: #4ade80; } .evroof.na { opacity: .5; }
        .warnall { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
        .warnall button { position: static; }
        .sheet { position: absolute; inset: 0; background: #0005; display: flex; align-items: center; justify-content: center; z-index: 10; } /* flex, not grid: Safari takes the box's max-height in % from a grid's content-sized row, so a long window ran past the card */
        .sheet > .box { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; } .sheet > .box > h3 { flex: none; }
        .sheet > .box > .body { flex: 0 1 auto; min-height: 0; overflow: auto; margin: 0 -14px -14px; padding: 0 14px 14px; } /* out to the box's edges, so the scrollbar is at the edge and what glows is not cut */
        .sheet .box { background: #131a23c4; border: 1px solid #ffffff2e; box-shadow: 0 10px 40px #0009; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); border-radius: 16px; padding: 14px; min-width: 260px; max-width: 80%; max-height: 85%; overflow: hidden;
          color: var(--hv-text); font: 500 13px/1.3 var(--ha-font-family-body, Roboto, Noto, sans-serif); box-shadow: 0 10px 30px #000c; }
        .devl { display: grid; gap: 6px; min-width: min(340px, 80vw); }
        .devl .devh { margin: 10px 4px 0; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); } .devl .devh:first-child { margin-top: 0; }
        .devl .devg summary { cursor: pointer; margin: 10px 4px 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); } .devl .devg { display: grid; gap: 6px; } .devl .devg[open] { display: grid; } .devl .devg > .devr { width: 100%; box-sizing: border-box; margin-top: 6px; }
        .devr.na { cursor: default; } .devr.na.na b { color: #8d99a8 !important; background: none !important; border-color: transparent !important; font-weight: 500; } .devr.na > span { color: #c4ccd6; } .devr.ro { cursor: default; opacity: 1; } .devr.ro:disabled { color: var(--hv-text); } .devr.risky b { color: #ffcf5c; border-color: #ffcf5c66 !important; } .devr.act b { color: var(--hv-text); background: #ffffff14; border: 1px solid #ffffff22; border-radius: 999px; padding: 4px 10px; font-size: 12px; }
        .devr { display: flex; align-items: center; gap: 10px; font: inherit; color: var(--hv-text); background: #ffffff0d; border: 1px solid #ffffff1a; border-radius: 12px; padding: 10px 12px; cursor: pointer; text-align: left; }
        .devr ha-state-icon, .devr ha-icon { --mdc-icon-size: 22px; display: flex; color: var(--hv-text2); } .devr svg { width: 20px; height: 20px; color: var(--hv-text2); }
        .devr span { flex: 1; } .devr b { font-weight: 600; }
        .sn { display: block; font-size: 11.5px; font-weight: 500; color: #8d99a8; margin-top: 1px; font-variant-numeric: tabular-nums; } .sn:empty { display: none; } .sky .tile > .sn { margin: -4px 0 8px 30px; } .wn .sn { margin-top: 2px; }
        .sheet .box.media { width: min(560px, 92%); max-width: 92%; } .media [hidden] { display: none !important; }
        .media .mx-off { color: #ffcf5c; margin: 0 0 10px; } .media .body.down .mx-src, .media .down .mx-vol { opacity: .45; }
        .media .mx-now { display: grid; grid-template-columns: 72px 1fr auto; gap: 12px; align-items: center; padding: 10px; border-radius: 14px; background: #ffffff0d; margin-bottom: 6px; }
        .media .mx-now .art { width: 72px; height: 72px; border-radius: 10px; background: #ffffff14 center / cover no-repeat; display: grid; place-items: center; color: var(--hv-text); --mdc-icon-size: 40px; }
        .media .mx-now .art > svg, .media .mx-now .art > img { width: 40px; height: 40px; object-fit: contain; }
        .media .mx-src button.ic { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding-top: 12px; padding-bottom: 10px; }
        .media .mx-src button.ic > i { display: grid; place-items: center; font-style: normal; --mdc-icon-size: 30px; line-height: 0; }
        .media .mx-src button.ic > i > svg, .media .mx-src button.ic > i > img { width: 30px; height: 30px; object-fit: contain; }
        .media .mx-now .tx { display: grid; gap: 2px; min-width: 0; } .media .mx-now b { font-size: 16px; } .media .mx-now span, .media .mx-now small { color: var(--hv-text2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .media .mx-now .tr { display: flex; gap: 4px; } .media .mx-now .tr button, .media .mx-vol button { width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ffffff2a; background: #ffffff12; color: var(--hv-text); font-size: 22px; line-height: 1; display: grid; place-items: center; cursor: pointer; padding: 0; }
        .media h4 { margin: 12px 2px 8px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--hv-text2); }
        .media .mx-src { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }
        .media .mx-src button { font: 600 14px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #ffffff12; border: 1px solid #ffffff22; border-radius: 12px; padding: 14px 8px; cursor: pointer; position: relative; overflow: hidden; }
        .media .mx-src button.cur { background: var(--hv-accent); color: var(--hv-on-accent); border-color: var(--hv-accent); } .media .mx-src button.pend { border-color: var(--hv-accent); color: var(--hv-accent); animation: srcpend 1s ease-in-out infinite; } @keyframes srcpend { 50% { background: color-mix(in srgb, var(--hv-accent) 20%, transparent); } }
        .media .mx-vol { display: flex; align-items: center; gap: 8px; margin: 16px 0 6px; } .media .mx-vol input { flex: 1; accent-color: var(--hv-accent); height: 28px; }
        .media .mx-vol .vv { width: 44px; text-align: right; } .media .mx-vol .mute.on { background: var(--hv-accent); border-color: var(--hv-accent); color: var(--hv-on-accent); }
        .media .mx-row { margin-top: 10px; } .media .mx-row label { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--hv-text2); }
        .media .mx-row select { font: inherit; color: var(--hv-text); background: #ffffff12; border: 1px solid #ffffff2a; border-radius: 10px; padding: 10px; min-width: 200px; }
        .media .mx-pow { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; } /* power first: the first thing you reach for */
        .media .mx-pow button { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #ffffff12; border: 1px solid #ffffff2a; border-radius: 999px; padding: 10px 14px; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; position: relative; overflow: hidden; }
        .media .mx-pow button.on { border-color: #4ade80; } .media .mx-pow .alloff { margin-left: auto; }
        .media ha-icon { --mdc-icon-size: 20px; display: flex; }
        .sheet h3 { margin: 0 0 10px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
        .sheet h3 .evtt { display: inline-flex; align-items: center; } .evtpic { display: inline-flex; margin-right: 10px; } .evtpic .pic { width: 30px; height: 30px; border-radius: 6px; } .evtpic ha-icon { --mdc-icon-size: 26px; display: flex; color: #c3ccd7; }
        .sheet .x { background: none; border: 0; color: var(--hv-text2); font-size: 20px; cursor: pointer; }
        .sheet h3 .bk { display: flex; margin: -6px 4px -6px -8px; padding: 6px; border: 0; background: none; color: #c3ccd7; cursor: pointer; } .sheet h3 .bk svg { width: 22px; height: 22px; fill: currentColor; } .sheet h3 .bk + span { margin-right: auto; }
        .sheet .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 6px; }
        .sheet .grid button, .sheet .row button { font: inherit; color: var(--hv-text); background: #ffffff12; border: 1px solid #ffffff1f; border-radius: 10px; padding: 10px; cursor: pointer; text-align: left; }
        .sheet .wins { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; align-items: flex-start; } /* the sheet's content is centred: scenes, curtains, roof block */
        .sheet .win { display: grid; justify-items: center; gap: 6px; }
        /* a window, after Apple Home and Material 3 (2025): the whole window is the control (drag anywhere, the nearest edge
           follows), the curtain fill is where it is now, a soft shadow is where it is going. The edge has a slim bar with a gap
           around it (Material 3's handle: thin, high contrast, never covering the value), and the value shows while dragging. */
        .sheet .frame { position: relative; width: 84px; height: 164px; border-radius: 18px; background: linear-gradient(#6f93b3, #45627c); box-shadow: inset 0 0 0 1.5px #c9d1dc; touch-action: none; overflow: hidden; cursor: ns-resize; }
        .sheet .fab { position: absolute; left: 0; right: 0; background: repeating-linear-gradient(#b9c1cb 0 7px, #a5aeb9 7px 8px); transition: top .35s ease, height .35s ease; }
        .sheet .ghost { position: absolute; left: 0; right: 0; background: #0b0f158c; box-shadow: inset 0 0 0 1px #ffffff2e; pointer-events: none; opacity: 0; transition: opacity .2s ease; }
        .sheet .win.moving .ghost, .sheet .win.dragging .ghost { opacity: 1; } .sheet .win.dragging .fab { transition: none; }
        .sheet .h { position: absolute; left: 0; right: 0; height: 0; pointer-events: none; }
        .sheet .h i { position: absolute; left: 50%; top: 0; width: 16px; height: 3px; margin: -1.5px 0 0 -8px; border-radius: 2px; background: #1f2733; box-shadow: 0 0 0 2px #c9d1dc; transition: width .15s ease, margin .15s ease; }
        .sheet .h i svg { display: none; } .sheet .win.dragging .h.on i { width: 24px; margin-left: -12px; }
        .sheet .wpane { cursor: default; } .sheet .wpane .mull { position: absolute; inset: 0; background: linear-gradient(#c9d1dc, #c9d1dc) center / 1.5px 100% no-repeat, linear-gradient(#c9d1dc, #c9d1dc) center / 100% 1.5px no-repeat; }
        .sheet .wpane .sash { position: absolute; inset: 10px 10px 18px; border-radius: 6px; background: #b9c1cbe6; transform: perspective(160px) rotateX(24deg); transform-origin: 50% 100%; opacity: 0; transition: opacity .3s ease; }
        .sheet .wpane.open .sash { opacity: 1; } .sheet .wpane.open .mull { opacity: .35; }
        .sheet .wn { font-size: 11px; color: var(--hv-text2); } .sheet .wins.selecting .wn { cursor: pointer; color: #c9d1dc; }
        .sheet .chk { display: none; position: absolute; top: 6px; right: 6px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #ffffffb3; background: #0b0f1566; z-index: 2; cursor: pointer; }
        .sheet .wins.selecting .chk { display: block; } .sheet .win.picked .chk { background: #5cc8ff; border-color: #5cc8ff; }
        .sheet .win.picked .chk::after { content: ''; position: absolute; left: 5px; top: 1px; width: 5px; height: 10px; border: solid #0b0f15; border-width: 0 2px 2px 0; rotate: 45deg; }
        .sheet .win.picked .frame { box-shadow: inset 0 0 0 1px #ffffff33, 0 0 0 2px #5cc8ff; }
        /* while selecting, the room's scenes are out of play (they set every curtain, not the chosen ones) */
        .selmode .favs, .selmode details.more { opacity: .3; pointer-events: none; filter: saturate(.4); transition: opacity .2s ease; }
        .sheet .wsel { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; min-height: 34px; } .sheet .wsel [hidden] { display: none !important; }
        .sheet .wsel small { flex: 1; color: var(--hv-text2); font-size: 12px; } .sheet .wsel .go { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          color: var(--hv-text2); background: none; border: 0; border-radius: 999px; padding: 8px 10px; cursor: pointer; } .sheet .wsel .go svg { width: 18px; height: 18px; } .sheet .wsel .go:hover { color: var(--hv-text); }
        .sheet .wsel .go.on { color: #0b0f15; background: #5cc8ff; padding: 8px 14px; } .sheet .wsel .go.on svg { display: none; }
        .sheet .wsel .pick { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; background: #ffffff12; border: 1px solid #ffffff1c; }
        .sheet .wsel .pick button { font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text2); background: none; border: 0; border-radius: 999px; padding: 7px 12px; cursor: pointer; }
.sheet .wsel .pick button.cur { background: #5cc8ff; color: #0b0f15; }
        /* groups side by side on one line (wrapping when there is no room), each framed, with its title and a selector */
        .sheet .wins.grouped { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-items: stretch; }
        .sheet .wgrp { display: grid; align-content: start; gap: 10px; padding: 10px 12px 12px; border-radius: 18px; border: 1px solid #ffffff1f; background: #ffffff08; transition: border-color .2s ease, background .2s ease; }
        .sheet .wgrp.picked { border-color: #5cc8ff99; background: #5cc8ff0f; }
        .sheet .wgh { display: flex; align-items: center; justify-content: space-between; gap: 10px; } .sheet .wgh span { font-size: 12px; font-weight: 600; color: #c9d1dc; }
        .sheet .gpick { position: relative; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #ffffff66; background: none; padding: 0; cursor: pointer; flex: none; }
        .sheet .gpick::before { content: ''; position: absolute; inset: -11px; } /* a bigger area to tap */
        .sheet .gpick.some::after { content: ''; position: absolute; left: 4px; right: 4px; top: 8px; height: 2px; border-radius: 1px; background: #5cc8ff; }
        .sheet .gpick.on { background: #5cc8ff; border-color: #5cc8ff; } .sheet .gpick.on::after { content: ''; position: absolute; left: 6px; top: 2px; width: 5px; height: 10px; border: solid #0b0f15; border-width: 0 2px 2px 0; rotate: 45deg; }
        .sheet .wrow { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; align-items: flex-start; } .compact .sheet .wrow { gap: 10px; }
        .sheet .h b { position: absolute; left: 50%; top: -14px; translate: -50% -100%; padding: 4px 8px; border-radius: 8px; background: #f8fafc; color: #1f2733; font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif);
          white-space: nowrap; box-shadow: 0 2px 8px #0008; opacity: 0; transition: opacity .15s ease; font-variant-numeric: tabular-nums; } .sheet .win.dragging .h.on b { opacity: 1; }
        .sheet .frame { overflow: visible; } .sheet .frame .clip { position: absolute; inset: 0; border-radius: 18px; overflow: hidden; }
        .sheet .row { display: flex; gap: 6px; }
        .sheet .donebtn { position: relative; width: 100%; min-width: 240px; height: 64px; border-radius: 16px; border: 1px solid #ffffff1f; background: #22c55e2e; color: var(--hv-text); display: flex; align-items: center; justify-content: center; gap: 10px;
          font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; } .sheet .donebtn.on { background: #ffffff12; } .sheet .donebtn ha-icon { --mdc-icon-size: 26px; }
        /* room sheet: favorite scenes as big icon buttons, the rest folded away */
        .sheet .favs { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 14px; } .sheet .favs button { min-width: 86px; padding: 6px 14px; white-space: nowrap; } .compact .sheet .favs button { min-width: 74px; height: 66px; padding: 6px 10px; }
        .compact .sheet .frame { height: 110px; } .compact .sheet .wins { gap: 10px; } /* low screens: the whole room fits without scrolling */
        .sheet .favs button { position: relative; height: 74px; border-radius: 16px; border: 1px solid #ffffff14; background: #ffffff1c; color: var(--hv-text); display: grid; place-items: center; align-content: center; gap: 5px;
          font: 600 12px/1.1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; padding: 6px; }
        .sheet .favs button.cur { border-color: #9fd3ff; background: #9fd3ff24; }
        .sheet .favs button svg { width: 26px; height: 32px; overflow: visible; } .sheet .favs ha-icon { --mdc-icon-size: 28px; }
        .sheet details.more { margin-top: 14px; border-top: 1px solid #ffffff1f; padding-top: 10px; }
        .sheet details.more summary { cursor: pointer; color: var(--hv-text2); font-size: 12px; list-style: none; text-align: center; } .sheet details.more summary::-webkit-details-marker { display: none; }
        .sheet details.more summary::before { content: '▸ '; } .sheet details.more[open] summary::before { content: '▾ '; } .sheet details.more .grid { margin-top: 8px; }
        .sheet .sub { color: var(--hv-text2); font-size: 12px; margin-left: 8px; font-weight: 500; }
        .sheet .room { margin-top: 12px; width: 100%; font: inherit; color: var(--hv-text); background: #ffffff12; border: 1px solid #ffffff1f; border-radius: 10px; padding: 10px; cursor: pointer; text-align: left; }
        /* curtain while it travels: the handles stay on the target, a dashed line shows where it is now */
        .sheet .frame .now { position: absolute; left: -3px; right: -3px; height: 0; border-top: 2px dashed #ffffffcc; pointer-events: none; display: none; }
        /* handles and the shadow: where it is going; the fabric: where it is */
        /* roof shade / roof window: own block, opening needs a long press (no accidental taps) */
        .sheet .sky { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
        .sheet .wins + .sky, .sheet .sky.sep { margin-top: 14px; border-top: 1px solid #ffffff1f; padding-top: 12px; }
        .sheet .sky .tile { background: #ffffff0d; border: 1px solid #ffffff1f; border-radius: 12px; padding: 10px 12px; display: grid; gap: 8px; min-width: 200px; flex: 1; }
        .sheet .sky .hd { display: flex; align-items: center; gap: 8px; font-weight: 600; } .sheet .sky .hd svg { width: 22px; height: 22px; flex: none; }
        .sheet .sky .st { color: var(--hv-text2); font-size: 12px; font-weight: 500; margin-left: auto; }
        .sheet .sky .row button { flex: 1; text-align: center; position: relative; overflow: hidden; }
        .sheet .sky button.hold .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: color-mix(in srgb, var(--hv-accent) 40%, transparent); pointer-events: none; }
        .sheet .sky button.hold.holding .fill { width: 100%; transition: width 1.2s linear; }
        .sheet .sky button.hold small { display: block; font-size: 10px; color: var(--hv-text2); font-weight: 500; }
        /* Attention list: only shown when something needs action (low battery, filter, ...) */
        .warn { position: absolute; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; z-index: 5; max-width: min(var(--warn-w, 260px), 45%); }
        .warn button { max-width: 100%; min-width: 0; } .warn button .txt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } /* long texts are cut; the full list shows them whole */
        .warn button, .warnall button { display: inline-flex; align-items: center; gap: 6px; font: 500 13px/1.2 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-on-accent);
          background: #ffcf5c; border: 0; border-radius: 999px; padding: 6px 12px 6px 8px; box-shadow: 0 2px 8px #000a; cursor: pointer; text-align: left; }
        .warn button.crit, .warnall button.crit { background: #ff6b5c; color: #fff; }
        .warn button.off, .warnall button.off { background: #b8c4d2; color: #14202e; }
        .warn ha-icon, .warnall ha-icon { --mdc-icon-size: 16px; display: flex; }
        /* Small screens: one badge with the count; tap = list of all warnings */
        /* same size and centre as the folded tab button: its size plus an invisible 6 px ring (the tab bar's padding + border) */
        .warn .wbadge { display: grid; place-items: center; position: relative; width: 58px; height: 58px; margin: 6px; padding: 0; border-radius: 50%; }
        .compact .warn .wbadge { width: 46px; height: 46px; }
        .wbadge ha-icon { --mdc-icon-size: 30px !important; } .compact .wbadge ha-icon { --mdc-icon-size: 24px !important; }
        .wbadge .cnt { z-index: 1; position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box; border-radius: 10px;
          background: #fff; color: #14202e; font: 700 12px/20px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .wbadge.crit::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 3px solid #ff6b5c; animation: wpulse 2s ease-out infinite; pointer-events: none; }
        .sheet .warnall { align-items: stretch; min-width: min(320px, 70vw); }
        .sheet .warnall button { justify-content: flex-start; padding: 10px 14px 10px 10px; font-size: 14px; }
              /* every item belongs to a tab and is only shown while that tab is open */
        .it:not(.vis), .wpin:not(.vis) { display: none !important; }
        .warn.left { align-items: flex-start; }
        .warn .wfold { width: 30px; height: 30px; padding: 0; justify-content: center; background: #0b0f15a6; color: var(--hv-text); border: 1px solid #ffffff2e; -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
        .modes.txt button { width: auto; min-width: 58px; padding: 0 16px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
        .modes.txt button .lbl { font: 600 14px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); white-space: nowrap; }
        .compact .modes.txt button { min-width: 46px; padding: 0 12px; } .compact .modes.txt button .lbl { font-size: 12px; }
        .modes[hidden] { display: none; }
        /* the Music link beside the tab bar: the same glass; on a phone a round button with a count, like the warnings */
        .navrow { position: absolute; display: flex; align-items: flex-start; gap: 10px; z-index: 5; max-width: calc(100% - 24px); }
        .navrow .modes { position: relative; z-index: auto; max-width: none; } /* the row limits the width; a share of the row squeezed the house button in a room */
        .mlink { position: relative; display: flex; align-items: center; gap: 12px; height: 70px; padding: 0 14px 0 6px; border-radius: 999px; background: #0b0f15a6; border: 1px solid #ffffff2e; color: var(--hv-text);
          -webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5); font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; touch-action: manipulation; flex: none; }
        .mlink .mi { width: 58px; height: 58px; display: grid; place-items: center; color: #c9d1dc; } .mlink svg { display: block; }
        .mlink .mtx { display: grid; gap: 2px; text-align: left; } .mlink .mtx b { font-size: 18px; font-weight: 500; } .mlink .mtx small { display: flex; align-items: center; gap: 4px; font-size: 16px; color: #b6c0cc; white-space: nowrap; }
        .mlink .mtx small svg { color: var(--hv-accent); }
        .mlink .mav { display: flex; } .mlink .mav:empty { display: none; }
        .mlink .mav > * { width: 40px; height: 40px; border-radius: 50%; margin-left: -10px; border: 2px solid #1b2026; background: #3a424c; color: var(--hv-text); display: grid; place-items: center; font: 600 16px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); object-fit: cover; }
        .mlink .mav > :first-child { margin-left: 0; } .mlink .mch { color: #9aa5b3; }
        .mlink .mcnt { display: none; }
        .roomview .mlink { display: none; }
        .compact .mlink { width: 58px; height: 58px; padding: 0; justify-content: center; border-radius: 50%; }
        .compact .mlink .mi { width: 46px; height: 46px; } .compact .mlink .mi svg { width: 24px; height: 24px; }
        .compact .mlink .mtx, .compact .mlink .mav, .compact .mlink .mch { display: none; }
        .compact .mlink:not(.none) .mcnt { display: block; position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #fff; color: #14202e; font: 700 12px/20px var(--ha-font-family-body, Roboto, Noto, sans-serif); text-align: center; box-shadow: 0 1px 4px #000a; }
        .compact .navrow .modes:not(.collapsed) ~ .mlink { display: none; } /* the open tab bar needs the room on a phone */
        /* generic entity: icon, icon + state, or only the state */
        .ent { position: absolute; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 5px; min-width: 30px; height: 30px; padding: 0 7px; box-sizing: border-box; border-radius: 999px;
          border: 1.5px solid #ffffff40; background: #0b0f15cc; color: #c9d1dc; cursor: pointer; justify-content: center; box-shadow: 0 1px 4px #000a; transform-origin: 0 0;
          font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
        .ent.d-icon { width: 30px; padding: 0; border-radius: 50%; }
        /* bins by the road: the bins of the next collection; dim until the day before, then yellow, red from red_from; a check when out */
        .waste { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 4px 6px 3px; translate: -50% -50%; border-radius: 12px; border: 1.5px solid #ffffff40; text-align: center;
          background: #0b0f15b8; color: var(--hv-text); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); cursor: pointer; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); box-shadow: 0 2px 8px #0008; }
        .waste { --bs: clamp(26px, 2.3cqw, 40px); } .compact .waste { --bs: 18px; padding: 3px 4px 2px; border-radius: 9px; } /* bin pictures hold several small drawings; they need room on a tablet */
        .waste .icons { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 5px; max-width: calc(var(--bs) * 2 + 5px); } /* at most two bins side by side */
        .waste .days { font-size: clamp(12px, 1cqw, 17px); font-weight: 600; line-height: 1.1; white-space: nowrap; text-shadow: 0 1px 2px #000a; } .compact .waste .days { font-size: 10px; }
        .waste .bin { width: var(--bs); height: var(--bs); } .sheet .bins .bin { width: 26px; height: 26px; }
        .waste .bin, .sheet .bins .bin { position: relative; display: grid; place-items: center; }
        .waste .bin img, .sheet .bins .bin img { position: static; inset: auto; } /* not the full-size picture layers */
        .waste .bin ha-state-icon, .waste .bin ha-icon { --mdc-icon-size: calc(var(--bs) - 2px); display: flex; } .waste .bin img { width: calc(var(--bs) - 2px); height: calc(var(--bs) - 2px); object-fit: contain; }
        .waste .bin.out::after { content: '✓'; position: absolute; right: -3px; bottom: -3px; width: 13px; height: 13px; border-radius: 50%; background: #22c55e; color: #fff; font: 700 9px/13px system-ui; text-align: center; }
        .waste.later { opacity: .55; } .waste.soon { border-color: #ffcf5c; background: #3a2e0ccc; } .waste.now { border-color: #ff6b5c; background: #4a1610d9; animation: wnow 1.6s ease-in-out infinite; }
        .waste.done { border-color: #22c55e; } @keyframes wnow { 50% { box-shadow: 0 0 0 6px #ff6b5c55; } }
        .sheet .bins { display: grid; gap: 8px; min-width: min(360px, 78vw); }
        .sheet .bins .row2 { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: #ffffff0d; border: 1px solid #ffffff1a; }
        .sheet .bins .row2 .bin { width: 34px; height: 34px; display: grid; place-items: center; } .sheet .bins .row2 ha-state-icon { --mdc-icon-size: 28px; } .sheet .bins .row2 img { width: 30px; height: 30px; }
        .sheet .bins .nm { flex: 1; display: grid; gap: 2px; } .sheet .bins .nm small { color: var(--hv-text2); font-weight: 500; }
        .sheet .bins .row2.next .nm small { color: #ffcf5c; } .sheet .bins button.tg { font: 600 13px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: var(--hv-text); background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 10px; padding: 10px 12px; cursor: pointer; min-width: 112px; position: relative; }
        .sheet .bins button.tg.on { background: #22c55e33; border-color: #22c55e; }
        .notap { cursor: default; }
        .pic { display: block; position: static; inset: auto; object-fit: contain; border-radius: 3px; } .pic.tint { background: currentColor; border-radius: 0; aspect-ratio: 1; -webkit-mask-position: center; mask-position: center; -webkit-mask-size: contain; mask-size: contain; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; } .picent { display: inline-flex; } .picent ha-icon { display: flex; }
        .ent .pic, .tmp .pic, .ico .pic { width: 18px; height: 18px; } .ico .pic { width: 20px; height: 20px; border-radius: 50%; } .rpanel .ri .pic { width: 24px; height: 24px; }
        .ent svg { width: 16px; height: 16px; } .ent ha-icon, .ent ha-state-icon { --mdc-icon-size: 17px; display: flex; color: inherit; }
        .ent.on { background: var(--hv-accent); color: var(--hv-on-accent); border-color: #1a1206; }
        .ent.unavailable { opacity: .4; } .ent.quietok { display: none !important; }
        /* a marker whose device has a warning: yellow, red when it is critical (the same rules as the warnings list) */
        :is(.ent, .ico, .tmp).wy { border-color: #ffcf5c; color: #ffcf5c; background: #3a2e0ccc; } :is(.ent, .ico, .tmp).wr { border-color: #ff6b5c; color: #ffb4a8; background: #4a1610d9; animation: wnow 1.6s ease-in-out infinite; }
        .tmp.wy .ai ha-icon { color: #ffcf5c; } .tmp.wr .ai ha-icon { color: #ff8a7a; } :is(.ent, .ico, .tmp):is(.wy, .wr) { opacity: 1; }
        @media (prefers-reduced-motion: reduce) { :is(.ent, .ico, .tmp).wr { animation: none; } }
        .mot.wy .d { border-color: #ffcf5c; } .mot.wr .d { border-color: #ff6b5c; }
        .mot:is(.wy, .wr) .d::before { content: ''; position: absolute; top: -6px; right: -6px; width: 9px; height: 9px; border-radius: 50%; background: #ffcf5c; box-shadow: 0 0 0 1.5px #0b0f15; } .mot.wr .d::before { background: #ff6b5c; }
        .cov.wy:not(.hl) { background: #ffcf5c1f; outline: 2px solid #ffcf5c; outline-offset: 1px; } .cov.wr:not(.hl) { background: #ff6b5c26; outline: 2px solid #ff6b5c; outline-offset: 1px; }
        .rpanel .rwarn:empty { display: none; } .rpanel .rwarn { padding: 0 14px 6px; border-bottom: 1px solid #ffffff14; } .rpanel .rwarn .warnall { align-items: stretch; } .rpanel .rwarn .warnall button { justify-content: flex-start; padding: 10px 12px; font-size: 14px; }
        .rpanel .rwarn .warnall .txt { white-space: normal; text-align: left; }
        /* the charger: its status light as a ring, the meaning in a label up on the wall */
        .evc { z-index: 3; } /* above the garage doors: its label may lie over them, and a tap on it is the charger's, not the door's */ .evc { --c: var(--hv-text2); border: 2.5px solid var(--c); color: var(--c); background: #0b0f15e0; }
        .evc::before { content: ''; position: absolute; inset: -6px; border-radius: 50%; border: 2.5px solid transparent; pointer-events: none; }
        .evc.s-chg { --c: #5cc8ff; border-color: #5cc8ff40; } .evc.s-chg::before { border-top-color: #5cc8ff; border-right-color: #5cc8ff; animation: evspin 1.1s linear infinite; }
        .evc.s-wait { --c: #ffcf5c; } .evc.s-done { --c: #4ade80; } .evc.s-err { --c: #ff6b5c; } .evc.s-err::before { border-color: #ff6b5c66; animation: evpulse 1.4s ease-in-out infinite; } .evc.s-off { opacity: .45; border-style: dashed; }
        @keyframes evspin { to { transform: rotate(360deg); } } @keyframes evpulse { 50% { transform: scale(1.18); opacity: 0; } }
        .evlab { position: absolute; display: flex; align-items: center; gap: 5px; padding: 5px 9px 5px 8px; border-radius: 9px; white-space: nowrap; background: #0b0f15e6; border: 1px solid #ffffff2a;
          box-shadow: 0 2px 6px #0009; color: var(--hv-text); font: 600 12px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); pointer-events: none; }
        .evlab i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: none; } .evlab small { color: var(--hv-text2); font-weight: 500; } .evlab small[hidden] { display: none; }
        .evlab::after { content: ''; position: absolute; background: #ffffff59; }
        .evlab.up { bottom: calc(100% + 22px); left: 50%; translate: -50% 0; } .evlab.up::after { top: 100%; left: 50%; width: 1px; height: 23px; }
        .evlab.down, .evlab.was-up { top: calc(100% + 22px); left: 50%; translate: -50% 0; } .evlab.down::after, .evlab.was-up::after { bottom: 100%; left: 50%; width: 1px; height: 23px; }
        .evlab.right { left: calc(100% + 22px); top: 50%; translate: 0 -50%; } .evlab.right::after { right: 100%; top: 50%; height: 1px; width: 23px; }
        .evlab.left { right: calc(100% + 22px); top: 50%; translate: 0 -50%; } .evlab.left::after { left: 100%; top: 50%; height: 1px; width: 23px; }
        .evlab.spark i, .evlab.spark b, .evlab.spark small { display: none; } .evlab.spark { padding: 6px 8px; }
        .evspk { position: relative; flex: none; padding-bottom: 13px; } .evwin { position: absolute; bottom: 0; width: 30px; text-align: center; font: 600 10px/1 var(--ha-font-family-body, Roboto, Noto, sans-serif); color: #4ade80; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .evspark { display: block; flex: none; } .evspark rect { fill: color-mix(in srgb, var(--hv-text2) 55%, transparent); } .evspark rect.f { fill: color-mix(in srgb, var(--hv-text2) 30%, transparent); } .evspark rect.w { fill: #4ade80; } .evspark rect.n { fill: var(--hv-text); }
        .evc.quiet { display: none !important; }
        .evc.nolab .evlab { display: none; }
        .compact .evlab { font-size: 10px; padding: 3px 6px; } .compact .evlab small { display: none; }
        .ent .st { white-space: nowrap; color: inherit; }
        /* soft glow for lights without a rendered layer (flat floor plans) */
        .glow { position: absolute; width: var(--gs, 16%); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; pointer-events: none; mix-blend-mode: screen; opacity: 0; transition: opacity .45s ease;
          background: radial-gradient(circle, rgba(var(--gc, 255,196,128), .95) 0%, rgba(var(--gc, 255,196,128), .45) 30%, rgba(var(--gc, 255,196,128), 0) 70%); }
      `;
}
