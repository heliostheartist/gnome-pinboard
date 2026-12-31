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
| `extension.js` | Toàn bộ logic: `enable()`, `disable()`, todo, lưu file |
| `stylesheet.css` | Giao diện |

Dữ liệu: `~/.local/share/pinboard/todos.json`, dạng `[{"text": "...", "done": false}]`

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
- [ ] Chặng 1: thêm, tick, xóa, lưu JSON (đã viết code, chưa kiểm tra)
- [ ] Chặng 2: sửa chỗ khó chịu khi dùng thật (kéo thả vị trí, deadline, chia theo môn)
- [ ] Chặng 3: bảng ghim có ảnh và tờ note, sắp xếp tự do

## Vấn đề đã biết
- Cần tắt DING (icon desktop) thì mới bấm được
- Đang gõ thì extension giữ chuột và bàn phím; Enter hoặc Esc để thoát
- Xóa việc không hỏi lại

## Quy ước khi sửa code
- Code đơn giản, ít trừu tượng, comment tiếng Việt dễ hiểu
- Mọi thứ tạo trong `enable()` phải được dọn trong `disable()`
- Mỗi lần chỉ làm một việc nhỏ, chạy được rồi mới làm tiếp
