// 剧情第 4 段「大雾」的景物：雾（设渲染器的 uMist 一组 uniform）、雾里的车灯、国道两边的树 / 庄稼 / 镇子 / 辅路、路牌。
// world.js 在搭静态场景时调 build()，每帧调 update()。只读模拟。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Glow, Lamps } from './glow.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { Pool } from './vehicles.js';
import { hex3 } from './renderer.js';
import { buildFogRoad, rail4, hgvGeom } from './scenery4.js';

const hsh = (a, b, c) => Drive.hash01(a, b, c);
const ONE_LAMP = 0.12;   // 对向车里这么多只亮一个灯（远看像摩托）

const AMBER = '#f7b500', RED = '#ff3b30', BLUE = '#2d6bff', WARM = '#fff0b8';
const ZS = Z.signal;

export class World4 {
  constructor(world, level, view) {
    this.view = view; this.w = world; this.level = level;
    this.lamps = new Lamps(world.ink, world.scene); this.glow = new Glow(world.ink, 900, { base: level.fog.paper }); this.glow.mat.uniforms.uShade.value = COL.fogFar4;
    this.one = new WeakMap(); this.mem = new WeakMap(); this.n = 0; this.clearT = null; this.spots = [];
    const mb = new Builder(); mb.box(0, 0, 0.9, 1.1, 0.3, 0.8, Z.signal, COL.markYellow); this.markGeo = mb.build();   // 老费的标记（和 world.js 的一样）
    this.marks = new Pool(() => { const m = new THREE.Mesh(this.markGeo, world.ink.material({ obj: 901, clip: true })); m.frustumCulled = false; return m; }, world.scene);
    // 并排的车在雾里的样子：一辆浅色小轿车（黑窗、黑轮子，没有腰线和警灯），雾散以后才看清是警车
    const g = world.factory.geo.car.clone(), zc = g.getAttribute('zc');
    for (let i = 0; i < zc.count; i++) { if (zc.getX(i) === Z.paint) zc.setY(i, COL.fogCar4); }
    this.ghost = new THREE.Mesh(g, world.ink.material({ obj: 903 })); this.ghost.frustumCulled = false; this.ghost.visible = false; world.scene.add(this.ghost);
    this.setMist(1);
  }

  setMist(k) {
    const u = this.w.ink.compMat.uniforms, f = this.level.fog;
    u.uMist.value = k; u.uMistC.value.copy(hex3(f.paper));
    u.uMistD.value.set(f.start, f.end, f.light);
  }

  // 静态景物。sb 实体、bb 楼（窗格贴图）、tb 牌面
  build(kit) {
    const G = kit.G;
    this.clearT = null; this.one = new WeakMap(); this.mem = new WeakMap(); this.n = 0; this.spots = [];
    buildFogRoad(this.w, this.level, G, kit, this.spots);
  }

  // 一盏灯：近处是车上的灯罩（黑框 + 灯片），远处只剩灯片（按距离放大，保证看得见）；隔着雾的外面一圈硬边的光晕。k 光晕大小
  lamp(x, y, z, hw, hh, col, hex, o = {}) {
    const d = z - this.camZ, w = Math.max(hw, d * 0.0042), h = Math.max(hh, d * 0.0027), e = 0.012 + d * 0.0002;
    if (d < 1) return;
    if (d < 55) this.lamps.face(x, y, z + e, w + 0.04, h + 0.04, ZS, COL.signBlack);
    this.lamps.face(x, y, z, w, h, ZS, col);
    if (o.core && d < 40) this.lamps.face(x, y, z - e, w * 0.5, h * 0.5, ZS, o.core);
    const fog = this.mist > 0.85 ? Math.min(1, Math.max(0, (d - 24) / 34)) : 0;   // 隔着的雾越厚，光晕越大、越实
    const r = (o.k ?? 1) * (0.1 + d * 0.0085);
    if (fog > 0.05) this.glow.halo(x, y, z + 0.02, (w + r) * 1.1, h + r, hex, (o.cov ?? 0.55) * fog, 0.55);
  }

