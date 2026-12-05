# 10 — Analytics, DoR/DoD & Release Checklist

| | |
|---|---|
| **Phiên bản** | v1.0 |
| **Cập nhật** | 2026-12-02 |
| **Quyết định** | Event nội bộ trong DB (Q28) — không dùng dịch vụ ngoài |

---

## 1. Danh mục event (chỉ ghi những gì cần để trả lời M1/M2/M3)

| Event | Props (không chứa nội dung note) | Trả lời câu hỏi |
|---|---|---|
| `app_open` | `source` | Tần suất mở app |
| `login_success` | `provider` | Tỉ lệ đăng nhập thành công |
| `invite_created` | — | Phễu ghép đôi |
| `invite_accepted` | `hours_since_invite` | Phễu ghép đôi |
| `log_created` | `type`, `has_detail`, `visibility` | M1: thói quen log |
| `log_edited` / `log_deleted` | `field_count` | Chất lượng nhập liệu |
| `reaction_added` | `emoji` | Mức tương tác |
| `streak_snapshot` | `streak_value`, `a_logged`, `b_logged` | M2: streak |
| `recap_viewed` | `week` | Mức quan tâm recap |
| `recap_shared` | `channel` | M3: lan toả |
| `notification_sent` | `slot`: `reaction`, `log`, `reaction_digest`, `log_digest`, `reminder` | Hiệu quả từng kênh; digest tách khỏi push trực tiếp |
| `notification_clicked` | `slot` | Hiệu quả nhắc |
| `unpair` | `days_paired` | Rời bỏ |
| `account_deleted` / `data_cleared` | — | Rời bỏ |

> **Không ghi:** nội dung `note`, email, tên, avatar vào `props`.

---

## 2. Truy vấn North Star

```sql
-- Số ngày trong tuần hiện tại mà cả 2 cùng log (giờ VN)
SELECT count(*) AS days_both_logged
FROM streak_snapshot
WHERE couple_id = $1
  AND a_logged AND b_logged
  AND local_date >= date_trunc('week', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::date;
```

**Báo cáo tuần nên có (chạy tay cũng được):**

| Chỉ số | Công thức | Ngưỡng |
|---|---|---|
| M1 — Couple habit | ngày cả 2 cùng log / 7 | ≥ 5 |
| M2 — Streak | `max(streak_value)` | ≥ 14 |
| M3 — Lan toả | `count(recap_shared)` | ≥ 1 người ngoài hỏi link |
| Time-to-log | đo tay 10 lần | ≤ 5s |
| Tỉ lệ log có chi tiết | `log_created.has_detail` / tổng | quan sát, không đặt ngưỡng |

---

## 3. Definition of Ready (DoR)

Một story chỉ được dev nhận khi:

- [ ] Có user story + AC Gherkin
- [ ] Không còn câu hỏi mở về hành vi
- [ ] Đã xác định màn hình / trạng thái (nếu có UI)
- [ ] Đã xác định rule liên quan (BR-xx)
- [ ] Ước lượng ≤ 1 ngày công
- [ ] PO đã duyệt

## 4. Definition of Done (DoD)

- [ ] Toàn bộ AC pass
- [ ] Chạy đúng khi online **và** offline (nếu là luồng log)
- [ ] RLS test: tài khoản khác không truy cập được
- [ ] Không lỗi console / network
- [ ] Copy tiếng Việt đúng tone, không hard-code
- [ ] Responsive 360px → desktop
- [ ] Event analytics đã phát (nếu thuộc danh mục §1)
- [ ] PO review trên thiết bị thật

---

## 5. Release Checklist (theo Q29)

### 5.1 Tính năng
- [ ] 7 Must features hoạt động end-to-end: Pair · Log · Timeline · Reaction · Streak · Recap+Share · Tài khoản
- [ ] Private log đúng rule (không hiện, không tính streak)
- [ ] Unpair đúng rule (mất quyền xem ngay, giữ log cá nhân)
- [ ] Xoá log / xoá toàn bộ log / xoá tài khoản hoạt động

### 5.2 Bảo mật & pháp lý
- [ ] 4 test bảo mật trong `08` §5 pass
- [ ] Consent + Privacy policy hiển thị lần đầu
- [ ] Không có endpoint public trả dữ liệu
- [ ] Card share không chứa dữ liệu thật/định danh

### 5.3 Vận hành
- [ ] Cron snapshot 23:59 VN chạy đúng, idempotent
- [ ] Cron recap thứ 2 00:05 VN chạy đúng
- [ ] Backup/export DB thủ công đã thử
- [ ] Cảnh báo usage free tier đã bật

### 5.4 Trải nghiệm
- [ ] Log ≤ 5 giây, ≤ 3 tap
- [ ] Không crash trên iOS Safari + Chrome Android
- [ ] Empty/error/offline state đầy đủ
- [ ] **Cả 2 người dùng thật ≥ 7 ngày liên tục, không lỗi chặn**

### 5.5 Đo lường
- [ ] Event ghi đủ, query North Star chạy ra số
- [ ] Có baseline tuần đầu tiên

---

## 6. Quyết định còn mở (phải chốt trước release)

| # | Vấn đề | Trạng thái | Quyết định |
|---|---|---|---|
| O1 | **Tên sản phẩm** | ✅ | **Nặng Nhẹ** (Q31) |
| O2 | **Export dữ liệu** | ✅ | Xuất thủ công trong 7 ngày làm việc (Q32) |
| O3 | **Apple login** | 🟡 hoãn | Tới khi có ngân sách ($99/năm) |
| O4 | Thời gian purge sau soft delete | ✅ | 30 ngày (D2) |
| O5 | Thông báo khi partner react | ✅ | Push ngay (Q34) |
| O6 | Recap "so sánh 2 người" | ✅ | Có toggle tắt (Q37) |
| O7 | Streak giữa ngày | ✅ | Hiển thị "chờ người ấy" (D3) |
| O8 | Consent & disclaimer | ✅ | Consent lần đầu + disclaimer trong Settings (Q35) |

---

## 7. Rủi ro còn lại sau khi chốt

| Rủi ro | Vì sao vẫn còn | Cách theo dõi |
|---|---|---|
| **Novelty decay** | Chưa có cơ chế ngoài streak/recap | D14 retention của cặp |
| **Vòng giá trị sức khoẻ yếu** | Q18 "chỉ ghi nhận" ⇒ không có insight | Người dùng có tự mở lại log cũ không? |
| **Bias 2 người dùng** | Q4 chỉ mình + partner | M3 + test 1 cặp ngoài |
| **Recap so sánh gây khó chịu** | Q20 chọn so sánh | Phản hồi định tính khi test |
| **Phụ thuộc free tier** | Cost = 0 | Cảnh báo usage + kế hoạch export |
