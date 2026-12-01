// 坏网络模拟：包在联网层接口外面的一层，人为加延迟、抖动、丢包，方便测按键同步。
//
//   const net = withBadNet(createNet({...}), { delay: 150, jitter: 20, loss: 0.03 })
//   net.setBadNet({ delay: 0, jitter: 0, loss: 0 })   // 随时改；全 0 等于没开
//
// 做法：在"收到消息、交给上层"这一步动手。每个端都包一层时，一条消息只在接收的那一端被处理一次，
// 但按它实际走了几段算：房主和客人之间 1 段，客人到客人（经房主转发）2 段。
//   按键包（不重发的）：每段按 loss 的概率丢掉；没丢的各自晚 delay±jitter 到，先后可能颠倒。
//   必达消息：不丢；每"丢"一次改成多等一个重发时间（rto），并且同一个发送者的消息保持先后——
//   前一条被耽搁，后面的跟着一起等（这就是有序通道在丢包时的"卡一下"）。
// 模拟的是上层看到的效果，不是真的在网线上丢包；心跳、钟差这些联网层内部的东西不受影响，
// rtt(seat) 会把模拟的来回延迟加上去。

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function withBadNet(net, config = {}) {
  const cfg = { delay: 0, jitter: 0, loss: 0, rto: 200, seed: 0 }
  let rand = Math.random
  const badStats = { dropped: 0, delayed: 0, retransmits: 0 }
  const queues = {} // 每个发送者一队还没交给上层的必达消息

  function drain(q) {
    while (q.length && q[0].at <= Date.now()) { const e = q.shift(); e.fn(e.m) }
    if (q.length) setTimeout(() => drain(q), Math.max(1, q[0].at - Date.now()))
  }

  function setBadNet(next = {}) {
    Object.assign(cfg, next)
    cfg.delay = Math.max(0, Number(cfg.delay) || 0)
    cfg.jitter = Math.max(0, Number(cfg.jitter) || 0)
    cfg.loss = Math.min(0.95, Math.max(0, Number(cfg.loss) || 0))
    if ('seed' in next) rand = cfg.seed ? mulberry32(cfg.seed) : Math.random
  }
  setBadNet(config)

  const active = () => cfg.delay > 0 || cfg.jitter > 0 || cfg.loss > 0
  const hopsFrom = from => (from === 0 || net.mySeat === 0 ? 1 : 2)
  const hopDelay = () => Math.max(0, cfg.delay + (rand() * 2 - 1) * cfg.jitter)

  function handle(fn, m) {
    const queued = m.reliable && queues[m.from] && queues[m.from].length > 0
    if (!active() && !queued) { fn(m); return }
    const hops = hopsFrom(m.from)
    let wait = 0
    if (m.reliable) {
      for (let h = 0; h < hops; h++) {
        while (rand() < cfg.loss) { wait += cfg.rto; badStats.retransmits++ }
        wait += hopDelay()
      }
      // 同一个发送者的必达消息排成一队，按到的先后交给上层，前面的没到点后面的就等着。
      const q = queues[m.from] || (queues[m.from] = [])
      const at = Math.max(Date.now() + wait, q.length ? q[q.length - 1].at : 0)
      q.push({ at, fn, m })
      badStats.delayed++
      if (q.length === 1) setTimeout(() => drain(q), wait)
      return
    } else {
      for (let h = 0; h < hops; h++) {
        if (rand() < cfg.loss) { badStats.dropped++; return }
        wait += hopDelay()
      }
    }
    badStats.delayed++
    setTimeout(() => fn(m), wait)
  }

  const out = Object.create(net)
  out.inner = net
  out.setBadNet = setBadNet
  Object.defineProperty(out, 'badNet', { get: () => ({ ...cfg }) })
  Object.defineProperty(out, 'badStats', { get: () => ({ ...badStats }) })
  out.on = (type, fn) => {
    if (type !== 'message') return net.on(type, fn)
    return net.on(type, m => handle(fn, m))
  }
  out.quality = seat => {
    const q = net.quality(seat)
    if (!q || seat === net.mySeat || !active()) return q
    return { ...q, rtt: q.rtt + 2 * cfg.delay * hopsFrom(seat), jitter: q.jitter + cfg.jitter }
  }
  out.rtt = seat => {
    const q = out.quality(seat)
    return q ? q.rtt : null
  }
  return out
}
