# 07 — Business Rules

| | |
|---|---|
| **Phiên bản** | v1.0 |
| **Cập nhật** | 2026-12-02 |
| **Nguyên tắc** | Rule nào dev không đọc file này mà vẫn code đúng thì rule đó chưa đủ rõ |

---

## BR-01 — Định nghĩa "ngày"

- Một ngày = **00:00:00 – 23:59:59 giờ Việt Nam (UTC+7)**.
- **Không** có cut-off đêm khuya (Q16). Log lúc 00:30 thuộc ngày mới.
- Dữ liệu lưu UTC, tính toán chuyển sang UTC+7.

---

## BR-02 — Tính streak

```
streak(D) = 0                                  nếu KHÔNG (aLogged(D) AND bLogged(D))
          = streak(D-1) + 1                    nếu có

aLogged(D) = ∃ Event(
    user_id = A,
    visibility = 'shared',        -- BR-04: private không tính
    type ∈ {stool, urine},
    deleted_at IS NULL,
    logged_at ∈ [D 00:00, D 23:59:59] UTC+7
)
```

| Tình huống | Kết quả |
|---|---|
| Cả 2 log shared hôm nay | +1 |
| Chỉ 1 người log | giữ nguyên (chưa chốt trong ngày) → cuối ngày = 0 |
| Cả 2 log nhưng 1 log private | **không** tính (+0) |
| Couple mới pair | Bắt đầu đếm từ ngày đầu tiên; không cộng dồn trước đó |
| Solo | Không có streak (không có streak cá nhân trong MVP) |

---

## BR-03 — Xoá log & ảnh hưởng streak

| Thời điểm xoá | Ảnh hưởng |
|---|---|
| Trong cùng ngày, **trước** snapshot 23:59 | Snapshot cuối ngày phản ánh trạng thái sau xoá |
| **Sau** snapshot (ngày hôm sau trở đi) | Không thay đổi streak đã chốt |
| Log bị xoá là log duy nhất của ngày, xoá trước 23:59 | Ngày đó không được tính → streak có thể không tăng |
| Log có reaction | Reaction bị xoá theo (cascade) |

> Soft delete 30 ngày để phục vụ đối soát; UI coi như đã xoá ngay.

---

## BR-04 — Private log

| Khía cạnh | Rule |
|---|---|
| Hiển thị | Chỉ chủ sở hữu thấy |
| Streak | **Không** được tính (Q22) |
| Reaction | Partner không thấy → không react được |
| Recap | Không xuất hiện trong số liệu chung |
| Chuyển shared → private | Partner mất quyền xem ngay; nếu chưa snapshot, streak tính lại |
| Chuyển private → shared | Partner thấy từ lúc chuyển; tính vào streak từ ngày có log (nếu chưa snapshot) |

> ⚠️ **UX bắt buộc:** khi người dùng chọn private, phải hiển thị rõ *"Log riêng tư không được tính vào streak"*. Nếu không, đây sẽ là nguồn thắc mắc số 1.

---

## BR-05 — Quyền trên Event

| Hành động | Chủ sở hữu | Partner |
|---|---|---|
| Xem (shared) | ✅ | ✅ |
| Xem (private) | ✅ | ❌ |
| Sửa | ✅ | ❌ |
| Xoá | ✅ | ❌ |
| React | ✅ | ✅ (nếu shared) |

Sửa được: `bristol_type`, `color`, `urgency`, `pain`, `note`, `visibility`.
**Không sửa được:** `type`, `logged_at`, `user_id`, `couple_id`.

---

## BR-06 — Unpair

Khi một người bấm unpair:

1. `COUPLE.status = unpaired`, set `unpaired_at`.
2. Cả 2 mất quyền đọc Event của nhau **ngay** (query phụ thuộc `status='active'`).
3. Mỗi người giữ Event của mình (không xoá dữ liệu sức khoẻ cá nhân).
4. Xoá toàn bộ Reaction giữa 2 người.
5. Streak reset (snapshot cũ giữ để đối soát nhưng không hiển thị).
6. Cả 2 → SOLO; có thể pair lại.

**Không hứa được:** thu hồi những gì partner đã thấy hoặc đã screenshot. Phải nói rõ ở onboarding.

---

## BR-07 — SOLO mode

| Được | Không được |
|---|---|
| Log, xem log của mình, sửa/xoá | Timeline chung |
| Reaction lên log của mình (ẩn) | Nhận reaction từ partner |
| — | Streak chung, recap chung |

- Log tạo khi SOLO có `couple_id = null` và **không** xuất hiện trên timeline chung sau khi pair.
- Hiển thị **đúng 1 CTA** mời partner; không lặp lại gây phiền.

---

## BR-08 — Nhắc nhở

**Cấu hình mặc định (Q19 + Q21):**

| Tham số | Giá trị |
|---|---|
| Khung giờ | 08:00 – 22:00 (giờ VN) |
| Tần suất | 3 giờ/lần → các mốc **08, 11, 14, 17, 20** |
| Tối đa/ngày | 5 |
| Kênh | Web Push (PWA) |

**Decision table:**

