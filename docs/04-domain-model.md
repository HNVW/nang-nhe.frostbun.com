# 04 — Domain Model

| | |
|---|---|
| **Phiên bản** | v1.0 (đủ để code) |
| **Cập nhật** | 2026-12-02 |
| **Nguồn** | Vòng 1–6 |

---

## 1. Sơ đồ quan hệ

```mermaid
erDiagram
    USER ||--o| COUPLE_MEMBER : "thuộc"
    COUPLE ||--o{ COUPLE_MEMBER : "có 2"
    USER ||--o{ EVENT : "tạo"
    COUPLE ||--o{ EVENT : "phạm vi chia sẻ"
    EVENT ||--o{ REACTION : "nhận"
    USER ||--o{ REACTION : "thả"
    COUPLE ||--o{ STREAK_SNAPSHOT : "chốt ngày"
    COUPLE ||--o{ WEEKLY_RECAP : "tổng kết"
    USER ||--o| NOTIFICATION_SETTING : "cấu hình"
    USER ||--o{ NOTIFICATION_LOG : "nhận"
    USER ||--o{ PUSH_SUBSCRIPTION : "bật trên thiết bị"
    USER ||--o{ INVITE : "gửi"
    ANALYTICS_EVENT
```

> `COUPLE_MEMBER` là bảng nối (user_id, couple_id, joined_at) thay vì 2 cột `member_a/member_b` — để không phải đổi schema nếu sau này mở rộng, và để query đối xứng dễ hơn.

---

## 2. Entities

### 2.1 `USER`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `auth_provider_id` | text unique | `sub` từ Google |
| `email` | text unique | |
| `display_name` | text | Lấy từ Google, cho sửa |
| `avatar_url` | text null | |
| `created_at` | timestamptz | |
| `deleted_at` | timestamptz null | Soft delete; 30 ngày sau purge cứng (tuỳ chọn) |

### 2.2 `COUPLE`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `status` | enum `active` \| `unpaired` | |
| `paired_at` | timestamptz | |
| `unpaired_at` | timestamptz null | |

### 2.3 `COUPLE_MEMBER`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `couple_id` | uuid FK | |
| `user_id` | uuid FK | |
| `joined_at` | timestamptz | |
| PK | (`couple_id`, `user_id`) | |
| Constraint | mỗi `user_id` chỉ có **tối đa 1** couple `active` | partial unique index |

### 2.4 `INVITE`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `from_user_id` | uuid FK | |
| `token` | text unique | Dùng trong link mời |
| `status` | enum `pending` \| `accepted` \| `expired` \| `cancelled` | |
| `created_at` / `expires_at` | timestamptz | Hết hạn sau **7 ngày** |
| `accepted_by_user_id` | uuid null | |

### 2.5 `EVENT` (log)

| Field | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `id` | uuid PK | ✅ | |
| `user_id` | uuid FK | ✅ | Chủ sở hữu |
| `couple_id` | uuid FK null | — | **Set lúc tạo nếu đang paired**; null nếu solo |
| `type` | enum `stool` \| `urine` | ✅ | Không có `both` (Q27) |
| `logged_at` | timestamptz | ✅ | Không cho chỉnh (Q17) |
| `bristol_type` | smallint 1–7 null | ❌ | Chỉ hợp lệ khi `type=stool` |
| `color` | text null | ❌ | Enum theo type (xem `03` §3) |
| `urgency` | smallint 1–3 null | ❌ | |
| `pain` | boolean null | ❌ | |
| `note` | text(200) null | ❌ | |
| `visibility` | enum `shared` \| `private` | ✅ | Default `shared` (Q22) |
| `deleted_at` | timestamptz null | ❌ | Soft delete |

**Constraint:**
- `bristol_type IS NULL OR type = 'stool'`
- `logged_at <= now() + 5 phút` (chống sai giờ máy)

### 2.6 `REACTION`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `event_id` | uuid FK | |
| `user_id` | uuid FK | |
| `emoji` | text | Thuộc bộ cố định (Q15) |
| `created_at` | timestamptz | |
| Constraint | **1 user / 1 event / 1 emoji** unique | Đổi reaction = xoá + thêm |

**Bộ emoji cố định:** `👍 😂 😱 💩 🔥 ❤️ 🙈 🚀` (8 cái — đủ vui, đủ gọn).

### 2.7 `STREAK_SNAPSHOT`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `couple_id` | uuid FK | |
| `local_date` | date | Ngày theo **UTC+7** (Q16) |
| `a_logged` / `b_logged` | boolean | ≥1 event `shared`, `deleted_at IS NULL` |
| `streak_value` | int | streak của ngày đó |
| PK | (`couple_id`, `local_date`) | |

