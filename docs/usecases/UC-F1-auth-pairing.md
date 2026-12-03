# UC-F1 — Đăng nhập & Ghép đôi

| | |
|---|---|
| **Chức năng** | F1 · Ưu tiên **Must** |
| **Actor** | Khách (chưa đăng nhập), User SOLO, User PAIRED |
| **Màn hình** | S0 Login · S1 Onboarding · Consent |
| **Entities** | `USER`, `INVITE`, `COUPLE`, `COUPLE_MEMBER` |
| **Story** | US-1.1, US-1.2, US-1.3 |

**Mục tiêu:** đưa một người từ "chưa biết app" → "đã ghép đôi với partner" trong **≤ 2 phút**, không cần hướng dẫn.

**Trạng thái người dùng:** `ANON` → `SOLO` → `INVITED` → `PAIRED` (xem `02` §3).

---

## UC-F1-01 — Đăng nhập bằng Google

| | |
|---|---|
| **Actor** | Khách |
| **Tiền điều kiện** | Có tài khoản Google |
| **Hậu điều kiện** | Có phiên đăng nhập; User tồn tại; đã ghi nhận consent (lần đầu) |
| **BR** | — |

**Luồng chính**

1. Khách mở app → thấy S0 (logo "Nặng Nhẹ", tagline, nút **"Tiếp tục với Google"**).
2. Khách bấm nút → app mở OAuth Google.
3. Khách chọn tài khoản, đồng ý scope `email`, `profile`.
4. Hệ thống nhận `sub`, `email`, `name`, `picture`.
5. Hệ thống tìm User theo `auth_provider_id`:
   - **Chưa có** → tạo User mới, trạng thái `SOLO`.
   - **Đã có** → đăng nhập.
6. **Nếu là lần đầu** (chưa từng consent) → hiển thị màn hình **Consent** (xem UC-F8-00).
7. Sau consent → điều hướng:
   - `SOLO` → S1 Onboarding.
   - `PAIRED` → S2 Nhà.
   - `INVITED` → S1 (trạng thái chờ).

**Luồng thay thế**

- **A1 — Người dùng đóng cửa sổ Google:** quay lại S0, không tạo User, không báo lỗi.
- **A2 — Đã có phiên hợp lệ:** mở app vào thẳng đích, không hiện S0.
- **A3 — Mở link mời khi chưa đăng nhập:** sau khi đăng nhập, tự động chuyển sang UC-F1-03.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Google trả lỗi / mất mạng | S0 hiện "Không đăng nhập được. Thử lại?" + nút |
| E2 | Tài khoản đã bị xoá (deleted_at) | Từ chối, thông báo "Tài khoản đã xoá" |
| E3 | Token hết hạn giữa phiên | Refresh im lặng; nếu thất bại → đăng xuất về S0 |

**Dữ liệu tạo/cập nhật:** `USER(auth_provider_id, email, display_name, avatar_url, created_at)`, `USER.consent_at`.

**NFR:** redirect OAuth → S2 ≤ 5s; không lưu access token vào localStorage dạng thô.

**AC:** US-1.1.

---

## UC-F1-02 — Tạo và gửi lời mời ghép đôi

| | |
|---|---|
| **Actor** | User `SOLO` |
| **Tiền điều kiện** | Đã đăng nhập, chưa thuộc couple `active` |
| **Hậu điều kiện** | `INVITE(pending)` được tạo; User → `INVITED` |
| **BR** | BR-07 |

**Luồng chính**

1. User ở S1 bấm **"Mời người ấy"**.
2. Hệ thống kiểm tra: chưa có invite `pending` → tạo `INVITE` với `token` ngẫu nhiên, `expires_at = now + 7 ngày`.
3. Hệ thống hiển thị:
   - Link mời dạng `https://nangnhe.app/i/<token>`.
   - Nút **"Sao chép"**, nút **"Chia sẻ"** (dùng share sheet hệ điều hành).
4. User gửi link qua Zalo/Messenger.
5. Hệ thống ghi analytics `invite_created`.

**Luồng thay thế**

- **A1 — Đã có invite pending:** hiển thị link cũ + nút "Gửi lại" (không tạo trùng).
- **A2 — Gửi lại:** huỷ invite cũ (`cancelled`) → tạo invite mới, reset hạn 7 ngày.
- **A3 — User bấm "Dùng một mình trước":** giữ `SOLO`, vào S2, không tạo invite.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | User đã `PAIRED` | Không hiện nút mời; nếu gọi API → 409 |
| E2 | Tạo token thất bại | Thử lại 1 lần, sau đó báo lỗi |

