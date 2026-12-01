// 关卡定义：剧情第 1 段「送机场」（新手教学关）。
// D8：前面加一段没有倒计时的「小区路」（新手教学，约一分钟、660 米），四件事一件一件出现：
//   ① 双实线后面一辆慢车（其实是并排的两辆，同向两条道都堵死）：压线超过去没事；跟着不超，10 秒左右它们拐进小区
//   ② 99 秒的红灯：没摄像头、没横向车，闯了没事；等也行（停着路通会说话），等够了会变绿
//   ③ 有摄像头的红灯：到的时候还剩 6~8 秒，停下不吃亏；这一局第一次在有摄像头的路口闯红灯一定被拍
//   ④ 路边明停着一辆警车：一直开得快的人经过时被盯上（开始跟车）
// 开到 660 米是「转折点」：导航说按规矩开会迟到，倒计时从这一刻开始数；后面是 D6 的五段（市区缩短到 700 米、3 个路口）。
// 规则文件（prototypes/_test/src_d4）只加了「关卡可选项」（config.js 末尾有说明，默认没有、没有时规则和以前一样）；
// 开局前在运行时改写全局 CONFIG 的几个值。logic.js 在加载时执行 `var C = CONFIG`，拿的是同一个对象的引用，所以改属性有效。
import { LAWFUL } from './lawful.js';

const P = 660;                         // 转折点（米）：新手教学段的终点 = 市区的起点
const SIDE = [110, 150, 190, 230];     // 小区路右手边的小区门口（慢车从这里拐出去；画面上楼在这里断开、有一小段路面）

