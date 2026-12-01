// 剧情层：关卡流程（标题卡 → 开场卡 → 倒计时 → 开车 → 结尾卡 / 失败卡 → 结算卡）、对白触发、停车时的真心话、罚单清单、表情输出。
// 只观察模拟：订阅 Events、每个模拟步读 game.G（只读），从不改规则状态，也不用模拟的随机数。
// 同一个种子 + 同样的输入，模拟结果和没有剧情层时完全一样。
//
// 给后面的 agent：
//   story.dlg   对白（dialogue.js）：story.dlg.say({ who, text, prio, dur }) / story.dlg.bark('触发名')
//   story.mood  表情（mood.js）：story.mood.onChange((look, prev) => ...)，look ∈ calm / talk / scream / relief
//   story.tickets  本局被抓到的违章 [{ t, what, pts, arrest }]（结算卡的罚单清单）
//   story.phase    title / opening / play / arrival / ending / result / arrestWait / arrested
//   卡片图片：放 demo/pics/<卡片 id>.png（id 见 lines.js 的 CARDS），有就显示，没有就是占位框
//   story.laugh    D7：main.js 放进来的 LaughCut（载入完才放进来）。结尾卡里标了 laugh: true 的那张之前整屏放一遍；
//                  放的期间 phase = 'laugh'（main.js 这时不画驾驶画面和小窗、不走规则），放完接着显示那张卡。
//                  同一个页面里第一次看不能跳过；以后空格 / 回车跳过（STORY.laughSkipAfterFirst）。没载入成功就不放，直接翻卡。
//   story.tips     D9a：main.js 放进来的说明框（tips.js）。剧情层算出来的时机用 this.tips.fire('cue.名字') 交给它（条目在 tipsconfig.js）
//   新手教学段（D9a）：路通的话在 lines.js 的 TUTORIAL（第 1 段 story1.js 写进去），触发在下面的 tutBeat() / tutTurn() / tutObserve()
//
// F1 关卡框架：每一段的文字在 story<N>.js 的 PACK（levels.js 的 applyPack 开局前写进 lines.js 的公共表），这里是各段共用的机器。
//   PACK 里这几项由这里读（this.pack = level.pack）：
//     startSay  [{ who: 'nav' | 'lutong' | 名字, text, dur?, keep? }]   开车那一刻说的几句（导航「照现在的速度，比飞机晚到……」）
//     onEvent(e, story)         每个事件（基本触发之后调；只在开车时）
//     observe(G, story)         每个模拟步（只读）
//     honestAt(G, p, story)     返回 true：车停在这里也可以说真话（除了红灯、堵车、被拦）
//     newRun(story)             每局开始
//     roadLaugh { id, on, delay, hold, cards }   路上的大笑：on = 事件名或 (e, story) => true；触发后过 delay 真实秒放（hold：从触发起规则停住），
//                               放完翻 cards（格式同结尾卡），翻完接着开。快进 / 走查（没有实时帧）不放。没放就到了终点：翻第一张结尾卡之前放
//   也可以继承 Story 写一个类（PACK.Story，分支里 Story3 / Story7 的写法），上面这些照样有。
import { menuUrl } from './menuback.js';
import { imageUrl, readyImage } from './loader.js';   // FIXUI：卡片图片失败时重试
const PIC_FAIL = '这张图没下载下来（网络不稳）';   // FIXUI
import { Events } from './events.js';
import { STORY } from './storyconfig.js';
import { HONEST, CARDS, SPEAKERS, SECTION_NAV, FLIGHT, TUTORIAL } from './lines.js';
import { Dialogue, cnNum } from './dialogue.js';
import { Mood } from './mood.js';

const C = CONFIG;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
const STORY_MENU = { label: '选段（数字键）：', next: '继续：{name}' /* FIX9：尾声没有编号 */ };   // F1：标题卡、结算卡上的两行

export class Story {
  // overlay: #overlay（气泡和角色小窗占位框放这里）；root: #story（卡片层）
  constructor(game, overlay, root, level) {
    this.game = game; this.level = level; this.root = root;
    // D10a：level.story === false（第 2 段这一轮）：第一关的台词、开场卡、结尾卡都不用；标题卡按空格直接开车，到终点直接出结算卡（违章成绩、罚单照常数）
    this.lite = level.story === false;
    this.pack = level.pack || {};     // F1：这一段的 PACK（story<N>.js）
    this.nextLevel = null;          // F1：main.js 设：{ n, title } 下一段（文件在才有），结算卡上出「继续」
    this.levelMenu = null;          // F1：main.js 设：标题卡上的选段那一行 [{ n, title, st: open / locked / todo, cur }]
    this.dlg = new Dialogue(overlay);
    this.mood = new Mood();
    this.onRestart = null;          // main.js 设：再来一次
    this.picMissing = new Set();
    this.cardKey = '';
    this.laugh = null;              // main.js 设：载入完的 LaughCut
    this.laughSeen = 0;             // 这个页面里放过几次（第一次不能跳过）
    this.laughLog = [];             // 每次放的结果（测试日志）：{ card, how: done / skip / watchdog / missing, sec }
    game.observers.push(() => this.observe());
    Events.on('*', (e) => this.onEvent(e));
    this.newRun();
  }

