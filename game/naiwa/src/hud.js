// HUD（DOM，简体中文）。D4 重做外观：漫画页上的一部分——墨线框、硬投影、微斜的面板、网点填充、大数字。
// 用法：const hud = new Hud(document.getElementById('hud'), level); 每帧 hud.update(game.snapshot())
// 样式全部在 index.html 的「HUD」一节（h- 开头的类）。数据只来自 snapshot() 和事件流。
// 时间一律用模拟秒（快进截图时和画面对得上）：消息栏留 5 秒，罚单单据留 STAY.ticket 秒，扣分的「挨打」样子留 STAY.hit 秒。
// hud.storyCards = true 时标题、到达、被带走三个画面交给剧情层（story.js）。
import { Events } from './events.js';
import { DEADLINE_TEXT, FLIGHT, LAWFUL_TEXT, SPEAKERS } from './lines.js';
import { REVEAL } from './tipsconfig.js';

const STATUS = { free: '没人管', ahead: '前方有警察', tail: '被警车跟着', stop: '被拦下' };
const PHASE = { r: '红灯', y: '黄灯', g: '绿灯' };
const STAY = { feed: 5, ticket: 4.5, hit: 1.6 };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const RUSH_UI = (() => { try { const v = new URLSearchParams(location.search).get('rushui'); return 'abcd'.includes(v) && v ? v : 'd'; } catch (e) { return 'd'; } })();   // FIXUI：方案 rushui=a|b|c|d（INTEG：默认 a → d，A 的面板和第 7 段油表一起占掉左上角）；d = 不加面板，并进时速那一格

