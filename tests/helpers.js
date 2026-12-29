import { Game } from '../src/game/game.js';
import { decideAI } from '../src/game/ai.js';

export function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Bàn chơi không hình ảnh. `answers` ghi đè lựa chọn theo loại câu hỏi. */
export function table({ n = 2, seed = 7, answers = {}, maxRounds = 0, teams = false, first = 0, onChange = () => {}, onTurn = () => {} } = {}) {
  const log = [];
  const nothing = async () => {};
  const ui = {
    turn: () => onTurn(game), money() {}, effect() {}, settle: nothing, first: nothing, say: async (t) => { log.push(t); }, roll: nothing, move: nothing, target: nothing, fly: nothing,
    card: async (_, __, t) => { log.push(t); }, broke: async (p) => { log.push(`out ${p.name}`); },
    changed: () => onChange(game),
    decide: async (p, type, data) => (type in answers ? answers[type](p, data, game) : decideAI(game, p, type, data)),
  };
  const players = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai', token: i, team: teams ? i % 2 : i }));
  const game = new Game({ players, ui, random: seeded(seed), maxRounds, first });
  return { game, ui, log, players: game.players };
}
