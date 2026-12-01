// 多人：从自己的座位看世界。复用单人的 View / World / Hud（View.seat = 我的座位），在上面加：
//   - 别的 3 辆车（真人和机器人）：同一个玩家车模型，按座位上色；车顶上的名字牌（DOM，跟着投影走）
//   - 多人界面：名次（1/4）、四个人在路上的位置（小进度条）、别人被拦下 / 被带走的一行提示
//   - Hud 用的 snapshot 按我的座位算（单人的 game.snapshot 写死 0 号）
// MP4：
//   - 「先走再改」：别人的车画在「猜的位置 + 平滑偏移」（sync.js 的 Smoother），重算挪动时不跳
//   - 提示、罚单、消息栏只对「定下来的」事件起反应（frame 的 final 参数）；自己车的手感（车速、违章图章、车况）照旧读世界（猜的）
//   - 出发屏不再显示第一关的「停止值机」：第一名到达后显示收车倒计时
// 没有剧情层：没有台词、说明框、过场卡片；副驾小窗不要。
import { View } from '../../view.js';
import { Hud } from '../../hud.js';
import { rushSnap } from '../../rush.js';   // FIXUI：狂飙表用的数
import { Events } from '../../events.js';
import { VIEW, COL } from '../../viewconfig.js';
import { cutoffLeft } from '../match.js';

const C = CONFIG;
// 每个座位固定一个颜色（所有窗口里一样，截图好对照）：0 号黄（单人玩家车的颜色）、1 蓝、2 红、3 绿
// 1 号原来用对向车的蓝（onc0），在网点阴影下偏灰；换成调色板里更饱和的蓝（警灯的 barBlue）
export const SEAT_COL = ['player', 'barBlue', 'signRed', 'signGreen'];
export const seatHex = (s) => VIEW.colors[SEAT_COL[s]];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 别人的事件 → 一行提示（自己的事件走 Hud 的消息栏，和单人一样）
const OTHER = {
  chase: (n) => n + ' 被警察盯上了',
  stopcmd: (n) => n + ' 被拦下了',
  ticket: (n, e) => (e.arrest ? n + ' 无证驾驶，被带走了' : n + ' 吃了罚单：' + (e.what || '')),
  out: (n, e) => (e.arrest === undefined ? n + ' 被带走了' : ''),
  cam: (n, e) => (e.result === 'caught' ? n + ' 闯红灯被拍到了' : ''),
  lured: (n, e, G) => n + ' 身后的警车被 ' + G.cars[e.by].name + ' 引走了',
  finish: (n, e, G) => n + ' 到终点了' +(G.mpCut && G.finishOrder.length <= 1 ? `，其余的人还有 ${G.mpCut} 秒` : ''),
};
const LABEL_POS = [['bottom', 24], ['top', 22], ['bottom', 44], ['top', 42]];   // 进度条上挨得近的名字：上 / 下 / 更上 / 更下（mp.css 把进度条和名次框往上挪了，四层都放得下）

