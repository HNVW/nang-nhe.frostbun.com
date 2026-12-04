# UC-F6 — Recap & Share

| | |
|---|---|
| **Chức năng** | F6 · Ưu tiên **Must** |
| **Actor** | User `PAIRED` |
| **Màn hình** | S6 Recap · S8 Share sheet |
| **Entities** | `STREAK_SNAPSHOT`, `WEEKLY_RECAP`, `EVENT`, `REACTION` |
| **Story** | US-6.1, US-6.2 |

**Mục tiêu:** biến dữ liệu tuần thành **khoảnh khắc tự hào/hài** và tạo **kênh lan toả duy nhất** (M3) — vì sản phẩm chỉ có 2 người dùng, "có người xin dùng" chỉ đến từ card share.

---

## UC-F6-01 — Xem recap tuần

| | |
|---|---|
| **Actor** | User `PAIRED` |
| **Tiền điều kiện** | Tuần đang xem có log (tuần hiện tại: từ thứ 2 đến hôm nay) |
| **Hậu điều kiện** | Không thay đổi dữ liệu |
| **BR** | BR-12 |

**Luồng chính**

1. User mở tab **Recap**.
2. Hệ thống lấy **tuần hiện tại** (T2–CN, UTC+7), cộng dồn từ thứ 2 đến hết hôm nay; các tuần đã kết thúc vẫn xem lại được bằng nút ← / →.
   - Nếu chưa có `WEEKLY_RECAP` → tính từ `STREAK_SNAPSHOT` + `EVENT` + `REACTION`.
3. Hiển thị:
   - **Số ngày cả 2 cùng log** / số ngày đã trôi qua (tuần đã kết thúc thì / 7).
   - **So sánh** số lần giữa 2 người (nếu bật — UC-F6-03).
   - **1 câu nhận xét vui** chọn từ bộ template.
   - Nút **"Chia sẻ"**.
4. Analytics `recap_viewed`.

**Luồng thay thế**

- **A1 — < 3 ngày dữ liệu trong tuần đã kết thúc:** hiển thị *"Tuần này hơi ít dữ liệu để khoe."*; **không** tạo card.
- **A1b — Tuần chưa kết thúc, < 3 ngày:** vẫn hiện số đang cộng dồn, nút chia sẻ thay bằng dòng *"Cần N ngày nữa có log để mở khoá card."*
- **A2 — `SOLO`:** tab **khoá** + CTA ghép đôi (Q36).
- **A3 — Chọn tuần khác:** nút ← / → đi qua từng tuần từ tuần ghép đôi đến tuần hiện tại; không xem được tuần sau tuần hiện tại.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Couple unpair | Không xem được recap cũ; dữ liệu vẫn giữ để đối soát |
| E2 | Cron recap lỗi | Tính lazy khi user mở tab |

**Dữ liệu:** `WEEKLY_RECAP(payload jsonb)`.

**AC:** US-6.1.

---

## UC-F6-02 — Tạo và chia sẻ card ẩn danh

| | |
|---|---|
| **Actor** | User `PAIRED` |
| **Tiền điều kiện** | Recap hợp lệ (≥ 3 ngày) |
| **Hậu điều kiện** | Ảnh PNG được tạo; có thể share ra ngoài |
| **BR** | BR-09 |

**Luồng chính**

1. User bấm **"Chia sẻ"** ở S6.
2. Hệ thống render card **phía client** (canvas/SVG → PNG), gồm:

| Được phép | Không được phép |
|---|---|
| "Bạn" / "Người ấy" | Tên thật, avatar, email, ID |
| Tỉ số tương đối (thanh bar %) | Số lần tuyệt đối |
| Số ngày cùng log | Giờ log, đại/tiểu, Bristol, màu, note |
| Câu đùa | Link truy cập dữ liệu |

3. Hiển thị preview S8 + nút **"Lưu ảnh"**, **"Chia sẻ"**.
4. User chọn → mở share sheet hệ điều hành (Web Share API) hoặc tải file.
5. Analytics `recap_shared(channel)`.

**Luồng thay thế**

- **A1 — Trình duyệt không hỗ trợ Web Share:** fallback tải file PNG.
- **A2 — User chụp màn hình recap:** ngoài tầm kiểm soát; chấp nhận (đã ghi trong consent).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Render ảnh lỗi | Fallback card dạng text + nút copy |
| E2 | Thiếu font tiếng Việt | Nhúng font vào bundle, không phụ thuộc hệ thống |

**NFR:** render ≤ 1s; ảnh ≤ 2MB; tỉ lệ 1080×1350 (dọc, phù hợp story).

**AC:** US-6.2.

---

## UC-F6-03 — Tắt so sánh trong recap

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đang `PAIRED` |
| **Hậu điều kiện** | Recap không hiển thị so sánh 2 người |
| **BR** | BR-09 |

**Luồng chính**

1. User vào **Settings → Recap**.
2. Bật **"Không so sánh"**.
3. Từ lần xem recap tiếp theo: bỏ phần so sánh, chỉ giữ **số ngày cùng log + câu đùa**.
4. Card share cũng không chứa so sánh.
5. Analytics `recap_compare_disabled`.

**Luồng thay thế**

- **A1 — Bật lại:** phần so sánh hiện lại.
- **A2 — Chỉ 1 người muốn tắt:** áp dụng cho **người xem** (mỗi người tự chọn), không ảnh hưởng recap của partner.

**Ngoại lệ:** không có.

**Lý do:** so sánh có thể gây áp lực/cạnh tranh tiêu cực (O6). Đây là van an toàn, không phải feature chính.

**AC:** US-6.1 (biến thể).

---

## Ghi chú triển khai

- Câu đùa: **template tĩnh**, chọn theo seed = `couple_id + week_start` để 2 người thấy cùng câu.
- Không dùng AI/LLM (cost = 0, tránh nội dung sai).
- Recap chỉ tồn tại trong phạm vi couple; **không** có endpoint public.
- Card phải render đúng tiếng Việt có dấu trên iOS.
- Nếu user tắt so sánh, card vẫn phải "đẹp" — thiết kế layout không phụ thuộc phần so sánh.
