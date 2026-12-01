// 剧情第 1 段「送机场」（新手教学关）的文字：开车时的话、真心话、进段导航、卡片、倒计时一栏、教学段的话、教学段的说明框。
// 关卡框架（levels.js 的 applyPack）在建 HUD / 剧情层之前把它写进 lines.js / tipsconfig.js 的公共表。
// 规则（和 lines.js 开头一样）：车在动时说的话每句不超过 10 个字；长句、真心话只在车停着的时候说；{limit} 限速、{pts} 扣分、{n} 秒数。
// 教学段的触发在 story.js 的「新手教学段」一节（按 level.prologue 走），这里只有文字。

// 开车时的吐槽：只写这一段和公共表（lines.js 的 BARKS）不一样的触发
const BARKS1 = {
  start:          { lines: ['麻烦你了啊。', '安全第一哈。', '不急不急。'] },
  fifteen:        { lines: ['来不及了来不及了'] },                    // 离停止值机还剩 15 秒
  deadlineMissed: { lines: ['晚几分钟没事吧', '说不定还能补办'] },     // 倒计时到零（D7：他们以为只是晚了一点）
  airport:        { lines: ['看见航站楼了！'] },
};

// 停车时的真心话：每局每句最多一次，按顺序；每句两拍，中间停一下。
// 只在车停着的时候说（等红灯、堵车、被拦）。说到一半闯红灯起步，没说完的那一拍变成前几个字 + 「——啊啊啊啊」。
// D7：加长版守规矩开一局停 3~5 次够开口的红灯（再加上堵车、被拦），所以写了 7 句，按顺序走路通的小线：
//   家里 → 工作 → 合租 → 他自己（每道题看三遍，给结尾看错时间铺一下）→ 赶不上也行（第 5 句，守规矩开大多能听到）→ 再停的话：住处、工资。
const HONEST1 = [
  ['我三年没回去过年了。', '今年我妈问都没问我回不回。'],
  ['我跟家里说我在一家大公司上班。', '……楼确实挺大的。'],
  ['合租三年，我好像没问过你老家在哪。', '……你也没问过我。'],
  ['我从小考试都提前交卷。', '每道题看三遍。'],
  ['其实赶不上也行。', '我就是不想再改签了。'],
  ['我跟他们说我住两居室。', '也没说错，另一间住的是你。'],
  ['我爸肯定要问工资。', '我准备说个整数。'],
];

// D7：进入每一段时导航说的一句（只出现在 HUD 消息栏，不出气泡）。下标 = 后半程第几段（level1.js 的 CONFIG.segs 去掉教学段）。
const NAV1 = [
  '导航：前方三个路口，均有电子眼。',          // 市区：红绿灯、摄像头——停还是闯（D9a：D8 起市区只剩 3 个路口）
  '导航：快速路限速一百，注意交警。',          // 快速路：超速、警车跟车
  '导航：前方拥堵，请勿占用应急车道。',        // 机场高速：两处堵车——排队还是借道
  '导航：即将进入隧道，请勿变道。',            // 隧道：可能再堵一处，没有警察
  '导航：前方两个路口后到达机场。',            // 机场路：最后两个路口 + 摄像头
];

