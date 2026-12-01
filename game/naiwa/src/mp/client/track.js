// 多人：这一局用哪条路。
//   默认：关卡生成器的路。离线筛好的种子池 demo/src/mp/pool.json（36 条）里挑一条，按池里记的（seed, sub）用 gen.js 的 buildTrack 现场生成
//         ——就是 generateTrack(seed, { verify }) 筛完返回的那一条（浏览器里没有机器人筛子，所以直接用池里记下的子种子；生成后核对 worldSeed）。
//   URL track=l1：第一关转折点之后那一段（match.js 的 MP_LEVEL，上一轮的路）。
// 哪一条：房主按房间码算一个起点，第 r 局用池里第 (起点 + r) 条（「再来一局」换下一条）；选好的编号写进大厅 / 开局消息，所有端一样。
// 一局的种子：池里的路用它的 worldSeed（和建池时评估的第一场一样）；第一关那一段用开局消息里的 seed（上一轮的做法）。
import { buildTrack, toLevel } from '../gen.js';
import { MP_LEVEL } from '../match.js';
import { fetchBytes } from '../../loader.js';   // MP8

export const CUTOFF = 30;   // 第一名到达后再给其余的人多少秒
// MP：收车 30 秒
const MP_OPTS = { mpCutoff: CUTOFF, mpVio: true };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let POOL = null;
export async function loadPool() {
  if (POOL) return POOL;
  const j = JSON.parse(new TextDecoder().decode(await fetchBytes(String(new URL('../pool.json', import.meta.url)))));   // MP8：走 loader.js（失败重试、算进载入画面）
  POOL = j.tracks.map((t) => ({ seed: t.seed, sub: t.sub, worldSeed: t.worldSeed, trackLen: t.trackLen, counts: t.counts,
    modules: t.modules.map((m) => ({ type: m.type, name: m.name, a: m.a, b: m.b })), t1Med: t.metrics ? t.metrics.t1Med : null }));
  return POOL;
}
export const poolSize = () => (POOL ? POOL.length : 0);

// 房间码 → 池里的起点（所有端一样）
export function poolStart(room) { let h = 2166136261; for (const ch of String(room)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % Math.max(1, poolSize()); }
// 第 round 局（从 0 数）用哪条路：{ kind: 'pool', idx } 或 { kind: 'l1' }
export function pickTrack(room, round, kind) { return kind === 'l1' ? { kind: 'l1' } : { kind: 'pool', idx: (poolStart(room) + round) % poolSize() }; }

// 选好的路 → { level（给 createMatch / View）, seed（一局的种子）, info }
export function buildLevel(sel, matchSeed) {
  if (!sel || sel.kind === 'l1') return { level: Object.assign({}, MP_LEVEL, MP_OPTS), seed: matchSeed, info: null };
  const e = POOL[sel.idx];
  const t = buildTrack(e.seed, e.sub);
  if (t.worldSeed !== e.worldSeed || t.config.trackLen !== e.trackLen) throw new Error(`生成的路和种子池对不上：${e.seed}/${e.sub}`);
  // gen.js 的 toLevel 没给 turnStart（createMatch 的 placeGrid 要用）：生成的路从 0 米起跑，2 / 3 道（和建池评估里 startRace 一样）
  const level = Object.assign(toLevel(t), { turnStart: { z: 0, lane: 3 } }, MP_OPTS);
  return { level, seed: t.worldSeed, info: e };
}

// MP7：生成器的段名里有第一关的「机场」（genconfig.js 的段类型名，种子池里也记着），多人里没有机场：只在显示时换个说法，不动生成器和池子
const SEG_SHOW = { '机场路': '终点前的路', '机场高速': '终点前的高速' };

// 大厅里这条路的简介
export function trackHtml(sel) {
  if (!sel) return '';
  if (sel.kind === 'l1') return `<div class="lb-track"><b>第一关后半段</b><span>约 3.2 公里：转折点之后的市区、快速路、机场路（上一轮的路）</span></div>`;
  const e = POOL && POOL[sel.idx]; if (!e) return '';
  const segs = []; for (const m of e.modules) { if (!segs.length || segs[segs.length - 1].name !== m.name) segs.push({ name: m.name, n: 1 }); else segs[segs.length - 1].n++; }
  const c = e.counts || {};
  return `<div class="lb-track"><b>这一局的路：第 ${sel.idx + 1} 号</b><span>总长 ${(e.trackLen / 1000).toFixed(1)} 公里，${e.modules.length} 段</span>`
    + `<div class="lb-segs">${e.modules.map((m) => `<i class="t-${esc(m.type)}" style="flex:${m.b - m.a}">${esc(SEG_SHOW[m.name] || m.name)}</i>`).join('')}</div>`
    + `<span>路口 ${c.inters || 0} 个（摄像头 ${c.cams || 0}）· 堵车 ${c.jams || 0} 处 · 警车 ${c.cops || 0} 辆${e.t1Med ? ` · 机器人跑第一名大约 ${Math.round(e.t1Med / 60 * 2) / 2} 分钟` : ''}</span></div>`;
}
