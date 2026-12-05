# 06 — User Stories & Acceptance Criteria

| | |
|---|---|
| **Phiên bản** | v1.0 (dev code được) |
| **Cập nhật** | 2026-12-02 |
| **Format** | Gherkin — mỗi AC là 1 test case |

> Quy ước: `Must` = bắt buộc MVP · `Should` = nếu dư · Mọi story phải qua **DoR** trước khi dev nhận (xem `10`).

---

## EPIC 1 — Đăng nhập & Ghép đôi

### US-1.1 — Đăng nhập bằng Google `Must`

**Là** người mới, **tôi muốn** đăng nhập 1 chạm bằng Google **để** không phải nhớ mật khẩu.

```gherkin
Scenario: Đăng nhập lần đầu
  Given tôi chưa có tài khoản
  When tôi bấm "Tiếp tục với Google" và chọn tài khoản
  Then hệ thống tạo User mới với email + display_name từ Google
  And tôi được đưa tới màn hình Onboarding
  And trạng thái của tôi là SOLO

Scenario: Đăng nhập lại
  Given tôi đã có tài khoản
  When tôi đăng nhập bằng cùng tài khoản Google
  Then tôi vào thẳng Timeline (nếu đang PAIRED) hoặc Onboarding (nếu SOLO)

Scenario: Người dùng huỷ ở màn hình Google
  When tôi đóng cửa sổ đăng nhập
  Then tôi vẫn ở màn hình Login, không có lỗi
```

### US-1.2 — Gửi lời mời ghép đôi `Must`

```gherkin
Scenario: Tạo và gửi lời mời
  Given tôi đang SOLO
  When tôi bấm "Mời người ấy"
  Then hệ thống tạo Invite (status=pending, hết hạn sau 7 ngày)
  And hiển thị link chia sẻ + nút "Sao chép"
  And trạng thái của tôi là INVITED

Scenario: Gửi lại lời mời
  Given tôi đã có 1 lời mời đang pending
  When tôi bấm "Gửi lại"
  Then lời mời cũ bị huỷ và tạo lời mời mới

Scenario: Lời mời hết hạn
  Given lời mời đã quá 7 ngày
  When tôi mở màn hình Onboarding
  Then hiển thị "Lời mời đã hết hạn" và nút "Tạo lời mời mới"
```

### US-1.3 — Chấp nhận lời mời `Must`

```gherkin
Scenario: Người được mời chưa có tài khoản
  Given tôi mở link mời trên thiết bị chưa đăng nhập
  When tôi đăng nhập Google thành công
  Then hệ thống tự động chấp nhận lời mời
  And tạo Couple (status=active) chứa cả 2 người
  And cả 2 thấy màn hình "Đã ghép đôi"

Scenario: Người được mời đã có tài khoản SOLO
  Given tôi đã có tài khoản và đang SOLO
  When tôi mở link mời
  Then hiển thị xác nhận "Ghép đôi với <tên>?"
  When tôi bấm "Đồng ý"
  Then tạo Couple và chuyển cả 2 sang PAIRED

Scenario: Tự mời chính mình
  Given tôi mở link mời do chính mình tạo
  Then hệ thống báo "Bạn không thể ghép đôi với chính mình"
  And không tạo Couple

Scenario: Hai người cùng mời nhau
  Given A đã gửi lời mời cho B và B đã gửi lời mời cho A
  When một trong hai chấp nhận
  Then chỉ tạo đúng 1 Couple, lời mời còn lại tự động cancelled

Scenario: Người đã PAIRED nhận lời mời khác
  Given tôi đang PAIRED
  When tôi mở link mời của người khác
  Then hệ thống báo "Bạn đang ghép đôi với người khác"
  And gợi ý "Huỷ ghép đôi trước" (không tự động huỷ)
```

---

## EPIC 2 — Ghi nhận (Log)

### US-2.1 — Log nhanh 1 tap `Must`

