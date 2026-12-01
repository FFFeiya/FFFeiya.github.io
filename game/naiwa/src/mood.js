// 路通的表情（给角色小窗用）：calm 平静 / talk 说话 / scream 尖叫 / relief 松一口气。
// 模型在 demo/models/looks/（looks.json），这里不加载，只给出「现在该是哪个」。
// 用法：
//   mood.onChange((look, prev) => { ...切换小窗里的模型... })
//   mood.current                         现在的表情
// 剧情层调用：mood.scream(时钟, 秒)、mood.relief(时钟, 秒)、mood.update(时钟, 路通在说话吗)；卡片阶段用 mood.force('talk' | null)
// 判定顺序：强制 > 尖叫 > 松一口气 > 说话 > 平静。尖叫结束后自动接一小段松一口气。
import { STORY } from './storyconfig.js';

export const LOOKS = ['calm', 'talk', 'scream', 'relief'];

export class Mood {
  constructor() { this.subs = []; this.reset(); }
  reset() { this.screamUntil = -1; this.reliefUntil = -1; this.forced = null; this.wasScream = false; this.set('calm'); }
  onChange(fn) { this.subs.push(fn); return () => { this.subs = this.subs.filter((f) => f !== fn); }; }
  set(look) {
    if (look === this.current) return;
    const prev = this.current; this.current = look;
    for (const f of this.subs) { try { f(look, prev); } catch (e) { console.error(e); } }
  }
  scream(t, dur = STORY.screamDur) { this.screamUntil = Math.max(this.screamUntil, t + dur); }
  relief(t, dur = STORY.reliefDur) { this.reliefUntil = Math.max(this.reliefUntil, t + dur); }
  force(look) { this.forced = look; if (look) this.set(look); }
  update(t, talking) {
    if (this.forced) { this.set(this.forced); return; }
    const screaming = t < this.screamUntil;
    if (this.wasScream && !screaming) this.relief(t, STORY.reliefAfterScream);
    this.wasScream = screaming;
    this.set(screaming ? 'scream' : t < this.reliefUntil ? 'relief' : talking ? 'talk' : 'calm');
  }
}
