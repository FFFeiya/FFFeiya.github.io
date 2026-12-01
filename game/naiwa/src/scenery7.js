// 第 7 段「拆车」的山路景物（静态）：左手边山体、右手边缓坡 / 山壁 / 悬崖、针叶树、石头、
// 藏警车的岩石和土坎、急弯 / 陡坡 / 岔路牌、山顶石碑、山下村子的灯。只画直路，坡和弯只用来摆牌子和警车遮挡物。
// 坐标：X 右为正，Y 高，世界 Z = -沿路米数。路面半宽 kit.RH。
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';

export const CLIFF = [2320, 3184];   // 悬崖的起止（8 米的整数倍）
const hs = (a, b, c) => Drive.hash01(a, b, c);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sst = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const vn = (z, s, k) => { const u = z / s, i = Math.floor(u); return lerp(hs(i, k, 1), hs(i + 1, k, 1), sst(u - i)); };   // 平滑值噪声
const ramp = (z, a, b, e = 40) => sst((z - (a - e)) / (2 * e)) * (1 - sst((z - (b - e)) / (2 * e)));   // a..b 之间为 1，两端各 e 米过渡

export function buildMountain(world, G, kit) {
  const { sb, tb, atlas, RH } = kit;
  const C = world.C, TL = C.trackLen;
  const wz = (z) => -z;
  let vy = () => -46;   // 谷底和对岸的高度（悬崖那一段里定义）

  // ---- 小工具：按给定朝向补正法线的四边形 / 三角形 ----
  const Q = (a, b, c, d, zone, col, h) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) sb.quad(a, d, c, b, zone, col); else sb.quad(a, b, c, d, zone, col);
  };
  const T = (a, b, c, zone, col, h) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) sb.tri(a, c, b, zone, col); else sb.tri(a, b, c, zone, col);
  };
  const ctr = (p) => [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3, (p[0][2] + p[1][2] + p[2][2]) / 3];

  // 石头 / 土堆：三圈递缩的多边形，顶上一个盖
  const rock = (cx, cy, cz, rx, rz, h, col, zone, seed, seg = 7) => {
    const ring = (y, k, f) => { const o = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832 + 0.4, j = 0.8 + 0.4 * hs(seed, i, f); o.push([cx + Math.cos(a) * rx * k * j, cy + y, cz + Math.sin(a) * rz * k * j]); } return o; };
    const rs = [ring(-0.3, 1, 1), ring(h * 0.55, 0.78, 2), ring(h, 0.4, 3)];
    const top = [cx, cy + h * 1.02, cz], mid = [cx, cy + h * 0.5, cz];
    for (let r = 0; r < 2; r++) for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg, a = rs[r][i], b = rs[r][i2], c = rs[r + 1][i2], d = rs[r + 1][i];
      Q(a, b, c, d, zone, col, [(a[0] + c[0]) / 2 - mid[0], (a[1] + c[1]) / 2 - mid[1] + 0.2, (a[2] + c[2]) / 2 - mid[2]]);
    }
    for (let i = 0; i < seg; i++) sb.tri(rs[2][(i + 1) % seg], rs[2][i], top, zone, col);
  };
  // 针叶树：树干 + 三层锥
  const cone = (cx, y0, cz, r, h, col, seg = 5) => {
    const ap = [cx, y0 + h, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832;
      T([cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], ap, Z.wall, col, [Math.cos((a0 + a1) / 2), 0.3, Math.sin((a0 + a1) / 2)]);
    }
  };
  const conifer = (x, y, z, H, R, k) => {
    sb.box(x, y + H * 0.15, z, 0.35, H * 0.3, 0.35, Z.ground, COL.trunk, 'top,bottom');
    const c1 = hs(k, 7, 7) < 0.5 ? COL.tree0 : COL.tree1, c2 = c1 === COL.tree0 ? COL.tree1 : COL.tree0;
    cone(x, y + H * 0.22, z, R, H * 0.42, c1);
    cone(x, y + H * 0.46, z, R * 0.76, H * 0.38, c2);
    cone(x, y + H * 0.68, z, R * 0.5, H * 0.32, c1);
  };

  // ---- 山体：沿 Z 每 12 米一个剖面，相邻剖面连成一张高度网 ----
  const STEP = 12, Z0 = -132, Z1 = 4320, NJ = Math.ceil((Z1 - Z0) / STEP);
  const cliffW = (z) => ramp(z, 2300, 3200, 30);
  const wallW = (z) => Math.max(ramp(z, 700, 1700, 40), ramp(z, 3200, 3850, 50));
  const summitF = (z) => sst((z - 3850) / 230);
  // 剖面参数：[离路起点 xin, 高 h, 水平宽 wd]
  const param = (side, z) => {
    let xin, h, wd;
    if (side < 0) {
      xin = 18; h = (14 + 26 * vn(z, 140, 1)) * (0.65 + 0.35 * vn(z, 700, 2)); wd = 30;
    } else {
      const w = wallW(z);
      xin = lerp(17, 15.8, w); h = lerp(4 + 7 * vn(z, 90, 3), 14 + 22 * vn(z, 110, 4), w) * (1 - cliffW(z)); wd = lerp(50, 22, w);
    }
    const f = summitF(z);
    xin += 55 * f * (side < 0 ? 1 : 1.1); h = lerp(h, side < 0 ? 9 : 7, f * 0.88);
    if (z > 4080) { const g = sst((z - 4080) / 200); h = lerp(h, 9, g); xin += 20 * g; }
    return { xin, h, wd };
  };
  const profs = new Map();
  const prof = (side, j) => {
    const key = side * 100000 + j;
    if (profs.has(key)) return profs.get(key);
    const z = Z0 + j * STEP, { xin, h, wd } = param(side, z);
    const jt = (i) => hs(j, side + 3, 10 + i);
    const P = [[xin, 0.05], [xin + wd * 0.3 * (0.9 + 0.2 * jt(0)), h * 0.5 * (0.75 + 0.5 * jt(1))],
      [xin + wd * 0.6 * (0.9 + 0.2 * jt(2)), h * (0.8 + 0.35 * jt(3))], [xin + wd * 0.85, h * (0.9 + 0.2 * jt(4))],
      [xin + wd * 1.3, h * 0.55 * (0.8 + 0.4 * jt(5))], [Math.min(xin + wd * 2, 118), 0.05]];
    P.h = h; P.z = z; profs.set(key, P);
    return P;
  };
  const hAt = (side, x, z) => {   // 山面在 (x 绝对值, z) 的高度
    const u = (z - Z0) / STEP, j = clamp(Math.floor(u), 0, NJ - 1), t = u - j, a = prof(side, j), b = prof(side, j + 1);
    const yy = (P) => { if (x <= P[0][0]) return 0; for (let i = 0; i < 5; i++) if (x <= P[i + 1][0]) return lerp(P[i][1], P[i + 1][1], (x - P[i][0]) / (P[i + 1][0] - P[i][0])); return 0; };
    return lerp(yy(a), yy(b), t);
  };
  for (const side of [-1, 1]) {
    for (let j = 0; j < NJ; j++) {
      const A = prof(side, j), B = prof(side, j + 1);
      if (A.h < 0.6 && B.h < 0.6) continue;
      const za = wz(A.z), zb = wz(B.z);
      for (let i = 0; i < 5; i++) {
        const pa = [side * A[i][0], A[i][1], za], pb = [side * A[i + 1][0], A[i + 1][1], za];
        const pc = [side * B[i + 1][0], B[i + 1][1], zb], pd = [side * B[i][0], B[i][1], zb];
        const r = hs(j, side + 5, 30 + i);
        const steep = (i === 1 || i === 2) && (side < 0 || wallW(A.z) > 0.5) && r < 0.4;
        const col = steep ? COL.tree1 : i === 0 ? (r < 0.5 ? COL.grass : COL.tree1) : i === 4 ? (r < 0.5 ? COL.grass : COL.tree0) : (r < 0.55 ? COL.tree0 : COL.tree1);
        Q(pa, pb, pc, pd, Z.ground, col, [-side * 0.4, 1, 0]);
      }
    }
  }

  // ---- 右手边悬崖：公共的草地和护栏在 world7.js 里挖掉，这里画路肩边、崖壁、深谷、河和对面的山 ----
  {
    const S = 8, F = -46;
    const spur = (z) => G.cops.some((u) => (u.cover === 'bend' || u.cover === 'hill') && Math.abs(z - u.homeZ + 1) < 14);   // 藏警车的地方山岩伸出来一块
    const edge = (z) => (spur(z) ? 15.5 : 11 + 0.6 * hs(Math.round(z / S), 8, 1));
    // 谷底和对岸的高度：谷底有起伏（河两岸压平），对面的山后退、压低，一级一级缓缓抬到路面高度附近
    const A = (z) => -24 + 10 * vn(z, 60, 13), B = (z) => -8 + 14 * vn(z, 150, 12), Cc = (z) => 0 + 12 * vn(z, 110, 16);
    vy = (x, z) => {
      const und = (xx) => (4.2 * vn(z + xx * 2.3, 26, 14) + 6.0 * vn(z - xx * 1.7, 58, 15)) * clamp((Math.abs(xx - 79) - 9) / 14, 0, 1);
      if (x <= 116) return F + und(x);
      const a = F + und(116);
      if (x <= 150) return lerp(a, A(z), (x - 116) / 34);
      if (x <= 190) return lerp(A(z), B(z), (x - 150) / 40);
      return lerp(B(z), Cc(z), clamp((x - 190) / 40, 0, 1));
    };
    const XS = [40, 52, 64, 70, 88, 96, 106, 116], PAT = [COL.tree0, COL.trunk, COL.tree1, COL.truck1, COL.concrete, COL.tree0];
    for (let z = CLIFF[0]; z < CLIFF[1]; z += S) {
      const z2 = z + S, e1 = edge(z), e2 = edge(z2), a = wz(z), c = wz(z2), k = Math.round(z / S);
      Q([8.8, 0.16, a], [e1, 0.16, a], [e2, 0.16, c], [8.8, 0.16, c], Z.ground, COL.trunk, [0, 1, 0]);
      Q([e1, 0.16, a], [e2, 0.16, c], [e2 + 3, -14, c], [e1 + 3, -14, a], Z.concrete, COL.tunnelWall, [1, 0.2, 0]);       // 崖壁
      Q([e1 + 3, -14, a], [e2 + 3, -14, c], [XS[0], vy(XS[0], z2), c], [XS[0], vy(XS[0], z), a], Z.glass, COL.glass, [1, 0.3, 0]);   // 崖脚的暗坡
      const pairZ = k % 2 === 0 && z + 2 * S <= CLIFF[1], skipV = k % 2 !== 0 && z - S >= CLIFF[0] && z + S <= CLIFF[1], zv2 = pairZ ? z + 2 * S : z2, cv = wz(zv2);   // 谷底和对岸的山两格并一格（16 米一块），远处看不出差别
      for (let i = 0; !skipV && i + 1 < XS.length; i++) {   // 谷底：一列一列的地块，高度跟着起伏
        const x0 = XS[i], x1 = XS[i + 1], river = x0 === 70, col = river ? COL.terminalGlass : (x0 < 70 ? PAT[(k + i * 2) % PAT.length] : PAT[(k + i * 3 + 1) % PAT.length]);
        Q([x0, vy(x0, z) + (river ? 0.2 : 0), a], [x1, vy(x1, z) + (river ? 0.2 : 0), a], [x1, vy(x1, zv2) + (river ? 0.2 : 0), cv], [x0, vy(x0, zv2) + (river ? 0.2 : 0), cv], river ? Z.trim : Z.ground, col, [0, 1, 0]);
      }
      if (!skipV) for (const [x0, x1, cl, zn] of [[116, 150, k % 3 ? COL.tunnelWall : COL.concrete, Z.concrete], [150, 190, k % 2 ? COL.tree0 : COL.tree1, Z.ground], [190, 230, k % 2 ? COL.tree1 : COL.tree0, Z.ground]]) {   // 对面的山
        Q([x0, vy(x0, z), a], [x1, vy(x1, z), a], [x1, vy(x1, zv2), cv], [x0, vy(x0, zv2), cv], zn, cl, [-1, 0.6, 0]);
      }
      if (hs(k, 14, 1) < 0.6) { const x = 30 + 34 * hs(k, 14, 2); conifer(x, vy(x, z + 4), wz(z + 4), 8, 3, k + 700); }   // 谷底的树：很小
      if (hs(k, 15, 1) < 0.5) { const x = 100 + 30 * hs(k, 15, 2), y = vy(x, z + 4); rock(x, y, wz(z + 4), 3, 2.4, 2.6, COL.tunnelWall, Z.concrete, k + 720, 5); }   // 对岸坡脚的石头
      // 崖沿外面一排伸出来的岩肋：从崖下长上来，顶面和朝路的一面在护栏外面露出来（崖壁本身是往外倾的，从路上看不到）
      for (let j = 0; j < 2; j++) {
        if (j && hs(k, 16, 3) > 0.45) break;
        const ex = edge(z + 4), w = 3.2 + 2.2 * hs(k, 16, 4 + j), dp = 2.6 + 1.6 * hs(k, 16, 6 + j), cx = ex + 1.2 + 4.0 * hs(k, 16, 8 + j) + j * 3.2, cz = wz(z + 1.5 + 5 * hs(k, 16, 12 + j)), top = -1.6 + 1.7 * hs(k, 16, 10 + j);
        const LY = [-12, -7.2, -3.6, top - 0.5];   // 一层一层的岩层，上面的往外探，每层高低、前后错开
        rock(cx - 0.3, top - 2.2, cz, dp * 0.85, w * 0.55, 2.4, [COL.tunnelWall, COL.concrete, COL.trunk][(k + j) % 3], Z.concrete, k * 3 + j + 760, 5);   // 最上面一层是不规则的石头
        for (let q = 0; q < 2; q++) {
          const y1 = LY[q + 1] + 0.3, jx = (hs(k, 17 + q, 20 + j) - 0.5) * 0.9, jz = (hs(k, 17 + q, 24 + j) - 0.5) * 1.2;
          const cl = [COL.tunnelWall, COL.concrete, COL.trunk][(k + q + j) % 3];
          sb.box(cx + jx - q * 0.3, (LY[q] + y1) / 2, cz + jz, dp + q * 0.5, y1 - LY[q], w - q * 0.5, Z.concrete, cl, 'bottom,front');
        }
      }
      if (z >= 3040 && z < 3072) continue;   // 观景台的口子（detail7.js）
      if (k % 2 === 0) sb.box(10.3, 0.6, wz(z + 4), 0.14, 1.2, 0.14, Z.metal, COL.metal);     // 护栏
      sb.box(10.3, 0.95, wz(z + 4), 0.1, 0.3, S, Z.trim, COL.trim, 'front,back');
    }
    Q([8.8, 0.16, wz(CLIFF[0])], [230, 0.1, wz(CLIFF[0])], [230, F, wz(CLIFF[0])], [8.8, F, wz(CLIFF[0])], Z.concrete, COL.tunnelWall, [0, 0, -1]);   // 崖头的岸壁（背对来车）
    // 崖尾的岸壁（迎着来车）：一层一层的岩层，每层前后、高低错开，中间夹深色裂缝
    {
      const NR = 8, NC = 25, X0 = 8.8, DX = (230 - X0) / NC;
      const vx = (r, c) => X0 + c * DX + (c > 0 && c < NC ? (hs(r, c, 81) - 0.5) * DX * 0.5 : 0);
      const vy = (r, c) => (r === 0 ? 0.16 : r === NR ? F : 0.16 + (F / NR) * (r + (hs(r, c, 82) - 0.5) * 0.45 + 0.35 * Math.sin(c * 0.55)));
      const vz = (r, c) => wz(CLIFF[1]) + (r === 0 ? 0 : r * 1.1 + hs(r, c, 83) * 4);      // 越往下越往外（朝来车一侧）
      const V = (r, c) => [vx(r, c), vy(r, c), vz(r, c)];
      const LAYER = [[Z.ground, COL.trunk], [Z.concrete, COL.concrete], [Z.concrete, COL.tunnelWall], [Z.ground, COL.truck1], [Z.concrete, COL.tunnelWall], [Z.concrete, COL.concrete], [Z.ground, COL.trunk], [Z.concrete, COL.tunnelWall]];
      for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) {
        const A = V(r, c), B = V(r, c + 1), C2 = V(r + 1, c + 1), D = V(r + 1, c), [zn, cl] = LAYER[r];
        T(A, B, C2, zn, cl, [0, 0.2, 1]); T(A, C2, D, zn, cl, [0, 0.2, 1]);                 // 两个三角面朝向不同，折痕会出线
        if (hs(r, c, 84) < 0.3) {                                                          // 裂缝：一道竖的黑缝
          const x = A[0] + DX * (0.25 + 0.5 * hs(r, c, 85)), z = Math.max(A[2], B[2], C2[2], D[2]) + 0.1, w = 0.25 + 0.35 * hs(r, c, 86);
          T([x - w, A[1] - 0.4, z], [x + w, A[1] - 0.4, z], [x + (hs(r, c, 87) - 0.5) * 4, D[1] + 0.6, z], Z.black, COL.black, [0, 0, 1]);
        }
      }
      for (let c = 0; c < NC; c += 2) if (hs(c, 88, 1) < 0.7) conifer(X0 + 6 + c * DX, 0, wz(CLIFF[1] + 5 + 6 * hs(c, 88, 2)), 6, 1.9, c + 900);   // 崖顶一排树
    }
    // 路肩外低矮防撞墩：每 3 米一个，黄黑相间
    for (let z = CLIFF[0], n = 0; z < CLIFF[1]; z += 3, n++) if (z < 3038 || z > 3074) sb.box(RH + 0.8, 0.3, wz(z), 0.6, 0.6, 1.1, Z.concrete, n % 2 ? COL.black : COL.markYellow, 'bottom');
  }

  // ---- 针叶树 ----
  let nTree = 0;
  for (let zi = 0, z = -100; z < Z1 - 40; z += 3, zi++) for (const side of [-1, 1]) {
    const dens = 0.15 + 0.85 * vn(z, 150, 5 + (side > 0 ? 1 : 0));
    if (hs(zi, side + 3, 21) > dens * 0.55) continue;
    const { xin, wd, h } = param(side, z);
    if (side > 0 && cliffW(z) > 0.3) continue;
    if (h < 1.5) continue;
    const x = xin + 1 + Math.pow(hs(zi, side + 3, 22), 1.6) * wd * 1.5, zz = z + hs(zi, side + 3, 23) * 3;
    const y = hAt(side, x, zz);
    const Ht = 5 + 7 * hs(zi, side + 3, 24), R = Ht * (0.24 + 0.06 * hs(zi, side + 3, 25));
    if (side > 0 && G.cops.some((u) => u.script && zz > u.homeZ - 40 && zz < u.homeZ + 8 && x < 24)) continue;   // 明停的警车前面不种树
    conifer(side * x, y, wz(zz), Ht, R, zi); nTree++;
  }
  // 石头
  for (let zi = 0, z = -100; z < Z1 - 40; z += 11, zi++) for (const side of [-1, 1]) {
    if (hs(zi, side + 3, 41) > 0.4 || (side > 0 && cliffW(z) > 0.3)) continue;
    const { xin, wd, h } = param(side, z);
    if (h < 1.5) continue;
    const x = xin + 0.5 + hs(zi, side + 3, 42) * wd * 0.8, zz = z + hs(zi, side + 3, 43) * 10;
    const s = 0.7 + 1.8 * hs(zi, side + 3, 44);
    rock(side * x, hAt(side, x, zz), wz(zz), s * 1.2, s, s * 0.9, hs(zi, 3, 45) < 0.6 ? COL.concrete : COL.tunnelWall, Z.concrete, zi, 6);
  }

  // ---- 藏警车的遮挡物 ----
  for (const u of G.cops) {
    const zc = wz(u.homeZ - 3);
    if (u.cover === 'bend') {
      rock(11.5, 0, zc, 1.5, 2.4, 4.2, COL.concrete, Z.concrete, u.id + 50, 8);
      rock(12.4, 0, zc - 2.2, 1.0, 1.2, 2.0, COL.tunnelWall, Z.concrete, u.id + 60, 6);
      rock(12.3, 0, zc + 2.4, 0.9, 1.1, 1.8, COL.tunnelWall, Z.concrete, u.id + 70, 6);
    } else if (u.cover === 'hill') {
      rock(11.5, 0, zc, 1.8, 2.6, 1.8, COL.trunk, Z.ground, u.id + 80, 8);   // 土坎
      for (const [dx, dz, r, hh] of [[-0.5, -0.7, 0.9, 1.7], [0.4, 0.8, 1.0, 1.9], [0.2, -1.8, 0.7, 1.4]]) rock(11.5 + dx, 1.5, zc + dz, r, r, hh, COL.tree0, Z.wall, u.id + 90 + dz * 3, 6);   // 灌木
    }
  }

  // ---- 牌子 ----
  const post = (x, z, h) => sb.box(x, h / 2, z, 0.14, h, 0.14, Z.metal, COL.metal);
  const board = (cell, x, y, z, w, h) => {
    sb.box(x, y, z - 0.06, w + 0.08, h + 0.08, 0.08, Z.metal, COL.metal);
    world._sign(tb, cell, x, y, z, w, h);
  };
  const SX = RH + 1.8;
  // 急弯牌：黄底黑箭头（曲率 > 0 当作右弯）
  const curves = (C.track && C.track.curves) || [];
  curves.forEach((cv, i) => {
    const dir = cv[2] > 0 ? 1 : -1;
    const cell = atlas.add('crv' + (dir > 0 ? 'R' : 'L'), 256, 256, (c, w, h) => {
      c.fillStyle = K.yellow; c.fillRect(0, 0, w, h);
      c.strokeStyle = K.black; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = K.black; c.save(); c.translate(w / 2, h / 2); c.scale(dir, 1);
      c.fillRect(-70, 20, 40, 80);                       // 竖杆
      c.beginPath(); c.moveTo(-70, 20); c.lineTo(-70, -10); c.quadraticCurveTo(-70, -50, -30, -50); c.lineTo(20, -50); c.lineTo(20, -30);
      c.lineTo(-30, -30); c.quadraticCurveTo(-30, -20, -30, 20); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(10, -80); c.lineTo(70, -40); c.lineTo(10, 0); c.closePath(); c.fill();   // 箭头
      c.restore();
    });
    const z = wz(cv[0] - 40);
    post(SX, z, 2.6); board(cell, SX, 3.4, z, 1.8, 1.8);
  });
  // 陡坡牌
  const hills = (C.track && C.track.hills) || [];
  const hcell = atlas.add('hill', 256, 256, (c, w, h) => {
    c.fillStyle = K.yellow; c.fillRect(0, 0, w, h);
    c.strokeStyle = K.black; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = K.black; c.beginPath(); c.moveTo(40, 150); c.lineTo(216, 150); c.lineTo(216, 50); c.closePath(); c.fill();
    text(c, '陡坡', w / 2, 200, 64, K.black, w - 30);
  });
  for (const hl of hills) { const z = wz(hl[0] - 40); post(SX, z, 2.6); board(hcell, SX, 3.4, z, 1.8, 1.8); }
  // 岔路口路牌（2060 前）：白底黑字（黄昏里深色底看不清）
  const fcell = atlas.add('fork7', 512, 288, (c, w, h) => {
    c.fillStyle = K.white; c.fillRect(0, 0, w, h);
    c.strokeStyle = K.black; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
    text(c, '村', 180, 96, 120, K.black, 150);
    c.fillStyle = K.black; c.fillRect(260, 82, 120, 28); c.beginPath(); c.moveTo(360, 50); c.lineTo(430, 96); c.lineTo(360, 142); c.closePath(); c.fill();   // 向右的箭头
    text(c, '山顶', 180, 210, 100, K.black, 200);
    c.fillStyle = K.black; c.fillRect(356, 190, 28, 70); c.beginPath(); c.moveTo(320, 196); c.lineTo(370, 150); c.lineTo(420, 196); c.closePath(); c.fill();   // 向上的箭头
  });
  for (const zz of [1960, 1990]) {
    if (kit.inInter(zz, 10)) continue;
    const z = wz(zz);
    for (const s of [-1, 1]) sb.box(SX + 2.4 + s * 1.5, 1.9, z, 0.18, 3.8, 0.18, Z.metal, COL.metal);
    board(fcell, SX + 2.4, 4.2, z, 4.0, 2.25);
    break;
  }

  // ---- 山顶：石碑、路尽头的挡墩、两边山退开 ----
  {
    const zf = wz(TL);
    const scell = atlas.add('summit', 256, 384, (c, w, h) => {
      c.fillStyle = K.white; c.fillRect(0, 0, w, h);
      c.strokeStyle = K.black; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
      text(c, '山', w / 2, 100, 150, K.black, w - 40); text(c, '顶', w / 2, 250, 150, K.black, w - 40);
    });
    for (const s of [1, -1]) {
      sb.box(s * 12.2, 1.9, zf - 0.2, 2.6, 3.8, 0.9, Z.concrete, COL.concrete);
      sb.box(s * 12.2, 3.95, zf - 0.2, 3.0, 0.3, 1.2, Z.concrete, COL.tunnelWall);
      world._sign(tb, scell, s * 12.2, 1.9, zf + 0.27, 1.9, 2.85);
    }
    for (let x = -8; x < 8.5; x += 3.4) sb.box(x + 0.85, 0.45, wz(TL + 92), 3.0, 0.9, 0.9, Z.concrete, ((x + 8) / 3.4 | 0) % 2 ? COL.black : COL.markYellow);
  }

  // ---- 终点之后：低山剪影 + 山下村子的灯 ----
  const silhouette = (zc, hMin, hMax, base, col, seed, seg = 26) => {
    const pts = []; for (let i = 0; i <= seg; i++) pts.push([-230 + (460 * i) / seg, base + hMin + (hMax - hMin) * (0.35 + 0.65 * hs(seed, i, 1)) * (0.6 + 0.4 * Math.abs(Math.sin(i * 0.9 + seed)))]);
    for (let i = 0; i < seg; i++) Q([pts[i][0], -40, zc], [pts[i + 1][0], -40, zc], [pts[i + 1][0], pts[i + 1][1], zc], [pts[i][0], pts[i][1], zc], Z.ground, col, [0, 0, 1]);
  };
  silhouette(wz(4440), 14, 24, 0, COL.concrete, 5);
  silhouette(wz(4340), 8, 14, 0, COL.tree0, 6);
  {
    const lamp = (x, y, z, s, col) => sb.quad([x - s / 2, y - s / 2, z], [x + s / 2, y - s / 2, z], [x + s / 2, y + s / 2, z], [x - s / 2, y + s / 2, z], Z.signal, col);
    for (let k = 0; k < 64; k++) {
      const x = (hs(k, 61, 1) - 0.5) * 150, z = 4120 + hs(k, 61, 2) * 160, y = -2 + hs(k, 61, 3) * 8;
      if (Math.abs(x) < 6 && z < 4130) continue;
      lamp(x, y, wz(z), 0.9 + 0.9 * hs(k, 61, 4), hs(k, 61, 5) < 0.7 ? COL.lampYelOn : COL.tunnelLamp);
    }
    lamp(14, 2.2, wz(4200), 3.6, COL.lampYelOn);   // 最亮的一盏
  }
  return { hAt, param, conifer, rock, wallW, cliffW, vy };   // 给 detail7.js 用
}