  // 每次 game.start() 之后调用
  newRun() {
    const g = this.game;
    this.dlg.reset(g.G ? g.G.seed : 0);
    this.mood.reset();
    this.tickets = []; this.wrongM = 0;   // FIX8：wrongM
    this.hon = { next: 0, act: null, pend: null };
    this.stopT = 0; this.cutAt = -99; this.jam = null; this.pullSaid = false; this.pullN = 0; this.speedN = 0; this.crawlT = 0;
    this.flags = {}; this.near = new WeakMap(); this.lastCrashT = -99;
    this.tut = { followT: 0, said: {}, holdHonest: -99, fasterAt: null, rush: false };   // D9a：新手教学段
    // D9b：结算卡的「违章成绩」（整局，含教学段；数法见 NOTES D9b）。segs：持续的违章按段数，open 正在进行的那段开始的秒，end 上一段结束的秒
    this.score = { red: 0, redCaught: 0, wrong: 0, spd: 0, emerg: 0, camCaught: 0, tickets: 0, pts: 0, navEst: null, open: {}, end: {} };
    this.hiddenSeen = false; this.jamCue = false;   // D9b：后半程说明框的两个时机（backObserve）
    this.clock = 0; this.endT = 0; this.cardIdx = -1;
    this.road = null; this.roadDone = false;   // F1：路上的大笑（PACK.roadLaugh）：{ st: pend / laugh / card, t, i, hold, then }
    this.phase = g.state === 'title' ? 'title' : 'play';
    if (this.pack.newRun) this.pack.newRun(this);
    this.render();
  }
  get midHold() { return !!(this.road && this.road.hold); }   // F1：main.js：这时规则不走（路上的大笑、路上的卡片）
  hasOpening() { return !this.lite && !!(CARDS.opening && CARDS.opening.lines && CARDS.opening.lines.length); }

  // ---------- 输入：返回 true 表示这个键被剧情层用掉了 ----------
  key(k) {
    const go = k === ' ' || k === 'enter';
    switch (this.phase) {
      case 'title': if (go) { if (!this.hasOpening()) { this.phase = 'play'; this.game.go(); } else this.phase = 'opening'; this.render(); } return true;
      case 'mid': if (go) this.roadCard(this.road ? this.road.i + 1 : 0); return true;   // F1：路上的卡片
      case 'opening': if (go) { this.phase = 'play'; this.game.go(); this.render(); } return true;
      case 'arrival': if (go) this.showEnding(0); return go;
      case 'arrestWait': if (go) this.showArrested(); return go;
      case 'ending': if (go) this.showEnding(this.cardIdx + 1); return go;
      case 'laugh':   // 放大笑的时候吞掉所有键；第一次看不能跳过
        if (go && STORY.laughSkipAfterFirst && this.laughSeen > 1) { if (this.laugh) this.laugh.stop(); this.laughDone('skip'); }
        return true;
      case 'result': case 'arrested': if (go || k === 'r') { if (this.onRestart) this.onRestart(); } return true;
      default: return false;
    }
  }

  // ---------- 事件触发的对白 ----------
  scream(trigger, vars) {
    this.mood.scream(this.clock);
    return this.dlg.bark(trigger, vars, { prio: STORY.prio.scream, scream: true });
  }

  onEvent(e) {
    const g = this.game, G = g.G;
    if (e.kind === 'state') {
      if (e.to === 'countdown' || e.to === 'driving') { if (this.phase === 'title' || this.phase === 'opening') { this.phase = 'play'; this.render(); } }
      if (e.from === 'countdown' && e.to === 'driving' && !this.lite) { if (this.inPro()) this.tsay('start'); else this.dlg.bark('start'); }
      if (e.from === 'countdown' && e.to === 'driving' && this.pack.startSay) this.startSay();   // F1
      if (e.to === 'arrived') { this.phase = 'arrival'; this.endT = this.clock; this.dlg.clear(); }
      if (e.to === 'arrested') { this.phase = 'arrestWait'; this.endT = this.clock; this.dlg.clear(); }
      return;
    }
    if (!G || this.phase !== 'play') return;
    this.clock = G.t; this.dlg.now = G.t;
    const p = G.cars[0];
    this.countScore(e);
    if (this.lite) {   // D10a：只记罚单（结算卡用），不说话
      if (e.kind === 'cam' && e.result === 'caught') this.tickets.push({ t: e.t, what: Drive.VNAME.red, pts: e.pts || 0, arrest: !!e.arrest });
      if (e.kind === 'ticket') this.tickets.push({ t: e.t, what: e.what, pts: e.pts || 0, arrest: !!e.arrest });
      this.packEvent(e);
      return;
    }
    switch (e.kind) {
      case 'vioStart':
        if (e.key === 'spd') { this.dlg.bark(this.speedN++ ? 'speedAgain' : 'speedFirst', { limit: cnNum(Drive.limitAt(p.z) * C.kmhPerMs) }); }
        else if (e.key === 'sev') this.dlg.bark('speedFar');
        else if (e.key === 'wrong') { if (!this.inPro()) this.scream('wrongLane'); }   // D9a：教学段压线时对面没车，不喊「对面有车！」（路通的话在 tutBeat）
        else if (e.key === 'emerg') this.dlg.bark('emergLane');
        break;
      case 'red':
        if (this.clock - this.cutAt < 2) break;          // 刚打断过真心话，尖叫已经在屏幕上
        if (this.inPro()) { if (this.hon.act) this.cut(); break; }   // D9a：教学段两个路口不喊「红灯红灯红——」：② 闯了说 TUTORIAL.red99Ran，③ 闯了紧接着是「拍到了吧？」，再喊一句会把它挤掉
        if (this.hon.act && this.cut()) break;
        this.scream('redRun');
        break;
      case 'cam':
        if (e.result === 'caught') { this.tickets.push({ t: e.t, what: Drive.VNAME.red, pts: e.pts || 0, arrest: !!e.arrest }); this.dlg.bark('camCaught', {}, { prio: STORY.prio.important }); }
        else this.dlg.bark('camEscaped');
        break;
      case 'tail': this.mood.scream(this.clock, STORY.tailScreamDur); this.dlg.bark('tail', {}, { prio: STORY.prio.scream }); break;
      case 'chase': this.dlg.bark('chase', {}, { prio: STORY.prio.important }); break;
      case 'tailok': this.mood.relief(this.clock); this.dlg.bark('tailOk', {}, { prio: STORY.prio.important }); break;
      case 'ticket':
        this.tickets.push({ t: e.t, what: e.what, pts: e.pts || 0, arrest: !!e.arrest });
        if (!this.pullSaid) this.laofei();
        if (!e.arrest) this.dlg.bark('ticket', { pts: cnNum(e.pts, true) }, { prio: STORY.prio.important });
        break;
      case 'unlic': this.dlg.bark('unlic', {}, { prio: STORY.prio.important }); break;
      case 'crash': this.lastCrashT = this.clock; this.scream('crash'); break;
      case 'jam':
        if (e.inside) this.jam = { alt: false, stuck: false };
        else { if (this.jam && this.jam.alt) this.dlg.bark('jamBypass'); this.jam = null; }
        break;
      case 'tunnel': this.dlg.bark(e.inside ? 'tunnel' : 'tunnelOut'); break;
      // D7：进入新的一段，导航在 HUD 消息栏里说一句（不出气泡；记进对白日志，存局和 runs.html 里看得到）
      case 'seg':
        // D8：前面加了新手教学段（level.prologue.segs 段），导航这几句按「后半程第几段」取；教学段里不说
        if (STORY.sectionNav && !e.prologue && SECTION_NAV[e.idx - ((this.level.prologue && this.level.prologue.segs) || 0)]) {
          const text = SECTION_NAV[e.idx - ((this.level.prologue && this.level.prologue.segs) || 0)];
          this.dlg.note({ who: SPEAKERS.nav, text: text.replace(/^导航：/, ''), tag: 'sectionNav' });
          Events.emit({ kind: 'nav', src: 'story', t: e.t, text, idx: e.idx });
        }
        break;
      case 'deadline': this.flags.missed = true; this.dlg.bark('deadlineMissed', {}, { prio: STORY.prio.important }); break;
      // 导航报警察：只在 HUD 消息栏里显示一次（D4：不再同时出气泡）
      case 'intel': break;
      case 'beat': this.tutBeat(e); break;
      case 'prologueEnd': this.tutTurn(e); break;
    }
    this.packEvent(e);
  }

