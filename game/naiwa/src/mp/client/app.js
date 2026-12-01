// 多人入口（mp.html）：连房间 → 大厅 → 倒计时 → 开车（从自己的座位看）→ 名次表 → 回大厅再来一局。
// URL 参数：
//   room=房间码      加入这个房间（没有就显示「建房间 / 加入」）；host=1 用这个房间码建房间（点「建房间」后自动加上，房主刷新页面靠它）
//   name=名字        我的名字（也可以在大厅里改）
//   net=peer|ws|bc   怎么连：peer 真联网（PeerJS + WebRTC）；ws 经 serve.js 的本机转发；bc 同一个浏览器的窗口之间（BroadcastChannel）。
//                    默认：页面从 127.0.0.1 / localhost 打开时用 ws（开发用），否则用 peer
//   ice=auto|stun|none  真联网的打洞设置（默认 auto：向中转凭据服务要，要不到就只用 STUN）
//   sync=lockstep    同步改回「等齐了再走」（对照用；默认「先走再改」rollback）。房主定，写进开局消息
//   track=l1         路用第一关转折点之后那一段（默认：关卡生成器的种子池，见 track.js）
//   lag=毫秒 jitter=毫秒 loss=0.02   人为加单程延迟 / 抖动 / 丢包（只作用在按键包上；ws / bc 用）
//   bad=延迟,抖动,丢包  真联网时用联网层的坏网络模拟（net/badnet.js）包一层，例如 bad=150,0,0.03
//   delay=步         自己的按键延迟（默认：rollback 2 步、lockstep 3 步；房主定，写进开局消息）
// 测试用（默认都关）：
//   drive=weave|script|random|gasred  脚本司机开我的车（这时自动准备）；ready=1 自动准备
//   auto=N           房主：真人到齐 N 个且都准备好了就自动开始（autodelay=毫秒 之后）；rounds=局数（默认 1）；autoback=毫秒 名次表出来后自动回大厅
//   seed=数字        第一局的种子（之后每局换；生成的路上种子由路决定，这个只影响第一关那一段）；bots=rash,sly,…  空座位用的机器人
//   speed=倍数       时钟加快（测试跑得快一点；规则照样一步 1/60 秒）
//   pauseat=步       算到这一步就停住等截图（window.__mp.resume() 接着走）；measure=步  在这一步附近量画面帧时间（lockstep 还量存 / 还原 / 重算）
//   audio=0          完全不出声、不建 AudioContext
//   report=1         一局结束时把报告交给 serve.js（/_mp/report，测试工具取）；render=0 不画 3D（只算）
import { openLink, makeCid, GameTransport, NetLink, newRoomCode, cleanRoom } from './net.js';
import { createSync, measureRollback, saveState } from './sync.js';
import { SeatView, seatHex, resultsTable } from './seatview.js';
import { Lobby, NetLobby, botName } from './lobby.js';
import { loadPool, pickTrack, buildLevel, CUTOFF } from './track.js';
import { makeDriver } from './drivers.js';
import { encodeKeys, results as matchResults } from '../match.js';
import { applyViewParams, VIEW } from '../../viewconfig.js';
import { TauntFeed } from './taunt.js';
import { TauntUI, tauntEnabled, setTauntEnabled, prefetchLaugh } from './tauntui.js';
import { cleanLook } from './look.js';   // 饰品
import { preloadLook } from './minicab.js';
import { MpSound } from './sound.js';   // 声音（单人的 audio.js）
import { loadLook, CALM_FILE, LAUGH_FILE } from './minicab.js';
import { menuUrl } from '../../menuback.js';   // 回主菜单（Esc 也在那里面）
import { createAutoSS, AUTO_SS } from '../../autoss.js';   // FIXUI：自动降超采样（和单人共用）
import { Loading, loadScreen, fetchBytes } from '../../loader.js';   // MP8：载入画面、下载重试（和单人共用 loader.js）
//   MP6 超车嘲讽：tshot=秒  自己的 / 别人的小窗放到这一秒时停住（__mp.hold 说是哪个），等测试工具截图后 __mp.unhold() 接着走；tshotn=最多停几次（默认 8）
//                 tshotwhat=own|pop|gloat  只停这一种（gloat = 路过倒霉的人，不管谁的小窗）
const q = new URLSearchParams(location.search);
applyViewParams(q);
const num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d);
const $ = (id) => document.getElementById(id);
// MP8：静态发布包（tools/pack.mjs 在 mp.html 里写 window.NAIWA_STATIC = true）：没有 serve.js——不用本机转发（默认真联网）、
// 不发 /_log、不交 /_mp/report（报告只放在 window.__mp.report 里，测试工具从页面里取）
const STATIC = !!window.NAIWA_STATIC;
const LOCAL = !STATIC && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const NETKIND = ['peer', 'ws', 'bc'].includes(q.get('net')) ? q.get('net') : LOCAL ? 'ws' : 'peer';
const MODE = q.get('sync') === 'lockstep' ? 'lockstep' : 'rollback';
const TRACK = q.get('track') === 'l1' ? 'l1' : 'pool';

