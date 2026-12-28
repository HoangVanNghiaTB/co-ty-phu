import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { decideAI } from '../src/game/ai.js';
import { table, seeded } from './helpers.js';

const text = (game) => JSON.stringify(game);

test('lưu giữa ván rồi chơi tiếp cho kết quả y hệt', async () => {
  let compared = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const options = { n: 2 + (seed % 3), seed, maxRounds: 25, teams: seed % 3 === 2 };
    let calls = 0, turns = 0, saved, used;
    const full = table({ ...options, onTurn: (game) => { if (turns++ === seed % 45) { saved = text(game); used = calls; } } });
    const { random } = full.game;
    full.game.random = () => { calls++; return random(); };
    await full.game.run();
    if (!saved) continue; // ván kết thúc trước lượt cần lưu
    const again = seeded(seed);
    for (let i = 0; i < used; i++) again();
    const ui = { ...table(options).ui, decide: async (p, type, data) => decideAI(restored, p, type, data) };
    const restored = Game.restore(JSON.parse(saved), { ui, random: again });
    compared++;
    assert.equal(text(restored), saved);
    await restored.run();
    assert.equal(text(restored), text(full.game), `ván ${seed}`);
  }
  assert.ok(compared >= 40, `chỉ so được ${compared} ván`);
});

test('dữ liệu hỏng hoặc bản cũ thì bỏ qua', () => {
  const good = JSON.parse(text(table().game));
  for (const bad of [null, {}, { ...good, version: 0 }, { ...good, deeds: [] }, { ...good, turn: 9 }]) assert.equal(Game.restore(bad, { ui: {} }), null);
});