export const LEVEL1 = {
  id: 'level1',
  title: '送机场',                 // 关卡名（标题画面显示）
  subtitle: '把人准时送到机场',     // 标题画面副标题
  // 限时（秒，从转折点那一刻算，D8）。按开发者自己那一局（种子 322、旧 3600 米布局、146.8 秒）各段的平均速度
  // 估他开新的后半程要 123.3 秒，× 1.15 ≈ 142。机器人全都赶不上（剧情里本来谁也赶不上）。见 NOTES.md「新手教学前段（D8）」
  wreckFrame: { gap: 3.5 },   // WRECK：架子再撞一次就散；3.5 秒内的连撞并成一次（notes/wreck.md）
  deadline: 142,
  lateGrace: 0,                    // 超时多少秒内还算「勉强赶上」（0 = 不设宽限）
  dropOffLen: 70,                  // 终点线之后画面上落客区和航站楼前道路的长度（米，只影响画面）
  seed: 20261128,                  // 测试用的固定种子：带测试参数（bot / walk / ff / t / simframes / bench / drive …）又没给 seed 时用它
  // 正常玩时每一局从这张表里随机挑一个种子（再来一次换一个）。URL 参数 seed=数字 可强制任何种子。选法见 NOTES.md D8 和 tools/seedscan.mjs
  seeds: [210, 99, 14, 259, 271],

  // 新手教学段（D8）：给 game.js 的节拍跟踪和画面用。各节拍的位置都是固定的（不随种子变）
  prologue: {
    end: P,                        // 转折点：开到这里倒计时开始（game.turnT），发 prologueEnd 事件
    segs: 1,                       // 新手教学段占 C.segs 的前几段（剧情层的进段导航按「后半程第几段」数）
    slow: { ids: ['slowL', 'slowR'], a: 0, b: 250, sideStreets: SIDE },   // ① 慢车（两辆并排）、双实线加粗的那一段
    red99: { inter: 0 },           // ② 第一个路口（没有摄像头）
    redcam: { inter: 1 },          // ③ 第二个路口（有摄像头）
    cop: { z: 590 },               // ④ 明停的警车（C.scriptCops 里第一辆）
  },
  // 从转折点开局（重玩的人跳过教学）：URL 参数 start=turn，或 new Game({ atTurn: true })。倒计时一开车就数
  turnStart: { z: P, lane: 3 },

  // 生成世界时临时把 CONFIG.trackLen 当成这么长（D6 的办法；D8 改用规则的可选项 oncSec，不再需要，null = 不改）
  genLen: null,

  // 每段路画什么景物（只影响画面，和 config.segs 一一对应）：resid 小区路（矮楼、路边停车、行道树）/ city 市区 /
  // xway 快速路（不放楼）/ hill 隧道前后的山脚 / airport 机场路
  scenery: ['resid', 'city', 'xway', 'xway', 'hill', 'airport'],

  // 开局前写进 CONFIG 的值（只列出改动的项；没列出的保持原样）
  config: {
    trackLen: 3860,                // 全程（米），终点 = 机场落客区
    tCap: 700,                     // 一局最长时间（守规矩开：教学段约 3 分钟 + 后半程 4~5 分钟）
    segs: [                        // 限速（米/秒，× 4 = 时速）；slow = 同向慢车的速度
      { name: '小区路',   a: 0,    b: P,    tip: '没有倒计时',               limit: 12.5, slow: 5 },
      { name: '市区',     a: P,    b: 1360, tip: '路口多，红灯拍照，有警察', limit: 15, slow: 11 },
      { name: '快速路',   a: 1360, b: 2410, tip: '限速高，警察会跟车',       limit: 25, slow: 17 },
      { name: '机场高速', a: 2410, b: 3060, tip: '前面堵车',                 limit: 20, slow: 19 },
      { name: '隧道',     a: 3060, b: 3460, tip: '隧道里没有警察',           limit: 18, slow: 17 },
      { name: '机场路',   a: 3460, b: 3860, tip: '最后两个路口',             limit: 15, slow: 14 }
    ],
    slowDensity: [1, 1, 0.85, 0.9, 1.2, 1.1],   // 各段同向慢车的间距倍数（越小车越多），和 segs 一一对应
    onGapMul: [1.3, 1, 0.9, 0.8, 1.3, 1],       // 各段对向车的间距倍数，和 segs 一一对应
    slowStart: P,                  // 随机慢车的出发点从转折点开始（教学段里没有随机慢车）
    slowEndMul: 0.95,              // 随机慢车出发点布置到 trackLen × 这个数
    oncSec: 560,                   // 对向车生成到「trackLen + 车速 × 这么多秒 × 0.8」（原来写死 170 秒，一局 7 分钟时后半程会空）
    // 路口：教学段 2 个（固定位置）、市区 3 个、机场路 2 个（这 5 个再随机抖 ±15 米）
    interZ: [280, 440, 810, 1000, 1190, 3600, 3740],
    interOpt: [
      // ② 99 秒的红灯：开到 258 米（离停止线 22 米）之前灯停在「红灯还剩 99 秒」，258 米开始数（按限速开到停稳时还剩 97 秒左右）；没摄像头、没横向车
      { fixed: true, red: 99, cam: false, cross: false, hold: { z: 258, left: 99 } },
      // ③ 有摄像头的红灯：开到 380 米之前停在「还剩 12 秒」，按限速开到停止线前停稳时还剩 6~7 秒；没横向车
      { fixed: true, red: 25, cam: true, cross: false, hold: { z: 380, left: 12 } },
      null, null, null, null, null
    ],
    firstCamSure: true,            // 这一局第一次在有摄像头的路口闯红灯一定被拍（③ 一定拍到；之后照常 20%）
    // ① 双实线后面并排的两辆慢车（同向两条道都占住，想超只能压线借对向车道）。跟在后面 35 米内累计 10 秒、
    // 或被超过 12 米、或开到 230 米，就在下一个小区门口拐进去（右边那辆先拐，左边那辆晚 4 米）
    scriptTraf: [
      { id: 'slowR', lane: 3, z0: 55, v: 5, color: 3, leave: { near: 35, behind: 10, ahead: 12, maxZ: 230, turns: SIDE, delay: 0, x: 5.6, rate: 2, v: 3 } },
      { id: 'slowL', lane: 2, z0: 55, v: 5, color: 1, leave: { near: 35, behind: 10, ahead: 12, maxZ: 230, turns: SIDE, delay: 4, x: 5.6, rate: 2, v: 3 } }
    ],
    scriptCops: [{ z: 590, cover: 'open' }],   // ④ 路边明停的警车
    noEmerg: [[0, 250]],           // 慢车那一段路边停满了车（没有应急车道可走）
    oncClear: { a: 0, b: 330, t: 45 },   // 开局 45 秒内会开进 0~330 米的对向车都不要（压线超车那一段对向是空的）
    quietTo: P,                    // 教学段里没有故障车，导航不在教学段里播报警察
    playerStart: { lane: 3, z: 0 },      // 玩家起点固定（和种子无关）
    // 警车：市区 2 辆、快速路 2 辆（随机），教学段只有上面那一辆
    copPlan: [
      { a: P,    b: 1360, n: [2, 2], covers: ['open', 'board', 'pier'] },
      { a: 1360, b: 2410, n: [2, 2], covers: ['open', 'board', 'pier'] }
    ],
    copNoZone: [3050, 3475],       // 隧道和出入口不放警车
    tunnel: [3090, 3430],
    jamPlan: [                     // 堵车：a~b 是堵点中心的随机范围，p 是出现的概率
      { a: 2450, b: 2470, p: 1 },
      { a: 2730, b: 2760, p: 1 },
      { a: 3210, b: 3240, p: 0.5 }  // 隧道里
    ],
    jamLen: [120, 150],
    brokenMin: 2, brokenMax: 3,
    track: { ramp: 35, curves: [], hills: [] }   // 不要弯和坡（画面层只画直路）
  }
};

