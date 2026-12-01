// 第 6 段的脚本司机（只在测试时用）。
//   obey      不超速，看迎面来的车换道躲；羊走完了踩一下油门就走
//   breakall  一直踩油门，看迎面来的车换道躲
//   careful   不超速，前面两条道都有车就钻港湾等
//   linger    羊走完了赖 30 秒不走、桥后面停 20 秒才掉头，其余同 obey（看催、看后车绕）
//   blind     一直踩油门、从不换道（看撞停要多久）
const C = CONFIG;
export function makeDriver6(game, mode) {
  let gas = false, brake = false;
  const set = (g, b) => {
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  const fast = mode === 'breakall';
  return (G) => {
    const p = G.cars[0], O = C.oneWay;
    if (p.finished || p.out || G.cd > 0) return;
    if (G.roadEnd.t0 !== null && !G.roadEnd.go) { if (!G.input.turn && G.t - G.roadEnd.t0 > (mode === 'linger' ? 20 : 5)) game.input('T1'); return; }   // 停一会儿再按住转向键掉头
    if (G.input.turn) game.input('T0');
    const gt = G.gates[0];
    if (gt.st === 'open' && p.gHeld && p.z < gt.z) { set(G.t - gt.openT > (mode === 'linger' ? 30 : 2), false); return; }
    if ((gt.st === 'pre' || gt.st === 'cross') && p.z < gt.z && p.z > gt.z - 150) {   // 放羊的在拦：停住，松开就等着（blind 一路冲到被拦住；第一遍走 pre 也停）
      let e = gt.z - p.z - C.carLen / 2 - 0.3;
      for (const o of G.traf) if (o.z > p.z && o.z < gt.z + 4 && Math.abs(Drive.ox(o) - p.x) < 0.7) e = Math.min(e, o.z - p.z - (o.len + C.carLen) / 2);   // 前面有先到的车：停在它后面
      const need = p.v * p.v / (2 * C.brakeDecel * 0.8) + 4;
      if (mode !== 'blind') { set(false, e < need + 2); return; }
      if (p.v < 0.3) { set(false, false); return; }
    }
    if (mode === 'blind') { set(true, false); return; }
    // L 道上最近的车还有几秒碰上（迎面的按它现在的速度）
    const ttc = (L) => {
      let best = 99;
      for (const o of G.traf) {
        if (o.z < -1000 || (Math.abs(Drive.ox(o) - L) > 0.7 && o.lane !== L)) continue;
        const d = o.z - p.z, half = (o.len + C.carLen) / 2;
        if (d < -half || d > 220) continue;
        if (Math.abs(d) < half + 1) return 0;
        if (d > 0) best = Math.min(best, (d - half) / Math.max(0.5, p.v - o.v));
      }
      return best;
    };
    const ok = (L) => Drive.laneOk(p.z + 20, L) && Drive.laneOk(p.z, L);
    if (p.laneT < 1 || p.slide > 0) { set(fast, false); return; }
    const bay = O.bays.find((b) => p.z > b[0] - 1 && p.z < b[1] - 20);
    if (p.lane === 3) {   // 港湾里：2 道前面空了就出来
      if (ttc(2) > 2.6 && ok(2)) game.input('L');
      set(false, ttc(2) <= 2.6); return;
    }
    const cur = ttc(p.lane), oth = ttc(3 - p.lane);
    let wantBrake = false;
    if (bay && (mode === 'careful') && Math.min(cur, oth) < 4 && Math.max(cur, oth) < 5 && p.lane === 2 && bay[1] - p.z > 34) { game.input('R'); set(false, true); return; }
    if (cur < 3.2) {
      if (ok(3 - p.lane) && oth > cur + 0.5) game.input(p.lane === 2 ? 'L' : 'R');
      else if (cur < 2) wantBrake = true;
    }
    // 同向的慢车：跟着
    for (const o of G.traf) { const d = o.z - p.z - (o.len + C.carLen) / 2; if (o.kind === 'slow' && d > -1 && d < 30 && Math.abs(Drive.ox(o) - p.x) < 0.8 && p.v > Math.abs(o.v) + Math.max(0, d - 4) * 0.5) wantBrake = true; }
    // 回程的窄桥：桥上有迎面的车就停在桥头等
    const b2 = O.bridge2;
    if (p.z < b2[0] - 4 && b2[0] - p.z < 80 && G.traf.some((o) => o.kind === 'onc' && o.z > p.z && o.z < b2[1] + 45 && !(o.z > b2[1] + 8 && Math.abs(o.v) < 0.5))) wantBrake = wantBrake || b2[0] - p.z < p.v * p.v / (2 * C.brakeDecel) + 14;
    const hard = fast && G.roadEnd.go && p.z > b2[1];   // 硬冲：过了回程的窄桥以后不减速，只换道
    set(fast && (hard || !wantBrake), wantBrake && !hard);
  };
}