  // ---------- F1：这一段的 PACK 挂的东西 ----------
  packEvent(e) {
    const P = this.pack, R = P.roadLaugh;
    if (R && !this.road && !this.roadDone && (typeof R.on === 'function' ? R.on(e, this) : e.kind === R.on)) {
      this.road = { st: 'pend', t: 0, i: -1, hold: !!R.hold, then: null };
    }
    if (P.onEvent) P.onEvent(e, this);
  }
  // 开车那一刻的几句（PACK.startSay）：who 写 'nav' / 'lutong' / 'laofei' 用 SPEAKERS 里的名字
  startSay() {
    for (const s of this.pack.startSay) {
      const nav = s.who === 'nav';
      const L = { who: SPEAKERS[s.who] || s.who || SPEAKERS.lutong, text: s.text, prio: STORY.prio.important + (nav ? 1 : 0), keep: s.keep || STORY.tutKeep, tag: s.tag || 'startSay' };
      if (s.dur || nav) L.dur = s.dur || STORY.tutNavDur;
      this.dlg.say(L);
    }
  }

  // D9b：违章成绩。闯红灯按规则的 red 事件一次一次数；压线逆行、超速（含严重超速）、应急车道是持续的，按 vioStart 数段，
  // 一段结束后 STORY.vioMergeGap 秒内又开始的算同一段（车速在限速线上下抖、换道时压一下线又回来不多算）。
  // 被看见 = 电子眼拍到（cam caught）+ 警察开罚单（ticket，含无证被带走那一张）；扣分 = 两者的 pts 之和
  countScore(e) {
    const S = this.score;
    if (['vioStart', 'vioEnd', 'red', 'cam', 'ticket'].includes(e.kind)) (S.log || (S.log = [])).push(e.t.toFixed(2) + ' ' + e.kind + (e.key ? ' ' + e.key : '') + (e.result ? ' ' + e.result : '') + (e.pts !== undefined ? ' ' + e.pts : ''));   // 测试日志（手工核对数法）
    if (e.src === 'rule') {
      if (e.kind === 'red') S.red++;
      else if (e.kind === 'cam' && e.result === 'caught') { S.camCaught++; S.redCaught++; S.pts += e.pts || 0; }
      else if (e.kind === 'ticket') { S.tickets++; S.pts += e.pts || 0; }
      return;
    }
    if (e.kind === 'prologueEnd') { S.navEst = typeof e.lawfulLeft === 'number' ? e.lawfulLeft : null; return; }
    const k = e.key === 'sev' ? null : e.key;   // 严重超速一定同时在超速里（规则：sev 的门槛比 spd 高），只数 spd
    if (!k || !['spd', 'wrong', 'emerg'].includes(k)) return;
    // 一段（含并进来的）持续够 STORY.vioMinDur 秒才算（车速在容差线上碰一下的 1~2 步不算）
    if (e.kind === 'vioStart') {
      if (!(S.end[k] !== undefined && e.t - S.end[k] < STORY.vioMergeGap && S.open[k])) S.open[k] = { start: e.t, counted: false };
      S.open[k].on = true;
    } else if (e.kind === 'vioEnd' && S.open[k]) {
      S.end[k] = e.t; S.open[k].on = false;
      if (!S.open[k].counted && e.t - S.open[k].start >= STORY.vioMinDur) { S.open[k].counted = true; S[k]++; }
    }
  }
  scoreVars() {
    const S = this.score, R = CARDS.result, c = { spd: S.spd, wrong: S.wrong, emerg: S.emerg };
    for (const k in c) { const o = S.open[k]; if (o && o.on && !o.counted && (this.phase === 'play' ? this.clock : this.endT) - o.start >= STORY.vioMinDur) c[k]++; }   // 结束时还在进行的那段
    const n = S.red + c.wrong + c.spd + c.emerg, m = S.camCaught + S.tickets;
    return { n, m, red: S.red, redCaught: S.redCaught, wrong: c.wrong, spd: c.spd, emerg: c.emerg, pts: S.pts, line: fill(R.score, { n, m }) };
  }
  // FIX8：这一段的违章总账（main.js 到终点时存进 prefs）：次数同结算卡；逆行另记米数；撞车、被看见、罚单
  vioRecord() {
    const v = this.scoreVars(), p = this.game.G.cars[0];
    return { red: v.red, spd: v.spd, wrong: v.wrong, wrongM: Math.round(this.wrongM || 0), emerg: v.emerg, toll: v.toll || 0, crash: p.crashes, seen: v.m, tickets: this.score.tickets };
  }
  scoreHtml() {
    const R = CARDS.result, v = this.scoreVars();
    const parts = R.scoreParts.map((s) => fill(s, v));
    return `<div class="score">${esc(v.line)}</div><div class="score-sub">${parts.map((s) => `<span>${esc(s)}</span>`).join('')}</div>`;
  }