export class Hud {
  constructor(root, level) {
    this.root = root; this.level = level;
    // D10a：倒计时那一块的字：第一关是机场出发屏（DEADLINE_TEXT、FLIGHT）；别的关卡写 level.hud 覆盖（第二关：服务区）
    this.dt = Object.assign({ c1: '航班', c2: '目的地', no: FLIGHT.no, dest: '机场' }, DEADLINE_TEXT, level.hud || {});
    if (level.destName || level.hudDest) this.dt.dest = level.destName || level.hudDest;   // F1：分支里第 4 / 3 段的写法（新写的段用 PACK.deadlineText.dest）
    // F1：没有红绿灯的段不画右上角的红灯面板，没有警察的段不画「被盯上」条（level.noLights / level.noCops，不写就按 config 推）
    const LC = level.config || {};
    this.noLights = level.noLights !== undefined ? !!level.noLights : Array.isArray(LC.interZ) && LC.interZ.length === 0;
    this.noCops = level.noCops !== undefined ? !!level.noCops : Array.isArray(LC.copPlan) && !LC.copPlan.some((c) => c.n && c.n[1] > 0) && !(LC.scriptCops || []).length;
    root.innerHTML = `
      <div class="hud-top">
        <div class="h-panel h-speed" data-k="spd">
          <div class="h-lab">时速</div>
          <div class="h-num" data-k="kmh">0</div><div class="h-unit">km/h</div>
          <div class="h-limit"><span data-k="lim">60</span></div>
          <div class="h-spdtag" data-k="spdTag"></div>${RUSH_UI === 'd' ? '<em class="h-plus" data-k="sPlus"></em><div class="h-ruler" data-k="sRuler"><i class="g-zone"></i><i class="g-fill"></i><b class="g-lim"></b><b class="g-top"><u data-k="sTop"></u></b></div>' : ''}
        </div>
        <div class="h-panel h-lic" data-k="licBox">
          <div class="h-lab">驾驶证 <b data-k="licNum"></b></div>
          <div class="h-holes" data-k="holes"></div>
          <div class="h-sub" data-k="dmg"></div>
          <div class="h-lost" data-k="lost"></div>
        </div>
        <div class="h-panel h-heat" data-k="heatBox">
          <div class="h-lab">被盯上</div>
          <div class="h-bar"><i data-k="bar"></i><b data-k="barMark"></b></div>
          <div class="h-cop" data-k="cop"></div>
        </div>
        <div class="h-board" data-k="board">
          <div class="h-brow h-bhead"><span>${this.dt.c1}</span><span>${this.dt.c2}</span><span data-k="dlLab">${this.dt.label}</span></div>
          <div class="h-brow"><span class="h-fl">${this.dt.no}</span><span class="h-dest">${this.dt.dest} <i data-k="dist"></i></span><span class="h-dl" data-k="dl"></span></div>
          <div class="h-lawful" data-k="lawful"></div>
        </div>
        <div class="h-light" data-k="lightBox">
          <div class="h-sig" data-k="sig"><i class="r"></i><i class="y"></i><i class="g"></i></div>
          <div class="h-lnum" data-k="light">—</div>
          <div class="h-ld" data-k="lightd"></div>
        </div>
      </div>
      <div class="hud-rush ru-${RUSH_UI}" data-k="rush">
        <div class="r-head"><span class="r-lab">狂飙</span><b class="r-tier" data-k="rTier"></b><em class="r-plus" data-k="rPlus"></em><span class="r-note" data-k="rNote"></span></div>
        <div class="r-gauge" data-k="rGauge"><i class="g-lock"></i><i class="g-zone"></i><i class="g-fill"></i>
          <b class="g-lim"><u>限速</u></b><b class="g-base"><u data-k="rBase"></u></b><span data-k="rTicks"></span><b class="g-top"><u data-k="rTop"></u></b></div>
        <div class="r-bar" data-k="rBar"><span class="r-blab">狂飙值</span><div class="r-btrack"><i></i><b class="r-start"><u>从这里起加速</u></b><span data-k="rBTicks"></span></div></div>
      </div>
      <div class="hud-vio"><div class="h-stamp" data-k="vio"></div></div>
      <div class="hud-feed" data-k="feed"></div>
      <div class="hud-ticket" data-k="ticket"></div>
      <div class="hud-center" data-k="center"></div>
      <div class="hud-keys" data-k="keys"></div>`;
    root.classList.add('rushui-' + RUSH_UI);   // FIXUI
    this.el = {};
    root.querySelectorAll('[data-k]').forEach((e) => { this.el[e.dataset.k] = e; });
    this.feed = []; this.tk = null; this.prevLic = null; this.hitT = -99; this.lostPts = 0; this.vioKey = ''; this.nHoles = 0;
    this.feedLog = []; this.shown = {}; this.lawSec = null;   // D9a：消息栏日志（测试用）、界面各块是否已出现、「按规矩开」上次更新的秒
    this.off = Events.on('*', (e) => {   // FIXUI：留着取消监听的函数（destroy 用）
      if (e.kind === 'state' && e.to === 'countdown') { this.rushSeen = false; this.rushOn = false; this.rushTier = 0; this.feed = []; this.tk = null; this.prevLic = null; this.hitT = -99; this.feedLog = []; this.shown = {}; this.lawSec = null; }
      if (e.kind === 'ticket') this.tk = { t: e.t, what: e.what, pts: e.pts || 0, arrest: !!e.arrest, n: (this.tkN = (this.tkN || 0) + 1) };
      // 扣分：罚单或摄像头拍到（用事件而不是比较前后两帧，快进截图时也对）
      if ((e.kind === 'ticket' || (e.kind === 'cam' && e.result === 'caught')) && e.pts > 0) { this.hitT = e.t; this.lostPts = e.pts; }
      if (!e.text || e.kind === 'state' || e.kind === 'mark' || e.kind === 'finish') return;   // finish 是比赛模式的「第几名」，剧情模式用 arrive
      // D7：到达那一条不说「准时 / 迟到」（本来就赶不上），只说和倒计时差几秒
      let text = e.text;
      if (e.kind === 'arrive' && typeof e.time === 'number') { const d = e.time - this.level.deadline; text = (d > 0 ? this.dt.arriveLate : this.dt.arriveEarly).replace('{n}', Math.abs(d).toFixed(1)); }
      this.feed.push({ text, t: typeof e.t === 'number' ? e.t : this.now || 0, kind: e.kind });
      this.feedLog.push((typeof e.t === 'number' ? e.t.toFixed(1) : '?') + ' ' + text);
      if (this.feed.length > 5) this.feed.shift();
    });
    this.keys();
  }

  destroy() { if (this.off) { this.off(); this.off = null; } }   // FIXUI：多人每局新建一个 Hud，旧的要把事件流上的监听摘掉（原来一局多挂一个，空跑）

