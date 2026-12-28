import { TILES } from '../data/board.js';

export const TILE_COUNT = TILES.length;

/** Kết quả hai xúc xắc. Truyền `random` riêng để kiểm thử. */
export function rollDice(random = Math.random) {
  const die = () => 1 + Math.floor(random() * 6);
  return [die(), die()];
}

/** Danh sách các ô lần lượt đi qua, phần tử cuối là ô dừng. */
export function pathFrom(position, steps) {
  return Array.from({ length: steps }, (_, i) => (position + i + 1) % TILE_COUNT);
}

/** Các ô đi qua khi lùi lại. */
export function pathBack(position, steps) {
  return Array.from({ length: steps }, (_, i) => (position - i - 1 + TILE_COUNT) % TILE_COUNT);
}
