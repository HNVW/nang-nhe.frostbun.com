# UC-F3 — Dòng thời gian (Timeline)

| | |
|---|---|
| **Chức năng** | F3 · Ưu tiên **Must** |
| **Actor** | User `PAIRED` (đầy đủ), `SOLO` (chỉ log của mình) |
| **Màn hình** | S2 Nhà |
| **Entities** | `EVENT`, `REACTION`, `USER` |
| **Story** | US-3.1 |

**Mục tiêu:** cho cả 2 thấy hoạt động của nhau theo thời gian thực — đây là "sợi dây" khiến việc log có ý nghĩa xã hội.

---

## UC-F3-01 — Xem timeline chung (realtime)

| | |
|---|---|
| **Actor** | User `PAIRED` |
| **Tiền điều kiện** | Couple `active` |
| **Hậu điều kiện** | Hiển thị danh sách Event shared của cả 2 + Event private của mình |
| **BR** | BR-05 |

**Luồng chính**

1. User mở tab **Nhà**.
2. Hệ thống tải trang đầu (20 item gần nhất), sắp xếp `logged_at DESC`.
3. Mỗi item hiển thị:
   - Avatar + tên người log (hoặc "Bạn").
   - Icon loại (Đại/Tiểu).
   - Giờ `HH:mm`.
   - Tóm tắt chi tiết nếu có (ví dụ "Bristol 4").
   - Reaction hiện có (emoji + số người).
   - Badge 🔒 nếu là private của mình.
4. Nhóm theo ngày: **Hôm nay / Hôm qua / dd/MM**.
5. Hệ thống subscribe realtime:
   - Có Event mới → chèn lên đầu (có animation nhẹ).
   - Có Event bị xoá/ẩn → remove khỏi danh sách.
6. Cuộn xuống → lazy load 20 item tiếp.

**Luồng thay thế**

- **A1 — `SOLO`:** chỉ thấy Event của mình; header hiện CTA mời partner (1 lần, không lặp).
- **A2 — Kéo để làm mới:** tải lại trang đầu, giữ vị trí cuộn nếu có thể.
- **A3 — Partner vừa log khi tôi đang mở:** item xuất hiện ≤ 3s, không cần refresh.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Mất mạng | Hiện dữ liệu cache + banner "Đang ngoại tuyến" |
| E2 | Tải lỗi | Hiện "Không tải được" + nút Thử lại |
| E3 | Couple vừa unpair | Dừng realtime, tải lại chỉ log của mình |
| E4 | Event của partner chuyển private | Item biến mất khỏi timeline tôi |

**Truy vấn:** xem `04` §4 — bắt buộc lọc `couple.status='active'` và `visibility='shared' OR user_id=me`.

**NFR:** trang đầu ≤ 1s; realtime ≤ 3s; không tải toàn bộ lịch sử.

**AC:** US-3.1.

---

## UC-F3-02 — Lọc "Chỉ của tôi"

| | |
|---|---|
| **Actor** | User đã đăng nhập |
| **Tiền điều kiện** | Đang ở S2 |
| **Hậu điều kiện** | Timeline chỉ hiển thị Event của mình (gồm private) |

**Luồng chính**

1. User bật chip lọc **"Chỉ của tôi"**.
2. Hệ thống lọc client/server theo `user_id = me`, bỏ điều kiện visibility.
3. Hiển thị badge "N log" và giữ nguyên nhóm theo ngày.
4. Tắt chip → quay lại timeline chung.

**Luồng thay thế**

- **A1 — `SOLO`:** chip này mặc định bật và không tắt được (vì không có gì khác).

**Ngoại lệ:** không có.

**AC:** US-3.1 (scenario lọc).

---

## UC-F3-03 — Xem chi tiết một log

| | |
|---|---|
| **Actor** | Chủ sở hữu hoặc partner (nếu shared) |
| **Tiền điều kiện** | Event tồn tại và user có quyền xem |
| **Hậu điều kiện** | Không thay đổi dữ liệu |

**Luồng chính**

1. User chạm vào một item trên timeline.
2. Hệ thống mở S4 dạng **read-only**:
   - Loại, giờ log (không sửa được).
   - Chi tiết (nếu có): Bristol, màu, gấp, đau, note.
   - Reaction của cả 2.
3. Nếu là **Event của mình** → hiện nút **Sửa**, **Xoá**.
4. Nếu là **Event của partner** → không có nút Sửa/Xoá (BR-05).

**Luồng thay thế**

- **A1 — Event private của mình:** hiện badge 🔒 và dòng "Chỉ mình bạn thấy".
- **A2 — Event đã bị xoá trong lúc mở:** đóng màn hình + toast "Log đã bị xoá".

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Không có quyền (đã unpair) | 403 → về S2 |
| E2 | Event không tồn tại | 404 → về S2 |

**AC:** US-3.1, US-2.3 (quyền).

---

## Ghi chú triển khai

- Realtime dùng subscription theo `couple_id`; khi unpair phải **huỷ subscription** ngay.
- Không hiển thị `note` của partner trong notification (chỉ trong app).
- Phân trang theo cursor `logged_at`, không dùng offset (tránh nhảy khi có item mới).
- Empty state: *"Chưa có gì ở đây. Bắt đầu bằng lần đầu tiên?"* + nút log.
