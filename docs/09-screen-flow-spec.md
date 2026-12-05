# 09 — Screen & Flow Spec

| | |
|---|---|
| **Phiên bản** | v1.0 |
| **Cập nhật** | 2026-12-02 |
| **Nguyên tắc** | Mỗi màn hình phải định nghĩa đủ 4 trạng thái: **loading / empty / error / offline** |

---

## 1. Sơ đồ điều hướng

```
[Login]
   │ đăng nhập Google
   ▼
[Onboarding: SOLO / INVITED]
   │ pair thành công
   ▼
┌──────────────────────────────────────┐
│  TAB BAR: [Nhà] [Streak] [Recap] [Tôi] │
└──────────────────────────────────────┘
   │
   ├── Nhà ──► [Quick Log sheet] ──► [Chi tiết log / Sửa]
   │        └► [Log của tôi]
   ├── Streak
   ├── Recap ──► [Share card sheet]
   └── Tôi ──► [Cài đặt]
                 ├─ Nhắc nhở
                 ├─ Quyền riêng tư
                 ├─ Huỷ ghép đôi
                 └─ Xoá tài khoản / Xoá dữ liệu
```

---

## 2. Chi tiết màn hình

### S0 — Login

| Thành phần | Ghi chú |
|---|---|
| Logo + tagline (tone bựa) | Ví dụ: *"Chuyện nhỏ, nhưng đáng ghi lại."* |
| Nút "Tiếp tục với Google" | Bắt buộc |
| Link "Chính sách riêng tư" | Bắt buộc (NĐ13) |

**Trạng thái:** loading khi redirect OAuth · error khi OAuth thất bại (nút thử lại).

---

### S1 — Onboarding (SOLO / INVITED)

| Trạng thái | Nội dung |
|---|---|
| **SOLO** | Giải thích 1 câu + nút "Mời người ấy" + "Dùng một mình trước" |
| **INVITED** | Link mời + nút Sao chép + "Gửi lại" + "Huỷ" |
| **Đã pair** | "Đã ghép đôi với <tên> 🎉" → CTA vào Nhà |

- Không chặn người dùng log khi đang SOLO.
- Hiển thị rõ: *"Log riêng tư không tính streak"* ngay từ đầu.

---

### S2 — Nhà (Timeline)

```
┌──────────────────────────────┐
│  Hôm nay · Streak 🔥 12       │  ← header gọn
├──────────────────────────────┤
│  [ Đại ]      [ Tiểu ]        │  ← 2 nút lớn, ≥56px
├──────────────────────────────┤
│  ● Bạn · 08:12 · 💩 4         │
│    🔥😂                        │
│  ● Người ấy · 07:40           │
│    👍                          │
│  ● Bạn · 23:58 (riêng tư)     │
└──────────────────────────────┘
```

| Trạng thái | Hành vi |
|---|---|
| Empty (chưa có log) | Minh hoạ + "Log lần đầu" |
| Loading | Skeleton 3 dòng |
| Offline | Banner "Đang ngoại tuyến — log sẽ đồng bộ sau" |
| Lỗi tải | "Không tải được" + Thử lại |

**Quy tắc hiển thị:**
- Log private có icon khoá, không hiện với partner.
- Nhóm theo ngày, có divider "Hôm nay / Hôm qua / dd/MM".
- Pull-to-refresh; realtime subscription.

---

### S3 — Quick Log (bottom sheet)

| Bước | Nội dung |
|---|---|
| 1 | Chọn Đại / Tiểu (đã có ở S2 → sheet chỉ hiện nếu cần chi tiết) |
| 2 | (Tuỳ chọn) Bristol (chỉ Đại) · Màu (theo loại) · Gấp · Đau · Note |
| 3 | Toggle "Chỉ mình tôi thấy" + cảnh báo không tính streak |
| 4 | "Xong" → đóng sheet, timeline cập nhật |

**Ràng buộc:** mở sheet ≤ 200ms; đóng bằng swipe; không mất dữ liệu đã nhập.

---

### S4 — Chi tiết / Sửa log

- Hiển thị đầy đủ field + thời gian (read-only).
- Nút Sửa / Xoá chỉ với chủ sở hữu.
- Partner xem: không có nút sửa/xoá.
- Xoá → dialog xác nhận, nêu rõ ảnh hưởng streak.

---

### S5 — Streak

| Thành phần | Ghi chú |
|---|---|
| Số streak lớn | Kèm trạng thái hôm nay: "Đã đủ" / "Chờ người ấy" |
| 7 ngày gần nhất | Chấm đầy/trống theo ngày |
| Giải thích rule | 1 dòng: "Cả hai cùng log trong ngày = +1" |

