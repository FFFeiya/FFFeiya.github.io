// 多人：浏览器里的连接（只用于本机开发和测试）+ 按键同步用的传输对象。
//
// 连接（link）：一个房间里的「连接号 cid」之间发消息。两种实现，接口一样：
//   WsLink  经 serve.js 的转发（relay.cjs，WebSocket）。分开的浏览器进程之间也通（无头测试用的就是它）；同一个浏览器的几个窗口也行。默认用它。
//   BcLink  BroadcastChannel：只在同一个浏览器的标签页 / 窗口之间，不经服务器（URL 参数 net=bc）。
//   link.cid、link.send(to | '*', 对象)、link.onMsg = (from, 对象) => {}、link.onPeer = ('join' | 'leave', cid) => {}、link.ready（Promise）、link.close()
// 以后换 PeerJS：再写一个同样接口的 link（房主的 peer id 当房间码），上面的大厅和下面的 GameTransport 都不用改。
//
// GameTransport：实现 transport.js 里的传输接口（t.id = 座位、t.send(座位, 文本)、t.poll()），给 lockstep 用。
//   一局一个（带 matchId，上一局晚到的包丢掉）；座位 → 连接号的表开局时由房主定好。
//   人为加延迟 / 丢包（URL 参数，只作用在按键包上，大厅消息不受影响）：lag=单程毫秒、jitter=± 毫秒、loss=丢包概率（0.02 = 2%）。
//   延迟在发送端排队（setTimeout），每条消息单独掷；jitter 会造成乱序（和真网络一样，lockstep 能处理）。

export function makeCid() { return Math.random().toString(36).slice(2, 10); }

export class WsLink {
  constructor(room, cid) {
    this.room = room; this.cid = cid; this.peers = new Set(); this.onMsg = null; this.onPeer = null; this.closed = false; this.q = [];
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    this.ws = new WebSocket(proto + location.host + '/_mp/ws?room=' + encodeURIComponent(room) + '&cid=' + encodeURIComponent(cid));
    this.ready = new Promise((ok, bad) => {
      this.ws.onopen = () => { for (const s of this.q) this.ws.send(s); this.q = []; };
      this.ws.onerror = () => bad(new Error('连不上本机转发（serve.js 没开？）'));
      this.ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.sys === 'peers') { for (const p of m.peers) this.peers.add(p); ok(); return; }
        if (m.sys === 'join') { this.peers.add(m.cid); if (this.onPeer) this.onPeer('join', m.cid); return; }
        if (m.sys === 'leave') { this.peers.delete(m.cid); if (this.onPeer) this.onPeer('leave', m.cid); return; }
        if (this.onMsg) this.onMsg(m.from, m.d);
      };
    });
    this.ws.onclose = () => { if (!this.closed && this.onPeer) this.onPeer('lost', null); };
  }
  send(to, obj) { const s = JSON.stringify({ to, d: obj }); if (this.ws.readyState === 1) this.ws.send(s); else if (this.ws.readyState === 0) this.q.push(s); }
  close() { this.closed = true; try { this.ws.close(); } catch (e) { /* 已经关了 */ } }
}

export class BcLink {
  constructor(room, cid) {
    this.room = room; this.cid = cid; this.peers = new Set(); this.onMsg = null; this.onPeer = null;
    this.bc = new BroadcastChannel('naiwa-mp-' + room);
    this.bc.onmessage = (ev) => {
      const m = ev.data; if (!m || m.from === cid) return;
      if (m.sys === 'hello' || m.sys === 'here') {
        const isNew = !this.peers.has(m.from); this.peers.add(m.from);
        if (m.sys === 'hello') this.bc.postMessage({ sys: 'here', from: cid });
        if (isNew && this.onPeer) this.onPeer('join', m.from);
        return;
      }
      if (m.sys === 'bye') { this.peers.delete(m.from); if (this.onPeer) this.onPeer('leave', m.from); return; }
      if (m.to === '*' || m.to === cid) { if (!this.peers.has(m.from)) { this.peers.add(m.from); if (this.onPeer) this.onPeer('join', m.from); } if (this.onMsg) this.onMsg(m.from, m.d); }
    };
    this.bc.postMessage({ sys: 'hello', from: cid });
    addEventListener('pagehide', () => this.bc.postMessage({ sys: 'bye', from: cid }));
    this.ready = new Promise((ok) => setTimeout(ok, 150));   // 等一下别的窗口回「我在」
  }
  send(to, obj) { this.bc.postMessage({ from: this.cid, to, d: obj }); }
  close() { this.bc.postMessage({ sys: 'bye', from: this.cid }); this.bc.close(); }
}

