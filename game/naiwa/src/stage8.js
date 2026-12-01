// 第 8 段新结尾里贴在画面上的几样东西：后视镜小画面（老费）、对视的一格、开进院门的按键条、方向盘掉下来（驾驶座小窗）。
// 只看规则状态画，不改规则。后视镜是画出来的（和第 3 段右上角的鹅群小画面同一种做法），他那时候不在规则的路上。
import { imageUrl } from './loader.js';
export const MIRROR = { from: 92, close: 125, turn: 168, to: 192 };   // 沿路米数：出现、贴近、往右拐、消失（岔路在右边 190）

const CSS = `#m8 { position: absolute; left: 50%; top: 92px; width: 340px; height: 112px; margin-left: -170px; border: 5px solid #111; border-radius: 26px; box-shadow: 5px 5px 0 #111; z-index: 3; display: none; }
#stare8 { position: absolute; left: 22px; top: 150px; width: 448px; height: 252px; border: 4px solid #111; box-shadow: 6px 6px 0 #111; z-index: 4; display: none; background: #f4ead0; }
#stare8 img { width: 100%; height: 100%; object-fit: cover; }
body.tk8 .hud-keys { visibility: hidden; }
#keys8 { position: absolute; right: 22px; bottom: 64px; padding: 6px 18px; background: #f2c62e; color: #111; border: 3px solid #111; box-shadow: 4px 4px 0 #111; font-size: 22px; font-weight: 800; white-space: nowrap; z-index: 3; display: none; }
#story .c-tk8 { width: min(580px, 90vw); height: 620px; padding: 20px 26px; overflow: visible; }
#story .c-tk8 .say { font-size: 22px; font-weight: 700; margin: 0; }
#story .c-tk8 .win { position: absolute; left: 50%; top: 62px; width: 440px; bottom: -260px; margin-left: -220px; overflow: hidden; }
#story .c-tk8 .roll { box-sizing: border-box; background: #fff; border: 3px solid #15130f; border-bottom-style: dashed; padding: 10px 22px 340px; min-height: 100%; box-shadow: 6px 6px 0 rgba(0,0,0,.35); }
#story .c-tk8 .roll h4 { margin: 0 0 6px; font-size: 19px; text-align: center; border-bottom: 2px solid #15130f; padding-bottom: 6px; }
#story .c-tk8 .roll div { font-size: 21px; line-height: 1.45; font-weight: 700; visibility: hidden; display: flex; justify-content: space-between; }
#story .c-tk8 .roll div.on { visibility: visible; }
#story .c-tk8 .roll div.seg { margin-top: 8px; border-bottom: 2px solid #15130f; font-size: 18px; }
#story .c-tk8 .roll div.sum { margin-top: 10px; border-top: 4px double #15130f; font-size: 20px; }
#story .c-tk8 .end { position: absolute; left: 26px; bottom: 14px; background: #f2c62e; border: 3px solid #15130f; padding: 2px 10px; font-size: 22px; font-weight: 900; display: none; z-index: 2; }
#story .c-tk8.done .end { display: block; }
#story .c-tk8 .hint { position: absolute; right: 20px; bottom: 8px; z-index: 2; background: var(--paper); }
#story .c-go8 .pic img { display: block; }
#story .c-phone8 .phone { width: auto; max-width: none; } #story .c-phone8 .phone .pm { white-space: nowrap; }`;

