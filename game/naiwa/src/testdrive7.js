// 第 7 段的脚本司机（只在测试时用，drive=名字）：认得窄处、加油站、限高杆、最后一个弯的警车。
//   obey     守规矩不撞：不超速、窄处慢到挪过去、跟在并排大车后面、油不够就排队加油、被跟着一直守规矩
//   careful  违章但尽量不撞：踩油门，窄处刹到能挪过去，并排大车等对面没车借道超，被跟着就装乖
//   normal   正常违章：踩油门，窄处走口子硬剐，并排大车从中间挤，普通慢车借道绕，被跟着就装乖（快到窄处时不装，留着零件挡车）
//   crash    专门去撞：一直踩油门，撞一下绕开再撞下一辆（POST7：新车流里撞完会被挡住，不能黏着撞），窄处照剐，不进加油站，被跟着也不收
const C = CONFIG;
// opt.station（只给 seg7_fuel.mjs 用）：skip 一定不进站 / queue 一定排队 / cut 一定从头一辆后面的空当插进去
export function makeDriver7(game, mode, opt = {}) {
  const M = { obey: { gas: 0, creep: 1, tail: 1, st: 1 }, careful: { gas: 1, creep: 1, tail: 1, st: 1 }, normal: { gas: 1, creep: 0, tail: 1, st: 1 }, crash: { gas: 1, creep: 0, tail: 0, st: 0, ram: 1 } }[mode];
  if (!M) return null;
  let gas = false, brake = false, lastCh = -99, calm = -99;   // calm：专门撞的，撞完一下后几秒先绕开，不黏着同一辆撞
  const set = (g, b) => {
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  const same = (o) => o.kind !== 'onc' && o.kind !== 'police' && o.z > -1000;
  return (G) => {
    const p = G.cars[0];
    if (p.finished || p.out || p.summit || G.cd > 0) return;
    if (M.ram && p.slide > 0) calm = G.t + 7;
    if (p.pull > 0 || p.slide > 0) { set(false, false); return; }
    // POST7：全局车流 ai2 以后往旁边车身上换道算撞车，跟车要按真实的刹车距离刹（刹车片掉了只剩 55%）
    const dec = C.brakeDecel * (p.lost.brake && C.light ? C.light.brake : 1);
    const gapTo = (o) => Math.abs(o.z - p.z) - (o.len + C.carLen) / 2;
    const beside = (L) => G.traf.some((o) => o.z > -1000 && o.kind !== 'onc' && Math.abs(Drive.ox(o) - L) < 0.85 && (o.z - p.z > 0 ? gapTo(o) < 1.2 + Math.max(0, p.v - o.v) * 0.6 : gapTo(o) < 1.2 + Math.max(0, o.v - p.v) * 0.8))
      || G.cops.some((u) => u.z > p.z - 8 && u.z < p.z + 8 && Math.abs(u.x - L) < 0.85 && u.st !== 'idle');
    const ahead = (L) => G.traf.some((o) => o.z > p.z && o.kind !== 'onc' && Math.abs(Drive.ox(o) - L) < 0.85 && o.v < p.v && gapTo(o) < (p.v * p.v - Math.max(0, o.v) ** 2) / (2 * dec) + 1.5 + (p.v - o.v) * 0.2);
    const tail = () => (p.laneT < 1 && ahead(p.laneFrom)) || ahead(p.lane);   // 要撞上前面的车了
    const go = (L) => { const to = L < p.lane ? p.lane - 1 : p.lane + 1; if (p.laneT >= 1 && L !== p.lane && G.tick - lastCh > 12 && !beside(to)) { game.input(L < p.lane ? 'L' : 'R'); lastCh = G.tick; } };
    const inLane = (L, a, b, k = () => true) => G.traf.some((o) => same(o) && k(o) && Math.abs(Drive.ox(o) - L) < 0.75 && o.z - p.z > a && o.z - p.z < b);
    const onc = (L, d) => G.traf.some((o) => o.kind === 'onc' && Math.abs(o.lane - L) < 0.5 && o.z - p.z > -8 && o.z - p.z < d);
    const S = C.station, short = p.fuel / Drive.fuelRate(p) < C.summit.z - p.z;
    const vis = G.cops.find((u) => u.st === 'idle' && u.z > p.z && u.z - p.z < u.visD);
    let g = !!M.gas, b = false;
    if (opt.station === 'cut' && S && !p.stDone && !p.stIn && p.z > S.a - 60 && p.z < S.pump + 1) {   // 沿 3 道开到空当旁边，慢下来插
      const gapZ = S.pump - (C.carLen + S.slot) / 2, d = gapZ - p.z;   // 头一辆和第二辆之间的空当正中
      if (p.lane !== 3) go(p.lane < 3 ? p.lane + 1 : 3);
      else if (d < 0.9 && p.laneT >= 1 && G.tick % 12 === 0 && d > -3) game.input('R');   // 到了空当旁边：停着等，隔 0.2 秒按一次
      set(false, d < 1 || p.v > Math.max(2, Math.sqrt(d * 8)) || tail()); return;
    }
    if (opt.station !== 'skip' && (opt.station === 'queue' ? p.z > S.a - 60 && p.z < S.pump + 1 && !p.stDone : M.st && S && !p.stDone && short && p.z > S.a - 60 && p.z < S.pump + 1) || (p.stIn && !p.stDone && p.z < S.pump + 1)) {
      if (p.z > S.a) { const q = [4, 5].sort((x, y) => G.traf.filter((o) => o.gq && !o.gq.done && Drive.ox(o) > x - 0.5 && Drive.ox(o) < x + 0.5).length - G.traf.filter((o) => o.gq && !o.gq.done && Drive.ox(o) > y - 0.5 && Drive.ox(o) < y + 0.5).length)[0]; if (p.lane < 4) go(4); else if (p.lane === 4 && q === 5) go(5); }
      set(false, (p.z > S.a && p.lane < 4 && p.v > 8) || tail()); return;
    }
    const it = G.W.inters[p.intIdx];
    if (it && (mode === 'obey' || mode === 'careful' && p.tailBy) && it.z > p.z) { const d = it.z - p.z, ph = Drive.lightState(it, G.t).phase; if (ph !== 'g' && d < p.v * p.v / (2 * C.brakeDecel) + 6) b = true; }
    const near = G.pinch.find((q) => !q.done && q.P.kind !== 'bar' && q.P.kind !== 'slope' && p.z > q.P.z - 130 && p.z < q.P.z + q.P.len + 4);
    if (M.tail && p.tailBy && !(mode === 'normal' && near && p.z > near.P.z - 60)) { g = false; if (p.v > Drive.limitAt(p.z)) b = true; }
    if (mode === 'normal' && vis && p.bar > 22) g = false;
    if (near && near.P.kind !== 'pair') {
      const K = near.P, L = K.slot[0];
      if (p.lane !== L) go(p.lane < L ? p.lane + 1 : p.lane - 1);
      if (M.creep) { const d = K.z - 4 - p.z; if (p.v > 5.2 && d < (p.v * p.v - 27) / (2 * C.brakeDecel * (p.lost.brake ? 0.55 : 1)) + 6) b = true; }
      if (p.lane !== L && K.z - p.z < 45 && K.z > p.z && beside(p.lane < L ? p.lane + 1 : p.lane - 1)) b = true;   // 旁边有车并不过去：慢下来等它过去
      if ((tail() || inLane(p.lane, 0, p.v * 0.8 + 7, (o) => o.v < p.v + 0.3))) b = true;
      set(g && !b, b); return;
    }
    if (near && near.pair && near.pair.some((t) => t.z > p.z - 12 && t.z < p.z + 60 && t.z > -1000)) {   // 并排大车
      const d = Math.min(...near.pair.map((t) => t.z)) - p.z;
      const tailOther = () => G.traf.some((o) => o.z > p.z && !o.pair && o.kind !== 'onc' && Math.abs(Drive.ox(o) - p.lane) < 0.85 && o.v < p.v && gapTo(o) < (p.v * p.v - o.v * o.v) / (2 * dec) + 1.5);   // 并排大车以外的慢车
      if (p.sqz) { set(true, false); return; }
      if (mode === 'normal' || M.ram) { if (p.lane < 2) go(2); b = tailOther(); set(!b, b); return; }
      if (mode === 'careful' && (!onc(1, 190) || p.lane <= 1)) { if (p.lane > 1) go(p.lane - 1); else if (d < -11) go(2); b = p.lane > 1 && tail(); set(!b, b); return; }
      b = (d < p.v * 1.1 + 12 && p.v > 4.5) || tail(); set(false, b); return;
    }
    if (!M.ram || G.t < calm || p.parts >= 8) {
      const block = inLane(p.lane, 0, p.v * 1.1 + 10, (o) => o.v < p.v + 0.3);
      if (p.lane >= 4) go(3);
      else if (p.lane <= 1) { if (!inLane(2, -9, 22)) go(p.lane + 1); else if (onc(1, 60)) { b = p.v > 9; } }
      else if (block) {
        const oth = p.lane === 2 ? 3 : 2;
        if (!inLane(oth, -9, 34) && Drive.laneOk(p.z, oth)) go(oth);
        else if (M.gas && (M.ram || !p.tailBy) && !onc(1, M.ram ? 90 : 150)) go(p.lane - 1);
        else b = inLane(p.lane, 0, p.v * 0.7 + 8, (o) => o.v < p.v + 0.3);
      }
    } else { if (p.lane >= 4) go(3); if (p.lane <= 1 && !inLane(2, -9, 15)) go(2); }
    if ((!M.ram || G.t < calm || p.parts >= 8) && tail()) b = true;
    set(g && !b, b);
  };
}
