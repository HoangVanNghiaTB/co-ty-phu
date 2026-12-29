import test from 'node:test';
import assert from 'node:assert/strict';
import { createTimeline, createClock, SKIP } from '../src/game/timeline.js';
import { table } from './helpers.js';

const real = (ms) => new Promise((r) => setTimeout(r, ms));

test('đồng hồ: hết giờ trả về SKIP, tạm dừng thì không chạy', async () => {
  const timeline = createTimeline(), clock = createClock(timeline, 80);
  assert.equal(await clock.wait(async () => 'xong'), 'xong');
  let ended = null;
  clock.reset();
  const waiting = clock.wait(() => new Promise(() => {})).then((v) => { ended = v; });
  await real(20); timeline.pause(true);
  const { left } = clock;
  await real(120);
  assert.equal(ended, null);
  assert.equal(clock.left, left);
  timeline.pause(false);
  await waiting;
  assert.deepEqual([ended, clock.left], [SKIP, 0]);
  let asked = false;
  assert.equal(await clock.wait(async () => { asked = true; }), SKIP);
  assert.equal(asked, false); // đã hết giờ thì không hỏi thêm trong lượt đó
});

test('hết giờ: đứng yên, không mua gì, giữ vé bay, vẫn nằm viện', async () => {
  const { game, players: [a] } = table({ answers: { turn: () => SKIP, buy: () => SKIP, pick: () => SKIP, hospital: () => SKIP, raise: () => SKIP } });
  a.position = 5;
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.cash], [5, 2000]);
  a.position = 24; a.flying = true;
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.flying, a.cash], [24, true, 2000]);
  a.position = 8; a.flying = false; a.sick = 3;
  for (const left of [2, 1, 1]) { await game.takeTurn(a); assert.deepEqual([a.position, a.sick], [8, left]); }
  a.position = 17; await game.land(a);
  assert.equal(game.deeds[17].owner, null);
});
