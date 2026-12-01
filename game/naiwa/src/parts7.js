// 第 7、8 段：会一样一样掉零件的玩家车。画面只看规则里的 p.parts（掉了几样）和 part 事件，不改规则。
// 看规则里的 p.lost（第 8 段没有 lost 的零件名也一样：开局全掉了）：保险杠、后视镜（两只）、车门（两扇）、后备箱盖、引擎盖、刹车片、车顶、外壳（只剩架子，用现成的架子模型）。
// 掉下来的东西在路上滚：位置只由事件的时间、位置、车速算，快进截图时也对得上。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';

const P = -1;
const KEEP = 9;            // 掉下来的东西留多久（秒）
const GRAV = 9.8;

// 做一个零件，几何中心在原点（掉下来时绕自己转）；at = 装在车上时的位置
function pieces(L, W) {
  const T = {}, cw = W * 0.86;
  const add = (name, at, fn) => { const b = new Builder(); fn(b); T[name] = { geo: b.build(), at }; };
  add('bumper', [0, 0.4, L / 2 + 0.06], (b) => { b.box(0, 0, 0, W, 0.2, 0.14, Z.black, COL.black); b.box(0, 0.02, 0.08, 0.5, 0.14, 0.02, Z.trim, COL.plate);
    b.box(0, 0.12, 0, W - 0.06, 0.06, 0.2, Z.metal, COL.metal); b.box(0, 0, -0.1, W - 0.5, 0.12, 0.1, Z.metal, COL.metal);   // 上沿亮条、里面的防撞梁
    for (const s of [-1, 1]) { b.box(s * (W / 2 - 0.06), 0, -0.16, 0.12, 0.2, 0.36, Z.black, COL.black); b.box(s * 0.62, -0.02, 0.08, 0.24, 0.07, 0.03, Z.trim, COL.tailLight); b.box(s * 0.34, 0.05, 0.1, 0.05, 0.05, 0.02, Z.metal, COL.metal); }   // 包角、反光条、牌照螺丝
  });
  for (const s of [-1, 1]) add(s < 0 ? 'doorL' : 'doorR', [s * (W / 2 - 0.03), 0.92, 0.2], (b) => {
    b.box(0, -0.3, 0, 0.08, 0.6, 1.4, Z.paint, P);
    b.box(-s * 0.08, 0.24, 0, 0.06, 0.48, 1.34, Z.glass, COL.glass);
    b.box(s * 0.05, -0.12, 0.45, 0.03, 0.06, 0.2, Z.black, COL.black);
    b.box(-s * 0.08, 0.5, 0, 0.09, 0.07, 1.42, Z.paint, P); for (const z of [-0.68, 0, 0.68]) b.box(-s * 0.08, 0.24, z, 0.09, 0.52, 0.07, Z.paint, P);   // 窗框
    b.box(s * 0.045, -0.42, 0, 0.03, 0.07, 1.36, Z.black, COL.black);                                                        // 防擦条
    /* 后视镜是单独的一样 */
    b.box(-s * 0.06, -0.3, 0, 0.05, 0.46, 1.2, Z.black, COL.black); b.box(-s * 0.1, -0.14, 0.1, 0.07, 0.07, 0.5, Z.trim, COL.trim);   // 内饰板、扶手
    for (const y of [-0.1, -0.45]) b.box(-s * 0.02, y, -0.74, 0.08, 0.1, 0.1, Z.metal, COL.metal);                              // 合页
  });
  for (const s of [-1, 1]) add(s < 0 ? 'mirrorL' : 'mirrorR', [s * (W / 2 + 0.16), 1.06, -0.42], (b) => {   // 后视镜：壳、镜面、支臂、转向灯
    b.box(0, 0, 0, 0.3, 0.2, 0.16, Z.paint, P); b.box(0, 0, 0.085, 0.24, 0.15, 0.02, Z.glass, COL.glass); b.box(0, 0.11, 0, 0.26, 0.03, 0.12, Z.black, COL.black);
    b.box(-s * 0.16, -0.06, -0.02, 0.12, 0.06, 0.08, Z.black, COL.black); b.box(s * 0.1, 0, -0.09, 0.1, 0.06, 0.02, Z.trim, COL.signOrange); b.box(-s * 0.2, -0.1, -0.02, 0.04, 0.14, 0.1, Z.metal, COL.metal);
  });
  add('brake', [W / 2 - 0.02, 0.36, 1.42], (b) => {   // 刹车片：一块钢背 + 摩擦块 + 卡簧
    b.box(0, 0, 0, 0.1, 0.34, 0.5, Z.metal, COL.metal); b.box(0.07, 0, 0, 0.06, 0.28, 0.44, Z.black, COL.black); b.box(0.11, 0, 0, 0.02, 0.28, 0.03, Z.trim, COL.trim);
    for (const z of [-0.22, 0.22]) { b.box(0, 0.2, z, 0.12, 0.08, 0.08, Z.metal, COL.metal); b.box(0, -0.2, z, 0.12, 0.08, 0.08, Z.metal, COL.metal); }
    b.box(0.05, 0.26, 0, 0.05, 0.05, 0.36, Z.trim, COL.signRed);
  });
  add('hood', [0, 0.98, -1.45], (b) => {   // 引擎盖：面、筋线、雨刮喷头、里面的骨架和撑杆、锁扣
    b.box(0, 0, 0, W - 0.08, 0.07, 1.86, Z.paint, P);
    for (const s of [-1, 1]) { b.box(s * 0.46, 0.05, 0, 0.08, 0.04, 1.6, Z.paint, P); b.box(s * 0.3, 0.05, 0.72, 0.08, 0.04, 0.06, Z.black, COL.black); b.box(s * (W / 2 - 0.1), -0.06, 0, 0.06, 0.08, 1.7, Z.metal, COL.metal); b.box(s * 0.55, -0.06, 0.82, 0.1, 0.1, 0.1, Z.metal, COL.metal); }
    b.box(0, -0.06, -0.4, W - 0.3, 0.05, 0.1, Z.metal, COL.metal); b.box(0, -0.06, 0.4, W - 0.3, 0.05, 0.1, Z.metal, COL.metal); b.box(0, -0.06, 0, 0.1, 0.05, 1.5, Z.metal, COL.metal);
    b.box(0.5, -0.1, -0.2, 0.04, 0.04, 0.9, Z.black, COL.black); b.box(0, 0.04, -0.86, 0.5, 0.05, 0.06, Z.trim, COL.trim); b.discZ(0, 0.02, -0.93, 0.07, Z.trim, COL.trim, 10);
  });
  for (const s of [-1, 1]) add(s < 0 ? 'fenderL' : 'fenderR', [s * (W / 2 - 0.02), 0.56, -1.05], (b) => {   // 翼子板（前轮上面那一块）：板、轮眉、侧灯、衬板
    b.box(0, 0, 0, 0.08, 0.5, 1.5, Z.paint, P); b.box(s * 0.02, -0.26, 0, 0.07, 0.08, 1.0, Z.black, COL.black); b.box(s * 0.04, 0.12, -0.5, 0.03, 0.07, 0.16, Z.trim, COL.signOrange); b.box(-s * 0.05, 0, 0, 0.04, 0.4, 1.3, Z.metal, COL.metal); b.box(s * 0.04, 0.2, 0.3, 0.02, 0.05, 0.9, Z.paint, P);
  });
  for (const [k, sx, sz] of [['hubFL', -1, -1], ['hubFR', 1, -1], ['hubRL', -1, 1], ['hubRR', 1, 1]]) add(k, [sx * (W / 2 + 0.02), 0.33, sz * (L / 2 - 0.85)], (b) => {   // 轮毂盖：圆盘、辐条、中心
    b.wheel(0, 0, 0, 0.24, 0.05, Z.trim, COL.trim, 14); for (let i = 0; i < 5; i++) b.box(sx * 0.03, 0.14 * Math.cos(i * 1.257), 0.14 * Math.sin(i * 1.257), 0.02, 0.06, 0.06, Z.black, COL.black); b.box(sx * 0.035, 0, 0, 0.03, 0.09, 0.09, Z.metal, COL.metal);
  });
  add('trunk', [0, 0.98, L / 2 - 0.1], (b) => {
    b.box(0, -0.2, 0, cw, 0.42, 0.08, Z.paint, P);
    b.box(0, 0.24, -0.05, cw - 0.1, 0.46, 0.06, Z.glass, COL.glass);
    for (const s of [-1, 1]) b.box(s * (cw / 2 - 0.14), -0.2, 0.05, 0.28, 0.14, 0.03, Z.trim, COL.tailLight);
    for (const s of [-1, 1]) { b.box(s * (cw / 2 - 0.05), 0.24, -0.03, 0.09, 0.5, 0.1, Z.paint, P); b.box(s * 0.4, 0.46, -0.16, 0.1, 0.07, 0.22, Z.metal, COL.metal); b.box(s * 0.5, -0.1, -0.16, 0.05, 0.6, 0.05, Z.metal, COL.metal); }   // 窗框、合页、撑杆
    b.box(0, 0.5, -0.04, cw, 0.08, 0.14, Z.paint, P); b.box(0, 0.45, 0.04, 0.5, 0.05, 0.04, Z.trim, COL.tailLight);   // 顶沿、高位刹车灯
    b.box(0, -0.16, 0.06, 0.46, 0.07, 0.04, Z.black, COL.black); b.discZ(0, -0.05, 0.065, 0.07, Z.trim, COL.trim, 10); b.box(-0.05, 0.16, 0.0, 0.62, 0.03, 0.04, Z.black, COL.black);   // 把手、车标、雨刮
  });
  add('roof', [0, 1.5, 0.85], (b) => { b.box(0, 0, 0, cw + 0.06, 0.09, 2.75, Z.paint, P);
    for (const s of [-1, 1]) { b.box(s * (cw / 2 - 0.08), 0.1, 0.1, 0.06, 0.06, 2.2, Z.black, COL.black); for (const z of [-0.95, 0.1, 1.1]) b.box(s * (cw / 2 - 0.08), 0.06, z, 0.07, 0.1, 0.12, Z.black, COL.black); }   // 行李架
    for (const s of [-1, 1]) b.box(s * 0.44, 0.06, -0.3, 0.07, 0.05, 0.9, Z.black, COL.black); for (const z of [-0.75, 0.15]) b.box(0, 0.06, z, 0.94, 0.05, 0.07, Z.black, COL.black);   // 天窗框
    b.box(0, -0.06, 0, cw - 0.1, 0.04, 2.6, Z.concrete, COL.wall2); b.box(0, -0.09, -0.6, 0.3, 0.05, 0.2, Z.trim, COL.trim); b.cylY(0.5, 0.04, 1.2, 0.02, 0.5, Z.ink, COL.black, 4);   // 顶棚、顶灯、天线
  });
  add('shell', [0, 0.75, -1.5], (b) => { b.box(0, 0.1, 0, W, 0.1, 1.5, Z.paint, P); b.box(-W / 2, -0.15, 0, 0.08, 0.5, 1.5, Z.paint, P);
    for (const s of [-1, 1]) { b.box(s * 0.45, 0.17, 0, 0.08, 0.05, 1.3, Z.paint, P); b.box(s * (W / 2 - 0.25), -0.05, -0.76, 0.36, 0.16, 0.08, Z.trim, COL.headLight); }   // 机盖筋线、大灯
    b.box(0, -0.06, -0.76, W * 0.46, 0.18, 0.07, Z.black, COL.black); for (let i = -2; i <= 2; i++) b.box(i * 0.15, -0.06, -0.8, 0.03, 0.14, 0.03, Z.trim, COL.trim); b.box(0, 0.16, 0.66, 0.9, 0.04, 0.12, Z.black, COL.black);   // 格栅、进气口
  });
  return T;
}

