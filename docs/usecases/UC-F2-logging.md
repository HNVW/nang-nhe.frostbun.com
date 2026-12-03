# UC-F2 — Ghi nhận (Log)

| | |
|---|---|
| **Chức năng** | F2 · Ưu tiên **Must** |
| **Actor** | User `PAIRED` hoặc `SOLO` |
| **Màn hình** | S2 Nhà · S3 Quick Log sheet · S4 Chi tiết/Sửa |
| **Entities** | `EVENT` |
| **Story** | US-2.1, US-2.2, US-2.3, US-2.4 |

**Mục tiêu:** ghi nhận một lần đi đại/tiểu trong **≤ 5 giây, ≤ 3 tap**, đồng thời vẫn tạo ra **bản ghi có cấu trúc** cho sức khoẻ.

**Nguyên tắc:** *humor là lớp UI, data là lớp schema* (`01` §4). Log nhanh luôn tạo Event hợp lệ; mọi field sức khoẻ là tuỳ chọn.

---

## UC-F2-01 — Log nhanh 1 tap (shared)

| | |
|---|---|
| **Actor** | User đã đăng nhập |
| **Tiền điều kiện** | Đang ở S2 (hoặc widget) |
| **Hậu điều kiện** | `EVENT` mới, `visibility=shared`, hiển thị trên timeline của cả 2 (nếu PAIRED) |
| **BR** | BR-01, BR-02, BR-04, BR-11 |

**Luồng chính**

1. User ở S2 thấy 2 nút lớn: **Đại** và **Tiểu**.
2. User bấm **"Đại"**.
3. Hệ thống tạo ngay `EVENT`:
   - `type = stool`
   - `logged_at = now()` (UTC)
   - `visibility = shared`
   - `couple_id = couple hiện tại` (hoặc `null` nếu `SOLO`)
4. UI phản hồi tức thì (optimistic): nút rung/nhấp nháy, item mới chèn lên đầu timeline, toast ngắn *"Đã ghi. Vinh quang."*
5. Nếu `PAIRED`: partner nhận realtime event ≤ 3s.
6. Analytics `log_created(type=stool, has_detail=false, visibility=shared)`.

**Luồng thay thế**

- **A1 — Bấm "Tiểu":** tương tự với `type=urine`.
- **A2 — Muốn thêm chi tiết:** sau bước 4, user mở item → UC-F2-02.
- **A3 — Đang `SOLO`:** vẫn tạo event `couple_id=null`; chỉ mình thấy; không có streak (BR-07).
- **A4 — Mất mạng:** lưu vào local queue (IndexedDB), hiện badge "chưa đồng bộ"; tự đẩy khi online.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Double-tap trong 3 giây, cùng type | Bỏ qua lần 2, không tạo event |
| E2 | Đồng hồ thiết bị nhanh hơn server > 5 phút | Clamp `logged_at = now()` server, không báo lỗi |
| E3 | API lỗi 5xx | Giữ item ở trạng thái "chờ gửi", retry exponential |

**Dữ liệu:** `EVENT(id, user_id, couple_id, type, logged_at, visibility=shared, ...)`.

**NFR:** tạo → hiện trên UI ≤ 300ms (optimistic); partner nhận ≤ 3s; log không được mất khi tắt app đột ngột.

**AC:** US-2.1.

---

## UC-F2-02 — Thêm / sửa chi tiết

| | |
|---|---|
| **Actor** | Chủ sở hữu Event |
| **Tiền điều kiện** | Event tồn tại, chưa bị xoá, thuộc về user |
| **Hậu điều kiện** | Event cập nhật; partner thấy thay đổi nếu `shared` |
| **BR** | BR-05 |

**Luồng chính**

1. User mở một Event (của mình) → S4.
2. Bấm **"Thêm chi tiết"** / **"Sửa"**.
3. Hệ thống hiển thị form, field nào **tuỳ chọn** thì để trống được:

| Field | Điều kiện hiển thị | Giá trị |
|---|---|---|
| Bristol | chỉ khi `type=stool` | 1–7 |
| Màu | luôn | Bộ màu theo `type` (`03` §3) |
| Mức độ gấp | luôn | 1–3 |
| Đau | luôn | Có/Không |
| Ghi chú | luôn | ≤ 200 ký tự |
| Riêng tư | luôn | Toggle (→ UC-F2-03) |

