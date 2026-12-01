// 帧时间高了自动降超采样（只动画面，规则和哈希不受影响）。单人 main.js 和多人 mp\client\app.js 共用这一份（FIXUI：原来两边各抄了一份）。
// 超采样（VIEW.ss）是画面里最贵的一项：窗口大了以后 2 倍可能慢到没法玩。
// 判法：正常开车时看帧间隔（requestAnimationFrame 的时间差，含显卡画完的时间）。连续 need 个 winMs 毫秒窗口的平均都高于 ms，
//   就降一档：steps 里比现在小的下一个（2 → 1.5 → 1）。降了以后这一页不再升回去；窗口改尺寸时恢复原来的档位重新判断。
// 1.5 档：渲染器按 1.5 倍的分辨率画，缩小时用 4 个双线性采样平均（renderer.js 的 DOWN_FS）；像素数是 2 档的 56%、1 档的 2.25 倍。
// 用法：const a = createAutoSS({ on, driving: () => 现在算不算在开车, resize: () => 重建画布, simT: () => 模拟秒, onFrame: (毫秒) => {} });
//       帧循环里每帧 a.frame(now)；窗口 resize 监听里（在重建画布之前）a.onResize()。
import { VIEW } from './viewconfig.js';

export const AUTO_SS = { ms: 25, winMs: 1000, need: 2, steps: [2, 1.5, 1] };

export function createAutoSS({ on, driving, resize, simT, onFrame }) {
  const A = { on: !!on, base: VIEW.ss, drops: 0, bad: 0, sum: 0, n: 0, t0: 0, prev: 0, avgMs: 0, skipUntil: 0, log: [] };
  A.frame = (now) => {
    const d = A.prev ? now - A.prev : 0; A.prev = now;
    const drv = !!driving() && !document.hidden;
    if (!d || d > 250 || !drv) { A.sum = 0; A.n = 0; A.t0 = now; if (!drv) A.bad = 0; return; }   // 切走、暂停、卡片：不算，重新数
    if (onFrame) onFrame(d);
    if (now < A.skipUntil) { A.t0 = now; return; }
    A.sum += d; A.n++;
    if (now - A.t0 < AUTO_SS.winMs) return;
    A.avgMs = +(A.sum / A.n).toFixed(1); A.sum = 0; A.n = 0; A.t0 = now;
    const to = AUTO_SS.steps.find((x) => x < VIEW.ss);
    if (!A.on || to === undefined) return;
    A.bad = A.avgMs > AUTO_SS.ms ? A.bad + 1 : 0;
    if (A.bad < AUTO_SS.need) return;
    A.bad = 0; A.drops++;
    A.log.push({ t: +(+simT()).toFixed(1), from: VIEW.ss, to, avgMs: A.avgMs, size: innerWidth + 'x' + innerHeight });
    console.info('画面：平均每帧 ' + A.avgMs + ' 毫秒，超采样 ' + VIEW.ss + ' → ' + to);
    VIEW.ss = to; resize(); A.skipUntil = now + 500;
  };
  A.onResize = () => { if (A.on && VIEW.ss !== A.base) VIEW.ss = A.base; A.bad = 0; A.skipUntil = performance.now() + 1000; };
  return A;
}
