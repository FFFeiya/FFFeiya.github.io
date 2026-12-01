// 声音的所有可调值（D4）。音量都是 0~1 的线性倍数，默认故意放得很小（没人听过）。
// 想关掉某个声音：把它的 on 改成 false；想换音量：改 vol。
// 想去掉某一首音乐：在下面 radio 里对应的 tracks 数组里删掉那一行即可（数组空了 = 这个角色不放音乐）。
// 声音只在第一次按键之后才开始（浏览器的自动播放规则）；只观察游戏，不改模拟。
export const AUDIO = {
  enabled: true,            // 总开关：false = 完全不建音频（URL 参数 audio=0 也可以）
  master: 0.5,              // 总音量
  limiter: true,            // 总线末端的压限器（防止叠在一起时爆音）
  keys: { mute: 'm', music: 'n' },   // M：全部静音 / 恢复；N：只关 / 开音乐（电台）

  // ---- 音效（全部用代码合成，没有声音文件） ----
  sfx: {
    engine:  { on: true, vol: 0.03 },  // D5：0.10 → 0.03（−10.5 dB）。离线量：原来发动机（30 米/秒满油门）RMS 比 lounge 高约 7 dB，现在约低 3 dB，电台是主角
  // 发动机：音高跟车速，踩油门时多一点「负载」声；车停着是怠速
    squeal:  { on: true, vol: 0.12 },  // 轮胎尖叫：车速快时换道、急刹、打滑
    honk:    { on: true, vol: 0.16 },  // FIX9 / FIXGOOSE：玩家按 H
    horn:    { on: true, vol: 0.14 },  // 别人按喇叭：闯红灯穿过横向车流、和对向车擦身而过
    crash:   { on: true, vol: 0.32 },  // 撞车：一声闷响 + 金属刮擦
    shutter: { on: true, vol: 0.20 },  // 红灯拍照：快门两下（和摄像头闪光一起）
    touch: { on: true, vol: 0.07 },    // AI2：车身刚挨上、还没判撞（比 graze 小一档）
    graze: { on: true, vol: 0.12 },    // AI2：轻剐蹭（往旁边车身上换道弹回来），不算撞车
    siren:   { on: true, vol: 0.07 },  // 警笛：警车亮灯（追 / 拦）期间一直响
    chirp:   { on: true, vol: 0.12 },  // 警车刚跟上：短促「呜」一声
    ticket:  { on: true, vol: 0.24 },  // 开罚单：撕纸 + 盖章
    tick:    { on: true, vol: 0.08 },  // 红灯最后 3 秒：每秒轻轻一下
    phone:   { on: true, vol: 0.20 },  // 结尾卡上的手机消息：震两下
    ui:      { on: true, vol: 0.08 },  // 翻卡片
  },
  squealMinSpeed: 15,       // 车速（米/秒）高于这个时换道才尖叫（约 54 km/h）
  brakeSquealSpeed: 13,     // 车速高于这个时踩刹车会尖叫
  squealGap: 1.2,           // 两次轮胎声至少隔多少秒
  tickDist: 160,            // 离路口多少米以内才响红灯滴答

  // ---- 电台（音乐全部从车里的收音机出来） ----
  radio: {
    on: true,
    dir: 'audio/music/',    // 音乐文件目录（相对 index.html）
    // 每个角色用哪些曲目。按局轮换：第 1 局用第 1 首，第 2 局用第 2 首……删掉一行就不再用那首。
    lounge: { vol: 0.20, tracks: [
      'lounge_1.ogg',
      'lounge_2.ogg',
      'lounge_3.ogg',       // notes.md：接缝处音量跳得最大、强拍位置最不确定
    ] },
    busy: { vol: 0.20, tracks: [   // 狂飙档位高时的「忙」版本（更满、更快）
      'busy_1.ogg',
      'busy_2.ogg',         // notes.md：循环处旋律 / 和弦最可能跳
    ] },
    piano: { vol: 0.065, tracks: [  // 停车说真心话时在底下轻轻放一首（文件本身很响，所以音量要远低于电台）
      'piano_1.ogg',
      'piano_2.ogg',        // notes.md：滑音提示最高（可能有人声，先听这首）
      'piano_3.ogg',
    ] },
    ident: { vol: 0.16, tracks: [  // 3 秒的电台台标
      'ident_1.ogg',
      'ident_2.ogg',
      'ident_3.ogg',
      'ident_4.ogg',
    ] },
    static: { on: true, vol: 0.09, dur: 0.75 },   // 撞车时电台「嘶啦」一下
    tone: true,             // 收音机音色（切掉低音和高音，像车里的小喇叭）；false = 原声
    busyTierUp: 3,          // 规则的狂飙档位（0~4）≥ 这个就切到 busy
    busyTierDown: 1,        // ≤ 这个就切回 lounge
    tierHold: 0.6,          // 档位要保持多少秒才切（免得来回跳）
    xfade: 1.6,             // 交叉淡化多少秒（从当前曲目的下一个小节线开始）
    stopSpeed: 0.8,         // 车速（米/秒）低于这个算停住
    stopHold: 0.3,          // 停住多少秒后电台开始变安静
    moveSpeed: 2.0,         // 车速高于这个算重新开起来
    duckTau: 0.22,          // 变安静的时间常数（秒）：约 1 秒内基本无声
    unduckTime: 0.7,        // 重新开起来时电台回到原音量用多少秒
    cutDuckTau: 0.05,       // D7：奶蛙大笑开始时电台（music 总线）静掉的时间常数（秒），几乎是一下切掉
    cutBackTau: 0.3,        // D7：大笑放完后电台回来的时间常数（秒）
    pianoFade: 0.8,         // 钢琴淡入 / 淡出多少秒
    identOnResult: true,    // 结算卡出现时放一个台标
  },
};