  laofei() {
    this.pullSaid = true;
    this.dlg.bark(this.pullN++ ? 'laofeiAgain' : 'laofeiFirst', {}, { prio: STORY.prio.police, dur: 1.6 });
  }

  // ---------- 每个模拟步（只读） ----------
  observe() {
    const G = this.game.G; if (!G || this.phase !== 'play') return;
    const p = G.cars[0], t = G.t;
    this.clock = t;
    if (p.viol.wrong) this.wrongM += p.v * C.dt;   // FIX8：逆行了多少米
    this.dlg.tick(t);
    if (this.pack.observe) this.pack.observe(G, this);   // F1
    if (this.lite || p.finished || p.out) return;
    // 擦身而过：对向车从旁边过去（没撞上）
    if (p.v > STORY.nearMissMinV && p.x < 1.6) {
      for (const o of G.traf) {
        if (o.kind !== 'onc') continue;
        const dz = o.z - p.z, prev = this.near.get(o);
        if (Math.abs(dz) < 30) this.near.set(o, dz); else if (prev !== undefined) this.near.delete(o);
        if (prev !== undefined && prev > 0 && dz <= 0 && Math.abs(Drive.ox(o) - p.x) < STORY.nearMissLane && t - this.lastCrashT > 1) {
          if (this.scream('nearMiss')) break;
        }
      }
    }
    // 堵车：停在里面 / 借道过去
    if (this.jam) {
      if (p.x < 1.5 || p.x > 3.5) this.jam.alt = true;
      if (!this.jam.stuck && p.v < 1) { this.jam.stuck = true; this.dlg.bark('jamStuck', {}, { prio: STORY.prio.important }); }
    }
    // D7：堵车段 / 隧道里一直慢吞吞地挪（排队的车按 7 米/秒走，很少真停住，jamStuck 几乎不触发）→ 隔一阵说一句
    const sg = Drive.segOf(p.z);
    if (STORY.crawlSegs.includes(sg) && p.v < STORY.crawlSpeed) { this.crawlT += C.dt; if (this.crawlT >= STORY.crawlSec) { this.crawlT = 0; this.dlg.bark('jamLong'); } }
    else this.crawlT = 0;
    // 被拦：快停稳时老费开口（规则停稳后一秒左右就开罚单）
    if (p.pull > 0) { if (!this.pullSaid && p.v < 3) this.laofei(); }
    else if (!p.chase) this.pullSaid = false;
    // 来不及了 / 看见航站楼
    const dc = this.game.deadlineClock ? this.game.deadlineClock() : t;   // D8：倒计时从转折点开始数（之前是 null）
    if (!this.flags.fifteen && dc !== null && dc >= this.level.deadline - STORY.fifteenLeft && dc < this.level.deadline) { this.flags.fifteen = true; this.dlg.bark('fifteen', {}, { prio: STORY.prio.important }); }
    if (!this.flags.airport && C.trackLen - p.z <= STORY.airportSight) { this.flags.airport = true; this.dlg.bark('airport', {}, { prio: STORY.prio.important }); }
    this.tutObserve(G, p, t);
    this.backObserve(G, p);
    if (this.tips) this.tips.tick(t);
    this.honest(G, p, t);
    this.mood.update(t, this.talking());
  }

  // 停车时的真心话（两拍）。闯红灯起步时打断。
  honest(G, p, t) {
    const H = this.hon, dlg = this.dlg;
    this.stopT = p.v < STORY.stopSpeed ? this.stopT + C.dt : 0;
    if (this.stopT === 0) H.thisStop = false;   // 每次停车最多开始一句真心话
    const it = G.W.inters[p.intIdx];
    let redAhead = false, redLong = false;
    if (it) {
      const d = it.z - p.z;
      if (d > -1 && d < STORY.honestRedDist) {
        const ls = Drive.lightState(it, t);
        redAhead = ls.phase === 'r';
        const left = ls.phase === 'r' ? ls.left : ls.phase === 'y' ? ls.left + C.lightRed : 0;
        redLong = left >= STORY.honestRedLeft;
      }
    }
    if (H.act) {
      const a = H.act;
      if (p.v > STORY.cutSpeed && redAhead) { this.cut(); return; }
      if (a.phase === 'line') {
        if (dlg.cur !== a.L) {
          if (a.L.why === 'interrupted') { H.pend = { i: a.i, beat: a.beat }; H.act = null; }
          else if (a.beat === 0) { a.phase = 'gap'; a.until = t + STORY.honestBeatGap; }
          else H.act = null;
        }
      } else if (t >= a.until) {
        if (p.v < STORY.stopSpeed) this.beat(a.i, 1);
        else { H.pend = { i: a.i, beat: 1 }; H.act = null; }   // 绿灯走了：第二拍留到下一次停车再说
      }
      return;
    }
    const where = p.pull > 0 || Drive.inJam(G.W, p.z) || redLong || !!(this.pack.honestAt && this.pack.honestAt(G, p, this));   // F1：honestAt 这一段自己的停车点
    if (!H.thisStop && this.stopT >= STORY.honestStopDelay && where && t >= this.tut.holdHonest && (!dlg.cur || dlg.cur.prio < STORY.prio.honest) && !dlg.queue.some((q) => q.prio >= STORY.prio.honest)) {
      if (H.pend) { const q = H.pend; H.pend = null; this.beat(q.i, q.beat); }
      else if (H.next < HONEST.length) this.beat(H.next++, 0);
    }
  }

  beat(i, b) {
    const L = { who: SPEAKERS.lutong, text: HONEST[i][b], prio: STORY.prio.honest, tag: 'honest', type: STORY.honestTypeCps, dur: STORY.honestBeatHold };
    const said = this.dlg.say(L);
    this.hon.act = said && this.dlg.cur === said ? { i, beat: b, phase: 'line', L: said } : null;
    if (this.hon.act) this.hon.thisStop = true;
  }

