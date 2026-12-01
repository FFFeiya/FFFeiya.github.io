// 测试用的脚本司机（只在 URL 参数 drive= 时启用）：每个模拟步之前看一眼路口，用 game.input() 踩油门 / 刹车，
// 和玩家按键走同一条路（输入照样记进 Track）。用来截「停在红灯前说真心话」「等一会儿再闯红灯」这种机器人不会做的画面。
//   drive=waitred   不踩油门（按限速巡航），前面是红 / 黄灯就刹停，绿灯再走
//   drive=runred    同上，但停够 wait 秒（默认 4）就踩油门闯过去
//   hold=秒         开头先原地停这么久（错开到达路口的时机，好碰上红灯）
//   drive=gasred    一直踩油门（超速），但红 / 黄灯照样刹停，绿灯再走（「莽但守红灯」的替身，D5 选种子用）
//   drive=gas       一直踩油门，什么都不管（「从来不停」的替身）
//   以上模式（gas 除外）都会在同车道前车太近时刹车（不追尾）
//   D8 新手教学段的两个替身：
//   drive=obey      什么都守（= waitred：跟在慢车后面不超、两个红灯都停到绿灯、不踩油门不超速）
//   drive=breakall  什么都犯：一直踩油门（超速），同车道前面有慢车就往左压双实线借对向车道超过去、超完回到右边那条道，红灯不停
//   D10a 第 2 段（收费站 + 高速）的两个替身：
//   drive=lawful    全守规矩：开到收费站前挑车少的那条队（只数车，不看大货车）老实排队交费；高速上不踩油门，
//                   前面有慢车就换到另一条同向道（合法），两条都占着就跟着（刹车）；不压线、不走应急车道
//   drive=wild      什么都犯：一直踩油门；收费站挑车少的那条队、贴着前车冲杆；高速上和 breakall 一样压线借对向车道超车
const C = CONFIG;

function tollChoice(G) {   // 现在还没交费的车最少的那条收费道
  let best = null, bw = 1e9;
  for (const L of C.toll.lanes) { const n = G.traf.filter((o) => o.toll && !o.toll.paid && o.toll.lane === L).length; if (n < bw) { bw = n; best = L; } }
  return best;
}

