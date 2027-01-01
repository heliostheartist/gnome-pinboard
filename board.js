import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {
    isValidBoardItem,
    loadJsonSafe,
    normalizeBoardItem,
    saveJsonSafe,
} from './todoUtils.js';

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
    try {
        const [fmt, width, height] = GdkPixbuf.Pixbuf.get_file_info(path);
        if (!fmt || width <= 0 || height <= 0)
            return null;
        const ext = ALLOWED_FORMATS.get(fmt.get_name());
        return ext ? {ext, width, height} : null;
    } catch (e) {
        console.error(e);
        return null;
    }
}

export class BoardManager {
    constructor(ext) {
        this._ext = ext;
        this._boardFile = GLib.build_filenamev([ext.dataDir, 'board.json']);
        this._imagesDir = GLib.build_filenamev([ext.dataDir, 'images']);
        this._items = [];
        this._actors = new Map();
        this._nextSeq = 1;
        this._pickingImage = false;
        this._cancellable = new Gio.Cancellable();
        this._activeProc = null;
        this._imageDragGrab = null;

        this._loadAndMount();
    }

    get count() {
        return this._items.length;
    }

    getActors() {
        return this._actors.values();
    }

    _loadAndMount() {
        const seenIds = new Set();
        const rawList = loadJsonSafe(
            this._boardFile,
            [],
            data => Array.isArray(data) && data.every(item => {
                if (!isValidBoardItem(item) || seenIds.has(item.id))
                    return false;
                seenIds.add(item.id);
                return true;
            })
        );

        this._items = rawList.map(normalizeBoardItem);
        for (const item of this._items)
            this._mountItemActor(item);
    }

    save() {
        saveJsonSafe(this._ext.dataDir, this._boardFile, this._items);
    }

