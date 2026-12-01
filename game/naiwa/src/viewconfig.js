// 画面的所有可调数值（只影响画面，不影响规则）。距离单位：米；线宽单位：输出画面的像素。
// 世界坐标：three.js 的 X = 横向（右为正，车道 2 的中心为 0），Y = 高，Z = -（沿路前进的米数）。

export const VIEW = {
  // ---- 画布与渲染 ----
  ss: 2,                    // 超采样倍数（1~3）。1280x720、RTX 2080 Ti 实测：1 约 1.5 毫秒/帧，2 约 4.5 毫秒/帧（线和网点更平滑）
  drawAhead: 300,           // 前方画多远（米）
  drawBehind: 25,           // 身后画多远（米，镜头在车后，所以要留一点）
  popInLen: 45,             // D5：远处的车在最远这么多米里从小长到原大（0 = 直接出现，原来的样子）
  popInHidLen: 14,          // D5：藏着的警车刚看得见以后，在这么多米里长出来（0 = 直接出现）
  colorMode: 'dusk',        // 色彩模式：own 本色平涂 / dusk 黄昏低饱和 / bw 纯黑白。按 C 键轮换

  // ---- 墨线（比角色设定图细，因为画面里物体小）----
  lineOuter: 3.0,           // 外轮廓（物体与天空交界）
  lineContour: 2.2,         // 遮挡轮廓（前后物体交界）
  lineCrease: 1.4,          // 折痕（法线突变）
  lineZone: 1.4,            // 分区边界（车身与车窗等）
  lineLightBias: 0.4,       // 背光侧加粗比例
  lineNoise: 0.2,           // 沿线粗细的随机起伏
  lineNoiseScale: 70,       // 起伏尺度（像素）
  creaseAngle: 38,          // 折痕判定角度（度）
  depthSlack: 3.0,          // 深度断层判定的宽容度
  lineFadeStart: 90,        // 从这么远开始线变细（米）
  lineFadeEnd: 300,         // 到这么远时线只剩 lineFadeMin 倍
  lineFadeMin: 0.45,        // 最远处线宽倍数
  inkColor: '#111111',      // 墨色

  // ---- 网点与阴影 ----
  screenLpi: 28,            // 网点线数
  screenDpi: 144,           // 假定输出分辨率；间距 = dpi / lpi ≈ 5.1 像素
  dotAngle: 45,             // 网点角度（度）
  lightAz: -40,             // 光源水平角（度，跟随镜头；负数 = 从画面左侧来）
  lightEl: 50,              // 光源仰角（度）
  shadowThreshold: 0.25,    // N·L 低于它算阴影
  deepThreshold: -0.35,     // 深阴影阈值（第三级：本色网点 + 斜线）
  shadowAdd: 0.2,           // 阴影加密网点的浓度增量
  hatchPitch: 4,            // 斜线间距（像素）
  hatchWidth: 0.26,         // 斜线宽占间距比例
  hatchAngle: -35,          // 斜线角度（度）
  fogStart: 140,            // 远处网点开始变淡（米）
  fogEnd: 320,              // 到这里网点淡到 fogMin 倍
  fogMin: 0.25,             // 最远处网点浓度倍数
  toneScaleColor: 0.6,      // 本色 / 黄昏模式下网点浓度乘这个数（让颜色透出来）
  skyToneTop: 0.32,         // 天空顶部网点浓度（黑白模式里是渐变网点）
  skyToneBottom: 0.0,       // 天空靠地平线处网点浓度

  // ---- 三种色彩模式的天空与黄昏调色 ----
  skyOwn: '#d8e6ee',        // 本色模式天空
  skyDusk: '#a98fa6',       // 黄昏模式天空（偏紫）
  duskTint: '#d9bfa6',      // 黄昏模式里所有颜色往这个色靠
  duskMix: 0.45,            // 往黄昏色靠的比例
  duskDesat: 0.55,          // 黄昏模式饱和度降低比例
  duskKeep: ['player', 'frog'], // 黄昏模式里保持本色的颜色名（玩家的黄车和天窗里的蛙头，和信号色一样不往黄昏色靠；网点照常）

  // ---- 镜头（车后上方追随）----
  fov: 52,                  // 垂直视场角（度）
  camBack: 12.5,            // 镜头在车后多远
  camHeight: 6.6,           // 镜头离地高度
  lookAhead: 26,            // 看向车前多远的点
  lookHeight: 0.6,          // 看向的点离地高度
  camFollowX: 4.0,          // 横向跟随的速度（每秒趋近比例，越大跟得越紧）
  camLeadX: 0.55,           // 镜头横向只跟随车横向偏移的这么多比例（换道时画面不晃得太厉害）
  camSpeedBack: 0.06,       // 车速每 1 米/秒，镜头再往后拉多少米
  copPullBack: 9,           // 被警车跟着 / 拦停时镜头再往后拉多少米（把身后的警车框进画面）
  copPullUp: 3,             // 同时再升高多少米
  shakeDecay: 6,            // 镜头抖动的衰减速度

  // ---- 场景尺寸 ----
  laneW: 3.4,               // 车道宽（必须和 CONFIG.view.laneW 一致，规则的碰撞宽度用它）
  shoulderW: 3.0,           // 护栏外人行道宽
  bldgSetback: 9,           // 楼房离路边多远
  tunnelH: 9,               // 隧道顶高
  gantryH: 7.2,             // 红绿灯龙门架高度
  // 头顶物体裁剪（D4）：镜头和玩家车之间的龙门架、红绿灯、头顶牌、天桥、洞口上沿、路灯臂不画，免得一整个红绿灯糊满屏幕
  clipOn: true,             // 关掉就和 D3 一样
  clipY: 2.4,               // 离地高于这个（米）的部分才裁（车顶和天窗里的蛙头更矮）
  clipAhead: 0.6,           // 玩家车位置往前多少米以内算「已经到车后面了」
  clipHalfW: 13,            // 离路中心横向多少米以内（路半宽 + 路边的杆和牌；楼更远，不受影响）

  // ---- 本色（色彩模式 own 的颜色；dusk 由它自动推出；bw 不用）----
  colors: {
    road: '#6d737c', roadOnc: '#5f6a78', roadEmerg: '#78807a', roadInt: '#686c72',
    markWhite: '#f2f2ee', markYellow: '#f0c234', markOrange: '#ff8a1f',
    curb: '#b8b4aa', walk: '#c9c2b4', grass: '#9fae8a',
    player: '#f2c62e', police: '#f4f5f2', policeStripe: '#1d3f8f',
    car0: '#8c96a3', car1: '#c9cdd2', car2: '#5f7a96', car3: '#a5574b', car4: '#6f8f8c', car5: '#7a6f8c',
    onc0: '#4f82c4', onc1: '#4a9aa8', onc2: '#cdd6df', onc3: '#6a74b8', onc4: '#3d6f9c',
    truck0: '#d8d4c8', truck1: '#c8a25a', truck2: '#6f8fa8', truck3: '#b85c4a', truck4: '#9aa58a', truckCab: '#e9e6dc',
    cross: '#c98b63', broken: '#8a8f9a',
    glass: '#2c3a48', tyre: '#1c1c1e', black: '#222326', trim: '#e9e9e4', tailLight: '#d23a2e', headLight: '#fff6c8', plate: '#f4f4ee',
    hazardOn: '#ffb020', hazardOff: '#7a5a20',
    wall0: '#e8e2d6', wall1: '#d6dbe0', wall2: '#e3d3c2', wall3: '#c9d2c6', wall4: '#efe9dc', windowC: '#55677a',
    metal: '#8a939c', concrete: '#a7a59f', tunnelWall: '#8d8a83', tunnelLamp: '#ffe9a0',
    signBlue: '#1f5fa8', signGreen: '#2c7a50', signWhite: '#f7f7f2', signRed: '#d8322a', signOrange: '#ff8a1f', signBlack: '#151515',
    lampRedOn: '#ff3b30', lampRedOff: '#4a1512', lampYelOn: '#ffcc00', lampYelOff: '#4a3d00', lampGrnOn: '#34e05a', lampGrnOff: '#0f3a1a',
    digitRed: '#ff5a4a', digitYel: '#ffd23f', digitGrn: '#7dff8a', digitOff: '#1a1a1a',
    barRed: '#ff2d2d', barBlue: '#2d6bff', barOff: '#5a5f68', flashWhite: '#ffffff',
    terminal: '#e6e6e0', terminalGlass: '#7f9db4', frog: '#e8c23a', frogEye: '#f4f4f0', pupil: '#111111',
    tree0: '#6f8f5a', tree1: '#88a06a', trunk: '#6e5c49'   // D6：快速路边的树
  }
};

