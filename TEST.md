# Hướng dẫn kiểm tra bằng tay (TEST.md)

Tài liệu này liệt kê các bước chỉ kiểm tra được bằng tay trên GNOME Shell 46 (Wayland).
Mỗi lần thử code mới mà chưa muốn đăng xuất phiên thật, chạy nested shell:

```bash
dbus-run-session -- gnome-shell --nested --wayland
```

*(Lưu ý: nested shell dùng chung thư mục dữ liệu `~/.local/share/pinboard/` với phiên thật. Khi kiểm tra ở phiên thật cần đăng xuất rồi đăng nhập lại, và tắt DING: `gnome-extensions disable ding@rastersoft.com`.)*

---

## 1. Todo cơ bản
- [ ] **Thêm việc & bỏ qua chuỗi rỗng**: Bấm vào ô nhập (cả vùng chữ lẫn mép đệm trắng), nhấn `Enter` khi rỗng hoặc chỉ có dấu cách -> không thêm dòng rỗng, bàn phím/chuột được trả lại bình thường.
- [ ] **Gõ tiếng Việt có dấu**: Bật bộ gõ tiếng Việt (IBus), bấm ô nhập và gõ `Đi chợ mua rau củ quả` rồi nhấn `Enter` -> việc xuất hiện đúng dấu, kiểm tra `cat ~/.local/share/pinboard/todos.json` thấy chuỗi UTF-8 đúng.
- [ ] **Trả bàn phím bằng Enter và Esc**:
  - Bấm ô nhập, gõ dở rồi nhấn `Esc` -> thoát chế độ gõ, bấm được cửa sổ khác hoặc phím tắt hệ thống (như `Super`).
  - Bấm ô nhập, bấm `☐` hoặc `✕` của một việc khác rồi nhấn `Enter` -> vẫn trả được bàn phím/chuột.
- [ ] **Đánh dấu & xóa**: Bấm `☐` chuyển thành `☑` (chữ gạch ngang, lưu ngay vào `todos.json`), bấm lại về `☐`; bấm `✕` xóa việc khỏi danh sách và khỏi `todos.json`.
- [ ] **Giữ dữ liệu sau khi khởi động lại**: Đóng nested shell (hoặc đăng nhập lại / khởi động lại máy) -> danh sách việc và trạng thái đã xong vẫn còn nguyên.
- [ ] **Chịu lỗi file JSON hỏng**:
  - Ghi nội dung hỏng vào file: `echo '{hong' > ~/.local/share/pinboard/todos.json` (hoặc `echo '[null, 123]' > ~/.local/share/pinboard/todos.json`).
  - Mở lại nested shell (hoặc đăng nhập lại) -> extension không crash, hiện danh sách trống, và file cũ được đổi tên thành `~/.local/share/pinboard/todos.json.bak`.

## 2a. Kéo thả vị trí
- [ ] **Vị trí mặc định**: Khi chưa có `~/.local/share/pinboard/settings.json`, bảng nằm ở `(80, 80)` trên màn hình chính (và không đè lên thanh trên hay dock).
- [ ] **Kéo bằng tiêu đề & kẹp vùng làm việc**:
  - Giữ chuột trái vào dòng tiêu đề **Việc cần làm** và kéo đi -> bảng di chuyển mượt theo chuột (kể cả khi vẩy chuột nhanh).
  - Kéo sát lên mép trên, mép trái (có dock), mép phải, mép dưới -> bảng bị chặn lại trong vùng làm việc của màn hình chính, không chui xuống dưới thanh trên hay dock.
- [ ] **Lưu vị trí khi thả chuột**: Thả chuột sau khi kéo -> file `~/.local/share/pinboard/settings.json` được tạo/cập nhật dạng `{"x": ..., "y": ...}`.
- [ ] **Khôi phục và đổi màn hình**:
  - Đóng nested shell rồi mở lại (hoặc đăng xuất/đăng nhập lại) -> bảng xuất hiện đúng vị trí đã kéo.
  - Đổi độ phân giải hoặc cắm/rút màn hình phụ -> bảng vẫn nằm gọn trong vùng làm việc màn hình chính, không biến mất ra ngoài màn hình.