export class SeatView {
  constructor({ canvas, hudRoot, mpRoot, tagRoot, level, seat, G, sm, humans, trackName, sound }) {
    this.level = level; this.seat = seat; this.G = G; this.sm = sm || null; this.humans = humans || [];
    this.view = new View(canvas, Object.assign({}, level, { airportSigns: false }));   // MP7：不画机场的牌子、广告和航站楼（world.js 原有的可选项，第二关就这么用；只给画面，规则拿的还是原来的 level）
    this.view.seat = seat;
    this.view.setGame(G);
    const W = this.view.world;
    // 我的车：单人的玩家车，换成我的座位颜色；别人的车：同一个模型，各自的颜色
    W.player.userData.mat.uniforms.uPaint.value = COL[SEAT_COL[seat]];
    this.cars = [];
    for (let s = 0; s < G.cars.length; s++) {
      if (s === seat) { this.cars.push(null); continue; }
      const g = W.factory.makePlayer(); g.userData.mat.uniforms.uPaint.value = COL[SEAT_COL[s]];
      W.scene.add(g); this.cars.push(g);
    }
    const upd = W.update.bind(W);
    W.update = (G2, camZ, pv) => { upd(G2, camZ, pv); this.placeOthers(G2); };
    // MP7：右上角那一块原来是第一关的机场出发屏（航班号、目的地 机场），罚单的民警是剧情里的老费。多人换成这一局的路：路名 / 总长 / 还剩多少米（还剩由 Hud 接在总长后面）
    const km = (((level.config && level.config.trackLen) || C.trackLen) / 1000).toFixed(1);
    const hudLevel = Object.assign({}, level, { destName: undefined, hudDest: undefined, copName: '路面交警',
      hud: Object.assign({}, level.hud, { c1: '这一局的路', no: trackName || '生成的路', c2: '总长', dest: km + ' 公里' }) });
    if (hudRoot.__hud) hudRoot.__hud.destroy();   // FIXUI：上一局的 Hud 摘掉监听
    this.hud = hudRoot.__hud = new Hud(hudRoot, hudLevel);
    this.hudRoot = hudRoot; this.hud.sound = sound || null;
    this.hud.storyCards = true;   // 到达 / 被带走的中间大字不要（多人有自己的结束画面）
    this.hud.keys = () => this.hud.html('keys', '<span><b>W</b> 油门</span><span><b>S</b> 刹车</span><span><b>A D</b> 换道</span><span><b>B</b> 标记</span><span><b>C</b> 色彩</span>' + (sound ? `<span><b>M</b> 声音${sound.muted ? '<em>关</em>' : '开'}</span><span><b>N</b> 音乐${sound.musicMuted ? '<em>关</em>' : '开'}</span>` : ''));
    this.hud.keys();
    this.mpRoot = mpRoot; this.tagRoot = tagRoot;
    mpRoot.innerHTML = `<div class="mp-rank"><div class="mp-lab">名次</div><b data-k="rank">1</b><i data-k="of">/ 4</i></div>
      <div class="mp-track"><div class="mp-line"></div><div class="mp-flag">终点</div><div data-k="dots"></div></div>
      <div class="mp-news" data-k="news"></div><div class="mp-wait" data-k="wait"></div>`;
    this.el = {}; mpRoot.querySelectorAll('[data-k]').forEach((e) => { this.el[e.dataset.k] = e; });
    this.el.dots.innerHTML = G.cars.map((c, s) => `<span class="mp-dot${s === seat ? ' me' : ''}" style="--c:${seatHex(s)}"><em>${esc(c.name)}</em></span>`).join('');
    tagRoot.innerHTML = G.cars.map((c, s) => (s === seat ? '<span></span>' : `<span class="mp-tag" style="--c:${seatHex(s)}">${esc(c.name)}</span>`)).join('');
    this.tags = [...tagRoot.children];
    this.news = []; this.z0 = G.cars.reduce((m, c) => Math.min(m, c.z), Infinity);
    this.wasBot = G.cars.map((c) => !!c.bot);
    Events.clear();
    Events.emit({ kind: 'state', src: 'game', t: 0, from: 'title', to: 'countdown', text: '' });   // Hud 收到这个会清空消息栏
  }

  resize() { this.view.resize(); }

  // 重放恢复以后世界换了一个对象（很少：对不上时以主机为准从头重放）
  setG(G) { if (G === this.G) return; this.G = G; this.view.setGame(G); }