// 把关卡值写进全局 CONFIG（只改属性，不换对象）。返回被改之前的旧值，方便还原。
// D10a：有第二关了：先把以前任何关卡写过的键还原成规则文件里的原值（没有的删掉），再写这一关的，
// 这样第二关不会带着第一关的 interOpt / scriptTraf 之类（只有一关时和以前完全一样）。
const BASE = new Map();
export function applyLevel(CONFIG, level = LEVEL1) {
  for (const [k, v] of BASE) { if (v === undefined) delete CONFIG[k]; else CONFIG[k] = JSON.parse(JSON.stringify(v)); }
  const old = {};
  for (const k of Object.keys(level.config)) {
    if (!BASE.has(k)) BASE.set(k, CONFIG[k] === undefined ? undefined : JSON.parse(JSON.stringify(CONFIG[k])));
    old[k] = CONFIG[k];
    CONFIG[k] = JSON.parse(JSON.stringify(level.config[k]));
  }
  return old;
}

// 建一局：level.genLen 有值时生成世界时临时加长 trackLen（D6 的办法），建完马上改回
export function createLevelGame(CONFIG, level, seed, opts) {
  const len = CONFIG.trackLen;
  if (level.genLen) CONFIG.trackLen = level.genLen;
  try { return Drive.createGame(seed, opts); } finally { CONFIG.trackLen = len; }
}

// 剧情模式没有朋友车：createGame 总是建 4 辆（玩家 + 3 个 AI），这里在第一步之前把 3 辆 AI 标成「不在场」。
// logic.js 对 out 不为空的车：不走、不参与碰撞和警察判断、不算「还在跑」，所以玩家到达后这一局就结束。
export function removeRivals(G) {
  for (let i = 1; i < G.cars.length; i++) {
    const c = G.cars[i];
    if (c.rival) continue;   // L3：关卡指定的对手车（C.rivals）留在场上
    c.out = 'absent'; c.outT = 0; c.z = -9999;
  }
}

// 从转折点开局：把玩家车放到 turnStart，路口 / 摄像头 / 导航播报的指针跳过身后的（不然第一步会把身后的路口当成「刚开过」）
export function placeAtTurn(G, level = LEVEL1) {
  const p = G.cars[0], ts = level.turnStart, W = G.W;
  p.z = ts.z; p.lane = p.laneFrom = p.x = ts.lane; p.laneT = 1;
  while (p.intIdx < W.inters.length && W.inters[p.intIdx].z <= p.z) p.intIdx++;
  while (p.camIdx < W.cams.length && W.cams[p.camIdx].z <= p.z) p.camIdx++;
  while (p.intelIdx < W.intel.length && W.intel[p.intelIdx].z <= p.z) p.intelIdx++;
}

// 守规矩的车（tools/seedscan.mjs --lawful 用脚本司机 drive=waitred 跑出来的）从沿路 z 米处开到终点还要多少秒。
// atTurn = 这一局是从转折点开局的（用另一张表）。表里没有的种子：用表里所有种子的平均。
export function lawfulRemaining(seed, z, atTurn = false) {
  const tabs = LAWFUL.seeds || {}, key = atTurn ? 'turn' : 'full';
  const at = (tb) => {
    const r = tb[key]; if (!r || !r.length) return null;
    const f = Math.max(0, Math.min(r.length - 1, z / LAWFUL.step)), i = Math.floor(f), j = Math.min(r.length - 1, i + 1);
    return r[i] + (r[j] - r[i]) * (f - i);
  };
  if (tabs[seed]) return at(tabs[seed]);
  const all = Object.values(tabs).map(at).filter((v) => v !== null);
  return all.length ? all.reduce((s, v) => s + v, 0) / all.length : null;
}