export function makeDriver(game, mode, wait = 4, hold = 0) {
  if (/^(lawful|wild)(@\d)?$/.test(mode)) { const [m, L] = mode.split('@'); return makeDriver2(game, m, L ? +L : null); }   // lawful@2：固定排 2 道那条队（选种子用）
  if (mode === 'obey') mode = 'waitred';
  let lastInt = -1, go = false, stopT = 0, gas = false, brake = false, want = null;
  const set = (g, b) => {
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  const sameDir = (o) => o.kind !== 'onc' && o.kind !== 'police' && o.z > -1000;
  return (G) => {
    const p = G.cars[0];
    if (p.finished || p.out || G.cd > 0) return;
    if (mode === 'breakall') {
      const wantBrake = G.t < hold;
      set(!wantBrake, wantBrake);
      if (p.laneT < 1 || p.pull > 0 || p.slide > 0) return;
      const ahead = G.traf.some((o) => sameDir(o) && Math.abs(Drive.ox(o) - p.x) < 0.6 && o.z - p.z > 0 && o.z - p.z < 32 && o.v < p.v);
      if (p.lane >= 2 && ahead) want = 1;
      else if (p.lane <= 1 && !G.traf.some((o) => sameDir(o) && Drive.ox(o) >= 1.5 && Drive.ox(o) <= 3.5 && o.z - p.z > -9 && o.z - p.z < 26)) want = 3;
      if (want !== null && want < p.lane) game.input('L');
      else if (want !== null && want > p.lane) game.input('R');
      else want = null;
      return;
    }
    if (p.intIdx !== lastInt) { lastInt = p.intIdx; go = false; stopT = 0; }
    const it = G.W.inters[p.intIdx];
    let wantBrake = G.t < hold;   // 开头先停 hold 秒（错开到达路口的时机）
    if (mode === 'gas') { set(!wantBrake, wantBrake); return; }
    for (const o of G.traf) {     // 前面同车道有慢车就刹（不撞）
      if (o.kind === 'onc' || Math.abs(Drive.ox(o) - p.x) > 0.6) continue;
      const dz = o.z - p.z;
      if (dz > 0 && dz < p.v * 0.9 + 9 && o.v < p.v + 0.5) { wantBrake = true; break; }
    }
    if (it && !go) {
      const d = it.z - p.z, ph = Drive.lightState(it, G.t).phase;
      if (ph !== 'g' && d > 0 && d < p.v * p.v / (2 * C.brakeDecel) + 5) wantBrake = true;
      if (p.v < 0.2 && ph !== 'g' && d < 60) { stopT += C.dt; wantBrake = true; }
      if (mode === 'runred' && stopT >= wait && ph === 'r') go = true;
    }
    if (go) set(true, false);
    else if (mode === 'gasred') set(!wantBrake, wantBrake);
    else set(false, wantBrake);
  };
}

// D10a：第 2 段的两个脚本司机（见文件头）
function makeDriver2(game, mode, force = null) {
  let gas = false, brake = false, pick = force, lastCh = -99;
  const set = (g, b) => {
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  const sameDir = (o) => o.kind !== 'onc' && o.kind !== 'police' && o.z > -1000;
  const T = C.toll;
  return (G) => {
    const p = G.cars[0];
    if (p.finished || p.out || G.cd > 0) return;
    if (p.pull > 0) { set(false, false); return; }
    if (T && !p.tollDone && p.z > T.zone[0] - 110 && p.z < T.z + 3) {   // 收费站：挑车少的那条队，之后不换；排队、停车交给规则（tollCap）
      if (pick === null && p.z > T.zone[0] - 100) pick = tollChoice(G);
      if (pick !== null && p.lane !== pick && p.laneT >= 1 && G.tick - lastCh > 30) { game.input(pick > p.lane ? 'R' : 'L'); lastCh = G.tick; }
      set(mode === 'wild', false);
      return;
    }
    const island = T && p.z < T.z + T.island + 5;   // 收费岛还没完：不换道
    const ahead = (L, a, b) => G.traf.some((o) => sameDir(o) && Math.abs(Drive.ox(o) - L) < 0.6 && o.z - p.z > a && o.z - p.z < b);
    if (mode === 'wild') {
      set(true, false);
      if (island || p.laneT < 1 || p.slide > 0) return;
      const slowAhead = G.traf.some((o) => sameDir(o) && Math.abs(Drive.ox(o) - p.x) < 0.6 && o.z - p.z > 0 && o.z - p.z < 32 && o.v < p.v);
      if (p.lane >= 2 && slowAhead) game.input('L');
      else if (p.lane <= 1 && !G.traf.some((o) => sameDir(o) && Drive.ox(o) >= 1.5 && Drive.ox(o) <= 3.5 && o.z - p.z > -9 && o.z - p.z < 26)) game.input('R');
      return;
    }
    // lawful
    let wantBrake = false;
    const slow = G.traf.find((o) => sameDir(o) && Math.abs(Drive.ox(o) - p.x) < 0.6 && o.z - p.z > 0 && o.z - p.z < p.v * 1.6 + 20 && o.v < p.v - 0.5);
    if (slow && !island && p.laneT >= 1 && (p.lane === 2 || p.lane === 3) && G.tick - lastCh > 40) {
      const other = p.lane === 2 ? 3 : 2;
      if (!ahead(other, -12, 45) && !G.cars.some((c) => c !== p && !c.out && Math.round(c.x) === other && Math.abs(c.z - p.z) < 12)) { game.input(other > p.lane ? 'R' : 'L'); lastCh = G.tick; }
    }
    for (const o of G.traf) {   // 前面同车道有慢车就刹（不撞）
      if (!sameDir(o) || Math.abs(Drive.ox(o) - p.x) > 0.6) continue;
      const dz = o.z - p.z;
      if (dz > 0 && dz < p.v * 0.9 + 9 && o.v < p.v + 0.5) { wantBrake = true; break; }
    }
    set(false, wantBrake);
  };
}
