# Kế hoạch: Cờ Tỷ Phú 3D phong cách Việt Nam

Game web 3D, luật nhanh có nhiều cách thắng, 2-4 người chơi online, mỗi người một máy, ghế thiếu người thì thêm máy (AI), có chế độ 2 đấu 2. Phù hợp cho trẻ em từ khoảng 10 tuổi.

**Công nghệ:** Three.js + Vite, JavaScript thuần, giao diện HTML/CSS.

**Màn hình ưu tiên:** điện thoại ngang, rồi iPad ngang, cuối cùng là PC.

## 1. Phong cách đồ họa

"Thế giới đồ chơi" 3D: khối bo tròn, màu tươi, nhân vật có mặt cười, chất Việt Nam. Mọi mô hình dựng bằng code từ các khối cơ bản, không cần Blender.

### Bố cục màn hình

- Camera cố định nhìn chéo, bàn cờ hình thoi luôn vừa khít màn hình. Không xoay, không phóng to.
- 4 góc màn hình là 4 người chơi, giữa bàn là xúc xắc và nút tung.
- Mỗi ô có ba phần: công trình 3D ở phía xa, tên ở giữa, số tiền ở phía gần người xem. Chữ luôn xuôi chiều.
- Bán đất, hết tiền hoặc bị gió thổi thì công trình rung rồi sụp trong đám bụi.
- 4 ô ga khác hẳn các ô đất: tàu hỏa 3D trên đường ray, tên trắng trên nền xanh đen.
- Ô chưa có chủ hiện giá mua màu đỏ. Ô đã có chủ hiện tiền thuê trên nền màu của chủ.
- 4 ô góc là công trình 3D: cổng làng tam quan, bệnh viện có xe cứu thương, công viên có vòng đu quay, sân bay có đường băng và đài kiểm soát.

### Bảng màu

Nguyên tắc: **nền quanh bàn trầm cho dịu mắt, bàn cờ và vật thể tươi, có viền nâu mảnh**, để nhìn rõ trên màn hình nhỏ.

| Phần | Màu | Mã |
|---|---|---|
| Nền ngoài | Xanh hồ trầm | `#4F7F8C` |
| Sân gạch | Xanh rêu dịu | `#668D61` |
| Mặt bàn | Vàng kem | `#FFF3CF` |
| Ô đất | Giấy điệp | `#FFF6E0` |
| Người chơi | Đỏ, xanh dương, xanh lá, vàng | `#DB3B2B` `#2369B3` `#3A9B48` `#F5B31F` |
| Viền, chữ | Nâu than | `#4A3428` |
| Nút chính | Đỏ san hô đậm (chữ trắng đọc rõ) | `#DB4636` |

### Thành phần

- **Bàn cờ:** mặt vàng kem in hoa văn trống đồng, viền đỏ san hô, giữa bàn là chùa Một Cột trên hồ sen có cá koi
- **Quân cờ:** 8 nhân vật để chọn: nón lá, xích lô, trâu, tô phở, gà trống, rùa con, bánh chưng, rồng con (`src/data/players.js`). Ghế quyết định màu và thứ tự đi, nhân vật thì chọn tự do, trùng nhau cũng được (khi đó tên trong lời nhắn kèm màu ghế); mỗi quân có mặt, dáng đứng và kiểu đi riêng (`src/scene/tokens.js`)
- **Công trình:** nhà tranh → nhà ngói → nhà phố → khách sạn (tòa tháp mái cong)
- **Khung cảnh:** lũy tre, đèn lồng, mây; máy yếu thì tự ngừng chuyển động phụ rồi giảm độ nét
- **Giao diện:** bảng giấy kem bo tròn, phông Be Vietnam Pro

## 2. Bàn cờ 32 ô

Giảm từ 40 xuống 32 ô để chữ đủ lớn trên điện thoại.

### 18 ô đất

