// 入口：读 URL 参数，建游戏、画面、HUD，跑帧循环，接键盘。
// 测试用 URL 参数（默认都关）：
//   seed=数字        固定种子（默认用关卡里的种子）
//   bot=sly          让规则自带的机器人开玩家的车（steady 稳的 / rash 莽的 / allin 狂飙 / sly 鸡贼 / fixed 看见才收）
//   autostart=1      跳过标题画面
//   t=秒             直接快进到模拟时间这一秒（不画中间过程），画一帧后暂停
//   atz=米           D6：快进到玩家车开到沿路这么多米的地方（配合 bot=，截沿路的图）
//   ff=end           快进到这一局结束（到达或被带走），画最后一帧后暂停
//   walk=1           把整局从头走到尾，每 20 步画一帧（检查全程有没有脚本错误），结束后暂停
//   bench=帧数       画好后连续同步渲染这么多帧，把平均每帧毫秒数显示在左下角并发到服务器日志
//   play=1           配合 t=：快进后不暂停，继续实时跑
//   hud=0            隐藏 HUD
//   scene=opening    停在开场卡（截图用）
//   card=1..10       配合 ff=end / walk=1：直接翻到结尾第 N 张卡（D7：1 arrive 2 counter 3 misread 4 after 5 rebook 6 kiosk
//                    7 tomorrow 8 pull 9 reroute，10 = 结算卡）；也可以写卡片 id（card=counter、card=result）。不放大笑。被带走的局自动显示失败卡
//   laughat=秒       D7：配合 ff=end：翻到大笑那一步，大笑停在这一秒（游戏里看到的样子，截图用）
//   laugh=0          D7：不建大笑兼用卡（结尾直接翻卡，不放大笑）
//   drive=waitred|runred&wait=秒&hold=秒  测试用脚本司机（见 testdrive.js）：等红灯 / 停够几秒再闯红灯
//   colorMode=own|dusk|bw（或 mode=）、ss=2 等：覆盖 viewconfig.js 里同名的画面参数
//   cockpit=0        关掉驾驶座小窗（测帧时间对比用）
//   look=calm|talk|scream|relief  固定路通的表情（不跟剧情层的 mood，截图用）
//   cpsolo=2         只显示驾驶座小窗，放大 2 倍贴在左上角（截图用）
//   say=文字         快进截图时让路通说这一句（气泡截图用）
//   who=laofei|nav   配合 say=：换说话人（气泡截图用）
//   audio=0          不建音频（声音见 audio.js / audioconfig.js；M 静音、N 关音乐）
//   replay=记录编号  回放 demo\runs\ 里存的一局（同一个种子 + 当时的按键）：空格 暂停、F 变速、Esc 退出；可配合 ff=end 只核对结果
//   record=1         带测试参数时也把这一局存下来（正常玩总是存；record=0 不存）
//   start=turn       D8：从转折点开局（跳过新手教学段，倒计时一开车就数）。不算测试参数（照样随机挑种子、照样存局）
//   drive=obey|breakall  D8：新手教学段的两个脚本司机（什么都守 / 什么都犯，见 testdrive.js）
//   level=N          F1：第 N 段（登记表在 levels.js；文件还没有的段退回第 1 段，标题上说一句）。优先于标题画面上的选段。回放按记录里的关卡
//   drive=lawful|wild  D10a：第 2 段的两个脚本司机（全守规矩 / 什么都犯，见 testdrive.js）
//   slow=1           D9a：说明框的放慢在测试模式（simframes 等）下也生效（默认 walk / ff / t / atz / simframes / bench / 回放不放慢）
// 画完需要的那一帧后设 window.__ready = true，document.title 以 ready 开头。
import { LEVELS, entryOf, segName, probe, loadLevel, applyPack, applyTone, recordName, levelOfRecord } from './levels.js';
import { Game } from './game.js';
import { View } from './view.js';
import { createAutoSS } from './autoss.js';   // FIXUI：自动降超采样（和多人共用）
import { Hud } from './hud.js';
import { Events } from './events.js';
import { applyViewParams, VIEW } from './viewconfig.js';
import { Story } from './story.js';
import { makeDriver } from './testdrive.js';
import { Cockpit } from './cockpit.js';
import { Sound } from './audio.js';
import { Fx } from './fx.js';
import { FX } from './fxconfig.js';
import { LaughCut } from './laughcut.js';
import { CARDS } from './lines.js';
import { Tips } from './tips.js';
import { Prefs } from './prefs.js';
import { Loading, preload, loadScreen } from './loader.js';   // INFRA：载入画面、预下载
import { installWreck } from './wreck.js';   // WRECK
import { toMenu } from './menuback.js';   // 标题卡：Esc 回主菜单
import { preloadCardPics } from './cardpics.js';   // POST5：过场图在载入画面期间下好、解好码

const q = new URLSearchParams(location.search);
if (q.has('mode')) q.set('colorMode', q.get('mode'));
applyViewParams(q);

