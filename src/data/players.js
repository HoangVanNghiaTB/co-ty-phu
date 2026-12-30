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
export const characterName = (id) => find(id).name;

/** Nhiều người cùng chọn một nhân vật thì tên kèm màu ghế, để lời nhắn trong ván khỏi lẫn: "Trâu đỏ", "Trâu vàng". */
export const tellApart = (players) => players.map((p) => (players.filter((o) => o.id === p.id).length < 2 ? p : { ...p, name: `${p.name} ${SEATS[p.token].name.toLowerCase()}` }));
