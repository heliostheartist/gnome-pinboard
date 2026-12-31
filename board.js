import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const NOTE_COLORS = ['yellow', 'pink', 'blue'];

export class BoardManager {
    constructor(ext) {
        this._ext = ext;
        this._items = []; // danh sách dữ liệu món trên bảng
        this._actors = new Map(); // id -> St.BoxLayout
        this._nextSeq = 1;
    }

    createNote() {
        const monitor = Main.layoutManager.primaryMonitor;
        const offset = ((this._items.length % 6) * 24);
        let relX = 380 + offset;
        let relY = 80 + offset;
        if (monitor && this._ext.box) {
            relX = (this._ext.box.x - monitor.x) + 300 + offset;
            relY = (this._ext.box.y - monitor.y) + offset;
        }

        const item = {
            id: `note-${Date.now()}-${this._nextSeq++}`,
            type: 'note',
            x: Math.round(relX),
            y: Math.round(relY),
            color: 'yellow',
            text: '',
        };
        this._items.push(item);
        const actor = this._mountNoteActor(item);
        this._placeActor(actor, item, true);
        return item;
    }

    _mountNoteActor(item) {
        const box = new St.BoxLayout({
            style_class: `pinboard-note pinboard-note-${item.color}`,
            vertical: true,
            reactive: true,
        });

        // Thanh trên cùng: kéo thả + nút đổi màu + nút xóa
        const topBar = new St.BoxLayout({style_class: 'pinboard-item-bar'});
        const grip = new St.Label({
            text: '⠿ Note',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            style_class: 'pinboard-item-grip',
        });
        const colorBtn = new St.Button({
            label: '●',
            style_class: 'pinboard-mini-btn',
        });
        const closeBtn = new St.Button({
            label: '✕',
            style_class: 'pinboard-mini-btn',
        });

        topBar.add_child(grip);
        topBar.add_child(colorBtn);
        topBar.add_child(closeBtn);

        // Ô nhập nhiều dòng: Enter xuống dòng, Esc lưu và trả bàn phím
        const entry = new St.Entry({
            text: item.text ?? '',
            hint_text: 'Gõ ghi chú...',
            style_class: 'pinboard-note-entry',
            can_focus: true,
        });
        const ct = entry.clutter_text;
        ct.single_line_mode = false;
        ct.activatable = true;
        ct.line_wrap = true;
        ct.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        ct.y_align = Clutter.ActorAlign.START;

        box.add_child(topBar);
        box.add_child(entry);

        const saveNoteText = () => {
            item.text = entry.get_text();
        };

        const focusNote = () => {
            this._ext.grabModal(box, entry, saveNoteText);
        };
        entry.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });
        ct.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });
        // Bấm vào khoảng trống bên dưới trên tờ note cũng mở gõ chữ
        box.connect('button-press-event', (_actor, event) => {
            if (event.get_button() === Clutter.BUTTON_PRIMARY)
                focusNote();
            return Clutter.EVENT_PROPAGATE;
        });

        // Enter: chèn ký tự xuống dòng ngay tại con trỏ
        ct.connect('activate', () => {
            ct.delete_selection();
            const pos = ct.get_cursor_position();
            ct.insert_text('\n', pos);
            item.text = entry.get_text();
        });

        ct.connect('text-changed', () => {
            item.text = entry.get_text();
            this._placeActor(box, item, false);
        });

        // Esc: lưu nội dung và trả bàn phím
        box.connect('captured-event', (_actor, event) => {
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                saveNoteText();
                this._ext.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        // Đổi qua lại 3 màu: vàng -> hồng -> xanh
        colorBtn.connect('clicked', () => {
            const oldColor = item.color;
            const nextIdx = (NOTE_COLORS.indexOf(oldColor) + 1) % NOTE_COLORS.length;
            item.color = NOTE_COLORS[nextIdx];
            box.remove_style_class_name(`pinboard-note-${oldColor}`);
            box.add_style_class_name(`pinboard-note-${item.color}`);
        });

        closeBtn.connect('clicked', () => this._removeNote(item));

        this._ext.setupActorDrag(grip, box, (nx, ny) => {
            const monitor = Main.layoutManager.primaryMonitor;
            if (monitor) {
                item.x = Math.round(nx - monitor.x);
                item.y = Math.round(ny - monitor.y);
            }
        });

        Main.layoutManager._backgroundGroup.add_child(box);
        this._actors.set(item.id, box);
        return box;
    }

    _removeNote(item) {
        const idx = this._items.indexOf(item);
        if (idx === -1)
            return;

        const actor = this._actors.get(item.id);
        if (actor && this._ext.modalActor === actor)
            this._ext.releaseKeyboard();

        this._items.splice(idx, 1);
        if (actor) {
            actor.destroy();
            this._actors.delete(item.id);
        }

        const snapshot = {...item};
        this._ext.registerUndo(() => {
            this._items.splice(Math.min(idx, this._items.length), 0, snapshot);
            const restored = this._mountNoteActor(snapshot);
            this._placeActor(restored, snapshot, false);
        });
    }

    _placeActor(actor, item, updateSavedCoords) {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || !actor.get_parent())
            return;
        const [x, y] = this._ext.clampToWorkArea(
            actor, monitor.x + item.x, monitor.y + item.y);
        actor.set_position(x, y);
        if (updateSavedCoords) {
            item.x = Math.round(x - monitor.x);
            item.y = Math.round(y - monitor.y);
        }
    }

    placeAll() {
        for (const item of this._items) {
            const actor = this._actors.get(item.id);
            if (actor) {
                this._placeActor(actor, item, false);
                actor.get_parent()?.set_child_above_sibling(actor, null);
            }
        }
    }

    destroy() {
        for (const actor of this._actors.values())
            actor.destroy();
        this._actors.clear();
        this._items = [];
    }
}
