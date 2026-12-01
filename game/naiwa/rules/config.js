/* ============================================================
   所有可调数值都在这里。单位：距离 米，速度 米/秒，时间 秒。
   屏幕上显示的时速 = 米/秒 x kmhPerMs。
   ============================================================ */
var CONFIG = {
  // ---------- 一局 ----------
  dt: 1 / 60,               // 逻辑固定步长（秒）
  trackLen: 1800,           // 赛道总长（米），守规矩全程目标 140 到 160 秒
  countdown: 3,             // 开局倒计时（秒）
  tCap: 300,                // 一局最长时间（秒），超过算未完赛（只用于收尾模拟）
  startZ: [0, 0, -10, -10], // 起跑格的前后位置（4 个格，种子决定谁站哪格）

  // ---------- 速度 ----------
  speedLimit: 20,           // 仅作参考；实际限速按路段取（见 segs[].limit）
  brakeMinSpeed: 5,         // 刹车后的最低速度（红灯前可刹到 0）
  accelNormal: 5.0,         // 低于巡航速度时的加速度
  accelGas: 5.0,            // 按 W 在限速以上继续提速的加速度
  coastDecel: 5.0,          // 松开 W 后从超速自然回落的减速度
  brakeDecel: 11,           // 刹车减速度
  speedTolerance: 0.04,     // 超过限速多少比例才算超速（4%）
  severeRatio: 1.25,        // 超过限速的多少倍算严重超速
  kmhPerMs: 4,              // 显示用：米/秒 换算成时速的系数（20 -> 60）
  laneChangeTime: 0.15,     // 换道过渡时间
  limitFade: 80,            // 进入限速更低的路段后，限速在这么多米内逐渐降下来（给刹车留时间）

  // ---------- 越野越快（连续违章的“狂飙”加成） ----------
  rush: {
    topMul: 1.5,            // 不带加成时，按住 W 能到的最高速度 = 限速 x 这个数
    extra: 14,              // 加成拉满时，最高速度再增加多少（米/秒）
    fullSec: 16,            // 连续违章多少秒加成拉满
    tierSec: 4,             // 每多少秒算一档（显示用，共 fullSec / tierSec 档）
    minV: 3,                // 车速低于这个（米/秒）时违章不攒狂飙：停在对向车道里不算在飙
    grace: 3,               // 守规矩超过这么多秒，加成开始回落
    dropRate: 6,            // 回落速度：每秒扣掉多少“违章秒”
    crashKeep: 0.3,         // 撞车后保留多少加成
    dmgSlow: 0.055          // 每撞一次，最高速度再降这个比例（最低保留 dmgFloor）
  },
  dmgFloor: 0.42,           // 破车最低保留的最高速度比例
  dmgMax: 5,                // 车况最高等级（5 = 只剩个架子）

  // ---------- 车与碰撞 ----------
  carLen: 4.8,              // 普通车的车长（米，画面与判定共用）
  carW: 1.9,                // 普通车的车宽（米）
  truckLen: 11,             // 大货车车长（米）
  truckW: 2.5,              // 大货车车宽（米）
  crossLen: 4.4,            // 路口横向车的车长（沿车道横向，米）
  crossW: 1.9,              // 路口横向车的车宽（沿前进方向，米）
  hitShrinkZ: 0.3,          // 碰撞盒前后各收这么多米
  hitShrinkX: 0.1,          // 碰撞盒左右各收这么多米
  warnMargin: 0,            // 盲区提示：相邻车道有车与自己车身前后重叠（再加这点余量，米）就亮提示
  sideBack: 10,             // 换道安全检查：目标道里身后多少米内有车算不安全
  sideFront: 12,            // 换道安全检查：目标道里身前多少米内有车算不安全
  slideTime: 1.2,           // 撞车后打滑时间
  slideSpeed: 7,            // 打滑时的速度
  slideTimeHead: 1.9,       // 对向迎头相撞的打滑时间（更长）
  slideSpeedHead: 4,        // 对向迎头相撞的打滑速度
  invulnExtra: 0.7,         // 打滑结束后额外无敌时间

  // ---------- 驾照与扣分（撞车不扣分，只让车变破变慢；WRECK：关卡写了 wreckFrame 时架子再撞一次出局） ----------
  license: 10,              // 初始驾照分，扣光进入“无证驾驶”，无证时再被拦就被带走出局
  ptsSpeed: 2,              // 超速
  megaRatio: 1.7,           // 超过限速的这么多倍，算飙得离谱，罚得更重
  ptsMega: 4,               // 飙得离谱的罚分
  ptsSevere: 3,             // 严重超速
  ptsWrong: 3,              // 逆行（压双实线借对向车道）
  ptsRed: 3,                // 闯红灯
  ptsEmerg: 2,              // 应急车道

  // ---------- “被盯上”的条（0 到 100）：只决定经过警车时它理不理你 ----------
  barSpeed: 5,              // 超速时每秒上涨
  barSevere: 8,             // 严重超速时每秒上涨
  barWrong: 12,             // 逆行时每秒上涨
  barEmerg: 9,              // 应急车道时每秒上涨
  barRed: 8,                // 闯红灯后在路口里每秒上涨
  barRedBump: 25,           // 闯红灯瞬间一次性加多少
  barDecay: 5,              // 守规矩时每秒回落
  barAfterBust: 0.5,        // 被罚后条乘以这个数
  barAfterTail: 0.25,       // 装乖撑过去、警车离开后条乘以这个数（清零一大截）
  barAfterLure: 0.5,        // 警车被别人引走后条乘以这个数

  // ---------- 警察：停在路边，带着较高的条经过时开出来跟着你 ----------
  tailBar: 25,              // 经过警车时条达到这么高，它就开出来跟着（低于它则不理）
  tailBarUnlic: 8,          // 无证驾驶时，警车更起疑：条达到这么高就跟
  tailBase: 10,             // 被跟的最短时长（秒，条刚到 tailBar 时）
  tailExtra: 5,             // 条满（100）时再增加的时长（秒），所以是 10 到 15 秒
  tailGrace: 4.0,           // 警车刚开出来的这几秒里，违章还不算（给你反应、刹车的时间）
  tailGap: 6.5,             // 警车跟在被跟车后面的车距（中心到中心）
  copSeeFront: 75,          // 跟着别人的警车：它前方多少米内的违章它看得到（看到就丢下原目标去追）
  copSeeBack: 14,           // 它身后多少米内的违章也看得到
  lureVioT: 0.5,            // 别的车违章持续多久才会被警车注意到（秒）
  warnTime: 0.5,            // 警灯亮起到强制靠边之间的秒数（演出要快）
  stopHold: 1.0,            // 停稳后停留（开罚单）的秒数
  copMaxV: 60,              // 警车追人的最高车速
  copAccel: 16,             // 警车加速度
  copBrake: 40,             // 警车刹车减速度
  copStopTimeout: 4,        // 被拦后超过这么多秒还没停稳（进不了应急车道），就地停下开罚单。原来是 9，慢慢蹭 9 秒太闷
  copBusyMax: 45,           // 保险：一辆警车连续忙（跟/警告/拦停/罚单/离开）超过这么多秒，强制放人并让它走
  pullMax: 17,              // 保险：被拦超过这么多秒还没结束，强制放人
  pulloverDecel: 16,        // 被拦后靠边停车的减速度
  pulloverCrawl: 9,         // 被拦后还没进到应急车道（或应急车道还没出现）时，先慢到这个速度继续走
  pulloverGrace: 3,         // 被拦完起步后，应急车道不算违章的宽限秒数
  copCoolTime: 1.5,           // 被警察处理完（罚了或放过）后这么多秒内，不会再被别的警车跟
  winAhead: 420,            // 看得到“前面有人被拦”的距离（提示用）
  copVis: { open: 110, pier: 90, board: 90, bend: 52, hill: 48 },   // 不同遮挡物后的警车，走到多近才看得见（米）。open = 路边明摆着停着
  // 每段路的警车数 [最少, 最多]。分布不均：市区多，高速少，山路很少
  copPlan: [
    { a: 0,    b: 640,  n: [3, 4], covers: ['open', 'open', 'board', 'pier'] },
    { a: 640,  b: 1260, n: [0, 1], covers: ['open'] },
    { a: 1260, b: 1800, n: [2, 2], covers: ['bend', 'hill', 'open'] }
  ],
  copMinZ: 100,             // 第一辆警车最早出现的位置
  copNoZone: [880, 1140],   // 这一段（隧道及其出入口附近）不放警车

  // ---------- 不太准的导航情报 ----------
  intel: {
    missRate: 0.12,         // 警察没被报的比例
    fakeRate: 0.15,         // 播报里空报的比例
    lead: [330, 430],       // 播报时离警察还有多少米（范围）
    show: 7                 // 屏幕上情报保留几秒
  },

  // ---------- 路口与红绿灯（只在市区） ----------
  interZ: [150, 310, 470],  // 路口大致位置
  interJitter: 15,          // 路口位置随机抖动
  intLen: 16,               // 路口的长度（停止线到路口另一头）
  lightGreen: 8,            // 绿灯秒数
  lightYellow: 2.5,         // 黄灯秒数
  lightRed: 15,             // 红灯秒数
  redCamChance: 20,        // 闯红灯被路口摄像头拍到的概率（%），固定，和条无关
  stopMargin: 4,            // 停车时车中心离停止线的距离
  holdWindow: 60,           // 离停止线这么近且停住了，就自动保持到绿灯
  redContextDist: 90,       // 离路口这么近且灯不是绿的，刹车才允许刹到 0
  closeBefore: 80,          // 应急车道在路口前多少米消失
  closeAfter: 25,           // 应急车道在路口后多少米恢复
  emergMergeLead: 6,        // 应急车道里的车，离消失点多少米时被迫并回

  // ---------- 路口横向车流 ----------
  crossGapMin: 1.9,
  crossGapMax: 4.6,
  crossSpeed: 4.2,
  crossStart: -7.5,
  crossEnd: 11.5,
  crossLead: 0.8,
  crossTail: 0.4,
  crossRowNear: 6,
  crossRowFar: 12.5,

  // ---------- 车流 ----------
  jamSpeed: 7,              // 堵车路段里所有车的速度
  slowStart: 70,            // 慢车从这里开始布置（位置按“出发点”算，被追上后才遇到）
  slowEndMul: 0.5,          // 慢车出发点布置到赛道长度的多少倍
  slowGapMin: 24,           // 相邻慢车最小间距（出发点上）
  slowGapMax: 78,           // 最大间距
  slowDensity: [1, 0.8, 1.6],   // 各段路的间距倍数（越小车越多）：市区、高速、山路
  slowPairGap: 45,          // 间距小于此值的两辆慢车必须同一道
  slowSameGap: 16,          // 同一道里两车最小间距
  truckRatio: 0.2,          // 慢车里大货车的比例
  truckExtra: 6.2,          // 大货车比普通车多出来的长度（米）
  patrolK: 0.3,             // 慢车出发点 = 想遇到它的位置 x 这个系数
  onSpeeds: [15, 13],       // 对向两条道的车速
  onStart: 90,
  onGapMin: 230,            // 对向车同道最小间距
  onGapMax: 640,
  onGapMul: [1, 1, 1.4],    // 对向间距各段倍数（山路偶尔才冒出一辆）
  brokenMin: 1,
  brokenMax: 2,
  brokenOpenMargin: 30,
  brokenCloseMargin: 50,

  // ---------- 堵车路段（缩短：守规矩的车每处最多耽误十几秒） ----------
  jamPlan: [
    { a: 530,  b: 570,  p: 1 },    // 市区尾
    { a: 700,  b: 800,  p: 1 },    // 高速头
    { a: 1160, b: 1200, p: 0.6 }   // 高速尾（隧道之后）
  ],
  jamHalfBack: 25,          // 路段起点 = 中心 - 这么多米
  jamLen: [75, 110],        // 路段终点 = 中心 + 这么多米
  jamSpawnDist: 360,
  jamGapMin: 3.5,
  jamGapMax: 9,
  jamCrawlers: 1,
  jamBroken: 1,

  // ---------- 三段路各有性格 ----------
  // limit 限速；slow 同向慢车速度；警车数见 copPlan
  segs: [
    { name: '市区', a: 0,    b: 640,  tip: '路口多，警察多，爱堵车',       limit: 15, slow: 11 },
    { name: '高速', a: 640,  b: 1260, tip: '限速高，车多，几乎没警察',     limit: 22, slow: 16 },
    { name: '山路', a: 1260, b: 1800, tip: '弯多坡多，看不远，警察很少',   limit: 12, slow: 11 }
  ],
  tunnel: [930, 1110],      // 隧道（在高速段里）：里面没有警察
  mileEvery: 250,

  // ---------- 关卡可选项（D8，默认都没有；没有时规则和以前完全一样，随机数的次数和顺序也一样） ----------
  // 由关卡在开局前写进 CONFIG（demo 的 level1.js）。这里不放默认值，只说明：
  //   interOpt: [ {...} | null, ... ]  和 interZ 一一对应，改单个路口：fixed 不抖动、green / yellow / red 自己的灯长、
  //             cam: false 没有摄像头、cross: false 没有横向车、hold: { z, left } 玩家开到 z 之前灯停在「红灯还剩 left 秒」，到了才开始倒数
  //   firstCamSure: true               玩家第一次在有摄像头的路口闯红灯，一定拍到（之后照常 redCamChance）
  //   scriptTraf: [ { id, lane, z0, v, color, truck, leave } ]  关卡指定的同向车（固定车速；leave 见 logic.js createGame）
  //   scriptCops: [ { z, cover, x } ]  关卡指定的警车（导航不报）
  //   noEmerg: [ [a, b], ... ]         这些区间里没有应急车道
  //   oncClear: { a, b, t }            开局后 t 秒内会开进 [a, b] 的对向车都不生成
  //   quietTo: 米                      这之前不放故障车、导航不在这之前播报
  //   playerStart: { lane, z }         玩家起点固定
  //   第 3 段（L3，详细说明在 logic.js 对应函数上面）：
  //   narrow: [{ a, b, lo, hi }]       窄路：这一段只有 lo~hi 这几条道，没有应急车道
  //   rural: [{...}]                   乡道车流（同向 / 对向，人走近才开动，自己的随机数）
  //   guide: {...}                     带路的三轮（走路肩）；跟丢 = 事件 guidelost
  //   rivals: [{...}]                  抢出口的对手车（用 ai 里的机器人），路的尽头放行后才走
  //   gates: [{ z, len, fire, half, all }]  鹅群：先全堵，再放左道，再全开
  //   roadEnd: { z, hold }             路的尽头：玩家停住 hold 秒后放行
  //   bridgeStop: 米                   L6：窄路前这么多米起玩家就能刹到 0（平时最低 brakeMinSpeed）
  //   rural[].yield: { a, b, before, gap }  L6：玩家在桥 [a, b] 上（或桥头 before 米内）时，对面没上桥的车停在 b + gap 外
  //   rural[].untilGo                  L6：roadEnd 放行时从路上收掉
  //   allWrong: [[a, b], ...]          L6：这些区间里不管哪条道都算逆行
  //   wreckAt: 次数                    L6：玩家撞到这么多次（有 roadEnd 时从放行以后数）车就停了（out = 'wreck'）
  //   wreckFrame: { gap: 秒 }          WRECK：车况已经是架子（dmgMax）时再撞一次 = out 'scrap'（出局，同被带走）；离上一次撞车不到 gap 秒的并成一次。
  //                                    写在关卡对象上（level.wreckFrame），game.js 放进 CONFIG；没写的段、多人没有
  //   rural[].merge: { z, lane }       L6：车流开过 z 就并进 lane（窄桥前）
  //   scriptIntel: [{ z, claim, text }]     关卡指定的（错的）导航播报
  //   camBlind: true               L4：雾里电子眼拍不到（闯红灯照样算违章、条照样涨）
  //   copVisMax: 米                L4：警车最远多少米才看得见（只会比 copVis 近）
  //   scriptTraf[i].guide / .pace  L4：带路的大车 / 一直并排的车（字段见 logic.js hgvStep、paceStep）
  //   escort: {...}                L5：指定拦停 + 警车开道（字段见 logic.js escortInit）
  //   oncSec: 秒                       对向车生成到 trackLen + 车速 × oncSec × 0.8（没有时 170）
  //   noDmgSlow: true                  L7：车破了不减速（撞车后最高速度不再按 rush.dmgSlow 打折；打滑、掉狂飙照旧）
  //   partsDrop: { list, start, top, every }  L7：玩家车每撞一次按 list 顺序掉一样（发 part 事件 { part, n, why: crash|top }），车况 = 掉了几样；
  //             start = 开局已经掉了几样；开到 top 米后没掉完的每 every 秒掉一样
  // ---------- D10a 关卡可选项（剧情第 2 段「盯上」；同样默认都没有、没有时规则和以前完全一样） ----------
  //   toll: { ... }  收费站（logic.js tollStep / tollAfter / tollCap）：
  //     z 杆的位置；lanes 有亭子的车道（[2, 3]）；zone [起点, …] 排队区从这里开始（在这里车自动跟车、没交费就停在杆前）；
  //     island 杆后面还有多少米收费岛（排队区到这里只能在 lanes 之间换道，而且旁边要有空位；对向车道里的车被挤回 2 道）；
  //     stopGap 车头停在杆前几米；queue { n: [最少, 最多] 每条队开局排几辆, truck 大货车比例, gap: [最小, 最大] 车间空隙 }；
  //     svcCar / svcTruck [最短, 最长] 每辆车交费放行的秒数；svcPlayer 玩家（和机器人开的玩家车）交费秒数；feiLook 玩家多等的秒数（老费手电照脸）；
  //     gateLag [最短, 最长] 前车车尾过杆后杆再停多久才落；gateFall 杆落下的秒数（这段时间里过杆 = 杆落在车顶上 brush）；
  //     seen { 道: 概率 } 跟着前车冲过去被老费看见的概率（brush / 撞断杆 smash 一定被看见）；pts 被看见罚几分（罚单名「冲卡」）；
  //     bar 被看见时「被盯上」条一次加多少；brushSlow 杆砸在车顶上时车速乘这个数；
  //     decel / queueGap / runGap / creepV / exitV / accCar / accTruck 排队车和排队区里跟车的参数；exitAcc [小车, 大货车] 车尾过杆之后的加速度（可选，没有就用 accCar / accTruck）
  //     事件：tollin（进排队区，各队车数）、tollswitch（换队）、tollsvc（开始交费）、tollopen（抬杆）、toll（车头过杆：what = paid | tailgate | brush | smash，seen）
  //   scriptCops[i].recur: { tailBar, lost, delay: [a, b], ahead: [a, b], visD: [a, b], endGap }  这辆是老费（logic.js feiStep）：
  //     条过了 tailBar 就跟（普通警车是 tailBar 25）；他停着、玩家开出 lost 米 = 甩开；隔 delay 秒在玩家前面 ahead 米的路肩上再停一次，
  //     visD 米内才看得见（夜里关灯停着）；离 finalStop.z（或终点）不到 endGap 米就不再摆。事件 fei：what = see | tail | tailEnd | chase | lost | back | noBack | final | finalEnd，n = 第几次出现
  //   scriptTraf[i].spawn: { at, ahead }  这辆车开局不在路上，玩家开到 at 时才出现在他前面 ahead 米（第二关的「并排大货车」用）
  //   finalStop: { z, back, warn, hold }  开到 z：老费（不管在哪）从后面 back 米追上来，亮灯 warn 秒后拦停，停稳后停 hold 秒（不扣分、不带走），
  //     放人后他不再出现。事件 finalstop（stopped）、fei（final / finalEnd）
  //     at: 米  L8：被拦以后一定停在这个位置（z 要留够刹车距离；慢的会自己开过去）
  //     end: true  L8：放人那一刻就算到终点（第 8 段：离家门口一百米，后面是结尾卡片）

  // FIX9 关卡可选项（尾声；默认都没有）：
  //   freeStop: true                   玩家在哪儿都能刹到 0（平时最低 brakeMinSpeed）
  //   pickup: { spots, near, v, hold, board, stand }  路边有人招手：停到他旁边就上车，上完车到终点（logic.js pickupStep）

  //   toll.noFei: true                 FIX8：这根杆没人管（被看见也不跟）；toll.queue.script { 道: { id, leave, svc?, len?, wid? } } 排在杆前的车开走以后按 scriptTraf 的 leave 拐走
  //   interOpt[].hold.mul: 倍          FIX8：开始数以后，玩家停在灯前时红灯走得快几倍
  //   finalStop.spot / .side           FIX8：闯红灯的 / 等红灯的，老费各从哪里来（logic.js redStop）
  //   finalStop.plane / .by            FIX8：停稳 plane 秒后发 plane8 事件；停稳晚于 by 秒 = late
  //   homeGate: {...}                  FIX8：最后一拦放人以后玩家自己开进院门（logic.js homeDrive）；倒计时停在拦停停稳那一刻（G.clockStop）

  // ---------- FIX7 关卡可选项（剧情第 7 段「拆车」重新设计；默认都没有、没有时规则不变；不抽原来的随机数） ----------
  //   light: { base, per, brake }      极速 × (base + per × 掉了几样)；掉了 brake（刹车片）以后刹车 × brake
  //   partsDrop.keep / .last           普通撞车不掉 keep 里的（留给窄处）；last 那一样最后掉。part 事件的 why 多一种 scrape（剐）
  //   pinch: [{ id, kind, z, len, part, safe, ahead, ... }]  窄处（logic.js pinchStep）：kind = block / pair / bar / slope / bridge；慢到 safe 以下挪过去不掉
  //     block 堵住的道、slot 留的口子、onc 对面一串车 { n, gap, v, truck }；pair 用 v（大车速度）、over（挤的时候快多少）；slope 用 hold（刹多久掉刹车片）、topK
  //   fuel: { start, per, min, coast }  油（单位 = 完整的车开一米）：每掉一样油耗 −per；用完滑到停 = out 'fuel'
  //   station: { a, b, pump, lanes, n, svc, own, add, gap, slot, bar, pts, seen, isle }  加油站（道 4、5 两条队；从队里插进去 = 加塞：条 +bar、罚 pts 分）
  //   debris: { parts, life, bar, cool }  跟着的警车压上掉在路上的这几样就被挡住
  //   summit: { z, at, beat, hold, max }  山顶自动停稳，静 beat 秒，剩下的零件一起掉；用时按停稳那一刻算

  // ---------- AI 通用决策参数 ----------
  botEvery: 3,
  botIntLook: 110,
  botStopDecel: 7,
  botFollowDecel: 6,
  botFollowMargin: 7,
  botLaneDwell: 0.5,
  // tailObey：被警车跟着时肯装乖的概率（每次被跟掷一次）。1 = 总是装乖，0 = 忍不住（继续乱来）
  ai: {
    steady: { name: '稳的',   color: '#3d8bff', brain: 'never',  gas: false, runRed: 0,   runRedClear: 0, borrow: false, emerg: false, lawfulBelow: 0, tailObey: 1,
              tChange: 3.2, safeTtc: 2.0, borrowTtc: 99, returnTtc: 0,   maxBorrow: 0 },
    rash:   { name: '莽的',   color: '#ff4d3d', brain: 'always', gas: true,  runRed: 0.4, runRedClear: 0, borrow: true,  emerg: true,  lawfulBelow: 0, tailObey: 0.25,
              tChange: 4.0, safeTtc: 1.1, borrowTtc: 3.0, returnTtc: 1.8, maxBorrow: 16 },
    // 只用于自测：一路狂飙，被跟着也不收手，见红灯就冲
    allin:  { name: '狂飙', color: '#ff4d3d', brain: 'always', gas: true,  runRed: 0.7, runRedClear: 0, borrow: true,  emerg: true,  lawfulBelow: 0, tailObey: 0,
              tChange: 4.0, safeTtc: 1.1, borrowTtc: 3.0, returnTtc: 1.8, maxBorrow: 16 },
    // 会看情况的：没人管时撒野；看见警察、导航报警察、被跟着时装乖；堵车借道；红灯前先看横向空当
    sly:    { name: '鸡贼的', color: '#b266ff', brain: 'smart',  gas: true,  runRed: 0,   runRedClear: 0.9, redMinLicense: 4, borrow: true, emerg: true, lawfulBelow: 3, tailObey: 1,
              tChange: 3.4, safeTtc: 2.4, borrowTtc: 6.0, returnTtc: 3.2, maxBorrow: 14,
              copSee: 230, intelLead: 460, passBar: 24 },
    // 只用于自测：只在看得见的警车前面收手，其余时间严重超速（不借道、不走应急车道、不看导航）
    fixed:  { name: '看见才收', color: '#999999', brain: 'fixed',  gas: true,  runRed: 0,   runRedClear: 0, borrow: false, emerg: false, lawfulBelow: 0, tailObey: 1,
              tChange: 3.4, safeTtc: 1.8, borrowTtc: 99, returnTtc: 0, maxBorrow: 0, copSee: 230 }
  },

  // ---------- 车后视角（只影响画面，不影响逻辑） ----------
  sound: { radar: 0.05, siren: 0.1 },   // 提示音量（0 = 静音）：siren 是警车亮灯时的警笛
  view: {
    laneW: 3.4,
    focal: 640,
    horizon: 0.36,
    preset: 2,
    presets: [
      { name: '低而近', camBack: 10,   camHeight: 4.2, horizon: 0.38 },
      { name: '中',     camBack: 13.5, camHeight: 6.4, horizon: 0.33 },
      { name: '高而远', camBack: 17,   camHeight: 9.0, horizon: 0.29 }
    ],
    camBack: 13.5,
    camHeight: 6.4,
    curveGain: 1.7,
    fadeNear: 34,
    camFollow: 0.55,
    segLen: 3,
    drawDist: 340,
    nearD: 1.5,
    bandLen: 2,
    wallH: 17,
    tunnelH: 11,            // 隧道顶高度（米，画面用）
    playerColor: '#ff4fa3'
  },
  // 赛道的弯与坡：[起点米, 终点米, 强度]。只有山路有大弯大坡
  track: {
    ramp: 35,
    curves: [[1290, 1390, 0.0042], [1430, 1530, -0.0046], [1570, 1670, 0.0044], [1710, 1790, -0.0044]],
    hills: [[1300, 1390, 0.14], [1440, 1540, 0.14], [1600, 1700, 0.14]]
  }
};









