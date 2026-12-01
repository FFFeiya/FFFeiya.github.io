// 关卡定义：剧情第 2 段「盯上」（D10a：规则和路；画面细节、台词、演出留给下一轮）。
// 夜里。出城收费站 → 夜间高速 → 服务区。收费站查车的交警老费，从此这辆警车一路都在。
//   收费站（C.toll）：两条收费车道各一个亭一根杆，杆前排着车，一辆一辆放行（大货车慢）。排哪条队、中途换队、
//     按住 W 贴着前车在杆落下前冲过去（逃费，杆可能落在车顶上；老费看见了就罚「冲卡」）。对向车道、应急车道在收费岛这一段走不了。
//   老费（scriptCops 里带 recur 的那辆）：先停在收费站后面查车；之后被甩开、跟完、罚完，隔一阵在前面的路肩上再停一次，整段反复。
//   终点前拦停（C.finalStop）：开进服务区匝道，老费一定从后面追上来拦一次（不扣分，下一轮在这里念罚单）。
// 没有红绿灯、没有教学段。倒计时从开出收费站开始（clockFrom，game.js）。说明见 NOTES.md「剧情第 2 段「盯上」：规则和路（D10a）」。
const TZ = 300;            // 收费站的杆
const LEN = 5500;          // 终点 = 服务区入口

// 并排的两辆大货车（同向两条道都占住）：玩家开到 at 时出现在他前面 ahead 米；跟在后面 behind 秒 / 被超过 / 开到 maxZ 就往右下匝道
const pair = (id, at, ahead, v, maxZ) => [
  { id: id + 'R', lane: 3, z0: 0, v, color: 2, truck: true, spawn: { at, ahead }, leave: { near: 45, behind: 20, ahead: 15, maxZ, delay: 0, x: 5.6, rate: 1.6, v: v - 2 } },
  { id: id + 'L', lane: 2, z0: 0, v, color: 4, truck: true, spawn: { at, ahead: ahead + 3 }, leave: { near: 45, behind: 20, ahead: 15, maxZ, delay: 14, x: 5.6, rate: 1.6, v: v - 2 } },
];

