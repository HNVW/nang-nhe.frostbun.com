# Nặng Nhẹ

Nhật ký "chuyện nhỏ" cho một cặp đôi: log một chạm, timeline chung, reaction, streak, recap tuần có card
chia sẻ ẩn danh, và quyền kiểm soát dữ liệu của chính mình. Chạy trên một Cloudflare Worker: Cloudflare
Access là đăng nhập, D1 là dữ liệu, Web Push cho nhắc nhở, cron của Worker cho chốt streak và nhắc.

Đặc tả nghiệp vụ nằm trong [`docs/`](./docs/) và [`HANDOFF.md`](./HANDOFF.md); đây là bản triển khai MVP
(các chức năng Must + F7 Should).

## Có gì ở đây

| Mảnh | Ở đâu | Ghi chú |
| --- | --- | --- |
| Đăng nhập | `src/index.ts` `fetch` | Cloudflare Access chèn email đã xác thực; app không có mật khẩu riêng. `DEV_EMAIL` thay header khi chạy local. |
| Consent | `POST /api/consent` | Chặn ở client và ở Worker: chưa đồng ý thì không log, không ghép đôi. Version đổi thì hỏi lại. |
| Ghép đôi | `/api/invites`, `/api/invites/:token/accept` | Link `/i/<token>`, hạn 7 ngày, một lời mời pending/user, chặn tự mời, chặn khi đã paired, hai người cùng mời thì chỉ tạo một cặp. |
| Log | `/api/events` | `logged_at` luôn là giờ server (Q17); ngoại lệ duy nhất là log offline mang `clientId` + giờ bấm, được kẹp trong 7 ngày. Double-tap 3 giây bị bỏ qua; retry idempotent theo `clientId`. |
| Timeline | `GET /api/timeline` | Scope `all` = cặp đang active (shared của cả hai + private của mình); `mine` = mọi log của mình. Cursor theo `logged_at`. Client hỏi mỗi 3 giây khi tab hiển thị. |
| Reaction | `PUT·DELETE /api/events/:id/reaction` | 8 emoji cố định, một reaction/người/log, chọn lại emoji cũ = bỏ. |
| Streak | `GET /api/streak`, cron 23:59 VN | Ngày UTC+7, cả hai cùng có ≥1 log shared thì +1; snapshot thắng event khi đọc, nên xoá hôm sau không đổi lịch sử. Ngày thiếu được chốt bù khi đọc (idempotent). |
| Recap | `GET /api/recap` | Mặc định tuần hiện tại (T2–CN), cộng dồn đến hôm nay; `?week=` xem tuần đã kết thúc. ≥3 ngày có log mới mở card; câu đùa chọn theo seed `couple+tuần`. Card PNG 1080×1350 vẽ ở client, chỉ có "Bạn/Người ấy", số ngày và tỉ số tương đối. |
| Nhắc nhở | cron mỗi giờ | Khung giờ và tần suất của từng người; bỏ qua nếu vừa log trong `interval_hours`; tối đa `max_per_day`; bị kẹp theo số slot thực của khung giờ. |
| Reaction push | `notifyPartner` | Tắt được; mỗi reaction mới đều push; không gửi 22h–08h (gộp digest 08:00 hôm sau); spam >10/phút bị chặn ở route. |
| Log push | `notifyPartner` | Chỉ log `shared` mới báo cho người ấy, không báo cho người ghi; tắt được; mỗi log một push, không hạn mức; ngoài 22h–08h gộp vào **một** digest 08:00 (chung với reaction). |
| Unpair / xoá | `/api/couple/unpair`, `/api/logs`, `/api/account` | Unpair idempotent, mất quyền xem ngay, reaction giữa hai người bị xoá. Xoá tài khoản để lại tombstone nên không thể đăng nhập lại; purge cứng sau 30 ngày. |
| Xuất dữ liệu | `POST /api/export-request` | Hàng đợi thủ công (Q32), một yêu cầu mở/người; cam kết 7 ngày làm việc. |
| PWA | `public/manifest.webmanifest`, `public/sw.js` | Push, trang offline, precache manifest+icon (lý do ở chú thích trong `sw.js`). |
| Phản hồi trong app | `public/index.html` (`toast`, `askConfirm`), `public/i18n.js` | Toast là `popover` nên vẫn đọc được khi một `<dialog>` đang mở. Không dùng `alert`/`confirm`/`prompt` của trình duyệt. Mọi chuỗi hiển thị đi qua `t()`; lỗi API ánh xạ qua `ERROR_KEYS`. |