```gherkin
Scenario: Log Đại
  Given tôi đang ở Timeline
  When tôi bấm nút "Đại"
  Then hệ thống tạo Event(type=stool, visibility=shared, logged_at=now)
  And Event xuất hiện ngay đầu Timeline của cả 2 trong ≤ 1 giây
  And tôi thấy phản hồi xác nhận (không cần màn hình mới)

Scenario: Log Tiểu
  Given tôi đang ở Timeline
  When tôi bấm nút "Tiểu"
  Then hệ thống tạo Event(type=urine, visibility=shared, logged_at=now)

Scenario: Log khi đang SOLO
  Given tôi đang SOLO
  When tôi bấm "Đại"
  Then Event được tạo với couple_id = null
  And chỉ mình tôi thấy
  And không có streak chung

Scenario: Bấm nhầm 2 lần liên tiếp
  Given tôi vừa log cách đây < 3 giây
  When tôi bấm lại cùng loại
  Then hệ thống bỏ qua lần bấm thứ 2 (debounce)
  And không tạo Event trùng
```

### US-2.2 — Thêm chi tiết (tuỳ chọn) `Must`

```gherkin
Scenario: Thêm Bristol cho log Đại
  Given tôi vừa tạo log type=stool
  When tôi mở "Thêm chi tiết" và chọn Bristol = 4
  Then Event được cập nhật bristol_type=4
  And vẫn giữ nguyên logged_at

Scenario: Không cho chọn Bristol cho log Tiểu
  Given Event có type=urine
  Then màn hình chi tiết KHÔNG hiển thị Bristol
  And nếu gọi API với bristol_type → trả lỗi 422

Scenario: Bộ màu thay đổi theo loại
  Given tôi đang thêm chi tiết cho log type=stool
  Then danh sách màu là bộ của phân (nâu, xanh, vàng, đen, đỏ)
  Given tôi đang thêm chi tiết cho log type=urine
  Then danh sách màu là bộ nước tiểu (trong → nâu)
```

### US-2.3 — Sửa và xoá log `Must`

```gherkin
Scenario: Sửa chi tiết log của mình
  Given Event thuộc về tôi
  When tôi sửa note/color/bristol/urgency/pain
  Then Event cập nhật, partner thấy thay đổi (nếu shared)

Scenario: Không sửa được thời gian
  Given tôi mở màn hình sửa
  Then trường thời gian chỉ hiển thị, không cho chỉnh

Scenario: Không sửa/xoá log của partner
  Given Event thuộc về partner
  Then tôi không thấy nút Sửa/Xoá
  And API từ chối với lỗi 403

Scenario: Xoá log
  Given Event thuộc về tôi
  When tôi bấm Xoá và xác nhận
  Then Event biến mất khỏi Timeline của cả 2
  And reaction trên Event bị xoá theo
  And nếu đây là log duy nhất của tôi trong ngày và chưa snapshot → streak ngày đó không tăng
```

### US-2.4 — Ẩn log (private) `Must`

```gherkin
Scenario: Tạo log riêng tư
  Given tôi chọn "Chỉ mình tôi thấy" khi log
  Then Event có visibility=private
  And partner KHÔNG thấy Event này
  And Event này KHÔNG được tính vào streak chung

Scenario: Chuyển shared → private
  Given Event đang shared và partner đã từng thấy
  When tôi chuyển sang private
  Then partner mất quyền xem ngay lập tức
  And nếu chưa snapshot, streak ngày đó được tính lại
  And tôi thấy cảnh báo: "Chuyển sang riêng tư có thể làm giảm streak"
```

---

## EPIC 3 — Timeline

### US-3.1 — Xem timeline chung realtime `Must`

