import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class PinboardExtension extends Extension {
    // GNOME gọi enable() khi bật extension
    enable() {
        this._grab = null;
        this._dragGrab = null;

        // Thư mục lưu dữ liệu: ~/.local/share/pinboard/
        this._dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pinboard']);
        this._file = GLib.build_filenamev([this._dir, 'todos.json']);
        this._settingsFile = GLib.build_filenamev([this._dir, 'settings.json']);
        this._todos = this._load(); // mỗi việc: {text, done}
        this._pos = this._loadSettings(); // {x, y} tương đối theo màn hình chính

        // Cái hộp chính, xếp con theo chiều dọc
        this._box = new St.BoxLayout({
            style_class: 'pinboard',
            vertical: true,
            reactive: true, // cho phép nhận chuột
        });

        const title = new St.Label({
            text: 'Việc cần làm',
            style_class: 'pinboard-title',
            reactive: true,
        });
        this._list = new St.BoxLayout({vertical: true, style_class: 'pinboard-list'});
        this._entry = new St.Entry({hint_text: 'Thêm việc rồi nhấn Enter', can_focus: true});

        this._box.add_child(title);
        this._box.add_child(this._list);
        this._box.add_child(this._entry);
        this._render();

        this._setupDrag(title);

        // Bấm vào ô nhập (kể cả vùng đệm): giành bàn phím
        this._entry.connect('button-press-event', () => {
            this._grabKeyboard();
            return Clutter.EVENT_PROPAGATE;
        });
        this._entry.clutter_text.connect('button-press-event', () => {
            this._grabKeyboard();
            return Clutter.EVENT_PROPAGATE;
        });

        // Enter: thêm việc mới và trả bàn phím
        this._entry.clutter_text.connect('activate', () => this._submit());
        this._box.connect('key-press-event', (_actor, event) => {
            const sym = event.get_key_symbol();
            if (sym === Clutter.KEY_Return ||
                sym === Clutter.KEY_KP_Enter ||
                sym === Clutter.KEY_ISO_Enter) {
                this._submit();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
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

        // Đổi màn hình hoặc vùng làm việc (dock/thanh trên) thì đặt lại
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._place());
        this._workareasId = global.display.connect('workareas-changed', () => this._place());
    }

    // Kéo thả hộp todo bằng thanh tiêu đề
    _setupDrag(handle) {
        let startX = 0;
        let startY = 0;
        let boxStartX = 0;
        let boxStartY = 0;

        handle.connect('button-press-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._dragGrab)
                return Clutter.EVENT_PROPAGATE;
            this._releaseKeyboard();
            [startX, startY] = event.get_coords();
            boxStartX = this._box.x;
            boxStartY = this._box.y;
            this._dragGrab = global.stage.grab(handle);
            return Clutter.EVENT_STOP;
        });

        handle.connect('event', (_actor, event) => {
            if (!this._dragGrab)
                return Clutter.EVENT_PROPAGATE;

            const type = event.type();
            if (type === Clutter.EventType.MOTION) {
                const [cx, cy] = event.get_coords();
                const [nx, ny] = this._clampToWorkArea(
                    this._box, boxStartX + cx - startX, boxStartY + cy - startY);
                this._box.set_position(nx, ny);
                return Clutter.EVENT_STOP;
            }

            if (type === Clutter.EventType.BUTTON_RELEASE &&
                event.get_button() === Clutter.BUTTON_PRIMARY) {
                const [cx, cy] = event.get_coords();
                const [nx, ny] = this._clampToWorkArea(
                    this._box, boxStartX + cx - startX, boxStartY + cy - startY);
                this._box.set_position(nx, ny);
                this._releaseDrag();

                const monitor = Main.layoutManager.primaryMonitor;
                if (monitor) {
                    this._pos = {
                        x: Math.round(nx - monitor.x),
                        y: Math.round(ny - monitor.y),
                    };
                    this._saveSettings();
                }
                return Clutter.EVENT_STOP;
            }

            return Clutter.EVENT_PROPAGATE;
        });
    }

    _releaseDrag() {
        if (!this._dragGrab)
            return;
        this._dragGrab.dismiss();
        this._dragGrab = null;
    }

    _loadSettings() {
        const macDinh = {x: 80, y: 80};
        if (!GLib.file_test(this._settingsFile, GLib.FileTest.EXISTS))
            return macDinh;
        try {
            const [, bytes] = GLib.file_get_contents(this._settingsFile);
            const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
            const data = JSON.parse(text);
            if (!data || typeof data !== 'object' || Array.isArray(data) ||
                typeof data.x !== 'number' || !Number.isFinite(data.x) ||
                typeof data.y !== 'number' || !Number.isFinite(data.y))
                throw new Error('settings.json không đúng định dạng {x, y}');
            return {x: data.x, y: data.y};
        } catch (e) {
            console.error(e);
            GLib.rename(this._settingsFile, `${this._settingsFile}.bak`);
            return macDinh;
        }
    }

    _saveSettings() {
        try {
            GLib.mkdir_with_parents(this._dir, 0o700);
            GLib.file_set_contents(this._settingsFile, JSON.stringify(this._pos, null, 2));
        } catch (e) {
            console.error(e);
        }
    }

    // Kẹp tọa độ actor nằm gọn trong vùng làm việc của màn hình chính
    _clampToWorkArea(actor, stageX, stageY) {
        const idx = Main.layoutManager.primaryIndex;
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || idx < 0)
            return [stageX, stageY];

        const area = Main.layoutManager.getWorkAreaForMonitor(idx) ?? monitor;
        const [, natW] = actor.get_preferred_width(-1);
        const [, natH] = actor.get_preferred_height(natW);
        const w = natW || actor.width;
        const h = natH || actor.height;

        const maxX = Math.max(area.x, area.x + area.width - w);
        const maxY = Math.max(area.y, area.y + area.height - h);
        return [
            Math.min(Math.max(stageX, area.x), maxX),
            Math.min(Math.max(stageY, area.y), maxY),
        ];
    }

    _submit() {
        const text = this._entry.get_text().trim();
        this._entry.set_text('');
        if (text) {
            this._todos.push({text, done: false});
            this._changed();
        }
        this._releaseKeyboard();
    }

    _load() {
        if (!GLib.file_test(this._file, GLib.FileTest.EXISTS))
            return [];
        try {
            const [, bytes] = GLib.file_get_contents(this._file);
            const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
            const data = JSON.parse(text);
            const hopLe = item =>
                item !== null &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                typeof item.text === 'string' &&
                typeof item.done === 'boolean';
            if (!Array.isArray(data) || !data.every(hopLe))
                throw new Error('todos.json không đúng định dạng mảng công việc');
            return data;
        } catch (e) {
            console.error(e);
            // File hỏng: đổi tên để giữ lại, không ghi đè mất
            GLib.rename(this._file, `${this._file}.bak`);
            return [];
        }
    }

    _changed() {
        try {
            GLib.mkdir_with_parents(this._dir, 0o700);
            GLib.file_set_contents(this._file, JSON.stringify(this._todos, null, 2));
        } catch (e) {
            console.error(e);
        }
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

        if (this._box.get_parent())
            this._place();

        if (this._grab)
            this._entry.grab_key_focus();
    }

    _place() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const [x, y] = this._clampToWorkArea(
            this._box, monitor.x + this._pos.x, monitor.y + this._pos.y);
        this._box.set_position(x, y);
        this._box.get_parent().set_child_above_sibling(this._box, null);
    }

    // Khi đang "modal", mọi phím và chuột đi vào hộp của mình
    _grabKeyboard() {
        if (!this._grab)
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
        this._releaseDrag();
        this._releaseKeyboard();
        if (this._monitorsId) {
            Main.layoutManager.disconnect(this._monitorsId);
            this._monitorsId = null;
        }
        if (this._workareasId) {
            global.display.disconnect(this._workareasId);
            this._workareasId = null;
        }
        this._box.destroy();
        this._box = null;
        this._entry = null;
        this._list = null;
        this._todos = null;
        this._pos = null;
        this._dir = null;
        this._file = null;
        this._settingsFile = null;
    }
}
