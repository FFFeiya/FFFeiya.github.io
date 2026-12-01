// 尾声的声音：音量（0~1 线性）、冷却 gap（秒）、同时最多 max 个、len 算「还在响」的秒数
export const AUDIO9 = {
  sfx: {
    rooster: { on: true, vol: 0.09, gap: 8, max: 1, len: 2 },
    bird:    { on: true, vol: 0.05, gap: 0.6, max: 2, len: 0.6 },
    creak:   { on: true, vol: 0.10, gap: 1.8, max: 2, len: 0.4 },
    whistle: { on: true, vol: 0.14, gap: 3, max: 1, len: 1 },       // 老费举牌：哨子
    down:    { on: true, vol: 0.09, gap: 3, max: 1, len: 1 },       // 牌子放下：一声轻的
    ya:      { on: true, vol: 0.10, gap: 0.3, max: 3, len: 0.5 },   // 蛙「呱」一声
    sweep:   { on: true, vol: 0.10, gap: 0.5, max: 1, len: 1 },     // 扫帚
    slurp:   { on: true, vol: 0.12, gap: 0.5, max: 1, len: 0.8 },   // 吸一口面
    baa:     { on: true, vol: 0.14, gap: 0.5, max: 1, len: 1.4 },   // 羊叫
    drum:    { on: true, vol: 0.14, gap: 0.5, max: 1, len: 1.6 },   // 拨浪鼓
    boom:    { on: true, vol: 0.11, gap: 0.5, max: 1, len: 1 },     // 收费杆抬起来
    steps:   { on: true, vol: 0.12, gap: 0.5, max: 1, len: 1.4 },   // 追着跑 / 走过来
    sit:     { on: true, vol: 0.14, gap: 1, max: 1, len: 0.6 },     // 坐上后座
    start:   { on: true, vol: 0.13, gap: 10, max: 1, len: 3 },      // 再打一次火
  },
  loops: {
    wind: { on: true, vol: 0.09 }, engine: { on: true, vol: 0.036 }, rattle: { on: true, vol: 0.07 }, morning: { on: true, vol: 0.04 }, tractor: { on: true, vol: 0.05 },
  },
  birdGap: [0.8, 3.2], roosterGap: [14, 24], creakEvery: 24,
  dip: { line: 0.6, honest: 0.2, tau: 0.12 },
  radio: { vol: 0.5, cut: 2400, hiss: 0.004 },
};
