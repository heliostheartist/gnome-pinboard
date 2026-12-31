import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const NOTE_COLORS = ['yellow', 'pink', 'blue'];
const IMAGE_SIZES = [160, 280, 420];
const ALLOWED_FORMATS = new Map([
    ['png', 'png'],
    ['jpeg', 'jpg'],
    ['webp', 'webp'],
]);

// Kiểm tra file ảnh được chọn có phải png/jpg/webp thật không
export function inspectImageFile(path) {
    if (typeof path !== 'string' || !/\.(png|jpe?g|webp)$/i.test(path))
        return null;
    if (!GLib.file_test(path, GLib.FileTest.IS_REGULAR))
        return null;
    const [fmt, width, height] = GdkPixbuf.Pixbuf.get_file_info(path);
    if (!fmt || width <= 0 || height <= 0)
        return null;
    const ext = ALLOWED_FORMATS.get(fmt.get_name());
    if (!ext)
        return null;
    return {ext, width, height};
}

export class BoardManager {
    constructor(ext) {
        this._ext = ext;
        this._imagesDir = GLib.build_filenamev([ext.dataDir, 'images']);
        this._items = [];
        this._actors = new Map();
        this._nextSeq = 1;
        this._pickingImage = false;
        this._cancellable = new Gio.Cancellable();
        this._activeProc = null;
    }

    _defaultSpawnCoords() {
        const monitor = Main.layoutManager.primaryMonitor;
        const offset = (this._items.length % 6) * 24;
        let x = 380 + offset;
        let y = 80 + offset;
        if (monitor && this._ext.box) {
            x = (this._ext.box.x - monitor.x) + 300 + offset;
            y = (this._ext.box.y - monitor.y) + offset;
        }
        return {x: Math.round(x), y: Math.round(y)};
    }

    createNote() {
        const {x, y} = this._defaultSpawnCoords();
        const item = {
            id: `note-${Date.now()}-${this._nextSeq++}`,
            type: 'note',
            x,
            y,
            color: 'yellow',
            text: '',
        };
        this._items.push(item);
        const actor = this._mountNoteActor(item);
        this._placeActor(actor, item, true);
        return item;
    }

