// 多人：整局世界状态 G 的「存一份 / 还原一份」（给「先走再改」退回去重算用）。
// 办法：只拷会变的部分，还原时写回原来那些对象（对象的身份不变，车、警车之间的互相引用照样有效）。
// 探底见 demo/notes/mp.md「0. 探底」：比 structuredClone 快一个数量级，而且不怕 G 里的闭包（机器人的随机数发生器）。
//
//   const snap = saveState(G);   // 任意一步之后调用；snap 可以反复还原
//   restoreState(G, snap);        // G 回到存的那一步（原地改，G 还是同一个对象）
//
// 哪些东西算「会变的」（对着 prototypes/_test/src_d4/logic.js 核对过；规则加了新的可变字段要在这里补）：
//   G 的标量（t、tick、cd、over、playerDone、lureN、watchdog …）、input、flash、stat；
//   只增不改的数组（events、marks、finishOrder）：记长度，还原时截断；
//   cars：每辆车浅拷贝一层，下面这些嵌套对象再拷一层（camLog / crashLog 只增，记长度）；
//   AI2：a2（规则里的车流状态）也拷一层——车流的在 traf 那边，赛车的（应急车道到头时的 emg / want / emT）在 CAR_NESTED 里；
//   traf：数组本身（spawnJam 会换成新数组）+ 每辆车的 z、v、x、lane；警车和关卡指定的车（script）整个浅拷贝；
//   W：路口的 offset、hold.fired（关卡可选项「到了才开始数」会改），堵车的 made。其余的 W 生成完就不变。

const CAR_NESTED = ['viol', 'times', 'tk', 'crashBy', 'cmd', 'bot', 'chase', 'inp', 'a2'];
const CAR_APPEND = ['camLog', 'crashLog'];
const G_SKIP = new Set(['W', 'cars', 'traf', 'cops', 'events', 'marks', 'finishOrder', 'input', 'flash', 'stat']);

function copyCar(c) {
  const s = Object.assign({}, c);
  for (const k of CAR_NESTED) { const v = c[k]; if (v && typeof v === 'object') s[k] = Object.assign({}, v); }
  for (const k of CAR_APPEND) s[k] = c[k].length;
  return s;
}
// 逐个键写回（比 Object.assign 写进一个 70 多个字段的活对象快很多：Node 里 7 微秒对 56 微秒，MP2 量的）
function putKeys(o, s) {
  const K = Object.keys(s);
  for (let i = 0; i < K.length; i++) { const k = K[i]; o[k] = s[k]; }
  // 写完再数：写之前数的话，「多了一个键、又少了一个键」时个数相等，多出来的那个会留着
  if (Object.keys(o).length !== K.length) for (const k in o) if (!(k in s)) delete o[k];
}
function putCar(c, s) {
  const logs = {}, old = {};
  for (const k of CAR_APPEND) { logs[k] = c[k]; logs[k].length = s[k]; }
  for (const k of CAR_NESTED) old[k] = c[k];
  putKeys(c, s);
  // 嵌套的小对象写回原来那一个（不换新对象：规则里访问它们的地方不会因为对象换了「形状」变慢；也不会把存档本身交出去被改）
  for (const k of CAR_NESTED) {
    const v = s[k], o = old[k];
    if (v && typeof v === 'object') { if (o && typeof o === 'object') { putKeys(o, v); c[k] = o; } else c[k] = Object.assign({}, v); }
  }
  for (const k of CAR_APPEND) c[k] = logs[k];
}