  // 远处的灯后面有一块比雾深一点的车影：灯是长在车上的，不是悬着的
  shade(x, z, hw, h) {
    const d = z - this.camZ; if (d < 58 || this.mist < 0.85) return;
    this.lamps.face(x, h / 2 + 0.2, z + 0.035, hw, h / 2, ZS, COL.fogFar4);
  }

  // 这辆车是不是在刹车：比上一次慢了很多，或者停着
  braking(o, t) {
    let m = this.mem.get(o); if (!m) this.mem.set(o, m = { v: o.v, t, till: -1 });
    const dt = t - m.t;
    if (dt > 0) { if (dt < 0.5 && (o.v - m.v) / dt < -1.5) m.till = t + 0.3; m.v = o.v; m.t = t; }
    return t < m.till || Math.abs(o.v) < 0.4 || !!(o.a2 && o.a2.brk);   // 规则里的刹车灯（ai2）也算
  }

  tail(o, x, t, opt = {}) {   // 尾灯：平时暗红，刹车亮红、光晕大一倍、多一盏高位刹车灯
    const D = opt.guide, tk = o.truck, br = opt.brake, zb = o.z - o.len / 2 - (tk ? 0.07 : 0.06);
    const off = D ? o.wid / 2 - 0.3 : tk ? o.wid / 2 - 0.25 : o.wid / 2 - 0.22, y = D ? 0.92 : tk ? 0.75 : 0.8, hw = D ? 0.22 : 0.17, hh = tk ? 0.1 : 0.07;
    const col = br ? COL.lampRedOn : COL.tailDim4, st = { k: br ? 1.35 : 0.8, cov: br ? 0.75 : 0.5, core: br ? COL.brakeCore4 : undefined };
    const sig = o.a2 ? o.a2.sig : 0, on = opt.hazard && !sig && Math.floor((t + opt.ph) / 0.35) % 2 === 0, sigOn = Math.floor(t / 0.22) % 2 === 0;   // 打灯的节奏和 world.js 一样；堵着的车要换道时关掉双闪打转向灯
    this.shade(x, zb, o.wid / 2, tk ? 3.5 : 1.45);
    for (const s of [-1, 1]) {
      if (on || (sig === s && sigOn)) this.lamp(x + s * off, y, zb, hw, hh, COL.hazardOn, AMBER, { k: 1.2, cov: 0.7, core: COL.headLight });
      else this.lamp(x + s * off, y, zb, hw, hh, col, RED, st);
      if (D && D.st === 'exit' && s > 0 && Math.floor(t / 0.28) % 2 === 0) this.lamp(x + s * (o.wid / 2 - 0.66), y, zb, 0.11, 0.1, COL.hazardOn, AMBER, { k: 1.6, cov: 0.8, core: COL.headLight });
    }
    if (tk && zb - this.camZ < 55) for (const q of D ? [-0.8, 0, 0.8] : [-0.95, 0.95]) this.lamp(x + q, 3.5, zb - 0.02, 0.1, 0.05, br ? COL.lampRedOn : COL.tailDim4, RED, { k: 0.4, cov: 0.4 });   // 车厢顶上的示廓灯
    if (br && D) this.lamp(x, 1.5, zb - 0.02, 0.62, 0.06, COL.lampRedOn, RED, { k: 0.7, cov: 0.6, core: COL.brakeCore4 });   // 带路的大车：箱门上一条横着的刹车灯，跟在后面一眼看得见
    if (br && !tk) this.lamp(x, 1.36, o.z - o.len / 2 + 0.95, 0.2, 0.03, COL.lampRedOn, RED, { k: 0.4, cov: 0.4 });
    if (br) this.glow.pool(x, zb - 1.6, 1.5, 1.9, RED, 0.3);   // 刹车灯照红后面一块路
  }

