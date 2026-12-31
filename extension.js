import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BoardManager} from './board.js';
import {
    formatDue,
    groupAndSortTodos,
    isValidTodo,
    loadJsonSafe,
    parseTodoInput,
    saveJsonSafe,
    todayString,
} from './todoUtils.js';

export default class PinboardExtension extends Extension {
    enable() {
        this._grab = null;
        this._modalActor = null;
        this._modalFocus = null;
        this._modalOnRelease = null;
        this._dragGrab = null;
        this._today = todayString();
        this._undoAction = null;
        this._undoTimerId = 0;

        // Thư mục lưu dữ liệu: ~/.local/share/pinboard/
        this._dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pinboard']);
        this._file = GLib.build_filenamev([this._dir, 'todos.json']);
        this._settingsFile = GLib.build_filenamev([this._dir, 'settings.json']);
        this._todos = this._load();
        this._pos = this._loadSettings();

        this._box = new St.BoxLayout({
            style_class: 'pinboard',
            vertical: true,
            reactive: true,
        });

        // Thanh đầu hộp todo: tiêu đề để kéo thả + nút "+ Note"
        const header = new St.BoxLayout({style_class: 'pinboard-header'});
        const title = new St.Label({
            text: 'Việc cần làm',
            style_class: 'pinboard-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
        });
        const addNoteBtn = new St.Button({
            label: '+ Note',
            style_class: 'pinboard-mini-btn',
        });
        const addImageBtn = new St.Button({
            label: '+ Ảnh',
            style_class: 'pinboard-mini-btn',
        });
        header.add_child(title);
        header.add_child(addNoteBtn);
        header.add_child(addImageBtn);

        this._list = new St.BoxLayout({vertical: true, style_class: 'pinboard-list'});
        this._scrollView = new St.ScrollView({
            style_class: 'pinboard-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            child: this._list,
        });
        this._undoBtn = new St.Button({
            label: 'Hoàn tác',
            style_class: 'pinboard-button pinboard-undo',
            visible: false,
        });
        this._undoBtn.connect('clicked', () => this._runUndo());
        this._entry = new St.Entry({hint_text: 'Thêm việc (#môn @YYYY-MM-DD)', can_focus: true});

        this._box.add_child(header);
        this._box.add_child(this._scrollView);
        this._box.add_child(this._undoBtn);
        this._box.add_child(this._entry);

        Main.layoutManager._backgroundGroup.add_child(this._box);
        this._board = new BoardManager(this);
        addNoteBtn.connect('clicked', () => this._board.createNote());
        addImageBtn.connect('clicked', () => this._board.pickAndCreateImage());

        this._render();
        this._placeAll();

        this.setupActorDrag(title, this._box, (nx, ny) => {
            const monitor = Main.layoutManager.primaryMonitor;
            if (monitor) {
                this._pos = {
                    x: Math.round(nx - monitor.x),
                    y: Math.round(ny - monitor.y),
                };
                this._saveSettings();
            }
        });

        // Bấm vào ô nhập todo: giành bàn phím
        const focusTodoEntry = () => this.grabModal(this._box, this._entry, null);
        this._entry.connect('button-press-event', () => {
            focusTodoEntry();
            return Clutter.EVENT_PROPAGATE;
        });
        this._entry.clutter_text.connect('button-press-event', () => {
            focusTodoEntry();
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

        // Chạm vào hộp todo thì đưa hộp todo lên trên cùng trong bảng ghim
        this._box.connect('captured-event', (_actor, event) => {
            const t = event.type();
            if (t === Clutter.EventType.BUTTON_PRESS ||
                t === Clutter.EventType.TOUCH_BEGIN)
                this._bringTodoToFront();
            if (t === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                this.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._placeAll());
        this._workareasId = global.display.connect('workareas-changed', () => this._placeAll());

        this._dayTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 180, () => {
            const nowDay = todayString();
            if (nowDay !== this._today) {
                this._today = nowDay;
                this._render();
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    get box() {
        return this._box;
    }

    get dataDir() {
        return this._dir;
    }

    get modalActor() {
        return this._modalActor;
    }

    _submit() {
        const raw = this._entry.get_text();
        this._entry.set_text('');
        const todo = parseTodoInput(raw);
        if (todo) {
            this._todos.push(todo);
            this._changed();
        }
        this.releaseKeyboard();
    }

    // Dùng chung cho kéo thả hộp todo và các món trên bảng ghim
    setupActorDrag(handle, targetActor, onDrop) {
        let startX = 0;
        let startY = 0;
        let actorStartX = 0;
        let actorStartY = 0;

        handle.connect('button-press-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._dragGrab)
                return Clutter.EVENT_PROPAGATE;
            this.releaseKeyboard();
            [startX, startY] = event.get_coords();
            actorStartX = targetActor.x;
            actorStartY = targetActor.y;
            this._dragGrab = global.stage.grab(handle);
            return Clutter.EVENT_STOP;
        });

        handle.connect('event', (_actor, event) => {
            if (!this._dragGrab)
                return Clutter.EVENT_PROPAGATE;

            const type = event.type();
            if (type === Clutter.EventType.MOTION) {
                const [cx, cy] = event.get_coords();
                const [nx, ny] = this.clampToWorkArea(
                    targetActor, actorStartX + cx - startX, actorStartY + cy - startY);
                targetActor.set_position(nx, ny);
                return Clutter.EVENT_STOP;
            }

            if (type === Clutter.EventType.BUTTON_RELEASE &&
                event.get_button() === Clutter.BUTTON_PRIMARY) {
                const [cx, cy] = event.get_coords();
                const [nx, ny] = this.clampToWorkArea(
                    targetActor, actorStartX + cx - startX, actorStartY + cy - startY);
                targetActor.set_position(nx, ny);
                this.releaseDrag();
                onDrop?.(nx, ny);
                return Clutter.EVENT_STOP;
            }

            return Clutter.EVENT_PROPAGATE;
        });
    }

    releaseDrag() {
        if (!this._dragGrab)
            return;
        this._dragGrab.dismiss();
        this._dragGrab = null;
    }

    _load() {
        return loadJsonSafe(
            this._file,
            [],
            data => Array.isArray(data) && data.every(isValidTodo)
        );
    }

    _loadSettings() {
        const data = loadJsonSafe(
            this._settingsFile,
            {x: 80, y: 80},
            d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
                typeof d.x === 'number' && Number.isFinite(d.x) &&
                typeof d.y === 'number' && Number.isFinite(d.y) &&
                (d.z === undefined || (typeof d.z === 'number' && Number.isFinite(d.z)))
        );
        const res = {x: data.x, y: data.y};
        if (data.z !== undefined)
            res.z = Math.max(0, Math.round(data.z));
        return res;
    }

    _bringTodoToFront() {
        this._box?.get_parent()?.set_child_above_sibling(this._box, null);
        if (!this._board)
            return;
        if (this._pos.z !== this._board.count) {
            this._pos.z = this._board.count;
            this._saveSettings();
        }
    }

    onBoardItemRaised(oldIndex, totalCount) {
        const curZ = this._pos.z ?? 0;
        if (oldIndex < curZ) {
            this._pos.z = Math.max(0, Math.min(curZ - 1, totalCount));
            this._saveSettings();
        }
    }

    onBoardItemRemoved(removedIndex) {
        const curZ = this._pos.z ?? 0;
        if (removedIndex < curZ) {
            this._pos.z = Math.max(0, curZ - 1);
            this._saveSettings();
        }
    }

    _saveSettings() {
        saveJsonSafe(this._dir, this._settingsFile, this._pos);
    }

    _changed() {
        saveJsonSafe(this._dir, this._file, this._todos);
        this._render();
    }

    clampToWorkArea(actor, stageX, stageY) {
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

    _render() {
        this._today = todayString();
        this._list.destroy_all_children();

        const groups = groupAndSortTodos(this._todos);
        for (const group of groups) {
            this._list.add_child(new St.Label({
                text: group.title,
                style_class: 'pinboard-group-title',
            }));

            for (const {todo} of group.items) {
                const row = new St.BoxLayout({style_class: 'pinboard-row'});
                const tick = new St.Button({label: todo.done ? '☑' : '☐', style_class: 'pinboard-button'});
                const label = new St.Label({
                    text: todo.text,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: todo.done ? 'pinboard-done' : '',
                });
                label.clutter_text.line_wrap = true;

                row.add_child(tick);
                row.add_child(label);

                if (todo.due) {
                    let dueClass = 'pinboard-due';
                    if (todo.done)
                        dueClass += ' pinboard-done';
                    else if (todo.due < this._today)
                        dueClass += ' pinboard-due-overdue';
                    else if (todo.due === this._today)
                        dueClass += ' pinboard-due-today';

                    row.add_child(new St.Label({
                        text: formatDue(todo.due),
                        y_align: Clutter.ActorAlign.CENTER,
                        style_class: dueClass,
                    }));
                }

                const remove = new St.Button({label: '✕', style_class: 'pinboard-button'});
                row.add_child(remove);

                tick.connect('clicked', () => {
                    todo.done = !todo.done;
                    this._changed();
                });
                remove.connect('clicked', () => this._deleteTodo(todo));

                this._list.add_child(row);
            }
        }

        this._scrollView.visible = this._todos.length > 0;

        if (this._box.get_parent())
            this._placeTodoBox();

        if (this._grab && this._modalActor === this._box)
            this._entry.grab_key_focus();
    }

    _deleteTodo(todo) {
        const idx = this._todos.indexOf(todo);
        if (idx === -1)
            return;
        this._todos.splice(idx, 1);
        this.registerUndo(() => {
            this._todos.splice(Math.min(idx, this._todos.length), 0, todo);
            this._changed();
        });
        this._changed();
    }

    // Hiện nút Hoàn tác trong 5 giây cho đúng món vừa xóa gần nhất (todo hoặc note)
    registerUndo(restoreFn) {
        if (this._undoTimerId) {
            GLib.source_remove(this._undoTimerId);
            this._undoTimerId = 0;
        }
        this._undoAction = restoreFn;
        this._undoBtn.show();
        if (this._box?.get_parent())
            this._placeTodoBox();

        this._undoTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._undoTimerId = 0;
            this._undoAction = null;
            if (this._undoBtn) {
                this._undoBtn.hide();
                if (this._box?.get_parent())
                    this._placeTodoBox();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _runUndo() {
        if (!this._undoAction)
            return;
        const fn = this._undoAction;
        this._clearUndo();
        fn();
    }

    _clearUndo() {
        if (this._undoTimerId) {
            GLib.source_remove(this._undoTimerId);
            this._undoTimerId = 0;
        }
        this._undoAction = null;
        if (this._undoBtn)
            this._undoBtn.hide();
    }

    _placeTodoBox() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || !this._box?.get_parent())
            return;
        const [x, y] = this.clampToWorkArea(
            this._box, monitor.x + this._pos.x, monitor.y + this._pos.y);
        this._box.set_position(x, y);
    }

    _placeAll() {
        this._placeTodoBox();
        const todoZ = this._pos.z ?? 0;
        if (this._board)
            this._board.placeAndRestackAll(this._box, todoZ);
        else
            this._box?.get_parent()?.set_child_above_sibling(this._box, null);
    }

    grabModal(actor, focusTarget, onRelease) {
        if (this._grab && this._modalActor !== actor)
            this.releaseKeyboard();
        if (!this._grab) {
            this._grab = Main.pushModal(actor);
            this._modalActor = actor;
            this._modalOnRelease = onRelease;
        }
        this._modalFocus = focusTarget;
        focusTarget.grab_key_focus();
    }

    releaseKeyboard() {
        if (!this._grab)
            return;
        const onRelease = this._modalOnRelease;
        const grab = this._grab;
        this._grab = null;
        this._modalActor = null;
        this._modalFocus = null;
        this._modalOnRelease = null;
        onRelease?.();
        Main.popModal(grab);
    }

    disable() {
        this._clearUndo();
        if (this._dayTimerId) {
            GLib.source_remove(this._dayTimerId);
            this._dayTimerId = 0;
        }
        this.releaseDrag();
        this.releaseKeyboard();
        if (this._monitorsId) {
            Main.layoutManager.disconnect(this._monitorsId);
            this._monitorsId = null;
        }
        if (this._workareasId) {
            global.display.disconnect(this._workareasId);
            this._workareasId = null;
        }
        this._board?.destroy();
        this._board = null;
        this._box.destroy();
        this._box = null;
        this._entry = null;
        this._list = null;
        this._scrollView = null;
        this._undoBtn = null;
        this._todos = null;
        this._pos = null;
        this._today = null;
        this._dir = null;
        this._file = null;
        this._settingsFile = null;
    }
}