// ---- 脚本错误：数出来（测试要 0 条），显示在左上角，发到服务器日志 ----
const errors = [];
function plog(obj) { if (!LOCAL) return; try { fetch('/_log', { method: 'POST', body: JSON.stringify(obj) }).catch(() => {}); } catch (e) { /* 没有服务器 */ } }
function showErr(msg) { errors.push(msg); const b = $('err'); b.style.display = 'block'; b.textContent += msg + '\n'; plog({ type: 'mp-error', msg, url: location.search }); }
addEventListener('error', (e) => showErr('脚本错误：' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', (e) => showErr('脚本错误（Promise）：' + (e.reason && e.reason.stack || e.reason)));
{ const orig = console.error.bind(console); console.error = (...a) => { orig(...a); showErr('console.error：' + a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 500)); }; }

// ---- 样式：HUD 和漫画风格的样式都在 index.html 里，原样拿过来（不复制一份，免得两边不一致） ----
// MP8：载入画面（mp.html 的 #loading，和单人同一个 loader.js 的 loadScreen）：样式、种子池、驾驶室小窗的两个造型、笑声录音都有结果了才收起。
// 下载都走 loader.js：网络错误自动重试，最终失败顶上一行提示，页面照常能用（缺小窗的人或笑声）
const loadUI = loadScreen($('loading'), true);
const preloads = [prefetchLaugh()];
if (q.get('render') !== '0') preloads.push(loadLook(CALM_FILE), loadLook(LAUGH_FILE));
try {
  const html = new TextDecoder().decode(await fetchBytes('index.html'));
  const m = html.match(/<style>([\s\S]*?)<\/style>/);
  if (m) { const st = document.createElement('style'); st.textContent = m[1]; document.head.prepend(st); }
} catch (e) { showErr('载入界面样式失败：' + e.message); }
try { await loadPool(); } catch (e) { showErr('载入种子池失败：' + e.message); }
Promise.all(preloads.map((p) => p.catch(() => null))).then(() => Loading.whenIdle()).then(() => loadUI.done());

// 规则的 CONFIG 是全局的，每条路 applyLevel 只改自己带的那些键：开局前先恢复成页面刚载入时的样子（不同的路带的键不一样）
const BASE_CFG = {}; for (const k of Object.keys(CONFIG)) BASE_CFG[k] = JSON.stringify(CONFIG[k]);
function resetConfig() { for (const k of Object.keys(CONFIG)) if (!(k in BASE_CFG)) delete CONFIG[k]; for (const k in BASE_CFG) if (BASE_CFG[k] !== undefined) CONFIG[k] = JSON.parse(BASE_CFG[k]); }

// ---- 界面缩放（和单人一样：以 1280×720 为 1 倍） ----
function applyUi() { document.documentElement.style.setProperty('--ui', String(+Math.max(1, Math.min(2.5, Math.min(innerWidth / 1280, innerHeight / 720))).toFixed(4))); }
applyUi();
addEventListener('resize', () => { autoSS.onResize(); applyUi(); if (sv) sv.resize(); });   // MP8：改尺寸恢复超采样档位重新判断（autoSS 在下面定义，监听只在改尺寸时才跑）

const impair = { lag: num('lag', 0), jitter: num('jitter', 0), loss: num('loss', 0) };
const SPEED = num('speed', 1);
const T = { phase: 'entry', step: 0, seat: -1, errors, results: null, measure: null, round: 0, net: NETKIND, mode: MODE };
window.__mp = T;

// ---- 声音：整页一个（只观察，见 sound.js）。第一次按键或点击才建 AudioContext；M 全部静音、N 只关音乐 ----
const snd = new MpSound({ disabled: q.get('audio') === '0' });
window.__sound = snd.s; T.snd = snd;
snd.s.onKeysChanged = () => { if (sv) sv.hud.keys(); };
for (const ev of ['keydown', 'pointerdown', 'click']) addEventListener(ev, () => snd.unlock(), true);

// ---- 键盘 → 这一步的按键 ----
const K = { gas: false, brake: false, change: 0, mark: false };
const KEYMAP = { a: 'L', arrowleft: 'L', d: 'R', arrowright: 'R', w: 'G', arrowup: 'G', s: 'B', arrowdown: 'B' };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase(), m = KEYMAP[k];
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && snd.key(k)) return;
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  if (k === 'c' && sv) { sv.view.cycleMode(); return; }
  if (T.phase !== 'race') return;
  if (m === 'G') K.gas = true; else if (m === 'B') K.brake = true;
  else if (m === 'L' && !e.repeat) K.change = -1; else if (m === 'R' && !e.repeat) K.change = 1;
  else if (k === 'b' && !e.repeat) K.mark = true;
});
addEventListener('keyup', (e) => { const m = KEYMAP[e.key.toLowerCase()]; if (m === 'G') K.gas = false; else if (m === 'B') K.brake = false; });
addEventListener('blur', () => { K.gas = false; K.brake = false; });
function sampleKeys() { const b = encodeKeys(K); K.change = 0; K.mark = false; return b; }

