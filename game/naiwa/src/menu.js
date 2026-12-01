// 主菜单：盖在 index.html 上的一层。不带参数打开时 index.html 先载入这个文件（只有它、prefs.js、menuback.js 和一两张图），
// 选了「剧情模式」才调 naiwaGo() 载入规则和 main.js；选「多人模式」直接去 mp.html，剧情的文件一个都不下。
// 三个排版：menu=a（默认，驾驶室正面，菜单夹在两人中间）、b（海报，左边斜切的字版）、c（两格漫画，一格一个模式）。
// 尺寸全用 --u：横的窗口 = 1280×720 里的 10 像素，按窗口等比缩放；竖的窗口另排一版。
import { Prefs } from './prefs.js';
import './menuback.js';

const PIC = { a: ['pics/tomorrow.png'], b: ['pics/fog_stare.png'], c: ['pics/stare8.png', 'pics/back.png'] };
const CSS = `
#menu { --u: min(calc(100vw / 128), calc(100vh / 72)); position: fixed; inset: 0; z-index: 85; overflow: hidden; background: var(--paper) var(--dots); background-size: 9px 9px; color: var(--ink); user-select: none; -webkit-user-select: none; }
#menu * { box-sizing: border-box; }
#menu .mn-pic { position: absolute; background-color: #cfd8de; background-repeat: no-repeat; background-size: cover; }
#menu .mn-title { position: absolute; margin: 0; font-weight: 900; line-height: 1.1; white-space: nowrap; }
#menu .mn-en { display: block; font-size: calc(var(--u) * 2.1); font-weight: 900; line-height: 1.35; letter-spacing: calc(var(--u) * .28); text-indent: 0; white-space: nowrap; }
#menu .mn-item { font-family: inherit; color: inherit; text-align: left; cursor: pointer; display: block; position: absolute; margin: 0; padding: 0; border: calc(var(--u) * .4) solid var(--ink); background: var(--paper); border-radius: 0; box-shadow: calc(var(--u) * .5) calc(var(--u) * .5) 0 var(--ink); outline: none; }
#menu .mn-item b { position: absolute; font: calc(var(--u) * 2.2)/calc(var(--u) * 3) var(--num); width: calc(var(--u) * 3); text-align: center; background: var(--ink); color: #fff; left: calc(var(--u) * 1.4); top: calc(var(--u) * 1.6); }
#menu .mn-name { display: block; font-size: calc(var(--u) * 4.2); font-weight: 900; line-height: 1.25; letter-spacing: calc(var(--u) * .4); white-space: nowrap; }
#menu .mn-sub { display: block; font-size: calc(var(--u) * 1.8); font-weight: 700; line-height: 1.4; white-space: nowrap; min-height: 1.4em; }
#menu .mn-sub:empty { display: none; }
#menu .mn-item.sel { background: var(--acc); box-shadow: calc(var(--u) * .9) calc(var(--u) * .9) 0 var(--ink); }
#menu .mn-item.sel b { background: var(--red); }
#menu .mn-hint { position: absolute; font-size: max(11px, calc(var(--u) * 1.5)); font-weight: 700; line-height: 1.6; white-space: nowrap; background: var(--paper); border: calc(var(--u) * .2) solid var(--ink); padding: calc(var(--u) * .1) calc(var(--u) * 1); }
#menu .mn-hint i { font-style: normal; background: var(--ink); color: #fff; padding: 0 .4em; margin: 0 .3em 0 .7em; }
#menu .mn-hint i:first-child { margin-left: 0; }

/* a：驾驶室正面铺满，两人之间放游戏名和两个大项 */
#menu.mn-a .mn-pic { inset: 0; background-position: 50% 30%; }
#menu.mn-a .mn-title { left: 50%; top: calc(50% - var(--u) * 31); font-size: calc(var(--u) * 11); letter-spacing: calc(var(--u) * .6); padding: calc(var(--u) * .6) calc(var(--u) * 2.4) calc(var(--u) * 1); background: var(--acc); border: calc(var(--u) * .5) solid var(--ink); box-shadow: calc(var(--u) * 1) calc(var(--u) * 1) 0 var(--ink); transform: translateX(-50%) rotate(-2deg); }
#menu.mn-a .mn-item { left: calc(50% - var(--u) * 18); width: calc(var(--u) * 36); height: calc(var(--u) * 11.4); padding-left: calc(var(--u) * 6.4); transform: skewX(-5deg); }
#menu.mn-a .mn-item > * { transform: skewX(5deg); }
#menu.mn-a .i0 { top: calc(50% - var(--u) * 5); }
#menu.mn-a .i1 { top: calc(50% + var(--u) * 9.4); }
#menu.mn-a .mn-item.sel { margin-left: calc(var(--u) * -1.5); width: calc(var(--u) * 39); }
#menu.mn-a .mn-hint { left: 50%; top: calc(50% + var(--u) * 28); transform: translateX(-50%); }

/* b：海报。右边是图，左边一块斜切的黄版压着，游戏名分两行 */
#menu.mn-b .mn-pic { right: 0; top: 0; bottom: 0; left: 36%; background-position: 18% 50%; }
#menu.mn-b .mn-cut { position: absolute; inset: 0; background: var(--ink); clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%); }
#menu.mn-b .mn-cut::after { content: ''; position: absolute; inset: 0; background: var(--acc) var(--dots); background-size: 5px 5px; clip-path: polygon(0 0, 56% 0, 42% 100%, 0 100%); }
#menu.mn-b .mn-en { white-space: pre; font-size: calc(var(--u) * 2); padding-top: calc(var(--u) * .6); }
#menu.mn-b .mn-title { left: calc(var(--u) * 6); top: calc(50% - var(--u) * 34); font-size: calc(var(--u) * 13.5); line-height: 1.08; letter-spacing: calc(var(--u) * .6); color: var(--paper); background: var(--ink); padding: 0 calc(var(--u) * 2) calc(var(--u) * 1.4); white-space: pre; }
#menu.mn-b .mn-item { left: calc(var(--u) * 6); width: calc(var(--u) * 40); height: calc(var(--u) * 10); padding-left: calc(var(--u) * 6.2); background: none; border-color: transparent; box-shadow: none; }
#menu.mn-b .i0 { top: calc(50% + var(--u) * 5); }
#menu.mn-b .i1 { top: calc(50% + var(--u) * 16); }
#menu.mn-b .mn-item.sel { background: var(--paper); border-color: var(--ink); box-shadow: calc(var(--u) * .8) calc(var(--u) * .8) 0 var(--ink); }
#menu.mn-b .mn-hint { left: calc(var(--u) * 6); top: calc(50% + var(--u) * 28); }

/* c：两格漫画，一格一个模式；没选中的那一格是灰的 */
#menu.mn-c { background: var(--ink); }
#menu.mn-c .mn-title { left: 0; right: 0; top: 0; height: calc(var(--u) * 15); font-size: calc(var(--u) * 10); line-height: calc(var(--u) * 10.4); padding-top: calc(var(--u) * 1.7); text-align: center; letter-spacing: calc(var(--u) * 5); text-indent: calc(var(--u) * 5); background: var(--acc); }
#menu.mn-c .mn-en { font-size: calc(var(--u) * 2.2); line-height: calc(var(--u) * 2.7); letter-spacing: calc(var(--u) * .9); text-indent: calc(var(--u) * .9); }
#menu.mn-c .mn-item { top: calc(var(--u) * 16); bottom: calc(var(--u) * 5); border: 0; box-shadow: none; background: var(--ink); overflow: hidden; }
#menu.mn-c .i0 { left: calc(var(--u) * 1); right: 44%; clip-path: polygon(0 0, 100% 0, 86% 100%, 0 100%); }
#menu.mn-c .i1 { left: 48.8%; right: calc(var(--u) * 1); clip-path: polygon(15.4% 0, 100% 0, 100% 100%, 0 100%); }
#menu.mn-c .mn-pic { inset: 0; filter: grayscale(1) brightness(.6); }
#menu.mn-c .i0 .mn-pic { background-position: 28% 50%; }
#menu.mn-c .i1 .mn-pic { background-position: 46% 50%; }
#menu.mn-c .mn-item.sel .mn-pic { filter: none; }
#menu.mn-c .mn-lab { position: absolute; bottom: calc(var(--u) * 3); width: calc(var(--u) * 37); height: calc(var(--u) * 11); padding: calc(var(--u) * .6) 0 0 calc(var(--u) * 6); background: var(--paper); border: calc(var(--u) * .4) solid var(--ink); }
#menu.mn-c .i0 .mn-lab { left: calc(var(--u) * 4); }
#menu.mn-c .i1 .mn-lab { right: calc(var(--u) * 4); }
#menu.mn-c .sel .mn-lab { background: var(--acc); box-shadow: calc(var(--u) * .8) calc(var(--u) * .8) 0 var(--ink); }
#menu.mn-c .mn-hint { left: 50%; bottom: calc(var(--u) * .8); transform: translateX(-50%); }

/* 竖的、窄的窗口：图在上，菜单在下 */
@media (max-aspect-ratio: 1/1) {
  #menu { --u: min(calc(100vw / 48), calc(100vh / 76)); }
  #menu.mn-a .mn-pic { inset: 0 0 auto 0; height: min(56.25vw, 45vh); border-bottom: calc(var(--u) * .4) solid var(--ink); background-position: 50% 0; }
  #menu .mn-en { font-size: calc(var(--u) * 1.7); letter-spacing: calc(var(--u) * .2); }
  #menu.mn-a .mn-title { top: calc(min(56.25vw, 45vh) - var(--u) * 6); font-size: calc(var(--u) * 8.4); }
  #menu.mn-a .i0 { top: calc(50% + var(--u) * 3); }
  #menu.mn-a .i1 { top: calc(50% + var(--u) * 17); }
  #menu.mn-a .mn-hint { top: auto; bottom: calc(var(--u) * 2); }
  #menu.mn-b .mn-pic { inset: 0 0 auto 0; height: 46vh; background-position: 50% 50%; }
  #menu.mn-b .mn-cut { clip-path: polygon(0 40%, 100% 30%, 100% 100%, 0 100%); }
  #menu.mn-b .mn-cut::after { clip-path: polygon(0 40.8%, 100% 30.8%, 100% 100%, 0 100%); }
  #menu.mn-b .mn-en { font-size: calc(var(--u) * 1.6); }
  #menu.mn-b .mn-title { left: calc(var(--u) * 3); top: calc(50% - var(--u) * 20); font-size: calc(var(--u) * 10); }
  #menu.mn-b .mn-item { left: calc(var(--u) * 3); width: calc(var(--u) * 38); }
  #menu.mn-b .i0 { top: calc(50% + var(--u) * 9); }
  #menu.mn-b .i1 { top: calc(50% + var(--u) * 20.5); }
  #menu.mn-b .mn-hint { left: calc(var(--u) * 3); top: auto; bottom: calc(var(--u) * 2); }
  #menu.mn-c .mn-en { font-size: calc(var(--u) * 1.7); line-height: calc(var(--u) * 2.4); letter-spacing: calc(var(--u) * .4); text-indent: calc(var(--u) * .4); }
  #menu.mn-c .mn-title { height: calc(var(--u) * 12); font-size: calc(var(--u) * 7.6); line-height: calc(var(--u) * 8); padding-top: calc(var(--u) * 1.3); letter-spacing: calc(var(--u) * 2); text-indent: calc(var(--u) * 2); }
  #menu.mn-c .mn-item { left: calc(var(--u) * .8); right: calc(var(--u) * .8); }
  #menu.mn-c .i0 { top: calc(var(--u) * 13); bottom: calc(50% - var(--u) * 5); clip-path: polygon(0 0, 100% 0, 100% 88%, 0 100%); }
  #menu.mn-c .i1 { top: calc(50% + var(--u) * 2.6); bottom: calc(var(--u) * 5); clip-path: polygon(0 12%, 100% 0, 100% 100%, 0 100%); }
  #menu.mn-c .i0 .mn-lab { left: calc(var(--u) * 2); bottom: calc(var(--u) * 4.5); }
  #menu.mn-c .i1 .mn-lab { right: calc(var(--u) * 3); bottom: calc(var(--u) * 2); }
}
`;

