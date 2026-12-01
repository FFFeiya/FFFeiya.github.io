// POST5：每一段会翻到的过场图。载入画面期间就下好、解好码（走 loader.js 的重试），翻卡那一刻图已经在。
// 漏写一张也不会出错：那张图照旧翻到卡片才去下，只是会先空一下（不露占位框的字）。卡片上换了图要在这里补。
// 这张表只放这一段用到的：img 有两种可能的（赶上 / 没赶上）两张都写。
import { preloadImage } from './loader.js';

export const CARD_PICS = {
  level1: ['arrested', 'arrive', 'kiosk_a', 'pull', 'reroute', 'wreck1'],
  level2: ['l2_arrested', 'l2_noodle', 'l2_noodle_late', 'wreck2'],
  level3: ['arrested', 'seg3_end', 'seg3_lost', 'seg3_orange', 'wreck3'],
  level4: ['fog_arrested', 'fog_stare', 'wreck4'],
  level5: ['escort_arrested', 'escort_stop', 'vet_ok', 'vet_fei', 'wreck5'],
  level6: ['arrested', 'seg6_off', 'seg6_bridge', 'seg6_seat', 'seg6_turn', 'seg6_stone', 'seg6_walk'],   // INTEG：新第 6 段的图
  level7: ['arrested7', 'top7', 'lights7', 'push7'],
  level8: ['arrested', 'yard8', 'couplet8', 'ticket8', 'press8'],
  level9: ['arrested'],
};
// 全部有结果（好了 / 没有这张 / 重试完还是失败）才算完；不会抛错
export function preloadCardPics(levelId) {
  return Promise.allSettled((CARD_PICS[levelId] || []).map((id) => preloadImage(`pics/${id}.png`).then((u) => {
    if (u) document.documentElement.style.setProperty('--pic-' + id, `url("${u}")`);   // 用 CSS 背景画的（press8）从这里拿
  })));
}