// ---- 进房间 ----
let link = null, lobby = null, game = null, sv = null, driver = null, net = null;
let tui = null;   // 超车嘲讽的画面（tauntui.js），第一局开始时建
let linger = null;   // 回了大厅、但上一局的结束还没收齐的那一局（接着收发，见 lingerStep）
const room = cleanRoom(q.get('room'));
if (room) enterRoom(room, q.get('host') === '1');
else showEntry();

function showEntry() {
  T.phase = 'entry';
  const root = $('lobby'); root.style.display = 'flex';
  root.innerHTML = `<div class="lb-card lb-entry"><div class="lb-title">多人 · 先到的赢</div>
    <div class="lb-row"><label>我的名字 <input data-k="name" maxlength="8" value="${(q.get('name') || '').replace(/[<>&"]/g, '')}"></label></div>
    <div class="lb-row"><button class="lb-go" data-k="make">建房间</button><span class="lb-or">或者</span><input data-k="code" maxlength="20" placeholder="房间码 xxxx-xxxx"><button class="lb-go small" data-k="join">加入</button></div>
    <div class="lb-help">建好房间后把邀请链接发给朋友（最多 4 个人，没来齐的座位机器人补）。${NETKIND === 'peer' ? '经网络直连，不用装东西。' : '现在是本机开发模式：同一台电脑上多开几个窗口就能一起玩（每个窗口一个座位）。'}</div>
    <div class="lb-solo"><a href="${menuUrl()}"><b>Esc</b>主菜单</a></div></div>`;
  const g = (k) => root.querySelector(`[data-k="${k}"]`);
  const go = (code, host) => { const u = new URLSearchParams(location.search); u.set('room', code); if (host) u.set('host', '1'); else u.delete('host'); const nm = g('name').value.trim(); if (nm) u.set('name', nm); history.replaceState(null, '', '?' + u); enterRoom(code, host); };
  g('make').onclick = () => go(newRoomCode(), true);
  g('join').onclick = () => { const c = cleanRoom(g('code').value); if (c.length >= 4) go(c, false); };
}

function inviteUrl(code) {
  const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', code);
  if (q.has('net')) u.searchParams.set('net', q.get('net'));   // 开发时明确选过传输的，邀请链接带上
  return u.toString();
}

function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('载入 ' + src + ' 失败')); document.head.appendChild(s); }); }

async function enterRoom(code, isHost) {
  T.phase = 'lobby'; T.room = code; T.isHost = isHost;
  const root = $('lobby'); root.style.display = 'flex';
  const common = { root, room: code, isHost, name: q.get('name') || '', seatHex, draw: q.get('render') !== '0', invite: inviteUrl(code), bots: q.has('bots') ? q.get('bots').split(',') : undefined,
    onStart: (m) => startMatch(m), onLeft: (t) => { lobby.status = t; lobby.render(); if (game && !T.isHost) game.hostGone = true; } };
  if (NETKIND === 'peer') {
    try {
      if (!globalThis.Peer) await loadScript('vendor/peerjs.min.js');
      const { createNet } = await import('../net/net.js');
      net = createNet({ room: code, isHost, name: (q.get('name') || '').slice(0, 8), ice: q.get('ice') || 'auto' });
      if (q.has('bad')) { const { withBadNet } = await import('../net/badnet.js'); const [d, j, l] = q.get('bad').split(',').map(Number); net = withBadNet(net, { delay: d || 0, jitter: j || 0, loss: l || 0 }); }
    } catch (e) { showErr('联网层起不来：' + e.message); return; }
    T.netObj = net;
    link = new NetLink(net);
    lobby = new NetLobby(Object.assign(common, { net }));
    lobby.onInit = () => { if (!lobby.L.track) lobby.setTrack(pickTrack(code, lobby.L.round, TRACK)); };
    if (isHost && net.status === 'open') lobby.onInit();
  } else {
    link = openLink(NETKIND, code, makeCid());
    link.onPeer = (kind, c) => { if (lobby) lobby.onPeer(kind, c); if (game && kind === 'leave' && c === game.m.cids[game.hostSeat]) game.hostGone = true; };
    try { await link.ready; } catch (e) { showErr(e.message); return; }
    lobby = new Lobby(Object.assign(common, { link }));
    if (isHost) lobby.setTrack(pickTrack(code, 0, TRACK));
  }
  link.onMsg = (from, d) => { if (linger && d && d.g === linger.tp.mid) { linger.tp.take(from, d); return; } if (game && game.tp.take(from, d)) return; if (lobby) lobby.onMsg(from, d); };
  lobby.onHostStart = () => hostStart();
  // 大厅里「嘲讽：开 / 关」（只在本机：关了自己不看别人的小窗；自己的奶蛙照样会笑别人）
  lobby.extraRow = () => { const on = tui ? tui.enabled : tauntEnabled(); return `<button class="lb-go small lb-taunt" data-act="taunt" title="被别人超过时，屏幕边上滑进来对方的驾驶室小窗，对方的奶蛙朝你大笑">嘲讽：${on ? '开' : '关'}</button><a class="lb-solo-in" href="index.html" title="离开这个房间，回到单人的剧情模式">← 单人</a>`; };   // MP8：回单人的入口
  lobby.onRendered = (root) => { const b = root.querySelector('[data-act="taunt"]'); if (b) b.onclick = () => { const on = !(tui ? tui.enabled : tauntEnabled()); if (tui) tui.setEnabled(on); else setTauntEnabled(on); lobby.render(); }; };
  if (!isHost && (q.has('drive') || q.get('ready') === '1')) {
    T.autoReady = setInterval(() => { if (T.phase === 'lobby' && lobby.seated() && !lobby.ready) lobby.setReady(true); }, 300);
  }
  if (isHost && q.has('auto')) {
    const N = parseInt(q.get('auto'), 10), rounds = parseInt(q.get('rounds') || '1', 10);
    let at = null;
    setInterval(() => {
      if (T.phase !== 'lobby' || T.round >= rounds) { at = null; return; }
      const ok = lobby.humans().length >= N && lobby.canStart();
      if (!ok) { at = null; return; }
      if (at === null) at = performance.now() + num('autodelay', 500);
      if (performance.now() >= at) { at = null; hostStart(); }
    }, 100);
  }
}

