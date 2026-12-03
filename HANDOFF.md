# Nặng Nhẹ — Bộ tài liệu nghiệp vụ & đặc tả chức năng

Gói này chứa **toàn bộ yêu cầu nghiệp vụ, phạm vi, quy tắc và đặc tả use case** của sản phẩm **Nặng Nhẹ** — ứng dụng cho cặp đôi ghi lại chuyện đi đại/tiểu, có yếu tố hài hước và dữ liệu sức khoẻ có cấu trúc.

> Gói **không bao gồm tài liệu kỹ thuật** (schema, API, backlog, hướng dẫn stack). Phần đó do PO/BA giữ riêng.

---

## 1. Đọc theo thứ tự này

| Bước | File | Để hiểu |
|---|---|---|
| 1 | `docs/11-feature-list.md` | 8 chức năng và thứ tự triển khai |
| 2 | `docs/01-vision-scope.md` | Phạm vi MVP, cái gì không làm |
| 3 | `docs/00-problem-brief.md` | Vì sao sản phẩm tồn tại |
| 4 | `docs/02-actors-permissions.md` | 2 actor, quyền xem, unpair |
| 5 | `docs/03-glossary-data-dictionary.md` + `docs/04-domain-model.md` | Thuật ngữ, dữ liệu, streak |
| 6 | `docs/07-business-rules.md` | 12 quy tắc không được sai |
| 7 | `docs/usecases/` | Đặc tả từng luồng + ngoại lệ |
| 8 | `docs/06-user-stories-ac.md` | AC Gherkin để test |
| 9 | `docs/09-screen-flow-spec.md` | Màn hình + microcopy |
| 10 | `docs/10-analytics-release-checklist.md` | Đo lường + checklist release |

---

## 2. Phạm vi đã chốt

| ID | Chức năng | Ưu tiên | Số use case |
|---|---|---|---|
| F1 | Đăng nhập & Ghép đôi | Must | 4 |
| F2 | Ghi nhận (Log) | Must | 4 |
| F3 | Timeline | Must | 3 |
| F4 | Reaction | Must | 3 |
| F5 | Streak | Must | 3 |
| F6 | Recap & Share | Must | 3 |
| F7 | Nhắc nhở | **Should** | 3 |
| F8 | Tài khoản & Dữ liệu | Must | 7 |

**Không làm ở MVP:** Apple login, export tự phục vụ, ảnh/media, AI, quảng cáo, đa ngôn ngữ, biểu đồ xu hướng.

---

## 3. Quy tắc bất biến

1. Không chẩn đoán bệnh, không cảnh báo bệnh.
2. Không đùa về máu/đau/bệnh.
3. Không chia sẻ dữ liệu cho người thứ 3.
4. Không ảnh/media nhạy cảm.
5. Không quảng cáo.
6. **Log phải xong trong ≤ 5 giây, ≤ 3 tap.**
7. **Khi unpair, mất quyền xem dữ liệu ngay.**
8. **Private log không được tính streak.**

---

## 4. 4 chỗ dễ làm sai nhất

| Chủ đề | Rule | File |
|---|---|---|
| Múi giờ | Ngày tính 00:00–23:59 giờ VN (UTC+7) | `07` BR-01 |
| Streak | Cả 2 cùng có ≥1 log shared/ngày; snapshot 23:59 | `07` BR-02/03 |
| Private | Partner không thấy + **không** tính streak | `07` BR-04 |
| Unpair | Giữ log cá nhân, mất quyền xem, idempotent | `07` BR-06 |

---

## 5. Câu hỏi & escalation

| Loại | Hỏi ai |
|---|---|
| Hành vi nghiệp vụ | PO/BA — kèm mã `UC-Fx-xx` |
| Ưu tiên, cắt scope | PO |
| Tài liệu mâu thuẫn | BA — nêu 2 chỗ mâu thuẫn + đề xuất |

**Không tự thêm feature.** Đề xuất ghi riêng, chờ PO duyệt.

---

## 6. Checklist trước khi bắt đầu

- [ ] Đã đọc `docs/11-feature-list.md`
- [ ] Đã đọc `docs/07-business-rules.md`
- [ ] Đã hiểu 37 quyết định trong `docs/README.md`
- [ ] Đã đọc use case của chức năng sắp làm
