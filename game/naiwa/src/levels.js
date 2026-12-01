// 剧情模式的关卡框架（F1）：八段的登记表、按段载入、把一段的文字写进公共表、时间段色调、存局里的关卡名。
// 说明（给做各段的人）：demo/notes/framework.md。
//
// 一段 = 最多三个文件（都在 demo/src/，文件名写在下面的 LEVELS 里）：
//   level<N>.js  关卡（必须有）：export const LEVEL<N> = { id: 'level<N>', title, deadline, seed, seeds, config: {...}, ... }
//   story<N>.js  这一段的文字和触发（可以没有）：export const PACK = { barks, honest, nav, cards, tips, ... }（字段见 applyPack）
//   world<N>.js  这一段的景物（可以没有）：export const WORLD = { build, update, player, ... }（字段见 world.js / view.js 里标 F1 的地方）
// 文件还不存在的段：标题画面上显示「未完成」，选不了，不报错。
//
// 只用浏览器和 Node 都有的东西（Node 的核对工具 dlgorder.mjs 也用 loadLevel），不引 three.js。
import { BARKS, HONEST, SECTION_NAV, CARDS, DEADLINE_TEXT, SPEAKERS, TUTORIAL, FLIGHT } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { STORY } from './storyconfig.js';
import { VIEW, addColors } from './viewconfig.js';
import { exists, loadFailed, LOAD } from './loader.js';   // INFRA：探文件、载入模块失败时重试和提示

// 时间段色调：覆盖 viewconfig.js 的 VIEW 里同名的键（URL 里写了同名参数的以 URL 为准）。关卡自己的 level.view 再盖在上面。
export const TONES = {
  dusk:      {},                                                              // 黄昏：viewconfig.js 的默认值（第 1 段的样子，不变）
  night:     {},                                                              // 夜里（第 2、8 段）：夜色是下一轮的事，现在和黄昏一样
  dawn:      { colorMode: 'own', skyOwn: '#f4dcc0', lightAz: 50, lightEl: 24 }, // 清晨（第 3 段分支的值）：暖色天空、低太阳
  morning:   { colorMode: 'own' },                                            // 上午（第 4 段分支：本色）
  afternoon: { colorMode: 'own' },                                            // 下午（第 5 段：本色）
  day:       { colorMode: 'own' },                                            // 白天（第 6 段：本色）
};

// 登记表（段落表 v0.2）。level / story / world：文件名；没有的写 null
export const LEVELS = [
  { n: 1, title: '送机场', when: '黄昏', tone: 'dusk',      level: 'level1.js', story: 'story1.js', world: null },
  { n: 2, title: '盯上',   when: '夜里', tone: 'night',     level: 'level2.js', story: 'story2.js', world: 'world2.js' },
  { n: 3, title: '断头路', when: '清晨', tone: 'dawn',      level: 'level3.js', story: 'story3.js', world: 'world3.js' },
  { n: 4, title: '大雾',   when: '上午', tone: 'morning',   level: 'level4.js', story: 'story4.js', world: 'world4.js' },
  { n: 5, title: '开道',   when: '下午', tone: 'afternoon', level: 'level5.js', story: 'story5.js', world: 'world5.js' },
  { n: 6, title: '回头',   when: '白天', tone: 'day',       level: 'level6.js', story: 'story6.js', world: 'world6.js' },
  { n: 7, title: '拆车',   when: '黄昏', tone: 'dusk',      level: 'level7.js', story: 'story7.js', world: 'world7.js' },
  { n: 8, title: '村口',   when: '夜里', tone: 'night',     level: 'level8.js', story: 'story8.js', world: 'world8.js' },
  { n: 9, title: '尾声',   when: '清晨', tone: 'dawn',      level: 'level9.js', story: 'story9.js', world: 'world9.js', epilogue: true },   // FIX9
];
// FIX9：尾声不在「第 N 段」的编号里：标题、网页标题、「继续」、选段都用这个名字
export const segName = (e) => (e.epilogue ? e.title : `第 ${e.n} 段　${e.title}`);
export const entryOf = (n) => LEVELS.find((e) => e.n === n) || null;