function hostStart() {
  const seed = T.round === 0 && q.has('seed') ? parseInt(q.get('seed'), 10) : 1 + Math.floor(Math.random() * 99999);
  if (!lobby.L.track) lobby.setTrack(pickTrack(T.room, lobby.L.round, TRACK));
  const extra = { mode: MODE }; if (q.has('delay')) extra.delay = Math.round(num('delay', 2));
  const m = lobby.start(seed, extra);
  startMatch(m);
}

// ---- 一局 ----
function startMatch(m) {
  const seat = m.cids.indexOf(link.cid);
  if (seat < 0) { lobby.status = '这一局开始了，但是没有你的座位。'; lobby.render(); return; }
  if (game) endGame();
  linger = null;   // 开了下一局：上一局不用再收发了（能开局说明大家都回了大厅）
  T.round++; T.phase = 'countdown'; T.seat = seat; T.results = null; T.matchId = m.id; T.reported = false;
  $('lobby').style.display = 'none'; $('res').style.display = 'none'; $('res').innerHTML = '';
  if (lobby.lookUI) lobby.lookUI.close();   // 饰品：大厅的小窗放掉；这一局用到的先下好
  const looks = T.looks = m.seats.map((_, i) => cleanLook(Array.isArray(m.looks) ? m.looks[i] : null));
  if (q.get('render') !== '0') looks.forEach(preloadLook);
  resetConfig();
  let L;
  try { L = buildLevel(m.track, m.seed); } catch (e) { showErr(e.message); return; }
  const { level, seed } = L;
  T.seed = seed; T.track = m.track;
  const humans = m.seats.map((k, i) => (k === 'human' ? i : -1)).filter((i) => i >= 0);
  const tp = new GameTransport(link, m.id, seat, m.cids, impair);
  driver = q.has('drive') ? makeDriver(q.get('drive'), seat) : null;
  const feed = (m.mode || MODE) === 'rollback' ? new TauntFeed(m.seats.length) : null;   // 超车嘲讽：只看定下来的状态（「等齐了再走」模式不做）
  snd.begin(seat);
  const S = createSync({ mode: m.mode || MODE, seed, seats: m.seats, names: m.names, level, seat, transport: tp, delay: m.delay,
    sample: driver ? (G, s) => driver(G, s) : undefined, onStep: feed ? (G, k, P) => { feed.onStep(G, k); snd.onStep(G, k, P); } : undefined,
    onMismatch: (r) => plog({ type: 'mp-mismatch', r }) });
  snd.attach(S);
  if (q.get('render') !== '0') {
    // 再来一局：旧的渲染器放掉，换一块新画布（同一块画布上再建一个 WebGL 渲染器会拿到旧的上下文）
    if (sv) { try { sv.view.ink.r.dispose(); sv.view.ink.r.forceContextLoss(); } catch (e) { /* 没有就算了 */ } const c = document.createElement('canvas'); c.id = 'view'; $('view').replaceWith(c); sv = null; }
    sv = new SeatView({ canvas: $('view'), hudRoot: $('hud'), mpRoot: $('mphud'), tagRoot: $('tags'), level, seat, G: S.G, sm: S.sm, humans, sound: snd.s,
      trackName: m.track && m.track.kind === 'pool' ? '第 ' + (m.track.idx + 1) + ' 号' : '第一关后半段' });   // MP7：右上角写这一局的路
    $('hud').style.display = ''; $('mphud').style.display = ''; $('tags').style.display = '';
    if (feed) {
      if (!tui) tui = new TauntUI($('taunt'), () => snd.out());   // 两个小窗（自己的 + 别人的）各一个渲染器，整页只建一次，每局换座位 / 颜色
      tui.begin({ seat, names: S.G.cars.map((c) => c.name), seatHex, looks }); tui.show(true);
    } else if (tui) tui.show(false);
  }
  // 开局时刻：真联网时用房主定的时刻（联网层估的钟差换成我的钟），所有人同时开始；本机转发时各自从收到开局消息起数
  const now = performance.now();
  const cdEnd = m.startAt && net ? net.toLocal(m.startAt) - performance.timeOrigin : now + (m.cd || 3000);
  T.hold = null; T.holds = 0;
  game = { m, S, tp, level, seat, humans, hostSeat: Math.min(...humans), cdEnd, hostGone: false, wall0: null, finalQ: [], rejoin: cdEnd < now - 500, feed, taunts: [],
    frameMs: { n: 0, sum: 0, max: 0, gap: 0, gapN: 0 } };
  T.tui = tui; T.seats = m.seats; T.names = S.G.cars.map((c) => c.name); T.rejoin = game.rejoin;
}

