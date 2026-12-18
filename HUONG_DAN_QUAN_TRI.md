# Hướng dẫn Quản trị Ghiền Cầu Lông

## 1. Cài đặt 1 lần duy nhất
- Tải và cài **Node.js bản LTS** tại https://nodejs.org (bấm Next đến khi xong).
- Tải và cài **Git for Windows** tại https://git-scm.com/download/win (bấm Next đến khi xong).

## 2. Đưa nút Quản trị ra màn hình Desktop
- Chuột phải vào file `MO_QUAN_TRI_GCL.bat` → chọn **Send to** → **Desktop (create shortcut)**.
- Muốn đổi biểu tượng đẹp hơn: chuột phải vào shortcut ngoài Desktop → **Properties** → **Change Icon...** → chọn biểu tượng → **OK**.

## 3. Thêm / sửa VĐV và sản phẩm
- Bấm đúp `MO_QUAN_TRI_GCL.bat` (hoặc shortcut trên Desktop): trình duyệt tự mở trang Quản trị.
- Thêm/sửa thông tin, chọn ảnh từ máy (ảnh tự lưu vào `public/images/`).
- Bấm nút **💾 LƯU VÀO data.json** để lưu vào máy.
- Xong việc thì đóng cửa sổ đen để tắt server.

## 4. Đăng lên website & khôi phục bản cũ
- Bấm đúp `DANG_LEN_WEB.bat` → bấm `Y` khi được hỏi → đợi 1–2 phút rồi mở web kiểm tra.
- Nếu lỡ sửa nhầm và muốn lấy lại bản cũ: mở thư mục `backup/`, chép file `data-....json` mong muốn đè vào `public/data.json`.
