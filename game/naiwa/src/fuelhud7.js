// 第 7 段的油表和车重：左上方一块（和 HUD 同样的墨线框）。油条 = 还剩多少，黑刻度 = 到山顶还有多远；
// 下面写照现在这样能不能到、比完整的车快多少。数字都从 game.snapshot() 来，不影响规则。
const CSS = `
#fuel7{position:absolute;left:14px;top:318px;width:200px;background:#fff8e1;border:3px solid #1a1a1a;box-shadow:4px 4px 0 #1a1a1a;transform:skewX(-4deg);padding:7px 10px 8px;font:700 13px/1.35 "Microsoft YaHei",sans-serif;color:#1a1a1a;z-index:5}
.rushui-d #fuel7{top:240px}/* POST7：狂飙表方案 D 没有面板，跟着消息栏上移 */
#fuel7.low{background:#ffd9d0}#fuel7.low .f7-bar i{background:#e5372a}
#fuel7 .f7-h{display:flex;justify-content:space-between}#fuel7 .f7-bar{position:relative;height:14px;border:2px solid #1a1a1a;margin:4px 0 3px;background:#fff}
#fuel7 .f7-bar i{position:absolute;left:0;top:0;bottom:0;background:#f2b51d}#fuel7 .f7-bar b{position:absolute;top:-4px;bottom:-4px;width:3px;background:#1a1a1a}
#fuel7 .f7-w{font-size:12px}#fuel7.miss .f7-go{color:#c81e10}#fuel7.maybe .f7-go{color:#b56a00}#fuel7.ok .f7-go{color:#1c7c34}`;
export class FuelHud7 {
  constructor() {
    if (typeof document === 'undefined' || !document.head) return;   // Node 里跑对白工具时没有页面
    const s = document.createElement('style'); s.textContent = CSS; (document.head).appendChild(s);
    const d = (this.el = document.createElement('div')); d.id = 'fuel7'; d.style.display = 'none';
    d.innerHTML = '<div class="f7-h"><span>油</span><span class="f7-n"></span></div><div class="f7-bar"><i></i><b></b></div><div class="f7-go"></div><div class="f7-w"></div>';
    (document.getElementById('hud') || document.body).appendChild(d);
    const k = (c) => d.querySelector(c);
    this.n = k('.f7-n'); this.go = k('.f7-go'); this.w = k('.f7-w'); this.i = k('.f7-bar i'); this.b = k('.f7-bar b'); this.t = -1;
  }
  update(game) {
    if (!this.el || !game.G) return;
    const G = game.G, on = game.state === 'driving' || game.state === 'countdown';
    this.el.style.display = on ? '' : 'none';
    if (!on || (this.t >= 0 && G.t >= this.t && G.t - this.t < 0.1)) return;
    this.t = G.t;
    const s = game.snapshot(), f = s.fuel; if (!f) return;
    const ok = f.range >= f.need, span = Math.max(f.need * 1.4, 1);   // 油条 = 还能开多远，刻度 = 到山顶还有多远：填到刻度就是到得了
    this.i.style.width = Math.min(100, f.range / span * 100) + '%';
    this.b.style.left = Math.min(98, f.need / span * 100) + '%';
    this.n.textContent = f.svc > 0 && !f.done ? '加油 ' + Math.min(100, Math.round(f.svc / f.own * 100)) + '%' : '还能开 ' + Math.round(f.range / 10) * 10 + ' 米';
    const gap = Math.round(Math.abs(f.range - f.need) / 10) * 10, nl = (s.lost || []).length;
    let more = 0;   // 还要再掉几样才到得了（不加油）
    if (!ok) for (more = 1; more <= f.total - nl; more++) if (f.left / Math.max(f.min, 1 - f.per * (nl + more)) >= f.need) break;
    const can = !ok && more <= 2, far = !ok && (more > 2);
    this.go.textContent = ok ? '照这样：到得了，余 ' + gap + ' 米' : can ? '悬：差 ' + gap + ' 米，再掉 ' + more + ' 样就够' : '差 ' + gap + ' 米，不加油到不了';
    const n = (s.lost || []).length, L = CONFIG.light;
    this.w.textContent = n ? '掉了 ' + n + ' 样 · 比完整的车快 ' + Math.round((s.weight / L.base - 1) * 100) + '%' : '车是完整的：又沉又费油';
    this.el.className = (ok ? 'ok' : can ? 'maybe' : far ? 'miss' : 'miss') + (f.left < f.max * 0.18 ? ' low' : '');
  }
}
