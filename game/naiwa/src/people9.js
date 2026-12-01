// 尾声：路边站着的人、老费、招手的人，和他们现在在做什么。只看不改规则：story9.js 每个模拟步调 step，喇叭调 honk；world9.js 和 audio9.js 读。
// at 沿路米数，x 横向（米，右正），idle / act 造型（models/looks/），seg 是哪一段的人，snd 反应的声音（audio9.js），word 头上冒的字
export const PEOPLE = [
  { id: 'mama',     seg: 8, at: 190, x: 6.3,  idle: 'mama_broom',     act: 'mama_wave',     snd: 'sweep', word: '哎！' },
  { id: 'daye',     seg: 3, at: 345, x: 6.3,  idle: 'daye_stand',     act: 'daye_orange',   snd: 'ya', word: '橘子！' },
  { id: 'auntie',   seg: 4, at: 412, x: 6.3, idle: 'auntie_noodle',  act: 'auntie_up',     snd: 'slurp', word: '吸溜——' },
  { id: 'shepherd', seg: 6, at: 505, x: 6.3, idle: 'shepherd_stand', act: 'shepherd_wave', snd: 'baa', word: '咩——' },
  { id: 'parent',   seg: 5, at: 625, x: 6.3,  idle: 'parent_front',   act: 'parent_front',   snd: 'drum', word: '宝宝！咚咚' },
  { id: 'doctor',   seg: 5, at: 665, x: 6.3,  idle: 'doctor_stand',   act: 'doctor_wave',   snd: 'ya', word: '哎！' },
  { id: 'toller',   seg: 2, at: 780, x: 6.3,  idle: 'toller_stand',   act: 'toller_wave',   snd: 'boom', word: '吱——' },
];
// 要载入的造型：写全名（带 .glb）：打静态包的工具按名字带文件。e9_ = 站在路边用的小份（art/story_t/tools/compact9.py 从原模型做）
export const GLB9 = ['e9_mama_broom.glb', 'e9_mama_wave.glb', 'e9_daye_stand.glb', 'e9_daye_orange.glb', 'e9_auntie_noodle.glb', 'e9_auntie_up.glb', 'e9_shepherd_stand.glb', 'e9_shepherd_wave.glb', 'e9_parent_front.glb', 'e9_baby_a.glb', 'e9_rattle.glb', 'e9_doctor_stand.glb', 'e9_doctor_wave.glb', 'e9_toller_stand.glb', 'e9_toller_wave.glb',
  'e9_laofei_stopup.glb', 'e9_laofei_stopdown.glb', 'e9_laofei_wave.glb', 'e9_hiker_stand.glb', 'e9_hiker_wave.glb', 'e9_hiker_run.glb', 'e9_hiker_sit.glb', 'e9_sheep.glb', 'e9_orange_sack.glb'];
export const FEI = { at: 865, x: 5.2, cross: [874, 888], raise: 62, lower: 15, stopD: 45, stopSec: 0.6 };
export const SPOTS = [985, 1085, 1170];   // 招手的人（最后一处他站在路中间）
export const HIKER = { x: 6.2, x2: 5.4, runSec: 1.6, walkSec: 2.0 };
export const REACT = { behind: 6, ahead: 34, dur: 2.8 };   // 按喇叭时，前 ahead 米到后 behind 米的人有反应

const newFei = () => ({ st: 'idle', raiseT: -1, lowerT: -1, stopT: 0, why: '' });
export const E9 = {
  honks: 0, act: {}, fei: newFei(), hikerSeen: false, run: null, log: [],
  reset() { this.honks = 0; this.act = {}; this.fei = newFei(); this.hikerSeen = false; this.run = null; this.log = []; },
  acting(id, t) { const a = this.act[id]; return a !== undefined && t >= a && t - a < REACT.dur ? t - a : -1; },   // 反应了几秒，没在反应 = -1
  honk(G) {   // 这一声喇叭让谁有了反应
    const z = G.cars[0].z, out = []; this.honks++;
    for (const p of PEOPLE) if (p.at - z < REACT.ahead && p.at - z > -REACT.behind && this.acting(p.id, G.t) < 0) out.push(p.id);
    if (this.fei.st === 'down' && Math.abs(FEI.at - z) < REACT.ahead) out.push('laofei');
    const d = SPOTS[G.pickup.i] - z;
    if (G.pickup.st === 'wait' && d < REACT.ahead && d > 0) out.push('hiker');
    for (const id of out) { this.act[id] = G.t; this.log.push({ t: +G.t.toFixed(2), what: 'react', id }); }
  },
  step(G) {   // 返回这一步发生的事：raise / lower / hiker
    const p = G.cars[0], F = this.fei, d = FEI.at - p.z, R = this.run;
    // 开过了：他贴着车尾追两步，然后停在那儿喘
    if (G.pickup.i > (R ? R.n : 0)) this.run = { n: G.pickup.i, t: G.t, z: p.z - 6 };
    else if (R && G.t - R.t < HIKER.runSec) R.z = Math.max(R.z, p.z - 5.5 + 2.2 * Math.min(1, (G.t - R.t) / 0.8));
    const ev = (what) => { this.log.push({ t: +G.t.toFixed(2), what, d: Math.round(d), why: F.why }); return what; };
    if (F.st === 'idle' && d < FEI.raise) { F.st = 'up'; F.raiseT = G.t; return ev('raise'); }
    if (F.st === 'up') {
      F.stopT = p.v < 1 && d < FEI.stopD ? F.stopT + CONFIG.dt : 0;
      if (d < FEI.lower || F.stopT >= FEI.stopSec) { F.st = 'down'; F.lowerT = G.t; F.why = F.stopT > 0 ? 'stopped' : 'near'; return ev('lower'); }
    }
    if (!this.hikerSeen && SPOTS[0] - p.z < 95) { this.hikerSeen = true; return ev('hiker'); }
    return null;
  },
};