function endGame() { game = null; }

// 时钟：Worker 里的定时器（窗口被挡住 / 在后台时 requestAnimationFrame 会停，按键同步不能停，不然别人都得等）
// 一问一答：这一拍处理完才要下一拍（8 毫秒后）。不用 setInterval：主线程忙的时候拍子会在队列里越攒越多，
// 收到的网络包排在它们后面要等好几秒，房主就以为别人掉线了（MP3 第一次 4 人测试就是这样坏的）
const clockSrc = 'let t=null,ms=8;onmessage=(e)=>{if(e.data>0)ms=e.data;clearTimeout(t);t=setTimeout(()=>postMessage(0),ms);};';
const worker = new Worker(URL.createObjectURL(new Blob([clockSrc], { type: 'text/javascript' })));
worker.onmessage = () => { try { tick(); } finally { worker.postMessage(0); } };
worker.postMessage(1000 / 120);
let lastRaf = 0, lastDraw = 0, A = null, bench = null;

function tick() {
  const now = performance.now();
  snd.frame(now);
  if (!game) { if (linger) lingerStep(linger, now); return; }
  if (T.phase === 'countdown' && now >= game.cdEnd) { T.phase = 'race'; game.wall0 = now; snd.setState('driving'); if (T.isHost) lobby.setPhase('playing'); }
  if (T.phase === 'countdown') snd.countdown();
  if (T.phase === 'race' || T.phase === 'wait') {
    const S = game.S, P = S.peer;
    // pauseat：快到那一步时每拍最多走到那一步，到了就停住（照样收发包，别人不会以为我掉线）
    const pa = num('pauseat', -1);
    if (pa >= 0 && !T.resumed) { const left = Math.max(0, pa - S.step); P.maxCatch = Math.min(8, left); if (S.kind === 'rollback') P.ffMax = Math.min(1500, left); }
    if (T.hold) { P.maxCatch = 0; if (S.kind === 'rollback') P.ffMax = 0; }   // tshot：停住等截图（照样收发包）
    const v = S.frame(now * SPEED, driver ? 0 : sampleKeys());
    if (v.final && v.final.length) for (const e of v.final) game.finalQ.push(e);
    snd.tick(v);
    // 超车嘲讽：定下来的状态按步喂给判断（taunt.js），算出来的交给画面；在追赶（刷新回来 / 落后 5 秒以上）时只记不演
    if (game.feed) { const quiet = !!(v.status.catchingUp || (P.behind || 0) > 300); for (const e of game.feed.pump(v.status.confirmed)) if (tui && sv) game.taunts.push({ e, quiet }); }
    // 测试用 tdemo=秒：到这一秒放一次假的嘲讽（自己超了下一个座位 + 隔一个座位的人笑我被拦下），截小窗用；不进清单、不交报告
    if (q.has('tdemo') && tui && sv && !game.demoDone && S.G.t >= num('tdemo', 8)) {
      game.demoDone = true; const s = game.seat, n = S.G.cars.length;
      game.taunts.push({ e: { k: S.step, t: S.G.t, a: s, b: (s + 1) % n, kind: 'pass', why: null, side: 1 }, quiet: false, demo: true });
      game.taunts.push({ e: { k: S.step, t: S.G.t, a: (s + 2) % n, b: s, kind: 'gloat', why: 'pull', side: -1 }, quiet: false, demo: true });
    }
    if (game.finalQ.length > 200) game.finalQ.splice(0, game.finalQ.length - 200);
    if (sv) sv.setG(v.G);
    T.step = S.step; T.paused = pa >= 0 && !T.resumed && S.step >= pa || !!T.hold;
    // measure：画面帧时间；lockstep 另外量存 / 还原 / 重算（先在 s0 存一份，过 36 步后量）
    const ms = num('measure', -1);
    if (ms >= 0 && !T.measure) {
      if (S.kind !== 'lockstep') { if (S.step >= ms) { T.measure = { kind: 'rollback' }; bench = { left: 120, ms: 0, n: 0 }; } }
      else if (!A && S.step >= ms - 40) A = { s0: S.step, st: saveState(S.G) };
      else if (A && S.step >= A.s0 + 36) { T.measure = measureRollback(S, A.st, A.s0); bench = { left: 120, ms: 0, n: 0 }; }
    }
    if (bench && sv) benchStep(); else if (bench) bench = null;
    const me = S.G.cars[game.seat];
    if (T.phase === 'race' && (me.finished || me.out || me.dnf)) T.phase = 'wait';
    if (S.over) finish();
    // 兜底：我这边已经算到结束，但主机好久没消息（主机走了 / 断了），最后几步定不下来——按本机算的出名次表（写明是本机算的）
    else if (T.phase === 'wait' && S.kind === 'rollback' && S.G.over && P.lastHostAt !== null && (now * SPEED - P.lastHostAt) / SPEED > HOST_SILENT_MS) finish(true);
  }
  // 进了名次表 / 回了大厅以后，这一局照样收发，直到大家都收齐了结束（见 rollback.js 的 settled）
  if (T.phase === 'results' && game) lingerStep(game, now);
  if (linger && linger !== game) lingerStep(linger, now);
  // 没有 requestAnimationFrame（窗口在后台、无头）时也偶尔画一帧
  if (now - lastRaf > 250 && now - lastDraw > 100) draw(now);
}
function raf(now) { lastRaf = performance.now(); draw(now); perfFrame(now); requestAnimationFrame(raf); }
requestAnimationFrame(raf);

