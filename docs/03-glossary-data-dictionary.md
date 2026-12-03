# 03 — Glossary & Data Dictionary

| | |
|---|---|
| **Phiên bản** | v0.1 |
| **Trạng thái** | Vòng 3 đã chốt (còn 2 điểm mở) |
| **Cập nhật** | 2026-12-02 |
| **Dùng cho** | `04-domain-model`, `06-user-stories-ac`, `07-business-rules` |

---

## 1. Glossary (ngôn ngữ chung — dev & PO phải dùng đúng từ này)

| Thuật ngữ | Định nghĩa | KHÔNG dùng |
|---|---|---|
| **Couple** | Cặp 2 user đã pair, chia sẻ dữ liệu | "nhóm", "team" |
| **Log / Event** | Một bản ghi hành vi đi đại/tiểu | "record", "entry" (trong UI) |
| **Type** | Loại hành vi: `stool` (đại) hoặc `urine` (tiểu) | "poop", "pee" trong code |
| **Logged At** | Thời điểm người dùng bấm log. **Không cho chỉnh** (Q17) ⇒ dùng luôn làm mốc tính streak | "occurredAt" |
| **Bristol Type** | Thang 1–7 mô tả hình dạng phân (chuẩn BSFS). **Chỉ áp dụng cho `stool`** | — |
| **Color** | Màu. **Bộ giá trị khác nhau theo Type** (xem §3) | — |
| **Streak** | Số ngày liên tiếp **cả 2 cùng có ≥1 log hợp lệ**. Chốt theo **snapshot cuối ngày** | "chuỗi" |
| **Snapshot** | Bản ghi trạng thái streak của một ngày, chốt lúc 23:59 giờ địa phương | — |
| **Recap** | Tổng kết tuần; có bản **card share** đã ẩn danh | — |
| **Red flag** | Dấu hiệu cần nhắc người dùng đi khám. **Không phải chẩn đoán** | "cảnh báo bệnh" |
| **Solo** | User đã đăng ký nhưng chưa pair | — |

---

## 2. Data Dictionary — `Event`

| Field | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `id` | UUID | ✅ | |
| `couple_id` | UUID | ✅ | Null nếu user đang SOLO? → xem §5 |
| `user_id` | UUID | ✅ | Chủ sở hữu bản ghi |
| `type` | enum `stool` \| `urine` | ✅ | **Q11** |
| `logged_at` | timestamp | ✅ | **Q11 + Q17** — thời điểm bấm log, **không cho chỉnh**. Đây là field duy nhất dùng để tính streak |
| `bristol_type` | int 1–7 | ❌ | Chỉ hợp lệ khi `type = stool` |
| `color` | enum (theo type) | ❌ | Xem §3 |
| `urgency` | int 1–3 | ❌ | 1 = bình thường, 3 = gấp |
| `pain` | bool / int | ❌ | Tuỳ chọn |
| `note` | text (≤ 200) | ❌ | |
| `visibility` | enum `shared` \| `private` | ✅ | **Mặc định `shared`** (Q7) — cần xác nhận ở Vòng 4 |
| `deleted_at` | timestamp | ❌ | Soft delete để giữ tính toàn vẹn snapshot |

> **Quyết định mặc định (BA đề xuất, chờ duyệt):** không có type "cả hai". Nếu xảy ra đồng thời, người dùng tạo 2 log. Lý do: giữ enum sạch, analytics không phải xử lý case đặc biệt.

---

## 3. Bộ giá trị `color` — **phụ thuộc Type** (business rule quan trọng)

| Type | Bộ màu | Nguồn tham khảo |
|---|---|---|
| `urine` | Trong suốt → vàng rất nhạt → vàng nhạt → vàng → vàng đậm → hổ phách → nâu (6–8 mức) | Bảng màu nước tiểu theo mức hydrat hoá (phổ biến, không phải công cụ y khoa) |
| `stool` | Nâu → nâu đậm → xanh → vàng → đen → đỏ | Cảnh báo: đen/đỏ là **red flag** (xem `07`) |

> ⚠️ Không dùng chung một bảng màu cho cả 2 type. UI phải đổi bộ lựa chọn theo `type`.

> **Quyết định Q18 — "chỉ ghi nhận":** MVP **không diễn giải** màu/Bristol, **không cảnh báo**, không gợi ý đi khám. Các field này chỉ để người dùng tự xem lại. ⇒ Không cần nội dung y khoa, không cần decision table red-flag, giảm rủi ro pháp lý về 0.

---

## 4. Streak — định nghĩa & mô hình

**Rule (Q13 + Q14):**

```
Với mỗi ngày D (0h–23:59 giờ VN, UTC+7 — Q16):
  a_logged = tồn tại Event(type bất kỳ, user=A, logged_at ∈ D, deleted_at IS NULL tại thời điểm chốt)
  b_logged = tương tự với user=B
  streak[D] = (a_logged AND b_logged) ? streak[D-1] + 1 : 0
```

- Chốt **snapshot lúc 23:59** giờ địa phương.
- Xoá log **hôm sau** không làm thay đổi snapshot hôm trước.
- Xoá log **trong cùng ngày, trước 23:59** → snapshot cuối ngày phản ánh trạng thái sau khi xoá (hợp lý).

**Đã chốt:**

| # | Câu hỏi | Kết quả |
|---|---|---|
| S1 | "Ngày" tính theo múi giờ nào? | ✅ **0h–23:59 giờ VN (UTC+7)**, không có cut-off đêm khuya |
| S2 | `visibility = private` có tính streak không? | ✅ **Không** (Q22) — private chỉ để riêng tư, đứng ngoài streak |
| S3 | `occurred_at` có được chỉnh không? | ✅ **Không cho chỉnh** ⇒ bỏ field `occurred_at`, chỉ còn `logged_at` |

---

## 5. Ảnh hưởng của SOLO mode lên dữ liệu

| Câu hỏi | Đề xuất BA |
|---|---|
| User SOLO có `couple_id` không? | `couple_id = NULL`; log vẫn thuộc `user_id` |
| Khi pair, log cũ có được đưa vào timeline chung không? | **Không** — chỉ log từ thời điểm pair trở đi. Tránh lộ dữ liệu cũ ngoài ý muốn |
| Unpair thì log giữ nguyên? | Có — **giữ `couple_id` cũ** để đối soát; quyền truy cập được kiểm soát bằng `couple.status = 'active'` (xem `04` §4) |

---

## 6. Câu hỏi còn mở

- [ ] Ngưỡng "log hợp lệ" — có loại trừ log quá ngắn/quá nhiều không (chống spam)? *(BR-11 đã chặn double-tap 3 giây; phần còn lại chấp nhận được ở MVP)*
