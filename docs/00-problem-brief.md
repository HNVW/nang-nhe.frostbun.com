# 00 — Problem Brief

| | |
|---|---|
| **Sản phẩm** | **Nặng Nhẹ** |
| **Phiên bản** | v1.0 |
| **Người chịu trách nhiệm** | PO: bạn · BA: bạn |
| **Trạng thái** | Đã chốt (Vòng 7) |
| **Cập nhật** | 2026-12-02 |

---

## 1. Bài toán (Problem Statement Canvas)

| Thành phần | Nội dung |
|---|---|
| **Vấn đề** | Cặp đôi không có nơi nào vừa **ghi lại** chất lượng đi đại/tiểu tiện vừa **chia sẻ & đùa** với nhau về nó. Việc theo dõi sức khoẻ liên quan trở nên quá "y tế", còn việc đùa nhau trên chat thì **không lưu lại được gì**. |
| **Ai bị ảnh hưởng** | 2 người trong một cặp đôi (MVP), cùng sống/ở gần nhau, có thói quen nhắn tin đùa. |
| **Hiện trạng** | Phần lớn **không theo dõi gì**. Đôi khi **nhắn tin đùa** qua Zalo/Messenger. |
| **Tác động** | (a) Không có dữ liệu để nhận ra bất thường (táo bón, mất nước, thay đổi kéo dài). (b) Mất đi "chuyện riêng" đã tạo ra niềm vui quan hệ. |
| **Lý tưởng** | Log mất ≤ 5 giây, cả 2 thấy được hoạt động của nhau, có phản ứng và chuỗi ngày — và dữ liệu vẫn đủ tốt để nhìn ra xu hướng. |
| **Không làm thì sao?** | Không có gì xấu xảy ra ngay — đây là **painkiller yếu, vitamin mạnh**. Đây là rủi ro lớn nhất của dự án (xem §6). |

---

## 2. Vì sao app thắng được hiện trạng?

Hiện trạng là **sự kết hợp khó nhất**: vừa "không theo dõi gì" (quán tính), vừa "đã đùa trên Zalo" (đã đủ vui). App phải thắng cả hai. Chỉ thắng nếu làm được **việc Zalo không làm được**:

| Zalo làm được | App phải làm được |
|---|---|
| Nhắn tin đùa tức thời | Tất cả những thứ đó, cộng thêm ↓ |
| Không lưu, không tổng hợp | **Lưu lại** và dựng **timeline chung** |
| Không có cơ chế quay lại | **Streak** + **recap tuần** tạo lý do mở lại |
| Không có dữ liệu sức khoẻ | **Dữ liệu có cấu trúc** để thấy xu hướng |

> **Job-to-be-done:** *"Khi tôi vừa đi vệ sinh xong, tôi muốn ghi lại và khoe/trêu người yêu ngay, để vừa vui vừa có dữ liệu cho bản thân về sau — mà không phải mở app sức khoẻ nghiêm túc."*

---

## 3. Hai vòng giá trị (theo quyết định PO: **không tách được**)

| Vòng | Vai trò | Không được hy sinh |
|---|---|---|
| **Quan hệ** (humor, reaction, streak) | Động lực để mở app & log | Không biến app thành bảng biểu y tế |
| **Sức khoẻ** (dữ liệu có cấu trúc) | Lý do ở lại lâu dài | Không để humor làm hỏng chất lượng dữ liệu |

**Nguyên tắc kiến trúc rút ra:** *humor là lớp UI, data là lớp schema.* Hai lớp không trộn vào nhau — nghĩa là:
- Log nhanh 1 tap (lớp humor) **luôn** tạo ra một bản ghi hợp lệ ở lớp schema.
- Chi tiết sức khoẻ là **tuỳ chọn**, không chặn luồng log.

---

## 4. Giả thuyết cần kiểm chứng

| # | Giả thuyết | Cách kiểm |
|---|---|---|
| H1 | Cặp đôi sẽ log ≥ 5 ngày/tuần nếu log ≤ 5 giây | Đo tần suất log/tuần trong 2 tuần |
| H2 | Humor đủ mạnh để tạo streak ≥ 14 ngày | Đo streak dài nhất |
| H3 | Recap tuần đủ hay để người ngoài xin dùng | Đo số lượt share / số người hỏi link |

---

## 5. Ranh giới vĩnh viễn (Constitution — chốt ở Vòng 1)

App **TUYỆT ĐỐI KHÔNG**:

1. **Chẩn đoán bệnh** — chỉ ghi nhận + rule đơn giản + disclaimer.
2. **Đùa về máu / đau / dấu hiệu nguy hiểm** — humor bị cấm ở các màn hình này.
3. **Chia sẻ dữ liệu cho người thứ 3** — dữ liệu chỉ tồn tại giữa 2 người trong couple.
4. **Ảnh / media nhạy cảm** — không chụp, không upload.
5. **Quảng cáo** — không monetize bằng ads.

> Hệ quả cần giải quyết ở Vòng 2: mục tiêu "có người xin dùng" **chỉ có thể** đến từ **recap card chia sẻ ra ngoài** — mà recap card phải **không chứa dữ liệu thật/định danh** để không vi phạm điều 3.

---

## 6. Rủi ro đã nhận diện

| Rủi ro | Mức | Ghi chú |
|---|---|---|
| **Vitamin, không phải painkiller** | 🔴 | Người dùng không "đau" nếu thiếu app → cần novelty + streak + recap để tạo vòng lặp |
| **Bias vì PO = user duy nhất** | 🔴 | Chỉ mình + partner dùng → app có thể tối ưu cho đúng 2 người này. Chấp nhận, nhưng phải ghi rõ "chưa generalize" |
| **Novelty decay** | 🔴 | Đùa 1–2 tuần rồi bỏ — đo bằng D7/D14 của cả cặp |
| **Dữ liệu sức khoẻ nhạy cảm** | 🟠 | NĐ 13/2023/NĐ-CP: cần consent, mặc định riêng tư, có xoá/export |
| **"Không tách được" 2 giá trị** | 🟠 | Rủi ro thiết kế: mỗi feature mới phải trả lời "nó phục vụ humor hay data?" — nếu không, scope phình |

---

## 7. Đã chốt (chi tiết ở `02`, `07`)

| Vấn đề | Kết quả |
|---|---|
| Actor | Đúng 2 role đối xứng, không có người xem trong hệ thống |
| Quyền xem | Partner xem toàn bộ log `shared` realtime |
| Unpair | Tách dữ liệu, mỗi người giữ log của mình |
| Partner không dùng | Có SOLO mode (không reaction, không streak chung) |
| Quyền xoá | Chỉ xoá log của mình; xoá tài khoản/xoá toàn bộ log có trong Settings |
