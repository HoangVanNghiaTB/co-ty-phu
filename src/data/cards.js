// effect: cash | each (nhận từ mỗi người) | goto (tên ô) | back | nextStation | hospital | perHouse
//   keep: thẻ giữ lại (insurance, angel, discount) | destroy | swap | blackout | season
const card = (text, effect) => ({ text, effect });

/** Thẻ giữ lại dùng sau. */
export const KEEPSAKES = {
  insurance: 'Bảo Hiểm Y Tế',
  angel: 'Thẻ Ông Bụt',
  discount: 'Phiếu Giảm Giá',
};

export const CARDS = {
  chance: [
    card('Đi chơi Hạ Long! Đến ngay ô Hạ Long.', { goto: 'Hạ Long' }),
    card('Quay về Bắt Đầu Hành Trình, nhận 300 tr.', { goto: 'Bắt Đầu Hành Trình' }),
    card('Thành phố có hội! Đến Công Viên để mở lễ hội.', { goto: 'Công Viên Thành Phố' }),
    card('Săn được vé rẻ! Đến Sân Bay ngay.', { goto: 'Sân Bay' }),
    card('Lên tàu! Đi đến nhà ga gần nhất phía trước.', { nextStation: true }),
    card('Để quên ví ở nhà. Lùi lại 3 ô.', { back: 3 }),
    card('Đá bóng bị trầy đầu gối. Ghé bệnh viện nhé.', { hospital: true }),
    card('Ông Bụt hiện lên! Giữ thẻ này để miễn tiền thuê một lần.', { keep: 'angel' }),
    card('Phiếu Giảm Giá: giữ lại, giảm nửa tiền thuê hoặc nửa giá mua lại một lần.', { keep: 'discount' }),
    card('Gió lớn quá! Chọn một thành phố của người khác để giảm 1 cấp nhà.', { destroy: true }),
    card('Đổi nhà cho vui! Đổi một thành phố của bạn lấy một thành phố của người khác.', { swap: true }),
    card('Mất điện! Chọn một thành phố của người khác, ở đó không thu được tiền thuê.', { blackout: 2 }),
    card('Mùa du lịch! Tiền thuê cả bàn cờ nhân đôi.', { season: 2 }),
  ],
  fortune: [
    card('Được điểm 10, bà thưởng tiền!', { cash: 70 }),
    card('Tết đến rồi! Mỗi người chơi lì xì cho bạn.', { each: 30 }),
    card('Hôm nay sinh nhật bạn, ai cũng tặng quà.', { each: 15 }),
    card('Quán phở của bạn đông nghịt khách!', { cash: 150 }),
    card('Đi ăn cưới, nhớ mừng phong bì.', { cash: -70 }),
    card('Bão về, sửa mái nhà. Mỗi cấp nhà tốn 30 tr.', { perHouse: 30 }),
    card('Thắng giải thả diều của phường!', { cash: 130 }),
    card('Ủng hộ đồng bào vùng lũ. Bạn thật tốt bụng!', { cash: -50 }),
    card('Ăn kem nhiều quá nên đau bụng. Ghé bệnh viện nhé.', { hospital: true }),
    card('Bảo Hiểm Y Tế: giữ lại, dùng để ra viện miễn phí.', { keep: 'insurance' }),
    card('Phiếu Giảm Giá: giữ lại, giảm nửa tiền thuê hoặc nửa giá mua lại một lần.', { keep: 'discount' }),
  ],
};