| Nhóm | Địa danh |
|---|---|
| Nâu | Đất Mũi, Cái Răng |
| Xanh nhạt | Hà Giang, Thái Bình |
| Hồng | Pleiku, Đà Lạt |
| Cam | Quy Nhơn, Nha Trang |
| Đỏ | Huế, Hội An, Đà Nẵng |
| Vàng | Ninh Bình, Hải Phòng, Hạ Long |
| Xanh lá | Vũng Tàu, Phú Quốc |
| Xanh đậm | Hà Nội, TP.HCM |

### 14 ô còn lại

- 4 ga: Hà Nội, Huế, Đà Nẵng, Sài Gòn
- 2 ô Cơ Hội, 2 ô Khí Vận
- 2 ô mất tiền: Đóng Thuế (10% tổng tài sản), Mua Đồ Chơi (150 tr)
- 4 góc: Bắt Đầu Hành Trình, Bệnh Viện, Công Viên Thành Phố, Sân Bay

Thẻ sự kiện mang chất Việt: nhận lì xì, được điểm 10 bà thưởng tiền, kẹt xe, đi ăn cưới.

## 3. Luật chơi

Mức tiền theo tỉ lệ của Business Tour ($1.000 = 1 tr). Vốn đầu ván 2000 tr. Giá đất tăng dần theo chiều đi, từ 80 tr (Đất Mũi) đến 530 tr (TP. HCM); nhà ga giá cố định 250 tr. Mọi mức tiền nằm ở `RULES` trong `src/game/game.js` và `src/data/board.js`.

### Cách thắng

1. Có mọi thành phố trên một cạnh bàn cờ (không tính nhà ga): thắng ngay.
2. Đủ 3 bộ màu bất kỳ: thắng ngay.
3. Trọn bộ 4 nhà ga: thắng ngay.
4. Là người (hoặc đội) cuối cùng còn tiền.
5. Hết số vòng đã chọn: ai nhiều tài sản nhất thì thắng.

Khi ai đó chỉ còn thiếu một ô để thắng ngay, game báo cho mọi người.

### Mua và xây

- Dừng ở thành phố trống: chỉ mua đất, hoặc mua kèm nhà tranh, nhà ngói. Từ vòng 2 của riêng mình (đã qua Bắt Đầu một lần) thì mua kèm thẳng nhà phố được. Không cần đủ bộ màu.
- Khách sạn: phải có nhà phố, rồi qua Bắt Đầu và quay lại. Thành phố vừa mua lại hoặc đổi được cũng phải đi thêm một vòng mới lên khách sạn. Muốn nâng cấp phải quay lại đúng thành phố đó (đi bộ hoặc bay tới).
- Tiền thuê theo giá đất: đất trống 10%, nhà tranh 30%, nhà ngói 60%, nhà phố 120%, khách sạn 275% (cạnh cuối từ 1100 tr).
- Tiền hiện thành cọc xu cạnh bàn cờ phía mỗi người: 1 đồng = 10 tr, 1 cọc = 20 đồng, đầu ván có 10 cọc. Mất tiền thì xu rời cọc vào giữa bàn cờ, nhận tiền thì ngược lại; xu tới nơi mới sang lượt sau.
- Hai bộ bài Cơ Hội, Khí Vận nằm hai bên chùa Một Cột; vào ô nào thì lá trên cùng của bộ đó bay ra và lật lên.
- Các hệ số nhân chồng nhau: đủ bộ màu ×2, lễ hội ×2 đến ×5, mùa du lịch ×2.
- Nhà ga: thuê 50, 100, 200 tr khi có 1, 2, 3 ga. Không xây, không bị mua lại.
- Mua lại: sau khi trả tiền thuê, được mua thành phố đó với giá gấp 2 lần tiền đất và nhà. Khách sạn không bị mua lại.
- Thiếu tiền: bán lại đất cho ngân hàng với đúng giá gốc (đất và nhà). Chọn ô muốn bán ngay trên bàn cờ, mỗi ô ghi sẵn tiền nhận được. Bán hết vẫn không đủ thì nghỉ chơi, tiền gom được đưa chủ nợ, đất trống trở lại.