// ---- 把脚本错误显示出来并发给本地服务器日志（无头截图时看得到） ----
const errBox = document.getElementById('err');
const IS_STATIC = !!window.NAIWA_STATIC;   // INFRA：静态发布包（tools/pack.mjs 在入口页面里写的开关）：没有本机服务器，不发日志、不存对局记录
function plog(obj) { if (IS_STATIC) return; try { fetch('/_log', { method: 'POST', body: JSON.stringify(obj) }).catch(() => {}); } catch (e) { /* 没有服务器时忽略 */ } }
function showErr(msg) { errBox.style.display = 'block'; errBox.textContent += msg + '\n'; plog({ type: 'error', msg, url: location.search }); }
addEventListener('error', (e) => showErr('脚本错误：' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
for (const lv of ['error', 'warn']) {   // three.js 的着色器编译错误走 console.error，也收集起来
  const orig = console[lv].bind(console);
  console[lv] = (...a) => { orig(...a); plog({ type: 'console.' + lv, msg: a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 4000) }); if (lv === 'error') { errBox.style.display = 'block'; errBox.textContent += String(a[0]).slice(0, 300) + '\n'; } };
}
addEventListener('unhandledrejection', (e) => showErr('脚本错误（Promise）：' + (e.reason && e.reason.stack || e.reason)));

// 种子：seed=数字 强制；带测试参数时用固定的 level.seed（旧哈希可对照）；正常玩时从 level.seeds 里随机挑，再来一次换一个
const TEST_KEYS = ['bot', 'walk', 'ff', 't', 'atz', 'simframes', 'bench', 'drive', 'scene', 'card', 'say', 'laughat', 'press'];
const isTest = TEST_KEYS.some((k) => q.has(k)) || q.has('pic');
const loadUI = loadScreen(document.getElementById('loading'), !isTest && !q.has('replay') && q.get('autostart') !== '1');   // INFRA：载入画面（带测试参数、回放、autostart 时不显示：截图和快进照旧，一打开就在跑的局不被盖住）
window.__loading = loadUI;
// 回放：先取记录（种子和按键都在里面）。取不到就当普通一局，并在画面上说明
let replayRec = null;
if (q.has('replay')) {
  try { const r = await fetch('runs/' + encodeURIComponent(q.get('replay')) + '.json'); if (r.ok) replayRec = await r.json(); } catch (e) { /* 下面统一提示 */ }
  if (replayRec) Track.useRules(replayRec);   // AI2：旧存局（没记规则版本的）按旧的车流行为重放
  if (!replayRec) showErr('找不到这一局的记录：' + q.get('replay'));
}
// F1：关卡框架（levels.js）：URL level=N 进第 N 段（默认第 1 段）；回放按记录里的 demo.level。
// 先看哪几段的文件在（probe），再载入这一段的 level / story / world 三个文件，把这一段的文字写进公共表（applyPack）、色调写进 VIEW（applyTone）。
// 都要在建 Game / View / Hud / Story / Tips 之前。
const known = await probe();
const wantN = replayRec ? levelOfRecord(replayRec.demo && replayRec.demo.level) : parseInt(q.get('level') || '1', 10) || 1;
let loaded = known[wantN] && known[wantN].level ? await loadLevel(wantN, known) : null;
const notMade = loaded ? null : wantN;
if (!loaded) loaded = await loadLevel(1, known);
const level = loaded.level, pack = loaded.pack;
applyTone(level, q);
applyPack(pack, level);
// INFRA：线上没有对局记录：卡片上的提示里去掉「看回放」「所有对局」这几个入口
if (IS_STATIC) (function strip(o) { for (const k of Object.keys(o || {})) { if (k === 'hint' && typeof o[k] === 'string') o[k] = o[k].replace(/　*(V 看这一局的回放|L 所有对局|L 看以前的对局)/g, ''); else if (o[k] && typeof o[k] === 'object') strip(o[k]); } })(CARDS);
if (notMade !== null && entryOf(notMade)) CARDS.title = Object.assign({}, CARDS.title, { hint: '第 ' + notMade + ' 段还没做完，先开第 1 段。　' + CARDS.title.hint });
const pickSeeds = !replayRec && !q.has('seed') && !isTest && level.seeds && level.seeds.length;
function pickSeed(prev) { const L = level.seeds.filter((s) => s !== prev); return L[Math.floor(Math.random() * L.length)]; }
let seed = replayRec ? replayRec.seed : q.has('seed') ? parseInt(q.get('seed'), 10) : pickSeeds ? pickSeed(null) : level.seed;
const bot = replayRec ? replayRec.playerBot || null : q.get('bot') || null;
// D9b：记在浏览器里的选择（prefs.js）：带测试参数时默认不读不写（加 store=1 才用），回放不用
const prefs = new Prefs(!replayRec && (!isTest || q.get('store') === '1'));
if (q.get('tips') === 'reset') prefs.clearTips();
// D9b：标题上「T：从转折点开始（跳过前段）」：开到过转折点的人才有；URL 里写了 start= 时以 URL 为准、不显示这一行
const skipOpt = () => ({ shown: !!level.turnStart && !replayRec && !q.has('start') && prefs.reached(), on: prefs.skip() });
// D8：start=turn 从转折点开局（跳过新手教学段，倒计时一开车就数）；回放时按记录里的 demo.atTurn
const startAtTurn = () => (replayRec ? !!(replayRec.demo && replayRec.demo.atTurn) : q.get('start') === 'turn' || (skipOpt().shown && skipOpt().on));
const game = new Game({ level, seed, bot, atTurn: startAtTurn() });
const canvas = document.getElementById('view');
const view = new View(canvas, level);
document.body.classList.add('tone-' + ((level.entry && level.entry.tone) || 'dusk'));   // L2：卡片背后的底色按段取（index.html，只有 night 变）
const hud = new Hud(document.getElementById('hud'), level);
hud.storyCards = true;   // 标题、到达、被带走的画面由剧情层的卡片接管
window.__hud = hud;   // FIXGOOSE：截图时间线工具（tools\geese_timeline.mjs）在页面外逐帧推进，要调 hud.update
if (q.get('hud') === '0') document.getElementById('hud').style.display = 'none';
window.__game = game; window.__view = view; window.__events = Events;   // 方便在控制台里看

game.start(true);
view.setGame(game.G);
const story = new (pack.Story || Story)(game, document.getElementById('overlay'), document.getElementById('story'), level);   // F1：这一段可以有自己的 Story 子类
// 网页标题按段取（原来除了第 3、6 段都一直是「送机场」）；测试时后面会被 'ready …' 盖掉，不影响工具
{ const me = entryOf(level.n); if (me) document.title = '逍遥蛙外 · ' + segName(me) /* FIX9 */; }
// F1：段和段连起来：结算卡上「继续：第 N+1 段」（下一段的文件在时）；开到终点就记下下一段开到过了；标题上能选开到过的段（开到过第 2 段以后才有这一行）
{
  const nx = entryOf(level.n + 1);
  story.nextLevel = nx && known[nx.n] && known[nx.n].level ? { n: nx.n, title: nx.title, name: segName(nx) /* FIX9 */ } : null;
  const reached = prefs.storyReached();
  story.levelMenu = !replayRec && reached >= 2 ? LEVELS.filter((e) => !e.epilogue || e.n <= reached) /* FIX9：尾声通关第 8 段后才列出来 */.map((e) => ({ n: e.n, title: e.title, st: !(known[e.n] && known[e.n].level) ? 'todo' : e.n <= reached ? 'open' : 'locked', cur: e.n === level.n })) : null;
}
Events.on('state', (e) => { if (e.to === 'arrived' && !replayRec && level.n < LEVELS.length) prefs.setStoryReached(level.n + 1); });
Events.on('state', (e) => { if (e.to === 'arrived' && !replayRec && !(level.entry && level.entry.epilogue) /* INTEG：尾声不进违章记录，不然再开第 8 段会念「第 9 段　尾声」 */) prefs.setVio(level.n, story.vioRecord()); });   // FIX8：第 8 段的罚单念前面各段真实的违章
story.vioPast = () => prefs.vioAll();   // FIX8
story.onRestart = () => newRun(false);
story.skipOpt = skipOpt; story.render(true);   // 标题卡在 Story 建好时已经画过一次（那时还没有 skipOpt）
window.__story = story;
// D9b：第一次不跳过地开到转折点：记下来（之后标题上才出现「从转折点开始」）
Events.on('prologueEnd', (e) => { if (!e.skipped && !replayRec) prefs.setReached(); });
// ---- 说明框（D9a，tips.js / tipsconfig.js）：画在 HUD 里（hud.update 调 tips.render），放慢在下面的帧循环里 ----
const tips = new Tips(document.getElementById('hud'), game, view);
hud.tips = tips; story.tips = tips; window.__tips = tips;
tips.slowOK = q.get('slow') === '1' || (!replayRec && !['walk', 'ff', 't', 'atz', 'simframes', 'bench'].some((k) => q.has(k)));
// D9b：tips=0 全部不出；后半程的说明框（tipsconfig.js 标了 once）每个浏览器只出一次（prefs 记看过的 id；tips=reset 清掉记录）。现在 TIPS_CFG.oncePerBrowser 关着：重玩照样出
tips.off = q.get('tips') === '0' || level.story === false;   // D10a：第一关的说明框，第二关不出
tips.prefs = prefs; tips.reset();
if (pack.attach) pack.attach(story, game, tips);   // F1：这一段挂在事件 / 模拟步上的触发（第 4 段分支的写法）
// ---- D9b：叠加在画面上的界面（HUD、说明框、气泡、卡片）按窗口大小等比放大：以 1280×720 为 1 倍，min(宽/1280, 高/720)，限在 [1, UI_MAX] ----
// 做法：CSS 变量 --ui（index.html：#hud / #story 是按 1/--ui 大小排版再 scale 回来的「虚拟画布」，气泡从左下角 scale）。
// 跟着 3D 投影走的东西（说明框的警车标记）在 tips.render 里除以 tips.ui；气泡尾巴的 --tail 也除以它。
const UI_MAX = 2.5;
let uiScale = 1;
function applyUiScale() {
  uiScale = Math.max(1, Math.min(UI_MAX, Math.min(innerWidth / 1280, innerHeight / 720)));
  document.documentElement.style.setProperty('--ui', String(+uiScale.toFixed(4)));
  tips.ui = uiScale;
}
applyUiScale();
addEventListener('resize', applyUiScale);
// ---- 声音（D4）：只观察；第一次按键才建 AudioContext ----
const sound = new Sound(game, story, { disabled: q.get('audio') === '0' });
const picsReady = level.story === false ? null : preloadCardPics(level.id);   // POST5
if (loadUI.busy && !sound.disabled) preload(sound.musicFiles());   // INFRA：音乐要等第一次按键才能解码，字节先下好（进度算进载入画面）
window.__sound = sound;
hud.sound = sound; sound.onKeysChanged = () => hud.keys(); hud.keys();
// ---- 奶蛙大笑（D7，laughcut.js 的 LaughCut，只用它的公开接口）：开局就载入，载入完才交给剧情层；载入失败 / 没有造型就不放 ----
// 声音走 sound 的 sfxBus（→ master：M 静音管得到；暂停时 sound 挂起同一个上下文）。audio=0 或声音整个关掉时不出声。
let laugh = null;
if (q.get('laugh') !== '0' && level.story !== false) {   // D10a：第二关这一轮没有结尾卡，不建大笑
  try {
    const noAudio = q.get('audio') === '0' || sound.disabled;
    laugh = new (pack.LaughCut || LaughCut)(document.getElementById('laugh'), {   // FIX8：一段可以换自己的大笑镜头（第 8 段是两个人）
      colorMode: VIEW.colorMode,
      audio: noAudio ? false : () => { sound.unlock(); return sound.ctx ? { ctx: sound.ctx, dest: sound.sfxBus } : null; },
    });
  } catch (e) { console.warn('大笑兼用卡建不起来，结尾不放：' + (e && e.message)); laugh = null; }
}
const laughReady = laugh ? laugh.load().then((info) => { story.laugh = laugh; return info; }, (e) => { console.warn('大笑兼用卡载入失败，结尾不放：' + (e && e.message)); return null; }) : Promise.resolve(null);
window.__laugh = laugh;
// F1：这一段自己的脚本司机（PACK.makeDriver(game, 名字) 返回每步函数；返回 null 就用公共的 testdrive.js）
if (q.has('drive')) game.preStep.push((pack.makeDriver && pack.makeDriver(game, q.get('drive'))) || makeDriver(game, q.get('drive'), parseFloat(q.get('wait') || '4'), parseFloat(q.get('hold') || '0')));
// ---- 驾驶座小窗（D3）：#cockpit 里的第二个 3D 视图，挂在 view.frame / view.finish 后面，所有快进、测帧路径自动带上 ----
const cockpit = q.get('cockpit') === '0' ? null : new Cockpit(story.dlg.cockpit);
window.__cockpit = cockpit;
if (cockpit && level.world && level.world.cockpit) level.world.cockpit(cockpit);   // FIX5：这一段往驾驶座小窗里加东西（第 5 段后座的家长和孩子）
if (cockpit) {
  if (q.has('look')) cockpit.forceLook = q.get('look');
  cockpit.bindMood(story.mood);
  const vFrame = view.frame.bind(view), vFinish = view.finish.bind(view);
  view.frame = (G, dt) => { vFrame(G, dt); cockpit.frame(G, dt); };
  view.finish = () => { vFinish(); cockpit.finish(); };
  // 气泡尾巴对准路通的头
  // D9b：气泡整体按 --ui 放大（从左下角），尾巴的位置是屏幕像素，要除回去
  const aimTail = () => { const x = cockpit.lutongHeadX(); if (x != null) story.dlg.el.style.setProperty('--tail', Math.round((x - 6) / uiScale) + 'px'); };
  cockpit.onResize = aimTail; addEventListener('resize', () => { cockpit.resize(); aimTail(); });
}
// ---- 手感效果层（D5）：#fx 画布，挂在 view.frame 后面；只读模拟。fx=0 关掉；开关和参数在 fxconfig.js ----
if (q.get('fx') === '0') FX.on = false;
const fx = new Fx(document.getElementById('fx'), view, game);
window.__fx = fx;
{ const vFrame2 = view.frame.bind(view); view.frame = (G, dt) => { vFrame2(G, dt); fx.frame(G); }; }
if (q.has('cpsolo')) document.body.classList.add('cpsolo');
if (q.has('dbg')) { view.ink.debug = +q.get('dbg'); view.ink.syncUniforms(); }   // 调试视图：1 分区，2 颜色编号

// 撞车：镜头抖一下
Events.on('crash', () => view.shake(0.45, 0.45));
{ let at = -9; game.observers.push((G) => { const p = G.cars[0]; if (p.graze >= G.t - 0.05 && Math.abs(G.t - at) > 0.35 && !(p.slide > 0)) { at = G.t; view.shake(0.22, 0.22); } else if (p.touch >= G.t - 0.05 && Math.abs(G.t - at) > 0.35 && !(p.slide > 0)) { at = G.t; view.shake(0.12, 0.18); } }); }   // AI2：轻剐蹭：镜头轻抖一下，不扣车况、不算撞车
Events.on('chase', () => view.shake(0.15, 0.25));

installWreck({ game, story, view, hud, sound, level });   // WRECK：架子再撞一次就散的警告和演出（只有写了 wreckFrame 的段）
let paused = false;
function newRun(hold) { saveRun(false); if (pickSeeds) game.opts.seed = seed = pickSeed(seed); game.opts.atTurn = startAtTurn(); game.start(hold); view.setGame(game.G); fx.reset(); tips.reset(); story.newRun(); sound.newRun(); paused = false; }

// ---- 对局记录：每一局结束、中途重开或关页面时存到 demo\runs\（serve.js 写盘）。回放不存；带测试参数时要加 record=1 ----
const recordRuns = !IS_STATIC && !replayRec && q.get('record') !== '0' && (!isTest || q.get('record') === '1');   // INFRA：静态发布包不存
let savedId = null, saveState = '';
function runRecord() {
  const r = Track.rec(), G = game.G;
  if (!r || !G) return null;
  return Object.assign({}, r, {
    endTick: r.endTick != null ? r.endTick : G.tick,
    demo: {
      level: recordName(level), deadline: level.deadline, trackLen: CONFIG.trackLen, colorMode: VIEW.colorMode, end: game.endInfo,
      atTurn: !!game.atTurn, turnT: game.turnT, beats: game.beats ? game.beats.log : null,
      inters: G.W.inters.map((it) => Math.round(it.z)),
      lines: story.dlg.log.map((l) => ({ t: l.t, who: l.who, text: l.text })),
      tickets: story.tickets.map((k) => ({ t: +k.t.toFixed(2), what: k.what, pts: k.pts })),
    },
  });
}
function saveRun(beacon) {
  if (!recordRuns) return;
  const r = runRecord();
  if (!r || r.runId === savedId) return;
  if (!r.finished && game.G.tick < 180) return;   // 没开出去的不存
  const body = JSON.stringify(r);
  savedId = r.runId;
  if (beacon && navigator.sendBeacon) { navigator.sendBeacon('/_runs/save', new Blob([body], { type: 'application/json' })); return; }
  saveState = 'saving';
  fetch('/_runs/save', { method: 'POST', body }).then((x) => { saveState = x.ok ? 'saved' : 'failed'; }, () => { saveState = 'failed'; }).then(() => { window.__saved = saveState; });
}
Events.on('state', (e) => { if (e.to === 'arrived' || e.to === 'arrested') saveRun(false); });
addEventListener('pagehide', () => saveRun(true));

// ---- 回放：同一个种子，按记录里的模拟步序号把当时的按键喂回去；键盘不能开车 ----
let replay = null;
// F1-fix：回放时路上的卡片（story.phase = 'mid'）自动翻：每张停这么多真实秒（按回放倍速缩短）。卡片期间规则停着、按键按模拟步序号喂回去，
// 所以停多久不影响结果。大笑（phase = 'laugh'）本来就自己放完，不用管
const REPLAY_MID_SEC = 2.5;
const replayBar = document.createElement('div');
replayBar.style.cssText = 'position:absolute;left:50%;bottom:14px;transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;z-index:50;display:none;padding:4px 14px;background:#f2c62e;border:3px solid #111;box-shadow:4px 4px 0 #111;font-weight:700;font-size:15px;white-space:nowrap;';
document.body.appendChild(replayBar);
function replayText() {
  if (!replay) return;
  let s = '回放 ' + new Date(replayRec.startedAt).toLocaleString('zh-CN', { hour12: false }) + '　';
  if (replay.done) s += replay.partial ? '结束：这一局当时开到这里就重开了' : replay.ok ? '结束：和当时的结果一致' : replay.status === 'old' ? '结束：旧版规则的存局，不保证能逐步重放' : '结束：和当时的结果对不上（规则或关卡之后改过）';
  else s += (paused ? '已暂停' : '速度 ×' + replay.speed) + (replay.stale ? '　这是旧版规则的存局，不保证能逐步重放' : '');
  replayBar.textContent = s + '　｜　' + (replay.done ? '' : '空格 暂停　F 变速　') + 'Esc 退出';
  replayBar.style.display = 'block';
}
if (replayRec) {
  window.__replay = replay = { inputs: replayRec.inputs || [] /* L3：实时回放的自检读它 */, idx: 0, speed: 1, done: false, ok: null, partial: false, status: null, stale: Track.isOld(replayRec) };
  game.preStep.push((G) => {
    while (replay.idx < replay.inputs.length && replay.inputs[replay.idx][0] <= G.tick && !(G.cd > 0 && /^[LRM]$/.test(replay.inputs[replay.idx][1])) /* FIX8：第 0 步按的换道要等倒计时归零再喂，不然被丢掉 */) game.input(replay.inputs[replay.idx++][1]);
    if (!replayRec.finished && !replay.done && G.tick >= replayRec.endTick) { replay.done = true; replay.partial = true; paused = true; replayText(); }
  });
  Events.on('state', (e) => {
    if (e.to !== 'arrived' && e.to !== 'arrested') return;
    replay.done = true;
    replay.ok = !replayRec.summary || JSON.stringify(Track.digest(game.G)) === JSON.stringify(replayRec.summary);
    replay.status = Track.verdict(replayRec, replay.ok);   // AI2：ok 一致 / old 旧版规则对不上（不算错误）/ bad 同版规则对不上
    replayText();
  });
  story.onRestart = () => { location.href = 'runs.html'; };
  replayText();
}

// ---- 键盘（和原型 ui.js 同一套键位） ----
const KEYMAP = { a: 'L', arrowleft: 'L', d: 'R', arrowright: 'R', w: 'G', arrowup: 'G', s: 'B', arrowdown: 'B' };
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (loadUI.busy) return;   // INFRA：载入画面还盖着的时候不收按键
  if (['shift', 'control', 'alt', 'meta', 'capslock', 'tab', 'f5', 'f11', 'f12'].includes(k)) return;
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  sound.unlock();                       // 第一次按键：开声音（浏览器自动播放规则）
  // 结算卡上的「N 继续：下一段」要排在声音键前面：N 同时是关音乐的键，原来在这里就被吃掉，按了没反应
  if (k === 'n' && !e.repeat && !replay && !game.running() && story.phase === 'result' && story.nextLevel && game.state === 'arrived') { location.href = '?level=' + story.nextLevel.n; return; }
  if (sound.key(k)) return;             // M 静音 / N 关音乐
  if (k === 'c') { view.cycleMode(); return; }
  if (replay) {                         // 回放：只有暂停、变速、退出；结尾的卡片照常翻
    if (k === 'escape') { location.href = 'runs.html'; return; }
    if (replay.done && replay.partial) return;
    if (k === 'f' && !replay.done) { replay.speed = replay.speed >= 4 ? 1 : replay.speed * 2; replayText(); return; }
    if (game.running()) { if (k === ' ' || k === 'p') { paused = !paused; replayText(); } return; }
    story.key(k); return;
  }
  // 不在开车时：V 看刚才这一局的回放，L 看所有对局
  if (!game.running() && !e.repeat) {
    if (k === 'v' && savedId && (story.phase === 'result' || story.phase === 'arrested')) { location.href = '?replay=' + encodeURIComponent(savedId); return; }
    if (k === 'l' && !IS_STATIC && ['title', 'result', 'arrested'].includes(story.phase)) { location.href = 'runs.html'; return; }   // INFRA：静态发布包没有对局列表
    // F1：N 继续下一段（结算卡）；数字键选段（标题卡，开到过的段）
    if (k === 'n' && story.phase === 'result' && story.nextLevel && game.state === 'arrived') { location.href = '?level=' + story.nextLevel.n; return; }
    if (k === 'escape' && story.phase === 'title') { e.preventDefault(); toMenu(); return; }   // 标题卡：Esc 回主菜单（不拦默认动作的话，Esc 是浏览器的「停止载入」，会把刚发起的跳转掐掉）
    if (/^[1-9]$/.test(k) && story.phase === 'title' && story.levelMenu) { const m = story.levelMenu.find((x) => x.n === +k); if (m && m.st === 'open' && !m.cur) location.href = '?level=' + k; return; }
  }
  // D9b：T 切换「从转折点开始（跳过前段）」：标题、结算卡、失败卡上（开到过转折点才有）。标题上切换时马上按新的选择重新建这一局
  if (k === 't' && !e.repeat && skipOpt().shown && ['title', 'result', 'arrested'].includes(story.phase)) {
    prefs.setSkip(!prefs.skip());
    if (story.phase === 'title') newRun(true); else story.render(true);
    return;
  }
  if (story.key(k)) return;
  if (game.state === 'title') { game.go(); return; }
  if (k === 'r') { newRun(false); return; }
  if (k === 'p' || k === 'escape') { if (game.running()) paused = !paused; return; }
  const m = KEYMAP[k];
  if ((m === 'L' || m === 'R') && game.turnReady()) { game.input('T1'); return; }   // FIX6：第 6 段桥后面，按住转向键掉头
  if (m === 'L' && !e.repeat) game.input('L');
  else if (m === 'R' && !e.repeat) game.input('R');
  else if (m === 'G') game.input('G1');
  else if (m === 'B') game.input('B1');
  else if (k === 'b' && !e.repeat) game.input('M');
  else if (k === 'h' && !e.repeat) game.input('H');   // FIX9 / FIXGOOSE：喇叭
});
addEventListener('keyup', (e) => {
  if (replay) return;
  const m = KEYMAP[e.key.toLowerCase()];
  if (m === 'L' || m === 'R') game.input('T0');   // FIX6
  if (m === 'G') game.input('G0'); else if (m === 'B') game.input('B0');
});
addEventListener('blur', () => { if (replay) return; game.input('T0'); game.input('G0'); game.input('B0'); });
// ---- INFRA：帧时间高了自动降超采样（只动画面，规则和哈希不受影响）。FIXUI：判法搬到 autoss.js，和多人共用（2 → 1.5 → 1）----
// URL：ss=数字 固定超采样（不自动降）；autoss=0 关掉；autoss=1 带测试参数时也开（验收工具用）。回放不开。
const autoSS = createAutoSS({
  on: !q.has('ss') && q.get('autoss') !== '0' && !replayRec && (!isTest || q.get('autoss') === '1'),
  driving: () => game.running() && !paused && story.phase === 'play',
  resize: () => view.resize(), simT: () => game.G.t,
  onFrame: (d) => Track.frame(d),   // 存局里的帧数据（perf.frames / sumMs / worstMs / over50）原来没人记，一直是 0
});
window.__autoSS = autoSS;
const perfFrame = autoSS.frame;
addEventListener('resize', autoSS.onResize);   // 在下面那个重画的监听之前：它用恢复后的档位重建画布
// 改尺寸会清空画布：马上重画一帧（暂停时帧循环不跑；无头截图启动时也会收到一次 resize）
let picRedraw = null;   // pic= 模式：改尺寸时用卡片图片的机位重画（不回到追尾镜头）
// D9b：HUD 也重画一次（界面缩放变了；跟投影走的警车标记要按新的画面尺寸重算——无头截图时窗口在 ready 之后才变到 --window-size）
addEventListener('resize', () => { if (picRedraw) { picRedraw(); return; } view.resize(); if (game.G) { view.frame(game.G, 0); view.finish(); hud.update(game.snapshot()); } });