export function openLink(kind, room, cid) { return kind === 'bc' ? new BcLink(room, cid) : new WsLink(room, cid); }

// 真联网（MP4）：把联网层 net/net.js（PeerJS，一个房主连三个客人）包成同样的 link 接口。
//   连接号就是座位：'s0' … 's3'（net 自己管座位，刷新回来还是同一个座位，所以同一局的「座位 → 连接号」表不变）。
//   send(to, 对象, fast)：fast = true 的（按键包）走快通道（不保序、100 毫秒过时不候），其余走必达通道。
//   按键包里每包都带最近两次的状态摘要（rollback.js），丢一个下一个补上，所以「核对」跟着按键包走快通道就够了；大厅、开局走必达（net.lobby）。
export class NetLink {
  constructor(net) {
    this.net = net; this.onMsg = null; this.onPeer = null;
    net.on('message', ({ from, data }) => { if (this.onMsg) this.onMsg('s' + from, data); });
    net.on('seat', (e) => { if (this.onPeer) this.onPeer(e.connected || e.kind !== 'human' ? 'seat' : 'leave', 's' + e.seat, e); });
    this.ready = Promise.resolve();
  }
  get cid() { return this.net.mySeat >= 0 ? 's' + this.net.mySeat : null; }
  send(to, obj, fast) {
    const opt = { reliable: !fast };
    if (to === '*') return this.net.send('all', obj, opt);
    const s = parseInt(String(to).slice(1), 10);
    if (!(s >= 0) || s === this.net.mySeat) return false;
    return this.net.send(s, obj, opt);
  }
  close() { /* 刷新页面时不要调 net.close()（会让出座位）；真要离开由 app.js 调 */ }
}

// 房间码：和联网层一样的格式（xxxx-xxxx，小写字母和数字，去掉容易看错的 i l o 0 1）
export function newRoomCode() {
  const ch = 'abcdefghjkmnpqrstuvwxyz23456789', b = new Uint32Array(8); crypto.getRandomValues(b);
  let s = ''; for (let i = 0; i < 8; i++) s += ch[b[i] % ch.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}
export const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20);

// 按键同步用的传输（transport.js 的接口）。link 的消息里 { g: matchId, x: 文本 } 的那些归它，别的不管（交给大厅）
export class GameTransport {
  constructor(link, matchId, seat, seatCid, { lag = 0, jitter = 0, loss = 0 } = {}) {
    this.link = link; this.mid = matchId; this.id = seat; this.seatCid = seatCid.slice();
    this.cidSeat = new Map(); seatCid.forEach((c, s) => { if (c) this.cidSeat.set(c, s); });
    this.box = []; this.lag = lag; this.jitter = jitter; this.loss = loss;
    this.stat = { sent: 0, lost: 0, got: 0, bytes: 0 };
  }
  // 大厅把 link 收到的消息先交给这里：是这一局的按键包就收下（返回 true）
  take(from, d) {
    if (!d || d.g === undefined) return false;
    if (d.g !== this.mid) return true;   // 上一局 / 别的局的包：吞掉
    const s = this.cidSeat.get(from); if (s === undefined) return true;
    this.box.push({ from: s, text: d.x }); this.stat.got++;
    return true;
  }
  send(to, text) {
    const cid = this.seatCid[to]; if (!cid) return;
    this.stat.sent++; this.stat.bytes += text.length;
    if (this.loss > 0 && Math.random() < this.loss) { this.stat.lost++; return; }
    const msg = { g: this.mid, x: text };
    if (this.lag > 0 || this.jitter > 0) setTimeout(() => this.link.send(cid, msg, true), Math.max(0, this.lag + (Math.random() * 2 - 1) * this.jitter));
    else this.link.send(cid, msg, true);   // 第三个参数：按键包走快通道（只有 NetLink 看它）
  }
  poll() { if (!this.box.length) return this.box; const out = this.box; this.box = []; return out; }
}