  // 并排的车画在哪：规则里它总在玩家前面十几米，玩家等红灯时它就停在路口中间。画面上让它在停止线前等、有横向车不过去，过了再追上（只挪画面）
  paceZ(G, o) {
    const t = G.t, p = G.cars[0]; let m = this.pz; o = { z: o.z + 3 + 4.5 * Math.sin(t * 0.23 + 1), v: o.v };   // 慢慢地往前窜一点、往后落一点：看得出是另一个人在开
    if (!m || m.G !== G || Math.abs(m.z - o.z) > 90 || t < m.t) { m = this.pz = { G, z: o.z, t }; for (const it of G.W.inters) if (o.z > it.z - 3.4 && o.z < it.z + 20 && p.z < it.z && Drive.lightState(it, t).phase === 'r') m.z = it.z - 3.4; }
    const dt = t - m.t; m.t = t; let want = Math.max(m.z, o.z);
    for (const it of G.W.inters) {
      const stop = it.z - 3.4;
      if (m.z > stop + 0.1 || want <= stop) continue;
      const red = Drive.lightState(it, t).phase === 'r';
      const busy = [0, 0.5, 1, 1.5].some((q) => Drive.crossCars(it, t + q).some((c) => { const x = this.w.X(c.x); return x > 11 && x < 21; }));
      if (busy || (red && p.z < it.z)) want = stop;
    }
    m.z = Math.min(want, m.z + (Math.max(o.v, 4) + 12) * dt);
    return m.z;
  }

