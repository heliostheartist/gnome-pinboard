# Hướng dẫn kiểm tra bằng tay (TEST.md)

Tài liệu này liệt kê các bước chỉ kiểm tra được bằng tay trên GNOME Shell 46 (Wayland).
Mỗi lần thử code mới mà chưa muốn đăng xuất phiên thật, chạy nested shell:

```bash
dbus-run-session -- gnome-shell --nested --wayland
```

*(Lưu ý: nested shell dùng chung thư mục dữ liệu `~/.local/share/pinboard/` với phiên thật. Khi kiểm tra ở phiên thật cần đăng xuất rồi đăng nhập lại, và tắt DING: `gnome-extensions disable ding@rastersoft.com`.)*

---

## 1. Todo cơ bản & Tương thích dữ liệu cũ
- [ ] **Thêm Task chính & bỏ qua chuỗi rỗng**: Bấm vào ô viền nét đứt **+ Thêm task chính...** ở cuối hộp Todo, nhấn `Enter` khi rỗng hoặc chỉ có dấu cách -> không thêm thẻ rỗng, trả lại bàn phím/chuột.
- [ ] **Gõ tiếng Việt & đổi tên Task chính**: Gõ `Đồ án Hệ điều hành` rồi nhấn `Enter` -> thẻ Task chính xuất hiện đúng dấu. Bấm vào tiêu đề `Đồ án Hệ điều hành` để sửa tên trực tiếp rồi nhấn `Enter` (hoặc `Esc`) -> lưu đúng vào `todos.json` và trả bàn phím.
- [ ] **Đọc được `todos.json` cũ**: Ghi thử định dạng cũ `[{"text": "Việc cũ", "done": false, "due": "2027-01-15", "tag": "os"}]` vào `~/.local/share/pinboard/todos.json` rồi mở lại nested shell -> đọc lên bình thường thành một Task chính kèm hạn `15/01`, không lỗi.
- [ ] **Chịu lỗi file JSON hỏng**: Ghi `echo '{hong' > ~/.local/share/pinboard/todos.json` rồi mở lại nested shell -> extension không crash, file cũ được đổi thành `todos.json.bak`.

## 2a. Kéo thả vị trí
- [ ] **Kéo hộp Todo bằng tiêu đề**: Giữ chuột trái vào chữ **Việc cần làm** và kéo đi -> hộp di chuyển mượt, bị chặn trong vùng làm việc của màn hình chính (không chui dưới thanh trên hay dock), thả chuột lưu `{x, y}` vào `settings.json`.
- [ ] **Khôi phục & đổi màn hình**: Mở lại nested shell hoặc đổi độ phân giải/màn hình -> hộp vẫn ở đúng vị trí và nằm gọn trong vùng làm việc.

## 2b. Deadline & Lịch tháng mini
- [ ] **Mở lịch tháng mini chọn ngày**:
  - Bấm vào nút **CHỌN NGÀY** trên một sub-task (hoặc trên task chưa có sub-task) -> popup lịch tháng mini bung ra ngay cạnh nút (tự lật lên trên nếu sát mép dưới màn hình).
  - Bấm `‹` / `›` để chuyển tháng trước/sau; bấm vào một ngày (vd. 15/01/2027) -> lịch đóng lại, nút đổi thành `15/01` và lưu `"due": "2027-01-15"` vào `todos.json`.
  - Mở lại lịch trên mục đã có hạn -> ngày đang chọn được tô nổi; bấm **Hôm nay** gán ngay ngày hiện tại; bấm **Xóa hạn** gỡ bỏ hạn chót (quay về `CHỌN NGÀY`).
  - Mở lịch rồi bấm chuột ra ngoài lịch hoặc nhấn `Esc` -> lịch tự đóng và trả bàn phím/chuột.
- [ ] **Tô màu theo ngày & trạng thái xong**:
  - Chọn ngày hôm nay -> nhãn ngày màu **cam** đậm; chọn ngày hôm qua -> nhãn ngày màu **đỏ** đậm.
  - Tick hoàn thành (`✓`) mục đó -> nhãn ngày hết màu cam/đỏ, chuyển sang màu xám gạch ngang.
  - Qua ngày mới (timeout 3 phút) -> màu cam/đỏ tự cập nhật lại.