  // 闯红灯打断真心话：没说完的那一拍 → 前几个字 + 尖叫。返回 false 表示没什么可打断的（第二拍已经说完）
  cut() {
    const H = this.hon, a = H.act; H.act = null;
    if (!a) return false;
    const n = STORY.cutMinChars;
    let text = null;
    if (a.phase === 'line' && this.dlg.cur === a.L && [...this.dlg.shown()].length < [...a.L.text].length) {
      const s = [...this.dlg.shown()];
      text = (s.length >= n ? s : [...a.L.text].slice(0, n)).join('');
    } else if (a.beat === 0) text = [...HONEST[a.i][1]].slice(0, n).join('');
    if (text === null) return false;
    this.cutAt = this.clock;
    this.mood.scream(this.clock);
    const L = { who: SPEAKERS.lutong, text: text + STORY.cutScream, prio: STORY.prio.cut, tag: 'cut', scream: true, dur: STORY.barkDur + 0.4 };
    this.dlg.clearQueue();
    if (this.dlg.cur) this.dlg.replace(L.text, L); else this.dlg.say(L);
    return true;
  }

  talking() { const L = this.dlg.cur; return !!L && L.who === SPEAKERS.lutong && !L.scream; }

  // ---------- 每帧（真实时间） ----------
  frame(dt) {
    const g = this.game;
    if (g.running()) this.clock = g.G.t; else this.clock += dt;
    const R = this.road;   // F1：路上的大笑：触发以后过 delay 真实秒放（dt = 0 的快进 / 走查不放）
    if (R && R.st === 'pend' && dt > 0 && this.phase === 'play') { R.t += dt; if (R.t >= (this.pack.roadLaugh.delay || 0)) this.roadPlay(null); }
    if (!g.running()) this.dlg.tick(this.clock);
    if (this.phase === 'arrival' && this.clock - this.endT >= STORY.arriveToCard) this.showEnding(0);
    if (this.phase === 'arrestWait' && this.clock - this.endT >= (this.scrapped() ? STORY.scrapToCard : STORY.arrestToCard) /* WRECK：散架那一下演完再出卡 */) this.showArrested();
    this.mood.update(this.clock, this.talking());
    this.dlg.hidden = this.phase !== 'play';
    this.dlg.render();
  }

  // ---------- 卡片 ----------
  // i：结尾第几张卡（0 起）；opt.noLaugh：不放大笑直接显示（card= 截图用）
  showEnding(i, opt = {}) {
    const E = CARDS.ending, lateNow = this.cardVars().late;
    while (i < E.length && E[i].when && E[i].when !== (lateNow ? 'late' : 'onTime')) i++;   // F1：when 只在没赶上 / 赶上时出的卡（第 4 段的写法）
    if (i === 0 && this.road && this.road.st === 'pend' && !opt.noLaugh && this.roadPlay(0)) return;   // F1：路上的大笑还没放就到了终点
    if (i >= E.length) { this.phase = 'result'; this.cardIdx = E.length; this.mood.force('calm'); }
    else if (E[i].laugh && !opt.noLaugh && this.playLaugh(i)) return;
    else {
      this.phase = 'ending'; this.cardIdx = i;
      const c = E[i], says = [].concat(c.say || []);
      this.mood.force(says.some((s) => s.who === SPEAKERS.lutong) ? 'talk' : 'calm');
    }
    this.dlg.clear();
    this.render();
  }

  // ---------- 大笑（LaughCut）：返回 false 表示放不了（没载入 / 出错），调用方直接翻卡 ----------
  playLaugh(i) {
    const L = this.laugh;
    if (!L) { this.laughLog.push({ card: CARDS.ending[i].id, how: 'missing', sec: 0 }); return false; }
    this.phase = 'laugh'; this.cardIdx = i; this.laughT = 0; this.laughSeen++;
    this.mood.force('calm');
    this.dlg.clear();
    this.render();
    try { L.play({ onDone: () => this.laughDone('done') }); }
    catch (e) { console.error(e); this.laughDone('error'); return true; }
    if (!L.playing) { this.laughDone('error'); return true; }   // play() 没开始（例如还没载入完）
    return true;
  }
  // main.js 在 phase === 'laugh' 时每帧调（真实秒；暂停时 0）：保险，放太久就掐掉
  laughTick(dt) {
    if (this.phase !== 'laugh') return;
    this.laughT += dt;
    const L = this.laugh;
    if (!L || this.laughHold) return;   // laughHold：截图时停在某一刻（seek），不接着翻
    if (!L.playing) { this.laughDone('done'); return; }
    if (this.laughT > (L.duration || 0) + STORY.laughWatchdog) { L.stop(); this.laughDone('watchdog'); }
  }
  laughDone(how) {
    if (this.phase !== 'laugh') return;
    if (this.road && this.road.st === 'laugh') { this.roadLaughed(how); return; }   // F1
    this.laughLog.push({ card: CARDS.ending[this.cardIdx].id, how, sec: +this.laughT.toFixed(2) });
    this.showEnding(this.cardIdx, { noLaugh: true });
  }
  // ---------- F1：路上的大笑（PACK.roadLaugh）和它后面的卡片 ----------
  // then：放完翻第几张结尾卡；null = 翻 roadLaugh.cards，再接着开车。返回 false = 没放（没载入）
  roadPlay(then) {
    const R = this.road, S = this.pack.roadLaugh, L = this.laugh;
    R.then = then; R.hold = then === null && S.hold !== false;
    if (!L) { this.laughLog.push({ card: S.id || 'road', how: 'missing', sec: 0 }); this.roadLaughed(null); return then === null; }
    R.st = 'laugh'; this.phase = 'laugh'; this.laughT = 0; this.laughSeen++;
    this.mood.force('calm'); this.dlg.clear(); this.render();
    try { L.play({ onDone: () => this.laughDone('done') }); } catch (err) { console.error(err); this.laughDone('error'); return true; }
    if (!L.playing) this.laughDone('error');
    return true;
  }
  roadLaughed(how) {
    const R = this.road, S = this.pack.roadLaugh;
    if (how) this.laughLog.push({ card: S.id || 'road', how, sec: +this.laughT.toFixed(2) });
    if (R.then !== null) { this.road = null; this.roadDone = true; this.showEnding(R.then, { noLaugh: true }); return; }
    this.roadCard(0);
  }
  roadCard(i) {
    const R = this.road, cards = (this.pack.roadLaugh && this.pack.roadLaugh.cards) || [];
    if (!R || i >= cards.length) { this.road = null; this.roadDone = true; this.phase = 'play'; this.mood.force(null); this.render(true); return; }
    R.st = 'card'; R.i = i; R.hold = true; this.phase = 'mid'; this.mood.force('talk'); this.dlg.clear(); this.render();
  }
  scrapped() { const e = this.game.endInfo; return !!(CARDS.scrap && e && e.kind === 'scrap'); }   // WRECK：是不是撞散了（战败卡换一张）
  showArrested() { this.phase = 'arrested'; this.mood.force('calm'); this.dlg.clear(); this.render(); }

