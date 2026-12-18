# BÁO CÁO SỬA REPO GhienCauLong (nhánh `fix-audit-1812`)

Ngày thực hiện: 18/12/2026

## 1. Danh sách file đã thay đổi / tạo mới

### File đã sửa
- `index.html`:
  - Mục A: Gỡ toàn bộ SDK đám mây cũ, cổng đăng nhập giả, biến/hàm xác thực cũ; chỉ mở `#quantri-gcl82` khi `GET /api/ping` trả `{ ok: true, app: "gcl-admin" }` trên localhost (`localAdminReady`); ẩn `.footer-admin-link` mặc định và chỉ hiện khi `localAdminReady === true`.
  - Mục C: Thêm nút `💾 LƯU VÀO data.json`, gọi `syncCurrentFormToAppData()` + `buildCleanData(appData)` + `POST /api/save-data`, cảnh báo `beforeunload` khi chưa lưu; nối `handleImageFilePicker` và `handleGearFilePicker` với `POST /api/upload-image` (có dự phòng luồng cũ khi lỗi); cập nhật chữ hướng dẫn, thanh xem trước và toast khi chạy server cục bộ.
  - Mục D: Thêm `buildCleanData()`, `isTemporaryAthleteId()`, `ID_ALIAS`; đổi id mặc định khi thêm VĐV mới thành `vdv-moi`; chỉ tự đổi `#f-ath-id` khi đang là id tạm; hỗ trợ alias cũ trong `findAthleteByIdOrSlug()`.
  - Mục F: Đặt `document.title = DEFAULT_TITLE` ở mọi nhánh không phải VĐV trong `handleHashChange()` và nhánh không tìm thấy VĐV trong `renderAthleteDetail()`; thêm `og:image`, `og:url`, favicon; đổi `src` tĩnh của `#channel-avatar` sang `./images/avt-ghiencaulong.jpg`.
  - Mục G: Chừa chỗ `GA4_ID`, `META_PIXEL_ID` (chỉ nạp ngoài localhost khi khác rỗng), gắn `data-gcl-item`, `data-gcl-section`, `data-gcl-athlete` (đã escape) trên 6 template link Shopee và 1 listener `click` (capture) gọi `gtag`/`fbq` an toàn.
- `public/data.json`:
  - Mục E: Cắt khoảng trắng 2 đầu của 69 chuỗi; đổi 3 id (`tuyen-thu-moi` → `chen-long`, `tuyen-thu-moi-2` → `soh-wooi-yik`, `tuyen-thu-moi-3` → `lin-chun-yi`); điền `discipline = "Đơn Nam"` cho KENTO MOMOTA, LEE ZII JIA, SHI YU QI; sửa 3 tên đồ lỗi chính tả (AARON CHIA VỢT/CƯỚC, KIM WON HO CƯỚC); sửa `category` cho `MIZUNO GATE SKY PLUS` (`Giày`) và `bs-3` (`Phụ kiện`); sửa câu tuyệt đối ở `bs-1` và 1 mục beginner.
- `package.json`: Thêm script `"admin": "node admin-server.mjs"` và đổi `"build": "node scripts/check-data.mjs && vite build"`.
- `.gitignore`: Thêm `backup/`.

### File tạo mới
- `admin-server.mjs`: Server quản trị cục bộ (chỉ dùng module Node có sẵn, chỉ listen `127.0.0.1`, mặc định cổng `5199`), phục vụ tĩnh `index.html` + `public/`, bảo vệ Host/Origin/Content-Type cho `/api/*`, hỗ trợ `GET /api/ping`, `POST /api/save-data` (validate + sao lưu giữ 30 bản + ghi nguyên tử), `POST /api/upload-image` (kiểm chữ ký JPEG/PNG/WEBP, đổi `.jfif` → `.jpg`, không ghi đè), tự mở trình duyệt trên Windows, xử lý `EADDRINUSE`.
- `scripts/check-data.mjs`: Export `validateData(data)` và chạy trực tiếp để kiểm tra `public/data.json` trước khi build/deploy.
- `scripts/test-admin.mjs`: Script tự động kiểm tra T1–T6 trên thư mục tạm.
- `.gitattributes`: Ép `*.bat text eol=crlf`.
- `MO_QUAN_TRI_GCL.bat`: File bấm đúp mở server quản trị trên Windows (CRLF, ASCII).
- `DANG_LEN_WEB.bat`: File bấm đúp kiểm tra nhánh `main`, validate `public/data.json`, commit/pull/push thư mục `public` (CRLF, ASCII).
- `HUONG_DAN_QUAN_TRI.md`: Hướng dẫn ngắn (19 dòng) cho chủ repo.
- `BAO_CAO_SUA.md`: File báo cáo này.

