// Quy đổi tiền ra xu và xếp thành cọc. Không biết gì về 3D.
export const COIN = 10; // mỗi đồng xu là 10 tr
export const STACK = 20; // mỗi cọc 20 đồng
export const STACKS = 30; // nhiều hơn thì cọc cao lên chứ không thêm cọc

/** Số đồng xu của `cash`; còn tiền thì còn ít nhất một đồng. */
export const coinsOf = (cash) => (cash > 0 ? Math.max(1, Math.round(cash / COIN)) : 0);
/** Số đồng mỗi cọc khi có `total` đồng. */
export const perStack = (total) => Math.max(STACK, Math.ceil(total / STACKS));
/** Các đồng thứ `from` đến trước `to` nằm ở những cọc nào: [{ stack, base, count }], `base` là số đồng nằm bên dưới. */
export function slices(from, to, per) {
  const out = [];
  for (let i = from; i < to;) {
    const stack = Math.floor(i / per), base = i - stack * per, count = Math.min(per - base, to - i);
    out.push({ stack, base, count });
    i += count;
  }
  return out;
}