// ---- MP8：帧时间高了自动降超采样。FIXUI：判法在 ..\..\autoss.js，和单人共用（2 → 1.5 → 1）----
// 开车时（倒计时不算——多人倒计时只有 3 秒；名次表、停住截图、切到别的标签页不算）。只降主画面（驾驶室小窗自己的渲染器不动）。
// URL：ss=数字 固定；autoss=0 关；脚本司机（drive=）默认不开，autoss=1 开。
const autoSS = createAutoSS({
  on: !q.has('ss') && q.get('autoss') !== '0' && (!q.has('drive') || q.get('autoss') === '1'),
  driving: () => !!(game && sv) && T.phase === 'race' && !T.paused,
  resize: () => sv.resize(), simT: () => game.S.G.t,
});
T.autoSS = autoSS; T.autoSSCfg = AUTO_SS;   // 测试用：改 __mp.autoSSCfg.ms 可以在快的机器上也触发一次降档
const perfFrame = autoSS.frame;

function waitText(me) {
  const S = game.S, st = S.last ? S.last.status : null;
  if (game.hostGone && !S.over) return '房主掉线了，这一局停在这里。';
  if (T.phase === 'countdown') return '';
  if (st && st.catchingUp) return '正在追上大家……';
  if (st && st.waiting === 'clock') return '正在和房主对时钟……';
  if (st && st.waiting === 'pred') return '等房主的消息……（房主卡了，或者网络断了）';
  if (st && st.myTaken && T.phase === 'race') return '网络断了，机器人先替你开；连回来会自动接回。';
  if (S.kind === 'lockstep' && S.stalled() && T.phase === 'race' && performance.now() * SPEED - S.peer.stallSince > 400 * SPEED) return '等别人的网络……';
  if (T.phase === 'wait') return (me.finished ? '到了！' : me.out ? '被带走了。' : '时间到，没开到。') + '等别人开完……';
  return '';
}

function draw(now) {
  const dt = lastDraw ? Math.min(0.1, (now - lastDraw) / 1000) : 0; const gap = now - lastDraw; lastDraw = now;
  if (!game || !sv) return;
  const t0 = performance.now();
  const G = game.S.G, me = G.cars[game.seat];
  const cd = T.phase === 'countdown' ? Math.max(0, (game.cdEnd - performance.now()) / 1000) : 0;
  const fin = game.finalQ.splice(0);
  const fdt = T.phase === 'countdown' || T.paused ? 0 : dt * SPEED;
  if (tui) for (const { e, quiet } of game.taunts.splice(0)) { const r = tui.add(e, quiet || T.phase === 'results'); if (r) sv.addNews(r.s, r.text); }
  sv.frame(fdt, T.phase === 'countdown' ? 'countdown' : 'driving', cd, waitText(me), fin);
  if (tui) { const t1 = performance.now(); tui.frame(fdt, G); if (T.phase === 'race') { const tf = game.tauntMs || (game.tauntMs = { n: 0, sum: 0, popN: 0, popSum: 0 }), d = performance.now() - t1; if (tui.cur) { tf.popN++; tf.popSum += d; } else { tf.n++; tf.sum += d; } } holdCheck(); }
  const f = game.frameMs, ms = performance.now() - t0;
  if (T.phase === 'race') { f.n++; f.sum += ms; if (ms > f.max) f.max = ms; if (gap < 1000) { f.gap += gap; f.gapN++; } }
}