## Cài đặt

`wrangler.jsonc` là chỗ duy nhất chứa giá trị của tài khoản: `database_id` và `routes`. D1 đã được tạo
(`e56a29cd-404e-48b4-8225-63639f943715`); schema chưa apply lên remote:

```
bun run db:migrate     # wrangler d1 migrations apply nang-nhe --remote
```

Tạo D1 mới (nếu đổi account/region) bằng tay, gần người dùng, rồi dán id vào `wrangler.jsonc`:

```
bun run db:create      # wrangler d1 create nang-nhe
```

Cloudflare Access: tạo application cho hostname, policy = những người được vào. Access chèn
`Cf-Access-Authenticated-User-Email`; Worker dùng đúng header đó.

Push (tuỳ chọn — thiếu secret thì push im lặng, mọi thứ khác vẫn chạy):

```
bunx wrangler secret put VAPID_PUBLIC_KEY
bunx wrangler secret put VAPID_PRIVATE_KEY
bunx wrangler secret put VAPID_SUBJECT   # contact URI, ví dụ https://nang-nhe.frostbun.com
```

`VAPID_SUBJECT` là `sub` của VAPID JWT (RFC 8292): URI liên hệ cho nhà cung cấp push, không phải kênh
thông báo. Sinh cặp khoá bằng `bunx web-push generate-vapid-keys`.

Cron đã khai trong `wrangler.jsonc` (giờ UTC, ghi kèm giờ VN): nhắc mỗi giờ, digest 08:00, chốt ngày
23:59. Recap không có cron riêng: tab tính tuần hiện tại khi đọc.

## Local

```
bun install
bun run db:migrate:local
cp .dev.vars.example .dev.vars   # DEV_EMAIL=ban@example.com
bun run dev
```

`bun run check` typecheck; `bun test` chạy test logic ngày/streak và test end-to-end của Worker trên một
D1 shim `bun:sqlite` đọc đúng file migration — không cần tài khoản Cloudflare hay mạng.

## Kiểm thử

- `src/core.test.ts` — ngày UTC+7, tuần bắt đầu thứ Hai, số slot nhắc, recurrence streak (snapshot thắng
  event, reset không kế thừa streak cũ).
- `src/worker.test.ts` — consent, log 1 chạm + double tap, log offline idempotent, validate field theo type,
  quyền xem/sửa/xoá giữa hai người, private không tính streak, reaction, streak chốt bù, xoá toàn bộ log,
  recap + toggle so sánh, settings, xuất dữ liệu, xoá tài khoản.

## Ghi chú thiết kế

- **Realtime không dùng socket.** Hai người dùng; client hỏi timeline mỗi 3 giây khi tab đang hiển thị,
  đủ mục tiêu ≤3s của `docs/08-nfr.md` mà không thêm Durable Object.
- **Snapshot thắng event khi đọc.** Đó là cách BR-03 ("xoá hôm sau không đổi streak đã chốt") được giữ.
- **Streak reset là mốc, không phải xoá.** `couples.reset_on` chặn việc cộng dồn từ trước khi xoá dữ liệu;
  snapshot cũ vẫn còn để đối soát.
- **Log offline mang giờ bấm.** Đây là ngoại lệ duy nhất của Q17, và nó bị kẹp trong 7 ngày / +5 phút.
- **Không ảnh, không R2.** Constitution cấm media; avatar là chữ cái đầu của tên.
- **Không socket, không Supabase.** `docs/08-nfr.md` đề xuất Supabase + Google OAuth; template chạy
  Cloudflare Access + D1 + cron của Worker, nên bản này giữ template: Access là danh tính, D1 là dữ liệu,
  polling 3 giây thay cho realtime subscription. Chi phí vẫn bằng 0 và không có dịch vụ thứ ba.
- **Một ngôn ngữ.** Tiếng Việt, không có switcher; chuỗi nằm trong `public/i18n.js`.