export function saveState(G) {
  const sc = {};
  for (const k in G) if (!G_SKIP.has(k)) sc[k] = G[k];
  const T = G.traf, n = T.length, num = new Float64Array(n * 4), full = [];
  for (let i = 0; i < n; i++) {
    const o = T[i], j = i * 4;
    num[j] = o.z; num[j + 1] = o.v; num[j + 2] = o.x; num[j + 3] = o.lane;
    if (o.cop) full.push(o, Object.assign({}, o));
    else if (o.script) full.push(o, Object.assign({}, o, { script: Object.assign({}, o.script) }));
  }
  // AI2：每辆车的 a2（打灯、跟车、绕行的状态，只有数字）单独拷一层
  const a2 = new Array(n);
  for (let i = 0; i < n; i++) a2[i] = T[i].a2 ? Object.assign({}, T[i].a2) : null;
  const W = G.W;
  return {
    a2,
    sc, input: Object.assign({}, G.input), flash: Object.assign({}, G.flash), stat: Object.assign({}, G.stat),
    nEv: G.events.length, nMk: G.marks.length, fo: G.finishOrder.slice(),
    cars: G.cars.map(copyCar), traf: T.slice(), num, full, inp0: !!G.cars[0] && G.cars[0].inp === G.input,
    inters: W.inters.map((it) => [it.offset, it.hold ? it.hold.fired : undefined]),
    jams: W.jams.map((jm) => jm.made),
  };
}

export function restoreState(G, S) {
  const K = Object.keys(S.sc);
  for (let i = 0; i < K.length; i++) G[K[i]] = S.sc[K[i]];
  if (Object.keys(G).length !== K.length + G_SKIP.size) for (const k in G) if (!G_SKIP.has(k) && !(k in S.sc)) delete G[k];
  Object.assign(G.input, S.input);
  for (const k in G.flash) if (!(k in S.flash)) delete G.flash[k];
  Object.assign(G.flash, S.flash);
  Object.assign(G.stat, S.stat);
  G.events.length = S.nEv; G.marks.length = S.nMk;
  G.finishOrder.length = 0; for (const v of S.fo) G.finishOrder.push(v);
  for (let i = 0; i < G.cars.length; i++) putCar(G.cars[i], S.cars[i]);
  // 0 号车的 c.inp 就是 G.input（规则里的标记 M 只看 G.input）：putCar 会换成一份拷贝，这里接回同一个对象（MP2 补）
  if (S.inp0) G.cars[0].inp = G.input;
  const T = S.traf.slice(), num = S.num;
  for (let i = 0; i < T.length; i++) { const o = T[i], j = i * 4; o.z = num[j]; o.v = num[j + 1]; o.x = num[j + 2]; o.lane = num[j + 3]; }
  for (let i = 0; i < S.full.length; i += 2) {
    const o = S.full[i], s = S.full[i + 1];
    putKeys(o, s);
    if (s.script && typeof s.script === 'object') o.script = Object.assign({}, s.script);   // 警车的 script 是 true，不是对象
  }
  for (let i = 0; i < T.length; i++) {   // AI2
    const o = T[i], s = S.a2[i];
    if (!s) { if (o.a2) delete o.a2; } else if (o.a2) putKeys(o.a2, s); else o.a2 = Object.assign({}, s);
  }
  G.traf = T;
  S.inters.forEach((v, i) => { const it = G.W.inters[i]; it.offset = v[0]; if (it.hold) it.hold.fired = v[1]; });
  S.jams.forEach((m, i) => { G.W.jams[i].made = m; });
}

// 摘要哈希（各端互相核对用）：只取会影响结果的数，FNV-1a。和 main.js digest()（整局记录）不是一回事，这个每 60 步算一次，要便宜。
export function stateHash(G) {
  let h = 2166136261;
  const mix = (x) => { const v = Math.round(x * 1000) | 0; h = Math.imul(h ^ (v & 0xffff), 16777619); h = Math.imul(h ^ (v >>> 16), 16777619); };
  mix(G.tick); mix(G.events.length); mix(G.traf.length);
  for (const c of G.cars) { mix(c.z); mix(c.v); mix(c.x); mix(c.bar); mix(c.heat); mix(c.license); mix(c.crashes); mix(c.caught); mix(c.finished ? 1 : 0); mix(c.out ? 1 : 0); mix(c.bot ? 1 : 0); }
  for (const u of G.cops) { mix(u.z); mix(u.v); mix(u.x); mix(u.tgt ? u.tgt.id + 1 : 0); mix(u.st.length + u.st.charCodeAt(0)); }
  for (const o of G.traf) mix(o.z);
  return (h >>> 0).toString(16);
}
