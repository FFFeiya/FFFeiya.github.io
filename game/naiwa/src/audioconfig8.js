// 第 8 段「村口」的声音：音量（0~1 线性，再乘 audioconfig.js 的总音量）、冷却 gap（秒）、同时最多 max 个、len 算「还在响」的秒数。
export const AUDIO8 = {
  sfx: {
    blinker: { on: true, vol: 0.12, gap: 2, max: 1, len: 2 },     // 开场卡：打转向灯，只有继电器的嗒嗒声
    creak:   { on: true, vol: 0.14, gap: 1.8, max: 2, len: 0.4 }, // 架子吱呀：每开一段路一声
    dog:     { on: true, vol: 0.14, gap: 1.5, max: 2, len: 1 },   // 狗叫（两三声一串）
    pops:    { on: true, vol: 0.15, gap: 2, max: 1, len: 2 },    // 远处鞭炮
    lantern: { on: true, vol: 0.06, gap: 5, max: 1 },             // 路口的灯箱换灯「咔」
    pass:    { on: true, vol: 0.09, gap: 1, max: 2, len: 1 },     // 从拖拉机 / 三轮旁边过去
    chase:   { on: true, vol: 0.16, gap: 5, max: 1, len: 3 },     // 老费从后面追上来
    stop:    { on: true, vol: 0.12, gap: 5, max: 1, len: 1 },     // 架子停住：吱——嘎
    plane:   { on: true, vol: 0.30, gap: 5, max: 1, len: 9 },     // 头顶飞机（赶上时）
    planeFar:{ on: true, vol: 0.10, gap: 5, max: 1, len: 5 },     // 没赶上：天边很远的一点
    sms:     { on: true, vol: 0.12, gap: 2, max: 1 },             // 路通手机的短信提示音
    feigo:   { on: true, vol: 0.12, gap: 2, max: 1, len: 3 },     // 老费「……走吧。」：车门、开走
    gate:    { on: true, vol: 0.30, gap: 2, max: 1, len: 2 },     // 门开了
    paste:   { on: true, vol: 0.13, gap: 2, max: 1 },             // 贴春联
    firecrk: { on: true, vol: 0.13, gap: 2, max: 1, len: 3 },     // 院子里的鞭炮（贴春联那张）
    rip:     { on: true, vol: 0.14, gap: 1, max: 1, len: 1.4 },   // 念罚单、撕罚单
    polehit: { on: true, vol: 0.16, gap: 1, max: 1, len: 0.6 },   // 村口的杆落在架子上
    scrape:  { on: true, vol: 0.13, gap: 1, max: 1 },             // 剐院门柱
    wheel8:  { on: true, vol: 0.2, gap: 2, max: 1 },              // 方向盘掉
    goose8:  { on: true, vol: 0.12, gap: 0.5, max: 2 },           // 鹅群
    rooster: { on: true, vol: 0.10, gap: 2, max: 1, len: 2 },     // 第二天一早：鸡叫
    start:   { on: true, vol: 0.14, gap: 2, max: 1, len: 3 },     // 架子车打火、开走
  },
  loops: {
    wind:    { on: true, vol: 0.10 },    // 四面来风：车速
    engine:  { on: true, vol: 0.036 },   // 没有外壳的发动机
    rattle:  { on: true, vol: 0.09 },    // 架子哗啦哗啦
    night:   { on: true, vol: 0.05 },   // 夜里的底噪（停下来才听得见）
    tv:      { on: true, vol: 0.10 },   // 屋里的电视声（听不清字）
    tractor: { on: true, vol: 0.055 },   // 拖拉机突突
    trike:   { on: true, vol: 0.035 },   // 三轮
    idle:    { on: true, vol: 0.035 },   // 老费的车停在旁边怠速
  },
  creakEvery: 24,               // 每开多少米吱呀一声
  dogGap: [6, 14], dogFast: 3,  // 狗叫隔多久（秒）；车速过 dogFastV 时隔 dogFast 秒
  dogFastV: 16,
  popsGap: [5, 11],
  stopQuiet: 0.35,              // 停在红灯前：电视、鞭炮、狗压到几成
  stopV: 0.6,
  slowDist: 45,                 // 多近听得见慢车（米）
  planeAhead: 0.9,              // plane8 事件之前多久开始听见飞机（秒）
  planePeak: 1.13,              // plane8 事件之后多久在头顶（world8.js：从身后 70 米、62 米/秒）
  dip: { line: 0.5, honest: 0.15, tau: 0.12 },
  radio: { vol: 0.5, cut: 2400, hiss: 0.004 },   // 收音机绑在架子上：小、闷、有一点杂音
};
