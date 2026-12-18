/* 小红书笔记原图提取器 · 注入样式（全部作用域位于 Shadow DOM 内） */
(() => {
  if (window.__XHS_EXT_STYLES__) return;

  window.__XHS_EXT_STYLES__ = `
:host { all: initial; }
.xhs-ext {
  --red: #ff2442;
  --red-deep: #e91638;
  --ink: #1c1c24;
  --ink-2: #4b4b58;
  --muted: #8b8b97;
  --line: #efeff3;
  --soft: #f6f6f8;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  line-height: 1.45;
  color: var(--ink);
  text-align: left;
  letter-spacing: normal;
  -webkit-font-smoothing: antialiased;
}
.xhs-ext *, .xhs-ext *::before, .xhs-ext *::after { box-sizing: border-box; }
.xhs-ext [hidden] { display: none !important; }
.xhs-ext button, .xhs-ext input { font-family: inherit; }
.xhs-ext button { -webkit-tap-highlight-color: transparent; }
.xhs-ext svg { display: block; flex-shrink: 0; }
.xhs-ext img { border: 0; }

@keyframes xhsFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes xhsPanelIn { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes xhsToastIn { from { opacity: 0; transform: translateY(-8px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes xhsToastOut { to { opacity: 0; transform: translateY(-6px) scale(.97); } }
@keyframes xhsSpin { to { transform: rotate(360deg); } }
@keyframes xhsShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
@keyframes xhsIndeterminate { 0% { transform: translateX(-110%); } 100% { transform: translateX(300%); } }
@keyframes xhsPulse { 0%, 100% { opacity: .4; transform: scale(.82); } 50% { opacity: 1; transform: scale(1); } }

/* ───────────── 页面内悬浮开关 ───────────── */
.toggle-pill {
  position: fixed;
  right: 22px;
  bottom: 92px;
  z-index: 2147483600;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 46px;
  padding: 0 12px 0 9px;
  margin: 0;
  border: 1px solid rgba(255, 255, 255, .78);
  border-radius: 999px;
  background: rgba(255, 255, 255, .95);
  color: var(--ink);
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  pointer-events: auto;
  user-select: none;
  box-shadow: 0 12px 32px rgba(18, 18, 30, .18), 0 2px 8px rgba(18, 18, 30, .08);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  transition: transform .2s ease, box-shadow .2s ease, background .2s ease;
  animation: xhsFadeIn .25s ease;
}
.toggle-pill:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(18, 18, 30, .22), 0 3px 10px rgba(18, 18, 30, .1); }
.toggle-pill:active { transform: translateY(0) scale(.98); }
.toggle-pill:focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
.toggle-icon {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #ff5a72, #ff1f45);
  box-shadow: 0 4px 10px rgba(255, 36, 66, .32);
}
.toggle-icon svg { width: 17px; height: 17px; }
.toggle-label { letter-spacing: .01em; white-space: nowrap; }
.toggle-switch {
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: #d7d7df;
  transition: background .22s ease;
  flex-shrink: 0;
}
.toggle-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .28);
  transition: transform .24s cubic-bezier(.2, .8, .2, 1);
}
.toggle-pill[aria-checked="true"] .toggle-switch { background: var(--red); }
.toggle-pill[aria-checked="true"] .toggle-knob { transform: translateX(14px); }

/* ───────────── 遮罩与面板 ───────────── */
.overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483610;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(10, 10, 16, .64);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  pointer-events: auto;
  animation: xhsFadeIn .18s ease;
}
.panel {
  position: relative;
  width: min(1180px, 100%);
  height: min(812px, 100%);
  display: flex;
  flex-direction: column;
  background: #fff;
  border-radius: 22px;
  overflow: hidden;
  outline: none;
  box-shadow: 0 34px 90px rgba(0, 0, 0, .46), 0 0 0 1px rgba(255, 255, 255, .08);
  animation: xhsPanelIn .26s cubic-bezier(.2, .8, .2, 1);
}

/* 顶栏 */
.panel-head {
  flex-shrink: 0;
  height: 64px;
  padding: 0 16px 0 20px;
  display: flex;
  align-items: center;
  gap: 14px;
  background: #fff;
  border-bottom: 1px solid var(--line);
}
.brand { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.brand-mark {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #ff566f 0%, #ff1f45 70%, #e60f34 100%);
  box-shadow: 0 6px 14px rgba(255, 36, 66, .28);
}
.brand-mark svg { width: 21px; height: 21px; }
.brand-text { display: flex; flex-direction: column; gap: 2px; }
.brand-text strong { font-size: 15.5px; font-weight: 700; letter-spacing: .01em; color: var(--ink); line-height: 1.2; }
.brand-text span { font-size: 11.5px; color: var(--muted); line-height: 1.2; }
.head-note { flex: 1; min-width: 0; margin-left: 8px; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.head-title { max-width: 100%; font-size: 13px; font-weight: 600; color: #33333d; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.head-author { max-width: 100%; font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.head-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.icon-btn {
  width: 36px;
  height: 36px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #6f6f7c;
  cursor: pointer;
  transition: background .18s ease, color .18s ease, transform .15s ease;
}
.icon-btn svg { width: 18px; height: 18px; }
.icon-btn:hover { background: #f3f3f6; color: var(--ink); }
.icon-btn:active { transform: scale(.94); }
.icon-btn:focus-visible { outline: 2px solid var(--red); outline-offset: 1px; }
.icon-btn.close:hover { background: #fff0f2; color: var(--red); }
.icon-btn.is-spinning svg { animation: xhsSpin .9s linear infinite; }

/* 主体 */
.panel-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 300px; }

/* ───────────── 左侧预览舞台 ───────────── */
.stage-col { min-width: 0; min-height: 0; display: flex; flex-direction: column; background: #0f0f15; }
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background:
    radial-gradient(900px 420px at 50% -12%, rgba(255, 255, 255, .075), transparent 62%),
    radial-gradient(620px 420px at 100% 110%, rgba(255, 36, 66, .08), transparent 62%),
    #0f0f15;
}
.stage.is-empty { background: #101016; }
.stage-viewport {
  position: absolute;
  inset: 0;
  padding: 74px 64px 82px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.stage-viewport.is-zoomed { cursor: grab; }
.stage-viewport.is-dragging { cursor: grabbing; }
.stage-img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  opacity: 0;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  transform-origin: center center;
  will-change: transform;
  transition: opacity .22s ease;
  border-radius: 2px;
  box-shadow: 0 22px 60px rgba(0, 0, 0, .42);
  background: transparent;
}
.stage-img.is-visible { opacity: 1; }
.stage-viewport.is-dragging .stage-img { transition: none; }

.stage-top {
  position: absolute;
  top: 14px;
  left: 16px;
  right: 16px;
  z-index: 7;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}
.stage-info { display: flex; align-items: center; gap: 8px; padding-top: 2px; }
.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, .12);
  background: rgba(22, 22, 30, .76);
  color: rgba(255, 255, 255, .92);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}
.pill.counter { font-variant-numeric: tabular-nums; letter-spacing: .02em; }
.pill.quality::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ff4d68;
  box-shadow: 0 0 8px rgba(255, 77, 104, .85);
}
.pill.quality.is-fallback::before { background: #ffb44a; box-shadow: 0 0 8px rgba(255, 180, 74, .75); }
.stage-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; pointer-events: none; }

.action-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  margin: 0;
  border: 1px solid rgba(255, 255, 255, .13);
  border-radius: 10px;
  background: rgba(24, 24, 33, .76);
  color: rgba(255, 255, 255, .92);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  transition: background .18s ease, transform .15s ease, opacity .18s ease, box-shadow .18s ease;
}
.action-btn svg { width: 15px; height: 15px; }
.action-btn:hover { background: rgba(52, 52, 66, .9); }
.action-btn:active { transform: scale(.97); }
.action-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.action-btn.primary {
  border-color: transparent;
  background: linear-gradient(135deg, #ff3f60, #ff1e44);
  color: #fff;
  box-shadow: 0 6px 16px rgba(255, 36, 68, .32);
}
.action-btn.primary:hover { background: linear-gradient(135deg, #ff506f, #ff2b4f); }
.action-btn.icon-only { width: 34px; padding: 0; }
.action-btn:disabled { opacity: .42; cursor: not-allowed; pointer-events: none; box-shadow: none; }

.nav-arrow {
  position: absolute;
  top: 50%;
  z-index: 8;
  width: 40px;
  height: 40px;
  padding: 0;
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transform: translateY(-50%);
  border: 1px solid rgba(255, 255, 255, .14);
  border-radius: 50%;
  background: rgba(20, 20, 28, .72);
  color: #fff;
  cursor: pointer;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: background .18s ease, transform .15s ease, opacity .18s ease;
}
.nav-arrow svg { width: 19px; height: 19px; }
.nav-arrow:hover { background: rgba(46, 46, 60, .92); }
.nav-arrow:active { transform: translateY(-50%) scale(.94); }
.nav-arrow:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.nav-arrow.prev { left: 14px; }
.nav-arrow.next { right: 14px; }
.nav-arrow:disabled { opacity: .25; pointer-events: none; }

.stage-loading {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: rgba(255, 255, 255, .8);
  font-size: 13px;
  letter-spacing: .01em;
  background: rgba(15, 15, 21, .5);
  pointer-events: none;
}
.spinner {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, .2);
  border-top-color: #ff4d68;
  animation: xhsSpin .8s linear infinite;
}
.load-track {
  width: 190px;
  max-width: 72vw;
  height: 4px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, .14);
  flex-shrink: 0;
}
.load-track > i {
  display: block;
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #ff4d68, #ff9a6b);
  transition: width .12s linear;
}
.load-track.is-indeterminate > i {
  width: 36%;
  transition: none;
  animation: xhsIndeterminate 1.15s cubic-bezier(.4, 0, .2, 1) infinite;
}
.load-meta {
  min-height: 15px;
  max-width: 100%;
  font-size: 11.5px;
  line-height: 1.35;
  color: rgba(255, 255, 255, .48);
  text-align: center;
  font-variant-numeric: tabular-nums;
  letter-spacing: .01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 默认图已显示时，底部浮出的原图加载进度条 */
.load-hud {
  position: absolute;
  left: 50%;
  bottom: 64px;
  z-index: 10;
  width: min(350px, 72%);
  padding: 10px 14px 9px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transform: translateX(-50%);
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, .12);
  background: rgba(20, 20, 28, .88);
  box-shadow: 0 14px 34px rgba(0, 0, 0, .42);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  pointer-events: none;
  animation: xhsFadeIn .18s ease;
}
.hud-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.2;
  color: rgba(255, 255, 255, .92);
}
.hud-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ff5a72;
  box-shadow: 0 0 8px rgba(255, 90, 114, .8);
  animation: xhsPulse 1.2s ease-in-out infinite;
  flex-shrink: 0;
}
.hud-percent {
  margin-left: auto;
  font-size: 12px;
  font-weight: 700;
  color: #ff93a3;
  font-variant-numeric: tabular-nums;
  letter-spacing: .01em;
}
.load-hud .load-track { width: 100%; max-width: none; height: 4px; }
.load-hud .load-meta { text-align: left; font-size: 11.5px; color: rgba(255, 255, 255, .52); }
.lightbox .load-hud { bottom: 20px; }
.stage-empty, .stage-error {
  position: absolute;
  inset: 0;
  z-index: 6;
  padding: 80px 32px 90px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  background: #101016;
}
.empty-icon {
  width: 62px;
  height: 62px;
  margin-bottom: 8px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  color: rgba(255, 255, 255, .7);
  background: rgba(255, 255, 255, .07);
  border: 1px solid rgba(255, 255, 255, .08);
}
.empty-icon svg { width: 28px; height: 28px; }
.stage-empty strong, .stage-error strong { font-size: 15.5px; font-weight: 600; color: rgba(255, 255, 255, .94); }
.stage-empty p, .stage-error p { margin: 0 0 10px; max-width: 360px; font-size: 12.5px; line-height: 1.6; color: rgba(255, 255, 255, .5); }
.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 42px;
  padding: 0 20px;
  margin: 0;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(135deg, #ff3d5e, #ff1f45);
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(255, 36, 68, .28);
  transition: transform .15s ease, box-shadow .18s ease, opacity .18s ease, filter .18s ease;
}
.btn-primary svg { width: 16px; height: 16px; }
.btn-primary:hover { filter: brightness(1.04); box-shadow: 0 10px 24px rgba(255, 36, 68, .34); }
.btn-primary:active { transform: scale(.98); }
.btn-primary:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.btn-primary:disabled { background: #e7e7ec; color: #a3a3ae; box-shadow: none; cursor: not-allowed; filter: none; }
.btn-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  padding: 0 14px;
  margin: 0;
  border: 1px solid #e8e8ee;
  border-radius: 11px;
  background: #f7f7f9;
  color: #454552;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: background .18s ease, color .18s ease, opacity .18s ease;
}
.btn-ghost svg { width: 15px; height: 15px; }
.btn-ghost:hover { background: #efeff3; color: var(--ink); }
.btn-ghost:active { transform: scale(.985); }
.btn-ghost:focus-visible { outline: 2px solid var(--red); outline-offset: 1px; }
.btn-ghost:disabled { opacity: .45; cursor: not-allowed; }

/* 缩放工具条 */
.zoom-bar {
  position: absolute;
  left: 50%;
  bottom: 16px;
  z-index: 9;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 5px;
  transform: translateX(-50%);
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, .1);
  background: rgba(25, 25, 34, .84);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .38);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  transition: opacity .18s ease;
}
.zoom-bar.is-disabled { opacity: .35; pointer-events: none; }
.zoom-bar button {
  height: 32px;
  min-width: 32px;
  padding: 0 8px;
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: rgba(255, 255, 255, .86);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: background .16s ease, color .16s ease;
}
.zoom-bar button svg { width: 16px; height: 16px; }
.zoom-bar button:hover { background: rgba(255, 255, 255, .12); color: #fff; }
.zoom-bar button:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
.zoom-bar button.zoom-value { min-width: 58px; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
.zoom-bar button.text-btn { padding: 0 10px; }
.zoom-bar button.is-active { background: rgba(255, 255, 255, .18); color: #fff; }
.zoom-divider { width: 1px; height: 18px; margin: 0 4px; background: rgba(255, 255, 255, .16); flex-shrink: 0; }

.stage-hint {
  flex-shrink: 0;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #0c0c11;
  color: rgba(255, 255, 255, .38);
  font-size: 11.5px;
  letter-spacing: .02em;
  white-space: nowrap;
}

/* ───────────── 右侧图片列表 ───────────── */
.side-col { min-width: 0; min-height: 0; display: flex; flex-direction: column; background: #fff; border-left: 1px solid var(--line); }
.side-head { flex-shrink: 0; padding: 17px 16px 10px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.side-title-row { display: flex; align-items: center; gap: 8px; }
.side-title-row strong { font-size: 15px; font-weight: 700; color: var(--ink); }
.count-chip { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px; background: #f4f4f7; color: #777784; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.select-all { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #666674; cursor: pointer; user-select: none; }
.select-all input, .item-check { width: 16px; height: 16px; margin: 0; accent-color: var(--red); cursor: pointer; flex-shrink: 0; }
.select-all input:focus-visible, .item-check:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }

.img-list { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 4px 10px 10px 12px; scrollbar-width: thin; scrollbar-color: #dedee5 transparent; }
.img-list::-webkit-scrollbar { width: 6px; }
.img-list::-webkit-scrollbar-thumb { background: #dedee5; border-radius: 999px; }
.img-list::-webkit-scrollbar-track { background: transparent; }

.item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 8px 7px 9px;
  margin-bottom: 4px;
  border: 1px solid transparent;
  border-radius: 14px;
  background: transparent;
  transition: background .16s ease, border-color .16s ease;
}
.item:hover { background: #f7f7f9; }
.item.is-active { background: #fff5f6; border-color: #ffd2d9; }
.item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.item-main:focus-visible { outline: 2px solid var(--red); outline-offset: 3px; border-radius: 10px; }
.thumb-wrap {
  position: relative;
  width: 50px;
  height: 66px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background: linear-gradient(145deg, #f3f3f6, #e9e9ee);
  color: #a2a2ae;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.thumb-wrap::after { content: attr(data-fallback); }
.thumb-wrap img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb-wrap.is-broken img { display: none; }
.thumb-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.thumb-name { font-size: 13px; font-weight: 600; color: #24242d; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.thumb-sub { font-size: 11.5px; color: #9a9aa5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.item.is-active .thumb-name { color: var(--ink); }
.play-dot { display: inline-block; width: 5px; height: 5px; margin-right: 4px; border-radius: 50%; background: var(--red); vertical-align: 2px; }

.item.skeleton { pointer-events: none; }
.sk { border-radius: 7px; background: linear-gradient(90deg, #f0f0f4 25%, #f8f8fa 37%, #f0f0f4 63%); background-size: 400% 100%; animation: xhsShimmer 1.4s ease infinite; }
.sk-check { width: 16px; height: 16px; border-radius: 4px; flex-shrink: 0; }
.sk-thumb { width: 50px; height: 66px; border-radius: 10px; flex-shrink: 0; }
.sk-lines { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.sk-line { height: 10px; width: 62%; }
.sk-line.short { width: 42%; height: 9px; }

.list-empty { padding: 34px 18px; display: flex; flex-direction: column; align-items: center; gap: 6px; color: #9a9aa5; font-size: 12.5px; text-align: center; }
.list-empty strong { color: #55555f; font-size: 13.5px; font-weight: 600; }

.side-foot { flex-shrink: 0; padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 8px; background: #fff; border-top: 1px solid var(--line); }
.side-foot .btn-primary { width: 100%; height: 44px; font-size: 14px; }
.side-foot .btn-ghost { width: 100%; height: 38px; }
.side-foot .btn-primary.is-busy { background: linear-gradient(135deg, #ff6a7f, #ff4460); }
.side-foot .btn-primary.is-busy > svg { display: none; }
.btn-spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .35); border-top-color: #fff; animation: xhsSpin .75s linear infinite; flex-shrink: 0; }

/* ───────────── 全屏预览 ───────────── */
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147483620;
  display: flex;
  flex-direction: column;
  background: rgba(8, 8, 12, .975);
  pointer-events: auto;
  animation: xhsFadeIn .18s ease;
}
.lb-top {
  flex-shrink: 0;
  height: 64px;
  padding: 0 18px 0 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: linear-gradient(to bottom, rgba(0, 0, 0, .5), transparent);
}
.lb-info { min-width: 0; display: flex; align-items: center; gap: 10px; }
.lb-title { font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, .72); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lb-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.lb-actions .action-btn { background: rgba(255, 255, 255, .1); border-color: rgba(255, 255, 255, .14); }
.lb-actions .action-btn:hover { background: rgba(255, 255, 255, .18); }
.lb-actions .action-btn.primary { background: linear-gradient(135deg, #ff3f60, #ff1e44); border-color: transparent; }
.lb-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.lb-viewport {
  position: absolute;
  inset: 0;
  padding: 18px 84px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.lb-viewport.is-dragging { cursor: grabbing; }
.lb-viewport .stage-img { max-width: 100%; max-height: 100%; box-shadow: 0 26px 80px rgba(0, 0, 0, .6); }
.lb-bottom {
  flex-shrink: 0;
  min-height: 64px;
  padding: 8px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: linear-gradient(to top, rgba(0, 0, 0, .5), transparent);
}
.lb-bottom .zoom-bar { position: static; transform: none; background: rgba(255, 255, 255, .1); border-color: rgba(255, 255, 255, .12); box-shadow: none; }
.zoom-hint { flex: 1; font-size: 11.5px; color: rgba(255, 255, 255, .4); letter-spacing: .02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.zoom-hint.right { text-align: right; }

/* ───────────── 轻提示 ───────────── */
.toast-wrap {
  position: fixed;
  top: 20px;
  left: 50%;
  z-index: 2147483630;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.toast {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: min(520px, 82vw);
  padding: 10px 15px;
  border-radius: 12px;
  background: rgba(24, 24, 32, .94);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
  box-shadow: 0 14px 34px rgba(0, 0, 0, .28);
  animation: xhsToastIn .22s cubic-bezier(.2, .8, .2, 1);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
.toast.is-leaving { animation: xhsToastOut .2s ease forwards; }
.toast-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: #fff; }
.toast.success .toast-dot { background: #3ddc84; box-shadow: 0 0 8px rgba(61, 220, 132, .6); }
.toast.error .toast-dot { background: #ff5a72; box-shadow: 0 0 8px rgba(255, 90, 114, .65); }
.toast.info .toast-dot { background: #ffc24d; box-shadow: 0 0 8px rgba(255, 194, 77, .55); }

/* ───────────── 响应式 ───────────── */
@media (max-width: 980px) {
  .overlay { padding: 12px; }
  .panel { height: min(880px, 100%); border-radius: 18px; }
  .panel-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) 236px; }
  .side-col { border-left: 0; border-top: 1px solid var(--line); }
  .side-head { padding: 9px 14px 5px; }
  .img-list { display: flex; flex-direction: row; gap: 4px; overflow-x: auto; overflow-y: hidden; padding: 2px 10px 4px; }
  .item { flex: 0 0 206px; margin-bottom: 0; }
  .side-foot { flex-direction: row; padding: 8px 12px 10px; }
  .side-foot .btn-primary, .side-foot .btn-ghost { flex: 1; height: 40px; }
  .zoom-hint { display: none; }
  .lb-bottom { justify-content: center; }
}
@media (max-width: 720px) {
  .head-note { display: none; }
  .brand-text strong { font-size: 14.5px; }
  .stage-viewport { padding: 68px 40px 76px; }
  .stage-actions .action-btn span { display: none; }
  .stage-actions .action-btn { width: 34px; padding: 0; }
  .lb-actions .action-btn span { display: none; }
  .lb-actions .action-btn { width: 34px; padding: 0; }
  .lb-viewport { padding: 12px 54px; }
  .nav-arrow { width: 34px; height: 34px; }
  .toggle-pill { right: 14px; bottom: 74px; }
}
@media (prefers-reduced-motion: reduce) {
  .xhs-ext *, .xhs-ext *::before, .xhs-ext *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}
`;
})();
