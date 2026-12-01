// 关卡定义：剧情第 7 段「拆车」。黄昏，最后一段山路。
// 独有的规则（规则文件里的可选项，说明在 config.js 末尾）：
//   partsDrop  每撞一次掉一样：保险杠 → 车门 → 后备箱盖 → 车顶 → 外壳。开到山顶还没掉完的自己掉完，到终点一定只剩架子
//   noDmgSlow  这一段车破了不减速（撞的那一下照样打滑、掉狂飙）
// 弯和坡只在画面上（bend.js），规则里路是直的。4000 米，没有新手教学段，倒计时一开车就数。
const END = 4000;

export const LEVEL7 = {
  id: 'level7',
  title: '拆车',
  subtitle: '最后一段山路',
  deadline: 257,                   // 正常违章五个正式种子 234~242 秒都到，尽量不撞 270 秒以上都迟，见 notes/seg7.md
  deadlineText: '赶不上了',
  lateGrace: 0,
  dropOffLen: 70,
  seed: 20261128,
  seeds: [102, 107, 125, 95, 96],   // 选法见 notes/seg7.md
  genLen: null,
  scenery: ['mount', 'mount', 'mount', 'mount', 'mount'],
  config: {
    trackLen: END,
    tCap: 700,
    segs: [   // 限速、慢车速度：米/秒（× 4 = 时速）
      { name: '山脚',   a: 0,    b: 700,  tip: '路还直，车不少',       limit: 15, slow: 11 },
      { name: '盘山路', a: 700,  b: 1700, tip: '弯后面藏着警车',       limit: 12, slow: 8 },
      { name: '岔路口', a: 1700, b: 2300, tip: '一个红灯，没有摄像头', limit: 13, slow: 9 },
      { name: '崖边',   a: 2300, b: 3200, tip: '没有应急车道',         limit: 12, slow: 8 },
      { name: '上山顶', a: 3200, b: END,  tip: '大车爬坡，堵着',       limit: 15, slow: 10 }
    ],
    slowDensity: [1, 0.9, 1, 0.9, 1.6],
    onGapMul: [1, 0.9, 1, 1, 0.9],
    slowEndMul: 0.95,
    truckRatio: 0.4,               // 山路上大货车多
    patrolK: 0.3,
    oncSec: 480,
    interZ: [2060],
    interOpt: [{ fixed: true, red: 40, cam: false, cross: false, hold: { z: 2036, left: 40 } }],   // 岔路口：没摄像头、没横向车，到了才开始数 40 秒
    noEmerg: [[1200, 1560], [2300, 3200]],   // 大车并排那一段、崖边没有应急车道
    copPlan: [                     // 每一块里刚好一个弯、一个坡，警车藏在弯后或坡后（不会两辆叠在一起）
      { a: 760,  b: 1240, n: [1, 1], covers: ['bend', 'hill'] },
      { a: 1240, b: 1700, n: [0, 1], covers: ['bend', 'hill'] },
      { a: 2400, b: 2900, n: [1, 1], covers: ['bend', 'hill'] },
      { a: 3250, b: 3600, n: [1, 1], covers: ['bend', 'hill'] }
    ],
    copNoZone: [-2, -1],
    tunnel: [-900, -899],            // 没有隧道
    jamPlan: [{ a: 3420, b: 3460, p: 1 }],   // 大货车爬坡，排成一队
    jamLen: [100, 130],
    brokenMin: 1, brokenMax: 2,
    noDmgSlow: true,
    dmgMax: 10,
    partsDrop: { list: ['hubcap', 'fender', 'bumper', 'mirror', 'door', 'trunk', 'hood', 'brake', 'roof', 'shell'], start: 0, keep: ['roof', 'brake', 'hood'],   // keep：留给限高杆、长下坡、倒下的树
      last: 'shell' },
    light: { base: 0.86, per: 0.04, brake: 0.55 },
    fuel: { start: 2800, per: 0.08, min: 0.2, coast: 2.2 },
    station: { a: 2120, b: 2290, pump: 2230, lanes: [4, 5], n: [4, 6], svc: [3, 4.5], own: 3, add: 1800, gap: 2, slot: 8.5, bar: 60, pts: 4, seen: 0.6, isle: [-5, 5] },   // isle：泵岛（4、5 道中间）的前后端，相对 pump
    debris: { parts: ['bumper', 'fender', 'door', 'trunk', 'hood', 'roof', 'shell'], life: 5, bar: 0.4, cool: 3 },
    summit: { z: 3950, at: 3985, beat: 0.8, hold: 3.6, max: 8 },
    narrow: [{ a: 2950, b: 3030, lo: 1, hi: 2 }],
    pinch: [
      { id: 'truck',  kind: 'block',  z: 520,  len: 14,  part: 'mirror', block: [2, 3], slot: [4], safe: 5.5, ahead: 260, name: '故障大车', onc: { n: 6, gap: [28, 50], v: 13 } },
      { id: 'rock',   kind: 'block',  z: 960,  len: 18,  part: 'bumper', block: [2, 3], slot: [4], safe: 5.5, ahead: 260, name: '落石', onc: { n: 6, gap: [28, 50], v: 12 } },
      { id: 'pair',   kind: 'pair',   z: 1240, len: 260, part: 'door', v: 5, over: 5, ahead: 300, onc: { n: 9, gap: [26, 48], v: 12 } },
      { id: 'bar',    kind: 'bar',    z: 1680, len: 2,   part: 'roof', keepV: 0.95, ahead: 200 },
      { id: 'slope',  kind: 'slope',  z: 2650, len: 250, part: 'brake', hold: 0.8, topK: 1.12, ahead: 200 },
      { id: 'bridge', kind: 'bridge', z: 2950, len: 80,  part: 'trunk', block: [3], slot: [2], safe: 5.5, ahead: 260, name: '桥栏', onc: { n: 6, gap: [6, 18], v: 9, truck: true } },
      { id: 'tree',   kind: 'block',  z: 3790, len: 16,  part: 'hood', block: [2, 3], slot: [4], safe: 5.5, ahead: 260, name: '倒下的树', onc: { n: 6, gap: [26, 46], v: 12 } }
    ],
    scriptCops: [{ z: 3715, cover: 'bend' }],   // 最后一个弯后面：跟上来正好赶上那棵倒下的树
    track: {   // 画面用 bend.js 弯过去；规则只拿它定警车藏身处：藏警车的四个弯都往右弯（警车在内侧），往左弯回来的放在警车区间外
      ramp: 35,
      curves: [[240, 420, -0.0032], [800, 960, 0.0042], [1280, 1420, 0.0046], [1720, 1960, -0.0046], [2450, 2600, 0.0040], [2940, 3180, -0.0044], [3280, 3400, 0.0044], [3640, 3800, -0.0036]],
      hills: [[1000, 1180, 0.14], [1480, 1640, 0.14], [2650, 2850, 0.14], [3420, 3560, 0.14]]
    }
  }
};
