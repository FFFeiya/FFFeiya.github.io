// 第 5 段的脚本司机 drive=follow：前半段 = breakall（什么都犯），开道以后在警车那条道里贴着跟。PACK.makeDriver 用它。
import { makeDriver } from './testdrive.js';

const C = CONFIG;
export function makeDriver5(game, mode) {
  if (mode !== 'follow') return null;
  const first = makeDriver(game, 'breakall');
  let gas = null, brake = null;
  const set = (g, b) => {
    if (gas === null) { gas = game.G.input.gas; brake = game.G.input.brake; }   // 从 breakall 接手时按着什么
    if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; }
    if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; }
  };
  return (G) => {
    const p = G.cars[0];
    if (p.finished || p.out || G.cd > 0) return;
    if (G.escort && G.escort.st === 'lead') {   // L5：drive=follow：前半段 = breakall，开道以后在警车那条道里贴着跟
      const u = G.escort.u, gap = u.z - p.z;
      const near = G.traf.some((o) => o.kind !== 'onc' && o !== u && Math.abs(Drive.ox(o) - p.x) < 0.6 && o.z > p.z && o.z - p.z < p.v * 0.8 + 8 && o.v < p.v - 1);
      const b = near || (gap > 0 && gap < 7 + p.v * 0.28 && p.x < 2.9 && u.v < p.v + 0.5);
      set(!b, b);
      // 掉队了、前面有合回来的慢车：从对向车道超过去（前面 90 米没有对向车才出去）
      const blk = G.traf.some((o) => o.kind !== 'onc' && o !== u && Math.abs(Drive.ox(o) - 2) < 0.6 && o.z - p.z > -8 && o.z - p.z < 30 && o.v < p.v + 2);
      const onc = G.traf.some((o) => o.kind === 'onc' && Math.abs(o.lane - 1) < 0.5 && o.z - p.z > -10 && o.z - p.z < 90);
      const want = blk && !onc ? 1 : p.lane === 1 && G.traf.some((o) => o.kind !== 'onc' && o !== u && Math.abs(Drive.ox(o) - 2) < 0.6 && Math.abs(o.z - p.z) < 10) ? 1 : C.escort.lane;
      if (p.laneT >= 1 && p.slide <= 0 && p.pull <= 0 && p.lane !== want) game.input(p.lane > want ? 'L' : 'R');
      return;
    }
    first(G);
  };
}