// 浏览器里：哪几段的文件在（只 fetch，不执行）。返回 { n: { level, story, world } }，没有的是 false
export async function probe() {
  const base = new URL('./', import.meta.url), out = {};
  // INFRA：「文件确实不存在（404）」和「取不到（网络抖动、请求被掐）」分开：后者重试，重试完还不行在画面上告诉玩家（loader.js 的 exists），不再悄悄当成没有
  const has = async (f) => (f ? exists(new URL(f, base).href) : false);
  await Promise.all(LEVELS.map(async (e) => { out[e.n] = { level: await has(e.level), story: await has(e.story), world: await has(e.world) }; }));
  return out;
}

const missing = (err) => !!err && (err.code === 'ERR_MODULE_NOT_FOUND' || (err instanceof TypeError && /fetch|import|module/i.test(String(err.message))));
async function tryImport(f, known) {
  if (!f || known === false) return null;
  // INFRA：probe 说文件在（known === true）却 import 不到 = 网络问题，不是没做：换个地址重试几次（失败过的模块地址浏览器可能记着），
  // 最后还不行在画面上告诉玩家（然后照旧返回 null，游戏不至于整个起不来）。Node 里和没 probe 过的照旧：取不到就当没有。
  for (let i = 0; ; i++) {
    try { return await import('./' + f + (i ? '?retry=' + i : '')); }
    catch (err) {
      if (!missing(err)) throw err;
      if (known !== true) return null;
      if (i >= LOAD.retryDelays.length) { loadFailed('./' + f, err.message); return null; }
      await new Promise((r) => setTimeout(r, LOAD.retryDelays[i]));
    }
  }
}
// 从模块里取东西：先找框架的名字（LEVEL / PACK / WORLD），再找分支里已经写成的名字（LEVEL3、Story3、applyLines3、WORLD7、World3……）
const isWorldClass = (c) => { for (let p = c && c.prototype; p; p = Object.getPrototypeOf(p)) if (p.constructor && p.constructor.name === 'World' && p !== c.prototype) return true; return false; };
function packOf(M, n) {
  if (!M) return {};
  if (M.PACK) return M.PACK;
  // 兼容：分支里现在的写法（继承 Story 的类、改公共表的函数、attach）
  const P = {};
  const cls = M['Story' + n]; if (cls) P.Story = cls;
  const ap = M['applyLines' + n] || M.applyPack; if (ap) P.apply = ap;
  if (M.attach) P.attach = M.attach;
  const md = M['makeDriver' + n]; if (md) P.makeDriver = md;   // story<N>.js 里 export { makeDriver3 } from './testdrive3.js' 这种
  return P;
}
function worldOf(M, n) {
  if (!M) return null;
  if (M.WORLD) return M.WORLD;
  if (M['WORLD' + n]) return M['WORLD' + n];
  const c = M['World' + n];
  if (c && isWorldClass(c)) return { World: c };
  return null;
}

// 载入第 n 段：返回 { entry, level, pack, world }。level 上会挂 n、entry、pack、world（story.js / world.js / hud.js 读）
// known：probe() 的结果（浏览器里先 probe，避免去载入不存在的文件）；Node 里不传
export async function loadLevel(n, known) {
  const entry = entryOf(n);
  if (!entry) throw new Error('登记表里没有第 ' + n + ' 段');
  const k = known ? known[n] : {};
  const LM = await tryImport(entry.level, k.level);
  const level = LM && (LM['LEVEL' + n] || LM.LEVEL);
  if (!level) return null;
  const SM = await tryImport(entry.story, k.story), WM = await tryImport(entry.world, k.world);
  const pack = packOf(SM, n), world = worldOf(WM, n);
  level.n = n; level.entry = entry; level.pack = pack; level.world = world;
  if (world && world.colors) addColors(world.colors);
  return { entry, level, pack, world };
}

