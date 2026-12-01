// 关卡定义：剧情第 8 段「村口」（全篇结尾）。夜里，村道。四拍：
// 一 村道：村口的杆（6 米，蹭着拖拉机过去）→ 压线超过它们 → 后视镜里的老费（只是画面）→ 鹅群（212 米）
// 二 全村唯一的红灯（停车线 270 米，99 秒，四面没车）：闯 = 老费从草垛后面出来；等 = 他开过来并排等，绿灯以后照样拦
// 三 离家门口 100 米（400 米）最后一次被拦：念罚单、飞机、手机、大笑（story8.js）
// 四 自己把车开进 500 米右边的院门，停稳方向盘掉。倒计时数到第三拍停稳为止
// 开的就是第 7 段剩下的那个架子（partsDrop.start = 5）。
const SIDE = [150, 190];
const LEAVE = (delay) => ({ near: 35, behind: 14, ahead: 12, maxZ: 185, turns: SIDE, delay, x: 5.6, rate: 2, v: 3 });
const DEADLINE = 56;

export const LEVEL8 = {
  id: 'level8',
  title: '村口',
  subtitle: '离家门口一百米',
  deadline: DEADLINE,              // 到被拦停稳为止；算法见 notes/seg8.md
  deadlineText: '赶不上了',
  acceptDriver: 'obey',            // 有 toll 的段验收工具默认用 lawful（第 2 段的司机），这里没有人查，用 obey
  lateGrace: 0,
  dropOffLen: 94,
  seed: 20261128,
  seeds: [1, 2, 3, 4, 5],          // 路是写死的，种子只影响对面来车和说哪一句
  genLen: null,
  // 夜色：只盖驾驶画面自己的渲染器（和第 2 段一样，view.js 的 VIEW.driveInk），小窗和大笑不变
  view: { driveInk: { params: { skyDusk: '#232a4d', duskTint: '#27305a', duskMix: 0.58, duskDesat: 0.5 },
    keep: ['player', 'frog', 'frogEye', 'tunnelLamp', 'headLight', 'tailLight', 'signRed'] } },
  scenery: ['village', 'village'],
  config: {
    trackLen: 516,                 // 院子里停车的位置（院门 500）
    tCap: 400,
    segs: [
      { name: '村道', a: 0,   b: 300, tip: '双实线，前面两辆慢车', limit: 10, slow: 5 },
      { name: '村口', a: 300, b: 516, tip: '快到家了',               limit: 10, slow: 5 }
    ],
    slowDensity: [1, 1],
    pullMax: 60, copBusyMax: 90, copStopTimeout: 30,   // 最后一拦要演完
    onGapMul: [1, 1],
    slowStart: 9000,               // 没有随机慢车
    oncSec: 300,
    onSpeeds: [9, 8],
    oncClear: { a: -60, b: 290, t: 60 },   // 到红灯之前对面没车（「没车。」）
    interZ: [270],
    interOpt: [{ fixed: true, red: 99, cam: false, cross: false, hold: { z: 246, left: 99, mul: 3.5 } }],
    scriptTraf: [],                // 两辆慢车排在杆前（toll.queue.script），scriptStep 照样管它们拐走
    // 老费：开局在身后看不见的地方，路上不跟；开到 finalStop.z 时从后面追上来拦停，放人就算到终点（不罚、不扣分）
    scriptCops: [{ z: -300, cover: 'open', recur: { tailBar: 999, lost: 1e6, delay: [1, 1], ahead: [1, 1], visD: [1, 1], endGap: 250 } }],
    noEmerg: [[-400, 355]],        // 355 米以后留出路肩给被拦的车靠边
    playerStart: { lane: 3, z: -60 },
    copPlan: [],
    copNoZone: [-2, -1],
    tunnel: [-900, -899],
    jamPlan: [],
    brokenMin: 0, brokenMax: 0,
    quietTo: 9000,
    noDmgSlow: true,
    partsDrop: { list: ['bumper', 'door', 'trunk', 'roof', 'shell'], start: 5 },
    finalStop: { z: 300, at: 400, back: 40, warn: 0.8, hold: 9.4, plane: 5.0, by: DEADLINE, spot: { z: 303, x: 5.41, after: 3 }, side: { wait: 12.5, from: 48, v: 13 } },
    homeGate: { a: 455, open: 462, z: 500, x: 5.7, half: 0.74, wall: 1.15, hold0: 488, end: 516, minEnd: 508, vIn: 8, vRoll: 3, step: 0.57, rate: 0.16, auto: 3, wheel: 0.6, door: 3.6, hold: 5.2 },
    toll: {                        // 村口的杆：一道一辆，跟着蹭过去就行，没人管
      z: 6, lanes: [2, 3], zone: [-40, 6], island: 6, stopGap: 2.4, noFei: true,
      queue: { n: [1, 1], truck: 0, gap: [2, 2], script: { 2: { id: 'tracL', leave: LEAVE(4), svc: 4.8 }, 3: { id: 'tracR', leave: LEAVE(0), len: 3.2, wid: 1.5 } } },
      svcCar: [5.5, 5.5], svcTruck: [5.5, 5.5], svcPlayer: 4, feiLook: 0,
      gateLag: [1.1, 1.1], gateFall: 0.5, seen: { 2: 0, 3: 0 }, pts: 0, bar: 0, brushSlow: 0.75,
      decel: 6, queueGap: 2.2, runGap: 0.6, creepV: 5, exitV: 5, accCar: 2.5, accTruck: 1.5
    },
    // 赶鹅过路（规则同第 3 段的 herd，notes/geese.md）：只有一拨，从右边鹅圈跑到左边塘里。再开 5 秒就到的时候放鹅
    gates: [{ z: 212, len: 5, fire: 60, herd: { from: 4.55, to: -0.55, w: 0.7, pre: 0.3, tail: 0.2, groups: [{ at: 0, dur: 4.5, n: 12 }], fireSec: 5, fireMin: 40, lanes: [3, 2, 1],
      side: 0.42, hold: 60, farStop: 10, stopGap: 2.5, noBorrow: 110, honkD: 80, honkFreeze: 2.5, honkMax: 10, crowdD: 1.2, crowdRate: 0.5, peckEvery: 2.2,
      burstV: 2, burstStuck: 2.2, burstFreeze: 4, rushV: 11, rushSec: 14, botGapD: 9, botNeed: 3.2, pond: [2.2, 2.2], kerb: 0.16 } }],
    track: { ramp: 35, curves: [], hills: [] }
  }
};
