// 说明框（tips.js）的条目和可调值。时间单位：秒。
// 说明框写的规则必须和 prototypes\_test\src_d4\config.js / logic.js（以及 level1.js 写进 CONFIG 的值）一致，改规则时这里跟着改。
//
// 一条说明框 = { id, on, test?, title, body, slow?, until?, dur?, prio?, preempt?, mark? }
//   on       触发键（字符串或数组）。tips.js 自己听事件流，键这样拼：
//              beat 事件 → 'beat.<id>.<what>'（如 'beat.redcam.arrive'，字段见 NOTES D8「给下一个 agent」）
//              其它事件  → 事件的 kind（如 'prologueEnd'、'tail'、'jam'）
//              剧情层算出来的时机 → 'cue.<名字>'（story.js 调 tips.fire('cue.xxx')，现有的见下面）
//   test(e)  可选：返回 false 就不触发（e 是事件对象；cue 的 e 是 story.js 传的附加数据）
//   title    标题（显示成【标题】）；body 正文，一两句
//   slow     true：这条出现时游戏放慢一下（只在正常玩的实时帧循环里，见 SLOW）
//   until    可选：这些键发生时提前收掉（正在显示的收掉，还在排队的作废）
//   dur      停留多久（默认 TIPS_CFG.dur）；keep 排队最多等多久（默认 TIPS_CFG.keep）；prio 优先级（默认 1，大的先出）；
//            preempt：优先级比正在显示的高时直接顶掉它（被顶掉的才出来不到 requeueBelow 秒就放回队列）
//   mark     'cop'：显示期间在画面上给教学段那辆明停的警车加一个跟着走的标记
// 每条每局最多出现一次。
// 现有的 cue：slowFollow（① 跟在慢车后面约 5 秒）、red99Wait（② 停稳约 4 秒）、rush1（第一次升到「狂飙」1 档）、jamAhead、hiddenCop
// F1：TIPS 是开局前由关卡框架（levels.js 的 applyPack）重排的表：这一段的 PACK.tips + 这里留下的公共条目。

export const TIPS_CFG = {
  dur: 5.5,          // 默认停留（模拟秒：快进截图时也对得上；放慢期间按模拟时间算，所以真实时间会长一点）
  gap: 0.5,          // 两条之间至少空多久
  keep: 10,          // 排队超过这么久还没轮到就作废（过时的说明不出；条目可以自己写 keep）
  requeueBelow: 2.5, // 被优先级更高的顶掉时，才显示了不到这么久的放回队列（之后再出），否则算看过了
  smallDur: 3,       // 「省了约 N 秒」那种小字提示留多久（在 HUD 消息栏，hud.js 的 STAY.feed 管，这里只是记一下）
  oncePerBrowser: false,   // 标了 once 的条目：true = 每个浏览器只出一次（看过的记在 prefs.js）；false = 玩过的段重玩时照样出（每条每局还是最多一次）
};

// 放慢：标了 slow 的说明框出现时，每帧少推进模拟（真实秒）。scale = 模拟速度倍数
export const SLOW = { scale: 0.3, down: 0.15, hold: 1.5, up: 0.6 };

// 界面逐块出现（hud.js）：红灯面板在离 ② 停止线这么多米时出现（比 ② 开始倒数早，灯本身远远就看得见）
export const REVEAL = { lightAhead: 100 };