// 关卡流程的卡片（没写的键用 lines.js 的公共 CARDS）
const CARDS1 = {
  // D9b：skip 那一行只有开到过转折点的人才看得到（标题、结算卡、失败卡上都有，按 T 切换，记在浏览器里）
  title: { title: '第 1 段　送机场', hint: '空格 / 回车 开始　　L 看以前的对局', skip: '跳过教学段（从市区开始）：', skipOn: '开', skipOff: '关' },
  opening: {
    lines: [
      '年前最后一个工作日。',
      '路通把订单上的时间看了三遍：来得及，只要快。',
      '奶蛙看了一眼时间，挂挡。',
    ],
    hint: '空格 / 回车 出发',
  },
  // 被交警带走（无证驾驶又被拦）
  arrested: {
    id: 'arrested',
    lines: ['奶蛙被带走了。', '路通坐在路边，把书翻到了下一页。'],
    hint: '空格 / R　再来一次　　V 看这一局的回放　　L 所有对局',
  },
  // 到达以后的结尾，按空格一张一张往下翻。字段的意思见 lines.js 的 CARDS.ending 说明。
  // D7 新结尾：怎么开都赶不上——出发的时候值机就已经关了，路通把订单上的起飞时间当成了停止值机的时间。
  ending: [
    { id: 'arrive',   text: '到了。两个人拖着箱子冲进航站楼。' },
    { id: 'counter',  pic: false, board: true, text: '值机柜台。', say: { who: '柜台', text: '这班停止值机四十多分钟了。' } },
    { id: 'misread',  pic: false, slip: true, text: '路通又看了一遍订单。', say: [
      { who: '路通', text: '……我一直看的是起飞时间。' },
      { who: '路通', onTime: '我们还早到了 {n} 秒。', late: '我们也就晚了 {n} 秒。' },
    ] },
    { id: 'after',    pic: false, laugh: true, text: '奶蛙又是那张脸，好像什么都没发生过。', say: { who: '路通', text: '……你刚才笑了？' } },
    { id: 'rebook',   pic: false, text: '改签了。明天，同一时间。', phone: { from: '航空公司', msg: '您已改签至明天 {dep} {no} 航班，请提前办理值机。' } },
    { id: 'kiosk',    img: 'kiosk_a', text: '航站楼旁边的小卖部。两个人站着吃烤肠。' },
    { id: 'tomorrow', pic: false, text: '', say: { who: '路通', text: '要不我就在这儿等到明天吧。' } },
    { id: 'pull',     text: '奶蛙没说话，拉着他上了车。' },
    { id: 'reroute',  text: '', say: { who: '导航', text: '已重新规划路线，全程 1800 公里。' } },
  ],
  // 值机柜台出发屏上的字（航班号等在 FLIGHT）
  board: { head: '国内出发', cols: ['航班', '目的地', '计划起飞', '状态'], status: '已停止值机', statusGone: '已起飞', sign: '本柜台已停止办理' },
  // 订单（misread 卡）
  slip: { head: '订单详情', depLabel: '起飞', passenger: '乘机人　路通', note: '' },   // note：订单下面的一行小字（空 = 不显示）
  // 最后的结算卡（D7：不再判「赶上 / 没赶上」——本来就赶不上）。只写这一段的标题和那句事实，别的用公共的
  result: {
    title: '第 1 段　完',
    fact: '值机柜台在你们出发前四十分钟就停止值机了。',
  },
};

// HUD 上限时一栏的文字（D7：arriveEarly / arriveLate 是到达时 HUD 消息栏的那一条，{n} = 秒数）
const DEADLINE1 = { label: '离停止值机', missed: '已停止值机', dest: '机场', arriveEarly: '到达机场，倒计时还剩 {n} 秒', arriveLate: '到达机场，倒计时过了 {n} 秒' };

// D9a：新手教学段（前 660 米，没有倒计时）路通的话和转折点导航那句。触发在 story.js 的「新手教学段」一节。
// 车在动时说的几句比 BARKS 的 10 字略长（开发者定的原话），车速慢（跟慢车、停红灯前后）或者在放慢里说。
// {n}：秒数（整数）。导航那句用的是导航气泡（黑底白字）。
const TUTORIAL1 = {
  start:        '六点四十的飞机，时间够。慢慢开。',    // 开局（代替 BARKS.start；从转折点开局时照旧说 BARKS.start）
  slowFollow:   '双实线，不能超。跟着吧。',            // ① 跟在两辆慢车后面约 3 秒
  slowOvertook: '……刚才那是双实线。',                  // ① 压线超过去了
  slowWaited:   '看，等一下就好了。',                  // ① 一直跟着，等到它们拐走
  red99Arrive:  '红灯。',                              // ② 灯开始数
  red99Long:    '九十九秒……这个路口怎么这么长。',      // ② 停稳约 2 秒
  red99Ran:     '那是红灯！……算了，没人。',            // ② 闯了
  red99Green:   '你看，守规矩也没多久。',              // ② 一直等到绿灯
  camArrive:    '这个路口有电子眼。',                  // ③ 灯开始数
  camWaited:    '对，这个得等。',                      // ③ 停下等到绿灯
  copSee:       '前面有警察，慢点。',                  // ④ 看见路边的警车
  copPassed:    '看见没，慢慢开就没事。',              // ④ 没被跟，开过去了
  turnNav:      '前方机场高速拥堵。按限速行驶，预计迟到 {n} 秒。',   // 转折点：导航（n = 快照的 lawfulLate 取整）
  turnLate:     '……来不及了。',                        // 转折点：路通
  turnFaster:   '那个，稍微快一点？',                  // 转折点：隔一拍
  gain:         '省了约 {n} 秒',                       // ① 超过去 / ② 闯过去：HUD 消息栏里的小字
};