  pic(id) {
    // POST5：载入画面期间已经下好、解好码的直接用；占位框的字只在确认没有这张图 / 确认失败以后才露出来（wirePics）
    const r = readyImage(`pics/${id}.png`), none = this.picMissing.has(id) || r === null;
    const img = none ? '' : `<img src="${r || `pics/${id}.png`}"${r ? ' decoding="sync"' : ''} alt="" data-pic="${id}">`;
    return `<div class="pic" data-id="${id}"><div class="ph"${none ? '' : ' style="visibility:hidden"'}>图片位：${id}<br><small>demo/pics/${id}.png</small></div>${img}</div>`;
  }

  // D9b：「T：从转折点开始（跳过前段）：关 / 开」一行（main.js 给 skipOpt：开到过转折点才 shown）
  skipHtml() {
    const o = this.skipOpt ? this.skipOpt() : null, T = CARDS.title;
    if (!o || !o.shown) return '';
    return `<div class="skip${o.on ? ' on' : ''}"><b>T</b>${esc(T.skip)}<span>${esc(o.on ? T.skipOn : T.skipOff)}</span></div>`;
  }

  // F1：标题卡上的选段（开到过第 2 段以后才有）：数字键选；没开到的灰着，文件还没有的写「未完成」
  menuHtml() {
    const M = this.levelMenu;
    if (!M || !M.length) return '';
    const it = (m) => `<span class="lv lv-${m.st}${m.cur ? ' cur' : ''}"><b>${m.n}</b>${esc(m.title)}${m.st === 'todo' ? '（未完成）' : m.st === 'locked' ? '（没开到）' : ''}</span>`;
    return `<div class="menu"><span class="lab">${esc(STORY_MENU.label)}</span>${M.map(it).join('')}</div>`;
  }
  // F1：结算卡上的「继续：第 N+1 段」（下一段的文件在时；N 键）
  nextHtml() {
    const x = this.nextLevel;
    if (!x || this.game.state !== 'arrived') return '';
    return `<div class="skip on next"><b>N</b>${esc(fill(STORY_MENU.next, x))}</div>`;
  }

  render(force = false) {
    const ph = this.phase;
    let html = '', key = ph + ':' + this.cardIdx;
    if (force) this.cardKey = '';
    const sk = ['title', 'result', 'arrested'].includes(ph) ? this.skipHtml() + (ph === 'title' ? this.menuHtml() : ph === 'result' ? this.nextHtml() : '') : '';
    key += sk ? (sk.includes(' on"') ? ':T1' : ':T0') : '';
    if (ph === 'title') html = `<div class="card c-title"><div class="big">${esc(CARDS.title.title)}</div>${sk}<div class="hint">${esc(CARDS.title.hint)}</div><a class="mplink" href="${menuUrl()}"><b>Esc</b>主菜单</a></div>`;   // 回主菜单
    else if (ph === 'opening') html = `<div class="card c-open">${CARDS.opening.lines.map((s) => `<p>${esc(s)}</p>`).join('')}<div class="hint">${esc(CARDS.opening.hint)}</div></div>`;
    else if (ph === 'arrested') { const A = this.scrapped() ? CARDS.scrap : CARDS.arrested;   // WRECK：撞散用自己的图和字，多一行怎么输的
      html = `<div class="card c-fail${A.score ? ' c-scrap' : ''}">${this.pic(A.id)}${A.lines.map((s) => `<p>${esc(s)}</p>`).join('')}${A.score ? `<div class="stats wreck-how"><span>${esc(fill(A.score, { n: this.game.G.cars[0].crashes }))}</span></div>` : ''}${this.scoreHtml()}${sk}<div class="hint">${esc(A.hint)}</div></div>`; }
    else if (ph === 'ending') html = this.endingHtml(CARDS.ending[this.cardIdx]);
    else if (ph === 'mid') { const c = this.road && this.pack.roadLaugh.cards[this.road.i]; key = 'mid:' + (this.road ? this.road.i : -1); html = c ? this.endingHtml(c) : ''; }   // F1：路上的卡片
    else if (ph === 'result') html = this.resultHtml(sk);
    if (key === this.cardKey) return;
    this.cardKey = key;
    this.root.innerHTML = html;
    this.root.classList.toggle('on', !!html);
    document.body.classList.toggle('cards', !!html || ph === 'laugh');   // 放大笑时 HUD、小窗照样藏着（大笑整屏盖住）
    this.wirePics();
  }

  // FIXUI：卡片图片 <img> 载入失败时不再直接当成「没放这张图」：交给 loader.js 重试（0.4 / 1.2 / 3 秒）。
  //   404 = 确实没放 → 占位框（和原来一样）；重试后拿到了 → 换上；最终失败 → 画面顶上那句「没下载下来」+ 占位框里写明是网络的事
  wirePics() {
    this.root.querySelectorAll('img[data-pic]').forEach((im) => {
      im.onerror = () => {
        const id = im.dataset.pic, box = im.parentNode, ph = box && box.querySelector('.ph'), show = () => { if (ph) ph.style.visibility = ''; };   // POST5
        im.onerror = null; im.style.display = 'none';
        imageUrl(`pics/${id}.png`).then((u) => {
          if (!u) { this.picMissing.add(id); im.remove(); show(); return; }
          im.src = u; im.style.display = '';
        }, () => { im.remove(); if (ph) ph.textContent = PIC_FAIL; show(); });
      };
    });
  }

