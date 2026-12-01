// 画布贴图：牌子上的字和图标（一张图集）、楼的窗格。
// 贴图只用几种「钥匙色」，渲染器按钥匙色查表得到分区和颜色编号（见 SIGN_KEYS），所以画完后把每个像素吸附到最近的钥匙色，去掉抗锯齿的过渡色。
import * as THREE from 'three';
import { Z, COL } from './viewconfig.js';

// 钥匙色 → 分区（决定黑白模式里的网点浓度和描线）+ 颜色编号（本色模式里的颜色）
export const K = { white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#00ff00', orange: '#ff8000', yellow: '#ffff00', gray: '#808080' };
export const SIGN_KEYS = [
  { rgb: K.white, zone: Z.signFace, col: COL.signWhite },
  { rgb: K.black, zone: Z.ink, col: COL.signBlack },
  { rgb: K.red, zone: Z.window, col: COL.signRed },
  { rgb: K.blue, zone: Z.glass, col: COL.signBlue },
  { rgb: K.green, zone: Z.glass, col: COL.signGreen },
  { rgb: K.orange, zone: Z.roadOnc, col: COL.signOrange },
  { rgb: K.yellow, zone: Z.mark, col: COL.markYellow },
  { rgb: K.gray, zone: Z.road, col: COL.road },
];
export const WINDOW_KEYS = [
  { rgb: K.white, zone: Z.wall, col: -1 },        // 墙：用每栋楼自己的颜色（顶点颜色编号）
  { rgb: K.black, zone: Z.window, col: COL.windowC },
];

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// 把一块区域的像素吸附到给定的几种钥匙色
function snap(ctx, x, y, w, h, keys) {
  const im = ctx.getImageData(x, y, w, h), d = im.data, ks = keys.map(rgbOf);
  for (let i = 0; i < d.length; i += 4) {
    let best = 1e9, bk = ks[0];
    for (const k of ks) { const e = (d[i] - k[0]) ** 2 + (d[i + 1] - k[1]) ** 2 + (d[i + 2] - k[2]) ** 2; if (e < best) { best = e; bk = k; } }
    d[i] = bk[0]; d[i + 1] = bk[1]; d[i + 2] = bk[2]; d[i + 3] = 255;
  }
  ctx.putImageData(im, x, y);
}

// 飞机图标（俯视剪影），中心 (cx,cy)，尺寸 s，朝上
export function plane(ctx, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s / 100, s / 100); ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -50); ctx.quadraticCurveTo(7, -48, 7, -36); ctx.lineTo(7, -12); ctx.lineTo(48, 10); ctx.lineTo(48, 20); ctx.lineTo(7, 8);
  ctx.lineTo(7, 30); ctx.lineTo(20, 40); ctx.lineTo(20, 48); ctx.lineTo(0, 42); ctx.lineTo(-20, 48); ctx.lineTo(-20, 40); ctx.lineTo(-7, 30);
  ctx.lineTo(-7, 8); ctx.lineTo(-48, 20); ctx.lineTo(-48, 10); ctx.lineTo(-7, -12); ctx.lineTo(-7, -36); ctx.quadraticCurveTo(-7, -48, 0, -50);
  ctx.fill(); ctx.restore();
}

export class Atlas {
  constructor(w = 2048, h = 2048) {
    this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h;
    this.ctx = this.c.getContext('2d', { willReadFrequently: true });
    this.ctx.fillStyle = K.white; this.ctx.fillRect(0, 0, w, h);
    this.x = 0; this.y = 0; this.rowH = 0; this.cells = {};
  }
  // 申请一块 w×h 像素的格子，用 draw(ctx, w, h) 画（坐标已平移到格子左上角），返回 uv 矩形
  add(name, w, h, draw, keys) {
    if (this.cells[name]) return this.cells[name];
    if (this.x + w > this.c.width) { this.x = 0; this.y += this.rowH + 4; this.rowH = 0; }
    const x = this.x, y = this.y, ctx = this.ctx;
    if (x + w > this.c.width || y + h > this.c.height) console.error(`图集放不下：「${name}」用到 ${x + w}×${y + h}，上限 ${this.c.width}×${this.c.height}`);   // POST3：越界的格子画不进去，以前不报
    ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    draw(ctx, w, h);
    ctx.restore();
    snap(ctx, x, y, w, h, keys || Object.values(K));
    this.x += w + 4; this.rowH = Math.max(this.rowH, h);
    const W = this.c.width, H = this.c.height;
    // three.js 贴图默认 flipY：uv 的 v = 1 在画布顶部
    const r = { u0: x / W, u1: (x + w) / W, v0: 1 - (y + h) / H, v1: 1 - y / H };
    this.cells[name] = r;
    return r;
  }
  texture() {
    const t = new THREE.CanvasTexture(this.c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }
}

// 文字工具：在格子里居中写一行字，自动缩小到放得下
export function text(ctx, s, cx, cy, size, color, maxW, weight = 'bold') {
  let fs = size;
  ctx.font = `${weight} ${fs}px ${FONT}`;
  while (maxW && ctx.measureText(s).width > maxW && fs > 8) { fs -= 2; ctx.font = `${weight} ${fs}px ${FONT}`; }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(s, cx, cy);
}

// 楼的窗格（一格 = 一扇窗加周围的墙），重复铺
export function windowTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = K.white; ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = K.black; ctx.fillRect(7, 9, 18, 15);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