| Đang trong khung? | Đã tắt nhắc? | Đã log trong 3h qua? | Hành động |
|---|---|---|---|
| Không | — | — | Không gửi |
| Có | Có | — | Không gửi |
| Có | Không | Có | Không gửi |
| Có | Không | Không | **Gửi 1 thông báo** |

- Nội dung thông báo: ngắn, đúng tone "bựa", không nhắc tên bộ phận cơ thể theo cách thô.
- Người dùng tắt được trong Settings.

---

## BR-09 — Recap & Card share (ràng buộc riêng tư)

**Nội dung recap (Q20):**
1. Số ngày cả 2 cùng log.
2. So sánh số lần giữa 2 người.
3. 1 câu nhận xét vui.

**Card share — whitelist/blacklist:**

| ✅ Được hiển thị | ❌ Cấm hiển thị |
|---|---|
| "Bạn" / "Người ấy" | Tên thật, avatar, email, ID |
| Tỉ số tương đối (vd 3–2, thanh bar %) | Số lần tuyệt đối |
| Số ngày cùng log | Giờ log, loại đại/tiểu, Bristol, màu, ghi chú |
| Câu đùa | Link truy cập hệ thống |

- Card là **ảnh tĩnh** (PNG), không phải trang web.
- Không có endpoint public nào trả dữ liệu recap.

---

## BR-10 — Không diễn giải y tế (Q18)

- App **không** kết luận, không chẩn đoán, không cảnh báo bệnh.
- Màu / Bristol chỉ hiển thị để người dùng tự xem lại.
- Không có banner "đi khám", không có "nguy hiểm".
- Không dùng từ ngữ y khoa gây hoang mang trong copy.

---

## BR-11 — Tính hợp lệ của log

| Rule | Chi tiết |
|---|---|
| Không log tương lai | `logged_at ≤ now + 5 phút` (bù lệch giờ máy) |
| Chống double-tap | Cùng user + cùng type trong **3 giây** → bỏ qua |
| Không giới hạn số log/ngày | Nhưng UI hiển thị gộp nếu > 5 log/ngày (tuỳ chọn) |
| Note tối đa 200 ký tự | Cắt ở client + validate server |

---

## BR-12 — Sinh recap

- Tab Recap mở ở **tuần hiện tại** (T2–CN, UTC+7), cộng dồn từ thứ 2 đến hết hôm nay; số ngày chia cho số ngày đã trôi qua, chưa kết thúc thì không chốt.
- Tuần đã kết thúc đọc từ snapshot (cron **thứ 2 00:05 giờ VN** chốt tuần trước); điều kiện ≥ **3 ngày** có log, nếu không → "chưa đủ dữ liệu".
- Card share chỉ mở khi tuần đang xem có ≥ 3 ngày có log.
- Câu đùa: chọn từ bộ template có sẵn (không gọi AI — cost = 0, tránh nội dung sai).
- Recap chỉ tồn tại trong phạm vi couple, không public.

---

## BR-13 — Push từ người ấy (reaction & log)

Hai loại push gần như tức thời, cùng một bộ luật.

| Loại | Kích hoạt | Người nhận | Công tắc |
|---|---|---|---|
| Reaction | Người ấy thả emoji **mới** lên log của tôi (đổi emoji không báo lại) | Chủ log | `react_enabled` |
| Log | Người ấy tạo log **shared** | Người ấy (partner) | `log_enabled` |

**Không bao giờ gửi:** cho chính người vừa hành động, cho log `private`, hay cho người đã tắt công tắc tương ứng.

| Điều kiện | Hành động |
|---|---|
| 08:00 ≤ giờ VN < 22:00, reaction | **Gửi ngay**, không giới hạn số lần trong ngày |
| 08:00 ≤ giờ VN < 22:00, log | **Gửi ngay**, không giới hạn số lần trong ngày |
| Ngoài 22:00–08:00 | **Giữ**, gộp vào digest 08:00 hôm sau |
| Push lỗi hoặc chưa có thiết bị đăng ký | Giữ lại và thử lại ở lần cron kế tiếp |

- Không loại nào có trần trong ngày. Reaction đã bị chặn ở 10 reaction/phút (E4 của UC-F4-01) trước khi tới bước push.
- Digest chỉ chứa những lần bị giữ vì ngoài khung giờ hoặc gửi lỗi.
- Mỗi người nhận **một** digest mỗi sáng, gộp cả reaction và log bị giữ; công tắc đã tắt thì phần đó không được tính.
- Digest 08:00 gộp **một** push/loại, nói tổng số lần đã xảy ra (cả phần đã báo trực tiếp, để người đọc hiểu đúng quy mô).
- Tắt công tắc sau khi một push đã được giữ thì digest đó bị huỷ, không gửi.
- Payload không chứa `note`, chi tiết sức khoẻ, hay bất kỳ nội dung log nào.

---

## Bảng quyết định tổng hợp — "Log này có tính streak không?"

| visibility | Type hợp lệ | Trong ngày | deleted_at | Tính streak? |
|---|---|---|---|---|
| shared | ✅ | ✅ | null | **Có** |
| shared | ✅ | ✅ | có | Không |
| private | ✅ | ✅ | null | **Không** |
| shared | ❌ (không hợp lệ) | — | — | Không |
| — | ✅ | ❌ (khác ngày) | — | Không |