## 2b. Deadline
- [ ] **Nhập hạn chót hợp lệ**: Gõ `Nộp bài OS @2027-01-15` rồi nhấn `Enter` -> dòng việc hiện chữ `Nộp bài OS` (đã bỏ `@2027-01-15`), bên cạnh hiện `15/01`, file `todos.json` có trường `"due": "2027-01-15"`.
- [ ] **Tô màu theo ngày & trạng thái xong**:
  - Thêm một việc có hạn bằng đúng ngày hôm nay (vd. `@2026-12-31`) -> nhãn ngày tô **màu cam** đậm.
  - Thêm một việc có hạn ngày hôm qua (vd. `@2026-12-30`) -> nhãn ngày tô **màu đỏ** đậm.
  - Bấm `☐` đánh dấu hoàn thành (`☑`) cho hai việc trên -> nhãn ngày hết màu cam/đỏ, chuyển sang màu xám gạch ngang.
- [ ] **Ngày không hợp lệ**: Gõ `Kiểm tra lịch @2027-02-30` rồi nhấn `Enter` -> chuỗi `@2027-02-30` được giữ nguyên trong nội dung việc, không sinh nhãn ngày riêng.
- [ ] **Tự vẽ lại khi sang ngày mới**: Để bảng qua nửa đêm (hoặc đổi giờ hệ thống tiến thêm 1 ngày và đợi tối đa 3 phút) -> việc có hạn ngày cũ tự chuyển từ bình thường sang cam, hoặc từ cam sang đỏ mà không cần đăng nhập lại.

## 2c. Chia theo môn
- [ ] **Tách tag không phân biệt hoa thường**:
  - Thêm lần lượt: `Làm bài 3 #giaitich`, `Đọc chương 2 #GiaiTich`, `Viết báo cáo #os`, và `Mua vở mới` (không tag).
  - Kiểm tra chữ hiển thị đã bỏ `#...`; `Làm bài 3` và `Đọc chương 2` nằm chung trong một nhóm `#giaitich`.
- [ ] **Thứ tự nhóm & thứ tự việc trong nhóm**:
  - Các nhóm có tag xếp theo thứ tự chữ cái A-Z (`#giaitich` đứng trước `#os`), nhóm `Khác` luôn nằm cuối cùng.
  - Trong cùng một nhóm, thêm nhiều việc có hạn chót khác nhau: việc chưa xong luôn đứng trên việc đã xong (`☑`); giữa các việc cùng trạng thái, việc có hạn gần hơn đứng trên việc có hạn xa hơn và việc không có hạn.
- [ ] **Tick và xóa đúng việc sau khi sắp xếp**:
  - Khi danh sách đã tự sắp xếp lại thứ tự khác với lúc nhập, bấm `☐` ở một dòng ở giữa -> đúng việc đó đổi trạng thái và tự dồn xuống dưới phần đã xong của nhóm.
  - Bấm `✕` ở một việc bất kỳ -> đúng việc đó bị xóa, các việc còn lại giữ nguyên.

## 2d. Dễ dùng
- [ ] **Cuộn danh sách khi cao quá 400px**:
  - Thêm khoảng 12-15 việc để danh sách dài vượt 400px -> phần danh sách không dài vượt quá 400px mà xuất hiện thanh cuộn, lăn chuột lên/xuống xem được toàn bộ việc, ô nhập vẫn nằm cố định bên dưới.
- [ ] **Hoàn tác xóa trong 5 giây (chỉ cho việc vừa xóa)**:
  - Xóa việc A -> nút **Hoàn tác** hiện ra bên dưới danh sách; bấm **Hoàn tác** trong vòng 5 giây -> việc A quay lại đúng nhóm/trạng thái/hạn chót và được lưu lại vào `todos.json`, nút **Hoàn tác** ẩn đi.
  - Xóa việc A rồi xóa tiếp việc B ngay lập tức, sau đó bấm **Hoàn tác** -> chỉ có việc B (việc vừa xóa gần nhất) được khôi phục, nút **Hoàn tác** ẩn đi.
  - Xóa một việc rồi đợi quá 5 giây không bấm -> nút **Hoàn tác** tự biến mất.

## 3a. Tờ note
- [ ] **Tạo tờ note rộng 220px**: Bấm nút **+ Note** trên thanh đầu hộp todo -> một tờ note mới rộng 220px xuất hiện trên mặt bảng desktop (không có lớp nền che hình nền máy, nằm dưới mọi cửa sổ ứng dụng).
- [ ] **Gõ nhiều dòng, Enter xuống dòng, Esc lưu & trả bàn phím**:
  - Bấm vào vùng chữ của tờ note để gõ nhiều dòng tiếng Việt; nhấn `Enter` -> con trỏ xuống dòng mới ngay trong tờ note (không thoát chế độ gõ).
  - Nhấn `Esc` -> nội dung tờ note được giữ lại và trả bàn phím/chuột về cho desktop.