// 一直留到「外壳」掉之前的车身：车头、底板、门槛、后轮拱、前挡风、柱子、座位、箱子
function coreGeom(L, W) {
  const b = new Builder(), cw = W * 0.86, wx = W / 2 - 0.14, wz = L / 2 - 0.85;
  for (const s of [-1, 1]) b.box(s * (W / 2 - 0.15), 0.62, -1.45, 0.3, 0.62, 1.9, Z.paint, P);   // 车头：两边翼子板 + 车鼻，中间是机舱（引擎盖掉了才看得见）
  b.box(0, 0.56, -2.3, W - 0.6, 0.5, 0.2, Z.paint, P); b.box(0, 0.4, -1.45, W - 0.6, 0.1, 1.7, Z.black, COL.black);
  b.box(0, 0.66, -1.4, 0.8, 0.4, 0.8, Z.metal, COL.metal); for (let i = 0; i < 4; i++) b.box(-0.27 + i * 0.18, 0.89, -1.4, 0.09, 0.08, 0.6, Z.paint, COL.signRed);
  b.box(0.56, 0.62, -0.85, 0.3, 0.3, 0.3, Z.black, COL.black); b.box(0.56, 0.8, -0.85, 0.1, 0.06, 0.08, Z.trim, COL.trim); b.cylY(-0.58, 0.5, -1.9, 0.12, 0.34, Z.concrete, COL.concrete, 8); b.cylY(-0.58, 0.5, -0.95, 0.1, 0.4, Z.trim, COL.signBlue, 8);
  b.box(0, 0.62, -2.12, 1.1, 0.4, 0.06, Z.black, COL.black); b.box(-0.2, 0.82, -0.85, 0.5, 0.06, 0.3, Z.black, COL.black);
  for (const s of [-1, 1]) {
    b.box(s * (W / 2 - 0.16), 0.62, 1.65, 0.32, 0.62, 1.5, Z.paint, P);  // 后翼子板
    b.box(s * (W / 2 - 0.12), 0.38, 0.2, 0.24, 0.14, 1.5, Z.paint, P);   // 门槛
    for (const z of [-0.5, 0.95, L / 2 - 0.16]) b.box(s * (cw / 2 - 0.05), 1.2, z, 0.09, 0.56, 0.09, Z.paint, P);   // 柱子
    b.box(s * (W / 2 - 0.22), 0.8, L / 2, 0.3, 0.14, 0.04, Z.trim, COL.tailLight);
    b.box(s * (W / 2 - 0.25), 0.78, -L / 2 - 0.01, 0.36, 0.14, 0.04, Z.trim, COL.headLight);
    b.box(s * (cw / 2 - 0.02), 1.2, 1.6, 0.05, 0.46, 1.15, Z.glass, COL.glass);   // 后三角窗
    b.box(s * 0.42, 0.66, 0.15, 0.56, 0.3, 0.6, Z.black, COL.black);     // 前排座椅
    b.box(s * 0.42, 1.0, 0.48, 0.54, 0.62, 0.12, Z.black, COL.black);
  }
  for (const s of [-1, 1]) {
    b.box(s * (W / 2 - 0.02), 0.5, 1.58, 0.06, 0.1, 1.0, Z.black, COL.black);   // 后轮拱
    b.box(s * (cw / 2 - 0.12), 1.1, 0.42, 0.03, 0.5, 0.06, Z.ink, COL.black);   // 安全带
    /* 机盖筋线在引擎盖上 */
    b.box(s * (cw / 2 - 0.08), 1.2, -0.52, 0.06, 0.5, 0.08, Z.black, COL.black);
    b.box(s * 0.36, 0.3, L / 2 + 0.04, 0.1, 0.1, 0.16, Z.metal, COL.metal); b.box(s * 0.7, 0.45, L / 2 + 0.01, 0.14, 0.14, 0.06, Z.black, COL.black);   // 尾板上的支架、排气口
  }
  b.box(0, 0.94, -0.5, cw - 0.1, 0.14, 0.4, Z.black, COL.black);                // 仪表台
  b.box(-0.42, 1.06, -0.2, 0.4, 0.05, 0.06, Z.black, COL.black); b.box(-0.42, 0.92, -0.2, 0.4, 0.05, 0.06, Z.black, COL.black); for (const s of [-1, 1]) b.box(-0.42 + s * 0.19, 0.99, -0.2, 0.05, 0.18, 0.06, Z.black, COL.black);   // 方向盘
  b.box(0, 0.6, 0.1, 0.12, 0.36, 0.5, Z.concrete, COL.tunnelWall); b.cylY(0, 0.78, 0.0, 0.03, 0.2, Z.trim, COL.trim, 5); b.box(0.12, 1.36, -0.46, 0.26, 0.08, 0.04, Z.black, COL.black);   // 中控、挡杆、后视镜
  b.box(0.2, 0.62, 2.14, 0.82, 0.05, 0.02, Z.black, COL.black); for (const s of [-1, 1]) b.box(0.2 + s * 0.26, 0.62, 2.14, 0.06, 0.44, 0.03, Z.trim, COL.trim);   // 箱子的绑带
  b.box(0, 0.36, 0.9, W - 0.2, 0.1, 2.9, Z.metal, COL.metal);            // 底板
  b.box(0, 0.45, L / 2 - 0.05, W - 0.1, 0.26, 0.1, Z.metal, COL.metal);  // 尾板（保险杠后面露出来的铁皮）
  b.box(0, 0.6, 1.2, 1.2, 0.3, 0.4, Z.black, COL.black);                 // 后排座
  b.box(0, 1.2, -0.52, cw - 0.15, 0.5, 0.05, Z.glass, COL.glass);        // 前挡风
  b.box(0.2, 0.62, 1.85, 0.8, 0.44, 0.55, Z.concrete, COL.signBlue);     // 路通的箱子
  b.box(0.2, 0.86, 1.85, 0.3, 0.05, 0.08, Z.black, COL.black);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.wheel(sx * wx, 0.33, sz * wz, 0.33, 0.24, Z.black, COL.tyre);
  b.flat(-W / 2 - 0.12, W / 2 + 0.12, -L / 2 + 0.1, L / 2 + 0.15, 0.025, Z.ink, COL.black);
  return b.build();
}
// 一只坐着的：x 座位、y 座面高、zc 前后；glasses = 路通的眼镜（从后面看得到的一道）
function rider(b, x, y, zc, glasses) {
  b.cylY(x, y, zc, 0.31, 0.58, Z.paint, COL.frog, 12);
  for (const e of [-1, 1]) {
    b.cylY(x + e * 0.15, y + 0.55, zc - 0.05, 0.1, 0.12, Z.trim, COL.frogEye, 8);
    b.cylY(x + e * 0.15, y + 0.66, zc - 0.09, 0.045, 0.02, Z.ink, COL.pupil, 6);
  }
  if (glasses) b.box(x, y + 0.5, zc, 0.68, 0.06, 0.2, Z.black, COL.black);
}
function ridersGeom() { const b = new Builder(); rider(b, -0.42, 0.88, 0.15, false); rider(b, 0.42, 0.88, 0.15, true); return b.build(); }
// 只剩架子以后补给副驾的那只（架子模型自己带着司机），和架子后面绑着的箱子
function riderOnFrame(psg) {   // FIX9：psg = false：副驾没人、没有他的箱子（尾声）
  const b = new Builder();
  if (psg) { rider(b, 0.42, 0.9, 0.35, true); b.box(0.2, 0.72, 1.6, 0.8, 0.48, 0.55, Z.concrete, COL.signBlue); }
  if (psg) { for (const s of [-1, 1]) b.box(0.2 + s * 0.26, 0.72, 1.6, 0.07, 0.52, 0.6, Z.trim, COL.trim, 'bottom'); b.box(0.2, 0.99, 1.6, 0.3, 0.05, 0.08, Z.black, COL.black); }   // 箱子的绑带、提手
  // 架子上剩下的东西：发动机、变速箱、传动轴、排气管、油箱、转向柱、电瓶、备胎、牌照
  b.box(0, 0.66, -1.45, 0.8, 0.42, 0.7, Z.metal, COL.metal); b.box(0, 0.9, -1.45, 0.5, 0.1, 0.5, Z.black, COL.black); for (let i = 0; i < 4; i++) b.box(-0.24 + i * 0.16, 0.97, -1.45, 0.07, 0.08, 0.4, Z.paint, COL.signRed);
  b.box(0.58, 0.64, -1.5, 0.28, 0.28, 0.3, Z.black, COL.black); b.box(0, 0.62, -1.95, 1.1, 0.4, 0.08, Z.black, COL.black);
  b.box(0, 0.54, -0.75, 0.36, 0.22, 0.7, Z.concrete, COL.tunnelWall); b.box(0, 0.5, 0.6, 0.1, 0.1, 2.0, Z.black, COL.black); b.box(-0.5, 0.36, 0.8, 0.09, 0.09, 2.4, Z.concrete, COL.concrete); b.box(-0.5, 0.36, 1.7, 0.22, 0.16, 0.6, Z.concrete, COL.concrete);
  b.box(-0.45, 0.62, 1.35, 0.62, 0.26, 0.5, Z.metal, COL.tunnelWall); b.box(-0.42, 0.86, -0.6, 0.06, 0.3, 0.3, Z.metal, COL.metal);
  for (const s of [-1, 1]) { b.box(s * 0.82, 0.36, 1.95, 0.1, 0.4, 0.1, Z.black, COL.black); b.box(s * 0.6, 0.55, 2.1, 0.2, 0.1, 0.05, Z.trim, COL.tailLight); }
  b.box(0, 0.55, 2.1, 0.5, 0.14, 0.03, Z.trim, COL.plate);
  return b.build();
}

