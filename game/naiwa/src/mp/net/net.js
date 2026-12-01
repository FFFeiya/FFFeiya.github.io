// 多人模式的联网层：一个房主，最多三个客人，客人只连房主（星形），客人之间的消息由房主转发。
// 底下用 PeerJS 找人和打洞，没有自己的服务器。接口说明、流程和实测数字见 demo/notes/mpnet.md。
//
// 两类消息：
//   必须送到、按顺序的：走 PeerJS 的数据连接（有序、会重发）。
//   按键包（过时不候）：在同一条 RTCPeerConnection 上另开一条双方约定好编号的数据通道
//   （ordered:false, maxPacketLifeTime:100——100 毫秒内没送到就放弃，在发送队列里等过头的也放弃）。
//   PeerJS 自己的 reliable 选项只管"保不保序"，关掉以后照样重发，所以不用它。
//   这条通道开不出来时，按键包退回走有序通道（stats.fastFallback 记数）。
//   两条通道共用一个拥塞窗口：对局中必达通道上只能有零星的消息，别在上面大量发东西（见 notes/mpnet.md 5.3）。
//
// 这一层不知道游戏规则：消息内容原样传，大厅里的"设置"是一个不透明的对象。

const PROTOCOL = 1
export const SEAT_COUNT = 4
export const PHASES = ['waiting', 'countdown', 'playing', 'ended']
const PREFIX = 'fffeiya-game-naiwa-'
const ROOM_RE = /^[a-z0-9-]{4,20}$/
const ICE_URL = 'https://game-ice.fffeiya.workers.dev'
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }]
const ICE_FRESH_MS = 3600 * 1000
const FAST_LABEL = 'naiwa-fast'
const FAST_ID = 100 // PeerJS 自己那条通道占 0 或 1，这里取一个碰不到的编号
const FAST_LIFE_MS = 100 // 快通道的包最多活这么久；实测比"不重发"（maxRetransmits:0）在丢包多的时候尾巴短得多
const FAST_BUF_MAX = 16 * 1024 // 快通道积压超过这么多就直接丢新包，不排队
const NAME_MAX = 12
const MAX_LINKS = 12 // 房主同时挂着的连接上限（含还没报到的），防止有人拿链接狂连

const DEFAULT_TIMING = {
  pingMs: 500, // 心跳间隔
  deadMs: 4000, // 这么久没收到对端任何东西就判掉线
  helloMs: 8000, // 房主：连上来这么久还不报到就踢掉
  connectMs: 12000, // 客人：一次连接尝试的最长等待
  retryMs: [1500, 3000, 5000], // 客人重连的间隔（依次加长，之后一直用最后一个）
  giveUpMs: 90000, // 客人：连不上房主这么久就认为房间结束
  signalMs: 5000, // 和 PeerJS 服务器的连接断了以后，多久试一次重新接上
  idRetryMs: 3000, // 房主：编号还被上一次占着时，多久重试一次
  idRetryMax: 10, // 房主：编号一直被占，重试这么多次后放弃（多半是同一个房间开了两个房主页面）
  qEvery: 4, // 房主每隔几次心跳把"各座位到房主的延迟"发给大家
}

const NOTES = {
  connecting: '正在连接…',
  reconnecting: '连接断开，正在重连…',
  open: '已连接',
  'id-taken': '房间编号被占用（是不是在别的页面也开着这个房间？）',
  'id-busy': '房间编号还被上一次占着，正在重试…',
  'no-peerjs': '联机组件加载失败',
  'no-host': '找不到房主，房间可能已经结束',
  'host-gone': '房主离开，房间已结束',
  'room-closed': '房主关闭了房间',
  full: '房间已满',
  started: '这一局已经开始，现在不能加入',
  token: '这个座位已经有人了',
  version: '双方页面版本不同，请都刷新一下',
  kicked: '你被房主请出了房间',
  bad: '加入请求不对',
  incompatible: '这个浏览器不支持联机',
}

let iceCache = null // { at, servers }

