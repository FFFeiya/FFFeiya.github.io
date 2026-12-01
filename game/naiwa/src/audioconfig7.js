// 第 7 段「拆车」的声音：音量（0~1 线性，再乘 audioconfig.js 的总音量）、冷却 gap（秒）、同时最多 max 个、len 算「还在响」的秒数。
export const AUDIO7 = {
  sfx: {
    bumper:  { on: true, vol: 0.30, gap: 1, max: 1, len: 1.6 },   // 保险杠：拖地 1 秒，绷断，甩掉
    door:    { on: true, vol: 0.38, gap: 1, max: 1 },             // 两扇车门：铰链断两下
    trunk:   { on: true, vol: 0.36, gap: 1, max: 1 },             // 后备箱盖：弹开、拍铁皮
    roof:    { on: true, vol: 0.34, gap: 1, max: 1, len: 2 },     // 车顶：铁皮撕开、被风掀走
    shell:   { on: true, vol: 0.32, gap: 1, max: 1, len: 2 },     // 外壳：一片一片散
    bounce:  { on: true, vol: 0.22, gap: 0.06, max: 4, len: 0.5 },// 零件在路上弹
    echo:    { on: true, vol: 0.12, gap: 0.8, max: 2, len: 2 },   // 山里的回声（撞车、掉零件、喇叭）
    squawk:  { on: true, vol: 0.09, gap: 3, max: 1 },             // 弯后 / 坡后警车进了视线：对讲机
    fuel:    { on: true, vol: 0.10, gap: 5, max: 1, len: 2 },     // 油表报警
    hiss:    { on: true, vol: 0.08, gap: 5, max: 1 },             // 大货车气刹
    crackle: { on: true, vol: 0.15, gap: 2, max: 1, len: 2 },    // 山顶：远处村里的鞭炮
    coast:   { on: true, vol: 0.10, gap: 2, max: 1, len: 4 },     // 下坡卡：架子空挡溜
    enginestop: { on: true, vol: 0.12, gap: 2, max: 1, len: 2 },  // 山顶停下：发动机喘几口熄火
    hubcap:  { on: true, vol: 0.26, gap: 1, max: 1 },             // 轮毂盖：转着圈停下
    fender:  { on: true, vol: 0.32, gap: 1, max: 1 },             // 翼子板：铁皮撕一下
    mirror:  { on: true, vol: 0.30, gap: 1, max: 1 },             // 后视镜：塑料断、玻璃碎
    hood:    { on: true, vol: 0.36, gap: 1, max: 1 },             // 引擎盖：锁扣崩开、铁皮翻
    brake:   { on: true, vol: 0.16, gap: 1, max: 1, len: 1.2 },   // 刹车片：尖叫
    scrape:  { on: true, vol: 0.20, gap: 0.3, max: 2, len: 0.6 }, // 剐蹭
    block:   { on: true, vol: 0.21, gap: 1, max: 1, len: 1.4 },   // 警车压上零件
    pump:    { on: true, vol: 0.06, gap: 2, max: 1, len: 2.1 },   // 加油
    summit:  { on: true, vol: 0.34, gap: 2, max: 1, len: 2.2 },   // 山顶散架
  },
  loops: {
    wind:    { on: true, vol: 0.10 },    // 车里的风：车速 × 掉了几样
    exposed: { on: true, vol: 0.040 },   // 发动机「露」：每掉一样响一点、亮一点
    cliff:   { on: true, vol: 0.15 },    // 崖边的风
    truck:   { on: true, vol: 0.050 },   // 附近大货车的柴油机
    top:     { on: true, vol: 0.09 },   // 山顶的风（卡片）
  },
  windBase: 0.10,              // 车还完整时风声是几成
  cliffFade: 60,               // 进出崖边用多少米淡入淡出
  truckDist: 45,               // 大货车多近听得见（米）
  fuelLow: 0.18,               // 油剩这么多成（和界面变红同一个数）响一次
  echoFrom: 700,               // 从盘山路开始有回声（米）
  echoGap: { mount: [0.42, 0.85], cliff: [0.75, 1.5] },   // 两次回声隔多久（秒）
  crackleGap: [3.5, 7],        // 山顶鞭炮隔多久（真实秒）
  bounces: 3,                  // 每个零件弹几下有声
  dip: { line: 0.55, honest: 0.18, tau: 0.12 },
  // 电台：每掉一样小一点、闷一点；山里断断续续（drop = 断的时候剩几成，hiss = 断的时候的杂音）
  radio: { part: 0.06, cut: [6500, 2600], cliff: 0.45, hiss: 0.022, drop: 0.12 },
};