**Trạng thái:** chưa pair → "Ghép đôi để bắt đầu streak".

---

### S6 — Recap

| Thành phần | Ghi chú |
|---|---|
| Tuần (T2–CN) | Tuần hiện tại, cộng dồn đến hôm nay; ← / → xem tuần khác |
| 3 chỉ số | Số ngày cùng log · so sánh · câu đùa |
| Nút "Chia sẻ" | Mở share sheet |

**Trạng thái:** tuần đã kết thúc mà < 3 ngày dữ liệu → "Chưa đủ dữ liệu"; tuần đang chạy → hiện số cộng dồn, card khoá tới khi đủ 3 ngày.

---

### S7 — Cài đặt

| Mục | Nội dung |
|---|---|
| Nhắc nhở | Bật/tắt · khung giờ · tần suất · tối đa/ngày |
| Push từ người ấy | Công tắc "thả cảm xúc" và "ghi log", độc lập với nhắc nhở, lưu ngay khi gạt |
| Thông báo đẩy thiết bị | Trạng thái + Bật/Tắt + "Gửi thử" |
| Quyền riêng tư | Giải thích dữ liệu, link chính sách |
| Huỷ ghép đôi | Confirm 2 bước, mô tả hậu quả |
| Xoá toàn bộ log | Confirm, nêu rõ không hoàn tác |
| Xoá tài khoản | Confirm 2 bước + nhập chữ "XOÁ" |
| Đăng xuất | |

---

### S8 — Share card sheet

- Preview ảnh card.
- Nút "Lưu ảnh" / "Chia sẻ".
- Ghi chú: *"Card không chứa tên hay dữ liệu chi tiết của hai bạn."*

---

## 3. Microcopy quan trọng (tone: bựa nhưng không thô)

| Ngữ cảnh | Copy đề xuất |
|---|---|
| Log xong | "Đã ghi. Vinh quang." |
| Partner react | "Người ấy vừa thả 💩 vào log của bạn" |
| Partner log | "Người ấy vừa ghi một log mới" |
| Digest sáng | "Người ấy có 6 lượt ghi mới. Vào xem nhé." |
| Streak tăng | "12 ngày rồi. Hai bạn đang rất 'đều'." |
| Mất streak | "Streak về 0. Không sao, làm lại." |
| Private | "Riêng tư thì không tính streak nhé." |
| Recap chưa đủ | "Tuần này hơi ít dữ liệu để khoe." |
| Empty | "Chưa có gì ở đây. Bắt đầu bằng lần đầu tiên?" |

> **Cấm dùng** từ ngữ về máu, đau, bệnh — kể cả trong câu đùa (Constitution).

---

## 3b. Cách app hiển thị phản hồi (bắt buộc)

Không dùng hộp thoại của trình duyệt (`alert`, `confirm`, `prompt`): chúng không theo bảng màu, không dịch
được và chặn trang.

| Cần gì | Dùng gì |
|---|---|
| Báo một việc đã xong, hoặc một lỗi | `toast(text)` trong `public/index.html` |
| Hỏi trước một hành động phá huỷ | `askConfirm({ title, body, okLabel, word })` — hộp thoại của app, không phải `confirm()` |
| Nội dung dài hơn một dòng | `<dialog>` trong `public/index.html`, style ở `public/app.css` |

Toast là phần tử `popover`, nên nó vẫn nằm trên hộp thoại đang mở và lớp mờ của hộp thoại đó. Mọi chuỗi
hiển thị cho người dùng lấy từ `public/i18n.js` qua `t()`; chữ xác nhận gõ tay (`XOÁ`, `HUỶ`) là token
giao thức, kiểm ở cả client và Worker, nên khai báo một chỗ trong `index.html`.

Hộp thoại xin quyền thông báo của trình duyệt (`Notification.requestPermission`) là UI duy nhất app không
tự vẽ được.

---

## 4. Checklist UI trước khi dev nhận

- [ ] Mỗi màn hình có đủ 4 trạng thái
- [ ] Không màn hình nào bắt buộc > 3 tap để log
- [ ] Mọi hành động phá huỷ có confirm
- [ ] Tap target ≥ 44px
- [ ] Text tiếng Việt có dấu đầy đủ, không hard-code trong component
- [ ] Không gọi `alert`/`confirm`/`prompt`; phản hồi đi qua `toast()` và `askConfirm()`