```gherkin
Scenario: Partner vừa log
  Given cả 2 đang PAIRED
  When partner tạo log shared
  Then Timeline của tôi cập nhật trong ≤ 3 giây (realtime)
  And hiển thị: avatar, loại, giờ, emoji reaction nếu có

Scenario: Thứ tự timeline
  Then các Event sắp xếp theo logged_at giảm dần

Scenario: Lọc của tôi
  When tôi bật bộ lọc "Chỉ của tôi"
  Then chỉ hiển thị Event của tôi (gồm cả private)

Scenario: Timeline trống
  Given chưa có Event nào
  Then hiển thị empty state: minh hoạ + CTA "Log lần đầu"
```

---

## EPIC 4 — Reaction

### US-4.1 — Thả reaction `Must`

```gherkin
Scenario: Thả emoji lên log partner
  Given Event của partner đang hiển thị
  When tôi chọn 1 trong 8 emoji cố định
  Then Reaction được tạo
  And partner nhận thông báo (nếu đã bật)

Scenario: Đổi reaction
  Given tôi đã thả 💩 lên Event
  When tôi chọn 🔥
  Then 💩 bị thay bằng 🔥 (không cộng dồn)

Scenario: Xoá reaction
  Given tôi đã thả emoji
  When tôi bấm lại emoji đó
  Then Reaction bị xoá

Scenario: Không react log private của mình
  Given Event là private của tôi
  Then tôi vẫn react được, nhưng partner không thấy cả log lẫn reaction
```

---

## EPIC 5 — Streak

### US-5.1 — Hiển thị streak `Must`

```gherkin
Scenario: Cả 2 cùng log trong ngày
  Given hôm nay cả A và B đều có ≥1 log shared
  Then streak hiển thị tăng thêm 1 so với hôm qua

Scenario: Một người chưa log
  Given hôm nay chỉ A có log shared
  Then streak hiển thị số của ngày hôm qua, kèm trạng thái "chờ B" (chưa chốt)

Scenario: Mất streak
  Given hôm qua cả 2 không log
  Then streak hiển thị 0
```

### US-5.2 — Chốt streak cuối ngày `Must`

```gherkin
Scenario: Snapshot 23:59
  Given đến 23:59 giờ VN
  Then hệ thống ghi StreakSnapshot cho ngày hôm đó
  And streak_value = (a_logged AND b_logged) ? hôm qua + 1 : 0

Scenario: Xoá log sau khi đã snapshot
  Given log của ngày hôm qua đã được snapshot
  When hôm nay tôi xoá log đó
  Then streak của ngày hôm qua KHÔNG thay đổi

Scenario: Chưa đủ dữ liệu (couple mới)
  Given couple mới pair hôm nay
  Then streak bắt đầu từ ngày đầu tiên cả 2 cùng log
```

---

## EPIC 6 — Recap tuần & Share

### US-6.1 — Xem recap tuần `Must`

```gherkin
Scenario: Recap có đủ dữ liệu
  Given tuần trước couple có ≥ 3 ngày có log
  When tôi mở tab Recap vào thứ 2
  Then hiển thị: số ngày cả 2 cùng log, so sánh số lần của 2 người, 1 câu nhận xét vui

Scenario: Recap chưa đủ dữ liệu
  Given tuần trước có < 3 ngày có log
  Then hiển thị "Tuần này chưa đủ dữ liệu để làm recap" + CTA log thêm

Scenario: Chỉ xem recap của couple mình
  Then không có cách nào xem recap của couple khác
```

### US-6.2 — Share card ẩn danh `Must`

```gherkin
Scenario: Tạo card
  Given tôi đang xem Recap
  When tôi bấm "Chia sẻ"
  Then hệ thống render card ảnh với:
    | Được phép | Không được phép |
    | "Bạn" và "Người ấy" | Tên thật, avatar, email |
    | Tỉ số tương đối | Số lần tuyệt đối, giờ giấc |
    | Số ngày cùng log | Loại đại/tiểu chi tiết |
    | Câu đùa | Bristol, màu, ghi chú |
  And card KHÔNG chứa link truy cập dữ liệu

Scenario: Chia sẻ ra ngoài
  When tôi chọn "Lưu ảnh" hoặc "Chia sẻ"
  Then ảnh được tạo và chia sẻ qua share sheet của hệ điều hành
  And hệ thống không yêu cầu đăng nhập để xem ảnh
```