### 4 góc

| Góc | Tên | Chức năng |
|---|---|---|
| 1 | Bắt Đầu Hành Trình | Đi qua hoặc dừng: +300 tr |
| 2 | Bệnh Viện | Đã đi qua thì lùi lại, chưa qua thì tiến lên, không nhận 300 tr. Đầu lượt sau: trả 70 tr, dùng bảo hiểm, hoặc tung số đôi để ra (đi số ô đó rồi được tung tiếp). Tối đa 3 lượt, lượt thứ 3 trả 70 tr rồi đi tiếp |
| 3 | Công Viên Thành Phố | +30 tr và mở lễ hội tại một thành phố của mình: thuê ×2. Mở lại đúng chỗ cũ thì ×3, ×4, ×5 |
| 4 | Sân Bay | Hết lượt. Lượt sau trả 150 tr để bay đến ô bất kỳ, luôn bay theo chiều tiến lên và qua ô bắt đầu vẫn nhận 300 tr, hoặc tung xúc xắc như thường |

Bệnh Viện luôn có lối ra rẻ: không đủ 70 tr ở lượt cuối thì có bao nhiêu trả bấy nhiêu.

### Thẻ

- **Giữ lại:** Thẻ Ông Bụt (miễn tiền thuê), Phiếu Giảm Giá (nửa tiền thuê hoặc nửa giá mua lại), Bảo Hiểm Y Tế (ra viện miễn phí).
- **Dùng ngay:** gió thổi giảm 1 cấp nhà, đổi thành phố, mất điện, mùa du lịch, đến một ô nhất định.
- Khí Vận chủ yếu là thẻ tiền: lì xì, điểm 10, đi ăn cưới.

### Khác

- Vào trận thì bốc thăm ngẫu nhiên người đi đầu, rồi đi lần lượt theo ghế.
- Tung đôi được đi thêm, 3 lần đôi liên tiếp thì vào bệnh viện.
- 2 đấu 2: Nón Lá và Trâu gặp Xích Lô và Tô Phở. Đồng đội không trả tiền thuê cho nhau và xây giúp được. Ba cách thắng ngay tính theo từng người, một người đạt là cả đội thắng.
- Đã bỏ so với luật cũ: đấu giá, trao đổi, gửi đất ngân hàng, biệt thự.

## 4. Cấu trúc code

```
src/
  data/    ô đất, giá, thẻ sự kiện
  game/    luật chơi và AI, không phụ thuộc phần 3D
  scene/   bàn cờ, quân cờ, nhà, xúc xắc, camera (Three.js)
  ui/      bảng tiền, thẻ đất, hộp thoại (HTML/CSS)
```

- Luật chơi tách khỏi phần 3D để dễ kiểm thử và dễ làm online sau này.
- Kết quả xúc xắc được random trước, animation xoay về đúng mặt. Không cần thư viện vật lý.

## 5. Các giai đoạn

### Giai đoạn 1: Bàn cờ 3D
- [x] Tạo dự án Three.js + Vite
- [x] Dựng bàn cờ 32 ô, ánh sáng, camera cố định
- [x] Bấm vào ô hiện thẻ lớn
- **Xong khi:** đọc rõ tên 32 ô trên điện thoại ngang

### Giai đoạn 2: Xúc xắc và quân cờ
- [x] 4 quân cờ
- [x] Animation tung xúc xắc
- [x] Animation quân cờ nhảy từng ô
- **Xong khi:** quân nhảy đúng số ô

### Giai đoạn 3: Luật chơi chính
- [x] Lượt chơi, tung đôi, tiền qua ô Bắt Đầu Hành Trình
- [x] Mua đất, tiền thuê, thuế
- [x] Thẻ Cơ Hội, Khí Vận
- [x] Bệnh Viện, Công Viên, Sân Bay
- [x] Hết tiền nghỉ chơi, thắng thua
- **Xong khi:** chơi trọn ván 2-4 người chung máy

