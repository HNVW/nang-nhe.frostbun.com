# UC-F4 — Reaction

| | |
|---|---|
| **Chức năng** | F4 · Ưu tiên **Must** |
| **Actor** | User `PAIRED` |
| **Màn hình** | S2 (long-press / chạm emoji trên item) |
| **Entities** | `REACTION`, `EVENT` |
| **Story** | US-4.1 |

**Mục tiêu:** tạo tương tác nhẹ, vui, tức thời — đây là **động lực quay lại** chính (cùng với streak).

**Bộ emoji cố định:** `👍 😂 😱 💩 🔥 ❤️ 🙈 🚀`

---

## UC-F4-01 — Thả reaction lên log của partner

| | |
|---|---|
| **Actor** | Partner của chủ sở hữu Event |
| **Tiền điều kiện** | Event `shared`, user đang `PAIRED` |
| **Hậu điều kiện** | `REACTION` được tạo; chủ Event nhận push |
| **BR** | BR-05 |

**Luồng chính**

1. User chạm/nhấn giữ một item trên timeline.
2. Hệ thống hiện thanh 8 emoji.
3. User chọn 1 emoji (ví dụ 💩).
4. Hệ thống tạo `REACTION(event_id, user_id, emoji)`.
5. Item cập nhật ngay (optimistic): hiện emoji + tên người thả.
6. Chủ Event nhận **push ngay** (UC-F4-03).
7. Analytics `reaction_added(emoji)`.

**Luồng thay thế**

- **A1 — React lên log của chính mình:** cho phép, nhưng **không** gửi push cho mình; hiển thị bình thường.
- **A2 — Đang offline:** lưu queue, áp dụng local, đồng bộ sau.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Event đã bị xoá | 404, item biến mất |
| E2 | Event private của partner | Không thể xảy ra (không thấy) |
| E3 | Đã có reaction khác trên cùng Event | **Thay thế** (xem UC-F4-02) |
| E4 | Spam > 10 reaction/phút | Rate limit, bỏ qua im lặng |

**Dữ liệu:** `REACTION(id, event_id, user_id, emoji, created_at)`; unique `(event_id, user_id)`.

**NFR:** phản hồi UI ≤ 200ms; push ≤ 3s.

**AC:** US-4.1.

---

## UC-F4-02 — Đổi / xoá reaction

| | |
|---|---|
| **Actor** | Người đã thả reaction |
| **Tiền điều kiện** | Đã có reaction trên Event |
| **Hậu điều kiện** | Reaction được thay hoặc xoá |

**Luồng chính — đổi**

1. User mở thanh emoji trên Event đã react.
2. Chọn emoji khác.
3. Hệ thống **cập nhật** `emoji` (không cộng dồn — mỗi người 1 reaction/Event).
4. Chủ Event **không** nhận push mới (tránh spam).

**Luồng chính — xoá**

1. User chọn lại đúng emoji đang có (hoặc bấm "Bỏ reaction").
2. Hệ thống xoá `REACTION`.
3. Item cập nhật, không còn emoji của user đó.

**Luồng thay thế**

- **A1 — Chủ Event xoá log:** reaction cascade bị xoá (BR-03).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Reaction đã bị xoá (do log bị xoá) | 404, đóng thanh emoji |

**AC:** US-4.1 (đổi/xoá).

---

## UC-F4-03 — Nhận thông báo reaction

| | |
|---|---|
| **Actor** | Chủ sở hữu Event |
| **Tiền điều kiện** | `react_enabled` bật; partner vừa thả reaction **mới** |
| **Hậu điều kiện** | Chủ log nhận push, hoặc reaction được giữ cho digest 08:00 |
| **BR** | BR-13 |

**Luồng chính**

1. Partner thả emoji lên một log `shared`.
2. Chỉ reaction **mới** mới báo: thay emoji khác hoặc bỏ reaction thì im lặng (UC-F4-02).
3. Hệ thống kiểm tra `react_enabled` của chủ log; tắt → không làm gì.
4. Trong 08:00–22:00 → gửi push (không giới hạn số lần trong ngày):
   - Tiêu đề: *"Nặng Nhẹ"*
   - Nội dung: *"<tên partner> vừa thả 💩 vào log của bạn"*
5. Ngoài 22:00–08:00 → ghi một dòng chờ, gộp vào digest 08:00 hôm sau.
6. User chạm notification → mở S2, cuộn tới item liên quan.
7. Analytics `notification_sent(slot=reaction)` / `notification_clicked`.

**Luồng thay thế**

- **A1 — Rất nhiều reaction trong ngày:** vẫn buzz từng cái; chỉ spam > 10 reaction/phút bị chặn ở route.
- **A2 — User đang mở app:** timeline tự làm mới sau 3 giây, push vẫn gửi nhưng người dùng đã thấy trước.
- **A3 — User tắt `react_enabled`:** không gửi và không giữ lại gì.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Người dùng chưa cấp quyền notification | Không gửi; hiện prompt xin quyền 1 lần trong Settings |
| E2 | Thiết bị iOS chưa add-to-home-screen | Không có Web Push; không có kênh thay thế ở MVP |
| E3 | Push service lỗi | Giữ dòng chờ, thử lại ở digest kế tiếp |
| E4 | Endpoint trả 404/410 | Xoá subscription đó, không thử lại |

**NFR:** không gửi push ngoài 22:00–08:00 cho reaction; phần bị giữ không được mất.

**AC:** US-4.1, US-7.1 (một phần).

---

## Ghi chú triển khai

- Unique index `(event_id, user_id)` đảm bảo mỗi người 1 reaction/Event.
- Emoji lưu dạng text; validate thuộc whitelist 8 giá trị.
- Không cho reaction vào Event đã soft-delete.
- Push payload **không** chứa nội dung note hay chi tiết sức khoẻ.
- Không loại push nào có hạn mức/ngày; bảng `NOTIFICATION_LOG` chỉ ghi lần nào đã gửi, lần nào còn giữ.