  set(k, v) { const e = this.el[k]; if (e && e.textContent !== v) e.textContent = v; }
  html(k, v) { const e = this.el[k]; if (e && e.innerHTML !== v) e.innerHTML = v; }
  cls(k, v) { const e = this.el[k]; if (e && e.className !== v) e.className = v; }

  // 右下角按键提示（声音开关状态跟着变）
  keys() {
    const s = this.sound;
    const snd = s ? `<span><b>M</b> 声音${s.muted ? '<em>关</em>' : '开'}</span><span><b>N</b> 音乐${s.musicMuted ? '<em>关</em>' : '开'}</span>` : '';
    this.html('keys', `<span><b>W</b> 油门</span><span><b>S</b> 刹车</span><span><b>A D</b> 换道</span><span><b>H</b> 喇叭</span>${'' /* FIX9 / FIXGOOSE：喇叭键 */}<span><b>B</b> 标记</span><span><b>C</b> 色彩</span><span><b>P</b> 暂停</span><span><b>R</b> 重开</span>${snd}`);
  }

  update(s) {
    const st = s.state;
    this.root.classList.toggle('title-mode', st === 'title');
    if (st === 'title') {
      if (this.storyCards) { this.center(''); return; }   // 剧情层的标题卡 / 开场卡接管
      this.center(`<div class="title">${this.level.title}</div><div class="sub2">${this.level.subtitle}，限时 ${this.level.deadline} 秒</div><div class="hint">按空格或回车出发</div>`);
      return;
    }
    if (!s.t && s.t !== 0) return;
    const t = s.t; this.now = t;
    // ---- 时速：大数字 + 限速牌；超速变黄、严重超速变红 ----
    const kmh = Math.round(s.kmh), lim = Math.round(s.limitKmh);
    const sev = s.violations.includes('严重超速'), over = !!s.speeding;
    this.set('kmh', String(kmh)); this.set('lim', String(lim));
    this.cls('spd', 'h-panel h-speed' + (sev ? ' far' : over ? ' over' : ''));
    this.set('spdTag', sev ? '严重超速' : over ? '超速 +' + Math.max(1, kmh - lim) : '');
    // ---- 驾驶证：打孔表示扣掉的分；扣分时挨一下 ----
    const max = s.licenseMax, lic = s.unlicensed ? 0 : s.license;
    if (this.nHoles !== max) { this.nHoles = max; this.el.holes.innerHTML = Array.from({ length: max }, () => '<i></i>').join(''); }
    [...this.el.holes.children].forEach((h, i) => { const c = i < lic ? '' : (this.hitT > -99 && t - this.hitT < STAY.hit && i < lic + this.lostPts ? 'punched fresh' : 'punched'); if (h.className !== c) h.className = c; });
    const hit = t - this.hitT < STAY.hit;
    this.cls('licBox', 'h-panel h-lic' + (s.unlicensed ? ' dead' : '') + (hit ? ' hit' : ''));
    this.set('licNum', s.unlicensed ? '已吊销' : lic + ' / ' + max + ' 分');
    this.set('lost', hit ? '−' + this.lostPts : '');
    this.set('dmg', '车况 ' + (s.dmg === 0 ? '完好' : s.dmg >= s.dmgMax ? '只剩架子' : s.dmg + ' 级破损'));
    // ---- 被盯上：条 + 警察开始跟车的刻度 ----
    this.el.bar.style.width = Math.round(s.bar) + '%';
    this.el.barMark.style.left = s.tailBar + '%';
    let cop = STATUS[s.cop.k] || '';
    if (s.cop.k === 'ahead' && s.cop.d !== undefined) cop += ' ' + Math.round(s.cop.d) + ' 米';
    if (s.cop.k === 'tail') cop += ' · 装乖 ' + s.cop.tailLeft.toFixed(1) + ' 秒';
    this.set('cop', cop);
    this.cls('heatBox', 'h-panel h-heat cop-' + s.cop.k + (s.bar >= s.tailBar ? ' hot' : ''));
    // ---- 停止值机：机场出发屏的一行 ----
    const dl = s.deadlineLeft;
    if (s.board) { this.set('dl', s.board.text); this.set('dlLab', s.board.lab); this.cls('board', 'h-board' + s.board.cls); } else {   // MP：多人自己定出发屏那一行（单人没有 s.board，走下面原来的）
    if (dl >= 0) { const d10 = Math.floor(dl * 10), m = Math.floor(d10 / 600), sec = (d10 - m * 600) / 10; this.set('dl', m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1)); }
    else this.set('dl', this.dt.missed);
    this.set('dlLab', dl >= 0 ? this.dt.label : '状态');
    this.cls('board', 'h-board' + (dl < 0 ? ' closed' : dl < 15 ? ' soon' : ''));
    }   // MP
    this.set('dist', '还有 ' + Math.round(s.distLeft) + ' 米');
    // ---- 下一个路口：真彩信号 + 倒计时 ----
    if (s.nextLight) {
      this.set('light', String(Math.ceil(s.nextLight.left - 1e-6)));
      this.cls('lightBox', 'h-light ph-' + s.nextLight.phase);
      this.set('lightd', PHASE[s.nextLight.phase] + ' · ' + Math.round(s.nextLight.dist) + ' 米');
    } else { this.set('light', '—'); this.cls('lightBox', 'h-light ph-none'); this.set('lightd', '前面没有灯'); }
    this.revealBlocks(s);
    this.rush(s);   // FIXUI
    this.lawful(s);
    // ---- 正在犯的违章：橡皮图章，内容一变就重新「盖」一次 ----
    const vk = s.violations.join('、');
    if (vk !== this.vioKey) {
      this.vioKey = vk;
      this.el.vio.textContent = vk ? '正在：' + vk : '';
      this.el.vio.className = 'h-stamp'; void this.el.vio.offsetWidth; if (vk) this.el.vio.className = 'h-stamp on';
    }
    // ---- 消息栏 ----
    this.feed = this.feed.filter((f) => t - f.t < STAY.feed && f.t <= t + 0.01);
    this.html('feed', this.feed.map((f) => `<div class="f-${f.kind}">${esc(f.text)}</div>`).join(''));
    // ---- 罚单：一张处罚单据 ----
    const tk = this.tk && t - this.tk.t < STAY.ticket && t >= this.tk.t - 0.01 ? this.tk : null;
    this.html('ticket', tk ? `<div class="h-sheet" data-n="${tk.n}"><div class="sh-h">道路交通违法处罚单<small>No. ${String(20261128 + tk.n * 7).slice(-6)}</small></div>`
      + `<div class="sh-r"><span>当事人</span><b>${esc(s.partyName || '奶蛙')}</b></div><div class="sh-r"><span>违法行为</span><b>${esc(tk.what || '')}</b></div>`   // MP：当事人写这个座位的名字（单人没有 partyName，还是奶蛙）
      + `<div class="sh-r"><span>记分</span><b>${tk.pts > 0 ? tk.pts + ' 分' : '不记分'}</b></div><div class="sh-r"><span>民警</span><b>${esc(this.level.copName || SPEAKERS.laofei)}</b></div><div class="sh-f">当事人签收：</div>`
      + `<div class="sh-stamp">${tk.arrest ? '无证驾驶' : '已处罚'}</div></div>` : '');
    // ---- 中间：倒计时 ----
    if (st === 'countdown') this.center(`<div class="count">${Math.ceil(s.countdown)}</div>`);
    else if (this.storyCards && (st === 'arrived' || st === 'arrested')) this.center('');   // 结尾卡 / 失败卡由剧情层画
    else if (st === 'arrived' && s.end) this.center(`<div class="title">${s.end.late ? '迟到了' : '准时到达'}</div><div class="sub2">用时 ${s.end.time.toFixed(1)} 秒</div><div class="hint">按 R 再来一次</div>`);
    else if (st === 'arrested') this.center(`<div class="title">被带走了</div><div class="hint">按 R 再来一次</div>`);
    else this.center('');
    if (this.tips) this.tips.render(s);
  }

  // D9a：界面逐块出现。从头开局时一开始只有时速 + 限速（和键位条）；红灯面板在离 ② 停止线 REVEAL.lightAhead 米（或 ② 开始倒数）时、
  // 驾照在 ③ 开始倒数时、「被盯上」在看见 ④ 的警车时、出发屏 +「按规矩开」在转折点出现。从转折点开局 / 没有教学段的关卡：一开始全有。
  // 都按 snapshot 判断（不靠事件），快进截图和重开都对。
  revealBlocks(s) {
    const pro = this.level.prologue, B = s.beats;
    let want;
    if (!pro || s.atTurn || !B || !s.prologue) want = { lightBox: !this.noLights, licBox: true, heatBox: !this.noCops, board: s.deadlineOn !== false };
    else {
      const lz = this.level.config.interZ[pro.red99.inter] - REVEAL.lightAhead;
      want = { lightBox: s.z >= lz || B.red99.arriveT !== null, licBox: B.redcam.arriveT !== null || s.license < s.licenseMax || s.unlicensed,
        heatBox: B.cop.seeT !== null || s.cop.k === 'tail' || s.cop.k === 'stop', board: false };
    }
    for (const k in want) {
      const e = this.el[k], on = !!want[k];
      if (this.shown[k] === on) continue;
      const first = this.shown[k] !== undefined;   // 开局第一帧直接定，不放动画
      this.shown[k] = on;
      e.style.visibility = on ? '' : 'hidden';
      if (on && first) { delete e.dataset.pop; void e.offsetWidth; e.dataset.pop = k === 'board' ? 'flat' : 'skew'; e.onanimationend = (ev) => { if (ev.target === e) delete e.dataset.pop; }; }
    }
  }

  // FIXUI：狂飙表。一根速度表：墨色 = 现在的车速；「限速」「不狂飙的极速」两根刻度；粗线 + 旗 = 现在的极速（跟着狂飙值右移）；
  //   「不狂飙的极速」右边那一段就是狂飙值的条：分成几档，涨到哪极速线就在哪，刻度上写涨到那里极速加多少。
  //   没在加速：纸底、旗是墨色；一开始加速：整块变黄、「+N」盖上去；每升一档再盖一次；拉满：变红。数字全部来自 rushSnap（规则的 topSpeed）。
  //   教学段从头开局时第一次攒出狂飙值才出现（和别的块一样逐块出现）；别的情况一开始就有。
  rush(s) {
    const r = s.rush, box = this.el.rush;
    if (!box) return;
    if (RUSH_UI === 'd') { this.rushD(s); return; }
    const live = s.state === 'driving' || s.state === 'countdown' || s.state === 'arrived' || s.state === 'arrested';
    if (r && r.heat > 0) this.rushSeen = true;
    const show = !!r && live && (this.rushSeen || !(this.level.prologue && s.prologue && !s.atTurn));
    if (this.root.classList.contains('has-rush') !== show) {
      this.root.classList.toggle('has-rush', show);
      if (show && this.rushSeen && s.t > 0.5) { delete box.dataset.pop; void box.offsetWidth; box.dataset.pop = 'skew'; box.onanimationend = (ev) => { if (ev.target === box) delete box.dataset.pop; }; }
    }
    if (!show) return;
    const top = Math.round(r.topKmh), base = Math.round(r.baseKmh), max = Math.round(r.maxKmh), plus = top - base, M = r.maxKmh || 1;
    const on = r.heat > 0 && plus > 0, full = r.heat >= r.full - 1e-6;
    const G = this.el.rGauge;
    const setv = (n, v) => { const x = Math.max(0, Math.min(1, v)).toFixed(4); if (G.dataset[n] !== x) { G.dataset[n] = x; G.style.setProperty('--' + n, x); } };
    setv('v', s.kmh / M); setv('l', r.limKmh / M); setv('a', r.baseKmh / M); setv('b', r.topKmh / M);
    this.set('rBase', '不狂飙 ' + base); this.set('rTop', '极速 ' + top);
    // 档位刻度：涨到这一档，极速比不狂飙时高多少（km/h）
    const key = base + '/' + max + '/' + r.tiers;
    if (this.rushKey !== key) {
      this.rushKey = key;
      const tk = Array.from({ length: r.tiers }, (_, i) => { const k = (i + 1) / r.tiers; return { k, n: Math.round((r.maxKmh - r.baseKmh) * k) }; });
      const a = r.baseKmh / M;
      this.el.rTicks.innerHTML = tk.map((x) => `<s class="g-tk" style="--p:${(a + (1 - a) * x.k).toFixed(4)}"><u>+${x.n}</u></s>`).join('');
      this.el.rBTicks.innerHTML = tk.map((x) => `<s class="b-tk" style="--p:${x.k.toFixed(4)}"><u>+${x.n}</u></s>`).join('');
    }
    const bk = (r.heat / r.full).toFixed(4);
    if (this.el.rBar.dataset.k2 !== bk) { this.el.rBar.dataset.k2 = bk; this.el.rBar.style.setProperty('--k', bk); }
    this.set('rTier', on ? (full ? '拉满' : r.tier + ' 档') : '');
    this.set('rPlus', on ? '+' + plus : '');
    this.set('rNote', !on ? '没在加速 · 违章着开才涨' : r.drop ? '守规矩了，正在掉' : r.holdLeft !== null ? '再守规矩 ' + r.holdLeft.toFixed(1) + ' 秒开始掉' : full ? '极速到顶了' : '极速在涨');
    this.cls('rush', 'hud-rush ru-' + RUSH_UI + (on ? ' on' : '') + (full ? ' full' : '') + (r.drop ? ' drop' : '') + (on && s.kmh > r.baseKmh + 0.5 ? ' past' : ''));
    // 开始加速、每升一档：「+N」重新盖一次
    const step = on ? (full ? r.tiers + 1 : r.tier + 1) : 0;
    if (step > (this.rushTier || 0)) { const e = this.el.rPlus; e.classList.remove('stamp'); void e.offsetWidth; e.classList.add('stamp'); }
    this.rushTier = step;
  }

  // FIXUI 方案 d：不加面板。时速那一格底边一根细尺（墨条 = 车速、红线 = 限速、粗线 = 现在的极速，跟着狂飙值右移）；
  //   加速生效时大数字旁边盖「+N」的章、极速线下面挂一面「极速 N」的小旗、这一格的投影变红；每升一档再盖一次；拉满时章反白。
  //   没在加速时只有那根细尺，没有别的字。（这一格的底色已经用来表示超速 / 严重超速，所以加速不动底色。）
  rushD(s) {
    const r = s.rush, R = this.el.sRuler; if (!R) return;
    R.style.display = r ? '' : 'none';
    if (!r) { this.set('sPlus', ''); return; }
    const top = Math.round(r.topKmh), base = Math.round(r.baseKmh), plus = top - base, M = r.maxKmh || 1;
    const on = r.heat > 0 && plus > 0, full = r.heat >= r.full - 1e-6;
    const setv = (n, v) => { const x = Math.max(0, Math.min(1, v)).toFixed(4); if (R.dataset[n] !== x) { R.dataset[n] = x; R.style.setProperty('--' + n, x); } };
    setv('v', s.kmh / M); setv('l', r.limKmh / M); setv('a', r.baseKmh / M); setv('b', r.topKmh / M);
    this.set('sPlus', on ? '+' + plus : ''); this.set('sTop', on ? '极速 ' + top : '');
    const c = this.root.classList;
    c.toggle('rush-on', on); c.toggle('rush-full', on && full); c.toggle('rush-drop', on && r.drop); c.toggle('rush-past', on && s.kmh > r.baseKmh + 0.5);
    const step = on ? (full ? r.tiers + 1 : r.tier + 1) : 0;
    if (step > (this.rushTier || 0)) { const e = this.el.sPlus; e.classList.remove('stamp'); void e.offsetWidth; e.classList.add('stamp'); }
    this.rushTier = step;
  }

  // D9a：出发屏下面一行「按规矩开：迟到 × 秒」（snapshot 的 lawfulLate，每个模拟秒更新一次，取整；≤ 0 时「来得及」）；到达 / 被带走后不再更新
  lawful(s) {
    const el = this.el.lawful;
    if (s.lawfulLate === null || s.lawfulLate === undefined) { el.style.display = 'none'; return; }
    el.style.display = '';
    if (s.state !== 'driving' && s.state !== 'countdown') return;
    const sec = Math.floor(s.t);
    if (sec === this.lawSec) return;
    this.lawSec = sec;
    const n = Math.round(s.lawfulLate);
    this.set('lawful', n > 0 ? LAWFUL_TEXT.late.replace('{n}', n) : LAWFUL_TEXT.ok);
  }

  center(html) { if (this.el.center.innerHTML !== html) this.el.center.innerHTML = html; this.el.center.style.display = html ? 'block' : 'none'; }
}
