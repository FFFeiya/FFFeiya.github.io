// 多人：大厅里的奶蛙小窗和换饰品（Lobby、NetLobby 共用，lobby.js 的 renderCard 调）。
//   座位卡上放一个 MiniCab（真人画他选的，机器人按性格）；自己的卡每个槽一行 ← →。
//   键盘：↑ ↓ 选哪个槽，← → 换（在输入框里打字时不管）；Tab 到箭头按钮上回车也行。
//   小窗不动的时候不画（换了东西、卡片重排了才画一帧）；开局时 close() 全放掉，回大厅再建，一帧建一个。
import { MiniCab } from './minicab.js';
import { SLOTS, itemName, stepLook, saveLook, seatLook } from './look.js';

const mine = (lb, x) => x.kind === 'human' && x.cid && x.cid === lb.myCid();
const FOCUS = ['data-look', 'data-act'];

export function lookHtml(lb, x, i) {
  if (x.kind === 'empty') return '';
  const rows = !mine(lb, x) ? '' : '<div class="lb-look">' + SLOTS.map((s, k) => `<div class="lk-row${k === lb.lookUI.slot ? ' on' : ''}" data-slot="${k}"><span>${s.name}</span><button data-look="${s.key}-" title="上一样">←</button><b>${itemName(lb.look[s.key])}</b><button data-look="${s.key}+" title="下一样">→</button></div>`).join('') + '<small>↑ ↓ 选，← → 换</small></div>';
  return `${lb.draw ? `<div class="lb-cab" data-cab="${i}"></div>` : ''}${rows}`;
}

export class LookUI {
  constructor(lb) {
    this.lb = lb; this.slot = 0; this.cabs = new Map(); this.html = null; this.raf = 0; this.want = [];
    this.onKey = (e) => {
      const t = e.target, k = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key];
      if (!k || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || !this.shown() || !lb.seated()) return;
      e.preventDefault();
      if (k === 'l' || k === 'r') this.step(SLOTS[this.slot].key, k === 'l' ? -1 : 1);
      else { this.slot = (this.slot + (k === 'u' ? SLOTS.length - 1 : 1)) % SLOTS.length; lb.render(); }
    };
    this.onSize = () => { for (const c of this.cabs.values()) c.resize(); };
    addEventListener('keydown', this.onKey); addEventListener('resize', this.onSize);
  }
  shown() { return this.lb.active && this.lb.root.style.display !== 'none'; }
  step(key, d) { this.slot = SLOTS.findIndex((s) => s.key === key); const v = stepLook(this.lb.look, key, d); saveLook(v); this.lb.setLook(v); }

  // 换卡片的内容：和上次一样就不动（返回 false）。小窗的画布搬到新卡片上，键盘焦点也接回去
  swap(html) {
    const root = this.lb.root, same = html === this.html && !!this.card && root.firstElementChild === this.card;
    if (!same) {
      const a = document.activeElement, at = a && root.contains(a) ? FOCUS.find((n) => a.hasAttribute(n)) : null, key = at && a.getAttribute(at);
      const typed = key === 'name' ? [a.value, a.selectionStart, a.selectionEnd] : null;
      if (typed) a.onchange = null;   // 打到一半被换掉：不算改完
      for (const c of this.cabs.values()) c.box.remove();
      root.innerHTML = html; this.html = html; this.card = root.firstElementChild;
      const b = key ? root.querySelector(`[${at}="${key}"]`) : null;
      if (b) { b.focus({ preventScroll: true }); if (typed) { b.value = typed[0]; b.setSelectionRange(typed[1], typed[2]); } }
      root.querySelectorAll('[data-look]').forEach((e) => { e.onclick = () => this.step(e.dataset.look.slice(0, -1), e.dataset.look.endsWith('-') ? -1 : 1); });
      root.querySelectorAll('[data-slot]').forEach((e) => { e.onpointerdown = () => { this.slot = +e.dataset.slot; root.querySelectorAll('[data-slot]').forEach((r) => r.classList.toggle('on', r === e)); }; });
    }
    if (this.shown()) this.mount(!same);
    return !same;
  }

  mount(moved) {
    const lb = this.lb, L = lb.L, slots = new Map([...lb.root.querySelectorAll('[data-cab]')].map((e) => [+e.dataset.cab, e]));
    for (const [i, c] of this.cabs) if (!slots.has(i)) { c.box.remove(); c.dispose(); this.cabs.delete(i); }
    this.want = [];
    for (const [i, el] of slots) {
      const look = mine(lb, L.seats[i]) ? lb.look : seatLook(L.seats[i]), c = this.cabs.get(i);
      if (!c) { this.want.push({ i, el, look }); continue; }
      if (moved) { el.appendChild(c.box); c.resize(); c.dirty = true; c.frame(0, null); }   // 搬完马上画一帧，免得闪一下
      c.setLook(look);
    }
    if (slots.size && !this.raf) this.raf = requestAnimationFrame(() => this.frame());
  }
  frame() {
    this.raf = 0;
    if (!this.shown()) return;
    const w = this.want.shift();
    if (w) {
      const box = document.createElement('div'); w.el.appendChild(box);
      const c = new MiniCab(box, { seatHex: this.lb.seatHex(w.i), idleFps: 0.0001 });   // 只在要重画时画
      this.cabs.set(w.i, c); c.setLook(w.look);
    }
    for (const c of this.cabs.values()) c.frame(0, null);
    this.raf = requestAnimationFrame(() => this.frame());
  }
  close() {
    cancelAnimationFrame(this.raf); this.raf = 0; this.want = [];
    for (const c of this.cabs.values()) { c.box.remove(); c.dispose(); }
    this.cabs.clear();
  }
  destroy() { this.close(); removeEventListener('keydown', this.onKey); removeEventListener('resize', this.onSize); }

  // 测试用：n 帧，每帧把小窗全画一遍并等 GPU 画完，返回每帧毫秒数（从小到大）
  bench(n = 120) {
    const cs = [...this.cabs.values()], px = new Uint8Array(4), ms = [];
    for (let i = 0; i < n + 20; i++) {
      const t0 = performance.now();
      for (const c of cs) { c.dirty = true; c.frame(0, null); }
      for (const c of cs) { const gl = c.ink.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      if (i >= 20) ms.push(performance.now() - t0);   // 前 20 帧热身
    }
    return { n: cs.length, size: cs.map((c) => c.w + 'x' + c.h), ms: ms.sort((a, b) => a - b) };
  }
}