### Giai đoạn 4: Luật mới
- [x] Mua kèm nhà, khách sạn, mua lại
- [x] Ba cách thắng ngay, báo khi có người sắp thắng
- [x] Lễ hội, bay ở lượt sau, bệnh viện tối đa 3 lượt, thuế theo %
- [x] Thẻ giữ lại và thẻ hành động
- [x] Chế độ 2 đấu 2
- [x] Chọn độ dài ván: 30, 40, 50 vòng hoặc đến khi có người thắng
- **Xong khi:** chơi được hết ván theo luật mới

### Giai đoạn 5: AI
- [x] AI quyết định mua, xây, mua lại, chọn ô, dùng thẻ, chặn người sắp thắng
- **Xong khi:** đấu với máy được hết ván

### Giai đoạn 6: Hoàn thiện
- [x] Âm thanh, hiệu ứng (có nút tắt nhạc và tắt tiếng riêng)
- [x] Vào lại ván đang chơi: máy chủ giữ phòng 10 phút khi mọi người đều thoát, màn hình chính có nút vào lại
- [ ] Tối ưu hiệu năng
- **Xong khi:** chạy mượt trên Intel Iris Xe

### Giai đoạn 7: Đồng hồ, tạm dừng, chơi online
- [x] Mỗi lượt 30 giây suy nghĩ (không tính lúc quân đang đi), tung đôi thì có thêm 30 giây. Hết giờ: chưa tung thì đứng yên, đang chọn thì coi như không chọn
- [x] Thời gian còn lại là đường sáng chạy quanh bảng tên, ngắn dần, 10 giây cuối chuyển đỏ (trong hộp thoại có thêm số giây); máy cũng có đường này nhưng không bị giới hạn giờ; nút tạm dừng riêng; chuyển sang ứng dụng khác thì tự dừng
- [x] Chơi online 2-4 người: phòng có mã 6 số và link mời, ghế để trống, chủ phòng tự thêm hoặc bỏ máy; không còn chơi chung một máy; nhân vật 3D đứng trong 4 ô, bấm mũi tên để đổi (`src/scene/stage.js`)
- [x] Nút toàn màn hình (Android, iPad, máy tính); iPhone thì hiện cách thêm game ra màn hình chính (`src/fullscreen.js`, `public/`)
- [x] Mất mạng thì vào lại đúng chỗ, máy chơi giúp trong lúc vắng; chủ phòng mới tạm dừng được
- **Xong khi:** hai điện thoại ở hai nơi chơi hết một ván

**Cách chạy online:** máy chủ (`server/`) giữ phòng trong bộ nhớ và chạy luật trong `src/game/`, trình duyệt chỉ hiện hình và gửi lựa chọn. Trên Render phải là **Web Service**, không phải Static Site. Máy chủ khởi động lại thì các phòng đang chơi mất.

## 6. Lưu ý

- **Trẻ em:** lời văn vui vẻ, dễ hiểu, không có cờ bạc hay giam giữ. Người thua hiện "Hết tiền, nghỉ chơi" kèm lời động viên, không dùng chữ "phá sản".
- **Bản quyền:** không dùng tên, logo hay hình ảnh của Monopoly.
- **Tiền trong game:** tự thiết kế, không mô phỏng tiền thật.
- **Rủi ro lớn nhất:** chữ tiếng Việt trên ô nhỏ, khó đọc. Xử lý ngay ở giai đoạn 1.
- **Âm thanh:** tạo bằng code trong `src/audio/synth.js`, nốt chính trong khoảng 140-900 Hz. Tránh dưới 100 Hz, 2-5 kHz, 5-10 kHz và trên 15 kHz; không dùng tiếng cọ xát, còi báo, tiếng máy, tiếng nhai hay tiếng khóc.
- **Hiệu năng:** hạn chế bóng đổ và hiệu ứng nặng vì máy dùng GPU tích hợp.
