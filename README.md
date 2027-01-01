# Pinboard (`pinboard@helios.local`)

Bảng ghim cá nhân nằm trực tiếp trên màn hình nền GNOME: **mở máy là thấy ngay**, luôn nằm dưới mọi cửa sổ ứng dụng, không cần mở app riêng hay trình duyệt. Hoạt động hoàn toàn cục bộ (offline), không dùng thư viện ngoài hay kết nối mạng.

---

## Tính năng chính

- **Quản lý công việc 2 cấp (Task chính & Sub-task)**:
  - Mỗi **Task chính** có ô đánh dấu hoàn thành, tiêu đề bấm vào để đổi tên trực tiếp, thanh tiến độ tự động tính theo tỉ lệ sub-task đã xong và danh sách **sub-task** bên trong.
  - Danh sách trong hộp Todo cao quá `400px` sẽ tự động cuộn mượt (`St.ScrollView`).
  - Xóa Task chính, sub-task hoặc tờ ghi chú đều có nút **Hoàn tác** hiển thị trong `5 giây`.
- **Tách thẻ Task rời lên mặt bảng**:
  - Bấm nút icon **ghim** trên bất kỳ Task chính nào để tách thành một thẻ độc lập kéo thả tự do trên desktop; bấm lại để thu thẻ về hộp Todo.
- **Lịch tháng mini chọn hạn chót**:
  - Bấm trực tiếp vào `CHỌN NGÀY` (hoặc nhãn ngày `DD/MM`) để mở popup lịch tháng ngay tại chỗ (chuyển tháng `‹`/`›`, chọn nhanh **Hôm nay**, **Xóa hạn**). Ngoài ra vẫn hỗ trợ gõ tắt `@YYYY-MM-DD` khi nhập việc.
  - Nhãn hạn chót tự tô **màu cam** nếu đến hạn hôm nay, **màu đỏ** nếu quá hạn, tắt màu khi việc đã xong và tự cập nhật khi bước sang ngày mới.
- **Tờ ghi chú (Sticky Note)**:
  - Tạo nhanh từ nút `+ Note`, rộng `220px`, hỗ trợ gõ tiếng Việt nhiều dòng (`Enter` xuống dòng, `Esc` lưu và trả bàn phím), đổi qua 3 màu giấy (vàng, hồng, xanh) bằng một nút.
- **Ghim ảnh khung kính (Glass Frame)**:
  - Nút `+ Ảnh` mở hộp thoại chọn file qua `zenity` bất đồng bộ (`png`, `jpg`, `webp`), tự chép bản riêng vào thư mục dữ liệu và giữ nguyên tỉ lệ ảnh qua 3 cỡ rộng (`160px`, `280px`, `420px`).
  - Khung kính mỏng `6px` không thanh tiêu đề, 4 góc ảnh cắt bo tròn `12px`, hai nút tròn đổi cỡ (`⤢`) và gỡ ảnh (`✕`) tự ẩn/hiện mượt trong `150ms` khi rê chuột vào khung mà không làm xê dịch kích thước.
- **Bố cục thông minh & đồng bộ giao diện kính**:
  - Hộp Todo, thẻ Task rời và khung Ảnh dùng chung ngôn ngữ thiết kế kính mờ (bo ngoài `18px`, viền sáng cạnh trên, sáng viền khi rê chuột, tăng bóng đổ khi kéo) với nền kính tối mờ giúp chữ luôn rõ trên cả hình nền sáng lẫn tối.
  - Mọi món luôn giữ khoảng cách tối thiểu `16px` tới mép vùng làm việc (không đè thanh Top Bar hay Dock), **tự hút thẳng hàng** khi kéo cạnh lại gần món khác dưới `8px`, và tự đưa món vừa chạm lên lớp trên cùng.

---

## Cách xây dựng & Kiến trúc

Extension được viết riêng cho **GNOME Shell 46** trên **Ubuntu 24.04 (Wayland)** bằng **GJS (ES Modules)**, chỉ sử dụng các thư viện gốc của GNOME (`St`, `Clutter`, `GLib`, `Gio`, `GdkPixbuf`, `Pango`) — không nhúng Electron hay GTK vào tiến trình Shell.

