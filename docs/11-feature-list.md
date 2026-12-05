# 11 — Danh sách chức năng (Feature List) — CHỐT

| | |
|---|---|
| **Sản phẩm** | **Nặng Nhẹ** |
| **Phiên bản** | v1.0 — chốt sau Vòng 7 |
| **Cập nhật** | 2026-12-02 |
| **Tổng** | 8 chức năng · 30 use case · 7 Must + 1 Should |

---

## 1. Danh sách chức năng

| ID | Chức năng | Ưu tiên | Use case | Story | Màn hình | Phụ thuộc |
|---|---|---|---|---|---|---|
| **F1** | Đăng nhập & Ghép đôi | **Must** | 4 | US-1.1 → 1.3 | S0, S1 | — |
| **F2** | Ghi nhận (Log) | **Must** | 4 | US-2.1 → 2.4 | S2, S3, S4 | F1 |
| **F3** | Dòng thời gian (Timeline) | **Must** | 3 | US-3.1 | S2 | F2 |
| **F4** | Reaction | **Must** | 3 | US-4.1 | S2 | F3 |
| **F5** | Streak | **Must** | 3 | US-5.1, 5.2 | S5 | F2 |
| **F6** | Recap & Share | **Must** | 3 | US-6.1, 6.2 | S6, S8 | F5 |
| **F7** | Nhắc nhở & push từ người ấy | **Should** | 4 | US-7.1, US-7.2 | S7 | F2 |
| **F8** | Tài khoản & Dữ liệu | **Must** | 7 | US-8.1, 8.2 | S7, S8 | F1 |

> **MVP = 7 Must + F7 Should.** Nếu F7 chưa xong, sản phẩm vẫn đủ giá trị; nhưng vì hiện trạng là "không theo dõi gì" (`00` §1), F7 là đòn bẩy tạo thói quen — nên làm ngay sau S3.

---

## 2. Quyết định chốt ở Vòng 7

| # | Vấn đề | Quyết định |
|---|---|---|
| Q30 | Danh sách chức năng | Đủ 8 chức năng F1–F8 |
| Q31 | Tên sản phẩm | **Nặng Nhẹ** |
| Q32 | Export dữ liệu | **Xuất thủ công khi có yêu cầu** (không có endpoint tự phục vụ) |
| Q33 | Nhắc nhở | **Should** — làm sau core |
| Q34 | Thông báo reaction | **Push ngay** |
| Q35 | Consent/disclaimer | **Consent lần đầu + disclaimer trong Settings** |
| Q36 | SOLO | **Hiện Streak/Recap nhưng khoá** + CTA mời |
| Q37 | So sánh trong recap | **Có toggle tắt** |

---

## 3. Quyết định BA bổ sung (PO đã uỷ quyền "không quan tâm công nghệ")

| # | Vấn đề | Quyết định | Lý do |
|---|---|---|---|
| D1 | Tên hiển thị | Lấy từ Google, sửa được trong Settings | Không thêm bước onboarding |
| D2 | Purge sau khi xoá | Soft delete 30 ngày rồi purge cứng | Cho phép đối soát, vẫn đảm bảo xoá |
| D3 | Streak giữa ngày | Hiện "chờ người ấy" thay vì cộng trước | Tránh streak ảo |
| D4 | Reaction spam | Push ngay mỗi reaction (đã chặn >10/phút); không hạn mức/ngày; ngoài 22h–08h → gộp digest 08:00 hôm sau | Chống làm phiền |
| D5 | Số log/ngày | Không giới hạn; UI gộp khi >5 log/ngày | Không chặn hành vi thật |
| D6 | Giới hạn note | 200 ký tự | Tránh lạm dụng & chi phí |
| D7 | Thời hạn xử lý yêu cầu export | 7 ngày làm việc | Cam kết tối thiểu trong Privacy |

---

## 4. Ngoài phạm vi (v1.1+)

| Chức năng | Lý do hoãn |
|---|---|
| Export tự phục vụ (CSV/JSON) | Chọn xuất thủ công (Q32) |
| Apple login | Phí $99/năm (phá cost = 0) |
| Push khi partner chưa pair | Chưa có giá trị |
| Widget / Shortcut | Sau khi core ổn |
| Biểu đồ xu hướng | Cần thêm thiết kế, chưa cần cho MVP |
| Đa ngôn ngữ | Chỉ tiếng Việt |
| Streak cá nhân | Phá nguyên tắc "streak là của cặp" |
| AI/LLM sinh câu đùa | Cost = 0 + rủi ro nội dung |
| Upload ảnh | Constitution cấm |
| Quảng cáo / subscription | Constitution cấm |

---

## 5. Traceability (Feature → Rule → Story → AC)

| Feature | BR | Story | AC file |
|---|---|---|---|
| F1 | BR-06, BR-07 | US-1.1–1.3 | `06` EPIC 1 |
| F2 | BR-01, BR-02, BR-04, BR-05, BR-11 | US-2.1–2.4 | `06` EPIC 2 |
| F3 | BR-05, BR-07 | US-3.1 | `06` EPIC 3 |
| F4 | BR-05 | US-4.1 | `06` EPIC 4 |
| F5 | BR-01, BR-02, BR-03, BR-04 | US-5.1, 5.2 | `06` EPIC 5 |
| F6 | BR-09, BR-12 | US-6.1, 6.2 | `06` EPIC 6 |
| F7 | BR-08, BR-13 | US-7.1, US-7.2 | `06` EPIC 7 |
| F8 | BR-06, BR-07 | US-8.1, 8.2 | `06` EPIC 8 |

---

## 6. Thứ tự build đề xuất

```
F1 → F2 → F3 → F4 → F5 → F6 → (F7) → F8
 │     │     │     │     │     │       │
 │     │     │     │     │     │       └ luôn làm song song từ sớm: consent, xoá
 │     │     │     │     │     └ recap cần streak có dữ liệu
 │     │     │     │     └ streak cần log
 │     │     │     └ reaction cần timeline
 │     │     └ timeline cần log
 │     └ log cần pair (hoặc solo)
 └ auth là nền
```

> **Ngoại lệ:** màn hình **consent** (F8/Pháp lý) và **điều khoản xoá** phải có trước khi cho người ngoài dùng — đừng để cuối.
