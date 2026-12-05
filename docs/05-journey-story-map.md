# 05 — User Journey & Story Map

| | |
|---|---|
| **Phiên bản** | v1.0 |
| **Cập nhật** | 2026-12-02 |

---

## 1. Journey chính (happy path)

```
 NGÀY 1 — ONBOARDING
 ┌───────────────────────────────────────────────────────────────┐
 │ Thấy link/share → Đăng nhập Google → Đặt tên → Gửi lời mời    │
 │ → Partner mở link → Chấp nhận → "Đã ghép đôi 🎉"              │
 └───────────────────────────────────────────────────────────────┘
                            ▼
 HẰNG NGÀY — VÒNG LẶP CHÍNH (mục tiêu: 2–4 lần/ngày/người)
 ┌───────────────────────────────────────────────────────────────┐
 │ Mở app → [1 tap] Đại/Tiểu → thấy ngay trên timeline chung      │
 │ → Partner thấy (và nhận push), thả emoji → mình nhận push      │
 │ → cả 2 log đủ ngày → streak +1                                 │
 └───────────────────────────────────────────────────────────────┘
                            ▼
 CUỐI TUẦN
 ┌───────────────────────────────────────────────────────────────┐
 │ Recap tuần → xem so sánh + câu đùa → bấm Share → gửi card      │
 │ ẩn danh cho bạn bè → người ngoài tò mò xin link                │
 └───────────────────────────────────────────────────────────────┘
```

**Điểm chạm cảm xúc cần thiết kế:**
| Thời điểm | Cảm xúc mong muốn | Cơ chế |
|---|---|---|
| Log xong | Nhẹ, nhanh, "xong rồi" | ≤ 3 tap, có haptic/feedback tức thì |
| Partner react | Được chú ý | Notification reaction |
| Đủ ngày | Thắng nhỏ | Streak +1, hiệu ứng |
| Cuối tuần | Tự hào/hài | Recap card đẹp, share được |

---

## 2. Story Map

**Backbone (hành trình):** `Pair` → `Log` → `Xem` → `React` → `Streak` → `Recap`

| # | Pair | Log | Xem | React | Streak | Recap |
|---|---|---|---|---|---|---|
| **MVP (Must)** | Đăng nhập Google · Tạo & gửi lời mời · Chấp nhận lời mời | Log 1 tap (đại/tiểu) · Thêm chi tiết (tuỳ chọn) · Sửa · Xoá · Ẩn (private) | Timeline chung realtime · Lọc của tôi | Thả emoji cố định · Đổi/xoá reaction | Streak chung · Snapshot 23:59 | Xem recap tuần · Card share ẩn danh |
| **Should** | Huỷ/gửi lại lời mời · Nhắc partner chưa pair | Log offline | Xem theo ngày | — | Kỷ lục streak | — |
| **Later** | Mời qua QR | Widget/Shortcut | Biểu đồ xu hướng | Reaction tuỳ biến | Streak cá nhân | Recap tháng |
| **Không làm** | Role thứ 3 | Log bù / chọn giờ | Trang public | — | Leaderboard công khai | So sánh với người ngoài |

---

## 3. Slice theo tuần (nếu cần chia nhỏ để code)

| Slice | Nội dung | Giá trị kiểm chứng |
|---|---|---|
| **S1 — Walking skeleton** | Login + pair + log 1 tap + timeline | Luồng end-to-end chạy được |
| **S2 — Vòng lặp cảm xúc** | Reaction + notification | Có lý do quay lại mỗi ngày |
| **S3 — Động lực** | Streak + snapshot | Đo M1/M2 |
| **S4 — Lan toả** | Recap + share card | Đo M3 |
| **S5 — An toàn** | Private, sửa/xoá, xoá tài khoản, unpair | Đóng rủi ro pháp lý |

> Thứ tự này cố ý: **không làm recap trước khi có streak**, và **không làm unpair trước khi có pair** — tránh build edge case khi chưa có core.

---

## 4. Kịch bản người dùng điển hình (dùng để viết test)

| Persona | Kịch bản | Kỳ vọng |
|---|---|---|
| **A (người khởi xướng)** | Cài app, tạo couple, gửi link cho B | B nhận được link rõ ràng, mở là hiểu ngay |
| **B (người được mời)** | Bấm link khi chưa có tài khoản | Đăng nhập Google → tự động pair, không phải làm lại |
| **A lười** | Chỉ log 1 lần/ngày | Streak vẫn tăng nếu B cũng log |
| **B hay quên** | 21h chưa log | Nhận nhắc (nếu bật) |
| **A riêng tư** | Log private | B không thấy; streak **không** tăng (Q22) |
| **Cặp chia tay** | Unpair | Mỗi người giữ log của mình, mất timeline chung |