### Các cơ chế kỹ thuật chính
1. **Hiển thị dưới mọi cửa sổ**: Toàn bộ widget (hộp Todo, thẻ Task tách rời, tờ Note, khung Ảnh, lịch mini) được gắn trực tiếp vào `Main.layoutManager._backgroundGroup`, nằm trên lớp hình nền nhưng dưới toàn bộ cửa sổ ứng dụng.
2. **Quản lý bàn phím & kéo thả trên Wayland**:
   - Do actor trong `_backgroundGroup` không tự nhận tiêu điểm bàn phím như cửa sổ thường, khi người dùng bấm vào ô nhập hoặc mở lịch mini, extension dùng `Main.pushModal` / `Main.popModal` để nhận phím (hỗ trợ đầy đủ bộ gõ tiếng Việt IBus) và luôn trả grab khi nhấn `Enter`, `Esc` hoặc bấm ra ngoài.
   - Kéo thả mượt bằng `global.stage.grab` kèm ngưỡng chống rung chuột, tính toán giới hạn vùng làm việc qua `Main.layoutManager.getWorkAreaForMonitor` và tự động đặt lại khi đổi màn hình hoặc cấu hình Dock (`monitors-changed`, `workareas-changed`).
3. **Hiệu ứng kính & bo góc ảnh bằng `St` thuần**:
   - Tận dụng nhánh prerender bằng Cairo của `St` (`background-image` kết hợp `border-radius` trên `St.Widget`) để cắt bo tròn thật 4 góc ảnh mà không bị lộ góc vuông.
   - Kết hợp `background-gradient-direction: vertical`, `box-shadow` ngoài và lớp phủ `inset 0 1px 0 0` để tái tạo ánh sáng cạnh kính mà không cần `backdrop-filter`.
4. **Chọn file bất đồng bộ & an toàn dữ liệu**:
   - Hộp thoại chọn ảnh chạy tách biệt qua `Gio.Subprocess` (`zenity --file-selection`), trả toàn bộ grab trước khi mở để không khóa thao tác desktop.
   - Mọi thay đổi được ghi ngay ra JSON. Khi phát hiện file JSON hỏng hoặc sai lược đồ, extension không crash mà tự đổi tên file lỗi sang `.bak` để giữ lại dữ liệu gốc.
   - Toàn bộ actor, signal, timer, subprocess và modal/pointer grab tạo trong `enable()` đều được thu hồi sạch trong `disable()`.

### Cấu trúc thư mục
| Tệp / Thư mục | Vai trò |
|---|---|
| `metadata.json` | Khai báo tên, UUID (`pinboard@helios.local`) và phiên bản GNOME Shell (`46`) |
| `extension.js` | Vòng đời `enable()` / `disable()`, hộp Todo chính, thẻ Task rời, kéo thả, hút cạnh & quản lý modal grab |
| `taskCard.js` | Module vẽ thẻ dùng chung cho cả Task nằm trong hộp Todo lẫn Task tách rời trên màn hình |
| `calendarPopup.js` | Popup lịch tháng mini chọn/xóa hạn chót ngay trên mặt bảng |
| `board.js` | Quản lý tờ Note 3 màu, ghim ảnh kính qua `zenity`, lưu `board.json` và thứ tự chồng lớp |
| `todoUtils.js` | Các hàm thuần: đọc/ghi JSON an toàn (`.bak`), kiểm tra lịch, chuẩn hóa dữ liệu, kẹp lề `16px` & hút cạnh `8px` |
| `stylesheet.css` | Toàn bộ giao diện kính cho Todo/Task/Ảnh/Lịch và giao diện giấy dán cho Note |
| `icons/` | Bộ icon vector SVG (`pin-symbolic.svg`, `pin-active-symbolic.svg`) cho nút tách/gắn thẻ |
| `TEST.md` | Danh mục kịch bản kiểm tra giao diện bằng tay |
| `AGENTS.md` | Đặc tả kỹ thuật và ràng buộc thiết kế của dự án |

### Lưu trữ dữ liệu (`~/.local/share/pinboard/`)
- `todos.json`: danh sách các Task chính dạng `[{text, done, due?, subtasks?: [{text, done, due?}], pinned?: {x, y}}]` (tương thích ngược với định dạng phẳng của các phiên bản đầu).
- `settings.json`: vị trí hộp Todo và thứ tự lớp `{x, y, z?}`.
- `board.json`: danh sách tờ Note và khung Ảnh dạng `[{id, type: "note"|"image", x, y, color?, text?, file?, size?}]`.
- `images/`: lưu bản sao các ảnh đã ghim lên bảng.

---

## Cài đặt

### Yêu cầu
- Ubuntu 24.04 / bản phân phối Linux dùng **GNOME Shell 46** (Wayland).
- Gói `zenity` (thường có sẵn trên Ubuntu Desktop; dùng để mở hộp thoại chọn ảnh):
  ```bash
  which zenity
  ```

