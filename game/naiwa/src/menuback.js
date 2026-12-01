// 回主菜单：剧情的标题卡（main.js / story.js）和多人的「建房间 / 加入」那一屏（app.js）共用。
// 用 menu=b / c 打开过的，回来还是那一版（只记在这个标签页里）。
export function menuUrl() {
  let v = null;
  try { v = sessionStorage.getItem('naiwaMenu'); } catch (e) { /* 用不了就回默认那一版 */ }
  return v === 'b' || v === 'c' ? 'index.html?menu=' + v : 'index.html';
}
export function toMenu() { location.href = menuUrl(); }

// 多人：只在「建房间 / 加入」那一屏管 Esc（进了房间、开车时不管）。输入框里先退出输入框，再按一次才回
if (typeof document !== 'undefined' && document.body && document.body.classList.contains('mp')) {
  const onEntry = () => window.__mp && window.__mp.phase === 'entry' && document.querySelector('#lobby .lb-entry');
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !onEntry()) return;
    e.preventDefault();
    if (e.target && e.target.tagName === 'INPUT') { e.target.blur(); return; }
    toMenu();
  });
}
