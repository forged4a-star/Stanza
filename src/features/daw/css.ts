/** How the studio looks. Colours come from the app's theme as variables, so it follows your own colours. */
import type { Theme } from '../../ui/theme';
import { alpha, mix } from '../../ui/color';

export const vars = (t: Theme) =>
  ({
    '--bg': mix(t.bg, '#000000', t.dark ? 0.25 : 0),
    '--lane': mix(t.surface, t.bg, 0.45),
    '--surface': t.surface,
    '--raised': t.surface2,
    '--line': alpha(t.text, 0.1),
    '--line2': alpha(t.text, 0.2),
    '--text': t.text,
    '--dim': t.textDim,
    '--accent': t.accent,
    '--on': t.accentText,
    '--red': t.danger,
  }) as Record<string, string>;

export const HEAD = 232;
export const ROW = 76;

export const css = `
.daw{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--bg);color:var(--text);font:13px/1.35 Inter_400Regular,Inter,system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.daw *{box-sizing:border-box}
.daw button,.daw select,.daw input,.daw textarea{font:inherit;color:inherit}
.daw button{border:0;background:var(--raised);border-radius:8px;min-height:32px;padding:0 11px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.daw button:hover{filter:brightness(1.15)}
.daw button:disabled{opacity:.4;cursor:default;filter:none}
.daw button.plain{background:none;color:var(--dim)}
.daw button.plain:hover{color:var(--text)}
.daw button.on{background:var(--accent);color:var(--on)}
.daw button.main{background:var(--accent);color:var(--on);font-weight:700}
.daw :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.daw select,.daw input[type=number],.daw input[type=text]{background:var(--raised);border:0;border-radius:8px;height:32px;padding:0 8px}
.daw input[type=number]{width:60px;text-align:center;-moz-appearance:textfield}
.daw input[type=number]::-webkit-inner-spin-button{display:none}
.daw input[type=range]{accent-color:var(--accent);width:100%;height:18px;margin:0;cursor:pointer}
.daw label.f{display:flex;align-items:center;gap:6px;color:var(--dim)}
.daw .bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--surface);border-bottom:1px solid var(--line);flex:none;flex-wrap:wrap}
.daw .bar .gap{flex:1}
.daw .title{font:700 17px/1.2 SpaceGrotesk_700Bold,Inter,sans-serif;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.daw .sq{width:36px;padding:0!important}
.daw .rec{color:var(--red)!important}
.daw .rec.on{background:var(--red)!important;color:#fff!important}
.daw .clock{font:600 17px/1 JetBrainsMono_400Regular,ui-monospace,monospace;min-width:150px;padding:8px 10px;border-radius:8px;background:var(--bg);display:flex;justify-content:space-between;gap:10px}
.daw .clock span:last-child{color:var(--dim);font-size:13px;align-self:center}
.daw .mid{flex:1;display:flex;min-height:0}
.daw .scroll{flex:1;overflow:auto;position:relative;min-width:0}
.daw .grid{position:relative;min-height:100%}
.daw .top{position:sticky;top:0;z-index:6;display:flex;height:52px;background:var(--surface);border-bottom:1px solid var(--line)}
.daw .corner{position:sticky;left:0;z-index:7;width:${HEAD}px;flex:none;background:var(--surface);border-right:1px solid var(--line);display:flex;align-items:center;gap:6px;padding:0 10px}
.daw .ruler{position:relative;flex:1;cursor:pointer}
.daw .num{position:absolute;top:4px;font-size:11px;color:var(--dim);padding-left:4px;border-left:1px solid var(--line2);height:18px;pointer-events:none}
.daw .part{position:absolute;top:25px;height:22px;border-radius:5px;background:var(--raised);font-size:12px;font-weight:600;padding:2px 8px;overflow:hidden;white-space:nowrap;border-right:2px solid var(--surface);pointer-events:none}
.daw .loop{position:absolute;top:0;height:22px;background:color-mix(in srgb,var(--accent) 22%,transparent);border-left:3px solid var(--accent);border-right:3px solid var(--accent);cursor:grab}
.daw .loop.off{background:color-mix(in srgb,var(--dim) 10%,transparent);border-color:var(--dim);opacity:.55}
.daw .loop i{position:absolute;top:0;bottom:0;width:10px;cursor:ew-resize}
.daw .row{display:flex;height:${ROW}px;border-bottom:1px solid var(--line)}
.daw .head{position:sticky;left:0;z-index:4;width:${HEAD}px;flex:none;background:var(--surface);border-right:1px solid var(--line);padding:7px 10px 6px 14px;display:flex;flex-direction:column;justify-content:space-between}
.daw .head.on{background:var(--raised)}
.daw .head:before{content:'';position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--c)}
.daw .head .n{font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.daw .head .t{display:flex;align-items:center;gap:4px}
.daw .head .t button{min-height:24px;width:26px;padding:0;font-size:12px;font-weight:700;border-radius:6px;background:var(--bg)}
.daw .head .t button.m{background:#d9a441;color:#1a1408}
.daw .head .t button.s{background:var(--accent);color:var(--on)}
.daw .meter{height:4px;border-radius:2px;background:var(--bg);overflow:hidden}
.daw .meter i{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);background:linear-gradient(90deg,#5fd08a 0 70%,#e8c14e 88%,#e8604e)}
.daw .lane{position:relative;flex:1;background:var(--lane)}
.daw .clip{position:absolute;top:4px;bottom:4px;border-radius:7px;overflow:hidden;background:color-mix(in srgb,var(--c) 34%,var(--bg));border:1.5px solid color-mix(in srgb,var(--c) 60%,var(--bg));cursor:grab;touch-action:none}
.daw .clip.on{border-color:var(--text);background:color-mix(in srgb,var(--c) 48%,var(--bg))}
.daw .clip.live{background:color-mix(in srgb,var(--red) 35%,var(--bg));border-color:var(--red);pointer-events:none}
.daw .clip b{position:absolute;left:7px;top:2px;font-size:11px;font-weight:600;white-space:nowrap;pointer-events:none;text-shadow:0 0 4px var(--bg)}
.daw .clip canvas{position:absolute;left:0;top:16px;width:100%;height:calc(100% - 18px);pointer-events:none}
.daw .clip .e{position:absolute;top:0;bottom:0;width:9px;cursor:ew-resize}
.daw .clip .e.l{left:0}.daw .clip .e.r{right:0}
.daw .head1{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--text);z-index:3;pointer-events:none;left:${HEAD}px;will-change:transform}
.daw .add{display:flex;gap:8px;padding:12px;position:sticky;left:0;width:max-content;max-width:100%;flex-wrap:wrap}
.daw .empty{position:sticky;left:0;max-width:560px;padding:44px 28px 12px;user-select:text}
.daw .empty h2{font:700 26px/1.2 SpaceGrotesk_700Bold,Inter,sans-serif;margin:0 0 8px}
.daw .empty p{color:var(--dim);margin:0;font-size:15px}
.daw .side{width:312px;flex:none;border-left:1px solid var(--line);background:var(--surface);display:flex;flex-direction:column;min-height:0}
.daw .tabs{display:flex;padding:8px 8px 0;gap:4px}
.daw .tabs button{flex:1;background:none;color:var(--dim)}
.daw .tabs button.on{background:var(--raised);color:var(--text);font-weight:600}
.daw .body{flex:1;overflow:auto;padding:12px}
.daw .knob{display:grid;grid-template-columns:76px 1fr 46px;align-items:center;gap:8px;min-height:32px}
.daw .knob span{color:var(--dim)}
.daw .knob output{text-align:right;font-variant-numeric:tabular-nums}
.daw h3{font-size:12px;color:var(--dim);font-weight:600;margin:18px 0 4px}
.daw h3:first-child{margin-top:0}
.daw .words{border-radius:9px;padding:6px 8px;margin-bottom:8px;border-left:3px solid transparent}
.daw .words.now{background:var(--raised);border-color:var(--accent)}
.daw .words button{padding:0;min-height:24px;background:none;color:var(--accent);font-weight:700}
.daw .words textarea{display:block;width:100%;border:0;background:none;resize:none;padding:0;font-size:15px;line-height:1.6;outline:none;user-select:text;-webkit-user-select:text;field-sizing:content}
.daw .take{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--line)}
.daw .take div{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.daw .take small{color:var(--dim)}
.daw .under{flex:none;height:300px;border-top:1px solid var(--line2);background:var(--surface);display:flex;flex-direction:column}
.daw .under .bar{border-bottom:1px solid var(--line);padding:6px 12px}
.daw .roll{flex:1;overflow:auto;position:relative}
.daw .roll .in{position:relative}
.daw .pk{position:sticky;left:0;z-index:3;width:64px;float:left}
.daw .pk div{height:14px;font-size:10px;line-height:14px;text-align:right;padding-right:5px;background:#f0ede6;color:#3b3a40;border-bottom:1px solid #cfcbc2;cursor:pointer}
.daw .pk div.k{background:#222127;color:#aaa}
.daw .notes{position:absolute;left:64px;top:0;cursor:crosshair;touch-action:none}
.daw .note{position:absolute;height:13px;border-radius:3px;background:var(--c);cursor:grab;border:1px solid rgba(0,0,0,.35)}
.daw .note.on{outline:2px solid var(--text)}
.daw .note i{position:absolute;right:0;top:0;bottom:0;width:6px;cursor:ew-resize}
.daw .dr{display:flex;align-items:center;height:32px}
.daw .dr>span{position:sticky;left:0;z-index:2;width:92px;flex:none;padding-left:14px;background:var(--surface);height:32px;line-height:32px;cursor:pointer}
.daw .dr button{width:26px;min-height:26px;padding:0;margin:0 1px;border-radius:5px;flex:none;background:var(--raised)}
.daw .dr button.b{filter:brightness(1.35)}
.daw .dr button.x{background:var(--c)}
.daw .dr button.o{background:color-mix(in srgb,var(--c) 55%,var(--raised))}
.daw .menu{position:absolute;right:0;top:38px;z-index:20;background:var(--raised);border:1px solid var(--line2);border-radius:12px;padding:6px;min-width:250px;box-shadow:0 14px 40px rgba(0,0,0,.45)}
.daw .menu button{width:100%;justify-content:flex-start;background:none;min-height:36px}
.daw .menu button:hover{background:var(--surface)}
.daw .menu p{margin:6px 10px;color:var(--dim)}
.daw .keyhelp{display:grid;grid-template-columns:auto 1fr;gap:5px 14px;padding:8px 10px;white-space:nowrap}
.daw .keyhelp b{font:600 12px JetBrainsMono_400Regular,monospace}
.daw .home{max-width:980px;width:100%;margin:0 auto;padding:48px 32px;overflow:auto;flex:1}
.daw .home h1{font:700 44px/1.1 SpaceGrotesk_700Bold,Inter,sans-serif;margin:0 0 6px}
.daw .home .song{display:flex;width:100%;justify-content:flex-start;background:none;border-bottom:1px solid var(--line);border-radius:0;min-height:54px;font-size:16px;gap:14px;padding:0 6px}
.daw .home .song:hover{background:var(--surface)}
.daw .home .song span:first-child{flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis}
.daw .home .song small{color:var(--dim);font-size:13px}
@media (max-width:900px){.daw .side{display:none}}
`;
