// 驾驶座小窗（cockpit.js）的所有可调值。只影响小窗画面，不碰规则。
// 小窗坐标：角色身高 = 1，脚底 y = 0，车头方向 = +z（角色面朝 +z），车的左边 = +x。
// 左舵车：司机（奶蛙）坐 +x，从仪表台往回看时在画面右边；乘客（路通）坐 −x，在画面左边。

export const COCKPIT = {
  // ---- 画布 ----
  ss: 2,                    // 小窗的超采样倍数（1~3）。小窗只有约 330×190 像素，2 倍也很便宜
  fps: 0,                   // 小窗每秒最多画几帧（0 = 跟主画面每帧都画）。想省性能可以填 30

  // ---- 镜头（装在仪表台上，往回看两个前座）----
  fov: 27,                  // 垂直视场角（度）
  camPos: [0, 0.84, 1.6],   // 镜头位置
  camLook: [0, 0.74, 0],    // 镜头看向的点

  // ---- 座位和车内 ----
  seatX: 0.37,              // 两个座位中心离车中线多远（司机 +x，乘客 −x）
  seatBackZ: -0.28,         // 椅背中心的 z（角色背后）
  seatBackW: 0.56,          // 椅背宽
  seatBackTop: 0.84,        // 椅背顶的高度
  headrest: [0.3, 0.17, 0.08], // 头枕宽、高、厚
  headrestY: 1.0,           // 头枕中心高度
  headrestZ: -0.21,         // 头枕中心的 z（在头后面）
  dashZ: 0.66,              // 仪表台前沿的 z（离镜头近的那一条）
  dashTop: 0.61,            // 仪表台顶的高度：挡住腰以下（角色没有坐姿的腿）
  rearZ: -1.15,             // 后窗所在平面的 z
  outStep: 9,               // FIX8：车外面标线 / 灯杆的间隔（身高 = 1）
  roofY: 1.3,               // 车顶内衬的高度
  wheelCenter: [0.37, 0.58, 0.35], // 方向盘中心（在司机前面）
  wheelR: 0.14,             // 方向盘半径
  wheelTube: 0.022,         // 方向盘圈的粗细（半径）
  wheelTilt: 0.42,          // 方向盘往后仰的角度（弧度）

  // ---- 每个造型的摆放（在座位上的额外平移 / 转角）----
  // scream 的头往后仰（头中心 z −0.085），往前挪一点免得撞进头枕；甩开的右手本来就朝乘客自己的车窗（−x），不用镜像
  lookOffset: {
    naiwa:  { dx: 0, dy: 0, dz: 0, ry: 0 },
    calm:   { dx: 0, dy: 0, dz: 0, ry: 0.1 },
    talk:   { dx: 0, dy: 0, dz: 0, ry: 0.1 },
    scream: { dx: 0.02, dy: 0, dz: 0.11, ry: 0.12 },
    relief: { dx: 0, dy: 0, dz: -0.02, ry: 0.1 },
  },
  naiwaRy: -0.06,           // 奶蛙整体朝画面中间转一点（弧度）

  // ---- 小动作（只看画面，不影响规则）----
  pivotY: 0.45,             // 身体摇晃的支点高度（腰）
  leanMax: 0.16,            // 换道时身体往外甩的最大角度（弧度）
  leanSpring: 38,           // 摇晃的弹簧硬度（越大越跟手）
  leanDamp: 7,              // 摇晃的阻尼（越大越快停）
  bobAmp: 0.006,            // 随车速上下颠的幅度（最高速时）
  bobFreq: 9,               // 颠的频率（弧度 / 秒）
  bobSpeed: 33,             // 车速达到这个数（米 / 秒）时颠到最大幅度
  joltPitch: 1.6,           // 撞车时往前一磕的冲量（初速度，弧度 / 秒；峰值约为它的 1/6）
  joltSlide: 0.35,          // 撞车时往前冲的冲量（初速度，单位 / 秒）
  slideWobble: 0.05,        // 打滑时左右晃的幅度（弧度）
  wheelTurn: 0.9,           // 换道时方向盘最多转多少（弧度）
  popTime: 0.2,             // 路通换表情时「弹一下」持续多少秒
  popScale: 0.09,           // 弹一下的最大放大比例
  popUp: 0.025,             // 弹一下的同时往上蹿多少

  // ---- 嘴、分区边缘 ----
  zoneSmooth: 5,            // 顶点色分界抹匀几遍（同 lookdev 的 zoneSmooth；0 = 不抹，分界是锯齿）
  lutongTint: true,         // 路通身体用略淡、略偏绿的黄（和奶蛙一眼分开）；false = 和奶蛙同色
  duskKeep: ['naiwaBody', 'lutongBody', 'iris', 'frameY'], // 黄昏模式里保持本色的颜色（和主画面的玩家车一样：自己人保持原色，车内环境照常变黄昏色）；填 [] 则整窗都变黄昏色

  // ---- 线和网点（覆盖驾驶画面 VIEW 里的同名参数；小窗里人更小，线细一点）----
  params: {
    lineOuter: 2.4, lineContour: 1.8, lineCrease: 1.1, lineZone: 1.2,
    lineFadeStart: 100, lineFadeEnd: 200,       // 小窗里没有远处，不让线变细
    fogStart: 100, fogEnd: 200,                 // 小窗里不起雾
    depthSlack: 2.0,
    skyToneTop: 0.0, skyToneBottom: 0.0,        // 后窗外的「天空」不加网点
  },

  // ---- 小窗颜色表（本色；黄昏 / 黑白由渲染器按主画面的色彩模式推出）----
  colors: {
    naiwaBody: '#f5c43c',   // 奶蛙身体（模型顶点色 245,196,60）
    lutongBody: '#e2dc7c',  // 路通身体：比奶蛙淡、偏绿一点
    belly: '#ece0be', hand: '#5c523a', iris: '#60aa5c', pupil: '#111111',
    mouth: '#3b2a22', tongue: '#c76a5c',
    glasses: '#18181a', bookCover: '#5a3c32', bookPages: '#f0ece0', bookLabel: '#d6c496',
    seat: '#5b6472', dash: '#3a3e45', wheel: '#232427', glass: '#c3d6e0', trim: '#ddd8cc',
    outRoad: '#6d737c', outGrass: '#9fae8a', outMark: '#f2f2ee', outHill: '#7f8c86', outTree: '#6f8f5a', frameY: '#f2c62e', box8: '#1f5fa8',   // FIX8：车敞开以后看到的外面、架子、行李
  },
};

