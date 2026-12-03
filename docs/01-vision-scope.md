# 01 — Vision & Scope (MVP)

| | |
|---|---|
| **Sản phẩm** | **Nặng Nhẹ** |
| **Phiên bản** | v1.0 |
| **Trạng thái** | Đã chốt phạm vi (Vòng 7) |
| **Cập nhật** | 2026-12-02 |

---

## 1. Vision statement

> Dành cho **cặp đôi** muốn theo dõi chuyện "đi nặng/đi nhẹ" mà không thấy nặng nề,
> **sản phẩm này** là một không gian riêng tư — vừa là trò đùa hằng ngày, vừa là nhật ký sức khoẻ có cấu trúc.
> **Khác với** Zalo (đùa nhưng không lưu, không phân tích) và app sức khoẻ (đủ dữ liệu nhưng chán),
> **sản phẩm của chúng tôi** khiến việc log trở thành **hành vi vui để quay lại**, và biến dữ liệu đó thành **điều gì đó có ích cho cả hai**.

---

## 2. Mục tiêu & thước đo (chốt ở Vòng 1)

**North Star:** *Số ngày/tuần mà **cả hai** người cùng log.*

| # | Mục tiêu | Ngưỡng thành công | Vì sao chọn |
|---|---|---|---|
| M1 | Thói quen | Cả 2 log **≥ 5 ngày/tuần** trong **2 tuần liên tiếp** | Đo retention ở cấp **cặp**, không phải DAU |
| M2 | Gắn kết | **Streak ≥ 14 ngày** | Đo sức mạnh cơ chế quay lại |
| M3 | Nhu cầu thật | **Có người ngoài xin dùng** | Tín hiệu duy nhất chống bias "tự làm tự chơi" |

> ⚠️ **Phát hiện cần bạn xác nhận:** M3 ("có người xin dùng") trong khi người dùng chỉ là *mình + partner* ⇒ nguồn duy nhất tạo ra M3 là **recap card chia sẻ ra ngoài**. Vì vậy **recap/share không phải nice-to-have — nó là feature bắt buộc của MVP**, nếu không M3 bất khả thi.

---

## 3. Phạm vi MVP

### ✅ In-scope (Must)

| # | Năng lực | Định nghĩa "xong" |
|---|---|---|
| 1 | **Pair onboarding** | Tạo couple → gửi lời mời → partner chấp nhận → 2 người thấy nhau |
| 2 | **Log 1 tap** | Tạo bản ghi ≤ 3 tap / ≤ 5 giây; có sửa, xoá, **ẩn riêng tư** |
| 3 | **Shared timeline** | Thấy toàn bộ log shared của partner realtime |
| 4 | **Reaction** | 8 emoji cố định, đổi/xoá được |
| 5 | **Streak** | Cả 2 cùng log trong ngày; snapshot 23:59 giờ VN |
| 6 | **Recap tuần (shareable)** | Tổng kết tuần + card ảnh **không chứa dữ liệu thật/định danh** |
| 7 | **Quyền dữ liệu** | Xoá toàn bộ log · Xoá tài khoản · Unpair |

### 🟡 Should (nếu dư nguồn lực)

- Nhắc nhở: 8h–22h, 3h/lần, tối đa 5 lần/ngày (Q19, Q21).
- Log khi offline, đồng bộ sau.
- Kỷ lục streak.

### ⚠️ Gap chưa chọn (cần quyết định)

- **Export dữ liệu CSV/JSON** — PO chưa chọn ở Q26, nhưng NĐ 13/2023 có quyền truy cập dữ liệu. Xem `10` mục O2.

### ❌ Out of scope (v1.1+)

- AI insight / dự đoán sức khoẻ.
- Upload ảnh, phân tích ảnh.
- Wearable / Apple Health / Google Fit.
- Chat trong app (đã có Zalo).
- Nhiều couple trong 1 tài khoản, social feed, leaderboard công khai.
- Đa ngôn ngữ, theme.
- Monetization (ads/subscription).

### 🚫 Out of scope **vĩnh viễn** (Constitution)

Xem `00-problem-brief.md` §5 — 5 điều cấm. Mọi feature vi phạm 1 trong 5 điều này bị loại **không cần bàn**.

---

## 4. Nguyên tắc thiết kế (dùng để phân xử feature)

1. **Humor là lớp UI, data là lớp schema.** Không đánh đổi cái này để lấy cái kia.
2. **Log nhanh là bất khả xâm phạm.** Mọi field thêm vào đều phải là *tuỳ chọn*.
3. **Mỗi feature phải trả lời được:** nó phục vụ *quan hệ* hay *dữ liệu*? Nếu không trả lời được → cắt.
4. **Riêng tư là mặc định.** Không có gì public trừ khi người dùng chủ động share card đã ẩn danh.
5. **Không chẩn đoán.** App chỉ *ghi nhận*, **không cảnh báo, không gợi ý đi khám** (Q18).
6. **Giọng điệu:** tiếng Việt, bựa nhưng không thô (Q25); cấm đùa về máu/đau/bệnh.

---

## 5. Actor (đã chốt ở Vòng 2 — chi tiết tại `02-actors-permissions.md`)

| Actor | Quyền |
|---|---|
| **User A / User B** | Đối xứng hoàn toàn: log của mình, **xem toàn bộ log của partner realtime**, reaction, streak, recap |
| **Người xem recap** | **Không phải actor** — chỉ nhận ảnh card tĩnh đã ẩn danh, không truy cập hệ thống |

> Không có role thứ 3 trong hệ thống. Trạng thái **SOLO** (chưa pair) vẫn dùng được nhưng thiếu reaction/streak chung.

---

## 6. Glossary seed (sẽ mở rộng ở `03-glossary`)

| Thuật ngữ | Định nghĩa tạm |
|---|---|
| **Couple** | Nhóm 2 người đã pair, chia sẻ dữ liệu với nhau |
| **Log / Event** | Một lần ghi nhận đi đại/tiểu tiện |
| **Bristol type** | Thang 1–7 mô tả hình dạng phân (chuẩn BSFS) — dùng làm field tuỳ chọn |
| **Streak** | Số ngày liên tiếp thoả điều kiện streak |
| **Recap** | Bản tổng kết tuần, có bản chia sẻ ẩn danh |
| **Red flag** | Dấu hiệu cần nhắc người dùng đi khám (không chẩn đoán) |

---

## 7. Câu hỏi mở

- [ ] Tên sản phẩm & tone of voice (cần trước khi làm UI).
- [ ] Định nghĩa chính xác của "một log hợp lệ" (field nào bắt buộc?).
- [ ] Streak tính theo múi giờ nào? Reset lúc mấy giờ?
- [ ] Recap card chứa gì để vừa hài vừa không lộ dữ liệu?