## 2. Ghi chú dữ liệu & phần thừa chưa xóa ở lượt này

- **Link SOH WOOI YIK (mục E.7):** 4 link của Soh trùng hệt link của Aaron Chia dù tên đồ khác; chủ repo sẽ gửi link mới.
- **Phần thừa của mẫu AI Studio chưa xóa ở lượt này (theo mục 3):**
  - Thư mục `src/` (React/Tailwind không được `index.html` nạp tới).
  - Các file `README.md`, `metadata.json`, `.env.example`, `tsconfig.json`.
  - Các thư viện thừa trong `package.json`: `@google/genai`, `express`, `react`, `react-dom`, `lucide-react`, `motion`, `dotenv`, `tsx`, `@types/express`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `autoprefixer`.
  - Hơn 30 ảnh `.jfif` và ảnh cũ `public/images/channel_avatar.jpg` (633 KB) trong `public/images/` vẫn được giữ nguyên.

## 3. Kết quả kiểm tra (T1 → T13)

| Mục | Lệnh đã chạy | Kết quả | Trạng thái |
|---|---|---|---|
| T1 | `node scripts/test-admin.mjs` | `GET /api/ping` → `200`, `{"ok":true,"app":"gcl-admin"}` | ĐẠT |
| T2 | `node scripts/test-admin.mjs` | `GET /` → `200` (có `<title>`); `GET /data.json` khớp file tạm; `GET /images/aaron-chia-cuoc.webp` → `200`; `GET /../package.json` → `403`; `GET /%2e%2e/package.json` → `403` | ĐẠT |
| T3 | `node scripts/test-admin.mjs` | `POST /api/save-data` hợp lệ → `200`, file tạm đổi tên thành `"LIN DAN TEST"`, thư mục backup tạm có `1` file | ĐẠT |
| T4 | `node scripts/test-admin.mjs` | `POST /api/save-data` với `{}` → `400`, file tạm không đổi byte nào (`fileUnchanged=true`) | ĐẠT |
| T5 | `node scripts/test-admin.mjs` | `Content-Type: text/plain` → `403`; `Origin: http://evil.example` → `403` | ĐẠT |
| T6 | `node scripts/test-admin.mjs` | Upload `Ảnh Thử.jfif` lần 1 → `200` (`./images/anh-thu.jpg`); lần 2 → `200` (`./images/anh-thu-2.jpg`); `.txt` → `400`; PNG giả sai chữ ký → `400` | ĐẠT |
| T7 | `node scripts/check-data.mjs` trên file thật và bản tạm có link `" javascript:alert(1)"` | File thật thoát mã `0`; bản tạm thoát mã `1` (`Link khong bat dau bang "https://" tai bestsellers[0].link`) | ĐẠT |
| T8 | `npm.cmd run build` + kiểm thư mục `dist/` | Build thành công (mã `0`); `dist/` chỉ có `assets`, `data.json`, `images`, `index.html`, `privacy.html`, `terms.html`, `tiktok-privacy.html`, `tiktokiCrRxSYXC73c2BreZb5VH0q0sXUEKscu.txt`; không có `admin-server.mjs`, `*.bat`, `backup`, `scripts` | ĐẠT |
| T9 | Quét toàn repo (trừ `.git`, `node_modules`, `dist`) tìm 5 chuỗi bị cấm của mục T9 | `0` kết quả khớp | ĐẠT |
| T10 | Script Node kiểm `public/data.json` so với `git show main:public/data.json` | 28 VĐV, 21 bestsellers, 4 beginners; 0 chuỗi dư khoảng trắng 2 đầu; 0 id bắt đầu `tuyen-thu-moi`; 3 VĐV mục E.3 đều có `discipline = "Đơn Nam"`; 4 link Soh giống hệt `main` sau trim; toàn bộ 137 link Shopee giống hệt `main` sau trim | ĐẠT |
| T11 | Script Node đọc `MO_QUAN_TRI_GCL.bat` và `DANG_LEN_WEB.bat` | Cả 2 file có `hasNonAscii: false`, `bareLF: false`, `endsWithCRLF: true` | ĐẠT |
| T12 | Đọc lại `index.html` + kiểm cú pháp `<script>` bằng `new Function` | Đạt cả 5 ý (a)–(e), chi tiết dòng code bên dưới; cú pháp JS hợp lệ | ĐẠT |
| T13 | `git commit` trên nhánh `fix-audit-1812` (không push) | Đã commit trên `fix-audit-1812`, chưa push, chưa merge vào `main` | ĐẠT |

