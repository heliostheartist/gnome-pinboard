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

## 2a. Kéo thả vị trí, Cách mép 16px & Tự hút thẳng hàng 8px
- [ ] **Kéo hộp Todo & cách mép tối thiểu 16px**: Giữ chuột trái vào chữ **Việc cần làm** và kéo sát về cả 4 phía (thanh trên, dock trái/dưới, mép phải) -> mọi món trên bảng (hộp Todo, thẻ Task rời, tờ Note, khung Ảnh) đều dừng lại cách mép vùng làm việc tối thiểu `16px`, thả chuột lưu `{x, y}` vào `settings.json`.
- [ ] **Tự hút thẳng hàng dưới 8px**: Kéo một tờ Note, khung Ảnh hoặc thẻ Task rời lại gần hộp Todo (hoặc gần nhau) sao cho cạnh trên/dưới hoặc cạnh trái/phải lệch nhau dưới `8px` -> món đang kéo tự hút khít thẳng hàng với cạnh của món kia.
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

## 2c. Task chính, Sub-task, Tách thẻ rời & Giao diện kính
- [ ] **Giao diện kính & độ tương phản chữ**:
  - Hộp Todo và thẻ Task tách rời có bo góc ngoài `18px`, viền `1px` trắng mờ có cạnh trên sáng hơn, đổ bóng mềm; khi rê chuột vào thì viền sáng lên nhẹ, khi kéo thì bóng đổ đậm hơn.
  - Thử đổi hình nền máy giữa ảnh sáng màu và ảnh tối màu -> chữ tiêu đề, sub-task, hạn chót trên hộp Todo và thẻ Task rời đều giữ độ tương phản cao, đọc rõ ràng.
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

## 3a. Tờ note (Khung kính màu)
- [ ] **Giao diện kính tối & lớp phủ 3 màu 15%**:
  - Bấm **+ Note** -> tạo tờ note rộng `220px` không có thanh tiêu đề `⠿ Note`, dùng chung nền kính tối, bo góc `18px` và bóng đổ mềm với hộp Todo.
  - Bấm nút tròn `●` để đổi qua 3 màu **vàng / hồng / xanh** -> nền chỉ phủ lớp màu trong suốt ~15% kèm viền 1px cùng tông màu, chữ màu sáng đọc rõ.
- [ ] **Ô gõ nằm thẳng trên note & viền sáng lên khi gõ**:
  - Vùng chữ không có khung nền hay viền riêng (kể cả khi đang focus gõ).
  - Bấm vào chữ (hoặc dòng gợi ý `Gõ ghi chú...`) để gõ tiếng Việt nhiều dòng -> viền note sáng rõ lên trong suốt lúc đang gõ (`Enter` xuống dòng, nhấn `Esc` để lưu, trả bàn phím và viền dịu về bình thường).
- [ ] **Kéo bằng vùng đệm quanh chữ & nút ẩn/hiện khi rê chuột**:
  - Giữ chuột vào vùng đệm kính bao quanh chữ (phía trên, hai bên mép hoặc khoảng trống bên dưới chữ) để kéo -> note di chuyển mượt (bóng đậm hơn khi kéo, tự hút cạnh `< 8px` và giữ lề `16px`).
  - Rê chuột vào note -> hai nút viên tròn `●` (đổi màu) và `✕` (xóa có hoàn tác 5 giây) hiện mượt trong `150ms` ở góc trên phải, nằm phía trên vùng chữ nên không che mất chữ; đưa chuột ra ngoài thì tự ẩn đi.

## 3b. Ảnh (Khung kính Glass)
- [ ] **Chọn ảnh qua `zenity` & khung kính không tiêu đề**:
  - Bấm **+ Ảnh** -> trả grab và mở `zenity --file-selection` bất đồng bộ; chọn ảnh `png`/`jpg`/`webp` -> ảnh được chép vào `~/.local/share/pinboard/images/` và hiện trên màn hình đúng tỉ lệ gốc.
  - Khung ảnh không có thanh tiêu đề `⠿ Ảnh`, chỉ gồm viền kính mờ dày đúng `6px` bao quanh ảnh (nền trắng mờ ~10%, viền 1px có cạnh trên sáng hơn, góc ngoài bo `18px`, bốn góc ảnh bên trong được cắt bo tròn thật `12px`, đổ bóng mềm).
- [ ] **Hiệu ứng rê chuột (hover) & hai nút viên tròn 150ms**:
  - Khi không rê chuột: trên ảnh hoàn toàn sạch, không thấy nút bấm.
  - Rê chuột vào khung ảnh -> viền kính sáng lên nhẹ, hai nút viên tròn tối mờ (`⤢` đổi cỡ và `✕` xóa) hiện mượt trong `150ms` đè ở góc trên phải ảnh; đưa chuột ra ngoài -> hai nút ẩn mượt trong `150ms`, viền dịu lại. Suốt quá trình ẩn/hiện nút, kích thước khung ảnh không hề xê dịch.
- [ ] **Kéo thả trực tiếp trên ảnh (ngưỡng 5px) & bóng đậm khi kéo**:
  - Nhấn giữ chuột vào ảnh và nhích nhẹ dưới `5px` rồi thả -> ảnh đứng yên, không bị tính là kéo.
  - Giữ chuột vào ảnh và kéo từ `5px` trở lên -> bóng đổ dưới khung đậm lên rõ rệt trong lúc kéo, khung di chuyển mượt (kẹp trong vùng làm việc màn hình chính); thả chuột ra -> bóng trở về mức mềm bình thường và lưu tọa độ mới vào `board.json`.
- [ ] **Đổi 3 cỡ & gỡ ảnh**:
  - Bấm nút tròn `⤢` -> chiều rộng ảnh đổi lần lượt qua `160` -> `280` -> `420`px (giữ nguyên tỉ lệ và bo góc `12px`).
  - Bấm nút tròn `✕` -> gỡ khung ảnh khỏi bảng và xóa luôn file bản sao tương ứng trong `~/.local/share/pinboard/images/`.

## 3c. Lưu và thứ tự lớp
- [ ] **Món vừa chạm nằm trên cùng & dưới cửa sổ**: Đặt chồng một phần hộp Todo, thẻ Task tách rời `📌`, tờ Note và thẻ Ảnh -> chạm vào món nào thì món đó nổi lên trên cùng; mở cửa sổ ứng dụng bất kỳ đè qua thì mọi món của Pinboard đều nằm dưới cửa sổ.
- [ ] **Khởi động lại & thiếu file ảnh**: Mở lại nested shell (hoặc đăng nhập lại) -> hộp Todo, thẻ Task tách rời, tờ Note, thẻ Ảnh khôi phục đúng vị trí và nội dung; xóa thử một file ảnh trong `images/` không làm extension crash.
