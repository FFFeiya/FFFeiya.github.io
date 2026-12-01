// 剧情层的所有可调值（时间单位：秒）。对白文字不在这里，在 lines.js。
// 限时本身在 level1.js 的 LEVEL1.deadline（D6 加长版现在 215 秒；5 个种子上「稳的」262~295 秒迟到、「狂飙」「莽的」193~209 秒赶上）。
// 开车时对白和表情用模拟时间计时（暂停时停、快进时跟着走）；到达以后的卡片用真实时间。

export const STORY = {
  // ---- 关卡流程 ----
  arriveToCard: 2.8,        // 到达后多少秒弹出结尾第一张卡（让车先滑进落客区）
  scrapToCard: 5.2,         // WRECK：撞散后多少秒弹出战败卡（散架那一下演完）
  arrestToCard: 1.2,        // 被带走后多少秒弹出失败卡

  // ---- 对白气泡 ----
  lineSeed: 7177,           // 对白随机选句用的种子（自己的随机数，不碰模拟的随机数）
  barkDur: 1.9,             // 开车时一句吐槽显示多久
  barkPerChar: 0.07,        // 每多一个字多显示多久（短句不用读很久）
  gapBetween: 0.35,         // 两句之间至少空多久
  queueKeep: 1.4,           // 排队的普通吐槽等这么久还没轮到就作废（过时的话不说）
  queueKeepImportant: 4,    // 重要的话（老费、扣分、停车时的话）排队能等多久
  jamTipAhead: 160,         // D9b：离第一处堵车队伍的起点这么多米时出【堵车】说明框
  vioMinDur: 0.3,           // D9b：一段持续不到这么多秒的不算（车速在超速容差线上碰一下）
  vioMergeGap: 1.0,       // D9b：结算卡数「超速 / 压线 / 应急车道」几段时，一段结束后这么多秒内又开始的算同一段
  moveMaxChars: 10,        // 车在动时一句话最多这么多字（超过的只在停车时说；数据里写超了会在控制台警告）

  // ---- 各触发的冷却（同一个触发两次之间至少隔多久；没列的用 defaultCooldown） ----
  defaultCooldown: 8,
  cooldown: {
    speedFirst: 0, speedAgain: 12, speedFar: 9, redRun: 3, wrongLane: 7, emergLane: 10, nearMiss: 5,
    crash: 2.5, camCaught: 3, camEscaped: 6, tail: 6, chase: 5, tailOk: 4, ticket: 0, jamStuck: 0, jamBypass: 10,
    tunnel: 30, fifteen: 999, deadlineMissed: 999, airport: 999, start: 999, nav: 3, unlic: 999,
    jamLong: 16, tunnelOut: 30,
  },
  // 优先级：高的能打断正在显示的低优先级句子；同级排队
  prio: {
    cut: 9,                 // 闯红灯打断真心话的那一句
    scream: 7,              // 尖叫类：撞车、闯红灯、逆行、擦身而过、警车跟上
    police: 6,              // 老费
    honest: 5,              // 停车时的真心话
    important: 4,           // 扣分、超时、看见航站楼
    normal: 3,              // 其它吐槽
    nav: 2,                 // 导航播报
  },

  // ---- 擦身而过（对向车） ----
  nearMissLane: 1.25,       // 对向车从旁边过去时，横向距离小于这么多车道算擦身而过（撞上了不算）
  nearMissMinV: 4,          // 自己的车速至少这么多（米/秒）才算

  // ---- 停车时的真心话 ----
  stopSpeed: 0.3,           // 车速低于这个（米/秒）算停住
  honestStopDelay: 0.8,     // 停住多久以后才开口
  honestRedLeft: 4,         // 停在红灯前：红灯（加上黄灯）至少还剩这么多秒才开口，不够说完就不说
  honestRedDist: 40,        // 离停止线这么近才算「停在红灯前」（米）
  honestTypeCps: 9,         // 真心话逐字出现的速度（字 / 秒）
  honestBeatHold: 1.6,      // 一拍话打完以后还停留多久
  honestBeatGap: 0.9,       // 两拍之间空多久（不显示气泡，路通在想下一句）
  cutSpeed: 1.0,            // 真心话说着的时候车速超过这个、前面又是红灯 → 算闯红灯起步，打断
  cutMinChars: 3,           // 打断时至少保留几个字（还没开始的第二拍取它的前几个字）
  cutScream: '——啊啊啊啊',   // 打断后接的尖叫

  // ---- 表情（给角色小窗） ----
  screamDur: 1.6,           // 尖叫持续多久
  tailScreamDur: 1.2,       // 警车刚跟上时尖叫多久
  reliefDur: 1.8,           // 警车走了以后松一口气多久
  reliefAfterScream: 1.0,   // 尖叫结束后松一口气多久

  // ---- 其它触发 ----
  fifteenLeft: 15,          // 离停止值机还剩多少秒时喊「来不及了」
  airportSight: 190,        // 离终点多少米喊「看见航站楼了」
  crawlSegs: [3, 4],        // D7：在这几段（D8 前面加了教学段：3 机场高速、4 隧道）里慢吞吞地挪时吐槽（lines.js 的 jamLong）
  crawlSpeed: 9,            // D7：车速低于这个（米/秒，约 32 公里/时）算在挪
  crawlSec: 8,              // D7：连续挪了这么多秒说一句（之后重新计；同一触发还有冷却 cooldown.jamLong）
  sectionNav: true,         // D7：进入每一段时导航在 HUD 消息栏里说一句（lines.js 的 SECTION_NAV）；false 关掉
  // ---- 新手教学段（D9a，台词在 lines.js 的 TUTORIAL，说明框在 tipsconfig.js） ----
  tutKeep: 6,               // 教学段的话排队能等多久（比普通吐槽久：这些话是教学的一部分）
  tutFollowNear: 35,        // ① 慢车在前方这么多米内算「跟在后面」（和 level1.js 慢车的 leave.near 一样）
  tutFollowLine: 3,         // ① 跟了这么久路通说「双实线，不能超。跟着吧。」
  tutFollowTip: 5,          // ① 跟了这么久出【压线超车】
  tutRedLine: 2,            // ② 停稳这么久路通说「九十九秒……」
  tutRedTip: 4,             // ② 停稳这么久出【闯红灯】
  tutHoldHonest: 5,         // ② 停稳后这么久之内不开始真心话（先让上面两样说完；之后真心话照常）
  tutNavDur: 3.6,           // 转折点导航那句显示多久
  tutFasterGap: 2.8,        // 导航那句说完后再过这么久，路通说「那个，稍微快一点？」（中间是「……来不及了。」）

  // ---- 结尾的大笑（LaughCut，D7） ----
  laughSkipAfterFirst: true,  // 同一个页面里第一次看不能跳过（空格没用）；以后再看时空格 / 回车直接跳过
  laughWatchdog: 2.0,         // 保险：放了「这一镜的时长 + 这么多秒」还没放完（例如声音的钟不走）就掐掉接着翻卡
};
