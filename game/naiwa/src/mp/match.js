// 多人：建一局、每一步喂按键、出结果。只用规则（全局 CONFIG / Drive），没有剧情层（没有台词、说明框、过场卡片、倒计时卡）。
//
//   const G = createMatch({ seed, seats: ['human', 'human', 'rash', 'sly'] });   // 4 个座位：'human' 真人 / 机器人性格名
//   stepMatch(G, codes);          // codes[座位] = 这一步的按键（encodeKeys 的数字；机器人座位不看）；ctrl = [{ take: 座位, bot }] / [{ give: 座位 }] 先切换再走
//   results(G)                    // 名次表
//
// 关卡：第一关转折点之后的那一段（LEVEL1 + atTurn），4 辆车都放在转折点，前后两排（种子决定谁在前排）。
// MP_LEVEL 在 LEVEL1 的基础上只改了一项：firstCamSure 关掉（那是单人新手教学用的「第一次闯摄像头一定拍到」）。
import { LEVEL1, applyLevel } from '../level1.js';

const C = CONFIG;

export const MP_LEVEL = Object.assign({}, LEVEL1, { id: 'mp1', config: Object.assign({}, LEVEL1.config, { firstCamSure: false }) });

// ---------- 按键编码：一步一个 0~31 的数（和对局记录 inputs 的 G1/G0/B1/B0/L/R/M 等价） ----------
// 位 0 油门按着、位 1 刹车按着、位 2~3 换道（0 不换 / 1 左 L / 2 右 R）、位 4 标记 M（只有 0 号座位的标记会记进 G.marks）
export function encodeKeys(k) { return (k.gas ? 1 : 0) | (k.brake ? 2 : 0) | (k.change < 0 ? 4 : k.change > 0 ? 8 : 0) | (k.mark ? 16 : 0); }
export function decodeKeys(b) { return { gas: !!(b & 1), brake: !!(b & 2), change: (b & 12) === 4 ? -1 : (b & 12) === 8 ? 1 : 0, mark: !!(b & 16) }; }
// 一步的按键写进这辆车的输入：油门 / 刹车是「按着没有」，换道和标记是「这一步按了一下」（和 game.input 一样，没按就不动之前的）
export function applyKeys(c, b) {
  const inp = c.inp; if (!inp) return;
  inp.gas = !!(b & 1); inp.brake = !!(b & 2);
  if ((b & 12) === 4) inp.change = -1; else if ((b & 12) === 8) inp.change = 1;
  if ((b & 16) && c.id === 0) inp.mark = true;
}

export function createMatch({ seed, seats, level = MP_LEVEL, names }) {
  applyLevel(C, level);
  const G = Drive.createGame(seed, { noCountdown: true, seats, names });
  placeGrid(G, level);
  G.mpNames = names || null;   // 接回座位（{ give }）时还原名字用
  // MP4 可选项（关卡对象里给了才有；不给就和以前一模一样）：
  //   level.mpCutoff = 秒：第一名到达后再过这么多秒收车，没到的记「没完成」（c.dnf）
  //   level.mpVio = true：每辆车超速 / 逆行 / 应急车道 / 闯红灯「开始」一次就往 G.events 里记一条 { kind: 'vio', what }（名次表按定下来的事件数）
  if (level.mpCutoff) G.mpCut = level.mpCutoff;
  if (level.mpVio) { G.mpVio = true; for (const c of G.cars) c.mpVb = 0; }
  return G;
}
const VK = ['spd', 'wrong', 'emerg', 'red'];

// 4 辆车放到转折点：前排 z、后排 z − 10，2 / 3 道；谁站哪格由种子洗牌（和 createGame 的起跑格同一个洗法）
function placeGrid(G, level) {
  const z0 = level.turnStart.z, W = G.W, r = Drive.mulberry32(G.seed * 31 + 7);
  const grid = [[3, C.startZ[0]], [2, C.startZ[1]], [3, C.startZ[2]], [2, C.startZ[3]]];
  for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = grid[i]; grid[i] = grid[j]; grid[j] = t; }
  G.cars.forEach((c, i) => {
    c.z = z0 + grid[i][1]; c.lane = c.laneFrom = c.x = grid[i][0]; c.laneT = 1;
    while (c.intIdx < W.inters.length && W.inters[c.intIdx].z <= c.z) c.intIdx++;
    while (c.camIdx < W.cams.length && W.cams[c.camIdx].z <= c.z) c.camIdx++;
    while (c.intelIdx < W.intel.length && W.intel[c.intelIdx].z <= c.z) c.intelIdx++;
  });
}

// 一步：先执行控制（座位改由机器人接管），再把每个真人座位这一步的按键写进去，再走规则的一步
export function stepMatch(G, codes, ctrl) {
  if (ctrl) for (const x of ctrl) {
    if (x.take !== undefined) Drive.setSeat(G, x.take, x.bot || 'sly');
    else if (x.give !== undefined) Drive.setSeat(G, x.give, 'human', G.mpNames ? G.mpNames[x.give] : undefined);   // 重连回来：座位还给真人
  }
  for (const c of G.cars) if (!c.bot && c.inp) applyKeys(c, codes[c.id] | 0);
  Drive.step(G);
  if (G.mpVio) for (const c of G.cars) {   // 存档时 c.mpVb 跟着车一起存 / 还原，G.events 还原时截断：重算不会重复记
    let b = 0; for (let i = 0; i < 4; i++) if (c.viol[VK[i]]) b |= 1 << i;
    const nb = b & ~c.mpVb; c.mpVb = b;
    if (nb) for (let i = 0; i < 4; i++) if (nb & (1 << i)) G.events.push({ t: G.t, car: c.id, name: c.name, kind: 'vio', what: VK[i] });
  }
  if (G.mpCut && !G.over) {
    let f = Infinity; for (const c of G.cars) if (c.finished && c.finishT < f) f = c.finishT;
    if (G.t >= f + G.mpCut) { for (const c of G.cars) if (!c.out && !c.finished) c.dnf = true; G.over = true; }
  }
}
// 第一名到达后收车还剩几秒（没开这个选项 / 还没人到是 null）
export function cutoffLeft(G) {
  if (!G.mpCut) return null;
  let f = Infinity; for (const c of G.cars) if (c.finished && c.finishT < f) f = c.finishT;
  return f === Infinity ? null : Math.max(0, f + G.mpCut - G.t);
}

export function humanSeats(G) { return G.cars.filter((c) => !c.bot).map((c) => c.id); }

// 名次：到终点的按先后；还在路上的（超时未完）其次；被带走的排在最后（晚出局的在前）。和 Drive.order 一样
export function results(G) {
  return Drive.order(G).map((c, i) => ({
    seat: c.id, name: c.name, place: i + 1, state: c.finished ? 'finish' : c.out ? c.out : c.dnf ? 'dnf' : 'racing',
    time: c.finished ? +c.finishT.toFixed(2) : c.outT !== null ? +c.outT.toFixed(2) : null,
    license: c.license, caught: c.caught, crashes: c.crashes, bot: c.bot ? c.bot.P.name : null,
  }));
}