async function resolveIce(mode) {
  if (Array.isArray(mode)) return { servers: mode, source: 'custom' }
  if (mode === 'none') return { servers: [], source: 'none' }
  if (mode === 'stun') return { servers: STUN, source: 'stun' }
  if (iceCache && Date.now() - iceCache.at < ICE_FRESH_MS) return { servers: iceCache.servers, source: 'relay' }
  try {
    const res = await fetch(ICE_URL, { signal: AbortSignal.timeout(4000) })
    const data = res.ok ? await res.json() : null
    if (data && Array.isArray(data.iceServers) && data.iceServers.length) {
      iceCache = { at: Date.now(), servers: [...data.iceServers, STUN[1]] }
      return { servers: iceCache.servers, source: 'relay' }
    }
  } catch (e) { /* 拿不到中转凭据就只用 STUN */ }
  return { servers: STUN, source: 'stun-fallback' }
}

function randomChars(n) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const buf = new Uint32Array(n)
  globalThis.crypto.getRandomValues(buf)
  let s = ''
  for (const v of buf) s += chars[v % chars.length]
  return s
}

export function randomRoomCode() {
  const s = randomChars(8)
  return `${s.slice(0, 4)}-${s.slice(4)}`
}

export function isRoomCode(s) {
  return typeof s === 'string' && ROOM_RE.test(s)
}

// 邀请链接：<页面地址>?room=xxxx-xxxx
export function inviteLink(room, base) {
  const u = new URL(base || globalThis.location.href)
  u.search = ''
  u.hash = ''
  u.searchParams.set('room', room)
  return u.toString()
}

function defaultNow() {
  return performance.timeOrigin + performance.now()
}

function safeStore(storage) {
  let s = storage
  if (!s) { try { s = globalThis.localStorage } catch (e) { s = null } }
  return {
    get(k) { try { const v = s && s.getItem(k); return v ? JSON.parse(v) : null } catch (e) { return null } },
    set(k, v) { try { if (s) s.setItem(k, JSON.stringify(v)) } catch (e) { /* 存不了就算了 */ } },
    del(k) { try { if (s) s.removeItem(k) } catch (e) { /* 同上 */ } },
  }
}

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const cleanName = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '')
const emptySeat = () => ({ kind: 'empty', name: '', ready: false, connected: false })
const isSeat = v => Number.isInteger(v) && v >= 0 && v < SEAT_COUNT

function newQuality() {
  return { rtt: null, min: null, jitter: 0, last: null, offset: 0, n: 0, samples: [] }
}

// 搭配：三个短字符串，别的一概不要（大厅会存盘、会广播，不能让人塞大东西进来）
const wireLook = v => Object.fromEntries(['head', 'face', 'neck'].map(k => [k, v && typeof v[k] === 'string' ? v[k].slice(0, 16) : '']))

