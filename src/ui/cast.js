// Hàng ghế và hàng nhân vật, dùng chung cho màn hình vào ván và phòng chờ online.
import { SEATS, CHARACTERS } from '../data/players.js';
import { drawArt } from '../scene/art.js';

const DOT = SEATS.map((s) => s.color);

/** Vẽ lại chân dung nếu nhân vật hoặc màu đã đổi. */
export function setPortrait(canvas, id, color) {
  const key = `${id}${color}`;
  if (canvas.dataset.key === key) return;
  canvas.dataset.key = key;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawArt(ctx, id, 10, 10, canvas.width - 20, color);
}

const portrait = '<canvas width="240" height="240"></canvas>';
export const castRow = () => `<div class="cast" role="group" aria-label="Chọn nhân vật">${CHARACTERS.map((c) => `<button data-char="${c.id}">${portrait}<b>${c.name}</b><i></i></button>`).join('')}</div>`;

/**
 * Cập nhật hàng nhân vật. `cast` là nhân vật của từng ghế, `seat` là ghế đang chọn,
 * `busy(i)` là ghế i có hiện chấm màu không, `locked(i)` là không lấy được nhân vật của ghế i.
 */
export function drawCast(root, { cast, seat, busy, locked = () => false }) {
  const row = root.querySelector('.cast');
  row.style.setProperty('--c', DOT[seat]);
  for (const b of row.querySelectorAll('[data-char]')) {
    const holder = cast.indexOf(b.dataset.char), shown = holder >= 0 && busy(holder);
    setPortrait(b.querySelector('canvas'), b.dataset.char, DOT[seat]);
    b.setAttribute('aria-pressed', holder === seat);
    b.disabled = holder >= 0 && holder !== seat && locked(holder);
    b.querySelector('i').style.background = shown ? DOT[holder] : '';
  }
}

/** Chân dung và tên trên một ghế. */
export function drawSeat(card, seat, id) {
  const canvas = card.querySelector('canvas'), before = canvas.dataset.key;
  setPortrait(canvas, id, DOT[seat]);
  card.querySelector('b').textContent = CHARACTERS.find((c) => c.id === id).name;
  if (before && before !== canvas.dataset.key) canvas.animate([{ transform: 'scale(.7) rotate(-8deg)' }, { transform: 'scale(1.12) rotate(4deg)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}
export const seatFace = `${portrait}<b></b>`;
