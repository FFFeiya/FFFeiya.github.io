// 尾声：写在沿路的东西上的字。一条一样东西，加条目就在这里加一行（位置 at 是沿路米数；相邻两条至少隔 90 米，不要压着人）。
// 字都对着来车，一条最多七八个字（开过去的几秒里要读得完）。
// kind：arch 村口牌坊（left / right 门柱上的春联） · banner 横过路的红布 · road 头顶的蓝路牌（lines 一两行）
//       shop 小卖部招牌 · shed 大棚的塑料布 · wall 路边墙上的标语（lines 一两行）
export const CREDITS9 = [
  { kind: 'arch', at: 95, text: '逍遥蛙外', left: '欢喜回家来', right: '平安出门去' },
  { kind: 'road', at: 285, lines: ['开发', 'FFFeiya'] },
  { kind: 'shop', at: 428, side: 1, text: '慢走再来' },
  { kind: 'shed', at: 560, side: -1, text: '路还长' },
  { kind: 'wall', at: 700, side: -1, lines: ['谢谢你', '开到这里'] },
];
