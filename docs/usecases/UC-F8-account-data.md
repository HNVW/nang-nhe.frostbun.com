# UC-F8 — Tài khoản & Dữ liệu

| | |
|---|---|
| **Chức năng** | F8 · Ưu tiên **Must** |
| **Actor** | User đã đăng nhập |
| **Màn hình** | Consent · S7 Settings |
| **Entities** | `USER`, `COUPLE`, `EVENT`, `REACTION`, `NOTIFICATION_SETTING` |
| **Story** | US-8.1, US-8.2 |

**Mục tiêu:** đảm bảo người dùng kiểm soát được dữ liệu sức khoẻ của mình — yêu cầu tối thiểu của NĐ 13/2023 và cũng là điều kiện để sản phẩm đáng tin.

> **Thứ tự triển khai:** UC-F8-00 (consent) phải có **trước khi cho người ngoài dùng**. Các UC còn lại có thể làm song song từ sớm, không để cuối.

---

## UC-F8-00 — Consent lần đầu & disclaimer

| | |
|---|---|
| **Actor** | User đăng nhập lần đầu |
| **Tiền điều kiện** | `USER.consent_at IS NULL` |
| **Hậu điều kiện** | `consent_at`, `consent_version` được lưu |

**Luồng chính**

1. Sau lần đăng nhập đầu tiên, hệ thống chặn ở màn hình **Consent** (không cho vào app).
2. Nội dung ngắn gọn, dễ hiểu:
   - App lưu **dữ liệu sức khoẻ** (loại, thời điểm, chi tiết tuỳ chọn).
   - Dữ liệu chỉ chia sẻ giữa 2 người trong couple; không bán, không quảng cáo.
   - Có thể xoá dữ liệu/tài khoản bất cứ lúc nào.
   - **Không phải tư vấn y tế** — app không chẩn đoán.
3. Checkbox **"Tôi đã đọc và đồng ý"** + nút **"Tiếp tục"**.
4. Hệ thống lưu `consent_at`, `consent_version`.
5. Điều hướng sang Onboarding (UC-F1-02).

**Luồng thay thế**

- **A1 — Không đồng ý:** hiển thị "Bạn cần đồng ý để dùng app" + nút Đăng xuất. Không tạo dữ liệu.
- **A2 — Chính sách thay đổi (version mới):** yêu cầu consent lại trước khi dùng tiếp.
- **A3 — Disclaimer trong Settings:** luôn có mục "Về dữ liệu & y tế" đọc lại bất cứ lúc nào.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Mất mạng khi lưu consent | Chặn tiến, cho thử lại |
| E2 | Người dùng đã consent version cũ | Hiện lại consent, không xoá dữ liệu |

**NFR:** consent không được dài quá 1 màn hình; ngôn ngữ đơn giản, không thuật ngữ pháp lý nặng.

**AC:** liên quan `08` §6, `10` §5.2.

---

## UC-F8-01 — Xem và sửa hồ sơ

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | `display_name` cập nhật |

**Luồng chính**

1. User vào tab **Tôi** → thấy tên, avatar (từ Google), email (read-only).
2. Bấm **"Sửa tên"** → nhập tên hiển thị (2–30 ký tự).
3. Lưu → cập nhật `USER.display_name`.
4. Partner thấy tên mới ở lần tải timeline tiếp theo (và trong push sau đó).

**Luồng thay thế**

- **A1 — Tên trống / quá dài:** chặn, báo lỗi.
- **A2 — Đổi avatar:** MVP **không** hỗ trợ (dùng avatar Google).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Tên chứa ký tự lạ | Sanitize, giữ Unicode tiếng Việt |

**AC:** liên quan `01` §4, D1.

---

## UC-F8-02 — Huỷ ghép đôi (unpair)

| | |
|---|---|
| **Actor** | User `PAIRED` |
| **Tiền điều kiện** | Couple `active` |
| **Hậu điều kiện** | Couple `unpaired`; cả 2 về `SOLO`; mất quyền xem nhau |
| **BR** | BR-06 |

**Luồng chính**

1. User vào **Settings → Huỷ ghép đôi**.
2. Hệ thống hiển thị hậu quả rõ ràng:
   - Mất quyền xem log của nhau **ngay**.
   - Mỗi người giữ log của mình.
   - Streak chung về 0.
   - Reaction giữa 2 người bị xoá.
3. User xác nhận bước 1 → xác nhận bước 2 (gõ "HUỶ" hoặc bấm giữ).
4. Hệ thống:
   - `COUPLE.status = unpaired`, `unpaired_at = now()`.
   - Xoá `REACTION` giữa 2 người.
   - Huỷ realtime subscription của cả 2.
5. Cả 2 chuyển về trạng thái `SOLO`.

**Luồng thay thế**

- **A1 — Cả 2 unpair cùng lúc:** thao tác thứ 2 **idempotent**, không lỗi.
- **A2 — Pair lại sau đó:** tạo couple mới; log cũ **không** xuất hiện trên timeline chung.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Mất mạng giữa chừng | Không để trạng thái nửa vời; retry idempotent |
| E2 | User cố tình unpair để tránh bị xem | Hợp lệ — đây là quyền của user |