// 小窗的分区表（格式同 viewconfig.js 的 ZONES；只给小窗的渲染器用）
export const CP_ZONES = [
  { key: 'body',   id: 1,  name: '身体',     tone: 0.17, shadow: true,  line: true,  full: false },
  { key: 'belly',  id: 2,  name: '肚皮/眼白', tone: 0.0,  shadow: true,  line: true,  full: false },
  { key: 'hand',   id: 3,  name: '手脚',     tone: 0.66, shadow: true,  line: true,  full: false },
  { key: 'iris',   id: 4,  name: '虹膜',     tone: 0.0,  shadow: false, line: true,  full: false },
  { key: 'pupil',  id: 5,  name: '瞳孔',     tone: 1.0,  shadow: false, line: false, full: false },
  { key: 'mouth',  id: 6,  name: '嘴/嘴线',  tone: 1.0,  shadow: false, line: false, full: false },
  { key: 'tongue', id: 7,  name: '舌头',     tone: 0.25, shadow: false, line: true,  full: false },
  { key: 'glasses', id: 8, name: '眼镜',     tone: 1.0,  shadow: false, line: false, full: false },
  { key: 'book',   id: 9,  name: '书皮',     tone: 0.5,  shadow: true,  line: true,  full: false },
  { key: 'pages',  id: 10, name: '书页/标签', tone: 0.0,  shadow: true,  line: true,  full: false },
  { key: 'seat',   id: 11, name: '座椅',     tone: 0.42, shadow: true,  line: true,  full: false },
  { key: 'dash',   id: 12, name: '仪表台',   tone: 0.45, shadow: true,  line: true,  full: false },
  { key: 'wheel',  id: 13, name: '方向盘',   tone: 0.88, shadow: false, line: true,  full: false },
  { key: 'glass',  id: 14, name: '后窗',     tone: 0.12, shadow: false, line: true,  full: false },
  { key: 'trim',   id: 15, name: '车顶/后围', tone: 0.08, shadow: true,  line: true,  full: false },
];
