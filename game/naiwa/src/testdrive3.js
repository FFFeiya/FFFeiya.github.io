// 第 3 段的脚本司机（只在测试时用）：和按键走同一条路（game.input）。
//   obey      全守规矩：不超速、不借道，跟在前车后面，鹅走完才走
//   breakall  什么都犯：一直踩油门，前面有慢的就看对面空当借道；鹅群前先停，自己排在最前面、面前这条道的空当够长就钻过去
// FIXGOOSE：鹅群前的几种开法（别的地方都和 obey 一样），用来量每种选择各花多少秒：
//   goosegap 钻空当（排在最前面才钻）　goosehonk 停稳以后按 4 次喇叭　goosecreep 顶着鹅往前拱　gooseram 不刹车直接扎进去　gooseleft 从对面那条道钻
const C = CONFIG;
export function makeDriver3(game, mode) {
  let gas = false, brake = false;
  const st = { go: false, honks: 0, honkT: -99 };   // FIXGOOSE
  const set = (g, b) => {
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  return (G) => {
    const p = G.cars[0];
    if (p.finished || p.out || G.cd > 0) return;
    const others = [];
    for (const o of G.traf) if (o.z > -1000) others.push({ z: o.z, x: Drive.ox(o), v: o.v, len: o.len, onc: o.kind === 'onc' });
    for (const c of G.cars) if (c !== p && !c.out && !c.finished) others.push({ z: c.z, x: c.x, v: c.v, len: C.carLen, onc: false });
    const inLane = (o, L) => Math.abs(o.x - L) < 0.6;
    // 同一条道前面最近的
    const front = (L) => { let b = null; for (const o of others) if (inLane(o, L) && o.z > p.z - 1 && (!b || o.z < b.z)) b = o; return b; };
    const f = front(p.lane);
    let wantBrake = false;
    if (f && !f.onc) {
      const gap = f.z - p.z - (f.len + C.carLen) / 2, cl = p.v - f.v;
      if (gap < 4 || (cl > 0 && gap < 4 + cl * cl / (2 * C.brakeDecel * 0.8) + 3)) wantBrake = f.v < p.v + 0.3;
    }
    // FIXGOOSE：赶鹅过路。玩家的车在鹅前没有自动刹车，脚本司机要自己停
    const gate = G.gates && G.gates[0], H = gate && gate.herd, dG = gate ? gate.z - p.z : -1, eG = dG - C.carLen / 2 - 0.3;
    const atGate = !!H && (gate.st === 'pre' || gate.st === 'cross') && eG > -0.3 && dG < 130;
    const free = (L, sec) => gate.st === 'cross' && gate.tau > 0 && !(gate.frz > 0) && Drive.herdFree(H, gate.tau, L - H.side, L + H.side, sec);
    const occNow = atGate && (gate.st !== 'cross' || Drive.herdOcc(H, gate.tau, p.x - H.side, p.x + H.side));
    const first = atGate && !(f && f.z < gate.z + 1);   // 自己和鹅之间没有别的车
    const gMode = mode.startsWith('goose') ? mode.slice(5) : mode === 'breakall' ? 'gap' : '';   // goose 开头的：路上照全违章开（这样到鹅前时排在前面），鹅前按各自的开法
    if (H && gate.st === 'cross' && eG <= -0.3 && p.z - C.carLen / 2 < gate.z + gate.len + 4) {   // 车身正在鹅走的那一条里：一口气开出去；走的是对面那条道就马上并回来（对面的车就停在前面 10 米）
      if (p.lane === 1 && p.laneT >= 1 && p.z - C.carLen / 2 > gate.z + gate.len + 0.3) game.input('R');   // 车尾出了鹅群才往右并：并早了右边那条道上还有鹅
      set(G.tick % 40 > 2, false); return;   // 被扑以后车熄火：松一下油门再踩
    }
    if (atGate) {
      const stop = eG - 3 < p.v * p.v / (2 * C.brakeDecel * 0.8) + 1;   // 该刹了：停在离鹅 3 米外
      const need = Math.sqrt(2 * (Math.max(0, eG) + 0.4 + gate.len + C.carLen) / C.accelNormal) + 0.5;   // 从停着到车尾出鹅群要几秒（留半秒）
      if (gMode === 'ram' && first) { set(true, false); return; }
      if (gMode === 'creep' && first && eG < 8) {   // 开到跟前才开始拱（原来 130 米外就开始慢慢挪，根本挪不到鹅跟前）
      set(p.v < 1.2 && !stop || p.v < 0.6, p.v > 1.6); return; }
      if (st.go && (!occNow || eG < -0.2)) { set(true, false); return; }
      st.go = false;
      if (gMode === 'honk' && p.v < 0.2 && gate.st === 'cross' && st.honks < 4 && G.t - st.honkT > 3) { st.honks++; st.honkT = G.t; game.input('H'); }
      if (gMode === 'creep' && !first && p.v < 0.5 && p.laneT >= 1 && p.lane === 2 && gate.st === 'cross' && !others.some((o) => inLane(o, 1) && o.z > p.z - 6 && o.z < gate.z + 1)) game.input('L');   // 前面排着车顶不到鹅：借对面那条道开到最前面再顶
      if ((gMode === 'gap' || gMode === 'left') && p.v < 0.5 && p.laneT >= 1) {
        if (first && eG < 9 && free(p.lane, need)) { st.go = true; set(true, false); return; }
        if (gMode === 'left' && p.lane === 2 && gate.st === 'cross' && !others.some((o) => inLane(o, 1) && o.z > p.z - 6 && o.z < gate.z + 1)) { game.input('L'); }
      }
      if (gMode === 'left' && p.lane === 1 && first && p.v < 0.5 && free(1, need) && p.laneT >= 1) { st.go = true; set(true, false); return; }
      if (stop || wantBrake || p.v < 0.2) { set(false, p.v > 0.1 && (stop || wantBrake)); return; }
    }
    if (mode === 'obey') { set(false, wantBrake); return; }
    if (p.laneT < 1 || p.slide > 0) { set(!wantBrake, wantBrake); return; }
    const clear = (L, back, ahead) => !others.some((o) => inLane(o, L) && o.z > p.z - back && o.z < p.z + ahead);
    const onc = others.filter((o) => o.onc && inLane(o, 1) && o.z > p.z - 4).sort((a, b) => a.z - b.z)[0];
    const ttc = onc ? (onc.z - p.z - 6) / Math.max(1, p.v - onc.v) : 99;
    if (p.lane === 2) {
      const slowAhead = f && !f.onc && f.z - p.z < 12 + p.v * 1.3 && f.v < p.v + 6;
      if (!atGate && slowAhead && ttc > 4.2 && clear(1, 6, 14)) game.input('L');
    } else if (p.lane === 1) {
      const room = clear(2, 6.5, 7.5);
      const s2 = front(2), free = !s2 || s2.z - p.z > 18 + p.v * 0.6;
      if (room && (free || ttc < 3)) game.input('R');
      else if (ttc < 3) wantBrake = true;
    } else if (p.lane > 2 && f && f.z - p.z < 25 && clear(2, 8, 20)) game.input('L');
    set(!wantBrake, wantBrake);
  };
}