### Chi tiết căn cứ dòng code cho T12 (trong `index.html`)
- **(a) `#quantri-gcl82` khi `/api/ping` lỗi thì về trang chủ:**
  - `checkLocalAdmin()` (dòng 3415–3452): đặt `localAdminReady = false` mặc định và khi fetch `/api/ping` lỗi hoặc JSON không khớp `{ ok: true, app: "gcl-admin" }`.
  - `isAdminAuthenticated()` (dòng 5225–5227): trả về `localAdminReady`.
  - `renderAdminAuthView()` (dòng 5230–5243): khi `!isAdminAuthenticated()` thì ẩn `#admin-main-panel` và gọi `switchRoute('')` (dòng 5241).
- **(b) Footer chỉ hiện link Quản trị khi `localAdminReady`:**
  - CSS `.footer-admin-link` (dòng 1271–1273): đặt mặc định `display: none;`.
  - HTML footer (dòng 2724): `<a href="#quantri-gcl82" class="footer-admin-link">`.
  - Trong `checkLocalAdmin()` (dòng 3430–3432): `el.style.display = localAdminReady ? 'inline-flex' : 'none';`.
- **(c) `findAthleteByIdOrSlug('tuyen-thu-moi-2')` trả về SOH WOOI YIK:**
  - `ID_ALIAS` (dòng 3492–3496): ánh xạ `"tuyen-thu-moi-2": "soh-wooi-yik"`.
  - `findAthleteByIdOrSlug()` (dòng 3499–3515): sau bước 1 (khớp `a.id` trực tiếp), nếu `ID_ALIAS[target]` tồn tại (dòng 3510–3514) thì tìm VĐV có `id === "soh-wooi-yik"` → trả về SOH WOOI YIK.
- **(d) Mọi nhánh không phải VĐV trong `handleHashChange()` đặt `DEFAULT_TITLE`:**
  - `handleHashChange()` (dòng 5090–5134): đặt `document.title = DEFAULT_TITLE;` ở nhánh `#quantri-gcl82` (dòng 5107), nhánh `#tat-ca-vdv`/`#tuyen-thu` (dòng 5112), nhánh `#tat-ca-san-pham`/`#san-pham`/`#tat-ca-bestsellers`/`#bestsellers` (dòng 5120), và nhánh `else` trang chủ (dòng 5128). Ngoài ra nhánh không tìm thấy tuyển thủ trong `renderAthleteDetail()` cũng đặt `document.title = DEFAULT_TITLE;` (dòng 4509).
- **(e) Toàn bộ lệnh `document.getElementById(...).addEventListener` trực tiếp còn lại đều trỏ tới id tồn tại trong HTML (11/11):**
  - Dòng 6137: `btn-add-achievement` (tồn tại)
  - Dòng 6244: `btn-add-gear-item` (tồn tại)
  - Dòng 6260: `btn-add-new-athlete` (tồn tại)
  - Dòng 6301: `btn-save-athlete` (tồn tại)
  - Dòng 6353: `btn-delete-athlete` (tồn tại)
  - Dòng 6435: `btn-add-new-bestseller` (tồn tại)
  - Dòng 6461: `btn-add-new-beginner` (tồn tại)
  - Dòng 6486: `btn-save-product` (tồn tại)
  - Dòng 6515: `btn-delete-product` (tồn tại)
  - Dòng 6618: `btn-export-json` (tồn tại)
  - Dòng 6624: `input-import-json` (tồn tại)

## 4. Việc để chủ repo tự kiểm sau

1. Bấm đúp `MO_QUAN_TRI_GCL.bat`: trình duyệt tự mở trang Quản trị, không hỏi mật khẩu.
2. Sửa 1 chữ ở 1 VĐV → `LƯU VÀO data.json` → thấy thông báo, có file mới trong `backup`. Sửa lại như cũ và lưu lần nữa.
3. Chọn 1 ảnh `.jfif` cho 1 món → ô ảnh tự điền `./images/...jpg`, ảnh hiện ngay.
4. Mở https://tungvu0827.github.io/GhienCauLong/#quantri-gcl82 sau khi merge: bị đưa về trang chủ.
5. Mật khẩu cũ đã nằm công khai trên GitHub (repo public). Nếu mật khẩu này đang dùng cho tài khoản nào khác thì đổi ngay ở tài khoản đó; xóa khỏi code không thu hồi được bản đã lộ.
6. Merge nhánh `fix-audit-1812` vào `main` (hoặc nhờ Antigravity merge) rồi mới dùng `DANG_LEN_WEB.bat`.