    _mountItemActor(item) {
        return item.type === 'note'
            ? this._mountNoteActor(item)
            : this._mountImageActor(item);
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

    // Đưa món vừa chạm vào lên trên cùng và cập nhật thứ tự trong board.json
    bringItemToFront(item) {
        const actor = this._actors.get(item.id);
        if (actor)
            actor.get_parent()?.set_child_above_sibling(actor, null);

        const idx = this._items.indexOf(item);
        if (idx === -1)
            return;

        this._ext.onBoardItemRaised(idx, this._items.length);

        if (idx !== this._items.length - 1) {
            this._items.splice(idx, 1);
            this._items.push(item);
            this.save();
        }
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
        actor.get_parent()?.set_child_above_sibling(actor, null);
        this.save();
        return item;
    }

    // Mở hộp thoại zenity bất đồng bộ để chọn ảnh (trả mọi grab trước khi mở)
    pickAndCreateImage() {
        if (this._pickingImage)
            return;

        this._releaseImageDrag();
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
        actor.get_parent()?.set_child_above_sibling(actor, null);
        this.save();
    }

    _attachRaiseOnTouch(box, item) {
        box.connect('captured-event', (_actor, event) => {
            const t = event.type();
            if (t === Clutter.EventType.BUTTON_PRESS ||
                t === Clutter.EventType.TOUCH_BEGIN)
                this.bringItemToFront(item);
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _mountNoteActor(item) {
        const card = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            style_class: 'pinboard-note-card',
            reactive: true,
        });
        this._attachRaiseOnTouch(card, item);

        // Lớp 1: nền kính tối dùng chung class với hộp Todo + vùng đệm quanh chữ để kéo thả
        const glassSurface = new St.Widget({
            style_class: `pinboard-glass-surface pinboard-note pinboard-note-border-${item.color}`,
            x_expand: true,
            y_expand: true,
            reactive: true,
        });

        // Lớp 2: lớp phủ màu trong suốt ~15% (vàng / hồng / xanh) + ánh sáng cạnh trên
        const colorTint = new St.Widget({
            style_class: `pinboard-note-tint pinboard-note-tint-${item.color}`,
            x_expand: true,
            y_expand: true,
            reactive: false,
        });

        // Lớp 3: ô gõ chữ nằm thẳng trên nền note (không nền/viền riêng, chừa đệm xung quanh)
        const entry = new St.Entry({
            text: item.text ?? '',
            hint_text: 'Gõ ghi chú...',
            style_class: 'pinboard-note-entry',
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.START,
            can_focus: true,
        });
        const ct = entry.clutter_text;
        ct.single_line_mode = false;
        ct.activatable = true;
        ct.line_wrap = true;
        ct.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        ct.y_align = Clutter.ActorAlign.START;

        // Lớp 4: hai nút tròn đổi màu và ✕ góc trên phải (chỉ hiện 150ms khi rê chuột, nằm trên dòng chữ đầu nên không che chữ)
        const controlsBar = new St.BoxLayout({
            style_class: 'pinboard-note-controls',
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
            opacity: 0,
        });
        const colorBtn = new St.Button({
            label: '●',
            style_class: `pinboard-image-ctrl-btn pinboard-note-dot-${item.color}`,
        });
        const closeBtn = new St.Button({
            label: '✕',
            style_class: 'pinboard-image-ctrl-btn',
        });
        controlsBar.add_child(colorBtn);
        controlsBar.add_child(closeBtn);

        card.add_child(glassSurface);
        card.add_child(colorTint);
        card.add_child(entry);
        card.add_child(controlsBar);

        const setEditing = active => {
            if (active) {
                glassSurface.add_style_class_name('pinboard-note-editing');
                colorTint.add_style_class_name('pinboard-note-tint-editing');
            } else {
                glassSurface.remove_style_class_name('pinboard-note-editing');
                colorTint.remove_style_class_name('pinboard-note-tint-editing');
            }
        };

        const saveNoteText = () => {
            item.text = entry.get_text();
            this.save();
        };

        const focusNote = () => {
            setEditing(true);
            this._ext.grabModal(card, entry, () => {
                saveNoteText();
                setEditing(false);
            });
        };

        entry.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });
        ct.connect('button-press-event', () => {
            focusNote();
            return Clutter.EVENT_PROPAGATE;
        });

        ct.connect('activate', () => {
            ct.delete_selection();
            const pos = ct.get_cursor_position();
            ct.insert_text('\n', pos);
            saveNoteText();
        });
        ct.connect('text-changed', () => {
            item.text = entry.get_text();
            this.save();
            this._placeActor(card, item, false);
        });

        card.connect('captured-event', (_actor, event) => {
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                this._ext.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        let hovered = false;
        const setHovered = next => {
            if (hovered === next)
                return;
            hovered = next;
            if (hovered) {
                glassSurface.add_style_class_name('pinboard-note-hover');
                colorTint.add_style_class_name('pinboard-note-tint-hover');
            } else {
                glassSurface.remove_style_class_name('pinboard-note-hover');
                colorTint.remove_style_class_name('pinboard-note-tint-hover');
            }
            controlsBar.remove_all_transitions();
            controlsBar.ease({
                opacity: hovered ? 255 : 0,
                duration: 150,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        };

        const syncHoverWithPointer = () => {
            const [px, py] = global.get_pointer();
            const [ax, ay] = card.get_transformed_position();
            const [aw, ah] = card.get_transformed_size();
            setHovered(px >= ax && px <= ax + aw && py >= ay && py <= ay + ah);
        };

        card.connect('enter-event', () => {
            setHovered(true);
            return Clutter.EVENT_PROPAGATE;
        });
        card.connect('leave-event', (_actor, event) => {
            const related = event.get_related();
            const grabActor = global.stage.get_grab_actor();
            if ((related && (related === card || card.contains(related))) ||
                (grabActor && (grabActor === card || card.contains(grabActor))))
                return Clutter.EVENT_PROPAGATE;
            setHovered(false);
            return Clutter.EVENT_PROPAGATE;
        });

        colorBtn.connect('clicked', () => {
            const oldColor = item.color;
            const nextIdx = (NOTE_COLORS.indexOf(oldColor) + 1) % NOTE_COLORS.length;
            item.color = NOTE_COLORS[nextIdx];
            glassSurface.remove_style_class_name(`pinboard-note-border-${oldColor}`);
            glassSurface.add_style_class_name(`pinboard-note-border-${item.color}`);
            colorTint.remove_style_class_name(`pinboard-note-tint-${oldColor}`);
            colorTint.add_style_class_name(`pinboard-note-tint-${item.color}`);
            colorBtn.remove_style_class_name(`pinboard-note-dot-${oldColor}`);
            colorBtn.add_style_class_name(`pinboard-note-dot-${item.color}`);
            this.save();
        });

        closeBtn.connect('clicked', () => this._removeNote(item));

        // Kéo bằng vùng đệm quanh chữ (glassSurface), bóng đậm hơn khi kéo
        this._ext.setupActorDrag(
            glassSurface,
            card,
            (nx, ny) => {
                const monitor = Main.layoutManager.primaryMonitor;
                if (monitor) {
                    item.x = Math.round(nx - monitor.x);
                    item.y = Math.round(ny - monitor.y);
                    this.save();
                }
                syncHoverWithPointer();
            },
            null,
            glassSurface
        );

        Main.layoutManager._backgroundGroup.add_child(card);
        this._actors.set(item.id, card);
        return card;
    }

    _releaseImageDrag() {
        if (!this._imageDragGrab)
            return;
        this._imageDragGrab.dismiss();
        this._imageDragGrab = null;
    }

    _mountImageActor(item) {
        const card = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            style_class: 'pinboard-image-card',
            reactive: true,
        });
        this._attachRaiseOnTouch(card, item);

        // Lớp 1: khung kính mờ 6px (1px viền + 5px đệm) bo ngoài 18px + bóng đổ mềm
        const contentBin = new St.Bin({
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        const glassFrame = new St.Bin({
            style_class: 'pinboard-image-glass',
            x_expand: true,
            y_expand: true,
            reactive: true,
            child: contentBin,
        });

        // Lớp 2: ánh sáng phản chiếu làm cạnh trên của viền kính sáng hơn
        const topShine = new St.Widget({
            style_class: 'pinboard-image-shine',
            x_expand: true,
            y_expand: true,
            reactive: false,
        });

        // Lớp 3: hai nút viên tròn tối mờ đè góc trên phải, ẩn/hiện mượt 150ms
        const controlsBar = new St.BoxLayout({
            style_class: 'pinboard-image-controls',
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
            opacity: 0,
        });
        const sizeBtn = new St.Button({
            label: '⤢',
            style_class: 'pinboard-image-ctrl-btn',
        });
        const closeBtn = new St.Button({
            label: '✕',
            style_class: 'pinboard-image-ctrl-btn',
        });
        controlsBar.add_child(sizeBtn);
        controlsBar.add_child(closeBtn);

        card.add_child(glassFrame);
        card.add_child(topShine);
        card.add_child(controlsBar);

        const applyImageSize = () => {
            const imgPath = GLib.build_filenamev([this._imagesDir, item.file]);
            let fmt = null;
            let origW = 0;
            let origH = 0;
            try {
                if (GLib.file_test(imgPath, GLib.FileTest.IS_REGULAR))
                    [fmt, origW, origH] = GdkPixbuf.Pixbuf.get_file_info(imgPath);
            } catch (e) {
                console.error(e);
            }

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
            // St prerender qua Cairo sẽ cắt thật ảnh theo border-radius: 12px
            pic.set_style(
                `width: ${w}px; height: ${h}px; ` +
                `background-image: url("${uri}"); ` +
                `background-size: ${w}px ${h}px; ` +
                `background-repeat: no-repeat;`
            );
            contentBin.set_child(pic);
        };

        applyImageSize();

        let hovered = false;
        const setHovered = next => {
            if (hovered === next)
                return;
            hovered = next;
            if (hovered) {
                glassFrame.add_style_class_name('pinboard-image-glass-hover');
                topShine.add_style_class_name('pinboard-image-shine-hover');
            } else {
                glassFrame.remove_style_class_name('pinboard-image-glass-hover');
                topShine.remove_style_class_name('pinboard-image-shine-hover');
            }
            controlsBar.remove_all_transitions();
            controlsBar.ease({
                opacity: hovered ? 255 : 0,
                duration: 150,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        };

        const syncHoverWithPointer = () => {
            const [px, py] = global.get_pointer();
            const [ax, ay] = card.get_transformed_position();
            const [aw, ah] = card.get_transformed_size();
            setHovered(px >= ax && px <= ax + aw && py >= ay && py <= ay + ah);
        };

        card.connect('enter-event', () => {
            setHovered(true);
            return Clutter.EVENT_PROPAGATE;
        });
        card.connect('leave-event', (_actor, event) => {
            const related = event.get_related();
            const grabActor = global.stage.get_grab_actor();
            if ((related && (related === card || card.contains(related))) ||
                (grabActor && (grabActor === card || card.contains(grabActor))))
                return Clutter.EVENT_PROPAGATE;
            setHovered(false);
            return Clutter.EVENT_PROPAGATE;
        });

        sizeBtn.connect('clicked', () => {
            const curIdx = IMAGE_SIZES.indexOf(item.size);
            item.size = IMAGE_SIZES[(curIdx + 1) % IMAGE_SIZES.length];
            applyImageSize();
            this._placeActor(card, item, false);
            this.save();
            syncHoverWithPointer();
        });

        closeBtn.connect('clicked', () => this._removeImage(item));

        // Kéo thả trực tiếp bằng cách giữ vào ảnh (di chuyển < 5px không tính là kéo)
        let startX = 0;
        let startY = 0;
        let cardStartX = 0;
        let cardStartY = 0;
        let isDragging = false;

        glassFrame.connect('button-press-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._imageDragGrab)
                return Clutter.EVENT_PROPAGATE;

            this._ext.releaseKeyboard();
            this._ext.releaseDrag();
            [startX, startY] = event.get_coords();
            cardStartX = card.x;
            cardStartY = card.y;
            isDragging = false;
            this._imageDragGrab = global.stage.grab(glassFrame);
            return Clutter.EVENT_STOP;
        });

        glassFrame.connect('event', (_actor, event) => {
            if (!this._imageDragGrab)
                return Clutter.EVENT_PROPAGATE;

            const type = event.type();
            if (type === Clutter.EventType.MOTION) {
                const [cx, cy] = event.get_coords();
                if (!isDragging && Math.hypot(cx - startX, cy - startY) < 5)
                    return Clutter.EVENT_STOP;

                if (!isDragging) {
                    isDragging = true;
                    glassFrame.add_style_class_name('pinboard-image-glass-dragging');
                }
                const [nx, ny] = this._ext.dragPositionFor(
                    card, cardStartX + cx - startX, cardStartY + cy - startY);
                card.set_position(nx, ny);
                return Clutter.EVENT_STOP;
            }

            if (type === Clutter.EventType.BUTTON_RELEASE &&
                event.get_button() === Clutter.BUTTON_PRIMARY) {
                const [cx, cy] = event.get_coords();
                const wasDragging = isDragging;
                isDragging = false;
                glassFrame.remove_style_class_name('pinboard-image-glass-dragging');
                this._releaseImageDrag();

                if (wasDragging) {
                    const [nx, ny] = this._ext.dragPositionFor(
                        card, cardStartX + cx - startX, cardStartY + cy - startY);
                    card.set_position(nx, ny);
                    const monitor = Main.layoutManager.primaryMonitor;
                    if (monitor) {
                        item.x = Math.round(nx - monitor.x);
                        item.y = Math.round(ny - monitor.y);
                        this.save();
                    }
                }
                syncHoverWithPointer();
                return Clutter.EVENT_STOP;
            }

            return Clutter.EVENT_PROPAGATE;
        });

        Main.layoutManager._backgroundGroup.add_child(card);
        this._actors.set(item.id, card);
        return card;
    }

    _removeNote(item) {
        const idx = this._items.indexOf(item);
        if (idx === -1)
            return;

        const actor = this._actors.get(item.id);
        if (actor && this._ext.modalActor === actor)
            this._ext.releaseKeyboard();

        this._items.splice(idx, 1);
        this._ext.onBoardItemRemoved(idx);
        if (actor) {
            actor.destroy();
            this._actors.delete(item.id);
        }
        this.save();

        const snapshot = {...item};
        this._ext.registerUndo(() => {
            this._items.push(snapshot);
            const restored = this._mountNoteActor(snapshot);
            this._placeActor(restored, snapshot, false);
            restored.get_parent()?.set_child_above_sibling(restored, null);
            this.save();
        });
    }

    // Gỡ ảnh khỏi bảng, xóa bản chép trong images/ và cập nhật board.json
    _removeImage(item) {
        const idx = this._items.indexOf(item);
        if (idx === -1)
            return;

        this._items.splice(idx, 1);
        this._ext.onBoardItemRemoved(idx);
        const actor = this._actors.get(item.id);
        if (actor) {
            actor.destroy();
            this._actors.delete(item.id);
        }
        this.save();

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

    // Đặt lại vị trí và khôi phục đúng thứ tự chồng lớp với hộp todo (todoZ)
    placeAndRestackAll(todoBox, todoZ) {
        const split = Math.min(Math.max(0, todoZ), this._items.length);
        for (let i = 0; i < split; i++) {
            const item = this._items[i];
            const actor = this._actors.get(item.id);
            if (actor) {
                this._placeActor(actor, item, false);
                actor.get_parent()?.set_child_above_sibling(actor, null);
            }
        }

        todoBox?.get_parent()?.set_child_above_sibling(todoBox, null);

        for (let i = split; i < this._items.length; i++) {
            const item = this._items[i];
            const actor = this._actors.get(item.id);
            if (actor) {
                this._placeActor(actor, item, false);
                actor.get_parent()?.set_child_above_sibling(actor, null);
            }
        }
    }

    destroy() {
        this._releaseImageDrag();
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