// ---- 帧循环 ----
let last = performance.now(), frameMs = 0, frameSum = 0, frameN = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  // D7：放奶蛙大笑的时候只走它：规则、剧情、驾驶画面、小窗、HUD 都停住不画（整屏盖住）；声音那边静掉电台
  if (story.phase === 'laugh') {
    const d = paused ? 0 : dt;
    if (laugh) { if (laugh.paused !== paused) laugh.pause(paused); if (laugh.playing) laugh.frame(d); }
    story.laughTick(d);
    sound.frame(d, paused);
    return;
  }
  // D9a：说明框的放慢 = 这一帧少推进几步模拟（scale < 1）；每一步的规则、输入按第几步记录都不变，所以哈希和回放不受影响
  const sc = paused ? 1 : tips.scale(dt);
  // F1-fix：回放里键盘翻不了路上的卡片（空格是暂停），到时间替玩家翻一张；走 story.key，各段自己的 mid 写法也认
  // 'stop' = 第 2 段念罚单的卡；story.flipReady()（可以没有）返回 false = 还没到能翻的时候（念完以后才开始数）
  if (replay && ['mid', 'stop'].includes(story.phase)) { if (!paused && !(story.flipReady && !story.flipReady())) { replay.midT = (replay.midT || 0) + dt * replay.speed; if (replay.midT >= REPLAY_MID_SEC) { replay.midT = 0; story.key(' '); } } }
  else if (replay) replay.midT = 0;
  if (!paused && !story.midHold) for (let i = 0, n = replay ? replay.speed : 1; i < n; i++) { game.advance(dt * sc); if (story.midHold) break; }   // L2：这一批里停下来念罚单就不再往下走　// F1：midHold = 路上的大笑 / 卡片，规则停住
  const t0 = performance.now();
  story.frame(paused ? 0 : dt);
  view.frame(game.G, paused ? 0 : dt * sc);
  hud.update(game.snapshot());
  sound.frame(paused ? 0 : dt, paused);
  const ms = performance.now() - t0; frameMs = frameMs * 0.95 + ms * 0.05; frameSum += ms; frameN++;
}
function frame(now) { const a = performance.now(); tick(now); perfFrame(now); /* INFRA：帧时间统计、自动降超采样 */ if (RT) rtMeasure(now, performance.now() - a); requestAnimationFrame(frame); }
// D5：rt=秒（配合 autostart=1 和机器人）：真实时间跑（requestAnimationFrame，不快进），模拟到第 5~15 秒和最后 10 秒各量一段：
// 帧间隔、每帧 CPU 时间（tick 里的剧情 + 画面提交 + HUD + 声音）、JS 堆；跑到 rt 秒或这一局结束时发结果。用来查慢慢变慢 / 漏内存。
const RT = q.has('rt') ? parseFloat(q.get('rt')) : 0;
const rtS = { a: { n: 0, dt: 0, cpu: 0, max: 0 }, b: { n: 0, dt: 0, cpu: 0, max: 0 }, last: 0, w0: performance.now(), done: false };
function rtMeasure(now, cpu) {
  const G = game.G, t = G ? G.t : 0, dt = rtS.last ? now - rtS.last : 0; rtS.last = now;
  if (rtS.done || !dt) return;
  const end = RT - 10, seg = t >= 5 && t < 15 ? rtS.a : t >= end && t < RT ? rtS.b : null;
  if (seg) { seg.n++; seg.dt += dt; seg.cpu += cpu; seg.max = Math.max(seg.max, dt); if (seg === rtS.a && seg.n === 1) rtS.heapA = performance.memory ? performance.memory.usedJSHeapSize : 0; }
  if (t >= RT || !game.running()) {
    rtS.done = true;
    const f = (s) => ({ frames: s.n, dtAvgMs: +(s.dt / Math.max(1, s.n)).toFixed(2), dtMaxMs: +s.max.toFixed(1), cpuAvgMs: +(s.cpu / Math.max(1, s.n)).toFixed(2) });
    ready({ rt: { simSec: +t.toFixed(1), wallSec: +((performance.now() - rtS.w0) / 1000).toFixed(1), start: f(rtS.a), end: f(rtS.b),
      heapStartMB: +((rtS.heapA || 0) / 1048576).toFixed(1), heapEndMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null } });
  }
}