export const TIPS = [
  // F1：第 1 段教学段的七条（overtake / red99 / cam / license / heat / tail / turn）搬到了 story1.js 的 PACK.tips。
  // 下面是公共的说明框：每段的 PACK.keepTips 列出留哪几条（不写 = 全留），PACK.tips 是这一段自己的（排在这些前面）。
  // 狂飙：车速 > 3 米/秒时违章每秒攒 1，4 秒一档、最多 4 档（16 秒拉满），极速 = 限速 × 1.5 + 最多 14 米/秒；
  //    守规矩超过 3 秒开始往回掉（每秒 6）；被拍、被罚清零，撞车剩 30%（config.js rush）。画面上速度线随档位变多（fx.js）
  { id: 'rush', on: 'cue.rush1', prio: 2, once: true,
    title: '狂飙', body: '一直违章着开，极速会一点点往上涨（时速表上那根粗线往右走）：每 4 秒涨一档、一档 +14 km/h，最多 4 档。守规矩 3 秒以上就往回掉，被拍、被罚清零，撞车只剩三成。' },   // FIXUI：按规则改字（加成是连续涨的、一档 = 3.5 米/秒 = 14 km/h；补上撞车剩 30%）

  // ================= D9b：后半程的新机制（once：每个浏览器只出一次；上面教学段的每次玩前段都出） =================
  // 堵车：jamPlan 两处必有（2450~2470、2730~2760 为中心）+ 隧道里 50%；堵车路段里同向两条道（2、3）排满车，按 jamSpeed 7 米/秒（28 km/h）挪，
  //    应急车道里可能有一辆同样慢的车（jamCrawlers 1），还有故障车（W.broken，lane 4，不动）；对向车道不堵（onc 不受 jamSpeed 管）。
  //    借对向 = wrong（扣 3 分 / 条每秒 +12），应急车道 = emerg（扣 2 分 / 条每秒 +9）；只有被警察拦下才扣分。撞车不扣分、只让车变破变慢（config.js）；WRECK：第 1~5 段只剩架子再撞一次就散。
  //    触发：story.js 在离第一处堵车队伍的起点（W.jams[i].a）STORY.jamTipAhead 米时发 cue.jamAhead。放慢：这时车速 80~140 km/h，离队尾 4~6 秒，要读完再选道
  { id: 'jam', on: 'cue.jamAhead', slow: true, prio: 3, once: true,
    title: '堵车', body: '前面两条道都堵死了。往左（A）压线走对面的车道，或往右（D）开上应急车道，都能绕过去，都算违章。对面会来车，应急车道上也可能停着车；撞上不扣分，车会变破、变慢。' },
  // 应急车道：x > 3.5 且不在被拦 / 刚放行的宽限里就是 emerg（扣 2 分、条每秒 +9，比超速 5、严重超速 8 涨得快）；
  //    路口前 80 米到路口后 25 米没有（empAt），开到头自动并回 3 道（logic.js「应急车道到头了，已自动并回」）；被跟着时任何违章 → 亮灯拦停（copsStep spot）
  { id: 'emerg', on: 'vioStart', test: (e) => e.key === 'emerg', prio: 2, once: true,
    title: '应急车道', body: '走应急车道算违章，「被盯上」的条涨得比超速还快。被警车跟着时走，它就亮灯拦你、开罚单。路口前后没有应急车道，开到头会自动并回来。' },
  // 藏着的警车：copPlan 的 covers 里 board（广告牌后）/ pier（桥墩后）：copVis 90 米才看得见（open 明停的 110 米）；
  //    导航漏报 missRate 12%（和遮挡无关）。触发：story.js 第一次有一辆 board / pier 后面的警车进了看得见的距离（cue.hiddenCop，带 cop 编号，标记跟着它）
  { id: 'hidden', on: 'cue.hiddenCop', mark: 'cop', prio: 3, once: true,
    title: '藏着的警车', body: '有的警车躲在广告牌、桥墩后面，比明停的晚一点才看得见。开过它的时候条过了红线，它一样开出来跟着你。' },
  // 导航报警察：每辆随机警车 88% 会被报（missRate 12%）；报的时刻在离它 330~430 米处（教学段里的挪到 660 米），文字里的距离 = 真位置 − 你的位置（取整到 10 米），
  //    所以报了的是准的；另外约 15% 的播报是空报（那附近 140 米内没有警车，intel.fakeRate）。教学段那辆明停的不报（scriptCops missed）
  { id: 'intel', on: 'intel', prio: 2, once: true,
    title: '导航报警察', body: '导航会提前几百米报「前方 × 米有警察」，报了的距离是准的。可它不是每辆都报，偶尔也会报了那里却没有。' },
  // 无证驾驶：驾照扣到 0 → unlicensed（logic.js giveTicket / handleCam 发 unlic）。之后被警察开罚单 → 带走（arrest）；
  //    闯红灯被电子眼拍到 → 带走；跟车的门槛从 25 降到 8（tailBarUnlic，HUD 上「跟车」红线跟着挪）
  { id: 'unlic', on: 'unlic', prio: 6, preempt: true, dur: 6.5, keep: 20, once: true,
    title: '无证驾驶', body: '驾照扣光了。现在再被警察拦下，或者闯红灯被电子眼拍到，就会被带走。警车也更容易跟上你：条过了 8 就跟（「跟车」那根红线往左挪了）。' },
  // 被跟上（后半程）：和教学段的【被跟上了】同一条规则（tailBase 10 + tailExtra 5、tailGrace 4）；教学段被跟过、这一局已经出过那条就不出（unless）；
  //    只管随机警车（教学段那辆的 tail 由上面的 tail 条目管）
  { id: 'tail2', on: 'tail', unless: ['tail'], prio: 5, preempt: true, once: true,
    test: (e, T) => !T.game.G.cops.some((o) => o.script && o.id === e.cop),
    title: '被跟上了', body: '它会跟你 10~15 秒。赶紧降到限速以下，别压线、别走应急车道、别闯红灯，它就自己走；再违章，它就亮灯拦你、开罚单。' },
];
