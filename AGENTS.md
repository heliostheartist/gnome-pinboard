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
- Gõ chữ và popup cần `Main.pushModal` / `popModal`. Enter và Esc phải luôn trả bàn phím.
- Extension DING (icon desktop) chặn chuột, hiện đang tắt.
- Code mới chỉ được nạp sau khi đăng nhập lại, hoặc trong nested shell:
  `dbus-run-session -- gnome-shell --nested --wayland`

## Dữ liệu
File `~/.local/share/pinboard/todos.json` lưu mảng các **Task chính**:
- Cấu trúc mỗi task chính: `{text, done, due?, subtasks?: [{text, done, due?}], pinned?: {x, y}}`.
- Trường mới đều là tùy chọn để file `todos.json` cũ (`[{text, done, due?, tag?}]`) vẫn đọc được bình thường (bỏ chia nhóm `#tag`).
- Không có `pinned` nghĩa là task nằm trong hộp Todo; có `pinned: {x, y}` nghĩa là task đang được tách thành thẻ kéo thả riêng trên mặt bảng.
- File hỏng thì giữ bản `.bak`.

## Việc cần làm, theo thứ tự

### 0. Khung (đã xong)
Ô nằm dưới mọi cửa sổ, nút bấm được, gõ và Enter được. Các mục sau không được làm hỏng điều này.

### 1. Todo cơ bản (đã xong code)
- Enter thêm việc (bỏ qua chuỗi rỗng), đánh dấu xong, ✕ xóa. Mỗi thay đổi lưu ngay.
Xong khi: khởi động lại máy vẫn còn; tiếng Việt lưu đúng; file JSON hỏng không làm extension crash.

### 2a. Kéo thả vị trí (đã xong code)
- Kéo bằng tiêu đề. Lưu `{x, y}` vào `settings.json` cùng thư mục dữ liệu khi thả chuột.
- Mặc định `(80, 80)`. Kẹp trong vùng làm việc của màn hình chính (không đè thanh trên và dock).
Xong khi: đăng nhập lại vẫn đúng chỗ, đổi màn hình bảng không biến mất.

### 2b. Deadline & Lịch mini chọn ngày
- Trường tùy chọn `due: "YYYY-MM-DD"`.
- Bấm nút chọn ngày (`CHỌN NGÀY` hoặc nhãn `DD/MM`) mở **lịch tháng mini** bung ngay trên bảng (chuyển tháng trước/sau, bấm chọn ngày trực tiếp, có nút `Hôm nay` và `Xóa hạn`, bấm ra ngoài hoặc `Esc` để đóng).
- Hiện `15/01` cạnh việc; hôm nay màu cam, quá hạn màu đỏ. Việc xong không tô màu.
- Sang ngày mới phải tự vẽ lại (timeout mỗi vài phút, gỡ trong `disable()`).

### 2c. Task chính, Sub-task & Tách thẻ rời (thay cho chia môn `#tag`)
- Giao diện hộp Todo và thẻ Task theo tông tối ấm (nền nâu/đen ấm, bo viền mảnh), bỏ chia nhóm `#tag`.
- Mỗi **Task chính** có tiêu đề (sửa được), thanh tiến độ nhỏ theo tỉ lệ hoàn thành, danh sách **sub-task** (checkbox + tên + nút chọn hạn chót + xóa) và ô `+ thêm việc nhỏ`. Cuối hộp Todo có ô viền nét đứt `+ Thêm task chính`.
- Nút `📌` trên mỗi Task chính để tách thành thẻ kéo thả độc lập trên desktop (`pinned: {x, y}`), bấm lại `📌` để gắn về hộp Todo.
- Thẻ Task rời và Task nằm trong hộp Todo dùng chung một hàm/module vẽ thẻ.

### 2d. Dễ dùng (đã xong code, giữ cho bố cục mới)
- Danh sách trong hộp Todo cao quá 400px thì cuộn (`St.ScrollView`).
- Sau khi xóa (task chính, sub-task hoặc tờ note) hiện nút "Hoàn tác" trong 5 giây, chỉ cho mục vừa xóa.

### 3. Bảng ghim (đã xong code)
Mặt bảng là vùng làm việc của màn hình chính, không có nền. Hộp todo và các thẻ Task tách rời là những món trên đó.

3a. Tờ note
- Nút "+ Note" trên hộp todo. Note rộng 220px, gõ được nhiều dòng, 3 màu (vàng, hồng, xanh) đổi bằng một nút.
- Enter xuống dòng, Esc lưu và trả bàn phím. Kéo bằng thanh trên cùng, ✕ để xóa (có hoàn tác).

3b. Ảnh
- Nút "+ Ảnh" mở `zenity --file-selection` qua `Gio.Subprocess` (bất đồng bộ, trả grab trước khi mở). Kiểm tra máy có `zenity`.
- Chỉ nhận png, jpg, webp. Chép vào `images/` trong thư mục dữ liệu, giữ tỉ lệ ảnh.
- Kéo thả, 3 cỡ (rộng 160, 280, 420px), ✕ để gỡ và xóa bản đã chép.

3c. Lưu và thứ tự
- `board.json`: mảng `{id, type: "note"|"image", x, y, color, text, file, size}`.
- Món vừa chạm vào nằm trên cùng (áp dụng cho cả hộp Todo, thẻ Task tách rời, tờ note và ảnh).
Xong khi: khởi động lại đúng vị trí, nội dung, thứ tự; thiếu file ảnh không làm crash; mọi món vẫn nằm dưới cửa sổ.

## Cách làm việc
- File này được ưu tiên hơn README.md nếu hai bên khác nhau.
- Làm lần lượt tất cả các mục. Xong mỗi mục thì kiểm tra cú pháp và commit riêng.
- Cái gì chỉ kiểm tra được bằng tay thì ghi vào `TEST.md`, không được báo là đã chạy được.
- Gặp lỗi chưa sửa được thì dừng lại và báo, đừng làm tiếp lên trên.
- Không tự đăng xuất, cài gói hay đổi cài đặt hệ thống nếu chưa hỏi.
- Không chắc API GNOME 46 thì tra tài liệu, đừng đoán.
