// 事件流：规则自己记的事件（G.events，只取玩家的）+ 游戏层推导出的事件，统一从这里发出去。
// 后面的对白、音效、角色小窗都挂在这里：
//   import { Events } from './events.js';
//   const off = Events.on('crash', (e) => { ... });   // 只听一种
//   Events.on('*', (e) => { ... });                    // 全部
//   Events.recent(10)                                 // 最近 10 条（新的在后）
// 每条事件：{ kind, t（模拟秒）, text（规则给的中文说明，可能为空）, src: 'rule' | 'game', ...附加字段 }
//
// 规则事件（src = 'rule'，字段见 logic.js 的 note() 调用处）：
//   red 闯红灯 | cam 路口摄像头（result: caught/escaped, pts）| tail 警车开出来跟着（dur）| tailok 装乖撑过去
//   chase 被盯上、警灯亮（broke = 被跟着还乱来）| stopcmd 靠边停车 | ticket 开罚单（pts, what, arrest）
//   unlic 驾照被吊销 | out 出局（无证被带走）| crash 撞车（n, what）| intel 导航报警察（real, claim）
//   info 提示 | lured / lurer 警车被引走 | mark 玩家按 B 标记 | finish 到达终点 | watchdog 保险触发
// 游戏层事件（src = 'game'）：
//   state 状态机切换（from, to）| status 警察状态变化（from, to：free 没人管 / ahead 前方有警察 / tail 被跟着 / stop 被拦）
//   vioStart / vioEnd 违章开始 / 结束（key: spd sev wrong emerg red, name, dur）| seg 进入新路段（idx, name）
//   tunnel 进出隧道（inside）| jam 进出堵车（inside）| dmg 车况变化（lvl）| deadline 超时了 | arrive 到达（late, time）| arrested 被带走
//   colorMode 色彩模式切换（mode）

const subs = new Map();
const log = [];
const LOG_MAX = 400;

export const Events = {
  on(kind, fn) {
    if (!subs.has(kind)) subs.set(kind, new Set());
    subs.get(kind).add(fn);
    return () => Events.off(kind, fn);
  },
  off(kind, fn) { const s = subs.get(kind); if (s) s.delete(fn); },
  emit(e) {
    log.push(e); if (log.length > LOG_MAX) log.shift();
    for (const key of [e.kind, '*']) {
      const s = subs.get(key);
      if (s) for (const fn of [...s]) { try { fn(e); } catch (err) { console.error(err); } }
    }
  },
  recent(n = 20) { return log.slice(-n); },
  clear() { log.length = 0; },
};
