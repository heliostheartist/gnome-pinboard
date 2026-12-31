# Pinboard

Bảng ghim todo nằm thẳng trên desktop. Làm cho vui, trước hết để tự dùng.

## Môi trường
- Ubuntu 24.04, GNOME Shell 46.0, Wayland
- GNOME Shell extension viết bằng GJS (ES modules), giao diện `St`
- UUID: `pinboard@helios.local`

## Cấu trúc
| File | Vai trò |
|---|---|
| `metadata.json` | Tên, UUID, phiên bản GNOME hỗ trợ |
| `extension.js` | `enable()`, `disable()`, hộp todo, quản lý grab bàn phím/kéo thả |
| `board.js` | Tờ note, ghim ảnh qua `zenity`, lưu `board.json` và thứ tự chồng lớp |
| `todoUtils.js` | Đọc/ghi JSON an toàn (`.bak`), xử lý hạn chót `@YYYY-MM-DD`, nhóm `#tag` |
| `stylesheet.css` | Giao diện hộp todo, tờ note 3 màu và thẻ ảnh |
| `TEST.md` | Danh sách bước kiểm tra bằng tay cho từng mục |

Dữ liệu trong `~/.local/share/pinboard/`:
- `todos.json`: danh sách việc `[{text, done, due?, tag?}]`
- `settings.json`: vị trí hộp todo `{x, y, z?}`
- `board.json`: các món trên bảng `[{id, type: "note"|"image", x, y, color, text, file, size}]`
- `images/`: bản sao các ảnh đã ghim (`png`, `jpg`, `webp`)

## Cài đặt
Link thư mục code vào chỗ GNOME đọc extension, rồi đăng xuất và đăng nhập lại:

    ln -s ~/pinboard ~/.local/share/gnome-shell/extensions/pinboard@helios.local
    gnome-extensions enable pinboard@helios.local
    gnome-extensions disable ding@rastersoft.com   # icon desktop chặn chuột

## Vòng lặp phát triển
- Sửa code xong, thử trong cửa sổ riêng: `dbus-run-session -- gnome-shell --nested --wayland`
  (dùng chung file `todos.json` với phiên thật)
- Phiên thật chỉ nạp code mới sau khi đăng nhập lại
- Xem log phiên thật: `journalctl -f -o cat /usr/bin/gnome-shell`

## Lộ trình
- [x] Chặng 0: ô trên desktop, nhận chuột và bàn phím
- [ ] Chặng 1: thêm, tick, xóa, lưu JSON (đã hoàn thiện code, chờ kiểm tra tay theo `TEST.md`)
- [ ] Chặng 2: kéo thả vị trí, deadline, chia theo môn, thanh cuộn & hoàn tác (đã viết code, chờ kiểm tra tay theo `TEST.md`)
- [ ] Chặng 3: bảng ghim tờ note và ảnh, lưu `board.json` & thứ tự lớp (đã viết code, chờ kiểm tra tay theo `TEST.md`)

## Vấn đề đã biết
- Cần tắt DING (icon desktop) thì mới bấm được
- Đang gõ thì extension giữ chuột và bàn phím; Enter hoặc Esc để thoát
- Xóa việc không hỏi lại

## Quy ước khi sửa code
- Code đơn giản, ít trừu tượng, comment tiếng Việt dễ hiểu
- Mọi thứ tạo trong `enable()` phải được dọn trong `disable()`
- Mỗi lần chỉ làm một việc nhỏ, chạy được rồi mới làm tiếp