export const LEVEL2 = {
  id: 'level2',
  title: '第 2 段　盯上',
  subtitle: '夜里出城上高速',
  wreckFrame: { gap: 3.5 },   // WRECK：架子再撞一次就散；3.5 秒内的连撞并成一次（notes/wreck.md）
  deadline: 238,                 // 限时（秒，从开出收费站算）。估法见 NOTES D10a「限时」
  deadlineText: '倒计时到了',     // 倒计时归零时 game.js 发的那条（第一关是「已停止值机」）
  clockFrom: TZ + 8,             // 倒计时从车开过这里开始（收费站出口）
  noLawful: true,                // 没有「按规矩开」的表（lawful.js 是第一关的）
  lateGrace: 0,
  dropOffLen: 40,
  seed: 2,                       // 测试用的固定种子
  seeds: [25, 73, 47, 18, 54],   // 正常玩时随机挑（选法见 NOTES D10a「种子」）
  scenery: ['xway', 'xway', 'xway', 'xway', 'xway', 'xway'],
  noLights: true,                // 没有红绿灯：HUD 不显示红灯面板
  // 夜色：只盖驾驶画面自己的渲染器（view.js 的 VIEW.driveInk），小窗和大笑不变；keep = 夜里还保持本色的颜色名
  view: { driveInk: { params: { nightOwn: true, skyDusk: '#28304a', duskTint: '#1d2747', duskMix: 0.52, duskDesat: 0.6, skyToneTop: 0.5, toneScaleColor: 0.45, fogStart: 110, fogEnd: 300 },
    keep: ['player', 'frog', 'frogEye', 'tailLight', 'headLight', 'police', 'markWhite', 'markYellow', 'signWhite', 'signRed', 'signGreen', 'signBlue', 'signOrange', 'lampWarm', 'beam', 'winCool', 'farWin', 'barRed', 'frogDeep2', 'vill2', 'hoop2', 'hoopLit2'] } },
  hudTailBar: 12,                // 「跟车」红线画在老费的跟车线上（scriptCops 的 recur.tailBar）
  airportSigns: false,           // 不放第一关的「机场」大牌
  // HUD 倒计时那一块的字（第一关是机场出发屏；hud.js）
  hud: { c1: '航班', c2: '目的地', no: '改签', dest: '服务区', label: '追飞机还剩', missed: '赶不上了', arriveEarly: '到达服务区，倒计时还剩 {n} 秒', arriveLate: '到达服务区，倒计时过了 {n} 秒' },
  toll: { z: TZ },               // 画面用（world.js 收费站）
  config: {
    trackLen: LEN,
    tCap: 700,
    segs: [   // 限速（米/秒，× 4 = 时速）
      { name: '收费站',     a: 0,    b: 420,  tip: '挑一条队排', limit: 15, slow: 12 },
      { name: '出城',       a: 420,  b: 900,  tip: '',           limit: 22, slow: 17 },
      { name: '夜间高速',   a: 900,  b: 2700, tip: '',           limit: 30, slow: 22 },
      { name: '施工路段',   a: 2700, b: 3500, tip: '前面堵车',   limit: 20, slow: 17 },
      { name: '夜间高速',   a: 3500, b: 5100, tip: '',           limit: 30, slow: 22 },
      { name: '服务区匝道', a: 5100, b: LEN,  tip: '',           limit: 15, slow: 12 }
    ],
    slowDensity: [1, 1.2, 1.1, 1, 1.1, 1.4],
    onGapMul: [1.4, 1.1, 1, 0.9, 1, 1.4],
    slowStart: 460,                // 随机慢车从收费站后面开始
    slowEndMul: 0.93,
    oncSec: 560,
    interZ: [],                    // 没有红绿灯
    copPlan: [                     // 普通巡逻警车很少
      { a: 1100, b: 2600, n: [1, 1], covers: ['open', 'board', 'pier'] },
      { a: 3600, b: 5000, n: [0, 1], covers: ['open', 'board', 'pier'] }
    ],
    copNoZone: [-100, -90],
    tunnel: [-100, -90],           // 没有隧道
    jamPlan: [{ a: 2850, b: 2900, p: 1 }, { a: 3250, b: 3320, p: 1 }],
    jamLen: [150, 190],
    brokenMin: 1, brokenMax: 2,
    noEmerg: [[140, TZ + 40]],     // 收费广场没有应急车道
    quietTo: 460,                  // 收费站这一段不放故障车、不播报
    playerStart: { lane: 3, z: 0 },
    toll: {
      z: TZ, lanes: [2, 3], zone: [150, TZ], island: 30, stopGap: 2.4,
      queue: { n: [4, 7], truck: 0.25, gap: [1.8, 3.2] },
      svcCar: [2.4, 3.6], svcTruck: [7, 10], svcPlayer: 4, feiLook: 3,
      gateLag: [0.5, 1.7], gateFall: 0.5, seen: { 2: 0.5, 3: 1 }, pts: 3, bar: 30, brushSlow: 0.75,
      decel: 6, queueGap: 2.2, runGap: 0.6, creepV: 5, exitV: 15, accCar: 2.5, accTruck: 1.5, exitAcc: [4, 2.5]
    },
    // 老费：停在收费站后面右边路肩上查车（3 道那一边）
    scriptCops: [{ z: TZ + 24, cover: 'open', x: 5.2, recur: { tailBar: 12, lost: 120, delay: [14, 24], ahead: [240, 330], visD: [70, 110], endGap: 250 } }],
    finalStop: { z: 5240, back: 45, warn: 1.5, hold: 5 },
    scriptTraf: [...pair('pa', 1150, 170, 14, 1900), ...pair('pb', 2050, 170, 14, 2700), ...pair('pc', 3650, 170, 15, 4300), ...pair('pd', 4400, 170, 15, 5050)],
    track: { ramp: 35, curves: [], hills: [] }
  }
};