function digest() {
  const s = Drive.buildRecord(game.G); delete s.time;
  const txt = JSON.stringify(s); let h = 2166136261;
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
function result(extra) {
  const p = game.G.cars[0];
  return Object.assign({ type: 'result', level: level.id, toll: game.G.cars[0].tollRes || null, fei: game.G.fei ? { n: game.G.fei.n, fin: game.G.fei.fin, log: game.G.fei.log.map((x) => x.t + ' ' + x.what + x.n) } : null, seed, bot, state: game.state, t: +game.G.t.toFixed(2), finishT: p.finishT, z: Math.round(p.z), license: p.license, unlicensed: p.unlicensed, crashes: p.crashes, caught: p.caught, tails: p.tailN, reds: p.redCount, digest: digest(), events: Events.recent(400).filter((e) => e.src === 'rule').length, phase: story.phase, mood: story.mood.current, replay: replay ? { id: replayRec.runId, used: replay.idx, of: replay.inputs.length, ok: replay.ok, stale: replay.stale } : null, saved: savedId, lines: story.dlg.log.map((l) => l.t + ' ' + l.who + '：' + l.text), tickets: story.tickets.map((k) => k.t.toFixed(1) + ' ' + k.what + ' ' + k.pts), radio: sound.log.map((r) => r.t + ' ' + r.what + ' ' + r.from + '→' + r.to + ' ' + (r.why || '')), sfx: sound.sfxLog, audioCtx: sound.ctx ? sound.ctx.state : 'none', fx: Object.assign({}, fx.stats), score: Object.assign(story.scoreVars(), { navEst: story.score.navEst, endTime: game.endInfo ? game.endInfo.time : null, turnT: game.turnT, atTurn: !!game.atTurn, log: story.score.log || [] }), uiScale, vp: innerWidth + 'x' + innerHeight, feedN: document.querySelector('.hud-feed') ? document.querySelector('.hud-feed').children.length : -1, prefs: { on: prefs.on, reached: prefs.reached(), skip: prefs.skip(), tipsSeen: [...prefs.tipsSeen()] }, tips: tips.log.map((x) => x.t + ' ' + x.id + ' ' + x.why), slowFrames: tips.slowN || 0, hudFeed: hud.feedLog.slice(), dlgQueue: story.dlg.queue.map((x) => x.text + ' @' + x.asked.toFixed(2) + ' keep ' + x.keep + ' prio ' + x.prio), laugh: laugh ? { ready: !!story.laugh, plays: story.laughLog, duration: +(laugh.duration || 0).toFixed(2), fellBack: laugh.info ? laugh.info.fellBack : null, rhythm: laugh.info ? laugh.info.rhythmSource : null, placeholder: laugh.info ? laugh.info.placeholder : null } : 'off', cockpit: cockpit ? Object.fromEntries(Object.entries(cockpit.stats).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])) : 'off' }, extra);
}
function ready(extra) {
  view.finish();
  if (q.has('probe')) {   // 调试：读画面中心和顶部的像素
    const gl = view.ink.r.getContext(), px = new Uint8Array(4), px2 = new Uint8Array(4);
    gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.readPixels(canvas.width >> 1, canvas.height - 5, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px2);
    extra = Object.assign({ probe: [...px], probeTop: [...px2], cw: canvas.width, ch: canvas.height, dbw: gl.drawingBufferWidth, calls: view.ink.r.info.render.calls, tris: view.ink.r.info.render.triangles }, extra);
  }
  window.__ready = true;
  document.title = 'ready ' + game.state + ' t=' + game.G.t.toFixed(1);
  plog(result(extra));
}

