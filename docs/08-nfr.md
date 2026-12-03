# 08 — Non-Functional Requirements (NFR)

| | |
|---|---|
| **Phiên bản** | v1.0 |
| **Cập nhật** | 2026-12-02 |
| **Ghi chú** | PO trả lời "không cần quan tâm công nghệ" (Q23) ⇒ các quyết định kỹ thuật dưới đây là **BA decision**, PO chỉ cần duyệt |

---

## 1. Ràng buộc gốc

| Ràng buộc | Hệ quả |
|---|---|
| **Cost = 0** (không trả phí dịch vụ ngoài) | Không App Store ($99/năm), không Google Play ($25), không OTP SMS |
| **2 người dùng** (MVP) | Không cần scale; ưu tiên tốc độ build |
| **Dữ liệu sức khoẻ** | Cần riêng tư, RLS, quyền xoá |

---

## 2. Kiến trúc đề xuất (BA decision)

```
┌────────────────────┐
│  PWA (React/Vite)  │  cài được ra home screen
└─────────┬──────────┘
          │ HTTPS
┌─────────▼──────────┐
│ Cloudflare Pages / │  hosting tĩnh, free
│ Vercel (free)      │
└─────────┬──────────┘
          │
┌─────────▼──────────┐
│ Supabase (free)    │  Postgres + Auth + Realtime + RLS
└────────────────────┘
```

| Quyết định | Lý do |
|---|---|
| **PWA, không native** | Bắt buộc để giữ cost = 0 |
| **Supabase free tier** | Có Auth + Postgres + Realtime + RLS trong 1; không cần thẻ |
| **Google OAuth** | Miễn phí, phù hợp Q24 |
| **Apple login: hoãn** | Sign in with Apple cần Apple Developer Program ($99/năm) → phá cost = 0 |
| **Web Push** | Miễn phí; iOS cần add-to-home-screen (16.4+) |

> ⚠️ **Giới hạn free tier phải kiểm tra tại thời điểm build** (DB size, MAU, bandwidth). Không ghi số cứng ở đây vì chính sách thay đổi. Cần bật cảnh báo usage.

---

## 3. Hiệu năng

| Chỉ số | Mục tiêu | Đo bằng |
|---|---|---|
| Time-to-interactive (4G, máy tầm trung) | ≤ 3s | Lighthouse |
| Log → xuất hiện trên timeline partner | ≤ 3s (realtime) | Test tay |
| API p95 | ≤ 500ms | Log server |
| Log 1 tap (từ mở app đến xong) | ≤ 5s, ≤ 3 tap | Test tay |
| Bundle JS ban đầu | ≤ 300KB gzip | Build report |

---

## 4. Offline & độ bền

- **Bắt buộc:** log khi mất mạng → lưu local queue, đồng bộ khi có mạng (mục tiêu `Should`, nhưng nên làm ngay vì nhà vệ sinh sóng yếu).
- Hiển thị trạng thái "chưa đồng bộ" rõ ràng.
- Không mất log khi đóng app đột ngột.

---

## 5. Bảo mật

| Yêu cầu | Cách làm |
|---|---|
| Cách ly dữ liệu | **RLS bắt buộc** trên mọi bảng; test bằng 2 tài khoản |
| Quyền tối thiểu | Client chỉ dùng `anon key`; không nhúng `service_role` |
| Truyền tải | HTTPS only |
| Secret | Không commit; dùng env của hosting |
| Phiên đăng nhập | Refresh token an toàn; đăng xuất xoá local |
| Rate limit | Chặn spam log/reaction (3 giây debounce phía client + server check) |

**Test bảo mật tối thiểu trước release:**
1. Tài khoản C không đọc được Event của couple A–B.
2. Partner không sửa/xoá được Event của nhau.
3. User SOLO không thấy timeline của ai.
4. Sau unpair, B không còn query được Event của A.

---

## 6. Quyền riêng tư & pháp lý (NĐ 13/2023/NĐ-CP)

| Yêu cầu | Trạng thái |
|---|---|
| Thông báo & đồng ý khi thu thập dữ liệu sức khoẻ | **Cần làm** — màn hình consent lần đầu |
| Quyền xoá dữ liệu | ✅ Đã có (US-8.2) |
| Quyền xoá tài khoản | ✅ Đã có |
| Quyền truy cập/xuất dữ liệu | ✅ **Xuất thủ công** theo yêu cầu, trong 7 ngày làm việc (Q32) — không có endpoint tự phục vụ |
| Thông báo khi thay đổi chính sách | Cần trang Privacy đơn giản |
| Không chia sẻ bên thứ 3 | ✅ Theo constitution |

> **Đã chốt (Q32):** không làm export tự phục vụ trong MVP; dùng quy trình thủ công trong 7 ngày làm việc. Phải ghi rõ trong Privacy để tránh hiểu nhầm. Cân nhắc endpoint CSV ở v1.1.

---

## 7. Tương thích & khả dụng

| Mục | Yêu cầu |
|---|---|
| Trình duyệt | iOS Safari 16.4+, Chrome/Edge 100+, Android Chrome |
| Màn hình | 360px – 1440px; ưu tiên mobile |
| Ngôn ngữ | Tiếng Việt (Q25) |
| Accessibility | Tap target ≥ 44px; contrast ≥ 4.5:1; không phụ thuộc màu đơn thuần |
| Múi giờ | Luôn tính theo UTC+7, bất kể thiết bị |

---

## 8. Vận hành

| Mục | Yêu cầu |
|---|---|
| Deploy | Tự động từ `main` |
| Backup | Export DB định kỳ thủ công (free tier không có PITR dài) |
| Monitoring | Uptime check miễn phí + log lỗi |
| Cron | Snapshot streak 23:59 VN; recap thứ 2 00:05 VN |

> **Lưu ý cron free tier:** chọn giải pháp cron miễn phí (Supabase Scheduled Functions / Cloudflare Cron). Phải có **idempotency** — chạy lại không tạo snapshot trùng (PK theo `couple_id + local_date`).

---

## 9. Assumptions (dev phải xác nhận lại khi bắt đầu)

1. Supabase free tier đủ cho 2 user + vài cặp test.
2. Web Push hoạt động trên thiết bị của 2 người dùng đầu tiên.
3. Không cần App Store trong MVP.
4. Không cần đa ngôn ngữ.
5. Không cần AI/LLM cho câu đùa (dùng template tĩnh).

---

## 10. Technical debt chấp nhận được ở MVP

- Không có test E2E tự động (chỉ test tay theo `10`).
- Không có CI phức tạp (deploy thẳng).
- Không có queue/worker riêng (dùng cron + DB).
- Không có analytics nâng cao (chỉ event nội bộ).