export function createNet(opts) {
  const room = String((opts && opts.room) || '')
  if (!ROOM_RE.test(room)) throw new Error('房间码格式不对')
  const isHost = !!opts.isHost
  const T = { ...DEFAULT_TIMING, ...(opts.timing || {}) }
  const store = safeStore(opts.storage)
  const clock = opts.now || defaultNow
  const hostId = PREFIX + room
  const hostKey = `naiwa.mp.host.${room}`
  const tokenKey = `naiwa.mp.token.${room}`

  const listeners = { message: new Set(), seat: new Set(), status: new Set(), lobby: new Set() }
  const stats = { sentReliable: 0, sentFast: 0, recvReliable: 0, recvFast: 0, relayed: 0, fastFallback: 0, fastDropped: 0, peersOpened: 0, connects: 0 }

  let status = 'idle'
  let statusReason = ''
  let closed = false
  let peer = null
  let peerPending = false
  let lastSignalTry = 0
  let iceSource = ''
  let idTries = 0
  let tickTimer = null
  let tickCount = 0
  let restartTimer = null
  let myName = cleanName(opts.name)
  let lobby = { rev: 0, phase: 'waiting', startAt: null, settings: {}, seats: Array.from({ length: SEAT_COUNT }, emptySeat) }

  // 房主一侧
  const links = new Set()
  const seatLinks = new Array(SEAT_COUNT).fill(null)
  let tokens = new Array(SEAT_COUNT).fill(null) // 各座位的令牌，只有房主知道，不广播
  const seatReason = {} // 下一次这个座位变化要带上的原因

  // 客人一侧
  let mySeat = isHost ? 0 : -1
  let guestLink = null
  let retryTimer = null
  let tries = 0
  let lostAt = 0
  let everSeated = false
  let lastOffset = 0
  let hostTable = null // 房主发来的"各座位到房主的延迟 / 抖动"

  // ---------- 事件 ----------

  function emit(type, payload) {
    for (const fn of [...listeners[type]]) {
      try { fn(payload) } catch (e) { console.error('[net] 监听函数出错', e) }
    }
  }

  function on(type, fn) {
    if (!listeners[type]) throw new Error(`没有这种事件：${type}`)
    listeners[type].add(fn)
    return () => listeners[type].delete(fn)
  }

  function setStatus(next, reason = '') {
    if (status === next && statusReason === reason) return
    status = next
    statusReason = reason
    emit('status', { status, reason, note: NOTES[reason] || NOTES[next] || '' })
  }

  // ---------- 大厅 ----------

  function setLobbyState(next) {
    const prev = lobby
    lobby = next
    for (let i = 0; i < SEAT_COUNT; i++) {
      const a = prev.seats[i], b = next.seats[i]
      const reason = seatReason[i]
      delete seatReason[i]
      if (a.kind !== b.kind || a.connected !== b.connected || reason === 'rejoin') {
        emit('seat', { seat: i, kind: b.kind, connected: b.connected, name: b.name, reason: reason || '' })
      }
    }
    emit('lobby', lobby)
  }

  function persistHost() {
    store.set(hostKey, { v: PROTOCOL, tokens, lobby })
  }

  // 房主改大厅的唯一入口：改完版本号加一、存盘、广播。
  function commit(mutate) {
    const next = clone(lobby)
    mutate(next)
    next.rev = lobby.rev + 1
    setLobbyState(next)
    persistHost()
    for (const l of seatLinks) if (l) linkSend(l, { t: 'lobby', lobby: next }, true)
  }

  function setLobby(patch) {
    if (!isHost || closed || !patch) return false
    const kicks = []
    commit(l => {
      if ('settings' in patch) l.settings = clone(patch.settings) ?? {}
      if ('phase' in patch && PHASES.includes(patch.phase)) l.phase = patch.phase
      if ('startAt' in patch) l.startAt = typeof patch.startAt === 'number' ? patch.startAt : null
      for (const [k, p] of Object.entries(patch.seats || {})) {
        const i = Number(k)
        if (!isSeat(i) || !p) continue
        const s = l.seats[i]
        if (i > 0 && (p.kind === 'empty' || p.kind === 'bot')) {
          if (s.kind === 'human') kicks.push(i)
          l.seats[i] = { kind: p.kind, name: p.kind === 'bot' ? cleanName(p.name) || '机器人' : '', ready: p.kind === 'bot', connected: false }
          continue
        }
        if ('name' in p) s.name = cleanName(p.name) || s.name
        if ('ready' in p) s.ready = !!p.ready
        if ('look' in p) s.look = wireLook(p.look)
      }
    })
    for (const i of kicks) {
      tokens[i] = null
      const l = seatLinks[i]
      seatLinks[i] = null
      if (l) { linkSend(l, { t: 'no', reason: 'kicked' }, true); setTimeout(() => dropLink(l, 'kicked'), 300) }
    }
    if (kicks.length) persistHost()
    return true
  }

  function setSeat(seat, patch) {
    return setLobby({ seats: { [seat]: patch } })
  }

  function kick(seat) {
    return seat > 0 && setSeat(seat, { kind: 'empty' })
  }

  function setReady(ready) {
    if (isHost) return setSeat(0, { ready: !!ready })
    return !!guestLink && guestLink.welcomed && linkSend(guestLink, { t: 'req', k: 'ready', v: !!ready }, true)
  }

  function setName(name) {
    myName = cleanName(name) || myName
    if (isHost) return setSeat(0, { name: myName })
    return !!guestLink && guestLink.welcomed && linkSend(guestLink, { t: 'req', k: 'name', v: myName }, true)
  }

  // 饰品（只是外观）：联网层只管转，认不认识由上层查
  function setLook(look) {
    if (isHost) return setSeat(0, { look })
    return !!guestLink && guestLink.welcomed && linkSend(guestLink, { t: 'req', k: 'look', v: wireLook(look) }, true)
  }

  // 房主：定一个开局时刻（房主的钟），大家各自换算成自己的钟。
  function startIn(delayMs = 3000) {
    if (!isHost) return null
    const at = Math.round(clock() + delayMs)
    setLobby({ phase: 'countdown', startAt: at })
    return at
  }

  // ---------- 一条连接（房主对每个客人一条，客人对房主一条） ----------

  function makeLink(conn) {
    return { conn, fast: null, seat: -1, welcomed: false, dead: false, lastSeen: clock(), q: newQuality(), timer: null }
  }

  function attachFast(link) {
    try {
      const pc = link.conn.peerConnection
      if (!pc || typeof pc.createDataChannel !== 'function') return
      const life = opts.fastLifeMs === undefined ? FAST_LIFE_MS : opts.fastLifeMs
      const how = life > 0 ? { maxPacketLifeTime: life } : { maxRetransmits: 0 }
      const dc = pc.createDataChannel(FAST_LABEL, { negotiated: true, id: FAST_ID, ordered: false, ...how })
      dc.onmessage = e => {
        if (link.dead) return
        let msg
        try { msg = JSON.parse(e.data) } catch (err) { return }
        onWire(link, msg, false)
      }
      dc.onerror = () => {}
      link.fast = dc
    } catch (e) {
      link.fast = null
    }
  }

  const fastOpen = link => !!link.fast && link.fast.readyState === 'open'

  function linkSend(link, obj, reliable) {
    if (!link || link.dead || !link.conn || !link.conn.open) return false
    if (!reliable) {
      if (fastOpen(link)) {
        if (link.fast.bufferedAmount > FAST_BUF_MAX) { stats.fastDropped++; return false }
        try { link.fast.send(JSON.stringify(obj)); return true } catch (e) { return false }
      }
      if (obj.t === 'm') stats.fastFallback++
    }
    try { link.conn.send(obj); return true } catch (e) { return false }
  }

  function closeLink(link) {
    link.dead = true
    clearTimeout(link.timer)
    try { if (link.fast) link.fast.close() } catch (e) { /* 已经关了 */ }
    try { link.conn.close() } catch (e) { /* 已经关了 */ }
  }

  function ping(link) {
    linkSend(link, { t: 'pi', a: clock() }, false)
  }

  function pingBurst(link) {
    for (let i = 0; i < 5; i++) setTimeout(() => { if (!link.dead) ping(link) }, 60 + i * 90)
  }

  function onPong(link, msg) {
    const now = clock()
    const r = now - msg.a
    if (!(r >= 0 && r < 60000) || typeof msg.b !== 'number') return
    const q = link.q
    if (q.rtt === null) q.rtt = r
    else {
      q.jitter += (Math.abs(r - q.last) - q.jitter) / 8
      q.rtt += (r - q.rtt) / 8
    }
    q.last = r
    q.n++
    q.samples.push({ r, o: msg.b - (msg.a + r / 2) })
    if (q.samples.length > 16) q.samples.shift()
    // 钟差取最近一批里来回最快的那一次算出来的：路上耽搁越少，对称的假设越准。
    let best = q.samples[0]
    for (const s of q.samples) if (s.r < best.r) best = s
    q.min = best.r
    q.offset = best.o
    if (!isHost) lastOffset = best.o
  }

  function onWire(link, msg, viaReliable) {
    if (!msg || typeof msg.t !== 'string') return
    link.lastSeen = clock()
    if (msg.t === 'pi') { linkSend(link, { t: 'po', a: msg.a, b: clock() }, viaReliable); return }
    if (msg.t === 'po') { onPong(link, msg); return }
    if (isHost) onHostWire(link, msg, viaReliable)
    else onGuestWire(link, msg, viaReliable)
  }

  function deliver(from, to, data, reliable) {
    if (reliable) stats.recvReliable++
    else stats.recvFast++
    emit('message', { from, to, data, reliable })
  }

  // ---------- 房主 ----------

  function hostInit() {
    const saved = store.get(hostKey)
    if (saved && saved.v === PROTOCOL && saved.lobby && Array.isArray(saved.tokens)) {
      tokens = saved.tokens.slice(0, SEAT_COUNT)
      lobby = saved.lobby
      for (let i = 1; i < SEAT_COUNT; i++) lobby.seats[i].connected = false
      if (myName) lobby.seats[0].name = myName
      else myName = lobby.seats[0].name
    }
    lobby.seats[0] = { kind: 'human', name: myName || '房主', ready: lobby.seats[0].ready, connected: true }
    persistHost()
  }

  function hostAccept(conn) {
    if (links.size >= MAX_LINKS) { try { conn.close() } catch (e) { /* 不管 */ } return }
    const link = makeLink(conn)
    links.add(link)
    link.timer = setTimeout(() => { if (link.seat < 0) dropLink(link, 'no-hello') }, T.helloMs)
    conn.on('open', () => { link.lastSeen = clock(); attachFast(link) })
    conn.on('data', d => { if (!link.dead) onWire(link, d, true) })
    conn.on('close', () => dropLink(link, 'closed'))
    conn.on('error', () => dropLink(link, 'error'))
  }

  function dropLink(link, reason) {
    if (!links.has(link)) return
    links.delete(link)
    closeLink(link)
    const seat = link.seat
    if (seat > 0 && seatLinks[seat] === link) {
      seatLinks[seat] = null
      if (lobby.seats[seat].kind === 'human' && lobby.seats[seat].connected) {
        seatReason[seat] = reason
        commit(l => { l.seats[seat].connected = false })
      }
    }
  }

  function reject(link, reason) {
    linkSend(link, { t: 'no', reason }, true)
    link.seat = -2 // 不再理它发来的任何东西
    setTimeout(() => dropLink(link, 'rejected'), 500)
  }

  // 报到：令牌对得上某个座位就回那个座位；是新人就在"等人 / 结束"阶段分一个空座位（没有空的就顶掉机器人）。
  function admit(link, msg) {
    if (msg.v !== PROTOCOL) return reject(link, 'version')
    const token = typeof msg.token === 'string' && msg.token.length >= 16 && msg.token.length <= 64 ? msg.token : ''
    if (!token) return reject(link, 'bad')
    let seat = tokens.indexOf(token)
    if (isSeat(msg.seat) && msg.seat !== seat) return reject(link, msg.seat === 0 || tokens[msg.seat] ? 'token' : 'bad')
    const rejoin = seat > 0
    if (seat < 0) {
      if (lobby.phase !== 'waiting' && lobby.phase !== 'ended') return reject(link, 'started')
      seat = lobby.seats.findIndex((s, i) => i > 0 && s.kind === 'empty')
      if (seat < 0) seat = lobby.seats.findIndex((s, i) => i > 0 && s.kind === 'bot')
      if (seat < 0) return reject(link, 'full')
    }
    clearTimeout(link.timer)
    const old = seatLinks[seat]
    seatLinks[seat] = link
    if (old && old !== link) dropLink(old, 'replaced')
    link.seat = seat
    link.welcomed = true
    tokens[seat] = token
    const name = cleanName(msg.name)
    seatReason[seat] = rejoin ? 'rejoin' : 'join'
    // 先发欢迎再广播大厅，客人收到的第一条一定是自己的座位号。
    const prevSeat = lobby.seats[seat]
    const nextSeat = { kind: 'human', name: name || (rejoin ? prevSeat.name : '') || `玩家${seat + 1}`, ready: rejoin ? prevSeat.ready : false, connected: true }
    if (rejoin && prevSeat.look) nextSeat.look = prevSeat.look
    const preview = clone(lobby)
    preview.seats[seat] = nextSeat
    preview.rev = lobby.rev + 1
    linkSend(link, { t: 'welcome', seat, lobby: preview }, true)
    commit(l => { l.seats[seat] = nextSeat })
    pingBurst(link)
  }

  function onHostWire(link, msg, viaReliable) {
    if (link.seat < 0) {
      if (msg.t === 'hello' && link.seat === -1 && viaReliable) admit(link, msg)
      return
    }
    const seat = link.seat
    if (msg.t === 'm') {
      const reliable = viaReliable && !msg.u
      const to = msg.to
      const out = { t: 'm', from: seat, to, d: msg.d }
      if (!reliable) out.u = 1
      if (to === 'all') {
        for (const l of seatLinks) if (l && l !== link) { linkSend(l, out, reliable); stats.relayed++ }
        deliver(seat, to, msg.d, reliable)
      } else if (to === 0) {
        deliver(seat, to, msg.d, reliable)
      } else if (isSeat(to) && to !== seat) {
        const l = seatLinks[to]
        if (l) { linkSend(l, out, reliable); stats.relayed++ }
      }
    } else if (msg.t === 'req') {
      if (msg.k === 'ready') commit(l => { l.seats[seat].ready = !!msg.v })
      else if (msg.k === 'name' && cleanName(msg.v)) commit(l => { l.seats[seat].name = cleanName(msg.v) })
      else if (msg.k === 'look') commit(l => { l.seats[seat].look = wireLook(msg.v) })
    } else if (msg.t === 'bye') {
      // 主动离开：等人 / 结束阶段把座位让出来；对局中座位留着（上层让机器人接管）。
      seatLinks[seat] = null
      dropLink(link, 'left')
      seatReason[seat] = 'left'
      if (lobby.phase === 'waiting' || lobby.phase === 'ended') {
        tokens[seat] = null
        commit(l => { l.seats[seat] = emptySeat() })
      } else {
        commit(l => { l.seats[seat].connected = false })
      }
    }
  }

  function hostTick() {
    const now = clock()
    for (const link of [...links]) {
      if (link.seat < 0) continue
      if (now - link.lastSeen > T.deadMs) { dropLink(link, 'timeout'); continue }
      ping(link)
    }
    if (tickCount % T.qEvery === 0) {
      const r = seatLinks.map(l => (l && l.q.rtt !== null ? Math.round(l.q.rtt * 10) / 10 : null))
      const j = seatLinks.map(l => (l && l.q.rtt !== null ? Math.round(l.q.jitter * 10) / 10 : null))
      for (const l of seatLinks) if (l) linkSend(l, { t: 'q', r, j }, false)
    }
  }

  // ---------- 客人 ----------

  function myToken() {
    let t = store.get(tokenKey)
    if (typeof t !== 'string' || t.length < 16) {
      t = randomChars(24)
      store.set(tokenKey, t)
    }
    return t
  }

  function connectHost() {
    clearTimeout(retryTimer)
    if (closed || isHost) return
    if (!peer || peer.destroyed || peer.disconnected) { scheduleRetry(); return } // 信令没接上，等心跳里把它接回来
    if (guestLink) { closeLink(guestLink); guestLink = null }
    stats.connects++
    const conn = peer.connect(hostId, { reliable: true, serialization: 'json' })
    const link = makeLink(conn)
    guestLink = link
    link.timer = setTimeout(() => { if (!link.welcomed) guestLost(link, 'connect-timeout') }, T.connectMs)
    conn.on('open', () => {
      if (guestLink !== link) return
      link.lastSeen = clock()
      attachFast(link)
      const hello = { t: 'hello', v: PROTOCOL, token: myToken(), name: myName }
      if (isSeat(opts.claimSeat)) hello.seat = opts.claimSeat
      linkSend(link, hello, true)
    })
    conn.on('data', d => { if (guestLink === link && !link.dead) onWire(link, d, true) })
    conn.on('close', () => guestLost(link, 'closed'))
    conn.on('error', () => guestLost(link, 'error'))
  }

  function guestLost(link, reason) {
    if (guestLink !== link || closed) return
    closeLink(link)
    guestLink = null
    if (!lostAt) lostAt = clock()
    setStatus(everSeated ? 'reconnecting' : 'connecting', reason)
    scheduleRetry()
  }

  function scheduleRetry() {
    clearTimeout(retryTimer)
    if (closed) return
    if (lostAt && clock() - lostAt > T.giveUpMs) { finish('closed', everSeated ? 'host-gone' : 'no-host'); return }
    const d = T.retryMs[Math.min(tries, T.retryMs.length - 1)]
    tries++
    retryTimer = setTimeout(connectHost, d)
  }

  function onGuestWire(link, msg, viaReliable) {
    if (msg.t === 'welcome') {
      if (!viaReliable || !isSeat(msg.seat) || !msg.lobby) return
      clearTimeout(link.timer)
      link.welcomed = true
      link.seat = 0
      mySeat = msg.seat
      everSeated = true
      lostAt = 0
      tries = 0
      setLobbyState(msg.lobby)
      setStatus('open')
      pingBurst(link)
    } else if (msg.t === 'no') {
      if (!viaReliable) return
      finish(msg.reason === 'room-closed' ? 'closed' : 'rejected', String(msg.reason || 'bad'))
    } else if (!link.welcomed) {
      return
    } else if (msg.t === 'lobby') {
      if (viaReliable && msg.lobby && Array.isArray(msg.lobby.seats)) setLobbyState(msg.lobby)
    } else if (msg.t === 'm') {
      if (isSeat(msg.from) && msg.from !== mySeat) deliver(msg.from, msg.to, msg.d, viaReliable && !msg.u)
    } else if (msg.t === 'q') {
      hostTable = { r: msg.r || [], j: msg.j || [] }
    }
  }

  function guestTick() {
    const link = guestLink
    if (lostAt && clock() - lostAt > T.giveUpMs && !(link && link.welcomed)) { finish('closed', everSeated ? 'host-gone' : 'no-host'); return }
    if (!link || !link.welcomed) return
    if (clock() - link.lastSeen > T.deadMs) { guestLost(link, 'timeout'); return }
    ping(link)
  }

  // ---------- PeerJS ----------

  function startPeer() {
    if (closed || peer || peerPending) return
    const Peer = opts.Peer || globalThis.Peer || (globalThis.peerjs && globalThis.peerjs.Peer)
    if (!Peer) { finish('error', 'no-peerjs'); return }
    peerPending = true
    resolveIce(opts.ice || 'auto').then(ice => {
      peerPending = false
      if (closed || peer) return
      iceSource = ice.source
      openPeer(Peer, ice.servers)
    })
  }

  function openPeer(Peer, servers) {
    const po = { debug: 0, ...(opts.peerOptions || {}), config: { iceServers: servers } }
    stats.peersOpened++
    const p = isHost ? new Peer(hostId, po) : new Peer(po)
    peer = p
    p.on('open', () => {
      if (peer !== p || closed) return
      idTries = 0
      if (isHost) setStatus('open')
      else connectHost()
    })
    p.on('connection', conn => {
      if (peer !== p || closed || !isHost) { try { conn.close() } catch (e) { /* 不管 */ } return }
      hostAccept(conn)
    })
    p.on('error', err => onPeerError(p, err))
  }

  function restartPeerLater(ms) {
    if (peer) { try { peer.destroy() } catch (e) { /* 已经没了 */ } }
    peer = null
    clearTimeout(restartTimer)
    restartTimer = setTimeout(() => { restartTimer = null; startPeer() }, ms)
  }

  function onPeerError(p, err) {
    if (peer !== p || closed) return
    const type = err && err.type
    if (type === 'unavailable-id') {
      // 刷新前的那个页面还占着编号，服务器过几秒才放。
      if (++idTries > T.idRetryMax) { finish('error', 'id-taken'); return }
      setStatus(status === 'idle' ? 'connecting' : status, 'id-busy')
      restartPeerLater(T.idRetryMs)
    } else if (type === 'peer-unavailable') {
      if (isHost) return
      if (guestLink && !guestLink.welcomed) { closeLink(guestLink); guestLink = null }
      if (!guestLink) {
        if (!lostAt) lostAt = clock()
        scheduleRetry()
      }
    } else if (type === 'browser-incompatible') {
      finish('error', 'incompatible')
    } else if (p.destroyed) {
      // 还没接上服务器就失败了，PeerJS 会把自己销毁掉：过一会儿重新来。
      restartPeerLater(T.signalMs)
    }
    // 其余情况（接上以后又断了信令）：数据连接可能还活着，不销毁，心跳里会去重新接信令。
  }

  function tick() {
    if (closed) return
    tickCount++
    const now = clock()
    if (peer && !peer.destroyed && peer.disconnected && now - lastSignalTry > T.signalMs) {
      lastSignalTry = now
      try { peer.reconnect() } catch (e) { /* 下次再试 */ }
    } else if (peer && peer.destroyed && !restartTimer) {
      restartPeerLater(T.signalMs)
    }
    if (isHost) hostTick()
    else guestTick()
  }

  // ---------- 对上层 ----------

  function send(to, data, o) {
    const reliable = !o || o.reliable !== false
    if (closed || mySeat < 0 || to === mySeat) return false
    if (to !== 'all' && !isSeat(to)) return false
    const out = isHost ? { t: 'm', from: 0, to, d: data } : { t: 'm', to, d: data }
    if (!reliable) out.u = 1
    let ok = false
    if (!isHost) ok = !!guestLink && guestLink.welcomed && linkSend(guestLink, out, reliable)
    else if (to === 'all') { for (const l of seatLinks) if (l && linkSend(l, out, reliable)) ok = true }
    else ok = linkSend(seatLinks[to], out, reliable)
    if (ok) { if (reliable) stats.sentReliable++; else stats.sentFast++ }
    return ok
  }

  function quality(seat) {
    if (!isSeat(seat) || mySeat < 0) return null
    if (seat === mySeat) return { rtt: 0, jitter: 0, fast: true, viaHost: false }
    if (isHost) {
      const l = seatLinks[seat]
      return l && l.q.rtt !== null ? { rtt: l.q.rtt, jitter: l.q.jitter, min: l.q.min, fast: fastOpen(l), viaHost: false } : null
    }
    const l = guestLink
    if (!l || !l.welcomed || l.q.rtt === null) return null
    if (seat === 0) return { rtt: l.q.rtt, jitter: l.q.jitter, min: l.q.min, fast: fastOpen(l), viaHost: false }
    const r = hostTable && hostTable.r[seat]
    if (typeof r !== 'number') return null
    // 到别的客人要经房主转一道：两段相加。
    return { rtt: l.q.rtt + r, jitter: l.q.jitter + (hostTable.j[seat] || 0), fast: fastOpen(l), viaHost: true }
  }

  function rtt(seat) {
    const q = quality(seat)
    return q ? q.rtt : null
  }

  function finish(next, reason) {
    closed = true
    clearInterval(tickTimer)
    clearTimeout(retryTimer)
    clearTimeout(restartTimer)
    for (const l of [...links]) closeLink(l)
    links.clear()
    seatLinks.fill(null)
    if (guestLink) { closeLink(guestLink); guestLink = null }
    if (peer) { try { peer.destroy() } catch (e) { /* 已经没了 */ } }
    peer = null
    setStatus(next, reason)
  }

  // 主动离开。房主关掉 = 房间结束（清掉存的座位表）；客人关掉 = 让出座位（等人阶段）。刷新页面不要调它。
  function close() {
    if (closed) return
    if (isHost) {
      for (const l of seatLinks) if (l) linkSend(l, { t: 'no', reason: 'room-closed' }, true)
      store.del(hostKey)
    } else if (guestLink && guestLink.welcomed) {
      linkSend(guestLink, { t: 'bye' }, true)
    }
    closed = true
    clearInterval(tickTimer)
    clearTimeout(retryTimer)
    clearTimeout(restartTimer)
    const linger = (isHost ? links.size : guestLink ? 1 : 0) ? 200 : 0 // 留一点时间让最后那条消息发出去
    const end = () => { closed = false; finish('closed', 'self') }
    if (linger) setTimeout(end, linger)
    else end()
  }

  function start() {
    if (status !== 'idle') return
    if (isHost) hostInit()
    else lostAt = clock()
    setStatus('connecting')
    tickTimer = setInterval(tick, T.pingMs)
    startPeer()
  }

  const api = {
    room,
    isHost,
    hostId,
    get mySeat() { return mySeat },
    get status() { return status },
    get statusReason() { return statusReason },
    get lobby() { return lobby },
    get seats() { return lobby.seats },
    get clockOffset() { return isHost ? 0 : lastOffset }, // 房主的钟 = 自己的钟 + clockOffset
    get clockSamples() { return isHost ? Infinity : guestLink ? guestLink.q.n : 0 },
    get stats() { return { ...stats } },
    get iceSource() { return iceSource }, // relay 拿到了中转凭据；stun-fallback 没拿到、只用 STUN；stun / none / custom 是调用者指定的
    now: () => clock() + (isHost ? 0 : lastOffset), // 现在房主的钟是几点
    localNow: () => clock(),
    toLocal: hostTime => hostTime - (isHost ? 0 : lastOffset),
    send,
    on,
    rtt,
    quality,
    setLobby,
    setSeat,
    kick,
    setReady,
    setName,
    setLook,
    startIn,
    close,
    // 测试用：什么招呼都不打直接断开，相当于页面被关掉或刷新。
    abort() { if (!closed) finish('closed', 'abort') },
    // 调试 / 测试用：看一眼底下的通道到底是什么设置。
    debugChannels() {
      const list = isHost ? seatLinks.filter(Boolean) : guestLink ? [guestLink] : []
      return list.map(l => {
        const main = l.conn.dataChannel
        const pick = dc => (dc ? { label: dc.label, id: dc.id, ordered: dc.ordered, maxRetransmits: dc.maxRetransmits, maxPacketLifeTime: dc.maxPacketLifeTime, negotiated: dc.negotiated, state: dc.readyState } : null)
        return { seat: isHost ? l.seat : 0, main: pick(main), fast: pick(l.fast) }
      })
    },
  }
  if (opts.autoStart !== false) start()
  else api.start = start
  return api
}