// ---- 卡片图片（D5）：pic=arrive|back|pull|tomorrow，配合 ff=end / t=（见 tools/make_pics.ps1）----
// 换一个比追尾镜头好看的机位，只画 3D 画面（没有 HUD、气泡、效果层），画完 ready。镜头位置相对玩家车（米）：
const PIC_CAMS = {
  arrive: { from: [-5.5, 3.2, -11], at: [1.2, 1.4, 9] },   // 落客区：车左后方偏低，航站楼在后面
  back:   { from: [2.6, 1.5, 13], at: [-0.3, 1.0, 0] },    // 从航站楼门口往回看：车头、天窗里的蛙头
  pull:   { from: [-4.2, 1.3, 8.5], at: [0.2, 0.9, 0] },   // 路上：车左前方低机位
};
async function shootPic(id) {
  document.body.classList.add('pic');
  VIEW.clipOn = false;
  if (/^(seg[36]_|top7|lights7|couplet8)/.test(id)) { const m = await import('./artpics.js'); picRedraw = await m.shootArt(id, { view, game, q }); ready({ pic: id }); paused = true; return; }   // ART
  if (id === 'tomorrow') {   // 驾驶座两人近景：路通说话、奶蛙看前面
    document.body.classList.add('picfull');
    if (!cockpit) return;
    cockpit.forceLook = q.get('look') || 'talk'; cockpit.showLook(cockpit.forceLook, false);
    cockpit.camera.fov = 23; cockpit.camera.position.set(0, 0.86, 1.5); cockpit.camera.lookAt(0, 0.76, 0);
    cockpit.w = 0; cockpit.resize(); cockpit.camera.updateProjectionMatrix();
    cockpit.frame(game.G, 0); cockpit.finish();
    ready({ pic: id }); paused = true; return;
  }
  const c = PIC_CAMS[id] || PIC_CAMS.arrive;
  picRedraw = () => {
  view.resize(); view.frame(game.G, 0);
  const pose = view.pose, cam = view.camera;
  cam.position.set(pose.x + c.from[0], c.from[1], -(pose.z + c.from[2]));
  cam.lookAt(pose.x + c.at[0], c.at[1], -(pose.z + c.at[2]));
  view.world.update(game.G, pose.z + c.from[2] - 20, pose);
  view.ink.render(view.world.scene, cam); view.finish();
  };
  picRedraw();
  ready({ pic: id }); paused = true;
}