---

## EPIC 7 — Nhắc nhở `Should`

### US-7.1 — Nhắc theo khung giờ `Should`

```gherkin
Scenario: Nhắc trong khung 8h–22h
  Given tôi bật nhắc nhở (mặc định: 3h/lần, tối đa 5 lần/ngày)
  And hôm nay tôi chưa log trong 3 giờ gần nhất
  When đến khung giờ kế tiếp (08, 11, 14, 17, 20)
  Then tôi nhận 1 thông báo
  And tổng số thông báo trong ngày ≤ 5

Scenario: Không nhắc ngoài khung
  Given đang là 23:30
  Then không gửi thông báo

Scenario: Tôi đã log gần đây
  Given tôi vừa log cách đây 1 giờ
  When đến khung nhắc
  Then bỏ qua lần nhắc đó
```

### US-7.2 — Báo khi người ấy ghi log `Should`

```gherkin
Scenario: Partner ghi log shared
  Given tôi bật "Thông báo khi người ấy ghi log"
  And người ấy tạo một log shared
  When trong khung 08:00–22:00 và hôm nay chưa đủ 3 push log
  Then tôi nhận 1 thông báo, nội dung không chứa chi tiết log
  And người ấy không nhận thông báo về log của chính mình

Scenario: Log riêng tư
  Given người ấy log với visibility=private
  Then tôi không nhận thông báo
  And log đó không xuất hiện trên timeline của tôi

Scenario: Vượt 3 push log trong ngày
  Given hôm nay tôi đã nhận 3 push log
  When người ấy ghi thêm log
  Then không có push ngay
  And 08:00 hôm sau tôi nhận 1 digest nói tổng số lần đã xảy ra

Scenario: Ngoài khung giờ
  Given đang là 23:00
  When người ấy ghi log
  Then không có push ngay
  And 08:00 hôm sau tôi nhận digest

Scenario: Tôi tắt công tắc
  Given tôi tắt "Thông báo khi người ấy ghi log"
  When người ấy ghi log
  Then tôi không nhận push hay digest
```

---

## EPIC 8 — Tài khoản & Ghép đôi `Must`

### US-8.1 — Huỷ ghép đôi (unpair)

```gherkin
Scenario: Unpair
  Given couple đang active
  When tôi xác nhận "Huỷ ghép đôi"
  Then couple → unpaired
  And tôi mất quyền xem log của partner ngay lập tức
  And tôi giữ toàn bộ log của mình
  And streak chung reset
  And reaction giữa 2 người bị xoá
  And cả 2 chuyển về SOLO

Scenario: Cả 2 unpair cùng lúc
  Then thao tác thứ 2 không gây lỗi (idempotent)
```

### US-8.2 — Xoá tài khoản

```gherkin
Scenario: Xoá tài khoản
  Given tôi ở Settings
  When tôi bấm "Xoá tài khoản" và xác nhận 2 lần
  Then toàn bộ Event, Reaction, Setting của tôi bị xoá
  And couple (nếu có) chuyển unpaired
  And partner mất quyền xem dữ liệu của tôi
  And tôi bị đăng xuất, không thể đăng nhập lại bằng tài khoản đó

Scenario: Xoá toàn bộ log nhưng giữ tài khoản
  When tôi bấm "Xoá toàn bộ dữ liệu log"
  Then tất cả Event của tôi bị xoá
  And streak reset
  And tài khoản vẫn dùng được
```

---

## Ma trận truy vết (Story → Rule)

| Story | Rule liên quan |
|---|---|
| US-2.1, US-2.4, US-5.2 | BR-02, BR-04, BR-11 |
| US-2.3, US-8.1 | BR-03, BR-06 |
| US-6.2 | BR-09 |
| US-7.1 | BR-08 |
| US-1.3, US-8.1 | BR-06, BR-07 |