function progress() {
  const p = new Prefs(true), n = p.storyReached();
  if (n < 2) return p.reached() ? '开到了第 1 段' : '';
  return n >= 9 ? '开到了尾声' : '开到了第 ' + n + ' 段';
}

const q = new URLSearchParams(location.search);
const V = ['a', 'b', 'c'].includes(q.get('menu')) ? q.get('menu') : 'a';
try { if (V === 'a') sessionStorage.removeItem('naiwaMenu'); else sessionStorage.setItem('naiwaMenu', V); sessionStorage.removeItem('naiwaBoot'); } catch (e) { /* 存不了：回来时是默认那一版 */ }

const style = document.createElement('style'); style.id = 'menu-css'; style.textContent = CSS; document.head.appendChild(style);
const root = document.createElement('div'); root.id = 'menu'; root.className = 'mn-' + V;
const ITEMS = [{ name: '剧情模式', sub: progress(), go: story }, { name: '多人模式', sub: '和朋友一起开，最多 4 人', go: multi }];
const pic = (k) => `<span class="mn-pic" style="background-image:url('${PIC[V][k]}')"></span>`;
const item = (it, i) => {
  const body = `<b>${i + 1}</b><span class="mn-name">${it.name}</span><span class="mn-sub">${it.sub}</span>`;
  return `<button type="button" tabindex="-1" class="mn-item i${i}">${V === 'c' ? pic(i) + `<span class="mn-lab">${body}</span>` : body}</button>`;
};
root.innerHTML = (V === 'c' ? '' : pic(0)) + (V === 'b' ? '<div class="mn-cut"></div>' : '')
  + `<h1 class="mn-title">${V === 'b' ? '逍遥\n蛙外' : '逍遥蛙外'}<small class="mn-en">${V === 'b' ? 'NAIWA:\nOUTLAW ON WHEELS' : 'NAIWA: OUTLAW ON WHEELS'}</small></h1>${ITEMS.map(item).join('')}<div class="mn-hint"><i>↑</i><i style="margin-left:0">↓</i>选<i>回车</i>进<i>1</i><i style="margin-left:0">2</i>直接进</div>`;
