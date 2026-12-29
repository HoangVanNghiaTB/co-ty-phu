import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES } from '../src/game/game.js';
import { coinsOf, perStack, slices, STACKS } from '../src/game/coins.js';

test('vốn đầu ván là 200 đồng xu, xếp thành 10 cọc 20 đồng', () => {
  const total = coinsOf(RULES.startCash);
  const stacks = slices(0, total, perStack(total));
  assert.deepEqual([total, stacks.length, stacks.every((s) => s.count === 20 && s.base === 0)], [200, 10, true]);
  assert.deepEqual([0, 3, 10, 144].map(coinsOf), [0, 1, 1, 14]);
});

test('lấy ra hay thêm vào bao nhiêu đồng thì đúng bấy nhiêu, từ cọc cuối', () => {
  assert.deepEqual(slices(154, 200, 20), [{ stack: 7, base: 14, count: 6 }, { stack: 8, base: 0, count: 20 }, { stack: 9, base: 0, count: 20 }]);
  for (const total of [1, 199, 600, 601, 2500]) {
    const all = slices(0, total, perStack(total));
    assert.equal(all.reduce((n, s) => n + s.count, 0), total);
    assert.ok(all.length <= STACKS);
  }
});
