import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const SECOND = 1000;
const KB = 1024;
const MAX_MESSAGE = 16 * KB;
const MAX_BUFFER = 2 * 1024 * KB;
const sequence = n => Number.isSafeInteger(n) && n >= 0;
const object = m => m && typeof m === 'object' && !Array.isArray(m);
const open = socket => socket?.readyState === WebSocket.OPEN;
const validOrigin = value => value === undefined || value === 'null' ||
  value === 'https://ch2242250877-collab.github.io' ||
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(value);

// Each budget is tied to a socket or to the relay as a whole. No IP logs.
function bucket(perSecond, burst) {
  let remaining = burst, last = performance.now();
  return (cost = 1) => {
    const now = performance.now();
    remaining = Math.min(burst, remaining + (now - last) * perSecond / SECOND);
    last = now;
    if (remaining < cost) return false;
    remaining -= cost;
    return true;
  };
}

function health(req, res) {
  const ok = (req.method === 'GET' || req.method === 'HEAD') &&
    (req.url === '/healthz' || req.url === '/');
  res.writeHead(ok ? 200 : 404, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'"
  });
  res.end(ok ? '{"ok":true,"service":"spin-clash-relay","version":1}' : '{}');
}

export function createRelay({
  maxRooms = 256, reserveMs = 25 * SECOND, firstMessageMs = 8 * SECOND,
  waitMs = 15 * 60 * SECOND, idleMs = 30 * 60 * SECOND
} = {}) {
  const rooms = new Map();
  const accept = bucket(40, 100);
  const http = createServer({maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 15000}, health);
  http.maxConnections = maxRooms * 2 + 80;
  const ws = new WebSocketServer({
    noServer: true, perMessageDeflate: false, maxPayload: MAX_MESSAGE
  });
  http.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || !validOrigin(req.headers.origin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    if (ws.clients.size >= maxRooms * 2 + 32 || !accept()) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }
    ws.handleUpgrade(req, socket, head, client => ws.emit('connection', client));
  });

  function end(socket, reason) {
    if (!open(socket)) return;
    if (socket.bufferedAmount > MAX_BUFFER) return socket.terminate();
    socket.send(JSON.stringify({op: 'end', reason}));
    socket.close(1000, reason);
  }

  function discard(room, reason) {
    if (rooms.get(room.code) !== room) return;
    rooms.delete(room.code);
    clearTimeout(room.expiry);
    for (const seat of room.seats) {
      if (!seat) continue;
      clearTimeout(seat.release);
      end(seat.socket, reason);
      seat.socket = null;
    }
  }

  function relay(room, recipient, body) {
    const socket = recipient?.socket;
    if (!open(socket)) return;
    if (socket.bufferedAmount > MAX_BUFFER) return discard(room, 'overload');
    let json;
    try { json = JSON.stringify(body); } catch { return discard(room, 'invalid'); }
    if (Buffer.byteLength(json) > MAX_MESSAGE) return discard(room, 'invalid');
    socket.send(json);
  }

  function leaveSeat(room, index, socket) {
    const seat = room.seats[index];
    if (seat?.socket !== socket || rooms.get(room.code) !== room) return;
    seat.socket = null;
    seat.release = setTimeout(() => discard(room, 'timeout'), reserveMs);
    relay(room, room.seats[1 - index], {op: 'away'});
  }

  function attach(socket, m) {
    if (m.op !== 'enter' || typeof m.code !== 'string' || !/^[A-Z2-9]{8}$/.test(m.code) ||
        typeof m.host !== 'boolean' || typeof m.token !== 'string' ||
        !/^[a-f0-9]{32}$/i.test(m.token) || !sequence(m.ack) ||
        (m.resume !== undefined && typeof m.resume !== 'boolean')) {
      return end(socket, 'invalid');
    }
    const index = m.host ? 0 : 1;
    let room = rooms.get(m.code);
    // A restarted process has no history. A resumed host must never create
    // a fresh room silently, even if no game messages were exchanged yet.
    if (m.resume && !room?.seats[index]) return end(socket, 'missing');
    if (!room) {
      if (!m.host || m.ack !== 0) return end(socket, 'missing');
      if (rooms.size >= maxRooms) return end(socket, 'overload');
      room = {code: m.code, seats: [null, null], activity: performance.now()};
      room.expiry = setTimeout(() => discard(room, 'timeout'), waitMs);
      rooms.set(m.code, room);
    }
    const peer = room.seats[1 - index];
    const old = room.seats[index];
    if ((old && old.token !== m.token) || peer?.token === m.token) return end(socket, 'busy');
    if (m.ack > (peer?.sent ?? 0) || m.ack < (old?.ack ?? 0)) return end(socket, 'invalid');

    // An old connection may not have noticed a network switch yet.
    // Bind the replacement first so its predecessor's close is harmless.
    const seat = old ?? {sent: 0, token: m.token};
    const prior = seat.socket;
    clearTimeout(seat.release);
    seat.socket = socket;
    seat.ack = m.ack;
    seat.forwarded = m.ack;
    room.seats[index] = seat;
    end(prior, 'replaced');
    const paired = open(peer?.socket);
    relay(room, seat, {op: 'seat', paired});
    if (paired) {
      clearTimeout(room.expiry);
      peer.forwarded = peer.ack;
      relay(room, seat, {op: 'paired', ack: peer.ack});
      relay(room, peer, {op: 'paired', ack: seat.ack});
    }
    return {room, index, seat};
  }

  function forward(session, m) {
    const {room, index, seat} = session, peer = room.seats[1 - index];
    if (m.op === 'leave') return discard(room, 'left');
    if (m.op === 'ping' || m.op === 'pong') {
      if (!Number.isFinite(m.id)) return discard(room, 'invalid');
      return relay(room, peer, {op: m.op, id: m.id});
    }
    if (!sequence(m.ack) || m.ack > (peer?.sent ?? 0)) return discard(room, 'invalid');
    seat.ack = Math.max(seat.ack, m.ack);
    if (m.op === 'ack') return relay(room, peer, {op: 'ack', ack: seat.ack});
    if (m.op !== 'data' || !object(m.data) || !sequence(m.n) || !m.n || m.n > seat.sent + 1) {
      return discard(room, 'invalid');
    }
    // Messages crossing a disconnect may need retransmission. Never store
    // application data here. A rejoining peer tells the sender where to resume.
    seat.sent = Math.max(seat.sent, m.n);
    // The sender might still be unaware of a reconnect. Its in-flight
    // packets can overtake the replay of earlier messages. Only advance
    // a contiguous stream; 'paired' makes the sender replay the rest.
    if (!open(peer?.socket) || m.n !== peer.forwarded + 1) return;
    peer.forwarded = m.n;
    room.activity = performance.now();
    relay(room, peer, {op: 'data', n: m.n, ack: seat.ack, data: m.data});
  }

  ws.on('connection', socket => {
    let session;
    const hello = setTimeout(() => end(socket, 'timeout'), firstMessageMs);
    const count = bucket(180, 1800), bytes = bucket(240 * KB, MAX_BUFFER);
    socket.alive = true;
    socket.on('pong', () => { socket.alive = true; });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(hello);
      if (session) leaveSeat(session.room, session.index, socket);
    });
    socket.on('message', (buf, binary) => {
      if (!open(socket) || (session && session.seat.socket !== socket)) return;
      const reject = why => session ? discard(session.room, why) : end(socket, why);
      if (!count() || !bytes(buf.length)) return reject('overload');
      if (binary) return reject('invalid');
      let m;
      try { m = JSON.parse(buf.toString()); } catch { return reject('invalid'); }
      if (!object(m)) return reject('invalid');
      if (!session) {
        clearTimeout(hello);
        session = attach(socket, m);
      } else forward(session, m);
    });
  });

  const sweep = setInterval(() => {
    for (const socket of ws.clients) {
      if (!open(socket)) continue;
      if (!socket.alive) { socket.terminate(); continue; }
      socket.alive = false;
      socket.ping();
    }
    const now = performance.now();
    for (const room of rooms.values()) {
      if (now - room.activity > idleMs) discard(room, 'timeout');
    }
  }, 8 * SECOND);
  sweep.unref();

  function close() {
    clearInterval(sweep);
    for (const room of rooms.values()) discard(room, 'timeout');
    for (const socket of ws.clients) socket.terminate();
    ws.close();
    return new Promise(resolve => http.close(resolve));
  }
  return {http, close};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');
  const app = createRelay();
  app.http.listen(port, host, () => console.log('Spin Clash relay listening on port %d', app.http.address().port));
  process.once('SIGTERM', app.close);
  process.once('SIGINT', app.close);
}
