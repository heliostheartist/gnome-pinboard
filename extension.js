import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class PinboardExtension extends Extension {
    // GNOME gọi enable() khi bật extension
    enable() {
        this._grab = null;

        // File lưu: ~/.local/share/pinboard/todos.json
        this._dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pinboard']);
        this._file = GLib.build_filenamev([this._dir, 'todos.json']);
        this._todos = this._load(); // mỗi việc: {text, done}

        // Cái hộp chính, xếp con theo chiều dọc
        this._box = new St.BoxLayout({
            style_class: 'pinboard',
            vertical: true,
            reactive: true, // cho phép nhận chuột
        });

        const title = new St.Label({text: 'Việc cần làm'});
        this._list = new St.BoxLayout({vertical: true, style_class: 'pinboard-list'});
        this._entry = new St.Entry({hint_text: 'Thêm việc rồi nhấn Enter', can_focus: true});

        this._box.add_child(title);
        this._box.add_child(this._list);
        this._box.add_child(this._entry);
        this._render();

        // Bấm vào ô nhập: giành bàn phím
        this._entry.clutter_text.connect('button-press-event', () => {
            this._grabKeyboard();
            return Clutter.EVENT_PROPAGATE;
        });

        // Enter: thêm việc mới
        this._entry.clutter_text.connect('activate', () => {
            const text = this._entry.get_text().trim();
            if (text) {
                this._todos.push({text, done: false});
                this._entry.set_text('');
                this._changed();
            }
            this._releaseKeyboard();
        });

        // Esc: trả bàn phím
        this._box.connect('captured-event', (_actor, event) => {
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                this._releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        // Đặt vào lớp hình nền, nên mọi cửa sổ đều nằm trên nó
        Main.layoutManager._backgroundGroup.add_child(this._box);
        this._place();

        // Đổi màn hình thì đặt lại, tránh bị hình nền mới che
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._place());
    }

    _load() {
        if (!GLib.file_test(this._file, GLib.FileTest.EXISTS))
            return [];
        try {
            const [, bytes] = GLib.file_get_contents(this._file);
            const data = JSON.parse(new TextDecoder().decode(bytes));
            if (!Array.isArray(data))
                throw new Error('todos.json không phải là mảng');
            return data;
        } catch (e) {
            console.error(e);
            // File hỏng: đổi tên để giữ lại, không ghi đè mất
            GLib.rename(this._file, `${this._file}.bak`);
            return [];
        }
    }

    _changed() {
        GLib.mkdir_with_parents(this._dir, 0o700);
        GLib.file_set_contents(this._file, JSON.stringify(this._todos, null, 2));
        this._render();
    }

    // Vẽ lại cả danh sách từ mảng this._todos
    _render() {
        this._list.destroy_all_children();

        this._todos.forEach((todo, i) => {
            const row = new St.BoxLayout({style_class: 'pinboard-row'});
            const tick = new St.Button({label: todo.done ? '☑' : '☐', style_class: 'pinboard-button'});
            const label = new St.Label({
                text: todo.text,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: todo.done ? 'pinboard-done' : '',
            });
            const remove = new St.Button({label: '✕', style_class: 'pinboard-button'});
            label.clutter_text.line_wrap = true;

            tick.connect('clicked', () => {
                todo.done = !todo.done;
                this._changed();
            });
            remove.connect('clicked', () => {
                this._todos.splice(i, 1);
                this._changed();
            });

            row.add_child(tick);
            row.add_child(label);
            row.add_child(remove);
            this._list.add_child(row);
        });
    }

    _place() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        this._box.set_position(monitor.x + 80, monitor.y + 80);
        this._box.get_parent().set_child_above_sibling(this._box, null);
    }

    // Khi đang "modal", mọi phím và chuột đi vào hộp của mình
    _grabKeyboard() {
        if (this._grab)
            return;
        this._grab = Main.pushModal(this._box);
        this._entry.grab_key_focus();
    }

    _releaseKeyboard() {
        if (!this._grab)
            return;
        Main.popModal(this._grab);
        this._grab = null;
    }

    // GNOME gọi disable() khi tắt: phải dọn hết những gì enable() tạo ra
    disable() {
        this._releaseKeyboard();
        Main.layoutManager.disconnect(this._monitorsId);
        this._box.destroy();
        this._box = null;
        this._entry = null;
        this._list = null;
        this._todos = null;
    }
}
