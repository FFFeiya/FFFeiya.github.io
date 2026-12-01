// 多人：大厅。房主说了算：房主手里有一份座位表，变了就发给所有人；别人只发「我来了 / 改名 / 准备」。
// 两种实现，对 app.js 是同一个接口（L、isHost、ready、humans()、canStart()、seated()、setReady()、setTrack()、start()、render()、status）：
//   Lobby     经本机转发 / BroadcastChannel 的 link（开发用）：座位表自己同步（下面的消息）
//   NetLobby  真联网（net/net.js，PeerJS）：座位、名字、准备、阶段、开局时刻都用联网层自己的大厅同步（net.lobby，房主说了算），
//             这一局的路、机器人性格、开局消息放在 net.lobby.settings 里
// 座位：真人 / 机器人（房主选性格）/ 空（等人来；开局时机器人补）。房主固定坐 1 号座位（座位 0）。
// Lobby 的消息（link 上，d.t）：hello { name } 我来了 → 房主；lobby { L } 座位表 → 所有人；name { v } / ready { v } → 房主；full 房间满了 → 那个人；
//   start { m } 开局 → 所有人（m 见 app.js startMatch）。
import { trackHtml } from './track.js';
import { savedLook, cleanLook, seatLook } from './look.js';   // 饰品：界面和小窗在 lookui.js
import { LookUI, lookHtml } from './lookui.js';