// 分区表：id 写进 G-buffer。tone 网点浓度（0 白、1 实黑）；shadow 是否接受阴影；line 分区边界是否画线；
// full = 永远保持真实颜色、不上网点（红绿灯、警灯，三种模式都一样）。最多 15 个分区（id 1~15）。
export const ZONES = [
  { key: 'road',     id: 1,  name: '路面',       tone: 0.22, shadow: false, line: false, full: false },
  { key: 'roadOnc',  id: 2,  name: '对向路面',   tone: 0.36, shadow: false, line: false, full: false },
  { key: 'mark',     id: 3,  name: '标线',       tone: 0.0,  shadow: false, line: false, full: false },
  { key: 'paint',    id: 4,  name: '车身漆',     tone: 0.06, shadow: true,  line: true,  full: false },
  { key: 'glass',    id: 5,  name: '车窗',       tone: 0.78, shadow: false, line: true,  full: false },
  { key: 'black',    id: 6,  name: '轮胎/黑件',  tone: 0.92, shadow: false, line: true,  full: false },
  { key: 'trim',     id: 7,  name: '车灯/牌照',  tone: 0.0,  shadow: false, line: true,  full: false },
  { key: 'wall',     id: 8,  name: '楼墙',       tone: 0.05, shadow: true,  line: true,  full: false },
  { key: 'window',   id: 9,  name: '楼窗',       tone: 0.6,  shadow: false, line: true,  full: false },
  { key: 'metal',    id: 10, name: '杆件/护栏',  tone: 0.35, shadow: true,  line: true,  full: false },
  { key: 'signal',   id: 11, name: '信号色',     tone: 0.0,  shadow: false, line: true,  full: true  },
  { key: 'signFace', id: 12, name: '牌面',       tone: 0.0,  shadow: false, line: true,  full: false },
  { key: 'ink',      id: 13, name: '实黑',       tone: 1.0,  shadow: false, line: false, full: false },
  { key: 'ground',   id: 14, name: '路外地面',   tone: 0.1,  shadow: false, line: true,  full: false },
  { key: 'concrete', id: 15, name: '水泥/隧道',  tone: 0.28, shadow: true,  line: true,  full: false },
];
export const Z = Object.fromEntries(ZONES.map((z) => [z.key, z.id]));

