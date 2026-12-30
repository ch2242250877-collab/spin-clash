import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {createRelay} from './server.mjs';

const origin = 'https://ch2242250877-collab.github.io';
const entry = (host, options = {}) => ({
  op:'enter', host, code:'ABCD2345', token:(host?'1':'2').repeat(32), ack:0, ...options
});
const data = (n,ack=0) => ({op:'data', n, ack, data:{kind:'sync', t:n/30}});
async function fixture(t, options = {}) {
  const app = createRelay(options);
  app.http.listen(0, '127.0.0.1');
  await once(app.http, 'listening');
  const base = '127.0.0.1:' + app.http.address().port;
  const url = 'ws://' + base + '/ws';
  const sockets = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    await app.close();
  });
  async function client(from = origin) {
    const socket = new WebSocket(url, from ? {origin:from} : {});
    sockets.push(socket);
    const queue = [];
    let pending;
    socket.on('message', buf => {
      const m = JSON.parse(buf.toString());
      if (pending) { const deliver = pending; pending = null; deliver(m); }
      else queue.push(m);
    });
    await once(socket, 'open');
    const next = async () => {
      if (queue.length) return queue.shift();
      assert.ok(!pending);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(()=>reject(new Error('Timed out waiting for relay message')), 2000);
        pending = m => {clearTimeout(timer); resolve(m);};
      });
    };
    return {socket, next, send: m=>socket.send(JSON.stringify(m)),
      expect: async m => assert.deepEqual(await next(),m)};
  }
  async function setup() {
    const a = await client(), b = await client();
    a.send(entry(true));
    await a.expect({op:'seat', paired:false});
    b.send(entry(false));
    await b.expect({op:'seat', paired:true});
    for (const p of [a,b]) await p.expect({op:'paired', ack:0});
    return [a,b];
  }
  return {url, base:'http://' + base, client, setup};
}

test('HTTP health, strict origins and socket path',async t=>{
  const {url,base,client} = await fixture(t);
  for(const path of ['/','/healthz']){
    const r=await fetch(base+path);
    assert.equal(r.status,200);
    assert.equal((await r.json()).ok,true);
  }
  assert.equal((await fetch(base+'/ws')).status,404);
  for(const [p,o] of [[url,'https://example.org'],[url,'https://localhost.example.org'],[url+'?token=invalid',origin]]){
    await assert.rejects(once(new WebSocket(p,{origin:o}),'open'),/403/);
  }
  for(const o of ['null','http://localhost:5173','https://127.0.0.1:8001','',origin]){
    const c=await client(o);c.send(entry(false));await c.expect({op:'end',reason:'missing'});
  }
});

test('room isolation, ordered packets, acknowledgements, end-to-end ping and voluntary leave',async t=>{
  const {setup,client}=await fixture(t);
  const [a,b]=await setup();
  for(const asHost of [true,false]){
    const outsider=await client();
    outsider.send(entry(asHost,{token:'a'.repeat(32)}));
    await outsider.expect({op:'end',reason:'busy'});
  }
  const p={op:'ping',id:100.5};
  a.send({...p,token:'unused'});await b.expect(p);
  b.send({op:'pong',id:p.id});await a.expect({op:'pong',id:p.id});
  for(let i=1;i<=520;i++)a.send({...data(i),extra:'ignored'});
  for(let i=1;i<=520;i++)await b.expect(data(i));
  b.send({op:'ack',ack:520});await a.expect({op:'ack',ack:520});
  b.send(data(1,520));await a.expect(data(1,520));
  a.send({op:'leave'});await b.expect({op:'end',reason:'left'});
  const c=await client();c.send(entry(false));await c.expect({op:'end',reason:'missing'});
});

test('drop, deny takeover, restore token, resume after ack and deliver missing packets',async t=>{
  const {setup,client}=await fixture(t);
  const [a,b]=await setup();
  a.send(data(1));await b.expect(data(1));
  a.send(data(2));await b.expect(data(2));
  b.send(data(1,1));await a.expect(data(1,1));
  b.socket.terminate();await a.expect({op:'away'});
  const other=await client();other.send(entry(false,{token:'3'.repeat(32)}));
  await other.expect({op:'end',reason:'busy'});
  a.send({op:'ack',ack:1});
  const re=await client();re.send(entry(false,{ack:1,resume:true}));
  await re.expect({op:'seat',paired:true});
  await re.expect({op:'paired',ack:1});await a.expect({op:'paired',ack:1});
  a.send(data(2,1));await re.expect(data(2,1));
  a.send(data(3,1));await re.expect(data(3,1));
  re.send({op:'ack',ack:3});await a.expect({op:'ack',ack:3});
});

test('replacing a stale live socket does not release its successor',async t=>{
  const {client,setup}=await fixture(t);const [a,b]=await setup();
  const c=await client();c.send(entry(false));
  await b.expect({op:'end',reason:'replaced'});
  await c.expect({op:'seat',paired:true});
  await a.expect({op:'paired',ack:0});await c.expect({op:'paired',ack:0});
  c.send(data(1));await a.expect(data(1));
});

test('both seats may reconnect in either order',async t=>{
  const {client,setup}=await fixture(t);const [a,b]=await setup();
  b.socket.terminate();await a.expect({op:'away'});
  a.socket.terminate();await once(a.socket,'close');
  const c=await client();c.send(entry(false));
  await c.expect({op:'seat',paired:false});
  const d=await client();d.send(entry(true));
  await d.expect({op:'seat',paired:true});
  await d.expect({op:'paired',ack:0});await c.expect({op:'paired',ack:0});
});

test('expiry, reserved slots and capacity limits',async t=>{
  const {client,setup}=await fixture(t,{reserveMs:180, maxRooms:1, firstMessageMs:300});
  const [a,b]=await setup();
  const other=await client();other.send(entry(true,{code:'ABCDEFGH'}));
  await other.expect({op:'end',reason:'overload'});
  a.socket.terminate();await b.expect({op:'away'});await b.expect({op:'end',reason:'timeout'});
  const guest=await client();guest.send(entry(false));await guest.expect({op:'end',reason:'missing'});
  const idle=await client();await idle.expect({op:'end',reason:'timeout'});
});

test('a lost room or unclaimed seat cannot be resumed, even at zero ack',async t=>{
  const {client}=await fixture(t);
  const lost=await client();lost.send(entry(true,{resume:true}));
  await lost.expect({op:'end',reason:'missing'});
  const fresh=await client();fresh.send(entry(true,{resume:false}));
  await fresh.expect({op:'seat',paired:false});
  fresh.send({op:'ping',id:1});
  const foreign=await client();foreign.send(entry(false,{resume:true}));
  await foreign.expect({op:'end',reason:'missing'});
  const b=await client();b.send(entry(false));
  await fresh.expect({op:'paired',ack:0});
});

test('reject malformed inputs, sequence gaps and oversized messages',async t=>{
  const {client,setup}=await fixture(t);
  for(const value of [null,{},entry(true,{token:'too-short'}),entry(true,{code:'aA00-111'}),entry(true,{ack:-1})]){
    const c=await client();c.send(value);await c.expect({op:'end',reason:'invalid'});
  }
  for(const value of [{op:'enter'},{op:'ack',ack:9},{op:'unknown'},data(2),{op:'ping',id:[]}]){
    const [a,b]=await setup();a.send(value);await b.expect({op:'end',reason:'invalid'});
  }
  const large=await client();
  const closed=once(large.socket,'close');
  large.socket.send('a'.repeat(16385));
  assert.equal((await closed)[0],1009);
});
