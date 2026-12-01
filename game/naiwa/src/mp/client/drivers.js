// 多人测试用的脚本司机（URL 参数 drive=）：只看自己这一端的世界，返回这一步的按键数。和 demo/tools/mp_test.mjs 里的同名司机一样。
//   script 守规矩 / gasred 一直油门但红灯停 / weave 机器人策略的替身（一直油门、红灯不停、有慢车就换道）/ random 随机按键
import { encodeKeys } from '../match.js';

const C = CONFIG;
function sameDir(o) { return o.kind !== 'onc' && o.kind !== 'police' && o.z > -1000; }
function blockedAhead(G, p, x, d) { return G.traf.some((o) => sameDir(o) && Math.abs(Drive.ox(o) - x) < 0.6 && o.z - p.z > 0 && o.z - p.z < d && o.v < p.v + 0.5) || G.cars.some((o) => o !== p && !o.out && !o.finished && Math.abs(o.x - x) < 0.6 && o.z - p.z > 0 && o.z - p.z < d && o.v < p.v); }
function redAhead(G, p) {
  const it = G.W.inters[p.intIdx]; if (!it) return false;
  const d = it.z - p.z, ph = Drive.lightState(it, G.t).phase;
  return ph !== 'g' && d > 0 && d < p.v * p.v / (2 * C.brakeDecel) + 6;
}
export const DRIVERS = {
  script: () => (G, s) => { const p = G.cars[s]; const b = blockedAhead(G, p, p.x, p.v * 0.9 + 9) || redAhead(G, p); return encodeKeys({ gas: false, brake: b, change: 0 }); },
  gasred: () => (G, s) => { const p = G.cars[s]; const b = redAhead(G, p) || blockedAhead(G, p, p.x, p.v * 0.7 + 7); return encodeKeys({ gas: !b, brake: b, change: 0 }); },
  weave: () => { let want = null; return (G, s) => {
    const p = G.cars[s]; let change = 0;
    if (p.laneT >= 1 && p.pull <= 0 && p.slide <= 0) {
      if (p.lane >= 2 && blockedAhead(G, p, p.x, 32)) { const o = p.lane === 2 ? 3 : 2; want = !blockedAhead(G, p, o, 40) ? o : 1; }
      else if (p.lane <= 1 && !G.traf.some((o) => sameDir(o) && Drive.ox(o) >= 1.5 && Drive.ox(o) <= 3.5 && o.z - p.z > -9 && o.z - p.z < 26)) want = 3;
      if (want !== null && want < p.lane) change = -1; else if (want !== null && want > p.lane) change = 1; else want = null;
    }
    return encodeKeys({ gas: true, brake: false, change });
  }; },
  random: (s) => { let a = 977 + s * 131, left = 0, gas = false, brake = false; const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return () => { let change = 0; if (--left <= 0) { left = 10 + Math.floor(r() * 80); const q = r(); gas = q < 0.6; brake = q > 0.85; if (r() < 0.25) change = r() < 0.5 ? -1 : 1; } return encodeKeys({ gas, brake, change }); }; },
};
export function makeDriver(name, seat) { const f = DRIVERS[name]; return f ? f(seat) : null; }