// 说明框（tipsconfig.js 的格式）：教学段四件事和转折点。数字和 prototypes\_test\src_d4\config.js / logic.js、level1.js 一致。
// 排在公共说明框（tipsconfig.js 的 TIPS：狂飙、堵车、应急车道……）前面，和搬过来之前的顺序一样。
const TIPS1 = [
  // ① 慢车：跟着 3 秒路通说「双实线」，再过 2 秒出这条。A / ← 往左换道（main.js 的 KEYMAP），D / → 往右
  { id: 'overtake', on: 'cue.slowFollow', slow: true, until: ['beat.slow.cross', 'beat.slow.leave'],
    title: '压线超车', body: '按 A（或 ←）压过双实线，借对面的车道超过去，超完按 D 回来。这算违章，但这里没有警察，没人管。' },
  // ② 99 秒红灯：停稳约 4 秒（车停着，不放慢）。停在红灯前踩油门就不再被「按住」（logic.js held）
  { id: 'red99', on: 'cue.red99Wait', until: ['beat.red99.ran', 'beat.red99.green'],
    title: '闯红灯', body: '这个路口没有电子眼，也没有横向来车。按住 W 冲过去，没人罚你。' },
  // ③ 电子眼：redCamChance 20%，这一关第一次闯一定拍到（firstCamSure）；拍到扣 ptsRed = 3 分
  { id: 'cam', on: 'beat.redcam.arrive', slow: true, until: ['beat.redcam.ran', 'beat.redcam.green'],
    title: '电子眼', body: '挂着「红灯拍」牌子的路口有电子眼。闯红灯可能被拍到，拍到扣 3 分。' },
  // 驾照：license 10；扣到 0 → 无证（unlicensed）；无证时被警察拦下开罚单、或被电子眼拍到 → 带走（logic.js giveTicket / handleCam）
  { id: 'license', on: ['beat.redcam.cam', 'beat.redcam.passed'], keep: 30, test: (e) => (e.what === 'cam' ? e.result === 'caught' : !e.onRed),
    title: '驾照', body: '一共 10 分，被拍、被罚都扣。扣光就成了无证驾驶，这时再被警察拦下或被电子眼拍到，就会被带走。' },
  // ④ 被盯上：违章时条涨（超速 5 / 严重超速 8 / 逆行 12 每秒，闯红灯一下 +25），守规矩时每秒落 5；
  //    开过停着的警车时条 ≥ tailBar（25，HUD 上「跟车」那根红线）它就开出来跟着（无证时 8）
  { id: 'heat', on: 'beat.cop.see', slow: true, mark: 'cop', dur: 6, prio: 4, preempt: true, until: ['beat.cop.tail'],
    title: '被盯上', body: '超速、压线、闯红灯时这根条会涨，守规矩时慢慢落回去。开过警车时条过了「跟车」那根红线，它就开出来跟着你。' },
  // 被跟：tailBase 10 + tailExtra 5 → 10~15 秒；跟上后 tailGrace 4 秒内的违章不算；之后再违章 → 亮灯、拦停、罚单；撑过去 → 走，条 × 0.25
  { id: 'tail', on: 'beat.cop.tail', prio: 5, preempt: true, until: ['beat.cop.chase', 'beat.cop.tailok'],
    title: '被跟上了', body: '它会跟你 10~15 秒。赶紧降到限速以下，别压线、别闯红灯，它就自己走；再违章，它就亮灯拦你、开罚单。' },
  // 转折点（从转折点开局时 skipped = true，不演）
  { id: 'turn', on: 'prologueEnd', test: (e) => !e.skipped, slow: true, prio: 9, preempt: true, dur: 6.5,
    title: '从这里开始', body: '倒计时出现了。守规矩一定迟到。怎么开，你自己定。' },
];

export const PACK = {
  barks: BARKS1,
  honest: HONEST1,
  nav: NAV1,
  cards: CARDS1,
  deadlineText: DEADLINE1,
  tutorial: TUTORIAL1,
  tips: TIPS1,            // 公共说明框全部保留（keepTips 不写 = 全留）
};
