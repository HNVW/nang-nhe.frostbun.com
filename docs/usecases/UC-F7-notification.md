# UC-F7 — Nhắc nhở

| | |
|---|---|
| **Chức năng** | F7 · Ưu tiên **Should** (Q33) |
| **Actor** | User đã đăng nhập |
| **Màn hình** | S7 Settings · Notification |
| **Entities** | `NOTIFICATION_SETTING`, `NOTIFICATION_LOG`, `PUSH_SUBSCRIPTION`, `EVENT` |
| **Story** | US-7.1, US-7.2 |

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
4. Hai công tắc riêng cho push từ người ấy, bật mặc định và lưu ngay khi gạt (không cần bấm Lưu):
   - *"Thông báo khi người ấy thả cảm xúc"* → `react_enabled`
   - *"Thông báo khi người ấy ghi log"* → `log_enabled`
5. Bấm **"Lưu"** → cập nhật `NOTIFICATION_SETTING` cho phần khung giờ.
6. Nếu lần đầu bật → xin quyền notification của trình duyệt (chỉ hỏi 1 lần).

**Luồng thay thế**

- **A1 — User từ chối quyền notification:** vẫn lưu setting nhưng hiển thị *"Bạn chưa cấp quyền thông báo"* + hướng dẫn mở cài đặt trình duyệt.
- **A2 — iOS chưa add-to-home-screen:** hiển thị hướng dẫn "Thêm vào màn hình chính để nhận nhắc" (Web Push yêu cầu).
- **A3 — Tắt hoàn toàn:** không nhắc theo khung giờ nữa; push reaction (UC-F4-03) và push log (UC-F7-04) vẫn chạy theo công tắc riêng của chúng.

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

## UC-F7-04 — Báo khi người ấy ghi log

| | |
|---|---|
| **Actor** | Partner của người vừa ghi log |
| **Tiền điều kiện** | `log_enabled` bật; người ấy vừa tạo log **shared** |
| **Hậu điều kiện** | Partner nhận push, hoặc log được giữ cho digest 08:00 |
| **BR** | BR-13 |

**Luồng chính**

1. Người ấy tạo log với `visibility = shared`.
2. Hệ thống bỏ qua nếu người nhận đã tắt `log_enabled`, hoặc log là `private`.
3. Trong 08:00–22:00 → gửi mỗi log một push, không giới hạn số lần trong ngày:
   - Tiêu đề: *"Nặng Nhẹ"*
   - Nội dung: *"<tên người ấy> vừa ghi một log mới"*
4. Ngoài 22:00–08:00 → giữ lại; digest 08:00 gộp cả reaction và log bị giữ thành **một** push.
5. User chạm notification → mở S2, cuộn tới item đó.
6. Analytics `notification_sent(slot=log)` / `notification_clicked`.

**Luồng thay thế**

- **A1 — Log `private`:** không báo; người ấy cũng không thấy log đó trong timeline chung.
- **A2 — Người ghi offline rồi đồng bộ:** push chỉ gửi khi Worker nhận được log, không gửi lại cho log đã có `clientId`.
- **A3 — Cùng nội dung đến nhiều lần:** double-tap 3 giây và retry `clientId` bị chặn trước bước push (BR-11).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Người nhận chưa cấp quyền notification | Không gửi; prompt xin quyền nằm trong Settings |
| E2 | Chưa có thiết bị nào đăng ký | Không gửi; giữ dòng chờ để digest thử lại khi có thiết bị |
| E3 | Push service lỗi | Giữ dòng chờ, thử lại ở digest kế tiếp |
| E4 | Endpoint trả 404/410 | Xoá subscription đó, không thử lại |

**NFR:** push ≤ 3s từ lúc Worker nhận log; không lộ `note` hay loại log trong payload.

**AC:** US-7.2.

---

## Ghi chú triển khai

- Web Push cần **VAPID key**; lưu subscription theo user + thiết bị.
- iOS: chỉ hoạt động khi đã **Add to Home Screen** (16.4+). Phải có hướng dẫn trong Settings.
- Nội dung không chứa chi tiết sức khoẻ.
- Push reaction và log không gửi ngoài 22:00–08:00; phần bị giữ gộp vào **một** digest 08:00 hôm sau.
- Nếu chưa làm F7, `NOTIFICATION_SETTING` vẫn nên có trong schema để không phải migrate sau.