  placeOthers(G) {
    const W = this.view.world, t = G.t, sm = this.sm;
    G.cars.forEach((c, s) => {
      const g = this.cars[s]; if (!g) return;
      if (c.out === 'absent' || c.finished) { g.visible = false; return; }
      let yaw = 0, roll = 0;
      if (c.laneT < 1) yaw = -(c.lane - c.laneFrom) * Math.sin(Math.PI * c.laneT) * 0.16;
      if (c.slide > 0) { yaw += Math.sin(t * 22 + s) * 0.18; roll = Math.sin(t * 17 + s) * 0.03; }
      W.factory.setDamage(g, Drive.dmgLevel(c));
      const dz = sm ? sm.z[s] : 0, dx = sm ? sm.x[s] : 0;   // 重算挪动的部分慢慢跟上（见 session.js Smoother）
      g.position.set(W.X(c.x + dx), 0, -(c.z + dz)); g.rotation.set(0, yaw, roll);
      g.userData.drawZ = c.z + dz;
      g.visible = !(c.invuln > 0 && c.slide <= 0 && Math.floor(t / 0.08) % 2 === 1);
      const hz = c.pull > 0 && Math.floor(t / 0.3) % 2 === 0;
      for (const l of g.userData.lamps) l.material.uniforms.uPaint.value = hz ? COL.hazardOn : COL.tailLight;
    });
  }

