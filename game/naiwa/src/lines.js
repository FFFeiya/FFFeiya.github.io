// 各段共用的文字表（对白、卡片、倒计时一栏）。F1：每一段自己的文字在 story<N>.js 的 PACK 里（第 1 段在 story1.js），
// 关卡框架（levels.js 的 applyPack）开局前把它写进这里导出的对象；story.js / hud.js / dialogue.js / tips.js 只读这些对象。
// 这里留的是没写的段也能用的公共部分（开车时的大部分吐槽、结算卡的格式、提示键）。
// 规则：
//   - 车在动的时候说的话（BARKS）每句不超过 10 个字，开车的人来不及读长句。
//   - 长句、真心话只在车停着的时候说（HONEST）。
//   - 每个触发给几句，随机挑一句，不会连着两次挑同一句。
//   - {limit} 会换成当前限速（汉字，如「六十」）；{pts} 换成这次扣的分（如「两」）。
// 说话人：路通（乘客）、导航、老费（交警）。奶蛙不说话。

export const SPEAKERS = { lutong: '路通', nav: '导航', laofei: '老费' };

// 开车时的吐槽：触发名 → { who（说话人，默认路通）, lines: [...] }
export const BARKS = {
  start:          { lines: [] },                                     // 开车那一刻（每段自己写）
  speedFirst:     { lines: ['限速{limit}。'] },                       // 第一次超速
  speedAgain:     { lines: ['限速{limit}！', '限速{limit}的……'] },     // 以后再超速
  speedFar:       { lines: ['慢点慢点慢点', '表盘到头了', '这车能开这么快？'] },
  redRun:         { lines: ['红灯红灯红——', '那是红的！', '红的红的！'] },
  wrongLane:      { lines: ['这是对面的道！', '对面有车！', '我们在逆行吧？'] },
  emergLane:      { lines: ['这条不能走吧？', '这是应急车道……'] },
  nearMiss:       { lines: ['我看见他牙了', '后视镜还在吗', '他在骂我们吧'] },
  crash:          { lines: ['我箱子！', '我眼镜呢', '没事没事没事'] },
  camCaught:      { lines: ['它闪了一下。', '拍到了吧？'] },
  camEscaped:     { lines: ['刚才是不是闪了？', '没拍到吧？'] },
  tail:           { lines: ['后面那个是警车吧', '别看后视镜', '他跟着我们呢'] },
  chase:          { lines: ['灯亮了灯亮了', '他在闪灯！'] },
  tailOk:         { lines: ['走了走了走了', '我腿软了'] },
  ticket:         { lines: ['{pts}分啊……'] },                         // 被开罚单以后，用真实扣分
  unlic:          { lines: ['驾照……没了？'] },
  jamStuck:       { lines: ['这下完了。', '前面全是车。', '又堵上了。'] },   // 停在堵车里（每处堵车第一次停住）
  jamLong:        { lines: ['我们动过吗？', '前面那车熄火了吧', '我下去走吧？', '这比走路还慢吧'] },   // D7：堵车段 / 隧道里连续挪了 STORY.crawlSec 秒
  jamBypass:      { lines: ['还能这样？', '这也行？'] },              // 借对向 / 应急车道过了堵车
  tunnel:         { lines: ['这里面有摄像头吗', '信号没了。', '隧道里能换道吗'] },   // 进隧道
  tunnelOut:      { lines: ['出来了出来了', '亮了。'] },               // D7：出隧道
  fifteen:        { lines: [] },                                     // 倒计时还剩 15 秒（每段自己写）
  deadlineMissed: { lines: [] },                                     // 倒计时到零（每段自己写）
  airport:        { lines: [] },                                     // 离终点 STORY.airportSight 米（每段自己写）
  // 交警老费：靠边停下来以后
  laofeiFirst:    { who: 'laofei', lines: ['驾照。'] },
  laofeiAgain:    { who: 'laofei', lines: ['又是你。'] },
  // 导航：规则自己报的「前方 N 米有警察」原样显示，这里只是说话人
  nav:            { who: 'nav', lines: [] },
};

// 停车时的真心话（每段自己写，story<N>.js 的 PACK.honest）：每局每句最多一次，按顺序；每句两拍 [第一拍, 第二拍]，中间停一下。
// 只在车停着的时候说（等红灯、堵车、被拦，或这一段 PACK.honestAt 说可以的地方）。说到一半闯红灯起步，没说完的那一拍变成前几个字 + 「——啊啊啊啊」。
export const HONEST = [];

// 进入每一段时导航说的一句（每段自己写，PACK.nav；只出现在 HUD 消息栏，不出气泡）。下标 = 后半程第几段（CONFIG.segs 去掉教学段）。
export const SECTION_NAV = [];

// D7：航班信息（值机柜台的出发屏、订单、改签短信共用）。航班号、目的地、时间都是占位，改这里就行。
export const FLIGHT = {
  no: 'ZZ3172', dest: '兰州', dep: '18:40',
  others: [   // 出发屏上的其他几班（只是背景）
    ['ZZ3168', '成都', '18:25', '正在登机'],
    ['ZZ3180', '哈尔滨', '19:05', '正在值机'],
    ['ZZ3191', '西安', '19:30', '正在值机'],
  ],
};