4. User chọn giá trị → bấm **"Lưu"**.
5. Hệ thống validate + cập nhật; hiển thị lại S4 với dữ liệu mới.
6. Analytics `log_edited(field_count)`.

**Luồng thay thế**

- **A1 — Đổi từ Đại sang Tiểu:** **không cho phép**. Nếu nhập sai loại → xoá và log lại (BR-05).
- **A2 — Xoá trắng một field:** cho phép, field về `null`.
- **A3 — Note quá 200 ký tự:** chặn nhập, hiện đếm ký tự.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Gửi `bristol_type` cho `type=urine` | 422, không lưu |
| E2 | Sửa Event của partner | 403; UI không hiện nút |
| E3 | Event đã bị xoá | 404, đóng màn hình |

**Dữ liệu:** `EVENT.bristol_type/color/urgency/pain/note/visibility`.

**AC:** US-2.2, US-2.3 (sửa).

---

## UC-F2-03 — Ẩn log (private)

| | |
|---|---|
| **Actor** | Chủ sở hữu Event |
| **Tiền điều kiện** | Event tồn tại |
| **Hậu điều kiện** | `visibility=private`; partner không thấy; **không** tính streak |
| **BR** | BR-04 |

**Luồng chính**

1. Trong S3/S4, user bật **"Chỉ mình tôi thấy"**.
2. Hệ thống hiển thị cảnh báo ngay dưới toggle:
   *"Riêng tư thì không tính streak nhé."*
3. User xác nhận → Event `visibility=private`.
4. Timeline của partner: item biến mất (nếu đang mở, realtime remove).
5. Nếu chưa snapshot hôm nay → streak ngày đó tính lại (có thể không tăng).

**Luồng thay thế**

- **A1 — Bật lại shared:** partner thấy lại; tính vào streak nếu chưa snapshot.
- **A2 — Log mới tạo với private ngay từ đầu:** checklist ở S3 trước khi lưu.

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Partner đang xem item lúc bị ẩn | Item biến mất trong ≤ 3s; không báo lý do |
| E2 | User đổi private → shared khi đã snapshot | Không hồi tố streak ngày cũ |

**Ghi chú:** không thể thu hồi những gì partner đã thấy/screenshot — phải nói rõ trong consent.

**AC:** US-2.4.

---

## UC-F2-04 — Xoá log

| | |
|---|---|
| **Actor** | Chủ sở hữu Event |
| **Tiền điều kiện** | Event tồn tại, thuộc về user |
| **Hậu điều kiện** | Event soft-deleted; biến mất khỏi mọi timeline; reaction cascade |
| **BR** | BR-03, BR-05 |

**Luồng chính**

1. User mở S4 → bấm **"Xoá"**.
2. Dialog xác nhận nêu rõ: *"Xoá log này? Nếu đây là log duy nhất hôm nay, streak có thể không tăng."*
3. User xác nhận.
4. Hệ thống set `deleted_at=now()`, xoá reaction liên quan (cascade).
5. Item biến mất khỏi timeline của cả 2 trong ≤ 1s.
6. Analytics `log_deleted`.

**Luồng thay thế**

- **A1 — Xoá khi offline:** đánh dấu pending-delete, áp dụng local, đồng bộ sau.
- **A2 — Xoá nhiều log:** dùng "Xoá toàn bộ log" (UC-F8-03).

**Ngoại lệ**

| Mã | Tình huống | Xử lý |
|---|---|---|
| E1 | Xoá log của partner | 403 |
| E2 | Xoá log đã snapshot (ngày cũ) | Được phép; streak đã chốt **không** đổi |

**Dữ liệu:** `EVENT.deleted_at`; `REACTION` cascade.

**AC:** US-2.3 (xoá).

---

## Ghi chú triển khai

- `logged_at` **không cho chỉnh** (Q17) → không có UI chọn giờ, không nhận param từ client.
- Không có type `both` (Q27) → UI chỉ 2 nút.
- Debounce 3 giây ở **client và server** (BR-11).
- `note` phải sanitize (chỉ text, không HTML).