  update(G, camZ, pv) {
    const f = this.level.fog, p = G.cars[0], t = G.t, W = this.w;
    this.camZ = camZ; this.done = p.finished;
    const hold = this.level.fogHold && this.level.fogHold();   // 没赶上：雾要到「停在雾里」那张卡翻过去才散（story4.js）
    if (p.z < f.clear || hold) { this.clearT = null; this.mist = 1; }
    else {
      if (this.clearT === null) this.clearT = t - (p.z - f.clear) / Math.max(p.v, 5);
      const k = Math.min(1, (t - this.clearT) / f.clearSec);
      this.mist = p.finished ? 0 : 1 - k * k * (3 - 2 * k);
    }
    this.setMist(this.mist);
    const cam = this.view.camera;
    W.ink.compMat.uniforms.uMistX.value.set(cam.position.x, Math.tan(cam.fov * Math.PI / 360) * cam.aspect, f.sideA, f.sideB);
    const L = this.lamps, g = this.glow, foggy = this.mist > 0.15, zMax = camZ + f.light + 10;
    if (this.boxed !== W.static) {   // 红绿灯的灯箱原来比灯先褪掉，远处只剩悬着的灯片和数字：灯箱也算信号色，和灯一起褪
      this.boxed = W.static;
      for (const m of W.static.children) { const a = m.geometry.getAttribute('zc'); let only = a.count > 0; for (let i = 0; i < a.count && only; i++) only = a.getX(i) === Z.black; if (only) { for (let i = 0; i < a.count; i++) a.setX(i, ZS); a.needsUpdate = true; } }
    }
    for (const q of W.seg4Signs || []) { const d = q.z - camZ; q.m.visible = d > 1 && d < (this.mist > 0.9 ? f.end + 20 : VIEW.drawAhead + 60); }
    for (const q of W.seg4Trees || []) { const d = q.z - camZ; q.m.visible = d > (q.near ? 10 : 1) && d < (this.mist > 0.9 ? f.end + 4 : VIEW.drawAhead + 60); }
    L.begin(); g.begin(); g.mat.uniforms.uFar.value = foggy ? f.light : 0;
    this.ghost.visible = false;
    // 车自带的小灯块是信号色、雾管不到，远处会剩下两个悬空的小方块：雾里不用它，全由这里画
    for (const k in W.pools) { const P = W.pools[k]; for (let i = 0; i < P.used; i++) for (const m of P.items[i].userData.lamps || []) m.visible = !foggy; }   // 大货车、大巴也有（ai2）
    if (foggy) {
      const whole = Drive.dmgLevel(p) < 5 && !pv.blink;
      if (!p.finished && whole) g.beam(pv.x, pv.z + 2.5, 1.0, 3.0, 24, WARM, 0.42);   // 自己的雾灯
      if (whole && this.braking(p, t)) for (const s of [-1, 1]) L.face(pv.x + s * 0.73, 0.8, pv.z - 2.46, 0.17, 0.07, ZS, COL.lampRedOn);
      for (const o of G.traf) {
        if (o.z < camZ + 2 || o.z > zMax) continue;
        const s = o.script, x = W.X(Drive.ox(o)), d = o.z - camZ;
        if (s && s.pace) {   // 并排的车：辅路上的一个剪影，只亮尾灯
          if (this.mist <= 0.6) continue;
          const gz = this.paceZ(G, o), still = o.v < 1;
          const x = W.X(Drive.ox(o)) + 0.35 * Math.sin(t * 0.41);
          this.ghost.visible = true; this.ghost.position.set(x, 0.17, -gz);
          const br = this.braking(o, t) || still;
          for (const q of [-1, 1]) this.lamp(x + q * 0.73, 0.97, gz - 2.46, 0.17, 0.07, br ? COL.lampRedOn : COL.tailDim4, RED, { k: 0.9 });
          g.beam(x, gz + 2.4, 0.9, 1.7, 12, WARM, 0.5, 0.2);
          continue;
        }
        if (o.kind === 'police') {
          const idle = o.st === 'idle';
          if (idle && o.ck === 'hid' && !o.revealed && d > o.visD) continue;
          if (idle && o.ck === 'hid' && !o.revealed && VIEW.popInHidLen > 0 && o.visD - d < VIEW.popInHidLen) continue;   // 车还在「长出来」：灯等它长到原大再画
          if (!idle) this.tail(o, x, t, { brake: this.braking(o, t) });
          else if (d < f.end) for (const q of [-1, 1]) L.face(x + q * (o.wid / 2 - 0.22), 0.8, o.z - o.len / 2 - 0.06, 0.17, 0.07, ZS, COL.lampRedOff);
          if (d < f.end || o.lights) this.bar(x, o.z, o.lights, t);
          continue;
        }
        if (o.kind === 'onc') {
          if (!this.one.has(o)) this.one.set(o, hsh(++this.n, 9, 4) < ONE_LAMP);
          const zf = o.z - o.len / 2 - 0.07, off = o.wid / 2 - (o.truck ? 0.4 : 0.25), y = o.truck ? 0.9 : 0.78, hw = o.truck ? 0.22 : 0.18, hh = o.truck ? 0.11 : 0.08;
          const st = { k: 1.15, cov: 0.7, core: COL.headLight };
          this.lamp(x - off, y, zf, hw, hh, COL.lampYelOn, AMBER, st);
          if (!this.one.get(o)) this.lamp(x + off, y, zf, hw, hh, COL.lampYelOn, AMBER, st);
          else if (d < f.end) { L.face(x + off, y, zf + 0.03, hw + 0.04, hh + 0.04, ZS, COL.signBlack); L.face(x + off, y, zf, hw, hh, ZS, COL.barOff); }   // 坏了一个灯的车
          this.shade(x, zf, o.wid / 2, o.truck ? 3.5 : 1.45);
          g.beam(x, zf, 0.9, 2.2, -14, WARM, 0.5);
          continue;
        }
        const D = (s && s.guide) || null, hazard = o.kind === 'broken' || (o.jf && o.v < 5);   // 堵着的车都打双闪
        const br = this.braking(o, t);
        this.tail(o, x, t, { guide: D, brake: br || !!(D && D.braking), hazard, ph: o.kind === 'broken' ? 0 : o.color * 0.13 + o.lane * 0.11 });
        if (d > 3 && d < 70 && o.kind !== 'broken') g.beam(x, o.z + o.len / 2, 0.9, 1.9, 11, WARM, 0.4);
      }
      if (hold && p.finished) {   // 「停在雾里，四周全是双闪」那张卡：前后左右停着的车，都打双闪
        for (const [i, [lane, dz]] of [[2, -3], [4, -5], [2, 6], [4, 3], [3, 8], [2, 14], [3, 26], [2, 33], [4, 12], [3, 44], [2, 52], [4, 38], [3, 63], [2, 74], [3, 84]].entries()) {
          if (Math.abs(W.X(lane) - pv.x) < 2.2 && Math.abs(dz) < 6.5 || G.traf.some((q) => Math.abs(Drive.ox(q) - lane) < 0.7 && Math.abs(q.z - pv.z - dz) < 7)) continue;
          const m = W.pools.car.take(), o = { x: lane, z: pv.z + dz, len: CONFIG.carLen, wid: CONFIG.carW, v: 0, truck: false };
          m.scale.set(1, 1, 1); m.position.set(W.X(lane), 0, -o.z); m.rotation.set(0, 0, 0); m.userData.body.material.uniforms.uPaint.value = COL['car' + (i % 6)]; m.userData.lamps.forEach((l) => { l.visible = false; });
          this.tail(o, W.X(lane), t, { brake: false, hazard: true, ph: 0.7 * Math.ceil(t / 0.7) - t + 0.02 + (i > 6 && i % 3 === 2 ? 0.36 : 0) });   // 画面停着：近处的都正亮着
        }
        W.pools.car.end();
      }
      for (const it of G.W.inters) {
        if (it.z > zMax || it.z + 20 < camZ) continue;
        for (const c of Drive.crossCars(it, t)) {   // 横向车：看得见的只有侧面的一条灯边和照在横路上的一道光
          const x = W.X(c.x), z = c.zc - 0.98, d = c.zc - camZ;
          if (Math.abs(x) > f.sideB - 3) continue;
          const e = 1 + d / 60;
          L.face(x + c.dir * 2.12, 0.78, z, 0.09 * e, 0.08 * e, ZS, COL.headLight); L.face(x - c.dir * 2.13, 0.8, z, 0.06 * e, 0.07 * e, ZS, COL.tailDim4);
          g.beamX(x + c.dir * 2.2, c.zc, 0.7, 1.9, c.dir * 13, AMBER, 0.62);
          g.halo(x + c.dir * 2.9, 0.9, c.zc, 0.8 + d * 0.01, 0.6 + d * 0.008, AMBER, 0.55);
        }
      }
      // 路边的灯：路灯、警示灯、情报板……（scenery4.js 给的位置）
      for (const q of this.spots) {
        const d = q.z - camZ;
        if (d < 1 || d > Math.min(q.far || 110, q.y > 2.4 ? 56 : 80) || (q.y > 2.4 && q.z < p.z + 1)) continue;
        if (q.blink && Math.floor((t + (q.ph || 0)) / q.blink) % 2) { L.face(q.x, q.y, q.z, q.hw, q.hh, ZS, COL.hazardOff); continue; }
        if (d > 70) L.face(q.x, q.y, q.z + 0.03, q.hw + 0.1, q.hh + 0.08, ZS, COL.signBlack);
        L.face(q.x, q.y, q.z, q.hw, q.hh, ZS, COL[q.col]);
        const fog = this.mist > 0.85 && q.col === 'hazardOn' && q.y < 2.4 ? Math.min(1, Math.max(0, (d - 8) / 40)) : 0, r = q.r + d * 0.006;   // 只有黄闪灯有光晕：路灯、门头灯的浅黄光晕会被看成对面来车
        if (fog > 0.05) g.halo(q.x, q.y, q.z + 0.05, q.hw + r, q.hh + r * 0.8, q.hex, 0.6 * fog * (q.cov || 1));
        if (q.cone && d < 80) g.pool(q.x, q.z, 3.2, 5, WARM, 0.36, q.y0 || 0.02);
      }
    }
    L.end(); g.end();
    // 雾散后并排的那辆：车顶一排警灯（原来的黄方块标记会挡住它，不画了）
    this.marks.begin();
    for (const o of G.traf) {
      const on = o.script && o.script.pace && this.mist <= 0.6 && !p.finished;
      if (on) { const pm = W.pools.police.items.find((q) => q.visible && Math.abs(q.position.z + o.z) < 0.01); if (pm) { pm.userData.lamps[0].material.uniforms.uPaint.value = COL.barRed; pm.userData.lamps[1].material.uniforms.uPaint.value = COL.barBlue; pm.userData.lamps.forEach((l) => { l.visible = true; }); }   // 雾散了：车顶那排警灯看得清颜色（没亮）
          }
    }
    if (p.finished && this.mist <= 0.6) {   // 段尾的卡背后：那辆警车就停在右边辅路上
      const m = W.pools.police.take(); m.scale.set(1, 1, 1); m.position.set(W.X(6.7), 0.17, -(pv.z + 7)); m.rotation.set(0, 0, 0); m.userData.body.material.uniforms.uPaint.value = COL.police;
      m.userData.lamps.forEach((l, i) => { l.visible = true; l.material.uniforms.uPaint.value = i ? COL.barBlue : COL.barRed; }); W.pools.police.end();
    }
    this.marks.end();
  }
  // 警灯：黑灯座里两块灯片、中间一条；亮的时候红蓝轮流，光晕跟着换边
  bar(x, z, lit, t) {
    const L = this.lamps, ph = Math.floor(t / 0.14) % 2, zz = z - 0.3;
    L.face(x, 1.7, zz + 0.04, 0.8, 0.17, ZS, COL.signBlack); L.face(x, 1.7, zz, 0.07, 0.11, ZS, lit ? COL.flashWhite : COL.barOff);
    for (const s of [-1, 1]) {
      const on = lit && (s > 0) === (ph > 0), blue = s > 0;
      L.face(x + s * 0.43, 1.7, zz, 0.29, 0.11, ZS, on ? (blue ? COL.barBlue : COL.barRed) : blue ? COL.blueDim4 : COL.lampRedOff);
      if (on) { this.glow.halo(x + s * 0.43, 1.7, zz, 0.75 + (z - this.camZ) * 0.012, 0.5 + (z - this.camZ) * 0.009, blue ? BLUE : RED, 0.6, 0.55); this.glow.pool(x + s * 1.2, z - 1, 2.6, 3.4, blue ? BLUE : RED, 0.32); }
    }
  }
}

export const WORLD = {
  colors: { straw4: '#d2b568', tailDim4: '#c62f25', brakeCore4: '#ffd0c4', blueDim4: '#16305f', fogCar4: '#dcded9', lampPale4: '#fff4cf', fogFar4: '#d3d1c9', winLit4: '#ffd98a' },
  rail: rail4,
  init(world, view) {
    world.deco = new World4(world, world.level, view);
    world.factory.geo.hgv = hgvGeom(CONFIG.truckLen, CONFIG.truckW);   // 带路的大车
    world.pools.hgv = new Pool(() => world.factory.make('hgv'), world.dyn);
  },
  build(world, G, kit) { world.deco.build(kit); },
  update(world, G, camZ, pv) { world.deco.update(G, camZ, pv); },
  skipTraf(world, o) { return !!(o.script && o.script.pace && (world.deco.mist > 0.6 || world.deco.done)); },   // 并排的车：雾没散只画灯
  trafKind(world, o, kind) { return o.script && o.script.pace ? 'police' : o.script && o.script.guide ? 'hgv' : kind; },          // 散了是警车
};
