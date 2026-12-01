// 第 8 段的脚本司机（只在测试时用）。
//   end8run   像人一样开：贴着拖拉机过杆、压线超车、闯红灯、最后自己对准院门
//   end8wait  同上，红灯停下等到绿灯
//   end8scrape 同 end8run，院门前多偏一下，剐门柱
import { makeDriver } from './testdrive.js';
const C = CONFIG;
// 玩家的车在鹅前没有自动刹车：面前有鹅、而且开不过去，就停在 3 米外等。返回 true = 这一步该刹 / 该等
function geese(G) {
  const p = G.cars[0], g = G.gates && G.gates[0], h = g && g.herd; if (!h || (g.st !== 'pre' && g.st !== 'cross')) return false;
  const e = g.z - p.z - C.carLen / 2 - 0.3; if (e <= -0.3) return false;
  if (g.st === 'cross' && !(g.frz > 0) && p.v < 1 && Drive.herdFree(h, g.tau, p.x - h.side, p.x + h.side, Math.sqrt(2 * (Math.max(0, e) + g.len + C.carLen) / C.accelNormal) + 0.4)) return false;
  return p.v < 0.2 ? e < 12 : e - 3 < p.v * p.v / (2 * C.brakeDecel * 0.8) + 1;
}
// 公共的脚本司机不认识鹅：它按它的，鹅前由这里替它踩刹车
function withGeese(game, mode) {
  let g = false, b = false, G1 = false, B1 = false, hold = false;
  const base = makeDriver({ input: (k) => { if (k === 'G1') g = true; else if (k === 'G0') g = false; else if (k === 'B1') b = true; else if (k === 'B0') b = false; else if (!hold) game.input(k); } }, mode, 4, 0);
  return (G) => {
    hold = geese(G); base(G); const x = hold ? false : g, y = hold ? true : b;
    if (x !== G1) { game.input(x ? 'G1' : 'G0'); G1 = x; } if (y !== B1) { game.input(y ? 'B1' : 'B0'); B1 = y; }
  };
}
export function makeDriver8(game, mode) {
  if (!game.level || !game.level.config.homeGate) return null;
  if (!/^end8(run|wait|scrape)$/.test(mode)) return withGeese(game, mode);
  let gas = false, brake = false, last = -99, pressed = 0;
  const set = (g, b) => { if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; } if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; } };
  const go = (G, k) => { if (G.tick - last > 24) { game.input(k); last = G.tick; return true; } return false; };
  return (G) => {
    const p = G.cars[0]; if (p.finished || p.out || G.cd > 0) return;
    if (p.pull > 0) { set(false, false); return; }
    if (G.fei.done) {
      set(true, false);
      const want = mode === 'end8scrape' ? 5 : 3;   // 每下 0.57 道：3 下正中
      if (p.z > 463 && pressed < want && go(G, 'R')) pressed++;
      return;
    }
    const it = G.W.inters[0], d = it.z - p.z, ph = Drive.lightState(it, G.t).phase;
    if (p.tollZone || p.z < C.toll.z + C.toll.island + 3) { set(true, false); return; }
    if (geese(G)) { set(false, true); return; }
    if (mode === 'end8wait' && d > 0 && ph !== 'g' && d < p.v * p.v / (2 * C.brakeDecel) + 7) { set(false, true); return; }
    set(true, false);
    if (p.laneT < 1 || p.slide > 0) return;
    const slow = (L, a, b) => G.traf.some((o) => o.kind !== 'onc' && o.kind !== 'police' && Math.abs(Drive.ox(o) - L) < 0.7 && o.z - p.z > a && o.z - p.z < b);
    if (p.lane >= 2 && slow(p.lane, 0, 26)) go(G, 'L');
    else if (p.lane === 1 && !slow(2, -9, 24) && !slow(3, -9, 24)) go(G, 'R');
    else if (p.lane === 2 && !slow(3, -9, 24)) go(G, 'R');
  };
}