**Điều không hứa được:** thu hồi những gì partner đã thấy/screenshot. Phải ghi trong consent.

**AC:** US-8.1.

---

## UC-F8-03 — Xoá toàn bộ log

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | Mọi `EVENT` của user bị soft-delete; reaction cascade; streak reset |

**Luồng chính**

1. User vào **Settings → Dữ liệu → Xoá toàn bộ log**.
2. Cảnh báo: *"Toàn bộ log của bạn sẽ bị xoá vĩnh viễn. Không hoàn tác được."*
3. User xác nhận (gõ "XOÁ" hoặc bấm giữ 2 giây).
4. Hệ thống soft-delete tất cả Event của user; xoá reaction liên quan.
5. Streak reset (BR-03).
6. Tài khoản vẫn dùng được; user có thể log lại từ đầu.

**Luồng thay thế**

- **A1 — Chỉ xoá log của mình, không ảnh hưởng partner:** đúng — partner giữ log của họ.
- **A2 — Partner đang xem timeline:** item của user biến mất ≤ 3s.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Xoá khi offline | Chặn (yêu cầu online) để tránh trạng thái không nhất quán |
| E2 | Xoá xong nhưng muốn khôi phục | Không hỗ trợ; purge cứng sau 30 ngày |

**AC:** US-8.2 (xoá toàn bộ log).

---

## UC-F8-04 — Xoá tài khoản

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | Tài khoản bị vô hiệu hoá; dữ liệu purge sau 30 ngày; không đăng nhập lại được |

**Luồng chính**

1. User vào **Settings → Xoá tài khoản**.
2. Cảnh báo 2 lớp + yêu cầu gõ **"XOÁ"**.
3. Hệ thống:
   - `USER.deleted_at = now()`; thu hồi phiên.
   - Nếu đang `PAIRED`: couple → `unpaired`; partner mất quyền xem ngay.
   - Vô hiệu hoá đăng nhập bằng `auth_provider_id` đó.
   - Lên lịch purge cứng sau **30 ngày** (D2).
4. User bị đăng xuất về S0.

**Luồng thay thế**

- **A1 — User đăng nhập lại trong 30 ngày:** từ chối, thông báo "Tài khoản đã xoá".
- **A2 — Partner đang mở app:** realtime thông báo mất kết nối; về SOLO.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Purge lỗi | Retry; log cảnh báo cho admin |
| E2 | Yêu cầu pháp lý giữ dữ liệu | Ngoài phạm vi MVP |

**AC:** US-8.2 (xoá tài khoản).

---

## UC-F8-05 — Yêu cầu xuất dữ liệu (thủ công)

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | Yêu cầu được ghi nhận; dữ liệu gửi qua email trong 7 ngày làm việc |

> **Quyết định Q32:** **không** làm export tự phục vụ trong MVP. Đây là quy trình thủ công — cần ghi rõ trong Privacy để tránh hiểu nhầm.

**Luồng chính**

1. User vào **Settings → Dữ liệu → Yêu cầu xuất dữ liệu**.
2. Hiển thị giải thích: *"Chúng tôi sẽ gửi dữ liệu của bạn qua email trong vòng 7 ngày làm việc."*
3. User bấm **"Gửi yêu cầu"**.
4. Hệ thống tạo bản ghi yêu cầu (bảng `DATA_REQUEST` hoặc đơn giản là gửi email tới admin).
5. PO/Admin xuất dữ liệu từ DB (CSV/JSON) và gửi email.
6. Đánh dấu hoàn tất.

**Luồng thay thế**

- **A1 — User muốn xoá thay vì xuất:** dùng UC-F8-03/04.
- **A2 — Yêu cầu trùng:** gộp, không tạo nhiều.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Quá 7 ngày chưa xử lý | Cảnh báo nội bộ; đây là cam kết công khai |
| E2 | Không xác minh được danh tính | Yêu cầu đăng nhập lại trước khi gửi |

**NFR (quy trình):** dữ liệu xuất chỉ chứa Event của chính user; **không** chứa dữ liệu partner.

**AC:** liên quan `08` §6, O2.

---

## UC-F8-06 — Đăng xuất

| | |
|---|---|
| **Actor** | User |
| **Tiền điều kiện** | Đã đăng nhập |
| **Hậu điều kiện** | Phiên bị huỷ trên thiết bị hiện tại |

**Luồng chính**

1. User bấm **"Đăng xuất"**.
2. Hệ thống xoá token/phiên local, huỷ realtime subscription.
3. Về S0.

**Luồng thay thế**

- **A1 — Đăng xuất khi có log chưa đồng bộ:** cảnh báo "Còn log chưa gửi" + cho đồng bộ trước.

**Ngoại lệ:** không có.

**AC:** `08` §5 (phiên đăng nhập).

---

## Ghi chú triển khai

- Consent & disclaimer là **điều kiện release**, không phải nice-to-have.
- Không có export tự phục vụ → phải nói rõ trong Privacy; cân nhắc thêm ở v1.1.
- Mọi thao tác xoá phải **idempotent** và có audit log tối thiểu.
- Purge 30 ngày cần job riêng; đảm bảo không xoá nhầm dữ liệu đang hoạt động.
