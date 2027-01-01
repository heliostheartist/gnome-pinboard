import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BoardManager} from './board.js';
import {CalendarPopup} from './calendarPopup.js';
import {GlassContainer} from './glassShadow.js';
import {buildTaskCard} from './taskCard.js';
import {
    clampRectToArea,
    isValidTodo,
    loadJsonSafe,
    normalizeTodo,
    parseTaskText,
    saveJsonSafe,
    serializeTodo,
    snapRectToOthers,
    todayString,
} from './todoUtils.js';

export default class PinboardExtension extends Extension {
    enable() {
        this._grab = null;
        this._modalActor = null;
        this._modalFocus = null;
        this._modalOnRelease = null;
        this._modalOnSubmit = null;
        this._dragGrab = null;
        this._today = todayString();
        this._undoAction = null;
        this._undoTimerId = 0;
        this._pinnedActors = new Map(); // task -> St.Bin trên _backgroundGroup

        this._dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pinboard']);
        this._file = GLib.build_filenamev([this._dir, 'todos.json']);
        this._settingsFile = GLib.build_filenamev([this._dir, 'settings.json']);
        const iconsDir = this.dir.get_child('icons');
        this._pinIcon = new Gio.FileIcon({file: iconsDir.get_child('pin-symbolic.svg')});
        this._pinActiveIcon = new Gio.FileIcon({file: iconsDir.get_child('pin-active-symbolic.svg')});
        this._todos = this._load();
        this._pos = this._loadSettings();

        this._box = new GlassContainer({
            radius: 18,
            reactive: true,
        });
        this._glassPanel = new St.BoxLayout({
            style_class: 'pinboard-glass-surface pinboard',
            vertical: true,
            x_expand: true,
            y_expand: true,
        });
        const todoTopShine = new St.Widget({
            style_class: 'pinboard-glass-shine',
            x_expand: true,
            y_expand: true,
            reactive: false,
        });
        this._box._glassTarget = {surface: this._glassPanel, shine: todoTopShine};
        this._attachGlassHover(this._box);

        // Thanh đầu hộp todo: tiêu đề để kéo thả + nút "+ Note" và "+ Ảnh"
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
            style_class: 'pinboard-top-btn',
        });
        const addImageBtn = new St.Button({
            label: '+ Ảnh',
            style_class: 'pinboard-top-btn',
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
            style_class: 'pinboard-undo',
            visible: false,
        });
        this._undoBtn.connect('clicked', () => this._runUndo());

        // Khung nét đứt "+ Thêm task chính..." giống ảnh mẫu
        this._entry = new St.Entry({
            hint_text: '+ Thêm task chính...',
            can_focus: true,
            style_class: 'pinboard-add-project-entry',
        });

        this._glassPanel.add_child(header);
        this._glassPanel.add_child(this._scrollView);
        this._glassPanel.add_child(this._undoBtn);
        this._glassPanel.add_child(this._entry);
        this._box.addLayer(this._glassPanel);
        this._box.addLayer(todoTopShine);

        Main.layoutManager._backgroundGroup.add_child(this._box);
        this._calendar = new CalendarPopup(this);
        this._board = new BoardManager(this);
        addNoteBtn.connect('clicked', () => this._board.createNote());
        addImageBtn.connect('clicked', () => this._board.pickAndCreateImage());

        this._render();
        this._placeAll();

        this.setupActorDrag(
            title,
            this._box,
            (nx, ny) => {
                const monitor = Main.layoutManager.primaryMonitor;
                if (monitor) {
                    this._pos.x = Math.round(nx - monitor.x);
                    this._pos.y = Math.round(ny - monitor.y);
                    this._saveSettings();
                }
            },
            null,
            this._box
        );

        const focusMainEntry = () => this.grabModal(
            this._box, this._entry, null, () => this._submitMainTask());
        this._entry.connect('button-press-event', () => {
            focusMainEntry();
            return Clutter.EVENT_PROPAGATE;
        });
        this._entry.clutter_text.connect('button-press-event', () => {
            focusMainEntry();
            return Clutter.EVENT_PROPAGATE;
        });
        this._entry.clutter_text.connect('activate', () => this._submitMainTask());

        this.attachModalKeyHandlers(this._box, () => this._bringTodoToFront());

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

    get pinIcon() {
        return this._pinIcon;
    }

    get pinActiveIcon() {
        return this._pinActiveIcon;
    }

    openCalendar(anchorActor, currentDue, onSelect) {
        this._calendar?.open(anchorActor, currentDue, onSelect);
    }

    _submitMainTask() {
        const raw = this._entry.get_text();
        this._entry.set_text('');
        const parsed = parseTaskText(raw);
        if (parsed) {
            this._todos.push({...parsed, subtasks: []});
            this.releaseKeyboard();
            this.saveAndRenderTodos();
            return;
        }
        this.releaseKeyboard();
    }

    // Làm viền và ánh sáng cạnh trên sáng hơn nhẹ khi rê chuột vào khung kính (chỉ gắn signal 1 lần trên rootActor)
    _attachGlassHover(rootActor) {
        let hovered = false;
        const setHovered = next => {
            if (hovered === next)
                return;
            hovered = next;
            const target = rootActor._glassTarget;
            if (!target)
                return;
            if (hovered) {
                target.surface?.add_style_class_name('pinboard-glass-hover');
                target.shine?.add_style_class_name('pinboard-glass-shine-hover');
            } else {
                target.surface?.remove_style_class_name('pinboard-glass-hover');
                target.shine?.remove_style_class_name('pinboard-glass-shine-hover');
            }
        };

        rootActor.connect('enter-event', () => {
            setHovered(true);
            return Clutter.EVENT_PROPAGATE;
        });
        rootActor.connect('leave-event', (_actor, event) => {
            const related = event.get_related();
            const grabActor = global.stage.get_grab_actor();
            if ((related && (related === rootActor || rootActor.contains(related))) ||
                (grabActor && (grabActor === rootActor || rootActor.contains(grabActor))))
                return Clutter.EVENT_PROPAGATE;
            setHovered(false);
            return Clutter.EVENT_PROPAGATE;
        });
    }

    setupActorDrag(handle, targetActor, onDrop, onClick = null, shadowActor = null) {
        let startX = 0;
        let startY = 0;
        let actorStartX = 0;
        let actorStartY = 0;
        let moved = false;

        handle.connect('button-press-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._dragGrab)
                return Clutter.EVENT_PROPAGATE;
            this.releaseKeyboard();
            [startX, startY] = event.get_coords();
            actorStartX = targetActor.x;
            actorStartY = targetActor.y;
            moved = false;
            this._dragGrab = global.stage.grab(handle);
            return Clutter.EVENT_STOP;
        });

        handle.connect('event', (_actor, event) => {
            if (!this._dragGrab)
                return Clutter.EVENT_PROPAGATE;

            const type = event.type();
            if (type === Clutter.EventType.MOTION) {
                const [cx, cy] = event.get_coords();
                if (!moved && Math.hypot(cx - startX, cy - startY) < 4)
                    return Clutter.EVENT_STOP;
                if (!moved) {
                    moved = true;
                    if (typeof shadowActor?.setDragging === 'function')
                        shadowActor.setDragging(true);
                    else
                        shadowActor?.add_style_class_name('pinboard-glass-dragging');
                }
                const [nx, ny] = this.dragPositionFor(
                    targetActor, actorStartX + cx - startX, actorStartY + cy - startY);
                targetActor.set_position(nx, ny);
                return Clutter.EVENT_STOP;
            }

            if (type === Clutter.EventType.BUTTON_RELEASE &&
                event.get_button() === Clutter.BUTTON_PRIMARY) {
                const [cx, cy] = event.get_coords();
                const wasMoved = moved;
                if (typeof shadowActor?.setDragging === 'function')
                    shadowActor.setDragging(false);
                else
                    shadowActor?.remove_style_class_name('pinboard-glass-dragging');
                this.releaseDrag();
                if (wasMoved) {
                    const [nx, ny] = this.dragPositionFor(
                        targetActor, actorStartX + cx - startX, actorStartY + cy - startY);
                    targetActor.set_position(nx, ny);
                    onDrop?.(nx, ny);
                } else {
                    onClick?.();
                }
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
        const raw = loadJsonSafe(
            this._file,
            [],
            data => Array.isArray(data) && data.every(isValidTodo)
        );
        return raw.map(normalizeTodo);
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

    _saveSettings() {
        saveJsonSafe(this._dir, this._settingsFile, this._pos);
    }

    saveTodosOnly() {
        saveJsonSafe(this._dir, this._file, this._todos.map(serializeTodo));
    }

    saveAndRenderTodos() {
        this.saveTodosOnly();
        this._render();
    }

    getActorSize(actor) {
        const [, natW] = actor.get_preferred_width(-1);
        const [, natH] = actor.get_preferred_height(natW);
        return [natW || actor.width, natH || actor.height];
    }

    _getOtherBoardRects(excludeActor) {
        const rects = [];
        const collect = actor => {
            if (!actor || actor === excludeActor || !actor.visible)
                return;
            const [w, h] = this.getActorSize(actor);
            rects.push({x: actor.x, y: actor.y, w, h});
        };

        collect(this._box);
        if (this._pinnedActors) {
            for (const wrapper of this._pinnedActors.values())
                collect(wrapper);
        }
        if (this._board) {
            for (const actor of this._board.getActors())
                collect(actor);
        }
        return rects;
    }

    // Vừa tự hút cạnh < 8px với các món khác vừa kẹp lề 16px của vùng làm việc
    dragPositionFor(actor, rawStageX, rawStageY) {
        const [w, h] = this.getActorSize(actor);
        const others = this._getOtherBoardRects(actor);
        const [sx, sy] = snapRectToOthers(rawStageX, rawStageY, w, h, others);
        return this.clampToWorkArea(actor, sx, sy);
    }

    clampToWorkArea(actor, stageX, stageY) {
        const idx = Main.layoutManager.primaryIndex;
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || idx < 0)
            return [stageX, stageY];

        const area = Main.layoutManager.getWorkAreaForMonitor(idx) ?? monitor;
        const [w, h] = this.getActorSize(actor);

        return clampRectToArea(area, w, h, stageX, stageY);
    }

    // Gắn xử lý nổi lên trên cùng khi chạm + phím Enter/Esc cho hộp Todo và thẻ Task rời
    attachModalKeyHandlers(actor, onTouchFront) {
        actor.connect('key-press-event', (_a, event) => {
            const sym = event.get_key_symbol();
            if (sym === Clutter.KEY_Return ||
                sym === Clutter.KEY_KP_Enter ||
                sym === Clutter.KEY_ISO_Enter) {
                if (this._modalOnSubmit)
                    this._modalOnSubmit();
                else
                    this.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        actor.connect('captured-event', (_a, event) => {
            const t = event.type();
            if (t === Clutter.EventType.BUTTON_PRESS ||
                t === Clutter.EventType.TOUCH_BEGIN)
                onTouchFront?.();
            if (t === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                this.releaseKeyboard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _togglePinTask(task) {
        this.releaseDrag();
        this.releaseKeyboard();

        if (task.pinned) {
            delete task.pinned;
            this.saveAndRenderTodos();
            this._bringTodoToFront();
            return;
        }

        const monitor = Main.layoutManager.primaryMonitor;
        const pinnedCount = this._todos.filter(t => t.pinned).length;
        const offset = (pinnedCount % 6) * 24;
        let relX = 430 + offset;
        let relY = 80 + offset;
        if (monitor && this._box) {
            const [, natW] = this._box.get_preferred_width(-1);
            const boxW = natW || this._box.width || 332;
            relX = (this._box.x - monitor.x) + boxW + 16 + offset;
            relY = (this._box.y - monitor.y) + offset;
        }

        task.pinned = {x: Math.round(relX), y: Math.round(relY)};
        this.saveAndRenderTodos();

        const wrapper = this._pinnedActors.get(task);
        if (wrapper) {
            this._placePinnedActor(task, wrapper, true);
            wrapper.get_parent()?.set_child_above_sibling(wrapper, null);
            this.saveTodosOnly();
        }
    }

    _placePinnedActor(task, wrapper, updateSavedCoords) {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || !task.pinned || !wrapper.get_parent())
            return;
        const [x, y] = this.clampToWorkArea(
            wrapper, monitor.x + task.pinned.x, monitor.y + task.pinned.y);
        wrapper.set_position(x, y);
        if (updateSavedCoords) {
            task.pinned.x = Math.round(x - monitor.x);
            task.pinned.y = Math.round(y - monitor.y);
        }
    }

    _render() {
        this._today = todayString();
        if (this._grab && this._modalFocus !== this._entry)
            this.releaseKeyboard();

        this._list.destroy_all_children();

        const inlineTasks = [];
        const activePinned = new Set();

        for (const task of this._todos) {
            if (!task.pinned) {
                inlineTasks.push(task);
                continue;
            }

            activePinned.add(task);
            let wrapper = this._pinnedActors.get(task);
            if (!wrapper) {
                wrapper = new GlassContainer({
                    radius: 18,
                    reactive: true,
                });
                this._attachGlassHover(wrapper);
                this.attachModalKeyHandlers(wrapper, () => {
                    wrapper.get_parent()?.set_child_above_sibling(wrapper, null);
                });
                Main.layoutManager._backgroundGroup.add_child(wrapper);
                this._pinnedActors.set(task, wrapper);
            }

            wrapper.clearLayers();
            const card = buildTaskCard(this, task, {
                today: this._today,
                modalRoot: wrapper,
                dragTarget: wrapper,
                shadowTarget: wrapper,
                isPinned: true,
                onTogglePin: t => this._togglePinTask(t),
                onDragDrop: (nx, ny) => {
                    const monitor = Main.layoutManager.primaryMonitor;
                    if (monitor && task.pinned) {
                        task.pinned.x = Math.round(nx - monitor.x);
                        task.pinned.y = Math.round(ny - monitor.y);
                        this.saveTodosOnly();
                    }
                },
            });
            card.x_expand = true;
            card.y_expand = true;
            const pinShine = new St.Widget({
                style_class: 'pinboard-glass-shine',
                x_expand: true,
                y_expand: true,
                reactive: false,
            });
            wrapper._glassTarget = {surface: card, shine: pinShine};
            wrapper.addLayer(card);
            wrapper.addLayer(pinShine);
            this._placePinnedActor(task, wrapper, false);
        }

        // Dọn những thẻ rời vừa được gắn về hộp hoặc vừa bị xóa
        for (const [task, wrapper] of this._pinnedActors.entries()) {
            if (!activePinned.has(task)) {
                wrapper.destroy();
                this._pinnedActors.delete(task);
            }
        }

        for (const task of inlineTasks) {
            const card = buildTaskCard(this, task, {
                today: this._today,
                modalRoot: this._box,
                isPinned: false,
                onTogglePin: t => this._togglePinTask(t),
            });
            this._list.add_child(card);
        }

        this._scrollView.visible = inlineTasks.length > 0;

        if (this._box.get_parent())
            this._placeTodoBox();

        if (this._grab && this._modalActor === this._box)
            this._entry.grab_key_focus();
    }

    deleteMainTask(task) {
        const idx = this._todos.indexOf(task);
        if (idx === -1)
            return;
        this._todos.splice(idx, 1);
        const snapshot = normalizeTodo(task);
        this.registerUndo(() => {
            this._todos.splice(Math.min(idx, this._todos.length), 0, snapshot);
            this.saveAndRenderTodos();
        });
        this.saveAndRenderTodos();
    }

    deleteSubtask(task, sub) {
        if (!Array.isArray(task.subtasks))
            return;
        const idx = task.subtasks.indexOf(sub);
        if (idx === -1)
            return;
        task.subtasks.splice(idx, 1);
        if (task.subtasks.length > 0)
            task.done = task.subtasks.every(s => s.done);

        const subSnapshot = {...sub};
        this.registerUndo(() => {
            if (!Array.isArray(task.subtasks))
                task.subtasks = [];
            task.subtasks.splice(Math.min(idx, task.subtasks.length), 0, subSnapshot);
            task.done = task.subtasks.every(s => s.done);
            this.saveAndRenderTodos();
        });
        this.saveAndRenderTodos();
    }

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

        for (const [task, wrapper] of this._pinnedActors.entries()) {
            this._placePinnedActor(task, wrapper, false);
            wrapper.get_parent()?.set_child_above_sibling(wrapper, null);
        }
    }

    grabModal(actor, focusTarget, onRelease, onSubmit = null) {
        if (this._grab && this._modalActor !== actor)
            this.releaseKeyboard();
        if (!this._grab) {
            this._grab = Main.pushModal(actor, {
                actionMode: Shell.ActionMode.POPUP,
            });
            this._modalActor = actor;
        }
        this._modalFocus = focusTarget;
        this._modalOnRelease = onRelease;
        this._modalOnSubmit = onSubmit;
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
        this._modalOnSubmit = null;
        Main.popModal(grab);
        onRelease?.();
    }

    disable() {
        this._clearUndo();
        if (this._dayTimerId) {
            GLib.source_remove(this._dayTimerId);
            this._dayTimerId = 0;
        }
        this._calendar?.destroy();
        this._calendar = null;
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
        if (this._pinnedActors) {
            for (const wrapper of this._pinnedActors.values())
                wrapper.destroy();
            this._pinnedActors.clear();
            this._pinnedActors = null;
        }
        this._board?.destroy();
        this._board = null;
        this._box.destroy();
        this._box = null;
        this._glassPanel = null;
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
        this._pinIcon = null;
        this._pinActiveIcon = null;
    }
}