// tshot：小窗放到第几秒时停住（测试截图用）
function holdCheck() {
  const ts = num('tshot', -1); if (ts < 0 || T.hold || T.holds >= num('tshotn', 8) || T.phase !== 'race') return;
  const what = q.get('tshotwhat') || '';
  const pick = (cab, who, job) => cab.playing && cab.t >= ts && cab.t < ts + 0.5 && (!what || what === who || (what === 'gloat' && job && job.e.kind === 'gloat'));
  const ownJob = tui.log.own.length ? { e: { kind: tui.tagEl.textContent.startsWith('路过') ? 'gloat' : 'pass' } } : null;
  let who = null;
  if (tui.cur && pick(tui.pop, 'pop', tui.cur)) who = 'pop'; else if (pick(tui.own, 'own', ownJob)) who = 'own';
  if (!who) return;
  if (T.holdUntil && performance.now() < T.holdUntil) return;
  T.hold = { who, step: game.S.step, t: +game.S.G.t.toFixed(2), tag: tui.tagEl.style.display !== 'none' ? tui.tagEl.textContent : '', pop: who === 'pop' ? tui.nameEl.textContent : '', n: T.holds };
  T.holds++;
}
// 测试用：量画面每帧多少毫秒（每帧读一个像素等 GPU 画完）：只有主画面 / 主画面 + 自己的小窗 / 再加别人的小窗（要在别人的小窗出来、停住时调）
T.benchTaunt = (n = 60) => {
  if (!sv || !tui) return null;
  const G = game.S.G, sync = (ink) => { const gl = ink.r.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const run = (own, pop) => {
    let ms = 0;
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      sv.frame(0, 'driving', 0, '', []);
      if (own) { tui.own.dirty = true; tui.own.frame(0, G.cars[game.seat]); sync(tui.own.ink); }
      if (pop && tui.cur) { tui.pop.dirty = true; tui.pop.frame(0, G.cars[tui.cur.e.a]); sync(tui.pop.ink); }
      sv.view.finish(); ms += performance.now() - t0;
    }
    return +(ms / n).toFixed(2);
  };
  run(true, true);   // 先热一下
  return { size: innerWidth + 'x' + innerHeight, frames: n, mainOnly: run(false, false), withOwn: run(true, false), withOwnAndPop: tui.cur ? run(true, true) : null, cabPx: [tui.own.w, tui.own.h, tui.pop.w, tui.pop.h] };
};
T.unhold = () => { T.hold = null; T.holdUntil = performance.now() + 2500; if (game) { game.S.peer.maxCatch = 8; if (game.S.kind === 'rollback') game.S.peer.ffMax = 1500; } };

// 画面每帧多少毫秒：画布临时改成 1280×720，每个时钟拍画 1 帧（等 GPU 画完）计时，共 120 帧。
// 分在很多拍里画：一口气画完要好几秒，这期间收发不了包，别人那边会以为这个座位掉线了。
function benchStep() {
  const v = sv.view;
  if (bench.n === 0 && !bench.w0) { bench.w0 = [v.canvas.clientWidth, v.canvas.clientHeight]; v.resize(1280, 720); v.frame(game.S.G, 0); v.finish(); }
  for (let i = 0; i < 1 && bench.left > 0; i++, bench.left--) { const t0 = performance.now(); sv.frame(0, 'driving', 0, '', []); v.finish(); bench.ms += performance.now() - t0; bench.n++; }
  if (bench.left <= 0) { v.resize(...bench.w0); T.measure.bench = { frameMs: +(bench.ms / bench.n).toFixed(2), frames: bench.n, size: '1280x720', ss: VIEW.ss }; bench = null; }
}

// 名次表的两列从定下来的事件里数（一局结束时整局都定下来了，G.events 就是定下来的事件）：
//   违章 = 'vio' 事件（超速 / 逆行 / 应急车道 / 闯红灯各「开始」一次记一条，match.js 记的）；被看见 = 被警察盯上（chase）+ 闯红灯被摄像头拍到
function countRows(G) {
  const vio = G.cars.map(() => 0), seen = G.cars.map(() => 0);
  for (const e of G.events) {
    if (e.car < 0 || e.car >= G.cars.length) continue;
    if (e.kind === 'vio') vio[e.car]++;
    else if (e.kind === 'chase' || (e.kind === 'cam' && e.result === 'caught')) seen[e.car]++;
  }
  return { vio, seen };
}

// 一局结束后接着收发：主机补发客户端缺的最后一段定下来的按键，直到每个客户端都报「收齐了」；客户端等主机说「收齐了」。
// 「等齐了再走」没有这个确认，结束后固定再收发 10 秒。最多 2 分钟。
const HOST_SILENT_MS = 8000;
function lingerStep(g, now) {
  if (g.settled || g.provisional) return;
  const S = g.S, P = S.peer;
  if (g.overAt === undefined) g.overAt = now;
  S.frame(now * SPEED, 0);
  const done = P.settled ? P.settled(now * SPEED) : now - g.overAt > 10000;
  if (done || now - g.overAt > 120000) { g.settled = true; if (linger === g) linger = null; }
}