// 把一段的文字写进公共表（lines.js / tipsconfig.js / storyconfig.js 导出的对象）。要在建 HUD / Story / Tips 之前调。
// PACK 的字段（都可以不写）：
//   barks        { 触发名: { who?, lines: [...] } }       合并进 BARKS（没写的触发用公共的）
//   honest       [[第一拍, 第二拍], ...]                  停下来的真话（换掉整张表）
//   nav          ['导航：……', ...]                        进每一段时导航那句（下标 = 后半程第几段）
//   cards        { title, opening, arrested, ending, result, board, slip, next }   title / opening / arrested / result 合并进公共的，其余换掉
//   tips         [说明框, ...]（tipsconfig.js 的格式）    这一段的说明框，排在公共的前面
//   keepTips     ['jam', 'unlic', ...]                    公共说明框留哪几条（不写 = 全留；[] = 一条不留）
//   deadlineText { label, missed, dest, arriveEarly, arriveLate }   HUD 倒计时一栏和到达那条消息
//   speakers     { lutong, nav, laofei }                  说话人的名字（例如第 4 段路上的交警不是老费）
//   tutorial     { 键: 句子 }                             教学段的话（只有第 1 段）
//   story        { cooldown: {...}, crawlSegs, ... }      覆盖 storyconfig.js 的 STORY（cooldown 合并）
//   apply(level) 还要改别的就写在这里（分支里 applyLines3 / applyPack 这种）
// 下面这些不在这里用，story.js / main.js 读：Story（继承 story.js 的 Story 的类）、attach(story, game, tips)、
//   startSay、onEvent、observe、honestAt、roadLaugh、newRun（见 story.js 开头）
export function applyPack(pack, level) {
  const P = pack || {}, e = level.entry || { n: level.n || 1, title: level.title };
  if (P.barks) Object.assign(BARKS, P.barks);
  if (P.honest) HONEST.splice(0, HONEST.length, ...P.honest);
  if (P.nav) SECTION_NAV.splice(0, SECTION_NAV.length, ...P.nav);
  if (P.speakers) Object.assign(SPEAKERS, P.speakers);
  if (P.deadlineText) Object.assign(DEADLINE_TEXT, P.deadlineText);
  if (P.tutorial) Object.assign(TUTORIAL, P.tutorial);
  if (P.flight) Object.assign(FLIGHT, P.flight);
  if (P.cards) for (const k of Object.keys(P.cards)) {
    const v = P.cards[k];
    CARDS[k] = ['title', 'opening', 'arrested', 'result'].includes(k) && v && typeof v === 'object' ? Object.assign({}, CARDS[k], v) : v;
  }
  if (P.story) for (const k of Object.keys(P.story)) STORY[k] = k === 'cooldown' ? Object.assign({}, STORY.cooldown, P.story.cooldown) : P.story[k];
  if (P.tips || P.keepTips) {
    const common = TIPS.slice(), keep = P.keepTips;
    TIPS.splice(0, TIPS.length, ...(P.tips || []), ...common.filter((t) => !keep || keep.includes(t.id)));
  }
  if (P.apply) P.apply(level);
  if (!CARDS.title.title) CARDS.title = Object.assign({}, CARDS.title, { title: segName(e) });
  if (!CARDS.result.title) CARDS.result = Object.assign({}, CARDS.result, { title: e.epilogue ? '完' : `第 ${e.n} 段　完` });
}

// 时间段色调 + 关卡自己的 level.view（以及分支里的 level.colorMode）写进 VIEW。q：URL 参数（写了的键不覆盖）
export function applyTone(level, q) {
  const e = level.entry || {}, T = Object.assign({}, TONES[e.tone] || {});
  if (level.colorMode) T.colorMode = level.colorMode;
  Object.assign(T, level.view || {});
  for (const k of Object.keys(T)) if (!(q && q.has(k))) VIEW[k] = T[k];
}

// 存局里的关卡名：第 1 段照旧写 'airport'（旧存局能对上），别的段写 level.id（'level2'……）
export const recordName = (level) => (level.n === 1 ? 'airport' : level.id);
export function levelOfRecord(name) {
  if (!name || name === 'airport') return 1;
  const m = /^level(\d+)$/.exec(name);
  return m ? +m[1] : 1;
}