const btns = [...root.querySelectorAll('.mn-item')];
let sel = 0, gone = false;
btns.forEach((b, i) => {
  b.addEventListener('mousemove', () => select(i));
  b.addEventListener('click', () => choose(i));
});
function select(i) { sel = i; btns.forEach((b, k) => b.classList.toggle('sel', k === i)); }
function choose(i) { if (gone) return; select(i); gone = true; ITEMS[i].go(); }
function multi() { location.href = 'mp.html'; }
function story() {
  removeEventListener('keydown', onKey); removeEventListener('pageshow', onShow);
  document.documentElement.classList.remove('menu-on');   // 露出载入画面
  root.remove(); style.remove();
  window.__menu = null;
  window.naiwaGo();
}
// 选多人以后按浏览器的后退回来：页面可能是原样放回来的，要能再选
function onShow(e) { if (e.persisted) gone = false; }
function onKey(e) {
  if (!root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'enter'].includes(k)) e.preventDefault();
  if (k === 'arrowup' || k === 'arrowleft' || k === 'w' || k === 'a') select(0);
  else if (k === 'arrowdown' || k === 'arrowright' || k === 's' || k === 'd') select(1);
  else if (e.repeat) return;
  else if (k === 'enter' || k === ' ') choose(sel);
  else if (k === '1' || k === '2') choose(+k - 1);
}
addEventListener('keydown', onKey);
addEventListener('pageshow', onShow);
select(0);
document.body.appendChild(root);
document.title = '逍遥蛙外 · NAIWA: OUTLAW ON WHEELS';
window.__menu = { v: V, ready: performance.now(), sel: () => sel };   // 验收工具读：哪一版、打开后多少毫秒可操作
