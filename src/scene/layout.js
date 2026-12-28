// Hình học bàn cờ. Camera nhìn chéo từ góc (+x, +z): ô 0 ở đỉnh dưới màn hình,
// quân đi lên bên trái, qua đỉnh trên, rồi về bên phải.
import { TILES } from '../data/board.js';

export const TILE_COUNT = TILES.length;
export const PER_SIDE = TILE_COUNT / 4;
export const TILE_W = 1;
export const TILE_D = 1.6;
export const HALF = ((PER_SIDE - 1) * TILE_W + 2 * TILE_D) / 2;
export const TILE_H = 0.14;

function rotate(x, z, angle) {
  const c = Math.round(Math.cos(angle));
  const s = Math.round(Math.sin(angle));
  return { x: x * c + z * s, z: -x * s + z * c };
}

/** Đổi từ hướng nhìn (sang phải, về phía người xem) sang tọa độ bàn cờ. */
export function fromView(right, near) {
  return { x: (near + right) * Math.SQRT1_2, z: (near - right) * Math.SQRT1_2 };
}

/** `angle` xoay mặt ô sao cho chữ luôn xuôi và phần giá luôn ở phía người xem. */
export function tileLayout(index) {
  const side = Math.floor(index / PER_SIDE);
  const k = index % PER_SIDE;
  const corner = k === 0;
  const x = corner ? HALF - TILE_D / 2 : HALF - TILE_D - (k - 0.5) * TILE_W;
  return { corner, angle: side % 2 ? Math.PI / 2 : 0, ...rotate(x, HALF - TILE_D / 2, (-side * Math.PI) / 2) };
}

/** Điểm trên ô: u theo bề ngang chữ, v dương là về phía người xem. */
export function onTile(index, u, v) {
  const t = tileLayout(index);
  const o = t.corner ? fromView(u, v) : rotate(u, v, t.angle);
  return { x: t.x + o.x, z: t.z + o.z };
}

/** Chỗ đứng của từng quân cờ, so le để 4 quân ít che nhau và ít che chữ. */
export function slotPosition(index, slot) {
  const lane = slot - 1.5;
  return tileLayout(index).corner
    ? onTile(index, lane * 0.5, Math.abs(lane) < 1 ? 0.08 : -0.12)
    : onTile(index, lane * 0.29, slot % 2 ? -0.42 : -0.2);
}