const SHOW = { fender: ['fenderL', 'fenderR'], hubcap: ['hubFL', 'hubFR', 'hubRL', 'hubRR'], mirror: ['mirrorL', 'mirrorR'], hood: ['hood'], brake: ['brake'], bumper: ['bumper'], door: ['doorL', 'doorR'], trunk: ['trunk'], roof: ['roof'], shell: ['shell'] };
const ORDER = ['hubcap', 'fender', 'bumper', 'mirror', 'door', 'trunk', 'hood', 'brake', 'roof', 'shell'];

export class Parts7 {
  constructor(world) {
    const C = world.C, g = world.player, f = world.factory;
    this.g = g;
    const T = (this.T = pieces(C.carLen, C.carW)), mat = g.userData.mat;
    const mk = (geo) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); return m; };
    this.core = mk(coreGeom(C.carLen, C.carW));
    this.riders = mk(ridersGeom());
    this.rider2 = mk(riderOnFrame(!(world.level.world && world.level.world.noPsg)));   // FIX9
    // FIX8：只剩架子以后杆子还是黄的（卡片上写的是「黄车」）：公共的架子模型是灰的，这里换一份颜色
    const fg = g.userData.frame.geometry.clone(), zc = fg.getAttribute('zc'); fg.setAttribute('zc', zc.clone());
    for (let i = 0, q = fg.getAttribute('zc'); i < q.count; i++) if (Math.round(q.getX(i)) === Z.metal) q.setXY(i, Z.paint, COL.player);
    g.userData.frame.geometry = fg;
    this.on = {}; this.off = {};   // on 装在车上的；off 路上滚的那一份（世界坐标）
    for (const k in T) {
      const m = mk(T[k].geo); m.position.set(...T[k].at); this.on[k] = m;
      const o = new THREE.Mesh(T[k].geo, f.mat(COL.player)); o.frustumCulled = false; o.visible = false; world.scene.add(o); this.off[k] = o;
    }
  }

  update(world, G) {
    const p = G.cars[0], lost = p.lost || {}, u = this.g.userData, bare = !!lost.shell;   // FIX7：掉的是哪几样看 p.lost，不看个数
    world.factory.setDamage(this.g, 5);   // 现成的模型先处于「只剩架子」，再按需要藏
    u.frame.visible = bare; u.frogLow.visible = bare; this.rider2.visible = bare;
    this.core.visible = !bare; this.riders.visible = !bare && !!lost.roof;
    u.frog.visible = !bare && !lost.roof;
    ORDER.forEach((name) => { for (const k of SHOW[name]) this.on[k].visible = !bare && k !== 'shell' && k !== 'brake' && !lost[name]; });
    u.lamps.forEach((x) => { x.visible = !bare; });
    for (const k in this.off) this.off[k].visible = false;
    for (let j = G.events.length - 1; j >= 0; j--) {   // 最近掉下来的
      const e = G.events[j];
      if (G.t - e.t > KEEP) break;
      if (e.kind === 'part') for (const k of SHOW[e.part] || []) this.place(world, k, e, G.t - e.t, this.hit7(G, e));
    }
  }

  // POST7：被跟着时掉的大件砸在警车车头上，砸中的那一刻 = 规则判「压上」的那一刻（只改画面）。返回 { t0 从哪一刻起往警车飞, T 掉下来多久砸中, z, x 砸在哪 } 或 null（没有警车跟着，照原来的飞）
  hit7(G, e) {
    const D = CONFIG.debris; if (this.hitG !== G) { this.hitG = G; this.hitM = new Map(); }
    const L = this.hitM;
    if (!D || !D.parts.includes(e.part) || e.why === 'top' || (e.part === 'roof' && (CONFIG.pinch || []).some((P) => P.kind === 'bar' && Math.abs(e.z - P.z) < 12))) return null;   // 限高杆刮掉的车顶照原来高高飞走（大笑在那一下）
    const b = G.events.find((q) => q.kind === 'copblock' && q.part === e.part && q.t >= e.t);
    if (b) { const w = L.get(e); return b.t - e.t > 1.5 ? null : { t0: w ? w.t0 : 0, T: Math.max(0.05, b.t - e.t), z: b.z + 2.2, x: e.x }; }
    const t = G.t - e.t, dz = e.z - CONFIG.carLen / 2 - 1.5, ok = (u) => u.tgt === G.cars[0] && (u.st === 'tail' || u.st === 'warn') && Math.abs(u.x - e.x) <= 0.95 && u.z < dz + 15.5 && Math.max(0, dz - u.z) / Math.max(u.v, 1) + t <= 1.5;
    let w = L.get(e);
    if (!w && t < 1.4) { const u = G.cops.find(ok); if (u) L.set(e, w = { u, t0: t < 0.1 ? 0 : t }); }   // 零件掉下来一会儿才跟上来的：从那时的位置接着飞
    return w && ok(w.u) ? { t0: w.t0, T: t + Math.max(0.02, (dz - w.u.z) / Math.max(w.u.v, 1)), z: w.u.z + 2.2, x: w.u.x } : null;
  }

  place(world, k, e, t, hit) {
    const m = this.off[k], at = this.T[k].at, roof = k === 'roof';
    const side = k === 'doorL' || k === 'mirrorL' || k === 'fenderL' || k === 'hubFL' || k === 'hubRL' || k === 'shell' ? -1 : k === 'doorR' || k === 'mirrorR' || k === 'fenderR' || k === 'hubFR' || k === 'hubRR' || k === 'brake' ? 1 : 0.5, still = e.why === 'top' && (e.v || 0) < 1, small = k === 'mirrorL' || k === 'mirrorR' || k === 'brake' || k.startsWith('hub');
    const v = still ? 1.2 : Math.max(4, Math.min(22, e.v || 8)), fz = v * (roof ? 0.75 : 0.5), drag = roof ? 0.5 : 1.3, fx = (roof ? 1.6 : side * 1.8) * (still ? 0.8 : small ? 1.5 : 1);
    let vy = still ? 0.6 : roof ? 8.5 : k === 'hood' ? 6 : small ? 4 : 2.2, vy0 = vy, y0 = at[1], y = 0.12, tt = t, rest = true;
    for (let b = 0; b < 4; b++) {   // 弹几下就躺平
      const land = (vy + Math.sqrt(vy * vy + 2 * GRAV * Math.max(0, y0 - 0.12))) / GRAV;
      if (tt <= land) { y = y0 + vy * tt - 0.5 * GRAV * tt * tt; rest = false; break; }
      tt -= land; vy *= 0.4; y0 = 0.12;
    }
    let hx = 0, hz = 0;
    if (hit) {   // 先一道短弧砸到车头上，再弹起来翻着落地
      const q = Math.max(0, Math.min(1, (t - hit.t0) / Math.max(0.02, hit.T - hit.t0))), dt = t - hit.T, ex = k === 'doorL' || k === 'fenderL' ? -0.5 : k === 'doorR' || k === 'fenderR' ? 0.5 : 0, HY = 0.95;
      const s0 = (1 - Math.exp(-drag * hit.t0)) / drag, y1 = hit.t0 ? Math.max(0.12, at[1] + vy0 * hit.t0 - 0.5 * GRAV * hit.t0 * hit.t0) : at[1];
      const x0 = world.X(e.x) + at[0] + fx * s0, z0 = e.z - at[2] + fz * s0, x1 = world.X(hit.x) + ex;
      if (dt < 0) { hx = x0 + (x1 - x0) * q; hz = z0 + (hit.z - z0) * q; y = y1 + (HY - y1) * q + 4 * 0.35 * q * (1 - q); rest = false; }
      else {
        const s2 = (1 - Math.exp(-1.2 * dt)) / 1.2; let v2 = roof ? 6.5 : 3.4, yy = HY, u = dt; y = 0.12; rest = true;
        for (let b = 0; b < 4; b++) { const land = (v2 + Math.sqrt(v2 * v2 + 2 * GRAV * Math.max(0, yy - 0.12))) / GRAV; if (u <= land) { y = yy + v2 * u - 0.5 * GRAV * u * u; rest = false; break; } u -= land; v2 *= 0.35; yy = 0.12; }
        hx = x1 + (-2.6 + ex * 2) * s2; hz = hit.z + 4.5 * s2;
      }
    }
    const s = (1 - Math.exp(-drag * t)) / drag, spin = (1 - Math.exp(-1.1 * Math.min(t, 3))) / 1.1;
    m.visible = true;
    m.position.set(world.X(e.x) + at[0] + fx * s, Math.max(0.12, y), -(e.z - at[2] + fz * s));
    if (hit) m.position.set(hx, Math.max(0.12, y), -hz);
    m.scale.setScalar(small && !still && t < 1.2 ? 1.6 : 1);   // 小件刚掉的时候画大一点，看得见
    if (k === 'hood') m.rotation.set(rest ? Math.PI : 4.5 * spin, 1.4 * spin, 0);
    else if (small) m.rotation.set(rest ? 0 : 7 * spin, 5 * spin * side, 0);
    else if (roof) m.rotation.set(rest ? -Math.PI : -5.2 * spin, 1.1 * spin, 0);
    else if (k === 'bumper') m.rotation.set(rest ? 0 : 3 * spin, 6 * spin * side, 0);
    else m.rotation.set(0, 2.5 * spin * side, Math.min(Math.PI / 2, 4 * spin) * -side);
  }
}