- [ ] **Đổi 3 màu bằng một nút**: Bấm nút `●` trên thanh trên cùng của note -> màu nền đổi lần lượt qua 3 màu **vàng -> hồng -> xanh -> vàng**.
- [ ] **Kéo thả & xóa có hoàn tác**:
  - Giữ chuột vào thanh trên cùng (`⠿ Note`) để kéo -> tờ note di chuyển mượt và bị kẹp trong vùng làm việc của màn hình chính.
  - Bấm `✕` trên tờ note -> tờ note biến mất, nút **Hoàn tác** trên hộp todo hiện ra trong 5 giây; bấm **Hoàn tác** -> tờ note xuất hiện trở lại đúng vị trí, màu và nội dung.

## 3b. Ảnh
- [ ] **Mở hộp chọn ảnh bất đồng bộ & trả grab trước khi mở**:
  - Bấm ô nhập để đang giữ bàn phím, sau đó bấm nút **+ Ảnh** trên hộp todo -> grab được trả ngay, cửa sổ `zenity --file-selection` mở lên bình thường, dùng được chuột/bàn phím trong `zenity` và desktop không bị đơ trong lúc hộp thoại đang mở.
- [ ] **Chỉ nhận png, jpg, webp & chép vào `images/`**:
  - Chọn một file `.png`, `.jpg` hoặc `.webp` -> ảnh hiện lên bảng đúng tỉ lệ gốc (không bị méo), đồng thời một bản sao được tạo trong `~/.local/share/pinboard/images/`.
  - Thử chọn file không phải ảnh hợp lệ (vd. `.txt` hoặc `.txt` đổi đuôi thành `.png`) -> hiện thông báo từ chối, không crash và không chép rác vào `images/`.
- [ ] **Kéo thả, đổi 3 cỡ & xóa bản chép**:
  - Kéo thanh `⠿ Ảnh` -> khung ảnh di chuyển và bị kẹp trong vùng làm việc màn hình chính.
  - Bấm nút cỡ (`280` -> `420` -> `160` -> `280`) -> chiều rộng ảnh đổi qua 3 cỡ **160px, 280px, 420px** và chiều cao tự co giãn giữ nguyên tỉ lệ ảnh.
  - Bấm `✕` trên khung ảnh -> ảnh biến mất khỏi bảng và file bản sao tương ứng trong `~/.local/share/pinboard/images/` bị xóa luôn.

## 3c. Lưu và thứ tự
- [ ] **Lưu `board.json` đầy đủ**:
  - Tạo vài tờ note (gõ chữ, đổi màu, kéo sang chỗ khác) và ghim vài tấm ảnh (đổi cỡ, kéo sang chỗ khác) -> kiểm tra `~/.local/share/pinboard/board.json` có mảng các phần tử `{id, type: "note"|"image", x, y, ...}` được cập nhật ngay sau mỗi thao tác.
- [ ] **Món vừa chạm vào nằm trên cùng**:
  - Kéo một tờ note, một tấm ảnh và hộp todo chồng một phần lên nhau.
  - Bấm lần lượt vào từng món (note, ảnh, hộp todo) -> món vừa bấm lập tức nổi lên trên các món còn lại.
- [ ] **Giữ vị trí, nội dung, thứ tự sau khi khởi động lại**:
  - Đóng nested shell rồi mở lại (hoặc đăng nhập lại / khởi động lại máy) -> toàn bộ hộp todo, tờ note (nội dung nhiều dòng, màu), ảnh (kích cỡ) hiện lại đúng vị trí và đúng thứ tự chồng lớp trước khi tắt.
- [ ] **Thiếu file ảnh không làm crash**:
  - Xóa tay một file ảnh trong `~/.local/share/pinboard/images/` khi bản ghi của nó vẫn còn trong `board.json`, rồi mở lại nested shell -> extension không crash, thẻ ảnh hiện thông báo `Thiếu ảnh: ...` và vẫn bấm `✕` để dọn đi được.
- [ ] **Mọi món vẫn nằm dưới cửa sổ**:
  - Mở một cửa sổ ứng dụng (Terminal, Files, Trình duyệt) kéo qua vùng có hộp todo, tờ note và ảnh -> cửa sổ ứng dụng luôn che lên trên tất cả các món của Pinboard.
