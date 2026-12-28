// Dữ liệu 32 ô, mỗi cạnh 8 ô, bắt đầu từ góc dưới rồi đi theo chiều kim đồng hồ. Đơn vị tiền: triệu (tr).
export const GROUPS = {
  nau: { name: 'Nâu', color: '#9A5B2E', house: 50 },
  xanhNhat: { name: 'Xanh nhạt', color: '#5DB9DB', house: 50 },
  hong: { name: 'Hồng', color: '#E77BA3', house: 100 },
  cam: { name: 'Cam', color: '#F08326', house: 100 },
  do: { name: 'Đỏ', color: '#DB3B2B', house: 150 },
  vang: { name: 'Vàng', color: '#F2B322', house: 150 },
  xanhLa: { name: 'Xanh lá', color: '#3F9E50', house: 200 },
  xanhDam: { name: 'Xanh đậm', color: '#2C62A6', house: 200 },
};

/** Các cấp công trình của một thành phố. */
export const LEVELS = ['Đất trống', 'Nhà tranh', 'Nhà ngói', 'Nhà phố', 'Khách sạn'];
export const HOTEL = 4;
export const STATION_RENT = [25, 50, 100, 200];

// tiền thuê theo giá đất: [đất trống, nhà tranh, nhà ngói, nhà phố, khách sạn], làm tròn đến 5 tr cho dễ tính
const RENT_RATE = [0.1, 0.3, 0.6, 1.1, 2];
const land = (name, group, price, art) => ({ type: 'land', name, group, price, art, rent: RENT_RATE.map((r) => Math.round((price * r) / 5) * 5) });
const station = (name) => ({ type: 'station', name, price: 200, art: 'train' });
const chance = () => ({ type: 'chance', name: 'Cơ Hội', art: 'chance' });
const fortune = () => ({ type: 'fortune', name: 'Khí Vận', art: 'envelope' });
// amount: số tiền cố định; percent: phần trăm tổng tài sản
const tax = (name, cost, art, note) => ({ type: 'tax', name, ...cost, art, note });

export const TILES = [
  { type: 'start', name: 'Bắt Đầu Hành Trình' },
  land('Đất Mũi', 'nau', 60, 'boat'),
  fortune(),
  land('Cái Răng', 'nau', 60, 'market'),
  land('Thái Bình', 'xanhNhat', 120, 'rice'),
  land('Hà Giang', 'xanhNhat', 100, 'mountain'),
  chance(),
  station('Ga Hà Nội'),
  { type: 'hospital', name: 'Bệnh Viện' },
  land('Pleiku', 'hong', 140, 'rong'),
  land('Đà Lạt', 'hong', 160, 'pine'),
  tax('Đóng Thuế', { percent: 10 }, 'coin', 'Trả 10% tổng tài sản (tiền mặt và nhà đất) để góp xây trường học, công viên và cầu đường.'),
  station('Ga Huế'),
  land('Quy Nhơn', 'cam', 180, 'cham'),
  fortune(),
  land('Nha Trang', 'cam', 200, 'palm'),
  { type: 'park', name: 'Công Viên Thành Phố' },
  land('Huế', 'do', 220, 'gate'),
  land('Hội An', 'do', 220, 'lantern'),
  land('Đà Nẵng', 'do', 240, 'bridge'),
  station('Ga Đà Nẵng'),
  land('Ninh Bình', 'vang', 260, 'karst'),
  land('Hải Phòng', 'vang', 260, 'flame'),
  land('Hạ Long', 'vang', 280, 'junk'),
  { type: 'airport', name: 'Sân Bay' },
  land('Vũng Tàu', 'xanhLa', 300, 'lighthouse'),
  chance(),
  land('Phú Quốc', 'xanhLa', 320, 'fish'),
  station('Ga Sài Gòn'),
  land('Hà Nội', 'xanhDam', 350, 'turtle'),
  tax('Mua Đồ Chơi', { amount: 100 }, 'toy', 'Con quay đẹp quá, phải mua thôi!'),
  land('TP. HCM', 'xanhDam', 400, 'city'),
];

/** Các thành phố trên từng cạnh bàn cờ. */
export const SIDES = [0, 8, 16, 24].map((c) => TILES.flatMap((t, i) => (t.type === 'land' && i > c && i < c + 8 ? [i] : [])));
export const STATIONS = TILES.flatMap((t, i) => (t.type === 'station' ? [i] : []));
export const groupTiles = (group) => TILES.flatMap((t, i) => (t.group === group ? [i] : []));

export const DESCRIPTIONS = {
  start: 'Mỗi lần đi qua hoặc dừng tại đây, bạn nhận 200 tr. Muốn nâng cấp nhà thì quay lại đúng thành phố của mình nhé!',
  hospital: 'Ốm nhẹ thôi! Đầu lượt sau, trả 50 tr để đi ngay, hoặc tung ra số đôi thì ra viện miễn phí. Ở tối đa 3 lượt.',
  park: 'Nhận 20 tr và mở lễ hội tại một thành phố của mình: tiền thuê ở đó nhân đôi. Mở lại đúng chỗ cũ thì nhân 3, nhân 4…',
  airport: 'Lượt sau, trả 100 tr để bay tiến lên đến ô bất kỳ (qua ô bắt đầu vẫn nhận 200 tr), hoặc tung xúc xắc như thường.',
  chance: 'Rút một thẻ Cơ Hội.',
  fortune: 'Rút một thẻ Khí Vận.',
};