### Các bước cài đặt
1. Chép hoặc clone trực tiếp repo vào thư mục extension của GNOME (hoặc tạo symlink):
   ```bash
   git clone <url-repo-cua-ban> ~/.local/share/gnome-shell/extensions/pinboard@helios.local
   ```
   *(Nếu bạn để mã nguồn ở `~/pinboard` thì tạo symlink: `ln -s ~/pinboard ~/.local/share/gnome-shell/extensions/pinboard@helios.local`)*

2. Tắt extension icon màn hình nền **DING** của Ubuntu (vì lớp cửa sổ trong suốt của DING đè lên hình nền và chặn sự kiện chuột của desktop widget):
   ```bash
   gnome-extensions disable ding@rastersoft.com
   ```

3. Đăng xuất (**Log Out**) rồi đăng nhập lại để GNOME Shell nhận extension mới, sau đó bật Pinboard:
   ```bash
   gnome-extensions enable pinboard@helios.local
   ```

---

## Cách sử dụng

| Khu vực | Thao tác |
|---|---|
| **Hộp Todo & Task chính** | Bấm vào khung nét đứt `+ Thêm task chính...`, nhập tên (có thể kèm `@YYYY-MM-DD`) rồi nhấn `Enter` để tạo. Bấm trực tiếp vào tiêu đề Task chính để đổi tên. Kéo dòng tiêu đề **Việc cần làm** để di chuyển cả hộp. |
| **Sub-task & Tiến độ** | Trong mỗi thẻ Task, bấm `+ thêm việc nhỏ...` và nhấn `Enter` để thêm bước con. Tick ô vuông của từng sub-task để cập nhật thanh tiến độ, hoặc tick ô của Task chính để hoàn thành toàn bộ. |
| **Tách / gắn thẻ Task** | Bấm nút icon **ghim** ở góc trên thẻ Task để tách ra thành thẻ rời trên màn hình (kéo bằng `⠿` hoặc giữ kéo tiêu đề). Bấm lại nút ghim (đang sáng màu cam) để thu thẻ về hộp Todo. |
| **Chọn hạn chót** | Bấm `CHỌN NGÀY` (hoặc ngày `DD/MM`) để mở lịch tháng mini: bấm ngày bất kỳ để gán hạn, bấm **Hôm nay** để chọn nhanh ngày hiện tại, **Xóa hạn** để gỡ hạn, hoặc nhấn `Esc` / bấm ra ngoài để đóng. |
| **Tờ ghi chú (`+ Note`)** | Bấm `+ Note` trên đầu hộp Todo để tạo ghi chú mới. Bấm vào tờ note để gõ nhiều dòng (`Enter` xuống dòng, `Esc` để lưu và thoát gõ). Bấm `●` để đổi màu (vàng / hồng / xanh), kéo thanh `⠿ Note` để di chuyển. |
| **Ghim ảnh (`+ Ảnh`)** | Bấm `+ Ảnh` để chọn file `.png`, `.jpg` hoặc `.webp`. Kéo trực tiếp trên ảnh (từ `5px` trở lên) để di chuyển. Rê chuột vào ảnh để hiện nút tròn `⤢` (đổi 3 cỡ `160` / `280` / `420`px) và `✕` (gỡ ảnh và xóa bản sao). |
| **Hoàn tác & Sắp xếp** | Sau khi bấm `✕` xóa Task chính, sub-task hoặc tờ Note, bấm nút **Hoàn tác** (hiện trong `5 giây` trên hộp Todo) để khôi phục. Chạm vào món nào sẽ đưa món đó nổi lên trên cùng; kéo cạnh lại gần món khác `< 8px` để tự hút thẳng hàng. |

---

## Phát triển & Gỡ lỗi

- **Chạy thử nhanh không cần đăng xuất** (mở một phiên GNOME Shell lồng trong cửa sổ riêng trên Wayland, dùng chung dữ liệu `~/.local/share/pinboard/`):
  ```bash
  dbus-run-session -- gnome-shell --nested --wayland
  ```
- **Theo dõi log trên phiên thật**:
  ```bash
  journalctl -f -o cat /usr/bin/gnome-shell
  ```
- **Kịch bản kiểm tra thủ công**: Xem chi tiết từng hạng mục trong [TEST.md](./TEST.md).

### Lưu ý đã biết
- Khi đang gõ chữ hoặc mở lịch chọn ngày, extension giữ modal bàn phím và chuột; nhấn `Enter` (trong ô đơn dòng) hoặc `Esc` để trả lại bàn phím cho desktop.
- Trên Wayland, phiên GNOME Shell thật chỉ nạp mã nguồn `.js` mới sau khi **Log Out -> Log In** lại.

---

## Giấy phép

Phát hành theo giấy phép **MIT** — xem chi tiết trong [LICENSE.md](./LICENSE.md).
