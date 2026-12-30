// node --test src/relay-integration.mjs
// Requires Node 22's built-in WebSocket and npm ci in src/relay.
import assert from 'node:assert/strict';
import {once, EventEmitter} from 'node:events';
import {test} from 'node:test';
import {createRelay} from '../relay/server.mjs';
import {RelayLink} from './relay-client.js';

const HOST = '127.0.0.1';
const CODE = 'RTT4TEST';

async function fixture(t) {
  assert.equal(typeof globalThis.WebSocket, 'function', 'Use Node.js 22 with native WebSocket');
  const app = createRelay();
  const clients = [];
  t.after(async () => {
    for (const {link} of clients) link.close();
    await app.close();
  });
  app.http.listen(0, HOST);
  await once(app.http, 'listening');
  const url = 'ws://' + HOST + ':' + app.http.address().port + '/ws';
  const events = new EventEmitter();
  function connect(host, code = CODE) {
    const c = {host, seats:[], opens:[], holds:[], pings:[], messages:[], exits:[], status:[]};
    const log = list => value => {list.push(value); events.emit('change');};
    c.link = new RelayLink({
      host, code, url, onStatus:log(c.status), onSeat:log(c.seats),
      onOpen:log(c.opens), onHold:log(c.holds), onPing:log(c.pings),
      onClose:log(c.exits), onData:log(c.messages)
    });
    clients.push(c);
    return c;
  }
  async function until(predicate, description, deadline = 6500) {
    if (predicate()) return;
    await new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        events.off('change', check);
      };
      function check() {
        if (predicate()) {finish(); resolve();}
      }
      const timer = setTimeout(() => {
        finish();
        const state = clients.map(c=>({
          host:c.host, seated:c.seats.length, opened:c.opens.length, held:c.holds,
          received:c.messages.length, lastStatus:c.status.at(-1), closed:c.exits.at(-1)
        }));
        reject(new Error(description + ': ' + JSON.stringify(state)));
      }, deadline);
      events.on('change', check);
    });
  }
  const host = connect(true);
  await until(()=>host.seats.length>0, 'host registration');
  assert.equal(host.opens.length, 0, 'room must stay unpaired until a guest joins');
  const guest = connect(false);
  await until(()=>host.opens.length && guest.opens.length, 'initial pairing');
  assert.ok(host.link.socket instanceof globalThis.WebSocket);
  assert.ok(guest.link.socket instanceof globalThis.WebSocket);
  return {host, guest, until, connect};
}

const payload = (client, n) => client.host
  ? {kind:'sync', round:1, t:n/30, events:[{kind:'hit',energy:n}]}
  : {kind:'dash', round:1, testId:n};

function sendRange(c, first, last) {
  for (let i = first; i <= last; i++) {
    assert.notEqual(c.link.send(payload(c,i)), false, 'sender rejected packet '+i);
  }
}

async function checkDelivery(pair, count) {
  const {host, guest, until} = pair;
  await until(()=>host.messages.length>=count && guest.messages.length>=count,
    'delivery of '+count+' messages per endpoint');
  for (const [sender, receiver] of [[host,guest],[guest,host]]) {
    assert.deepEqual(receiver.messages, Array.from({length:count}, (_,i)=>payload(sender,i+1)),
      'ordered delivery, no duplicate and no gap');
    assert.equal(receiver.opens.length, 1, 'recovery must not restart the game');
    assert.equal(receiver.exits.length, 0, 'unexpected disconnection');
  }
}

test('real relay pairs two clients, exchanges ordered messages, measures peer RTT and propagates leave', async t => {
  const pair = await fixture(t);
  const {host,guest,until} = pair;
  sendRange(host,1,60);
  sendRange(guest,1,60);
  await checkDelivery(pair,60);
  const valid = n => Number.isFinite(n) && n>=0;
  await until(()=>host.pings.some(valid) && guest.pings.some(valid), 'peer RTT');
  t.diagnostic('Loopback peer RTT (ms) '+[host,guest].map(c=>c.pings.find(valid)).join(' / '));
  guest.link.close();
  await until(()=>host.exits.length>0, 'voluntary leave');
  assert.equal(host.exits.length,1);
});

for (const drop of ['guest','host','both']) {
  test('ordered replay after short interruption of ' + drop, async t => {
    const pair = await fixture(t);
    const {host,guest,until} = pair;
    const lost = drop==='both' ? [host,guest] : [pair[drop]];
    sendRange(host,1,5);
    sendRange(guest,1,5);
    await checkDelivery(pair,5);
    const original = lost.map(c=>c.link.socket);
    // Send a burst just before closing. Some bytes may already have been
    // delivered, but neither endpoint has seen the final acknowledgement yet.
    sendRange(host,6,18);
    sendRange(guest,6,18);
    for (const socket of original) socket.close();
    await until(()=>host.holds.includes(true) && guest.holds.includes(true),'hold both peers');
    sendRange(host,19,26);
    sendRange(guest,19,26);
    await until(()=>host.holds.at(-1)===false && guest.holds.at(-1)===false,'resume both peers');
    for (const [i,c] of lost.entries()) assert.notEqual(c.link.socket,original[i]);
    await checkDelivery(pair,26);
    sendRange(host,27,33);
    sendRange(guest,27,33);
    await checkDelivery(pair,33);
    host.link.close();
    await until(()=>guest.exits.length>0,'leave after reconnection');
  });
}

test('a third client cannot take an active seat', async t => {
  const pair = await fixture(t);
  const extra = pair.connect(false);
  await pair.until(()=>extra.exits.length>0,'reject occupied seat');
  assert.equal(extra.opens.length,0);
  sendRange(pair.host,1,3);
  sendRange(pair.guest,1,3);
  await checkDelivery(pair,3);
});

test('guest reconnects while the host still has away and paired in flight', {timeout:9000}, async t => {
  const pair = await fixture(t);
  const {host,guest,until} = pair;
  const socket = host.link.socket, dispatch = socket.onmessage;
  // Hold only the host's downstream traffic. Its upstream stays active,
  // just as it would on an asymmetric, lagging cellular connection.
  const delayed = [];
  const away = new Promise(resolve => {
    socket.onmessage = event => {
      delayed.push(event);
      if (JSON.parse(event.data).op === 'away') resolve();
    };
  });
  guest.link.socket.close();
  await away;
  sendRange(host,1,1); // Relay has no guest to forward this to.
  await until(()=>guest.seats.length===2, 'guest reconnected');
  sendRange(host,2,2); // New guest socket is live, still missing packet 1.
  socket.onmessage = dispatch;
  for (const event of delayed) dispatch.call(socket,event);
  await until(()=>guest.opens.length && guest.link.paired, 'guest paired');
  sendRange(guest,1,2);
  await checkDelivery(pair,2);
});
