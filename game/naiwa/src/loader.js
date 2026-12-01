// INFRA：模型和声音的下载都走这里：失败自动重试（间隔递增）、记进度（载入画面用）、最终失败在画面上给玩家一句话。
// 只管「把文件拿到手」，不碰模拟：哈希和回放不受影响。不引 three.js，Node 里的工具也能 import（levels.js 用）。
//   fetchBytes(url, { optional })  → ArrayBuffer；optional = 这个文件可以没有（404 时返回 null，不重试、不提示）
//   exists(url)                    → 这个文件在不在（404 = 不在；取不到 = 重试，最终失败提示玩家并当成不在）
//   loadFailed(url, why)           → 别处自己重试完还是失败时，借这里的提示（关卡模块的 import）
//   preload(urls)                  → 提前开始下载（声音要等第一次按键才解码，字节可以先下好）；之后 fetchBytes 同一个地址直接拿到
//   Loading.onChange(fn) / Loading.state()  载入画面读进度；Loading.whenIdle() 现在排着的都有结果了

export const LOAD = {
  retryDelays: [400, 1200, 3000],   // 第 1、2、3 次重试前等多少毫秒（一共最多试 4 次）
  failText: '有些画面或声音没下载下来（网络不稳）。刷新页面再试一次。',
};

const items = new Map();   // url → { url, loaded, total, state: loading|retry|done|failed|missing, tries, promise, bytes }
const subs = new Set();
globalThis.__loadIdle = () => Loading.whenIdle().then(() => {});   // FIX6：验收工具用，等所有下载（含重试）都有结果再数
let retries = 0, fails = 0;
const G = globalThis;   // 浏览器里就是 window：__loadRetries / __loadFails 给验收工具数
const emit = () => { for (const f of subs) { try { f(); } catch (e) { /* 载入画面出错不能影响下载 */ } } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const Loading = {
  onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  // 汇总：loaded / total 字节（total 只算服务器报了长度的文件）、文件数、正在重试的、最终失败的
  state() {
    const s = { files: 0, done: 0, loaded: 0, total: 0, unknown: 0, retrying: [], failed: [], retries, fails };
    for (const it of items.values()) {
      if (it.state === 'missing') continue;
      s.files++;
      if (it.state === 'done') s.done++;
      if (it.state === 'retry') s.retrying.push(it.url);
      if (it.state === 'failed') s.failed.push(it.url);
      if (it.total > 0) { s.total += it.total; s.loaded += Math.min(it.loaded, it.total); } else { s.unknown++; s.loaded += it.loaded; }
    }
    s.busy = s.files - s.done - s.failed.length;
    return s;
  },
  async whenIdle() {
    for (;;) {
      const pend = [...items.values()].filter((it) => it.state === 'loading' || it.state === 'retry').map((it) => it.promise.catch(() => {}));
      if (!pend.length) return this.state();
      await Promise.all(pend);
    }
  },
};

// 一次下载：边读边记进度。网络错误、5xx、读到一半断了 → 抛错（外面重试）；404 等 4xx → 返回 { missing: true }（重试也没用）
async function once(it, init) {
  const r = await fetch(it.url, init);
  if (r.status >= 500) throw new Error('服务器回了 ' + r.status);
  if (!r.ok) return { missing: true, status: r.status };
  const len = +r.headers.get('Content-Length') || 0;
  it.total = r.headers.get('Content-Encoding') ? 0 : len;   // 压缩传输时长度对不上解压后的字节数：不报总量
  it.loaded = 0; emit();
  if (!r.body || !r.body.getReader) { const ab = await r.arrayBuffer(); it.loaded = ab.byteLength; return { bytes: ab }; }
  const reader = r.body.getReader(), chunks = [];
  let n = 0, shown = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length; it.loaded = n;
    if (n - shown > 65536) { shown = n; emit(); }
  }
  if (it.total && n < it.total) throw new Error('只收到 ' + n + ' / ' + it.total + ' 字节');
  const out = new Uint8Array(n);
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return { bytes: out.buffer };
}

function start(url, init) {
  const it = { url, loaded: 0, total: 0, state: 'loading', tries: 0, promise: null };
  items.set(url, it);
  it.promise = (async () => {
    let lastErr = null;
    for (let i = 0; i <= LOAD.retryDelays.length; i++) {
      if (i > 0) {
        it.state = 'retry'; retries++; G.__loadRetries = retries; emit();
        console.info('载入重试（第 ' + i + ' 次）：' + url + '（' + (lastErr && lastErr.message) + '）');
        await sleep(LOAD.retryDelays[i - 1]);
      }
      it.tries = i + 1;
      try {
        const r = await once(it, init);
        if (r.missing) { it.state = 'missing'; it.status = r.status; emit(); return null; }
        it.bytes = r.bytes; it.state = 'done'; emit();
        return true;
      } catch (e) { lastErr = e; }
    }
    it.state = 'failed'; it.error = lastErr;
    emit();
    throw lastErr;
  })();
  it.promise.catch(() => {});   // 没人等的预下载失败不算「没处理的 Promise」
  return it;
}

// 最终失败：画面上给玩家一句话（一次就够），并算进 window.__loadFails（验收工具数这个）
let banner = null;
function failed(url, why) {
  fails++; G.__loadFails = fails;
  if (/.glb$/.test(url)) G.__modelFails = (G.__modelFails || 0) + 1;   // FIX6：验收的「缺模型」数这个（驾驶座、大笑以外的模型原来数不到）
  console.warn('载入失败（重试 ' + LOAD.retryDelays.length + ' 次后放弃）：' + url + '（' + why + '）');
  if (banner || typeof document === 'undefined') return;
  banner = document.createElement('div');
  banner.id = 'loadfail';
  banner.textContent = LOAD.failText;
  banner.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;z-index:90;padding:6px 16px;background:#fbfaf4;color:#111;border:3px solid #d8231a;box-shadow:4px 4px 0 #111;font-weight:700;font-size:15px;white-space:nowrap;pointer-events:none;';
  document.body.appendChild(banner);
}

