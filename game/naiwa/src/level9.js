// 关卡定义：尾声「能开的制作人员表」。第二天一早，开着只剩架子的黄车出村：沿路的字是制作人员表，路边站着这一路遇到过的人。
// 没有压力：不计时（clockFrom 永远到不了）、没有警察、不扣分、撞了没东西可掉。停到招手的人旁边，他上车，完。
// 字写在 credits9.js，人写在 people9.js。
import { SPOTS } from './people9.js';

export const LEVEL9 = {
  id: 'level9',
  title: '尾声',
  subtitle: '第二天一早',
  deadline: 1e6, clockFrom: 1e9, lateGrace: 0, deadlineText: '',   // 不计时
  noLights: true, noCops: true, noLawful: true,
  dropOffLen: 260,
  seed: 1,
  seeds: [1, 2, 3, 4, 5],        // 路是写死的，种子只影响路上那几辆车
  genLen: null,
  view: { camHeight: 5.0, camBack: 10.5, lookAhead: 24 },   // 镜头比别的段低一点近一点：路边的人和字大一些
  scenery: ['village', 'village'],
  config: {
    trackLen: 1500,              // 到不了：1170 米前一定有人上车
    tCap: 100000,
    segs: [
      { name: '村里', a: 0, b: 230, tip: '', limit: 12.5, slow: 5 },
      { name: '乡道', a: 230, b: 1500, tip: '', limit: 12.5, slow: 5 },
    ],
    slowDensity: [0, 0], onGapMul: [1, 1], slowStart: 9000, quietTo: 9000,
    oncClear: { a: -1e6, b: 1e6, t: 1e6 },   // 没有随机的对向车，早上的车都在 rural 里
    interZ: [],
    noEmerg: [[-400, 2000]],     // 路肩让给站着的人
    copPlan: [], copNoZone: [-2, -1],
    tunnel: [-900, -899], jamPlan: [], brokenMin: 0, brokenMax: 0,
    playerStart: { lane: 3, z: 0 },
    rural: [
      { a: 150, b: 560, lane: 0, dir: -1, gap: [150, 190], v: [6, 8], veh: ['trike', 'ebike'], wake: 260, end: null },
      { a: 480, b: 900, lane: 1, dir: -1, gap: [200, 260], v: [5, 7], veh: ['tractor', 'trike'], wake: 260, end: null },
      { a: 300, b: 320, lane: 2, dir: 1, gap: [20, 20], v: [5, 5], veh: ['tractor'], wake: 130, end: 840 },
    ],
    rush: { topMul: 1.3, extra: 1.5, fullSec: 16, tierSec: 4, minV: 3, grace: 3, dropRate: 6, crashKeep: 0.3, dmgSlow: 0.055 },   // 踩死约 16 米/秒：字读得完
    noDmgSlow: true,
    partsDrop: { list: ['bumper', 'door', 'trunk', 'roof', 'shell'], start: 5 },
    freeStop: true,
    pickup: { spots: SPOTS, near: 5.5, v: 0.6, hold: 0.7, board: 5.2, stand: 5 },
    track: { ramp: 35, curves: [], hills: [] },
  },
};