// ---- 测试钩子 ----
async function hooks() {
  const tSec = q.has('t') ? parseFloat(q.get('t')) : null;
  const ffEnd = q.get('ff') === 'end', walk = q.get('walk') === '1', bench = parseInt(q.get('bench') || '0', 10);
  const simFrames = parseInt(q.get('simframes') || '0', 10);
  if (level.world && level.world.loaded) await level.world.loaded();   // FIX9 / FIXGOOSE：路上、路边的人也载入完再开始（截图里要有人）
  if (cockpit) await cockpit.loaded.catch(() => {});   // 模型载入完再开始（截图里要有人）。INFRA：载入最终失败时 loader.js 已经提示过玩家并发了警告，这里不再把英文报错贴到画面上，游戏照常能开
  if (simFrames) {
    // 走真实的帧循环和键盘路径（无头时 requestAnimationFrame 几乎不触发）：标题卡、开场卡各按一次空格 → 按住 W → 每 2 秒按一下 A / D
    const key = (type, k) => dispatchEvent(new KeyboardEvent(type, { key: k }));
    key('keydown', ' '); key('keydown', ' ');   // 标题卡 → 开场卡 → 出发
    let now = performance.now(); last = now;
    // D5：查慢慢变慢 / 漏内存：开头和结尾各 300 帧量每帧墙钟时间（含等 GPU 画完），以及 JS 堆大小
    const heap = () => (performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
    const leak = { heapStart: null, heapEnd: null, msStart: 0, msEnd: 0, wallSec: 0 };
    const w0 = performance.now();
    for (let i = 0; i < simFrames; i++) {
      if ((story.phase === 'mid' || story.phase === 'stop') && !replay && i % 40 === 0) key('keydown', ' ');   // F1：路上的卡片（第 3 段路的尽头那种）翻过去
      if (i === 200) key('keydown', 'w');
      if (i > 200 && i % 120 === 0) key('keydown', (i / 120) % 2 ? 'a' : 'd');
      const meas = (i >= 300 && i < 600) || i >= simFrames - 300, f0 = performance.now();
      now += 1000 / 60; tick(now);
      if (meas) { view.finish(); const ms = performance.now() - f0; if (i < 600) leak.msStart += ms / 300; else leak.msEnd += ms / 300; }
      if (i === 300) leak.heapStart = heap();
      if (i % 300 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    leak.heapEnd = heap(); leak.wallSec = +((performance.now() - w0) / 1000).toFixed(1);
    leak.msStart = +leak.msStart.toFixed(2); leak.msEnd = +leak.msEnd.toFixed(2);
    key('keyup', 'w');
    // cards=1：结束后继续走帧循环，每 40 帧按一次空格，把结尾卡一张张翻到结算卡（检查整条流程）
    const phases = [story.phase];
    if (q.get('cards') === '1') {
      for (let i = 0; i < 2400 && story.phase !== 'result' && story.phase !== 'arrested'; i++) {
        if (i % 40 === 39 && story.phase !== 'play') key('keydown', ' ');
        now += 1000 / 60; tick(now);
        if (phases[phases.length - 1] !== story.phase + ':' + story.cardIdx) phases.push(story.phase + ':' + story.cardIdx);
      }
    }
    ready({ simFrames, phases, leak, frameMsAvg: +(frameSum / Math.max(1, frameN)).toFixed(2) });
    return;
  }
  if (q.get('scene') === 'booth' && story.boothCard) {   // L2：快进到停在亭前、手电照满三秒，翻到第 card 张（1 / 2）
    game.go();
    while (game.running() && !story.talked) game.stepOnce();
    if (story.talked) story.boothCard(+(q.get('card') || 1) - 1);
    view.frame(game.G, 0); view.frame(game.G, 0); hud.update(game.snapshot());
    ready({ scene: 'booth', t: game.G.t, talked: story.talked }); paused = true; return;
  }
  if (q.get('scene') === 'stop' && story.openStop) {   // L2：快进到终点前拦停，停在念完罚单的卡（laughat=秒：停在大笑的那一秒）
    game.go(); await laughReady;
    while (game.running() && !(story.fin && story.fin.read)) { game.stepOnce(); if (Events.recent(5).some((e) => e.kind === 'finalstop')) story.openStop(true); }
    story.frame(0); view.frame(game.G, 0); view.frame(game.G, 0); hud.update(game.snapshot());
    if (story.phase === 'stop') { if (q.has('lines')) { for (let i = 0; i < 2000 && story.fin.k < +q.get('lines'); i++) story.stepStop(0.01); } else story.stepStop(q.has('sec') ? +q.get('sec') : 99); }   // lines=N：念到第 N 条
    if (q.has('laughat') && laugh) { story.laughHold = true; story.playStopLaugh(); laugh.seek(+q.get('laughat')); }
    ready({ scene: 'stop', list: story.fin && story.fin.list }); paused = true; return;
  }
  if (q.get('scene') === 'opening') {   // 开场卡截图
    story.key(' '); story.frame(0); view.frame(game.G, 0); view.frame(game.G, 0); hud.update(game.snapshot());
    ready({ scene: 'opening' }); paused = true; return;
  }
  const atZ = q.has('atz') ? parseFloat(q.get('atz')) : null;   // D6：atz=米 快进到玩家车开到这个位置（沿路米数），截沿路的图用
  if (tSec === null && atZ === null && !ffEnd && !walk && !bench) {
    if (q.get('autostart') === '1' || replay) game.go();
    // D9b：press=t,space,…：载入后按这几个键（测「跳过前段」那一行用，配合 store=1 和单独的浏览器配置目录）
    if (q.has('press')) {
      for (const k of q.get('press').split(',')) dispatchEvent(new KeyboardEvent('keydown', { key: k === 'space' ? ' ' : k }));
      ready({ press: q.get('press'), atTurn: !!game.atTurn, storyPhase: story.phase, gameState: game.state, z: Math.round(game.G.cars[0].z), skipOpt: skipOpt() });
    }
    requestAnimationFrame(frame);
    return;
  }
  game.go();
  if (walk) {
    let n = 0;
    while (game.running()) {
      game.stepOnce();
      if (++n % 20 === 0) { story.frame(0); view.frame(game.G, 1 / 3); hud.update(game.snapshot()); }
      if (n % 600 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    view.arriveClock = 10;
  } else if (ffEnd) { game.fastForward(Infinity); view.arriveClock = 10; }
  else if (tSec !== null) game.fastForward(tSec);
  else if (atZ !== null) { let g = 0; while (game.running() && game.G.cars[0].z < atZ && g++ < 60 * (CONFIG.tCap + 10)) game.stepOnce(); }
  if (q.has('pic')) { await shootPic(q.get('pic')); return; }
  if (q.has('say')) story.dlg.say({ who: { laofei: '老费', nav: '导航' }[q.get('who')] || '路通', text: q.get('say'), prio: 9, dur: 30 });
  if (game.state === 'arrested') story.showArrested();
  else if (game.state === 'arrived' && q.has('laughat')) {
    // D7：大笑在游戏里的样子：翻到标了 laugh 的那张卡（开始放），然后停在 laughat 秒
    await laughReady;
    const li = CARDS.ending.findIndex((c) => c.laugh);
    story.laughHold = true;
    story.showEnding(li);
    if (laugh && story.laugh) laugh.seek(parseFloat(q.get('laughat')));
    ready({ laughat: +q.get('laughat'), phase: story.phase, laughInfo: laugh ? laugh.info : null }); paused = true; return;
  }
  else if (game.state === 'arrived' && q.has('card')) {
    const cv = q.get('card'), E = CARDS.ending;
    const ci = /^\d+$/.test(cv) ? parseInt(cv, 10) - 1 : cv === 'result' ? E.length : E.findIndex((c) => c.id === cv);
    story.showEnding(ci < 0 ? 0 : ci, { noLaugh: true });
  }
  story.frame(0);
  view.frame(game.G, 0); view.frame(game.G, 0);
  hud.update(game.snapshot());
  let extra = {};
  if (bench) {
    if (q.has('bw') && q.has('bh')) view.resize(+q.get('bw'), +q.get('bh'));   // 指定测帧时间的画布尺寸（无头窗口一开始比 --window-size 小）
    view.frame(game.G, 0); view.finish();
    const t0 = performance.now();
    for (let i = 0; i < bench; i++) { view.frame(game.G, 0); view.finish(); }
    const ms = (performance.now() - t0) / bench;
    const t1 = performance.now();
    for (let i = 0; i < bench; i++) { view.world.update(game.G, view.camZ, view.playerPose(game.G, 0)); }
    const msCpu = (performance.now() - t1) / bench;
    let cpMs = null;
    if (cockpit && cockpit.w) {   // 小窗单独画的时间
      const t2 = performance.now();
      for (let i = 0; i < bench; i++) { cockpit.frame(game.G, 0); cockpit.finish(); }
      cpMs = +((performance.now() - t2) / bench).toFixed(2);
    }
    extra = { cockpitMs: cpMs, cockpitSize: cockpit ? cockpit.w + 'x' + cockpit.h : 'off', benchMs: +ms.toFixed(2), worldUpdateMs: +msCpu.toFixed(3), size: canvas.width + 'x' + canvas.height, ss: VIEW.ss };
    const b = document.getElementById('bench'); b.style.display = 'block';
    b.textContent = `每帧 ${ms.toFixed(2)} 毫秒（${canvas.width}×${canvas.height}，超采样 ${VIEW.ss}，${bench} 帧平均；其中场景更新 ${msCpu.toFixed(3)} 毫秒）`;
  }
  ready(extra);
  if (q.get('play') === '1') { paused = false; requestAnimationFrame(frame); }
  else paused = true;
}
hooks().catch((e) => showErr('测试钩子出错：' + (e.stack || e)));
// INFRA：驾驶座模型、大笑造型、预下载的音乐都有结果了（成功或最终失败）才收起载入画面
// FIXUI：模型都好了以后，音乐最多再等 3 秒；慢网上不再为了约 10 MB 的音乐一直挡着不让玩（音乐在后面接着下，下完自己响）
Promise.allSettled([cockpit ? cockpit.loaded : null, laughReady, picsReady /* POST5 */]).then(() => Promise.race([Loading.whenIdle(), new Promise((r) => setTimeout(r, 3000))])).then(() => loadUI.done());
