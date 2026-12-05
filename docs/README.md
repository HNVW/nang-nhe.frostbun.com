# Tài liệu dự án — Ứng dụng theo dõi "chuyện nhỏ" cho cặp đôi

Bộ tài liệu nghiệp vụ (PO/BA) và đặc tả chức năng, được xây từ 7 vòng elicitation.

---

## Đọc theo thứ tự

| # | File | Nội dung | Đối tượng |
|---|---|---|---|
| 00 | [`00-problem-brief.md`](./00-problem-brief.md) | Bài toán, hiện trạng, giả thuyết, rủi ro | PO, cả team |
| 01 | [`01-vision-scope.md`](./01-vision-scope.md) | Tầm nhìn, North Star, MVP in/out | PO, cả team |
| 02 | [`02-actors-permissions.md`](./02-actors-permissions.md) | Actor, ma trận quyền, unpair, edge case | BA, dev |
| 03 | [`03-glossary-data-dictionary.md`](./03-glossary-data-dictionary.md) | Thuật ngữ, data dictionary, streak | BA, dev |
| 04 | [`04-domain-model.md`](./04-domain-model.md) | ERD, entity, state machine, query | Dev |
| 05 | [`05-journey-story-map.md`](./05-journey-story-map.md) | Hành trình, story map, slice | PO, BA |
| 06 | [`06-user-stories-ac.md`](./06-user-stories-ac.md) | Story + AC Gherkin | Dev, QA |
| 07 | [`07-business-rules.md`](./07-business-rules.md) | Rule, decision table | Dev |
| 08 | [`08-nfr.md`](./08-nfr.md) | Kiến trúc, hiệu năng, bảo mật, pháp lý | Dev |
| 09 | [`09-screen-flow-spec.md`](./09-screen-flow-spec.md) | Màn hình, trạng thái, microcopy | Dev, design |
| 10 | [`10-analytics-release-checklist.md`](./10-analytics-release-checklist.md) | Event, DoR/DoD, release checklist | Cả team |
| 11 | [`11-feature-list.md`](./11-feature-list.md) | **Danh sách chức năng chốt** — 8 feature, 30 UC | Cả team |
| UC | [`usecases/`](./usecases/README.md) | **Đặc tả use case chi tiết** theo từng chức năng | Dev, QA |

---

## Nhật ký quyết định (Decision Log)

| # | Câu hỏi | Quyết định |
|---|---|---|
| Q1 | Hiện trạng thay thế | Không theo dõi gì + đôi khi nhắn tin đùa |
| Q2 | Ưu tiên giá trị | **Không tách được** — humor là UI, data là schema |
| Q3 | Thành công | Cả 2 log ≥ 5 ngày/tuần · streak ≥ 14 · có người xin dùng |
| Q4 | Người dùng đầu tiên | Chỉ mình + partner |
| Q5 | Ranh giới | Không chẩn đoán · không đùa về máu/đau · không chia sẻ bên thứ 3 · không ảnh · không ads |
| Q6 | Actor | Đúng 2 role đối xứng |
| Q7 | Quyền xem | Xem toàn bộ log realtime |
| Q8 | Unpair | Tách dữ liệu, giữ cá nhân |
| Q9 | Solo | Có solo, thiếu reaction |
| Q10 | Quyền xoá | Chỉ xoá log của mình |
| Q11 | Field bắt buộc | Loại + thời điểm |
| Q12 | Backdate | Không — chỉ log bây giờ |
| Q13 | Streak | Cả 2 cùng log trong ngày |
| Q14 | Xoá log & streak | Snapshot theo ngày |
| Q15 | Reaction | Emoji cố định (8 cái) |
| Q16 | Múi giờ | 0h–23:59 giờ VN (UTC+7) |
| Q17 | Chỉnh giờ | Không cho chỉnh |
| Q18 | Red flag | Chỉ ghi nhận, không cảnh báo |
| Q19 | Nhắc nhở | 3h/lần, cá nhân hoá |
| Q20 | Recap | So sánh 2 người + câu đùa + số ngày cùng log |
| Q21 | Khung nhắc | 8h–22h, tối đa 5 lần/ngày |
| Q22 | Riêng tư | Shared mặc định; private **không** tính streak |
| Q23 | Nền tảng | PO không quan tâm → BA chọn **PWA** (cost = 0) |
| Q24 | Đăng nhập | Google (Apple hoãn — phí $99/năm) |
| Q25 | Ngôn ngữ/tone | Tiếng Việt, bựa hơn |
| Q26 | Quyền dữ liệu | Xoá tài khoản + xoá toàn bộ log |
| Q27 | Log "cả hai" | Không — log 2 lần riêng |
| Q28 | Đo lường | Event nội bộ trong DB |
| Q29 | Done | 2 người dùng thật 7 ngày + đủ 8 chức năng |
| Q30 | Danh sách chức năng | Đủ F1–F8 (7 Must + F7 Should) |
| Q31 | Tên sản phẩm | **Nặng Nhẹ** |
| Q32 | Export | Xuất thủ công theo yêu cầu (7 ngày làm việc) |
| Q33 | Nhắc nhở | Should — làm sau core |
| Q34 | Reaction | Push ngay |
| Q35 | Consent | Consent lần đầu + disclaimer Settings |
| Q36 | SOLO | Hiện Streak/Recap nhưng khoá |
| Q37 | So sánh recap | Có toggle tắt |
| Q38 | Push từ người ấy | Reaction + log shared, mặc định bật, tắt riêng từng loại |

---

## Trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Discovery | ✅ Đủ |
| Scope MVP | ✅ Chốt 8 chức năng (7 Must + 1 Should) |
| Business rules | ✅ Chi tiết |
| Data model | ✅ Đủ để tạo schema |
| AC | ✅ Gherkin cho toàn bộ Must |
| NFR / kiến trúc | ✅ Có quyết định + assumption |
| Screen spec | ✅ Mức wireframe |
| Tên sản phẩm | ✅ **Nặng Nhẹ** (Q31) |
| Export dữ liệu | ✅ Xuất thủ công theo yêu cầu (Q32) — rủi ro thấp |
| Đặc tả use case | ✅ 30 UC trong `usecases/` |
| Đóng gói bàn giao | ✅ `nang-nhe-dev-handoff.zip` |

---

## Việc tiếp theo

1. Đọc `HANDOFF.md` để nắm phạm vi và thứ tự đọc.
2. Chốt nội dung copy — tên sản phẩm đã có: **Nặng Nhẹ** (bảng microcopy ở `09` §3).
3. Dev triển khai theo thứ tự F1 → F8 trong `11` §6; đặc tả từng luồng ở `usecases/`.
4. Dùng AC Gherkin trong `06` làm checklist nghiệm thu.
5. Chạy release checklist `10` §5 trước khi cho người ngoài dùng.