**Dữ liệu:** `INVITE(id, from_user_id, token, status=pending, created_at, expires_at)`.

**NFR:** link mời phải mở được trên trình duyệt thường (không cần cài app trước).

**AC:** US-1.2.

---

## UC-F1-03 — Chấp nhận lời mời

| | |
|---|---|
| **Actor** | Người mở link mời (có thể `ANON` hoặc `SOLO`) |
| **Tiền điều kiện** | Invite `pending`, chưa hết hạn, người mời chưa `PAIRED` |
| **Hậu điều kiện** | `COUPLE(active)` gồm 2 người; cả 2 → `PAIRED`; invite → `accepted` |
| **BR** | BR-06, BR-07 |

**Luồng chính**

1. Người nhận mở link → hệ thống đọc `token`.
2. **Nếu chưa đăng nhập** → chuyển qua đăng nhập (UC-F1-01), giữ `token` trong state.
3. Hệ thống kiểm tra invite hợp lệ (pending, chưa hết hạn, người mời chưa paired, không phải chính mình).
4. Hiển thị xác nhận: *"Ghép đôi với **<tên người mời>**?"* + nút **"Đồng ý"** / **"Để sau"**.
5. Người nhận bấm **"Đồng ý"**.
6. Hệ thống trong **1 transaction**:
   - Tạo `COUPLE(active, paired_at=now)`.
   - Thêm 2 `COUPLE_MEMBER`.
   - `INVITE.status = accepted`, `accepted_by_user_id`.
7. Cả 2 nhận trạng thái `PAIRED`; hiển thị "Đã ghép đôi 🎉".
8. Cả 2 chuyển vào S2 Nhà.

**Luồng thay thế**

- **A1 — Người nhận đã `SOLO` và có log cũ:** log cũ **không** xuất hiện trên timeline chung (BR-07); chỉ log từ sau khi pair.
- **A2 — Bấm "Để sau":** không pair; invite giữ `pending` đến khi hết hạn.
- **A3 — Hai người cùng mời nhau:** khi một bên accept → tạo 1 couple; invite ngược lại tự `cancelled`.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Invite hết hạn | "Lời mời đã hết hạn" + CTA "Nhờ gửi lại" |
| E2 | Invite đã dùng | "Lời mời đã được sử dụng" |
| E3 | Tự mời chính mình | Chặn, báo rõ |
| E4 | Người mời đã paired với người khác | "Người này đã ghép đôi" |
| E5 | Người nhận đã paired | "Bạn đang ghép đôi với người khác" + gợi ý unpair (không tự huỷ) |
| E6 | Mất mạng khi accept | Không tạo couple dở dang; cho thử lại (idempotent theo token) |

**Dữ liệu:** `COUPLE`, `COUPLE_MEMBER`, `INVITE`.

**NFR:** accept ≤ 2s; transaction đảm bảo không có couple 1 người.

**AC:** US-1.3.

---

## UC-F1-04 — Huỷ / hết hạn lời mời

| | |
|---|---|
| **Actor** | User `INVITED` |
| **Tiền điều kiện** | Có invite `pending` |
| **Hậu điều kiện** | Invite `cancelled`/`expired`; User về `SOLO` |

**Luồng chính**

1. User vào S1, thấy trạng thái "Đang chờ người ấy".
2. Chọn **"Huỷ lời mời"** → xác nhận.
3. Hệ thống set `INVITE.status = cancelled`, User → `SOLO`.
4. Link cũ mở ra sẽ báo "Lời mời không còn hiệu lực".

**Luồng thay thế**

- **A1 — Hết hạn tự động:** cron/kiểm tra lazy set `expired`; UI hiện "Đã hết hạn" + nút tạo mới.
- **A2 — Người nhận mở link đã huỷ:** báo không hợp lệ, gợi ý liên hệ người mời.

**Ngoại lệ:** không có.

**AC:** US-1.2 (scenario hết hạn), US-1.3 (E1).

---

## Ghi chú triển khai

- `token` phải đủ dài (≥ 128-bit), không đoán được.
- Invite là **một lần**; accept xong không dùng lại được.
- Không cho phép 1 user thuộc 2 couple `active` (partial unique index).
- Toàn bộ luồng phải chạy được khi người nhận **chưa cài app** (mở bằng browser).
