// Chân dung nhân vật trên bảng tên.
import { drawArt } from '../scene/art.js';

/** Vẽ lại chân dung nếu nhân vật hoặc màu đã đổi. */
export function setPortrait(canvas, id, color) {
  const key = `${id}${color}`;
  if (canvas.dataset.key === key) return;
  canvas.dataset.key = key;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawArt(ctx, id, 10, 10, canvas.width - 20, color);
}
