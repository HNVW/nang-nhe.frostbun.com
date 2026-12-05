# Đặc tả Use Case — Nặng Nhẹ

Mỗi file = 1 chức năng, chứa nhiều use case. Template thống nhất:

```
Thông tin chung → Mục tiêu → Điều kiện → Luồng chính
→ Luồng thay thế → Ngoại lệ → Dữ liệu → NFR → AC → Ghi chú
```

| File | Chức năng | Ưu tiên | Số UC |
|---|---|---|---|
| [`UC-F1-auth-pairing.md`](./UC-F1-auth-pairing.md) | Đăng nhập & Ghép đôi | Must | 4 |
| [`UC-F2-logging.md`](./UC-F2-logging.md) | Ghi nhận (Log) | Must | 4 |
| [`UC-F3-timeline.md`](./UC-F3-timeline.md) | Dòng thời gian | Must | 3 |
| [`UC-F4-reaction.md`](./UC-F4-reaction.md) | Reaction | Must | 3 |
| [`UC-F5-streak.md`](./UC-F5-streak.md) | Streak | Must | 3 |
| [`UC-F6-recap-share.md`](./UC-F6-recap-share.md) | Recap & Share | Must | 3 |
| [`UC-F7-notification.md`](./UC-F7-notification.md) | Nhắc nhở & push từ người ấy | Should | 4 |
| [`UC-F8-account-data.md`](./UC-F8-account-data.md) | Tài khoản & Dữ liệu | Must | 7 |

**Ký hiệu:**
- `Actor` — người thực hiện
- `Hệ thống` — phản hồi bắt buộc
- `BR-xx` — business rule trong `07-business-rules.md`
- `US-x.x` — story trong `06-user-stories-ac.md`

**Quy ước chung cho mọi UC:**
- Múi giờ: **UTC+7**, hiển thị `HH:mm`.
- Ngôn ngữ: tiếng Việt, tone "bựa nhưng không thô".
- Mọi API đều đi qua RLS.
- Mọi màn hình có 4 trạng thái: loading / empty / error / offline.
