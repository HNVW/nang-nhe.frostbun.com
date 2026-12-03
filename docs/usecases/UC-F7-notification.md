# UC-F7 — Nhắc nhở

| | |
|---|---|
| **Chức năng** | F7 · Ưu tiên **Should** (Q33) |
| **Actor** | User đã đăng nhập |
| **Màn hình** | S7 Settings · Notification |
| **Entities** | `NOTIFICATION_SETTING`, `EVENT` |
| **Story** | US-7.1 |

**Mục tiêu:** tạo thói quen log hằng ngày — vì hiện trạng là "không theo dõi gì", nhắc nhở là đòn bẩy quan trọng.

> **Vì sao Should:** nếu chưa kịp làm, core vẫn đủ giá trị. Nhưng nên làm ngay sau S3 vì thiếu nó, M1 (≥ 5 ngày/tuần) rất khó đạt.

---

## UC-F7-01 — Cấu hình nhắc nhở

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | `NOTIFICATION_SETTING` được lưu |
| **BR** | BR-08 |

**Luồng chính**

1. User vào **Settings → Nhắc nhở**.
2. Hiển thị mặc định:
   - Bật/tắt: **Bật**
   - Khung giờ: **08:00 – 22:00**
   - Tần suất: **3 giờ/lần**
   - Tối đa: **5 lần/ngày**
3. User có thể đổi khung giờ, tần suất (2/3/4 giờ), tắt/bật.
4. Bấm **"Lưu"** → cập nhật `NOTIFICATION_SETTING`.
5. Nếu lần đầu bật → xin quyền notification của trình duyệt (chỉ hỏi 1 lần).

**Luồng thay thế**

- **A1 — User từ chối quyền notification:** vẫn lưu setting nhưng hiển thị *"Bạn chưa cấp quyền thông báo"* + hướng dẫn mở cài đặt trình duyệt.
- **A2 — iOS chưa add-to-home-screen:** hiển thị hướng dẫn "Thêm vào màn hình chính để nhận nhắc" (Web Push yêu cầu).
- **A3 — Tắt hoàn toàn:** không gửi bất kỳ nhắc nào (trừ reaction — UC-F4-03 theo cấu hình riêng).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Khung giờ không hợp lệ (start ≥ end) | Chặn lưu, báo lỗi |
| E2 | Tần suất khiến vượt max/ngày | Tự điều chỉnh max theo khung giờ |

**AC:** US-7.1 (một phần).

---

## UC-F7-02 — Gửi nhắc theo khung giờ

| | |
|---|---|
| **Actor** | Hệ thống (cron/push) |
| **Trigger** | Các mốc 08, 11, 14, 17, 20 (giờ VN) |
| **Hậu điều kiện** | Tối đa 1 thông báo/lần nếu thoả điều kiện |
| **BR** | BR-08 |

**Luồng chính**

1. Đến mốc nhắc, hệ thống duyệt các user có setting bật.
2. Với mỗi user, áp dụng **decision table**:

| Trong khung? | Setting bật? | Đã log trong 3h? | Hành động |
|---|---|---|---|
| Không | — | — | Bỏ qua |
| Có | Không | — | Bỏ qua |
| Có | Có | Có | Bỏ qua |
| Có | Có | Không | **Gửi** |

3. Nội dung push (ví dụ):
   - *"Hôm nay chưa thấy gì. Người ấy đang chờ đấy."*
   - *"Nặng Nhẹ gọi. Bạn quên gì không?"*
4. Đếm số lần đã gửi trong ngày, không vượt `max_per_day`.
5. Analytics `notification_sent(slot)`.

**Luồng thay thế**

- **A1 — User vừa log trong 3h:** bỏ qua lần nhắc, không dồn sang lần sau.
- **A2 — Đã đủ 5 lần/ngày:** dừng.
- **A3 — Couple đã đủ streak hôm nay:** vẫn nhắc (không ảnh hưởng streak, chỉ nhắc log).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Push service lỗi | Retry 1 lần; ghi log lỗi |
| E2 | Token push hết hạn | Xoá subscription, không retry |
| E3 | User đang mở app | Ưu tiên in-app banner, không push |

**NFR:** gửi đúng múi giờ; không gửi ngoài khung; tôn trọng `max_per_day`.

**AC:** US-7.1.

---

## UC-F7-03 — Tắt nhắc / thu hồi quyền

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã bật nhắc trước đó |
| **Hậu điều kiện** | Không còn nhận nhắc |

**Luồng chính**

1. User tắt toggle trong Settings.
2. Hệ thống set `enabled=false`.
3. Các lần nhắc kế tiếp bị bỏ qua.

**Luồng thay thế**

- **A1 — User thu hồi quyền ở trình duyệt:** app phát hiện khi gửi thất bại → hiển thị trạng thái "Quyền thông báo đã bị tắt".
- **A2 — User xoá app khỏi home screen (iOS):** subscription mất; app không tự bật lại.

**Ngoại lệ:** không có.

**AC:** US-7.1.

---

## Ghi chú triển khai

- Web Push cần **VAPID key**; lưu subscription theo user + thiết bị.
- iOS: chỉ hoạt động khi đã **Add to Home Screen** (16.4+). Phải có hướng dẫn trong Settings.
- Nội dung không chứa chi tiết sức khoẻ.
- Không nhắc reaction ngoài 22h–08h.
- Nếu chưa làm F7, `NOTIFICATION_SETTING` vẫn nên có trong schema để không phải migrate sau.