### 2.8 `WEEKLY_RECAP`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `couple_id` | uuid FK | |
| `week_start` | date | Thứ 2, UTC+7 |
| `payload` | jsonb | Số liệu đã tổng hợp + câu đùa đã chọn |
| `created_at` | timestamptz | |

### 2.9 `NOTIFICATION_SETTING`

Một dòng/người, giữ cả cấu hình nhắc nhở lẫn hai công tắc push theo từng loại.

| Field | Kiểu | Default | Ghi chú |
|---|---|---|---|
| `user_id` | uuid PK | | |
| `remind_enabled` | boolean | true | Nhắc theo khung giờ (F7) |
| `react_enabled` | boolean | true | Báo khi người ấy thả reaction (UC-F4-03) |
| `log_enabled` | boolean | true | Báo khi người ấy ghi log mới (UC-F7-04) |
| `window_start` | time | 08:00 | Q21 |
| `window_end` | time | 22:00 | |
| `interval_hours` | smallint | 3 | |
| `max_per_day` | smallint | 5 | |
| `recap_compare` | boolean | true | Tắt riêng phần so sánh trong recap (Q37) |

> Hai công tắc reaction và log độc lập với `remind_enabled`: tắt nhắc nhở vẫn nhận push từ người ấy, và
> ngược lại. Cả hai đều mặc định bật để người dùng mới không bỏ lỡ vòng lặp cảm xúc.

### 2.10 `NOTIFICATION_LOG`

Ghi **đã đẩy gì** và những lần đang giữ chờ digest. Không chứa nội dung log, không chứa tên.

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK | Người **nhận** |
| `slot` | text | `reaction`, `log`, `reminder` = đã gửi; `reaction_digest`, `log_digest` = đang giữ chờ digest |
| `sent_at` | timestamptz | Lúc ghi nhận, không phải lúc người dùng mở |

- Không loại nào có hạn mức/ngày; bảng này chỉ để biết lần nào đã gửi, lần nào còn giữ.
- Dòng `*_digest` được xoá sau khi digest gửi thành công; nếu push lỗi thì giữ lại để lần cron sau thử tiếp.
- Dòng cũ hơn 30 ngày bị purge cùng lúc với log đã xoá.

### 2.11 `PUSH_SUBSCRIPTION`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `endpoint` | text PK | Một thiết bị/trình duyệt là một endpoint |
| `user_id` | uuid FK | Người đã bật push trên thiết bị đó |
| `p256dh`, `auth` | text | Khoá mã hoá của trình duyệt |
| `created_at` | timestamptz | |

- Một người có thể có nhiều dòng (nhiều thiết bị); mọi push gửi cho tất cả thiết bị đang đăng ký.
- Endpoint trả 404/410 bị xoá ngay tại lúc gửi, không thử lại.

### 2.12 `ANALYTICS_EVENT`

| Field | Kiểu | Ghi chú |
|---|---|---|
| `id` | bigserial PK | |
| `user_id` | uuid null | null nếu chưa login |
| `name` | text | Danh mục ở `10` |
| `props` | jsonb | **Không chứa nội dung note/ghép định danh** |
| `created_at` | timestamptz | Dòng cũ hơn 30 ngày bị purge cùng lúc với log đã xoá |

---

## 3. State machines

### 3.1 Event

```
created ──delete──► deleted(soft) ──purge 30d──► gone
   │
   └──edit──► created (giữ nguyên logged_at)
```

- Edit chỉ được: `bristol_type`, `color`, `urgency`, `pain`, `note`, `visibility`.
- **Không** sửa được `type`, `logged_at`, `user_id`.
- Đổi `shared → private` **sau khi partner đã xem** → partner mất quyền xem ngay; có thể ảnh hưởng streak ngày hôm đó nếu chưa snapshot.

### 3.2 Couple

```
(solo) ──invite accepted──► active ──unpair──► unpaired
                                ▲                  │
                                └── pair lại ───────┘
```

---

## 4. Truy vấn quan trọng (dev cần viết)

| Query | Điều kiện |
|---|---|
| Timeline chung | `event.couple_id = my_couple` AND `couple.status='active'` AND (`event.visibility='shared'` OR `event.user_id=me`) AND `deleted_at IS NULL`, sort `logged_at DESC` |
| Log của tôi | `user_id=me` (gồm cả private), mọi couple |
| Tính streak ngày D | Tồn tại event shared của A và của B trong `[D 00:00, D 23:59]` UTC+7 |
| Recap tuần | Tổng hợp snapshot 7 ngày + đếm reaction |

> **Bảo mật:** mọi query phải đi qua RLS (Supabase) — điều kiện tối thiểu: `user_id = auth.uid()` OR (`couple_id` thuộc couple active của `auth.uid()` AND `visibility='shared'`).
