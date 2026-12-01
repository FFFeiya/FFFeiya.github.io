// D9b：记在浏览器里（localStorage）的三样东西：
//   开到过转折点没有（第一次不跳过地开到转折点时记下；记过之后标题上才有「T：从转折点开始」那一行）
//   「从转折点开始（跳过前段）」开没开（下次开局、结算卡 / 失败卡上的重开都沿用）
//   看过哪些后半程说明框（tipsconfig.js 里标了 once 的，每个浏览器只出一次）
// on = false 时什么都不读不写（main.js：带测试参数时默认关，加 store=1 才用；回放也关），读到的都是「没有」。
// localStorage 用不了（隐私模式等）时也当成「没有」，不报错。
const K = { reached: 'naiwa.drive.turnReached', skip: 'naiwa.drive.startTurn', tips: 'naiwa.drive.tipsSeen', story: 'naiwa.drive.storyReached', vio: 'naiwa.drive.vio' /* FIX8 */ };

export class Prefs {
  constructor(on) { this.on = !!on; }
  get(k) { if (!this.on) return null; try { return localStorage.getItem(k); } catch (e) { return null; } }
  set(k, v) { if (!this.on) return; try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 存不了就算了 */ } }

  reached() { return this.get(K.reached) === '1'; }
  setReached() { this.set(K.reached, '1'); }
  skip() { return this.get(K.skip) === '1'; }
  setSkip(v) { this.set(K.skip, v ? '1' : '0'); }

  tipsSeen() { try { return new Set(JSON.parse(this.get(K.tips) || '[]')); } catch (e) { return new Set(); } }
  addTipSeen(id) { if (!this.on) return; const s = this.tipsSeen(); s.add(id); this.set(K.tips, JSON.stringify([...s])); }
  clearTips() { this.set(K.tips, null); }

  // FIX8：每段开到终点时这一段的违章（story.vioRecord()），同一段重玩取最近一次。第 8 段的罚单念它
  vioAll() { try { return JSON.parse(this.get(K.vio) || '{}') || {}; } catch (e) { return {}; } }
  setVio(n, rec) { if (!this.on) return; const a = this.vioAll(); a[n] = rec; this.set(K.vio, JSON.stringify(a)); }

  // F1：开到过的最后一段（至少 1）。setStoryReached 只往大里记
  storyReached() { const n = parseInt(this.get(K.story) || '1', 10); return Number.isFinite(n) && n >= 1 ? n : 1; }
  setStoryReached(n) { if (n > this.storyReached()) this.set(K.story, String(n)); }
}