// 关卡流程的卡片
export const CARDS = {
  // 标题卡：title 空 = 用登记表的「第 N 段　标题」（levels.js）。skip 那一行只有有教学段、开到过转折点的人才看得到（第 1 段）
  title: { title: '', hint: '空格 / 回车 开始　　L 看以前的对局', skip: '', skipOn: '开', skipOff: '关' },
  // 开场卡：lines 空 = 没有开场卡（标题卡按空格直接开车）
  opening: { lines: [], hint: '空格 / 回车 出发' },
  // 被交警带走（无证驾驶又被拦）：每段可以换 lines（id 也是图片槽）
  arrested: {
    id: 'arrested',
    lines: ['奶蛙被带走了。'],
    hint: '空格 / R　再来一次　　V 看这一局的回放　　L 所有对局',
  },
  // 到达以后的结尾，按空格一张一张往下翻。id 是卡片的名字，也是图片槽：放一张 demo/pics/<id>.png 就会显示（没有就显示占位框）。
  // 字段：
  //   pic: false   这张卡没有图片槽（出发屏、订单、短信是 HTML 画的）
  //   board: true  画值机柜台的出发屏（航班信息在上面的 FLIGHT）；slip: true 画订单（起飞时间圈出来）
  //   phone        显示成手机消息（翻到这张时手机震一下）
  //   say          卡片上的台词，一句 { who, text } 或几句 [ ... ]；onTime / late：到达时倒计时还没到零 / 已经过了零用哪一句
  //                {n} 换成比倒计时早 / 晚的秒数（一位小数）
  //   laugh: true  翻到这张卡之前先放奶蛙大笑（整屏插入镜头 LaughCut，见 NOTES「大笑兼用卡」）
  //   when: 'late' / 'onTime'  只在没赶上 / 赶上时出这张（F1，第 4 段的写法）
  //   textEarly / textLate     赶上 / 没赶上时换正文（F1，第 7 段的写法；没写就用 text）
  ending: [],
  board: { head: '国内出发', cols: ['航班', '目的地', '计划起飞', '状态'], status: '已停止值机', statusGone: '已起飞', sign: '本柜台已停止办理' },
  slip: { head: '订单详情', depLabel: '起飞', passenger: '乘机人　路通', note: '' },
  // 最后的结算卡。title 空 = 「第 N 段　完」；fact 空 = 不显示那句事实
  result: {
    title: '',
    time: '用时 {time} 秒',
    early: '比倒计时早 {n} 秒',
    lateBy: '比倒计时晚 {n} 秒',
    fact: '',
    license: '驾照剩 {lic} 分',
    unlicensed: '驾照已吊销',
    // D9b：违章当成绩（结算卡和失败卡都有）。{n} 违章次数、{m} 被看见次数（电子眼拍到 + 警察开罚单）；数法见 NOTES D9b
    score: '违章 {n} 次，被看见 {m} 次',
    scoreParts: ['闯红灯 {red} 次（被拍 {redCaught} 次）', '压线逆行 {wrong} 次', '超速 {spd} 段', '走应急车道 {emerg} 次', '扣了 {pts} 分'],
    // {x} 秒数（一位小数）；导航预计 = 转折点时守规矩开到终点要的秒数（{est}）
    navFaster: '比导航预计的快 {x} 秒',
    navSlower: '比导航预计的慢 {x} 秒',
    ticketsHead: '罚单',
    ticketLine: '{when}　{what}　{pts}',   // 一条罚单
    ticketAt: '第 {t} 秒',                 // D9b：转折点之后的罚单（从转折点算，和「用时」一样）
    ticketPro: '教学段',                    // D9b：教学段（转折点之前）里的罚单
    ptsText: '扣 {pts} 分',
    ptsNone: '不扣分（已无证）',
    noTickets: '一张罚单都没有。',
    hint: '空格 / R　再来一次　　V 看这一局的回放　　L 所有对局',
  },
  next: '空格　继续',
};

// HUD 上限时一栏的文字（每段自己写，PACK.deadlineText；dest 是目的地那一格）
// D7：arriveEarly / arriveLate 是到达时 HUD 消息栏的那一条（替换 game.js 的「准时到达机场 / 到了，但是迟到了」），{n} = 秒数
export const DEADLINE_TEXT = { label: '倒计时', missed: '倒计时到了', dest: '终点', arriveEarly: '到了，倒计时还剩 {n} 秒', arriveLate: '到了，倒计时过了 {n} 秒' };

// 新手教学段路通的话（只有第 1 段有，story1.js 的 PACK.tutorial；触发在 story.js 的「新手教学段」一节）
export const TUTORIAL = {};

// D9a：出发屏下面那一行（hud.js）。{n} = 按规矩开比倒计时晚几秒（整数）
export const LAWFUL_TEXT = { late: '按规矩开：迟到 {n} 秒', ok: '按规矩开：来得及' };