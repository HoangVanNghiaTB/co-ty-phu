// Chỗ ngồi quyết định màu và thứ tự đi; nhân vật thì ai cũng chọn được.
export const SEATS = [
  { name: 'Đỏ', color: '#DB3B2B' },
  { name: 'Xanh dương', color: '#2369B3' },
  { name: 'Xanh lá', color: '#3A9B48' },
  { name: 'Vàng', color: '#F5B31F' },
];

export const CHARACTERS = [
  { id: 'nonla', name: 'Nón Lá', line: 'Đi khắp Việt Nam thôi!' },
  { id: 'xichlo', name: 'Xích Lô', line: 'Kính coong! Lên xe nào!' },
  { id: 'trau', name: 'Trâu', line: 'Chậm mà chắc, ụm bò!' },
  { id: 'pho', name: 'Tô Phở', line: 'Nóng hổi, thơm phức đây!' },
  { id: 'gatrong', name: 'Gà Trống', line: 'Ò ó o! Dậy sớm đi chơi!' },
  { id: 'rua', name: 'Rùa Con', line: 'Từ từ rồi cũng tới nơi!' },
  { id: 'banhchung', name: 'Bánh Chưng', line: 'Mang Tết đến cho cả nhà!' },
  { id: 'rong', name: 'Rồng Con', line: 'Bay cao, bay xa nào!' },
];

const find = (id) => CHARACTERS.find((c) => c.id === id);
export const isCharacter = (id) => !!find(id);

/** Người chơi ngồi chỗ `token` với nhân vật `id`. */
export const seated = (token, id) => ({ id, name: find(id).name, color: SEATS[token].color, token });

/** Cho chỗ `seat` dùng nhân vật `id`; ai đang giữ nhân vật đó thì nhận lại nhân vật cũ, nên không bao giờ trùng nhau. */
export function swapCharacter(cast, seat, id) {
  const other = cast.indexOf(id);
  if (other >= 0) cast[other] = cast[seat];
  cast[seat] = id;
}