// 颜色编号：每个颜色一个编号，写进 G-buffer，由合成 pass 查表上色（最多 128 个，renderer.js 的 MAXCOL）
export const COLOR_NAMES = Object.keys(VIEW.colors);
export const COL = Object.fromEntries(COLOR_NAMES.map((n, i) => [n, i]));

// 读 URL 参数覆盖 VIEW 里的数值（同名键）
export function applyViewParams(q) {
  for (const k of Object.keys(VIEW)) {
    if (!q.has(k) || typeof VIEW[k] === 'object') continue;
    const d = VIEW[k], s = q.get(k);
    VIEW[k] = typeof d === 'number' ? (Number.isFinite(+s) ? +s : d) : typeof d === 'boolean' ? (s === '1' || s === 'true') : s;
  }
}

// F1：一段自己的颜色（world<N>.js 的 WORLD.colors = { 名字: '#rrggbb' }）：关卡框架在建画面之前调，加在最后（前面颜色的编号不变），
// 之后 COL.名字 就能用。已经有的名字不改（第 3 段分支直接加在 VIEW.colors 里的也照样能用）。
export function addColors(colors) {
  for (const [n, hex] of Object.entries(colors || {})) {
    if (n in COL) continue;
    VIEW.colors[n] = hex; COL[n] = COLOR_NAMES.length; COLOR_NAMES.push(n);
  }
  if (COLOR_NAMES.length > 128) console.error('颜色超过 128 个（renderer.js 的 MAXCOL）：' + COLOR_NAMES.length);
}