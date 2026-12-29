import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, GROUPS, SIDES, DESCRIPTIONS } from '../src/data/board.js';
import { CARDS } from '../src/data/cards.js';
import { RULES } from '../src/game/game.js';
import { rollDice, pathFrom } from '../src/game/movement.js';
import { tileLayout, slotPosition, HALF } from '../src/scene/layout.js';
import { quaternionFor, topValue } from '../src/scene/diceMath.js';

const count = (type) => TILES.filter((t) => t.type === type).length;

test('bàn cờ 32 ô đúng cơ cấu', () => {
  assert.equal(TILES.length, 32);
  assert.deepEqual(['land', 'station', 'chance', 'fortune', 'tax'].map(count), [18, 4, 2, 2, 2]);
  assert.deepEqual([0, 8, 16, 24].map((i) => TILES[i].type), ['start', 'hospital', 'park', 'airport']);
  for (const id of Object.keys(GROUPS)) assert.ok([2, 3].includes(TILES.filter((t) => t.group === id).length));
});

test('giá đất tăng dần theo chiều đi, khách sạn cạnh cuối từ 1100 tr', () => {
  const lands = SIDES.flat().map((i) => TILES[i]);
  lands.slice(1).forEach((t, k) => assert.ok(t.price > lands[k].price, t.name));
  for (const t of lands) t.rent.slice(1).forEach((r, k) => assert.ok(r > t.rent[k], t.name));
  for (const i of SIDES[3]) assert.ok(TILES[i].rent[4] >= 1100, TILES[i].name);
});

test('số tiền trong lời giải thích khớp với luật', () => {
  const { passStart, hospitalFee, parkGift, flightFee } = RULES;
  const amounts = (text) => [...text.matchAll(/(\d+) tr/g)].map((m) => +m[1]);
  assert.deepEqual(['start', 'hospital', 'park', 'airport'].map((k) => amounts(DESCRIPTIONS[k])), [[passStart], [hospitalFee], [parkGift], [flightFee, passStart]]);
  for (const { text, effect } of [...CARDS.chance, ...CARDS.fortune])
    assert.deepEqual(amounts(text), effect.perHouse ? [effect.perHouse] : effect.goto === 'Bắt Đầu Hành Trình' ? [passStart] : [], text);
});

test('đi đúng số ô và vòng qua ô bắt đầu', () => {
  assert.deepEqual(pathFrom(30, 4), [31, 0, 1, 2]);
  for (let p = 0; p < 32; p++)
    for (let s = 2; s <= 12; s++) assert.equal(pathFrom(p, s).at(-1), (p + s) % 32);
});

test('xúc xắc luôn trong khoảng 1-6', () => {
  assert.deepEqual(rollDice(() => 0), [1, 1]);
  assert.deepEqual(rollDice(() => 0.9999), [6, 6]);
});

test('xúc xắc 3D ngửa đúng mặt', () => {
  for (let v = 1; v <= 6; v++)
    for (const yaw of [0, 0.7, 2, 5]) assert.equal(topValue(quaternionFor(v, yaw)), v);
});

test('các ô liền kề nhau và quân đứng trong bàn cờ', () => {
  for (let i = 0; i < 32; i++) {
    const a = tileLayout(i);
    const b = tileLayout((i + 1) % 32);
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(d >= 0.99 && d <= 1.31, `ô ${i}: ${d}`);
    for (let n = 1; n <= 4; n++) for (let s = 0; s < n; s++) {
      const p = slotPosition(i, s, n);
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < HALF);
    }
  }
});
