import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { WebSocket } from 'ws';
import { attachRooms } from '../server/rooms.js';
import { Game } from '../src/game/game.js';
import { decideAI } from '../src/game/ai.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what) {
  for (let i = 0; i < 1500; i++) { if (await check()) return; await pause(10); }
  assert.fail(`chờ mãi không thấy: ${what}`);
}

/** Máy chủ thật ở cổng ngẫu nhiên, chạy nhanh. */
async function start(t, options) {
  const http = createServer((_, r) => r.end('ok'));
  const hub = attachRooms(http, { speed: 0, alone: true, first: 0, ...options });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  t.after(() => { hub.close(); http.close(); http.closeAllConnections(); });
  return { hub, port: http.address().port };
}

/** Một người chơi giả. `play` là có tự trả lời khi tới lượt không. */
async function guest(port, hello, { key = 'k'.repeat(16) + Math.random(), play = true } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/phong`);
  const me = { ws, key, all: [], room: null, state: null, end: null, error: null, asks: 0, play, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    me.all.push(m);
    if (m.t === 'room') me.room = m;
    if (m.t === 'error') me.error = m.text;
    if (m.t === 'end') me.end = m;
    if (m.t === 'sync') { me.state = m.state; if (m.ask) answer(m.ask); }
    if (m.t === 'ev' && m.name === 'state') [me.state] = m.args;
    if (m.t === 'ask') answer(m);
  });
  function answer(m) {
    if (!m.type) return;
    me.asks++;
    if (!me.play) return;
    const game = Game.restore(me.state, { ui: null });
    me.send({ t: 'answer', id: m.id, value: decideAI(game, game.players[m.p], m.type, m.data) });
  }
  await new Promise((r) => ws.on('open', r));
  me.send({ ...hello, key });
  await until(() => me.room || me.error, 'vào phòng');
  return me;
}

test('online: tạo phòng, bạn vào bằng mã, chơi hết ván và mọi người thấy cùng kết quả', async (t) => {
  const { port } = await start(t);
  const a = await guest(port, { t: 'create' });
  assert.match(a.room.code, /^\d{6}$/);
  const b = await guest(port, { t: 'join', code: a.room.code });
  assert.deepEqual([a.room.you, b.room.you, b.room.host], [0, 1, 0]);
  b.send({ t: 'start' }); b.send({ t: 'option', rounds: 0 }); // không phải chủ phòng thì không được
  b.send({ t: 'seat', i: 3 });
  await until(() => b.room.you === 3, 'đổi quân');
  assert.deepEqual([b.room.playing, b.room.rounds], [false, 30]);
  a.send({ t: 'option', rounds: 50 }); a.send({ t: 'option', rounds: 20 }); // 20 vòng không còn được chọn
  assert.deepEqual(b.room.seats.map((s) => s.kind), ['human', 'none', 'none', 'human']); // ghế để trống tới khi chủ phòng thêm máy
  b.send({ t: 'option', toggle: 1 }); a.send({ t: 'option', toggle: 2 });
  await until(() => b.room.rounds === 50 && b.room.seats[2].kind === 'ai', 'đổi luật');
  a.send({ t: 'start' });
  await until(() => a.end && b.end, 'hết ván');
  assert.deepEqual(a.end, b.end);
  assert.deepEqual(a.end.state.players.map((p) => [p.token, p.kind]), [[0, 'human'], [2, 'ai'], [3, 'human']]);
  assert.ok(a.asks > 5 && b.asks > 5);
  assert.deepEqual(a.end.state.decks, { chance: [], fortune: [] }); // không lộ thẻ sắp rút
  await until(() => !b.room.playing, 'về phòng chờ');
});

test('online: phòng sai mã, phòng đủ người, phòng đang chơi', async (t) => {
  const { port } = await start(t);
  assert.match((await guest(port, { t: 'join', code: '000000' })).error, /Không tìm thấy/);
  const host = await guest(port, { t: 'create' }, { play: false });
  const { code } = host.room;
  for (let i = 0; i < 3; i++) await guest(port, { t: 'join', code }, { play: false });
  assert.match((await guest(port, { t: 'join', code })).error, /đủ 4 người/);
  host.send({ t: 'start' });
  await until(() => host.room.playing, 'bắt đầu');
  assert.match((await guest(port, { t: 'join', code })).error, /đang chơi/);
});

test('online: hết giờ thì mất lượt, đứng yên', async (t) => {
  const { port, hub } = await start(t, { turnMs: 60 });
  const a = await guest(port, { t: 'create' }, { play: false });
  const b = await guest(port, { t: 'join', code: a.room.code }, { play: false });
  a.send({ t: 'start' });
  await until(() => a.state?.round >= 3, 'qua 2 vòng');
  assert.deepEqual(a.state.players.map((p) => [p.position, p.cash]), [[0, 2000], [0, 2000]]);
  assert.ok(b.all.some((m) => m.name === 'say' && /Hết giờ/.test(m.args[0])));
  assert.equal(hub.rooms.size, 1);
});

test('online: tạm dừng chỉ chủ phòng bấm được, mất mạng vào lại đúng chỗ, bỏ đi thì máy chơi thay', async (t) => {
  const { port, hub } = await start(t, { answerGrace: 100 });
  const a = await guest(port, { t: 'create' }, { play: false });
  const { code } = a.room;
  let b = await guest(port, { t: 'join', code }, { play: false });
  a.send({ t: 'option', toggle: 2 }); a.send({ t: 'option', toggle: 3 });
  a.send({ t: 'start' });
  await until(() => a.asks === 1, 'tới lượt chủ phòng');
  const room = hub.rooms.get(code);
  b.send({ t: 'pause', on: true }); await pause(50);
  assert.equal(room.timeline.paused, false);
  a.send({ t: 'pause', on: true });
  await until(() => b.all.some((m) => m.t === 'pause' && m.on), 'báo tạm dừng');
  const left = room.clock.left; await pause(60);
  assert.equal(room.clock.left, left);
  a.send({ t: 'pause', on: false });
  await until(() => !room.timeline.paused, 'chơi tiếp');

  // đang tới lượt mà mất mạng: vào lại thì vẫn được hỏi đúng câu đó
  const { key } = a; a.ws.terminate();
  await until(() => !b.room.seats[0].online, 'thấy mất mạng');
  const again = await guest(port, { t: 'join', code }, { key, play: false });
  await until(() => again.asks === 1, 'được hỏi lại');
  assert.deepEqual([again.room.you, again.state.players.length], [0, 4]);
  // tắt hẳn tab, mở tab mới: chìa dự phòng đưa về chỗ cũ
  again.ws.terminate();
  await until(() => !b.room.seats[0].online, 'thấy mất mạng lần 2');
  const tab = await guest(port, { t: 'join', code, spare: key }, { play: false });
  assert.equal(tab.room.you, 0);

  // mất mạng lâu: máy trả lời giúp, tới lượt người kia
  tab.ws.terminate();
  await until(() => b.asks >= 1, 'tới lượt người còn lại');
  // cả phòng mất mạng thì ván đứng lại chờ
  const keyB = b.key; b.ws.terminate();
  await until(() => room.timeline.paused, 'ván tự dừng');
  b = await guest(port, { t: 'join', code }, { key: keyB });
  await until(() => !room.timeline.paused, 'ván chạy lại');
  // người còn lại rời hẳn: phòng còn chỗ của người mất mạng nên chưa đóng
  b.send({ t: 'leave' });
  await until(() => room.game.players[1].kind === 'ai', 'máy thay chỗ');
  assert.equal(hub.rooms.size, 1);
});

test('online: chủ phòng vắng lâu thì người khác lên thay, phòng trống thì đóng', async (t) => {
  const { port, hub } = await start(t, { lobbyGrace: 40, emptyGrace: 40 });
  const a = await guest(port, { t: 'create' });
  const b = await guest(port, { t: 'join', code: a.room.code });
  a.ws.terminate();
  await until(() => b.room.host === 1 && b.room.seats[0].kind === 'none', 'đổi chủ phòng');
  b.ws.terminate();
  await until(() => !hub.rooms.size, 'đóng phòng');
});

test('online: dữ liệu bậy không làm sập máy chủ', async (t) => {
  const { port } = await start(t);
  const a = await guest(port, { t: 'create' }, { play: false });
  for (const m of ['', '{', 'null', '[]', '1', '{"t":"seat","i":"length"}', '{"t":"seat","i":"__proto__"}', '{"t":"option","toggle":"length"}', '{"t":"option","rounds":"abc","teams":1}', '{"t":"pause","on":true}', '{"t":"answer","id":1}']) a.ws.send(m);
  a.send({ t: 'start' }); await pause(50);
  assert.equal(a.room.playing, false); // một mình thì chưa chơi được
  a.send({ t: 'option', toggle: 1 }); a.send({ t: 'start' });
  await until(() => a.asks === 1, 'vẫn bắt đầu được');
  const ask = a.all.find((m) => m.t === 'ask');
  a.send({ t: 'answer', id: ask.id + 5, value: 1 });
  a.send({ t: 'answer', id: ask.id, value: { type: 'sell', tile: '__proto__' } });
  await until(() => a.asks >= 2 || a.state.turn > 0, 'ván chạy tiếp');
  const raw = connect(port, '127.0.0.1'); raw.on('error', () => {});
  raw.write('GET // HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
  await pause(50);
  const big = await guest(port, { t: 'create' }); big.ws.on('error', () => {});
  big.ws.send('x'.repeat(5000));
  const flood = await guest(port, { t: 'create' }); flood.ws.on('error', () => {});
  for (let i = 0; i < 200; i++) flood.ws.send('{"t":"sync"}');
  await until(() => big.ws.readyState === 3 && flood.ws.readyState === 3, 'ngắt người phá');
  assert.ok((await guest(port, { t: 'create' })).room);
});

test('online: chọn nhân vật, trùng nhau được, đổi ghế thì nhân vật đi theo', async (t) => {
  const { port } = await start(t);
  const a = await guest(port, { t: 'create' }, { play: false });
  const b = await guest(port, { t: 'join', code: a.room.code }, { play: false });
  a.send({ t: 'option', toggle: 2 }); a.send({ t: 'option', toggle: 3 });
  const cast = () => a.room.seats.map((s) => s.character);
  assert.deepEqual(cast(), ['nonla', 'xichlo', 'trau', 'pho']);
  b.send({ t: 'character', id: '__proto__' }); b.send({ t: 'character' }); // bậy
  // chủ phòng chọn giúp cho máy; người khác, hoặc ghế có người ngồi, thì không
  b.send({ t: 'character', id: 'rua', i: 2 }); a.send({ t: 'character', id: 'rua', i: 1 }); a.send({ t: 'character', id: 'rua', i: 9 });
  b.send({ t: 'character', id: 'trau' });
  await until(() => cast()[1] === 'trau', 'trùng với máy');
  a.send({ t: 'character', id: 'trau' });
  await until(() => cast()[0] === 'trau', 'trùng với bạn');
  a.send({ t: 'character', id: 'rong', i: 3 });
  await until(() => cast()[3] === 'rong', 'đổi nhân vật cho máy');
  assert.deepEqual(cast(), ['trau', 'trau', 'trau', 'rong']);
  b.send({ t: 'seat', i: 3 });
  await until(() => b.room.you === 3, 'đổi ghế');
  assert.deepEqual(cast(), ['trau', 'rong', 'trau', 'trau']);
  a.send({ t: 'start' });
  await until(() => a.state, 'vào ván');
  // trùng nhân vật thì tên kèm màu ghế
  assert.deepEqual(a.state.players.map((p) => [p.id, p.name, p.token]), [['trau', 'Trâu đỏ', 0], ['rong', 'Rồng Con', 1], ['trau', 'Trâu xanh lá', 2], ['trau', 'Trâu vàng', 3]]);
  a.send({ t: 'character', id: 'rua' }); await pause(50); // đang chơi thì không đổi được
  assert.equal(cast()[0], 'trau');
});

test('online: người mới ngồi ghế trống trước, đổi chỗ với máy, 2 đấu 2 thì đủ 4 ghế', async (t) => {
  const { port } = await start(t);
  const a = await guest(port, { t: 'create' }, { play: false });
  const kinds = () => a.room.seats.map((s) => s.kind).join(' ');
  a.send({ t: 'option', toggle: 1 });
  await until(() => kinds() === 'human ai none none', 'thêm máy');
  const b = await guest(port, { t: 'join', code: a.room.code }, { play: false });
  assert.equal(b.room.you, 2);
  a.send({ t: 'seat', i: 1 });
  await until(() => a.room.you === 1, 'đổi chỗ với máy');
  assert.deepEqual([kinds(), a.room.host], ['ai human human none', 1]);
  b.send({ t: 'leave' });
  await until(() => kinds() === 'ai human none none', 'ghế trống lại');
  a.send({ t: 'option', teams: true });
  await until(() => kinds() === 'ai human ai ai', 'đủ 4 ghế');
});