  // 卡片上要换的变量：{n} 比倒计时早 / 晚几秒，{dep} {no} {dest} 航班信息
  cardVars() {
    const end = this.game.endInfo || {}, G = this.game.G;
    const t = end.time !== undefined ? end.time : G ? G.t : 0, d = t - this.level.deadline;
    return { late: d > 0, n: Math.abs(d).toFixed(1), time: t.toFixed(1), dep: FLIGHT.dep, no: FLIGHT.no, dest: FLIGHT.dest };
  }

  // 值机柜台的出发屏（我们那班标红）
  boardHtml() {
    const B = CARDS.board, F = FLIGHT;
    const row = (r, me) => `<tr${me ? ' class="me"' : ''}>${r.map((x, k) => `<td>${k === 3 && me ? `<span class="st">${esc(x)}</span>` : esc(x)}</td>`).join('')}</tr>`;
    const rows = [F.others[0], null, ...F.others.slice(1)].filter((r) => r !== undefined)
      .map((r) => (r ? row(r, false) : row([F.no, F.dest, F.dep, this.cardVars().late && B.statusGone ? B.statusGone : B.status], true))).join('');   // 倒计时过了才到：那班已经飞了
    return `<div class="board"><div class="bh">${esc(B.head)}</div><table><tr>${B.cols.map((x) => `<th>${esc(x)}</th>`).join('')}</tr>${rows}</table><div class="sign">${esc(B.sign)}</div></div>`;
  }
  // 订单：起飞时间用红圈圈出来
  slipHtml() {
    const S = CARDS.slip, F = FLIGHT;
    return `<div class="slip"><div class="sh">${esc(S.head)}</div><div class="sr">${esc(F.no)}　${esc(F.dest)}</div>`
      + `<div class="sr dep"><span>${esc(S.depLabel)}</span><b>${esc(F.dep)}</b></div><div class="sr sm">${esc(S.passenger)}</div>`
      + (S.note ? `<div class="sn">${esc(S.note)}</div>` : '') + `</div>`;
  }

  endingHtml(c) {
    const v = this.cardVars();
    const text = v.late ? (c.textLate !== undefined ? c.textLate : c.text) : (c.textEarly !== undefined ? c.textEarly : c.text);   // F1：赶上 / 没赶上换正文
    let body = text ? `<p>${esc(fill(text, v))}</p>` : '';
    if (c.board) body += this.boardHtml();
    if (c.slip) body += this.slipHtml();
    if (c.phone) body += `<div class="phone"><div class="pt">${esc(c.phone.from)}</div><div class="pm">${esc(fill(c.phone.msg, v))}</div></div>`;
    for (const s of [].concat(c.say || [])) {
      const txt = s.text || (v.late ? s.late : s.onTime);
      if (txt) body += `<p class="line"><b>${esc(s.who)}：</b>“${esc(fill(txt, v))}”</p>`;
    }
    const pic = c.pic === false ? '' : this.pic(c.img || c.id);   // img：图片文件名和卡片 id 不一样时用
    return `<div class="card c-${c.id}">${pic}${body}<div class="hint">${esc(CARDS.next)}</div></div>`;
  }

  resultHtml(sk = '') {
    const R = CARDS.result, p = this.game.G.cars[0], v = this.cardVars();
    const stats = [fill(R.time, v), fill(v.late ? R.lateBy : R.early, v), p.unlicensed ? R.unlicensed : fill(R.license, { lic: p.license })];
    // D9b：罚单的秒数：教学段里的标「前段」，转折点之后的按从转折点算的秒（和「用时」对得上）
    const turnT = this.game.turnT, when = (t) => (turnT === null || t < turnT ? R.ticketPro : fill(R.ticketAt, { t: (t - turnT).toFixed(1) }));
    const list = this.tickets.length
      ? this.tickets.map((k) => `<li>${esc(fill(R.ticketLine, { when: when(k.t), what: k.what, pts: k.pts > 0 ? fill(R.ptsText, { pts: k.pts }) : R.ptsNone }))}</li>`).join('')
      : `<li class="none">${esc(R.noTickets)}</li>`;
    // D9b：比导航预计的快 / 慢 X 秒（导航预计 = 转折点时守规矩到终点要的秒数 lawfulLeft；X = 它 − 从转折点算的用时）
    const end = this.game.endInfo, est = this.score.navEst;
    let nav = '';
    if (est !== null && end && typeof end.time === 'number') { const x = est - end.time; nav = fill(x >= 0 ? R.navFaster : R.navSlower, { x: Math.abs(x).toFixed(1), est: est.toFixed(1) }); }
    return `<div class="card c-result"><div class="big">${esc(this.lite ? this.level.title + '　完' : R.title)}</div>${this.scoreHtml()}<div class="stats">${stats.map((s) => `<span>${esc(s)}</span>`).join('')}</div>`
      + (nav ? `<p class="nav">${esc(nav)}</p>` : '')
      + (this.lite || !R.fact ? '' : `<p class="fact">${esc(R.fact)}</p>`)
      + `<div class="tk-head">${esc(R.ticketsHead)}</div><ol class="tickets">${list}</ol>${sk}<div class="hint">${esc(R.hint)}</div></div>`;
  }

