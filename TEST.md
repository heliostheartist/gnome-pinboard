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
