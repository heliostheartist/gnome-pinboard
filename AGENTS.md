# Đặc tả cho agent: Pinboard

Đọc file này, README.md và toàn bộ code trước khi sửa.

## Mục tiêu
Bảng ghim cá nhân nằm trên desktop: mở máy là thấy, không cần mở app hay trình duyệt.

## Ràng buộc
- Ubuntu 24.04, GNOME Shell 46, Wayland. Extension GJS, ES modules, UI bằng `St`/`Clutter`.
- Không dùng Electron, GTK trong extension, thư viện ngoài hay mạng.
- Code đơn giản, comment tiếng Việt. Chỉ tách file khi `extension.js` quá khoảng 300 dòng.
- Mọi actor, signal, timeout, grab tạo ra phải được dọn trong `disable()`.

## Đã biết
- Widget nằm trong `Main.layoutManager._backgroundGroup` (API nội bộ).
- Gõ chữ cần `Main.pushModal` / `popModal`. Enter và Esc phải luôn trả bàn phím.
- Extension DING (icon desktop) chặn chuột, hiện đang tắt.
- Code mới chỉ được nạp sau khi đăng nhập lại, hoặc trong nested shell:
  `dbus-run-session -- gnome-shell --nested --wayland`

## Dữ liệu
File `~/.local/share/pinboard/todos.json`, hiện là mảng `{text, done}`.
Trường mới phải là tùy chọn để file cũ vẫn đọc được. File hỏng thì giữ bản `.bak`.

## Việc cần làm, theo thứ tự

### 0. Khung (đã xong)
Ô nằm dưới mọi cửa sổ, nút bấm được, gõ và Enter được. Các mục sau không được làm hỏng điều này.

### 1. Todo cơ bản (đã có code, cần kiểm tra)
- Enter thêm việc (bỏ qua chuỗi rỗng), ☐/☑ đánh dấu, ✕ xóa. Mỗi thay đổi lưu ngay.
Xong khi: khởi động lại máy vẫn còn; tiếng Việt lưu đúng; file JSON hỏng không làm extension crash.

### 2a. Kéo thả vị trí
- Kéo bằng tiêu đề. Lưu `{x, y}` vào `settings.json` cùng thư mục dữ liệu khi thả chuột.
- Mặc định `(80, 80)`. Kẹp trong vùng làm việc của màn hình chính (không đè thanh trên và dock).
Xong khi: đăng nhập lại vẫn đúng chỗ, đổi màn hình bảng không biến mất.

### 2b. Deadline
- Trường tùy chọn `due: "YYYY-MM-DD"`. Nhập: `Nộp bài OS @2027-01-15`; `@...` được bỏ khỏi `text`.
- Hiện `15/01` cạnh việc; hôm nay màu cam, quá hạn màu đỏ. Việc xong không tô màu.
- Ngày không hợp lệ (vd. `@2027-02-30`) thì giữ nguyên trong `text`.
- Sang ngày mới phải tự vẽ lại (timeout mỗi vài phút, gỡ trong `disable()`).

### 2c. Chia theo môn
- Trường tùy chọn `tag`. Nhập: `Làm bài 3 #giaitich` (một tag mỗi việc, không phân biệt hoa thường).
- Nhóm theo tag, xếp A-Z, không tag vào "Khác" ở cuối. Trong nhóm: chưa xong trước, hạn gần trước.
- Sau khi sắp xếp, tick và xóa vẫn phải đúng việc.

### 2d. Dễ dùng
- Danh sách cao quá 400px thì cuộn (`St.ScrollView`).
- Sau khi xóa hiện nút "Hoàn tác" trong 5 giây, chỉ cho việc vừa xóa.

### 3. Bảng ghim
Mặt bảng là vùng làm việc của màn hình chính, không có nền. Hộp todo là một món trên đó.

3a. Tờ note
- Nút "+ Note" trên hộp todo. Note rộng 220px, gõ được nhiều dòng, 3 màu (vàng, hồng, xanh) đổi bằng một nút.
- Enter xuống dòng, Esc lưu và trả bàn phím. Kéo bằng thanh trên cùng, ✕ để xóa (có hoàn tác).

3b. Ảnh
- Nút "+ Ảnh" mở `zenity --file-selection` qua `Gio.Subprocess` (bất đồng bộ, trả grab trước khi mở). Kiểm tra máy có `zenity`.
- Chỉ nhận png, jpg, webp. Chép vào `images/` trong thư mục dữ liệu, giữ tỉ lệ ảnh.
- Kéo thả, 3 cỡ (rộng 160, 280, 420px), ✕ để gỡ và xóa bản đã chép.

3c. Lưu và thứ tự
- `board.json`: mảng `{id, type: "note"|"image", x, y, color, text, file, size}`.
- Món vừa chạm vào nằm trên cùng.
Xong khi: khởi động lại đúng vị trí, nội dung, thứ tự; thiếu file ảnh không làm crash; mọi món vẫn nằm dưới cửa sổ.

## Cách làm việc
- File này được ưu tiên hơn README.md nếu hai bên khác nhau.
- Làm lần lượt tất cả các mục. Xong mỗi mục thì kiểm tra cú pháp và commit riêng.
- Cái gì chỉ kiểm tra được bằng tay thì ghi vào `TEST.md`, không được báo là đã chạy được.
- Gặp lỗi chưa sửa được thì dừng lại và báo, đừng làm tiếp lên trên.
- Không tự đăng xuất, cài gói hay đổi cài đặt hệ thống nếu chưa hỏi.
- Không chắc API GNOME 46 thì tra tài liệu, đừng đoán.