const BOT_KINDS = ['steady', 'rash', 'sly', 'allin'];
export const DEFAULT_BOTS = ['rash', 'sly', 'steady', 'allin'];
export const botName = (k) => (CONFIG.ai && CONFIG.ai[k] ? CONFIG.ai[k].name : k);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cleanName = (s, d) => (String(s || '').replace(/[<>&"\s]+/g, ' ').trim().slice(0, 8) || d);
const newId = () => Math.random().toString(36).slice(2, 8);

// 两种大厅共用的画法
function renderCard(lb) {
  if (!lb.active) return;
  if (!lb.lookUI) lb.lookUI = new LookUI(lb);
  const L = lb.L, me = lb.myCid();
  let seats = '';
  if (L) seats = L.seats.map((x, i) => {
    const kind = x.kind === 'human' ? (i === 0 ? '房主' : '真人') : x.kind === 'bot' ? '机器人' : '空';
    const who = x.kind === 'human' ? esc(x.name) : x.kind === 'bot' ? esc(botName(x.bot)) : '等人来…';
    const off = x.kind === 'human' && x.connected === false ? '<b class="no">掉线了，等他连回来</b>' : '';
    const sub = off || (x.kind === 'human' ? (i === 0 ? '' : x.ready ? '<b class="ok">准备好了</b>' : '<b class="no">还没准备</b>') : x.kind === 'bot' ? '性格：' + esc(botName(x.bot)) : '开局时机器人补上');
    const click = lb.isHost && x.kind !== 'human' ? ` data-seat="${i}" title="点一下换：空 / 稳的 / 莽的 / 鸡贼的 / 狂飙"` : '';
    return `<div class="lb-seat k-${x.kind}${x.cid && x.cid === me ? ' me' : ''}"${click} style="--c:${lb.seatHex(i)}"><div class="lb-no">${i + 1}</div><div class="lb-kind">${kind}</div><div class="lb-who">${who}${x.cid && x.cid === me ? '<em>我</em>' : ''}</div><div class="lb-sub">${sub}</div>${lookHtml(lb, x, i)}</div>`;
  }).join('');
  const nH = lb.humans().length;
  const act = lb.isHost
    ? `<button class="lb-go" data-act="start"${lb.canStart() ? '' : ' disabled'}>开始</button><div class="lb-hint">${lb.canStart() ? nH + ' 个真人，' + (4 - nH) + ' 个机器人' : '等所有真人点「准备」'}</div>`
    : L && lb.seated() ? `<button class="lb-go${lb.ready ? ' on' : ''}" data-act="ready">${lb.ready ? '取消准备' : '准备'}</button><div class="lb-hint">${lb.ready ? '等房主开始' : '准备好了点一下'}</div>` : '';
  const html = `<div class="lb-card">
    <div class="lb-title">多人 · 先到的赢</div>
    <div class="lb-room"><span>房间码</span><b>${esc(lb.room)}</b><input readonly value="${esc(lb.invite)}" data-act="url" title="把这个链接发给要一起玩的人"><button class="lb-go small" data-act="copy">复制邀请链接</button></div>
    ${L ? trackHtml(L.track) : ''}
    <div class="lb-seats">${seats || '<div class="lb-wait">正在连房主…</div>'}</div>
    <div class="lb-row"><label>我的名字 <input data-act="name" maxlength="8" value="${esc(lb.name)}"></label>${act}${lb.extraRow ? lb.extraRow() : ''}</div>
    <div class="lb-status">${esc(lb.status)}</div>
    <div class="lb-help">W 油门　S 刹车　A D 换道　B 标记　C 色彩　M 静音　N 关音乐。没来齐的座位由机器人开；第一名到达后其余的人还有 30 秒。一局结束回到这里，房主再点开始就换下一条路。${lb.netNote || ''}</div>
  </div>`;
  if (!lb.lookUI.swap(html)) return;   // 和上次一样就不重画（房主每秒广播一次；重画会丢键盘焦点、打断正在打的名字）
  lb.root.querySelectorAll('[data-seat]').forEach((e) => { e.onclick = () => lb.cycleSeat(+e.dataset.seat); });
  if (lb.onRendered) lb.onRendered(lb.root);   // MP6：app.js 往名字那一行加的「嘲讽：开 / 关」（extraRow）在这里接上点击
  const q = (k) => lb.root.querySelector(`[data-act="${k}"]`);
  if (q('start')) q('start').onclick = () => { if (lb.canStart() && lb.onHostStart) lb.onHostStart(); };
  if (q('ready')) q('ready').onclick = () => lb.setReady(!lb.ready);
  q('name').onchange = (e) => { lb.setName(e.target.value); e.target.value = lb.name; };
  q('url').onclick = (e) => e.target.select();
  q('copy').onclick = () => {
    const done = () => { lb.status = '邀请链接复制好了，发给朋友就行。'; lb.render(); };
    try { navigator.clipboard.writeText(lb.invite).then(done, () => { q('url').select(); document.execCommand('copy'); done(); }); } catch (e) { q('url').select(); try { document.execCommand('copy'); done(); } catch (x) { /* 复制不了就自己选 */ } }
  };
}

export class Lobby {
  // opts: { root, link, room, isHost, name, seatHex, bots（空座位开局时用的机器人）, invite, onStart(m), onLeft(text) }
  constructor(o) {
    Object.assign(this, { root: o.root, link: o.link, room: o.room, isHost: o.isHost, seatHex: o.seatHex, onStart: o.onStart, onLeft: o.onLeft, invite: o.invite });
    this.name = cleanName(o.name, this.isHost ? '房主' : '玩家');
    this.bots = o.bots || DEFAULT_BOTS; this.draw = o.draw; this.look = savedLook();
    this.ready = false; this.L = null; this.status = ''; this.active = true;
    if (this.isHost) {
      this.L = { host: this.link.cid, round: 0, track: null, seats: [0, 1, 2, 3].map((s) => ({ kind: 'empty', cid: null, name: '', ready: false, bot: this.bots[s] || 'sly' })) };
      Object.assign(this.L.seats[0], { kind: 'human', cid: this.link.cid, name: this.name, ready: true, look: this.look });
      this.timer = setInterval(() => this.broadcast(), 1000);   // 新来的、丢了包的都能拿到
    } else {
      this.hello = setInterval(() => { if (!this.L) this.hi('*'); }, 800);
      this.hi('*');
      this.lost = setTimeout(() => { if (!this.L) { this.status = '找不到这个房间：房主没开，或者已经走了。'; this.render(); } }, 3000);
    }
    this.render();
  }
  hi(to) { this.link.send(to, { t: 'hello', name: this.name, look: this.look }); }
  myCid() { return this.link.cid; }
  seated() { return !!this.L && this.L.seats.some((x) => x.cid === this.link.cid); }

  // link 收到的大厅消息（app.js 先让按键包走 GameTransport，剩下的给这里）
  onMsg(from, d) {
    if (!d || !d.t) return;
    if (this.isHost) {
      const S = this.L.seats, mine = S.find((x) => x.cid === from);
      if (d.t === 'hello') {
        if (mine) { mine.name = cleanName(d.name, mine.name); mine.look = cleanLook(d.look); this.broadcast(); return; }
        const free = S.find((x) => x.kind === 'empty');
        if (!free) { this.link.send(from, { t: 'full' }); return; }
        Object.assign(free, { kind: 'human', cid: from, name: cleanName(d.name, '玩家 ' + (S.indexOf(free) + 1)), ready: false, look: cleanLook(d.look) });
        this.changed();
      } else if (d.t === 'name' && mine) { mine.name = cleanName(d.v, mine.name); this.changed(); }
      else if (d.t === 'look' && mine) { mine.look = cleanLook(d.v); this.changed(); }
      else if (d.t === 'ready' && mine) { mine.ready = !!d.v; this.changed(); }
    } else {
      if (d.t === 'lobby' && from === (this.L ? this.L.host : from)) {
        this.L = d.L; this.hostCid = from; for (const x of this.L.seats) x.look = cleanLook(x.look);
        if (!this.L.seats.some((x) => x.cid === this.link.cid)) this.hi(from);
        this.render();
      } else if (d.t === 'full') { this.status = '房间满了（4 个座位都有人）。'; this.render(); }
      else if (d.t === 'start' && from === this.hostCid) { this.ready = false; this.onStart(d.m); }
    }
  }

  onPeer(kind, cid) {
    if (kind === 'lost') { this.status = '和本机转发断开了（serve.js 关了？）'; this.render(); return; }
    if (this.isHost && kind === 'leave') {
      const x = this.L.seats.find((s) => s.cid === cid);
      if (x) { Object.assign(x, { kind: 'empty', cid: null, name: '', ready: false, look: null }); this.changed(); }
    }
    if (!this.isHost && kind === 'leave' && cid === this.hostCid && this.onLeft) this.onLeft('房主离开了房间。');
  }

  changed() { this.broadcast(); this.render(); }
  broadcast() { if (this.isHost) this.link.send('*', { t: 'lobby', L: this.L }); }
  humans() { return this.L ? this.L.seats.filter((s) => s.kind === 'human') : []; }
  canStart() { return this.isHost && this.humans().every((s) => s.ready || s.cid === this.link.cid); }
  setTrack(sel) { if (this.isHost) { this.L.track = sel; this.changed(); } }
  setPhase() { /* 本机转发的大厅没有阶段 */ }

  setName(v) {
    this.name = cleanName(v, this.name);
    if (this.isHost) { this.L.seats[0].name = this.name; this.changed(); } else this.link.send(this.hostCid || '*', { t: 'name', v: this.name });
  }
  setLook(v) { this.look = v; if (this.isHost) { this.L.seats[0].look = v; this.changed(); } else { if (this.hostCid) this.link.send(this.hostCid, { t: 'look', v }); this.render(); } }
  setReady(v) { this.ready = v; if (this.hostCid) this.link.send(this.hostCid, { t: 'ready', v }); this.render(); }
  cycleSeat(i) {   // 房主点一个不是真人的座位：空 → 稳的 → 莽的 → 鸡贼的 → 狂飙 → 空
    if (!this.isHost) return;
    const x = this.L.seats[i]; if (x.kind === 'human') return;
    if (x.kind === 'empty') { x.kind = 'bot'; x.bot = BOT_KINDS[0]; }
    else { const k = BOT_KINDS.indexOf(x.bot) + 1; if (k >= BOT_KINDS.length) x.kind = 'empty'; else x.bot = BOT_KINDS[k]; }
    this.changed();
  }

  // 房主：开局。空座位用机器人补；每个真人的准备都清掉（下一局要重新准备）
  start(seed, extra) {
    const S = this.L.seats;
    const m = Object.assign({
      id: newId(), seed, round: ++this.L.round, track: this.L.track,
      seats: S.map((x, i) => (x.kind === 'human' ? 'human' : x.kind === 'bot' ? x.bot : this.bots[i] || 'sly')),
      names: S.map((x) => (x.kind === 'human' ? x.name : undefined)),
      cids: S.map((x) => (x.kind === 'human' ? x.cid : null)),
      looks: S.map((x, i) => seatLook(x.kind === 'empty' ? { kind: 'bot', bot: this.bots[i] || 'sly' } : x)),   // 饰品：只给画面用，不进规则状态
      cd: 3000,
    }, extra);
    for (const x of S) if (x.cid !== this.link.cid) x.ready = false;
    this.link.send('*', { t: 'start', m });
    this.broadcast();
    return m;
  }

  render() { renderCard(this); }
  stop() { this.active = false; clearInterval(this.timer); clearInterval(this.hello); clearTimeout(this.lost); if (this.lookUI) this.lookUI.destroy(); }
}

// ---------- 真联网的大厅：数据都在 net.lobby（联网层同步，房主说了算） ----------
export class NetLobby {
  // opts: { root, net, room, isHost, name, seatHex, bots, invite, onStart(m), onLeft(text) }
  constructor(o) {
    Object.assign(this, { root: o.root, net: o.net, room: o.room, isHost: o.isHost, seatHex: o.seatHex, onStart: o.onStart, onLeft: o.onLeft, invite: o.invite });
    this.name = cleanName(o.name, this.isHost ? '房主' : '玩家');
    this.defBots = o.bots || DEFAULT_BOTS; this.draw = o.draw; this.look = savedLook();
    this.status = '正在连联网服务…'; this.active = true; this.started = null; this.inited = false;
    const net = this.net;
    net.on('lobby', () => this.onLobby());
    net.on('status', (e) => {
      if (e.status === 'open') this.status = '';
      else this.status = e.note || '';
      if (e.status === 'open' && !this.isHost) net.setLook(this.look);   // 每次连上都报一次自己的搭配
      if (e.status === 'open' && this.isHost && !this.inited) this.initHost();
      if ((e.status === 'closed' || e.status === 'rejected') && this.onLeft) this.onLeft(e.note || '连接结束了。');
      this.render();
    });
    if (this.isHost && net.status === 'open') this.initHost();
    this.render();
  }
  initHost() {
    this.inited = true;
    const lb = this.net.lobby, st = lb.settings || {};
    const patch = { settings: Object.assign({ bots: this.defBots.slice(), round: 0 }, st), seats: { 0: { name: this.name, ready: true, look: this.look } } };
    if (lb.phase !== 'waiting') patch.phase = 'waiting';   // 房主刷新了页面：上一局（如果在进行）作废，回到等人
    this.net.setLobby(patch);
    if (this.onInit) this.onInit();
  }
  get st() { return this.net.lobby.settings || {}; }
  get bots() { return this.st.bots || this.defBots; }
  get L() {
    const net = this.net, lb = net.lobby;
    if (!this.isHost && net.mySeat < 0) return null;
    const bots = this.bots;
    return { host: 's0', round: this.st.round || 0, track: this.st.track || null,
      seats: lb.seats.map((x, i) => ({ kind: x.kind, cid: x.kind === 'human' ? 's' + i : null, name: x.name, look: cleanLook(x.look), ready: i === 0 || x.ready, bot: bots[i] || 'sly', connected: i === 0 ? true : x.connected })) };
  }
  get ready() { const s = this.net.lobby.seats[this.net.mySeat]; return !!(s && s.ready); }
  myCid() { return this.net.mySeat >= 0 ? 's' + this.net.mySeat : null; }
  seated() { return this.net.mySeat >= 0; }
  humans() { const L = this.L; return L ? L.seats.filter((s) => s.kind === 'human') : []; }
  canStart() { return this.isHost && this.net.status === 'open' && this.humans().every((s, k) => s.ready || s.cid === 's0'); }
  onMsg() { /* 大厅不走消息 */ }
  onPeer() { /* 座位变化在 net.lobby 里 */ }

  onLobby() {
    const lb = this.net.lobby, m = (lb.settings || {}).match;
    // 客人：开局消息在大厅里（倒计时 / 进行中）。刷新页面回来时也走这里：同一局，接着开（同步核心会从第 0 步快进追上）
    if (!this.isHost && m && m.id !== this.started && (lb.phase === 'countdown' || lb.phase === 'playing') && this.net.mySeat >= 0 && m.cids[this.net.mySeat] === 's' + this.net.mySeat) {
      this.started = m.id; this.onStart(Object.assign({}, m, { startAt: lb.startAt }));
    }
    this.render();
  }
  setTrack(sel) { if (this.isHost) this.net.setLobby({ settings: Object.assign({}, this.st, { track: sel }) }); }
  setPhase(p) { if (this.isHost && this.net.lobby.phase !== p) this.net.setLobby({ phase: p }); }
  setName(v) { this.name = cleanName(v, this.name); this.net.setName(this.name); }
  setLook(v) { this.look = v; this.net.setLook(v); this.render(); }
  setReady(v) { this.net.setReady(!!v); }
  cycleSeat(i) {
    if (!this.isHost || i === 0) return;
    const x = this.net.lobby.seats[i]; if (x.kind === 'human') return;
    const bots = this.bots.slice();
    let seat;
    if (x.kind === 'empty') { bots[i] = BOT_KINDS[0]; seat = { kind: 'bot', name: botName(bots[i]) }; }
    else { const k = BOT_KINDS.indexOf(bots[i]) + 1; if (k >= BOT_KINDS.length) seat = { kind: 'empty' }; else { bots[i] = BOT_KINDS[k]; seat = { kind: 'bot', name: botName(bots[i]) }; } }
    this.net.setLobby({ settings: Object.assign({}, this.st, { bots }), seats: { [i]: seat } });
  }
  start(seed, extra) {
    const net = this.net, S = net.lobby.seats, bots = this.bots, st = this.st;
    const m = Object.assign({
      id: newId(), seed, round: (st.round || 0) + 1, track: st.track || null,
      seats: S.map((x, i) => (x.kind === 'human' ? 'human' : bots[i] || 'sly')),
      names: S.map((x) => (x.kind === 'human' ? x.name : undefined)),
      cids: S.map((x, i) => (x.kind === 'human' ? 's' + i : null)),
      looks: S.map((x, i) => seatLook(x.kind === 'human' ? x : { kind: 'bot', bot: bots[i] || 'sly' })),   // 饰品：只给画面用，不进规则状态
      cd: 3000,
    }, extra);
    const startAt = Math.round(net.now() + m.cd), seats = {};
    S.forEach((x, i) => { if (i > 0 && x.kind === 'human') seats[i] = { ready: false }; });
    net.setLobby({ settings: Object.assign({}, st, { round: m.round, match: m }), phase: 'countdown', startAt, seats });
    this.started = m.id;
    return Object.assign({}, m, { startAt });
  }
  render() { renderCard(this); }
  stop() { this.active = false; if (this.lookUI) this.lookUI.destroy(); }
}