## 2c. Task chính, Sub-task & Tách thẻ rời (`📌`)
- [ ] **Sub-task & thanh tiến độ**:
  - Trong một thẻ Task chính, bấm vào ô `+ thêm việc nhỏ...`, gõ lần lượt 2-3 việc nhỏ rồi nhấn `Enter` -> các dòng sub-task hiện bên dưới.
  - Tick `✓` từng sub-task -> thanh tiến độ ngang ở góc trên thẻ đầy dần theo tỉ lệ; khi tick hết các sub-task thì ô tick của Task chính tự chuyển sang `✓` (và tick trực tiếp ô của Task chính sẽ đánh dấu/bỏ đánh dấu toàn bộ sub-task).
- [ ] **Tách thẻ rời bằng `📌` và gắn về**:
  - Bấm nút `📌` trên một Task chính trong hộp Todo -> thẻ Task đó tách ra thành một thẻ độc lập nằm trên mặt desktop, trong `todos.json` có thêm `"pinned": {"x": ..., "y": ...}`.
  - Trên thẻ Task đã tách rời: kéo bằng biểu tượng `⠿` ở góc trái trên để đặt vị trí mới (kẹp trong vùng làm việc, lưu lại `pinned`), thêm/tick/xóa sub-task, sửa tiêu đề và mở lịch chọn ngày hoạt động giống hệt khi nằm trong hộp.
  - Bấm lại nút `📌` (đang sáng màu cam) trên thẻ rời -> trường `pinned` bị xóa, thẻ tự thu về lại bên trong hộp Todo.

## 2d. Dễ dùng (Cuộn & Hoàn tác)
- [ ] **Cuộn khi danh sách cao quá 400px**: Thêm nhiều Task chính/sub-task trong hộp Todo vượt 400px -> danh sách cuộn mượt trong giới hạn 400px, khung `+ Thêm task chính...` vẫn cố định ở dưới.
- [ ] **Hoàn tác xóa trong 5 giây**: Xóa một sub-task, một Task chính (kể cả thẻ đang tách rời `📌`), hoặc một tờ Note -> nút **Hoàn tác** hiện trên hộp Todo trong 5 giây; bấm vào khôi phục đúng mục vừa xóa gần nhất.

## 3a. Tờ note
- [ ] **Tạo note 220px, nhiều dòng, 3 màu**: Bấm **+ Note** -> tạo tờ note rộng 220px; bấm vào gõ tiếng Việt nhiều dòng (`Enter` xuống dòng, `Esc` lưu và trả bàn phím); bấm `●` đổi qua 3 màu vàng/hồng/xanh; kéo bằng thanh `⠿ Note`; bấm `✕` xóa (có hoàn tác).

## 3b. Ảnh
- [ ] **Chọn ảnh qua `zenity`, 3 cỡ giữ tỉ lệ**: Bấm **+ Ảnh** -> trả grab và mở `zenity --file-selection` bất đồng bộ; chọn ảnh `png`/`jpg`/`webp` -> chép vào `~/.local/share/pinboard/images/`, hiển thị đúng tỉ lệ; bấm nút cỡ đổi qua `160`/`280`/`420`px; bấm `✕` gỡ thẻ và xóa luôn file trong `images/`.

## 3c. Lưu và thứ tự lớp
- [ ] **Món vừa chạm nằm trên cùng & dưới cửa sổ**: Đặt chồng một phần hộp Todo, thẻ Task tách rời `📌`, tờ Note và thẻ Ảnh -> chạm vào món nào thì món đó nổi lên trên cùng; mở cửa sổ ứng dụng bất kỳ đè qua thì mọi món của Pinboard đều nằm dưới cửa sổ.
- [ ] **Khởi động lại & thiếu file ảnh**: Mở lại nested shell (hoặc đăng nhập lại) -> hộp Todo, thẻ Task tách rời, tờ Note, thẻ Ảnh khôi phục đúng vị trí và nội dung; xóa thử một file ảnh trong `images/` không làm extension crash.