export class Stage8 {
  constructor(hud) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const add = (tag, id) => { const e = document.createElement(tag); e.id = id; hud.appendChild(e); return e; };
    this.m = add('canvas', 'm8'); this.m.width = 680; this.m.height = 224;
    this.s = add('div', 'stare8');
    this.im = new Image(); this.im.onload = () => { this.pic = true; this.s.appendChild(this.im); }; imageUrl('pics/stare8.png').then((u) => { if (u) this.im.src = u; }, () => {});   /* FIX6：走 loader.js，失败自动重试 */   // 没有这张图就不出这一格
    this.k = add('div', 'keys8'); this.k.textContent = 'A D 对准院门　　W 走　　S 停';
  }
  // S：story8 的 s8
  frame(G, S, play) {
    const p = G.cars[0], z = p.z, show = (e, on) => { const v = on ? 'block' : 'none'; if (e.style.display !== v) e.style.display = v; };
    const come = !!G.fei && G.fei.side === 'come', mir = play && ((z > MIRROR.from && z < MIRROR.to) || come);   // come：等红灯时他从后面开来
    show(this.m, mir); if (mir) this.mirror(G, z, come ? Math.max(0, Math.min(1, 1 - (z - G.fei.u.z - 5) / 43)) : null);
    show(this.s, play && this.pic && S.stare !== null && G.t - S.stare > 0.5 && G.t - S.stare < 3.4);
    show(this.k, play && !!G.fei && G.fei.done && p.z > 405 && p.z < 506 && (!p.home || p.home.t === null));
    this.wheel(G);
  }
  mirror(G, z, near0) {
    const c = this.m.getContext('2d'), W = 680, H = 224, clamp = (v) => Math.max(0, Math.min(1, v)), hz = 74;
    c.fillStyle = '#1d2446'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#2b3350'; c.beginPath(); c.moveTo(0, hz); for (let i = 0; i <= 8; i++) c.lineTo(i * 85, hz - 16 - 14 * Math.sin(i * 1.7)); c.lineTo(W, hz); c.fill();
    c.fillStyle = '#343a2e'; c.fillRect(0, hz, W, H);
    c.fillStyle = '#4a4e5a'; c.beginPath(); c.moveTo(W / 2 - 26, hz); c.lineTo(W / 2 + 26, hz); c.lineTo(W + 60, H); c.lineTo(-60, H); c.fill();
    c.fillStyle = '#e3b52e'; c.beginPath(); c.moveTo(W / 2 - 1, hz); c.lineTo(W / 2 + 1, hz); c.lineTo(W / 2 + 46, H); c.lineTo(W / 2 + 32, H); c.fill();
    for (let i = 0; i < 6; i++) {   // 路灯往远处退
      const u = ((i + z / 22) % 6) / 6, s = 1 / (1 + u * 9), x = 350 * s, y = hz + 150 * s;
      for (const d of [-1, 1]) { c.fillStyle = '#111'; c.fillRect(W / 2 + d * x - 3 * s, y - 130 * s, 6 * s, 130 * s); c.fillStyle = '#ffdf7a'; c.beginPath(); c.arc(W / 2 + d * x, y - 130 * s, 9 * s, 0, 7); c.fill(); }
    }
    // 老费：越来越近，到岔路口拐走。镜子里左右是反的：他往自己的右边拐，在镜子里往左
    const near = near0 !== null ? near0 : clamp((z - MIRROR.from) / (MIRROR.close - MIRROR.from)), away = near0 !== null ? 0 : clamp((z - MIRROR.turn) / (MIRROR.to - MIRROR.turn)), s = (0.28 + 0.72 * near) * (1 - 0.55 * away);
    if (away < 1) {
      const x = W / 2 - 62 * s - away * 330, y = hz + 18 + 112 * s + Math.sin(G.t * 11) * 1.2;
      c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 5; c.strokeStyle = '#111'; c.lineJoin = 'round';
      const box = (a, b, w, h, f) => { c.fillStyle = f; c.fillRect(a, b, w, h); c.strokeRect(a, b, w, h); };
      c.fillStyle = 'rgba(255,240,170,.22)'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 58, -20); c.lineTo(d * 58 - 90, 50); c.lineTo(d * 58 + 90, 50); c.fill(); }
      box(-74, -14, 26, 22, '#111'); box(48, -14, 26, 22, '#111');
      box(-58, -104, 116, 52, '#f1efe6'); box(-46, -96, 92, 40, '#39414f');
      c.fillStyle = '#f0a03a'; c.beginPath(); c.arc(-18, -62, 19, Math.PI, 0); c.fill(); c.stroke();   // 车里戴帽子的他
      c.fillStyle = '#20263f'; c.beginPath(); c.moveTo(-42, -78); c.lineTo(6, -78); c.lineTo(0, -96); c.lineTo(-38, -96); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#e3b52e'; c.fillRect(-22, -90, 9, 9);
      for (const d of [-26, -10]) { c.fillStyle = '#111'; c.beginPath(); c.arc(d, -70, 3.5, 0, 7); c.fill(); }
      box(-84, -56, 168, 46, '#f1efe6'); c.fillStyle = '#3b6fe8'; c.fillRect(-82, -34, 164, 10);
      for (const d of [-1, 1]) { c.fillStyle = '#fff3bf'; c.beginPath(); c.arc(d * 60, -38, 13, 0, 7); c.fill(); c.stroke(); }
      box(-34, -116, 34, 12, '#25325e'); box(0, -116, 34, 12, '#5e2525');   // 警灯没亮
      c.restore();
    }
    c.fillStyle = '#111'; c.fillRect(0, 0, 118, 40); c.fillStyle = '#ffd400'; c.font = '700 26px "Microsoft YaHei", sans-serif'; c.fillText('后视镜', 18, 30);
  }
  // 停稳以后方向盘从柱子上掉下来，落在奶蛙怀里
  wheel(G) {
    const cp = window.__cockpit; if (!cp || !cp.wheelRoot) return;
    const r = cp.wheelRoot; if (!this.w0) this.w0 = { p: r.position.clone(), x: r.rotation.x };
    const e = this.wheelOf === G ? this.wheelE : null;
    const off = e || G.events.find((x) => x.kind === 'home8' && x.what === 'wheel');
    if (off) { this.wheelOf = G; this.wheelE = off; }
    const t = off ? Math.min(1, (G.t - off.t) / 0.45) : 0, k = t * t;
    r.position.set(this.w0.p.x, this.w0.p.y + 0.09 * k, this.w0.p.z - 0.04 * k);
    r.rotation.x = this.w0.x - 0.25 * k; r.rotation.z = 0.45 * k;
  }
}