  // Hud 用的数据（和 game.snapshot 同样的字段，按我的座位算；没有教学段、没有「按规矩开」、没有停止值机）
  snapshot(state, countdown) {
    const G = this.G, p = G.cars[this.seat], lim = Drive.limitAt(p.z), cs = Drive.copStatus(G, p), it = G.W.inters[p.intIdx];
    let nextLight = null;
    if (it && it.z - p.z < 400) { const ls = Drive.lightState(it, G.t); nextLight = { dist: it.z - p.z, phase: ls.phase, left: ls.left, idx: p.intIdx, cam: G.W.cams.some((c) => c.inter === it.id), held: !!(it.hold && it.hold.fired === null) }; }
    // 出发屏那一行：没人到之前写「先到的赢」，第一名到了以后是收车倒计时（MP4）
    const cl = cutoffLeft(G);
    let board;
    if (cl === null) board = { lab: '多人 · 先到的赢', text: '—', cls: '' };
    else { const d10 = Math.floor(cl * 10), m = Math.floor(d10 / 600), sec = (d10 - m * 600) / 10; board = { lab: '收车', text: m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1), cls: cl < 15 ? ' soon' : '' }; }
    return {
      state, t: G.t, countdown,
      kmh: p.v * C.kmhPerMs, limitKmh: lim * C.kmhPerMs, speeding: p.viol.spd || p.viol.sev,
      license: p.license, licenseMax: C.license, unlicensed: p.unlicensed,
      bar: p.bar, tailBar: p.unlicensed ? C.tailBarUnlic : C.tailBar,
      cop: { k: cs.k, d: cs.d, tailLeft: p.tailLeft, tailTotal: p.tailTotal, pulled: p.pull > 0 },
      deadline: null, deadlineLeft: cl === null ? 0 : cl, deadlineOn: true, board, partyName: p.name, sinceTurn: G.t, turnT: 0,
      prologue: false, atTurn: true, lawfulLeft: null, lawfulLate: null, beats: null,
      distLeft: Math.max(0, C.trackLen - p.z), trackLen: C.trackLen, z: p.z,
      nextLight, violations: p.vList.slice(), dmg: Drive.dmgLevel(p), dmgMax: C.dmgMax, heatTier: Drive.heatTier(p), rush: rushSnap(p) /* FIXUI：狂飙表 */,
      seg: C.segs[Drive.segOf(p.z)].name, inTunnel: Drive.inTunnel(p.z), crashes: p.crashes, caught: p.caught, end: null,
    };
  }

  // 定下来的事件：我的 → 事件流（Hud 消息栏、罚单单据、扣分）；别人的 → 一行提示
  pump(final) {
    const G = this.G;
    for (const e of final || []) {
      if (e.kind === 'vio' || e.car < 0 || !G.cars[e.car]) continue;
      if (e.car === this.seat) { Events.emit(Object.assign({ src: 'rule' }, e)); continue; }
      const f = OTHER[e.kind]; if (!f) continue;
      const txt = f(G.cars[e.car].name, e, G); if (!txt) continue;
      this.addNews(e.car, txt);
    }
    // 真人座位被机器人接管 / 接回（接管和接回都在定下来的按键流里，所有端同一步切换）
    G.cars.forEach((c, s) => {
      const b = !!c.bot; if (b === this.wasBot[s]) return; this.wasBot[s] = b;
      if (!this.humans.includes(s) || c.finished || c.out) return;
      this.addNews(s, s === this.seat ? (b ? '我的网络断了，机器人先替我开' : '连回来了，接着自己开') : (b ? c.name + ' 掉线了，机器人代开' : c.name + ' 连回来了'));
    });
  }
  addNews(s, text) { this.news.push({ t: this.G.t, s, text }); if (this.news.length > 3) this.news.shift(); }

  // 每帧画：state = 'countdown' | 'driving' | 'done'；countdown 秒；wait = 结束后等别人时的一行字；final = 这一帧定下来的事件
  frame(dt, state, countdown, wait, final) {
    const G = this.G, me = G.cars[this.seat];
    this.pump(final);
    if (me.graze >= G.t - 0.1 && !(me.slide > 0) && Math.abs(G.t - (this.grazeAt ?? -9)) > 0.35) { this.grazeAt = G.t; this.view.shake(0.22, 0.22); }
    else if (me.touch >= G.t - 0.1 && !(me.slide > 0) && Math.abs(G.t - (this.grazeAt ?? -9)) > 0.35) { this.grazeAt = G.t; this.view.shake(0.12, 0.18); }   // AI2：轻剐蹭：镜头轻抖一下（和单人一致）
    this.view.frame(G, dt);
    const hs = state === 'countdown' ? 'countdown' : me.finished ? 'arrived' : me.out === 'arrest' ? 'arrested' : 'driving';
    this.hud.update(this.snapshot(hs, countdown));
    // 名次、进度条
    const ord = Drive.order(G), rank = ord.indexOf(me) + 1;
    if (this.el.rank.textContent !== String(rank)) this.el.rank.textContent = String(rank);
    const L = C.trackLen - this.z0, dots = [...this.el.dots.children];
    const fs = G.cars.map((c) => Math.max(0, Math.min(1, (c.z - this.z0) / L)));
    // 挨得近的点（相差不到 7%）名字错开四层，起点四个点叠在一起时也看得到四个名字
    const byF = fs.map((f, s) => s).sort((a, b) => fs[a] - fs[b] || a - b), slot = [];
    byF.forEach((s, k) => { let n = 0; for (let j = 0; j < k; j++) if (fs[s] - fs[byF[j]] < 0.07) n++; slot[s] = n % 4; });
    dots.forEach((d, s) => {
      const c = G.cars[s];
      d.style.left = (fs[s] * 100).toFixed(2) + '%';
      const cls = 'mp-dot' + (s === this.seat ? ' me' : '') + (c.out === 'arrest' ? ' gone' : c.finished ? ' done' : c.pull > 0 ? ' pulled' : '');
      if (d.className !== cls) d.className = cls;
      const em = d.firstChild, [side, px] = LABEL_POS[slot[s]], key = side + px;
      if (em.dataset.p !== key) { em.dataset.p = key; em.style.top = side === 'top' ? px + 'px' : 'auto'; em.style.bottom = side === 'bottom' ? px + 'px' : 'auto'; }
    });
    this.news = this.news.filter((n) => G.t - n.t < 4 && n.t <= G.t + 0.01);
    const nh = this.news.map((n) => `<div style="--c:${seatHex(n.s)}"><i></i>${esc(n.text)}</div>`).join('');
    if (this.el.news.innerHTML !== nh) this.el.news.innerHTML = nh;
    const wt = wait || '';
    if (this.el.wait.textContent !== wt) { this.el.wait.textContent = wt; this.el.wait.style.display = wt ? 'block' : 'none'; }
    // 车顶名字牌。被提示、倒计时大数字、中间的等待字挡住的那几个：挪到挡住它的东西的下面（MP4）
    const block = [];
    for (const el of [this.el.news, this.el.wait, this.hudRoot.querySelector('.count')]) {
      if (!el || !el.offsetParent && el.style.display !== 'block') continue;
      const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) block.push(r);
    }
    const placed = [], near = G.cars.map((c, s) => s).sort((a, b) => G.cars[a].z - G.cars[b].z);   // 近的先放
    near.forEach((s) => {
      const c = G.cars[s], tag = this.tags[s]; if (s === this.seat) return;
      const g = this.cars[s], zz = g && g.userData.drawZ !== undefined ? g.userData.drawZ : c.z, d = zz - this.view.camZ;
      if (!g || !g.visible && !(c.invuln > 0) || c.out === 'absent' || c.finished || d < 2 || d > 260) { tag.style.display = 'none'; return; }
      const q = this.view.projectW(g.position.x, 2.7, zz);
      if (!q.visible) { tag.style.display = 'none'; return; }
      const sc = Math.max(0.55, Math.min(1, 40 / d));
      let y = q.y;
      const w = 90 * sc, h = 26 * sc;   // 名字牌大约多大（按缩放估，不量 DOM，省得每帧重排）
      for (const r of block) if (q.x + w / 2 > r.left && q.x - w / 2 < r.right && y > r.top && y - h < r.bottom) y = r.bottom + h + 6;
      for (const r of placed) if (q.x + w / 2 > r.l && q.x - w / 2 < r.r && y > r.t && y - h < r.b) y = r.t - 3;   // 和近处的名字牌叠在一起：往上摞
      placed.push({ l: q.x - w / 2, r: q.x + w / 2, t: y - h, b: y });
      tag.style.display = 'block';
      tag.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(y)}px) translate(-50%, -100%) scale(${sc.toFixed(2)})`;
    });
  }
}

// 名次表（一局结束后）。rows = match.js results(G) 再加上 vio（违章次数）、seen（被看见次数）
export function resultsTable(rows, seat, cut) {
  const st = (r) => (r.state === 'finish' ? `<b>${r.time.toFixed(1)} 秒</b>`
    : r.state === 'arrest' ? `<b class="red">被带走</b><small>第 ${(r.time || 0).toFixed(1)} 秒</small>`
      : `<b>没完成</b><small>${r.state === 'dnf' && cut ? `第一名到达 ${cut} 秒后收车，` : ''}还差 ${Math.max(0, Math.round(C.trackLen - r.z))} 米</small>`);
  return `<table class="mp-res"><thead><tr><th>名次</th><th>谁</th><th>到达</th><th>违章</th><th>被看见</th><th>罚单</th><th>撞车</th><th>驾照</th></tr></thead><tbody>`
    + rows.map((r) => `<tr class="${r.seat === seat ? 'me' : ''}${r.state === 'arrest' ? ' gone' : ''}${r.state !== 'finish' && r.state !== 'arrest' ? ' dnf' : ''}"><td class="pl">${r.place}</td><td><i style="--c:${seatHex(r.seat)}"></i>${esc(r.name)}${r.state === 'arrest' ? '<b class="stamp">带走</b>' : ''}${r.bot ? `<small>${r.human ? '掉线后由机器人开' : '机器人'}</small>` : ''}${r.seat === seat ? '<small>我</small>' : ''}</td>`
      + `<td>${st(r)}</td><td>${r.vio}</td><td>${r.seen}</td><td>${r.caught}</td><td>${r.crashes}</td><td>${r.unlicensed ? '吊销' : r.license + ' 分'}</td></tr>`).join('')
    + '</tbody></table>';
}