  // ---------- 新手教学段（D9a）：路通的话 + 交给说明框的时机。只读 game.beats / G ----------
  inPro() { const g = this.game; return !!this.level.prologue && !g.atTurn && g.turnT === null; }
  // 路通说一句 TUTORIAL 里的话（比普通吐槽重要一点、排队能等久一点）
  tsay(key, vars = {}, opt = {}) {
    if (this.tut.said[key]) return null;
    this.tut.said[key] = true;
    const text = TUTORIAL[key].replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return this.dlg.say(Object.assign({ who: SPEAKERS.lutong, text, prio: STORY.prio.important, keep: STORY.tutKeep, tag: 'tut_' + key }, opt));
  }
  // 「省了约 N 秒」：HUD 消息栏里的小字（kind: 'gain'），也记进对白日志
  gain(n) {
    const text = TUTORIAL.gain.replace('{n}', Math.max(1, Math.round(n)));
    Events.emit({ kind: 'gain', src: 'story', t: this.clock, text });
    this.dlg.note({ who: '提示', text, tag: 'gain' });
  }
  tutBeat(e) {
    const g = this.game, B = g.beats, pro = this.level.prologue;
    if (!pro || !B) return;
    const k = e.id + '.' + e.what;
    switch (k) {
      case 'slow.overtook': {   // 守规矩要跟满 leave.behind 秒（level1.js scriptTraf）才放过，减去实际跟了多久
        const L = (C.scriptTraf && C.scriptTraf[0] && C.scriptTraf[0].leave) || { behind: 10 };
        this.gain(L.behind - this.tut.followT);
        this.tsay('slowOvertook');
        break;
      }
      case 'slow.leave': if (e.why === 'waited') this.tsay('slowWaited'); break;
      case 'red99.arrive': this.tsay('red99Arrive'); break;
      case 'red99.stopped': this.tut.holdHonest = this.clock + STORY.tutHoldHonest; break;   // 先让路通说「九十九秒」、出说明框，再说真心话
      case 'red99.ran': {
        const li = g.lightInfo(pro.red99.inter);
        if (li && li.phase !== 'g') this.gain(Math.ceil(li.left + (li.phase === 'y' ? li.red : 0)));   // 还剩几秒红灯（黄灯时再加整段红灯）
        this.mood.scream(this.clock);
        this.tsay('red99Ran', {}, { prio: STORY.prio.scream });
        break;
      }
      case 'red99.green': if (B.red99.stopT !== null) this.tsay('red99Green'); break;
      case 'redcam.arrive': this.tsay('camArrive'); break;
      case 'redcam.green': if (B.redcam.stopT !== null) this.tsay('camWaited'); break;
      case 'cop.see': this.tsay('copSee', {}, { keep: 2.5 }); break;   // 开得快的人三四秒就开过去了：排队只等 2.5 秒，晚了就不说
      case 'cop.passed': if (!e.tailed) this.tsay('copPassed'); break;
    }
  }
  // 转折点：导航报「按限速行驶，预计迟到 n 秒」，路通「……来不及了。」，隔一拍「那个，稍微快一点？」（说明框和放慢在 tipsconfig.js 的 turn）
  tutTurn(e) {
    if (e.skipped) return;
    const n = Math.round(e.lawfulLate || 0);
    this.dlg.say({ who: SPEAKERS.nav, text: TUTORIAL.turnNav.replace('{n}', n), prio: STORY.prio.important + 1, dur: STORY.tutNavDur, keep: STORY.tutKeep, tag: 'tut_turnNav' });
    this.tsay('turnLate', {}, { keep: STORY.tutKeep + STORY.tutNavDur });
    this.tut.fasterAt = this.clock + STORY.tutNavDur + STORY.tutFasterGap;
  }
  // D9b：后半程说明框的时机（条目在 tipsconfig.js）：离第一处堵车队伍 STORY.jamTipAhead 米；第一次有一辆藏在广告牌 / 桥墩后面的警车进了看得见的距离
  backObserve(G, p) {
    if (!this.tips || this.game.state !== 'driving') return;
    if (!this.jamCue) {
      const j = G.W.jams.find((jm) => jm.a - p.z > 0 && jm.a - p.z < STORY.jamTipAhead);
      if (j) { this.jamCue = true; this.tips.fire('cue.jamAhead', { jam: j.id, dist: Math.round(j.a - p.z) }); }
    }
    if (!this.hiddenSeen) {
      const u = G.cops.find((o) => !o.script && o.st === 'idle' && (o.cover === 'board' || o.cover === 'pier') && o.z - p.z > 0 && o.z - p.z <= o.visD);
      if (u) { this.hiddenSeen = true; this.tips.fire('cue.hiddenCop', { cop: u.id, cover: u.cover, dist: Math.round(u.z - p.z) }); }
    }
  }
  // 每个模拟步：① 跟车计时、② 停稳计时、转折点后隔一拍那句、第一次升到狂飙 1 档
  tutObserve(G, p, t) {
    const g = this.game, B = g.beats, T = this.tut;
    if (!T.rush && Drive.heatTier(p) >= 1) { T.rush = true; if (this.tips) this.tips.fire('cue.rush1', { tier: Drive.heatTier(p) }); }
    if (T.fasterAt !== null && t >= T.fasterAt) { T.fasterAt = null; this.tsay('turnFaster', {}, { keep: STORY.tutKeep + 4 }); }
    if (!B || !this.inPro() || g.state !== 'driving') return;
    const pro = this.level.prologue;
    const S = B.slow;
    if (S.seeT !== null && S.crossT === null && S.leaveT === null && p.x >= 1.5) {
      const behind = G.traf.some((o) => o.script && pro.slow.ids.includes(o.script.id) && !o.script.gone && o.z - p.z > 0 && o.z - p.z < STORY.tutFollowNear);
      if (behind) T.followT += C.dt;
      if (T.followT >= STORY.tutFollowLine) this.tsay('slowFollow');
      if (T.followT >= STORY.tutFollowTip && !T.said.cueFollow) { T.said.cueFollow = true; if (this.tips) this.tips.fire('cue.slowFollow', { followT: T.followT }); }
    }
    const R = B.red99;
    if (R.stopT !== null && R.ranT === null && R.greenT === null) {
      if (t - R.stopT >= STORY.tutRedLine) this.tsay('red99Long');
      if (t - R.stopT >= STORY.tutRedTip && !T.said.cueRed) { T.said.cueRed = true; if (this.tips) this.tips.fire('cue.red99Wait', { left: g.lightInfo(pro.red99.inter).left }); }
    }
  }
}