function finish(provisional = false) {
  const S = game.S, G = S.G;
  if (T.phase === 'results') return;
  T.phase = 'results'; game.provisional = provisional;
  snd.results();
  if (T.isHost) lobby.setPhase('ended');
  const { vio, seen } = countRows(G);
  const seenRule = G.cars.map((c) => c.noticed + G.events.filter((e) => e.car === c.id && e.kind === 'cam' && e.result === 'caught').length);   // 对照：规则自己的计数
  const rows = (provisional ? matchResults(G) : S.results()).map((r) => Object.assign(r, { vio: vio[r.seat], seen: seen[r.seat], z: G.cars[r.seat].z, unlicensed: G.cars[r.seat].unlicensed, human: game.m.seats[r.seat] === 'human' }));
  T.results = rows;
  const res = $('res'); res.style.display = 'flex';
  res.innerHTML = `<div class="lb-card res-card"><div class="lb-title">名次</div>${resultsTable(rows, game.seat, G.mpCut || 0)}${provisional ? '<div class="lb-hint">房主那边断了，最后几步的按键没收到：名次按本机算的，可能和别人看到的不一样。</div>' : ''}
    <div class="lb-row"><button class="lb-go" data-k="back">回大厅</button><div class="lb-hint">${T.isHost ? '回大厅后点「开始」再来一局（换下一条路）' : '回大厅后点「准备」，等房主开始下一局'}</div></div></div>`;
  res.querySelector('[data-k="back"]').onclick = backToLobby;
  const f = game.frameMs;
  T.frame = { cpuAvgMs: +(f.sum / Math.max(1, f.n)).toFixed(2), cpuMaxMs: +f.max.toFixed(1), gapAvgMs: +(f.gap / Math.max(1, f.gapN)).toFixed(1), frames: f.n };
  if (q.get('report') === '1') {
    const wallSec = +((performance.now() - game.wall0) / 1000).toFixed(1);
    const rep = { kind: 'final', provisional, seat: game.seat, isHost: S.isHost, round: T.round, seed: T.seed, track: game.m.track, matchId: game.m.id, mode: S.kind, netKind: NETKIND, rejoin: game.rejoin,
      steps: S.step, simT: +G.t.toFixed(2), wallSec, speedRatio: +(G.t / Math.max(0.001, wallSec) / SPEED).toFixed(3), speed: SPEED, impair, bad: q.get('bad') || null, delay: game.m.delay,
      hashes: S.hashes(), mismatch: S.mismatch(), results: rows.map(({ seat, name, place, state, time, license, caught, crashes, bot, vio: v, seen: sn }) => ({ seat, name, place, state, time, license, caught, crashes, bot, vio: v, seen: sn })),
      seenRule, stats: S.stats(), metrics: S.metrics(), taunts: game.feed ? game.feed.list : null,
      tauntUi: tui && sv ? { popups: tui.log.popups, own: tui.log.own, news: tui.log.news, dropped: tui.log.dropped, shown: tui.log.list.length, sound: { played: tui.sound.played, skipped: tui.sound.skipped, file: tui.sound.name || null, ctx: tui.sound.ctx ? tui.sound.ctx.state : null }, enabled: tui.enabled } : null,
      tauntMs: game.tauntMs ? { idleAvg: +(game.tauntMs.sum / Math.max(1, game.tauntMs.n)).toFixed(3), idleN: game.tauntMs.n, popAvg: +(game.tauntMs.popSum / Math.max(1, game.tauntMs.popN)).toFixed(3), popN: game.tauntMs.popN } : null, net: game.tp.stat, frame: T.frame, measure: T.measure, errors: errors.slice(), ua: navigator.userAgent, vp: innerWidth + 'x' + innerHeight };
    if (net) rep.netStats = Object.assign({ iceSource: net.iceSource, rtt: [0, 1, 2, 3].map((s) => (s === net.mySeat ? null : net.rtt(s))), clockOffset: net.clockOffset }, net.stats);
    rep.sound = snd.report();
    rep.autoSS = { on: autoSS.on, base: autoSS.base, ss: VIEW.ss, drops: autoSS.drops, avgMs: autoSS.avgMs, log: autoSS.log };   // MP8
    (T.reports || (T.reports = [])).push(rep);   // MP8：静态包里没有 serve.js，测试工具（mpc_test.mjs --base=）从页面里取
    if (STATIC) T.reported = true;
    else fetch('/_mp/report?room=' + T.room, { method: 'POST', body: JSON.stringify(rep) }).then(() => { T.reported = true; }, (e) => showErr('交报告失败：' + e));
  }
  if (q.has('autoback')) setTimeout(() => { if (T.phase === 'results') backToLobby(); }, num('autoback', 3000));
}

function backToLobby() {
  $('res').style.display = 'none'; $('hud').style.display = 'none'; $('mphud').style.display = 'none'; $('tags').style.display = 'none'; if (tui) tui.show(false);
  if (game && !game.settled) linger = game;   // 上一局的结束还没收齐：回大厅以后接着收发
  snd.lobby();
  game = null; T.phase = 'lobby'; T.resumed = false; T.paused = false; A = null; T.measure = null;
  if (T.isHost) { lobby.setPhase('waiting'); lobby.setTrack(pickTrack(T.room, lobby.L.round, TRACK)); }   // 再来一局换下一条路
  $('lobby').style.display = 'flex'; lobby.render();
}
T.resume = () => { T.resumed = true; if (game) { game.S.peer.maxCatch = 8; if (game.S.kind === 'rollback') game.S.peer.ffMax = 1500; } };
T.back = backToLobby;
T.getLobby = () => lobby; T.getTui = () => tui;   // 饰品：mp_look_check.mjs 用
T.botName = botName;
