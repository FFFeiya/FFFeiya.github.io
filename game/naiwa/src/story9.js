// 尾声：台词、触发、黑屏回标题。奶蛙不说话，路通不在车上，说话的只有导航。没有结尾卡、没有结算卡。
import { Story } from './story.js';
import { STORY } from './storyconfig.js';
import { BARKS, HONEST, SECTION_NAV, CARDS, SPEAKERS } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { E9 } from './people9.js';
import { Sound9 } from './audio9.js';

export const L9 = {
  start: '您还没有设置目的地。',
  hiker: '前方路边，有陌生人招手。',
  miss: ['您已错过。他抄了近路。', '您又错过了。他站到路中间了。'],
  board: '已为您重新规划路线。',
  crash: ['没东西可掉了。', '架子没事。'],
};
const BOARD_SAY = 2.4, HOME_AFTER = 4.0;   // 上车后多久导航开口；黑屏多久回标题（真实秒）

for (const k of Object.keys(BARKS)) BARKS[k] = Object.assign({}, BARKS[k], { lines: [] });
BARKS.crash = { who: 'nav', lines: L9.crash };
HONEST.splice(0, HONEST.length);
SECTION_NAV.splice(0, SECTION_NAV.length);
TIPS.splice(0, TIPS.length);
STORY.arriveToCard = 0.3;
CARDS.title = Object.assign({}, CARDS.title, { title: '尾声' });
CARDS.opening = { lines: ['第二天一早。', '路通还在睡，副驾空着。', '奶蛙把车开出了院子。'], hint: '空格 / 回车 出发　　H 按喇叭　　踩住 S 能停下' };
CARDS.ending = [];

const inPage = typeof document !== 'undefined';
const CSS = '.epi9 .h-lic,.epi9 .h-heat,.epi9 .h-board,.epi9 .h-light,.epi9 .h-limit,.epi9 .h-spdtag,.epi9 .hud-vio{display:none!important}'   // 没有压力：驾照、被盯上、限速牌、违章章都不画
  + '.epi9 .h-speed.over,.epi9 .h-speed.far{background:#fffdf4!important;color:#111!important}.epi9 .h-speed *{color:#111!important}'
  + '#black9{position:fixed;inset:0;z-index:40;background:#000;opacity:0;pointer-events:none;transition:opacity .9s}#black9.on{opacity:1}';

export class Story9 extends Story {
  newRun() {
    E9.reset(); this.e9 = E9; this.blackT = null; this.boardT = null; this.boardSaid = false;
    if (inPage) {
      document.body.classList.add('epi9');
      if (!document.getElementById('black9')) {
        const s = document.createElement('style'), b = document.createElement('div');
        s.textContent = CSS; document.head.appendChild(s); b.id = 'black9'; document.body.appendChild(b);
      }
      document.getElementById('black9').classList.remove('on');
    }
    super.newRun();
  }
  nav(text, tag, dur = 3.2) { this.dlg.say({ who: SPEAKERS.nav, text, prio: STORY.prio.important, dur, keep: 5, tag }); }
  onEvent(e) {
    super.onEvent(e);
    if (e.kind === 'state' && e.from === 'countdown' && e.to === 'driving') { this.nav(L9.start, 's9_start'); return; }
    if (this.phase !== 'play') return;
    if (e.kind === 'honk') E9.honk(this.game.G);
    else if (e.kind === 'pickup' && e.what === 'miss') { this.dlg.clear(); this.nav(L9.miss[Math.min(e.n, L9.miss.length) - 1], 's9_miss'); }
    else if (e.kind === 'pickup' && e.what === 'board') { this.dlg.clear(); this.boardT = e.t; }
  }
  observe() {
    super.observe();
    const G = this.game.G; if (!G || this.phase !== 'play') return;
    if (E9.step(G) === 'hiker') this.nav(L9.hiker, 's9_hiker', 4);
    if (this.boardT !== null && !this.boardSaid && G.t - this.boardT >= BOARD_SAY) { this.boardSaid = true; this.nav(L9.board, 's9_board', 4); }
  }
  // 到终点：黑屏（phase 记成 result，验收和回放认它），过一会儿回标题
  showEnding() {
    this.phase = 'result'; this.cardIdx = 0; this.mood.force('calm'); this.dlg.clear(); this.blackT = 0; this.render(true);
    if (inPage) document.getElementById('black9').classList.add('on');
  }
  resultHtml() { return ''; }
  key(k) {
    if (this.phase === 'result') { if (k === ' ' || k === 'enter') this.home(); return true; }
    return super.key(k);
  }
  home() {
    if (!inPage || this.gone9) return;
    this.gone9 = true; location.href = window.__replay ? 'runs.html' : location.pathname;
  }
  frame(dt) {
    super.frame(dt);
    if (inPage) {
      if (this.phase === 'result') document.body.classList.add('cards');
      const ck = window.__cockpit; if (ck && ck.psg) ck.psg.seat.visible = false;   // 副驾空着
    }
    if (this.blackT !== null && dt > 0) { this.blackT += dt; if (this.blackT >= HOME_AFTER && !(inPage && window.__replay)) this.home(); }
  }
}

// 脚本司机：obey 停到第一处（经过每个人按一下喇叭），breakall 一直踩油门（错过两次，停在站到路中间的他前面），second 错过一次，stopfei 在老费前面停一下，quiet 同 obey 但不按喇叭
function makeDriver(game, name) {
  if (!['obey', 'lawful', 'second', 'breakall', 'stopfei', 'quiet'].includes(name)) return null;
  let gas = false, brake = false, honked = -99, waited = 0;
  const set = (g, b) => { if (g !== gas) { game.input(g ? 'G1' : 'G0'); gas = g; } if (b !== brake) { game.input(b ? 'B1' : 'B0'); brake = b; } };
  return (G) => {
    const p = G.cars[0]; if (p.finished || p.out || G.cd > 0) return;
    const P = G.pickup, d = CONFIG.pickup.spots[P.i] - p.z, stop = name !== 'breakall' && !(name === 'second' && P.i === 0);
    let b = stop && P.st === 'wait' && d < p.v * p.v / (2 * CONFIG.brakeDecel) + 1.5 && d > -6;
    if (name === 'stopfei' && p.z > 812 && p.z < 850 && waited < 3) { b = true; if (p.v < 0.5) waited += CONFIG.dt; }
    for (const o of G.traf) if (o.kind !== 'onc' && Math.abs(Drive.ox(o) - p.x) < 0.6 && o.z > p.z && o.z - p.z < p.v * 0.9 + 9 && o.v < p.v + 0.5) b = true;
    set(name === 'breakall' && !b, b);
    if (name !== 'breakall' && name !== 'quiet' && p.z - honked > 22) { honked = p.z; game.input('H'); }
  };
}

export const PACK = { Story: Story9, sound: (s) => new Sound9(s), makeDriver };
