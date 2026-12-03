# 02 — Actors & Permissions

| | |
|---|---|
| **Phiên bản** | v0.1 |
| **Trạng thái** | Vòng 2 đã chốt |
| **Cập nhật** | 2026-12-02 |
| **Liên quan** | `01-vision-scope.md` §5 (đã cập nhật theo file này) |

---

## 1. Mô hình actor (chốt: **đúng 2 role đối xứng**)

| Actor | Đăng nhập | Quyền |
|---|---|---|
| **User A** | Có | Log của mình, xem log của B, reaction, streak, recap |
| **User B** | Có | Đối xứng hoàn toàn với A |

**Không có actor thứ 3 trong hệ thống.** Người ngoài xem recap **không phải actor** — họ chỉ nhận một **ảnh card tĩnh** đã ẩn danh, được share ra ngoài (Zalo, story…). Hệ thống không cấp link truy cập dữ liệu, không có trang public.

> Hệ quả cho M3 ("có người xin dùng"): đo **off-platform** (số lượt share card, số người hỏi link). Không cần build viewer role ⇒ tiết kiệm đáng kể.

---

## 2. Ma trận quyền

| Đối tượng | Chủ sở hữu (A) | Partner (B) |
|---|---|---|
| Log của A (chi tiết, realtime) | Xem / sửa / xoá | **Xem** (không sửa, không xoá) |
| Log của B (chi tiết, realtime) | **Xem** | Xem / sửa / xoá |
| Reaction trên log | Thêm/xoá reaction của mình | Thêm/xoá reaction của mình |
| Streak chung | Xem | Xem |
| Recap tuần | Xem | Xem |
| Card share | Tạo & share | Tạo & share |
| Thông tin couple (pair/unpair) | Thực hiện được | Thực hiện được (đối xứng) |

**Quy tắc nền:** *xem được ≠ sửa được.* Quyền ghi chỉ thuộc về người tạo bản ghi.

---

## 3. Vòng đời tài khoản & couple

```
[Chưa có tài khoản]
      │ đăng ký
      ▼
[SOLO] ──gửi lời mời──► [INVITED] ──partner chấp nhận──► [PAIRED]
  ▲                          │                                │
  │                          │ huỷ lời mời                    │ unpair
  └──────────────────────────┴────────────────────────────────┘
```

| Trạng thái | Ý nghĩa | Hành vi hệ thống |
|---|---|---|
| **SOLO** | Đã đăng ký, chưa pair | Vẫn log được; không có timeline chung, không có reaction, **không tính streak chung**; hiển thị CTA mời partner (không spam) |
| **INVITED** | Đã gửi lời mời | Có thể huỷ / gửi lại; hết hạn sau 7 ngày |
| **PAIRED** | Đủ 2 người | Đầy đủ tính năng |

---

## 4. Quy tắc unpair (chốt: **tách dữ liệu, giữ cá nhân**)

Khi A hoặc B bấm unpair:

1. Couple → `UNPAIRED`.
2. **Mỗi người giữ toàn bộ log của chính mình** (dữ liệu sức khoẻ là của mình).
3. **Mất quyền xem log của người kia** — kể cả log đã từng xem.
4. **Streak chung reset về 0**, không khôi phục.
5. **Reaction** do người kia thả trên log của mình → xoá (không còn ngữ cảnh).
6. **Recap cũ** không còn truy cập được.
7. Cả 2 chuyển về trạng thái **SOLO**; có thể pair lại (với nhau hoặc người khác).

> ⚠️ Không thể thu hồi những gì partner **đã nhìn thấy** hoặc **đã screenshot**. Rule này chỉ đảm bảo **quyền truy cập về sau**, không phải "xoá khỏi trí nhớ". Cần nói rõ trong onboarding, không hứa quá.

---

## 5. Quy tắc xoá log (chốt: **chỉ xoá log của mình**)

| Tình huống | Hành vi |
|---|---|
| A xoá log của A | Xoá khỏi DB + timeline của cả 2 ngay lập tức |
| A xoá log của B | Không có quyền (nút không tồn tại) |
| A xoá log đã có reaction của B | Xoá luôn reaction (cascade) |

**Đã chốt (Q14):** streak dùng **snapshot cuối ngày (23:59 giờ VN)**.

- Xoá log **trong cùng ngày** → snapshot cuối ngày phản ánh trạng thái sau xoá.
- Xoá log **hôm sau** → không ảnh hưởng streak đã chốt.
- Chi tiết công thức: `07-business-rules.md` BR-02, BR-03.

---

## 6. Quy tắc SOLO mode (chốt: **có solo, thiếu reaction**)

| Được | Không được |
|---|---|
| Log của mình | Timeline chung |
| Xem lại log của mình | Reaction từ partner |
| — (MVP không có streak cá nhân) | Streak chung |
| — | Recap chung |

**Quy tắc UX:** solo là **trạng thái tạm**, không phải đích. Mọi màn hình solo phải có **một** CTA mời partner, không lặp lại gây khó chịu.

**Quy tắc đo:** user SOLO **không** tính vào North Star (vốn đo "cả 2 cùng log"). Cần tách metric để không làm sai lệch kết quả.

---

## 7. Edge cases phải xử lý (đưa vào `06-user-stories-ac`)

| # | Case | Hành vi mong đợi |
|---|---|---|
| E1 | Gửi lời mời cho chính mình | Chặn, báo lỗi |
| E2 | 2 người cùng gửi lời mời cho nhau | Tự động pair, không tạo 2 couple |
| E3 | Lời mời hết hạn | Hiện "đã hết hạn", cho gửi lại |
| E4 | Partner xoá tài khoản | Cặp chuyển UNPAIRED; log của người xoá biến mất |
| E5 | Cả 2 unpair cùng lúc | Idempotent, không lỗi |
| E6 | User đã PAIRED nhận lời mời mới | Chặn + gợi ý unpair trước |
| E7 | Log trong tương lai (sai giờ máy) | Chặn hoặc clamp về hiện tại |
| E8 | Mất mạng khi log | Lưu offline, đồng bộ sau (chốt ở Vòng 5) |

---

## 8. Đã chốt ở các vòng sau

| Vấn đề | Kết quả | Nơi ghi |
|---|---|---|
| Field bắt buộc | `type` + `logged_at` (tự động) | `03` §2 |
| Backdate | Không — chỉ log hiện tại | `07` BR-11 |
| Điều kiện streak | Cả 2 cùng có ≥1 log shared/ngày | `07` BR-02 |
| Mốc chốt streak | 23:59 giờ VN | `07` BR-03 |
| Reaction | 8 emoji cố định | `03` §2.6 |
| Private log | Không hiện với partner, **không** tính streak | `07` BR-04 |
| Nhắc nhở | 8h–22h, 3h/lần, tối đa 5/ngày | `07` BR-08 |
| Dữ liệu khi unpair | Giữ `couple_id`; quyền xem theo `couple.status` | `04` §4 |
