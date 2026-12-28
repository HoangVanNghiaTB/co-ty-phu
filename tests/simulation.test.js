import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES } from '../src/data/board.js';
import { table } from './helpers.js';

function check(game) {
  game.deeds.forEach((d, i) => {
    if (!d) return;
    assert.ok(d.houses >= 0 && d.houses <= (TILES[i].group ? 4 : 0));
    assert.ok(d.owner ? !d.owner.out : !d.houses && !d.dark, TILES[i].name);
  });
  if (game.festival) assert.ok(game.deeds[game.festival.tile].owner && game.festival.level <= 5);
  for (const p of game.players) assert.ok(Number.isInteger(p.cash) && p.cash >= 0, `${p.name}: ${p.cash}`);
}

test('máy tự chơi 300 ván 30 vòng không lỗi', async (t) => {
  const ends = {};
  for (let seed = 1; seed <= 300; seed++) {
    const n = 2 + (seed % 3);
    const { game } = table({ n, seed, maxRounds: 30, teams: n === 4 && seed % 2 === 0, onChange: check });
    const ranking = await game.run();
    assert.equal(ranking.length, n);
    assert.ok(game.round <= 30);
    if (game.victory) assert.equal(ranking[0].team, game.victory.player.team);
    const end = `${n} người: ${game.victory?.reason ?? (game.over ? 'Người cuối cùng' : 'Hết vòng')}`;
    ends[end] = (ends[end] ?? 0) + 1;
  }
  t.diagnostic(JSON.stringify(ends, null, 1));
});

test('không giới hạn vòng: ván nào cũng kết thúc', async (t) => {
  for (const [n, teams] of [[2, false], [4, false], [4, true]]) {
    const rounds = [];
    for (let seed = 1; seed <= 100; seed++) {
      const { game } = table({ n, teams, seed: seed * 31, maxRounds: 400 });
      await game.run();
      rounds.push(game.over ? game.round : Infinity);
    }
    rounds.sort((a, b) => a - b);
    t.diagnostic(`${n} người${teams ? ' 2v2' : ''}: số vòng 10% ${rounds[10]}, giữa ${rounds[50]}, 90% ${rounds[90]}, lâu nhất ${rounds[99]}`);
    assert.ok(rounds.every(Number.isFinite));
  }
});
