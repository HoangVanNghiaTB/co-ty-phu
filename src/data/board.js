// Dữ liệu 32 ô, mỗi cạnh 8 ô, bắt đầu từ góc dưới rồi đi theo chiều kim đồng hồ. Đơn vị tiền: triệu (tr).
export const GROUPS = {
  nau: { name: 'Nâu', color: '#9A5B2E', house: 70 },
  xanhNhat: { name: 'Xanh nhạt', color: '#5DB9DB', house: 70 },
  hong: { name: 'Hồng', color: '#E77BA3', house: 130 },
  cam: { name: 'Cam', color: '#F08326', house: 130 },
  do: { name: 'Đỏ', color: '#DB3B2B', house: 200 },
  vang: { name: 'Vàng', color: '#F2B322', house: 200 },
  xanhLa: { name: 'Xanh lá', color: '#3F9E50', house: 270 },
  xanhDam: { name: 'Xanh đậm', color: '#2C62A6', house: 270 },
};

/** Các cấp công trình của một thành phố. */
export const LEVELS = ['Đất trống', 'Nhà tranh', 'Nhà ngói', 'Nhà phố', 'Khách sạn'];
export const HOTEL = 4;
export const STATION_RENT = [50, 100, 200, 400];

// tiền thuê theo giá đất: [đất trống, nhà tranh, nhà ngói, nhà phố, khách sạn], làm tròn đến 10 tr cho dễ tính
const RENT_RATE = [0.1, 0.3, 0.6, 1.2, 2.75];
const land = (name, group, price, art) => ({ type: 'land', name, group, price, art, rent: RENT_RATE.map((r) => Math.round((price * r) / 10) * 10) });
const station = (name) => ({ type: 'station', name, price: 250, art: 'train' });
const chance = () => ({ type: 'chance', name: 'Cơ Hội', art: 'chance' });
const fortune = () => ({ type: 'fortune', name: 'Khí Vận', art: 'envelope' });
// amount: số tiền cố định; percent: phần trăm tổng tài sản
const tax = (name, cost, art, note) => ({ type: 'tax', name, ...cost, art, note });

export const TILES = [
  { type: 'start', name: 'Bắt Đầu Hành Trình' },
  land('Đất Mũi', 'nau', 80, 'boat'),
  fortune(),
  land('Cái Răng', 'nau', 90, 'market'),
  land('Hà Giang', 'xanhNhat', 130, 'mountain'),
  chance(),
  land('Thái Bình', 'xanhNhat', 150, 'rice'),
  station('Ga Hà Nội'),
  { type: 'hospital', name: 'Bệnh Viện' },
  land('Pleiku', 'hong', 190, 'rong'),
  land('Đà Lạt', 'hong', 210, 'pine'),
  tax('Đóng Thuế', { percent: 10 }, 'coin', 'Trả 10% tổng tài sản (tiền mặt và nhà đất) để góp xây trường học, công viên và cầu đường.'),
  station('Ga Huế'),
  land('Quy Nhơn', 'cam', 240, 'cham'),
  fortune(),
  land('Nha Trang', 'cam', 260, 'palm'),
  { type: 'park', name: 'Công Viên Thành Phố' },
  land('Huế', 'do', 290, 'gate'),
  land('Hội An', 'do', 300, 'lantern'),
  land('Đà Nẵng', 'do', 320, 'bridge'),
  station('Ga Đà Nẵng'),
  land('Ninh Bình', 'vang', 340, 'karst'),
  land('Hải Phòng', 'vang', 350, 'flame'),
  land('Hạ Long', 'vang', 370, 'junk'),
  { type: 'airport', name: 'Sân Bay' },
  chance(),
  land('Vũng Tàu', 'xanhLa', 400, 'lighthouse'),
  land('Phú Quốc', 'xanhLa', 420, 'fish'),
  station('Ga Sài Gòn'),
  land('Hà Nội', 'xanhDam', 460, 'turtle'),
  tax('Mua Đồ Chơi', { amount: 150 }, 'toy', 'Con quay đẹp quá, phải mua thôi!'),
  land('TP. HCM', 'xanhDam', 530, 'city'),
];

/** Các thành phố trên từng cạnh bàn cờ. */
export const SIDES = [0, 8, 16, 24].map((c) => TILES.flatMap((t, i) => (t.type === 'land' && i > c && i < c + 8 ? [i] : [])));
export const STATIONS = TILES.flatMap((t, i) => (t.type === 'station' ? [i] : []));
export const groupTiles = (group) => TILES.flatMap((t, i) => (t.group === group ? [i] : []));

export const DESCRIPTIONS = {
  start: 'Mỗi lần đi qua hoặc dừng tại đây, bạn nhận 300 tr. Từ vòng 2 của mình thì mua đất kèm nhà phố được. Có nhà phố rồi, đi thêm một vòng quay lại thì xây khách sạn!',
  hospital: 'Ốm nhẹ thôi! Đầu lượt sau, trả 70 tr để đi ngay, hoặc tung ra số đôi thì ra viện miễn phí và được tung tiếp. Ở tối đa 3 lượt.',
  park: 'Nhận 30 tr và mở lễ hội tại một thành phố của mình: tiền thuê ở đó nhân đôi. Mở lại đúng chỗ cũ thì nhân 3, nhân 4…',
  airport: 'Lượt sau, trả 150 tr để bay tiến lên đến ô bất kỳ (qua ô bắt đầu vẫn nhận 300 tr), hoặc tung xúc xắc như thường.',
  chance: 'Rút một thẻ Cơ Hội.',
  fortune: 'Rút một thẻ Khí Vận.',
};
