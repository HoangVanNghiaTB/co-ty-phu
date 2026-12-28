import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, GROUPS } from '../src/data/board.js';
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