// 下载一个文件的字节。预下载过的直接给；字节交给第一个来要的人之后就放手（不长期占内存），再有人要同一个地址就重新下
export async function fetchBytes(url, opts = {}) {
  let it = items.get(url);
  if (!it || it.state === 'failed' || (it.state === 'done' && !it.bytes)) it = start(url, opts.init);
  let got;
  try { got = await it.promise; }
  catch (e) { if (!it.told) { it.told = true; failed(url, e && e.message); } throw e; }
  if (got === null) {
    if (opts.optional) return null;
    if (!it.told) { it.told = true; failed(url, '服务器上没有这个文件（' + it.status + '）'); }
    throw new Error('没有这个文件：' + url);
  }
  const bytes = it.bytes;
  if (!bytes) return fetchBytes(url, opts);   // 同时有两个人等同一个地址：后到的重新下
  it.bytes = null;
  return bytes;
}

// FIXUI：卡片图片（pics/<id>.png）。平时还是 <img> 直接载入；<img> 报错时 story.js 来这里要：按上面同一套重试再下一遍。
//   → 图片的地址（blob:）；null = 服务器上确实没有这张图（404，照旧显示占位框，不提示）；重试完还是失败 → 抛错（已经在画面上提示过）
const imgUrls = new Map();
export function imageUrl(url) {
  if (!imgUrls.has(url)) {
    const p = fetchBytes(url, { optional: true }).then((b) => (b ? URL.createObjectURL(new Blob([b], { type: 'image/png' })) : null));
    p.catch(() => imgUrls.delete(url));   // 失败的不记：下次翻到这张卡再试
    imgUrls.set(url, p);
  }
  return imgUrls.get(url);
}

// POST5：提前下好并解好码的卡片图片。preloadImage → 图片地址（null = 没有这张）；readyImage：已经好了的地址 / null = 确实没有 / undefined = 还没好（或失败了）
const imgReady = new Map();   // url → { u, im }：im 留着，解好的图不会被丢掉
export async function preloadImage(url) {
  const u = await imageUrl(url);
  if (!u) { imgReady.set(url, null); return null; }
  const im = new Image(); im.src = u;
  try { await im.decode(); } catch (e) { return u; }   // 解不出来：不算好，翻卡时照原来的路走
  imgReady.set(url, { u, im });
  return u;
}
export const readyImage = (url) => { const r = imgReady.get(url); return r ? r.u : r; };

export function preload(urls) { for (const u of urls) if (!items.has(u)) start(u); emit(); }

// 文件在不在（levels.js 的 probe 用）：只看状态码，不留字节。网络错误 / 5xx 重试；重试完还不行就提示玩家，并当成不在
export async function exists(url) {
  let lastErr = null;
  for (let i = 0; i <= LOAD.retryDelays.length; i++) {
    if (i > 0) { retries++; G.__loadRetries = retries; await sleep(LOAD.retryDelays[i - 1]); }
    try {
      // 只问在不在（HEAD），不下内容：GET 了不读的回应会一直挂着算「在途」，别的事一打断就全显示成被取消
      let r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      if (r.status === 405 || r.status === 501) { r = await fetch(url, { cache: 'no-store' }); if (r.body) r.body.cancel().catch(() => {}); }
      if (r.status < 500) return r.ok;
      lastErr = new Error('服务器回了 ' + r.status);
    } catch (e) { lastErr = e; }
  }
  failed(String(url), lastErr && lastErr.message);
  return false;
}
export const loadFailed = (url, why) => failed(String(url), why);
// 载入画面（index.html 的 #loading）：on = false（带测试参数）时直接拿掉。返回 { busy, done() }：
// busy 为真时 main.js 不收按键；模型和声音都有结果了 main.js 调 done() 收起。
export function loadScreen(el, on) {
  try { sessionStorage.removeItem('naiwaBoot'); } catch (e) { /* 入口脚本已经跑起来了：清掉 index.html 的重载计数 */ }
  const ui = { busy: !!(on && el), done() {} };
  if (!el) return ui;
  if (!on) { el.remove(); return ui; }
  const fill = el.querySelector('.ld-fill'), text = el.querySelector('.ld-text'), note = el.querySelector('.ld-note');
  const mb = (n) => (n / 1048576).toFixed(1);
  const draw = () => {
    const s = Loading.state(), known = s.total > 0 && !s.unknown;
    const frac = known ? s.loaded / s.total : s.files ? s.done / s.files : 0;
    fill.style.width = (100 * Math.min(1, frac)).toFixed(1) + '%';
    text.textContent = s.files ? `已下载 ${mb(s.loaded)}${known ? ' / ' + mb(Math.max(s.total, s.loaded)) : ''} MB（${s.done} / ${s.files} 个文件）` : '正在准备……';
    note.textContent = s.failed.length ? `有 ${s.failed.length} 个文件没下载下来，游戏里会缺画面或声音。` : s.retrying.length ? '网络不稳，正在重试……' : '';
  };
  const off = Loading.onChange(draw);
  draw();
  ui.done = () => {
    if (!ui.busy) return;
    ui.busy = false; off(); draw();
    el.classList.add('gone');
    setTimeout(() => el.remove(), 350);
  };
  return ui;
}
