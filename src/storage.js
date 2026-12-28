// Ván đang chơi, lưu trong trình duyệt của máy này. Không lưu được (ví dụ chế độ ẩn danh) thì vẫn chơi bình thường.
const KEY = 'co-ty-phu:van-dang-choi';

export function saveGame(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* bộ nhớ bị chặn hoặc đầy */ }
}
export function loadGame() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function clearGame() {
  try { localStorage.removeItem(KEY); } catch { /* bộ nhớ bị chặn */ }
}