    // Mở hộp thoại zenity bất đồng bộ để chọn ảnh (trả mọi grab trước khi mở)
    pickAndCreateImage() {
        if (this._pickingImage)
            return;

        this._ext.releaseDrag();
        this._ext.releaseKeyboard();

        const zenityPath = GLib.find_program_in_path('zenity');
        if (!zenityPath) {
            console.error('Pinboard: không tìm thấy zenity trên hệ thống');
            Main.notify('Pinboard', 'Máy chưa cài zenity nên không mở được hộp chọn ảnh.');
            return;
        }

        this._pickingImage = true;
        try {
            const proc = Gio.Subprocess.new(
                [
                    zenityPath,
                    '--file-selection',
                    '--title=Chọn ảnh ghim (PNG, JPG, WEBP)',
                    '--file-filter=Ảnh (png, jpg, webp) | *.png *.PNG *.jpg *.JPG *.jpeg *.JPEG *.webp *.WEBP',
                ],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            this._activeProc = proc;

            proc.communicate_utf8_async(null, this._cancellable, (sub, res) => {
                this._pickingImage = false;
                if (this._activeProc === sub)
                    this._activeProc = null;

                let stdout = '';
                try {
                    [, stdout] = sub.communicate_utf8_finish(res);
                } catch (e) {
                    if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        console.error(e);
                    return;
                }

                if (!sub.get_successful())
                    return;

                const selected = (stdout ?? '').trim();
                if (selected)
                    this._importSelectedImage(selected);
            });
        } catch (e) {
            this._pickingImage = false;
            this._activeProc = null;
            console.error(e);
        }
    }

    _importSelectedImage(selectedPath) {
        const info = inspectImageFile(selectedPath);
        if (!info) {
            Main.notify('Pinboard', 'Chỉ nhận file ảnh PNG, JPG hoặc WEBP hợp lệ.');
            return;
        }

        const seq = this._nextSeq++;
        const fileName = `img-${Date.now()}-${seq}.${info.ext}`;
        const destPath = GLib.build_filenamev([this._imagesDir, fileName]);

        try {
            GLib.mkdir_with_parents(this._imagesDir, 0o700);
            const srcFile = Gio.File.new_for_path(selectedPath);
            const destFile = Gio.File.new_for_path(destPath);
            srcFile.copy(destFile, Gio.FileCopyFlags.OVERWRITE, null, null);
        } catch (e) {
            console.error(e);
            Main.notify('Pinboard', 'Không thể chép file ảnh vào thư mục dữ liệu.');
            return;
        }

        const {x, y} = this._defaultSpawnCoords();
        const item = {
            id: `img-${Date.now()}-${seq}`,
            type: 'image',
            x,
            y,
            file: fileName,
            size: 280,
        };
        this._items.push(item);
        const actor = this._mountImageActor(item);
        this._placeActor(actor, item, true);
    }

    _mountNoteActor(item) {
        const box = new St.BoxLayout({
            style_class: `pinboard-note pinboard-note-${item.color}`,
            vertical: true,
            reactive: true,
        });

        const topBar = new St.BoxLayout({style_class: 'pinboard-item-bar'});
        const grip = new St.Label({
            text: '⠿ Note',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            style_class: 'pinboard-item-grip',
        });
        const colorBtn = new St.Button({label: '●', style_class: 'pinboard-mini-btn'});
        const closeBtn = new St.Button({label: '✕', style_class: 'pinboard-mini-btn'});
        topBar.add_child(grip);
        topBar.add_child(colorBtn);
        topBar.add_child(closeBtn);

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
        const focusNote = () => this._ext.grabModal(box, entry, saveNoteText);

        entry.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });
        ct.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });
        box.connect('button-press-event', (_actor, event) => {
            if (event.get_button() === Clutter.BUTTON_PRIMARY)
                focusNote();
            return Clutter.EVENT_PROPAGATE;
        });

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

        box.connect('captured-event', (_actor, event) => {
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                saveNoteText();
                this._ext.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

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

    _mountImageActor(item) {
        const box = new St.BoxLayout({
            style_class: 'pinboard-image-card',
            vertical: true,
            reactive: true,
        });

        const topBar = new St.BoxLayout({style_class: 'pinboard-item-bar'});
        const grip = new St.Label({
            text: '⠿ Ảnh',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            style_class: 'pinboard-item-grip',
        });
        const sizeBtn = new St.Button({
            label: `${item.size}`,
            style_class: 'pinboard-mini-btn',
        });
        const closeBtn = new St.Button({
            label: '✕',
            style_class: 'pinboard-mini-btn',
        });
        topBar.add_child(grip);
        topBar.add_child(sizeBtn);
        topBar.add_child(closeBtn);

        const contentBin = new St.Bin({x_align: Clutter.ActorAlign.CENTER});
        box.add_child(topBar);
        box.add_child(contentBin);

        const applyImageSize = () => {
            sizeBtn.label = `${item.size}`;
            const imgPath = GLib.build_filenamev([this._imagesDir, item.file]);
            const [fmt, origW, origH] = GdkPixbuf.Pixbuf.get_file_info(imgPath);
            if (!fmt || origW <= 0 || origH <= 0) {
                const missing = new St.Label({
                    text: `Thiếu ảnh: ${item.file}`,
                    style_class: 'pinboard-image-missing',
                });
                missing.clutter_text.line_wrap = true;
                missing.set_style(`width: ${item.size}px;`);
                contentBin.set_child(missing);
                return;
            }

            const w = item.size;
            const h = Math.max(1, Math.round((w * origH) / origW));
            const uri = GLib.filename_to_uri(imgPath, null);
            const pic = new St.Widget({style_class: 'pinboard-image-pic'});
            pic.set_style(
                `width: ${w}px; height: ${h}px; ` +
                `background-image: url("${uri}"); ` +
                `background-size: ${w}px ${h}px; ` +
                `background-repeat: no-repeat;`
            );
            contentBin.set_child(pic);
        };

        applyImageSize();

        sizeBtn.connect('clicked', () => {
            const curIdx = IMAGE_SIZES.indexOf(item.size);
            item.size = IMAGE_SIZES[(curIdx + 1) % IMAGE_SIZES.length];
            applyImageSize();
            this._placeActor(box, item, false);
        });

        closeBtn.connect('clicked', () => this._removeImage(item));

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

    // Gỡ ảnh khỏi bảng và xóa luôn bản đã chép trong images/
    _removeImage(item) {
        const idx = this._items.indexOf(item);
        if (idx === -1)
            return;

        this._items.splice(idx, 1);
        const actor = this._actors.get(item.id);
        if (actor) {
            actor.destroy();
            this._actors.delete(item.id);
        }

        if (item.file) {
            const imgPath = GLib.build_filenamev([this._imagesDir, item.file]);
            if (GLib.file_test(imgPath, GLib.FileTest.EXISTS))
                GLib.unlink(imgPath);
        }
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
        this._cancellable.cancel();
        if (this._activeProc) {
            this._activeProc.force_exit();
            this._activeProc = null;
        }
        this._pickingImage = false;
        for (const actor of this._actors.values())
            actor.destroy();
        this._actors.clear();
        this._items = [];
    }
}
