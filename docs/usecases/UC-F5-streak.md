# UC-F5 — Streak

| | |
|---|---|
| **Chức năng** | F5 · Ưu tiên **Must** |
| **Actor** | User `PAIRED` |
| **Màn hình** | S5 Streak · header S2 |
| **Entities** | `STREAK_SNAPSHOT`, `EVENT` |
| **Story** | US-5.1, US-5.2 |

**Mục tiêu:** tạo "thắng nhỏ" hằng ngày để cả 2 quay lại — đo bằng M2 (streak ≥ 14 ngày).

**Định nghĩa:** streak = số ngày liên tiếp **cả 2 cùng có ≥ 1 log shared** (BR-02).

---

## UC-F5-01 — Xem streak

| | |
|---|---|
| **Actor** | User `PAIRED` |
| **Tiền điều kiện** | Couple `active` |
| **Hậu điều kiện** | Không thay đổi dữ liệu |

**Luồng chính**

1. User mở tab **Streak** (hoặc xem header S2).
2. Hệ thống hiển thị:
   - **Số streak hiện tại** (lớn, kèm 🔥).
   - Trạng thái hôm nay:
     - Cả 2 đã log → *"Hôm nay đã đủ. +1 rồi!"*
     - Chỉ mình đã log → *"Chờ người ấy"* (D3).
     - Chưa ai log → *"Hôm nay chưa có ai"*.
   - 7 chấm ngày gần nhất (đầy/trống).
   - 1 dòng giải thích rule.
3. Nếu có snapshot hôm qua → hiển thị số đã chốt.

**Luồng thay thế**

- **A1 — `SOLO`:** tab hiện **khoá** + CTA "Ghép đôi để bắt đầu streak" (Q36).
- **A2 — Couple mới pair:** hiển thị 0 + *"Bắt đầu từ hôm nay"*.
- **A3 — Chưa từng có log:** empty state + CTA log.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Không tải được snapshot | Hiển thị số tính tạm từ Event + badge "tạm tính" |
| E2 | Vừa unpair | Về SOLO, streak không hiển thị |

**Dữ liệu đọc:** `STREAK_SNAPSHOT` + đếm Event hôm nay.

**AC:** US-5.1.

---

## UC-F5-02 — Chốt streak cuối ngày (system)

| | |
|---|---|
| **Actor** | Hệ thống (cron) |
| **Trigger** | 23:59 giờ VN mỗi ngày |
| **Hậu điều kiện** | `STREAK_SNAPSHOT` cho mỗi couple `active` được ghi/ cập nhật |
| **BR** | BR-01, BR-02, BR-03, BR-04 |

**Luồng chính**

1. Cron chạy lúc **23:59** (hoặc 00:00 hôm sau xử lý ngày hôm trước).
2. Với mỗi couple `active`:
   a. Đếm Event của A trong ngày: `visibility='shared'`, `deleted_at IS NULL`, `type ∈ {stool, urine}`.
   b. Tương tự cho B.
   c. `streak = (a AND b) ? streak_hôm_qua + 1 : 0`.
3. Upsert `STREAK_SNAPSHOT(couple_id, local_date, a_logged, b_logged, streak_value)`.
4. Analytics `streak_snapshot`.

**Luồng thay thế**

- **A1 — Cron chạy lại (retry):** upsert theo PK `(couple_id, local_date)` → **idempotent**.
- **A2 — Couple unpair trong ngày:** không tạo snapshot mới; snapshot cũ giữ để đối soát.
- **A3 — User log lúc 23:59:30:** vẫn tính cho ngày hôm đó nếu `logged_at` thuộc ngày.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Cron lỗi | Retry 3 lần; nếu vẫn lỗi → chạy bù vào 00:05 |
| E2 | Server down qua 00:00 | Chạy bù ngày hôm trước khi khởi động lại (idempotent) |
| E3 | Múi giờ | Luôn dùng UTC+7, không phụ thuộc server timezone |

**Công thức chuẩn:** xem `07` BR-02.

**NFR:** hoàn thành ≤ 2 phút cho toàn bộ couple; không ảnh hưởng request của user.

**AC:** US-5.2.

---

## UC-F5-03 — Mất streak / reset

| | |
|---|---|
| **Actor** | Hệ thống |
| **Trigger** | Ngày không đủ điều kiện, hoặc unpair |
| **Hậu điều kiện** | Streak về 0 từ ngày kế tiếp |

**Luồng chính**

1. Snapshot ngày D có `a_logged=false` hoặc `b_logged=false`.
2. `streak_value` ngày D = 0.
3. UI ngày D+1 hiển thị *"Streak về 0. Không sao, làm lại."*
4. Streak mới bắt đầu lại từ ngày cả 2 cùng log.

**Luồng thay thế**

- **A1 — Unpair:** streak reset ngay (BR-06), không chờ snapshot.
- **A2 — Xoá log duy nhất trong ngày trước 23:59:** snapshot cuối ngày phản ánh trạng thái sau xoá (BR-03).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | User than phiền mất streak do log trễ | Không hồi tố; đây là đánh đổi của Q12/Q17 |

**AC:** US-5.1 (mất streak), US-5.2 (xoá sau snapshot).

---

## Ghi chú triển khai

- `local_date` là `date` theo UTC+7, **không** phải timestamp.
- Không có streak cá nhân trong MVP (Q36).
- Hiển thị "chờ người ấy" là **bắt buộc** — nếu không, user tưởng streak đã tăng.
- Snapshot cũ không xoá khi unpair → phục vụ đối soát/analytics.
