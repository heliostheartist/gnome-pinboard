import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {formatDue, parseTaskText, taskProgress} from './todoUtils.js';

const PROGRESS_WIDTH = 40;

function buildDateButton(ext, item, today) {
    let label = 'CHỌN NGÀY';
    let cls = 'pinboard-date-btn pinboard-date-assign';

    if (item.due) {
        label = formatDue(item.due);
        cls = 'pinboard-date-btn';
        if (item.done)
            cls += ' pinboard-done';
        else if (item.due < today)
            cls += ' pinboard-due-overdue';
        else if (item.due === today)
            cls += ' pinboard-due-today';
        else
            cls += ' pinboard-date-set';
    }

    const btn = new St.Button({
        label,
        y_align: Clutter.ActorAlign.CENTER,
        style_class: cls,
    });
    btn.connect('clicked', () => {
        ext.openCalendar(btn, item.due, newDue => {
            if (newDue)
                item.due = newDue;
            else
                delete item.due;
            ext.saveAndRenderTodos();
        });
    });
    return btn;
}

// Dùng chung để vẽ thẻ Task chính (cả khi nằm trong hộp Todo lẫn khi tách thành thẻ rời)
export function buildTaskCard(ext, task, options = {}) {
    const {
        today,
        modalRoot = null,
        dragTarget = null,
        shadowTarget = null,
        isPinned = false,
        onTogglePin = null,
        onDragDrop = null,
    } = options;

    const card = new St.BoxLayout({
        style_class: isPinned
            ? 'pinboard-glass-surface pinboard-task-card pinboard-task-card-pinned'
            : 'pinboard-task-card',
        vertical: true,
        reactive: true,
    });
    const activeModalRoot = modalRoot ?? card;
    const activeDragTarget = dragTarget ?? card;
    const activeShadowTarget = shadowTarget ?? card;

    // Hàng tiêu đề Task chính: [⠿ nếu ghim rời] [☐] Tiêu đề ... [Hạn nếu không có sub] [Thanh tiến độ] [📌] [✕]
    const head = new St.BoxLayout({style_class: 'pinboard-task-head'});

    if (isPinned) {
        const dragGrip = new St.Label({
            text: '⠿',
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            style_class: 'pinboard-task-grip',
        });
        head.add_child(dragGrip);
        ext.setupActorDrag(dragGrip, activeDragTarget, onDragDrop, null, activeShadowTarget);
    }

    const mainCheck = new St.Button({
        label: task.done ? '✓' : '',
        y_align: Clutter.ActorAlign.CENTER,
        style_class: task.done ? 'pinboard-check pinboard-check-done' : 'pinboard-check',
    });
    mainCheck.connect('clicked', () => {
        task.done = !task.done;
        if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
            for (const s of task.subtasks)
                s.done = task.done;
        }
        ext.saveAndRenderTodos();
    });
    head.add_child(mainCheck);

    // Cho phép bấm vào tên Task chính để sửa tên trực tiếp
    const titleSlot = new St.Bin({
        x_expand: true,
        x_align: Clutter.ActorAlign.FILL,
        y_align: Clutter.ActorAlign.CENTER,
    });
    const titleLabel = new St.Label({
        text: task.text,
        style_class: task.done ? 'pinboard-task-title pinboard-done' : 'pinboard-task-title',
    });
    titleLabel.clutter_text.line_wrap = true;
    const titleBtn = new St.Button({
        child: titleLabel,
        x_expand: true,
        x_align: Clutter.ActorAlign.START,
        style_class: 'pinboard-title-edit-btn',
    });

    const startInlineRename = () => {
        const editEntry = new St.Entry({
            text: task.text,
            x_expand: true,
            can_focus: true,
            style_class: 'pinboard-inline-entry',
        });
        titleSlot.set_child(editEntry);

        let finished = false;
        const finishRename = save => {
            if (finished)
                return;
            finished = true;
            if (save) {
                const next = editEntry.get_text().trim();
                if (next)
                    task.text = next;
            }
            ext.releaseKeyboard();
            ext.saveAndRenderTodos();
        };

        editEntry.clutter_text.connect('activate', () => finishRename(true));
        ext.grabModal(
            activeModalRoot,
            editEntry,
            () => {
                if (!finished) {
                    finished = true;
                    const next = editEntry.get_text().trim();
                    if (next)
                        task.text = next;
                    ext.saveAndRenderTodos();
                }
            },
            () => finishRename(true)
        );
    };

    if (isPinned)
        ext.setupActorDrag(titleBtn, activeDragTarget, onDragDrop, startInlineRename, activeShadowTarget);
    else
        titleBtn.connect('clicked', () => startInlineRename());
    titleSlot.set_child(titleBtn);
    head.add_child(titleSlot);

    // Nếu task không có sub-task hoặc bản thân task đã gắn hạn từ file cũ thì hiện nút ngày
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    if (subs.length === 0 || task.due)
        head.add_child(buildDateButton(ext, task, today));

    // Thanh tiến độ nhỏ bên phải
    const ratio = taskProgress(task);
    const track = new St.BoxLayout({
        y_align: Clutter.ActorAlign.CENTER,
        style_class: 'pinboard-progress-track',
    });
    const fillWidth = Math.round(PROGRESS_WIDTH * ratio);
    if (fillWidth > 0) {
        const fill = new St.Widget({style_class: 'pinboard-progress-fill'});
        fill.set_style(`width: ${fillWidth}px;`);
        track.add_child(fill);
    }
    head.add_child(track);

    if (onTogglePin) {
        const pinBtn = new St.Button({
            child: new St.Icon({
                gicon: isPinned ? ext.pinActiveIcon : ext.pinIcon,
                icon_size: 14,
                style_class: 'pinboard-pin-icon',
            }),
            y_align: Clutter.ActorAlign.CENTER,
            style_class: isPinned
                ? 'pinboard-icon-btn pinboard-pin-active'
                : 'pinboard-icon-btn',
        });
        pinBtn.connect('clicked', () => onTogglePin(task));
        head.add_child(pinBtn);
    }

    const delTaskBtn = new St.Button({
        label: '✕',
        y_align: Clutter.ActorAlign.CENTER,
        style_class: 'pinboard-icon-btn',
    });
    delTaskBtn.connect('clicked', () => ext.deleteMainTask(task));
    head.add_child(delTaskBtn);

    card.add_child(head);

    // Danh sách sub-task
    for (const sub of subs) {
        const row = new St.BoxLayout({style_class: 'pinboard-subtask-row'});
        const subCheck = new St.Button({
            label: sub.done ? '✓' : '',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: sub.done ? 'pinboard-check pinboard-check-done' : 'pinboard-check',
        });
        subCheck.connect('clicked', () => {
            sub.done = !sub.done;
            task.done = subs.length > 0 && subs.every(s => s.done);
            ext.saveAndRenderTodos();
        });

        const subLabel = new St.Label({
            text: sub.text,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: sub.done ? 'pinboard-subtask-text pinboard-done' : 'pinboard-subtask-text',
        });
        subLabel.clutter_text.line_wrap = true;

        const dateBtn = buildDateButton(ext, sub, today);

        const delSubBtn = new St.Button({
            label: '✕',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'pinboard-sub-del',
        });
        delSubBtn.connect('clicked', () => ext.deleteSubtask(task, sub));

        row.add_child(subCheck);
        row.add_child(subLabel);
        row.add_child(dateBtn);
        row.add_child(delSubBtn);
        card.add_child(row);
    }

    // Dòng "+ add task" thêm sub-task mới vào Task chính này
    const addSubRow = new St.BoxLayout({style_class: 'pinboard-add-sub-row'});
    const plusLabel = new St.Label({
        text: '+',
        y_align: Clutter.ActorAlign.CENTER,
        style_class: 'pinboard-add-plus',
    });
    const subEntry = new St.Entry({
        hint_text: 'thêm việc nhỏ...',
        x_expand: true,
        can_focus: true,
        style_class: 'pinboard-subtask-entry',
    });

    const submitSubtask = () => {
        const raw = subEntry.get_text();
        subEntry.set_text('');
        const parsed = parseTaskText(raw);
        if (parsed) {
            if (!Array.isArray(task.subtasks))
                task.subtasks = [];
            task.subtasks.push(parsed);
            task.done = task.subtasks.every(s => s.done);
            ext.releaseKeyboard();
            ext.saveAndRenderTodos();
            return;
        }
        ext.releaseKeyboard();
    };

    const focusSubEntry = () => ext.grabModal(activeModalRoot, subEntry, null, submitSubtask);
    subEntry.connect('button-press-event', () => {
        focusSubEntry();
        return Clutter.EVENT_PROPAGATE;
    });
    subEntry.clutter_text.connect('button-press-event', () => {
        focusSubEntry();
        return Clutter.EVENT_PROPAGATE;
    });
    subEntry.clutter_text.connect('activate', () => submitSubtask());

    addSubRow.add_child(plusLabel);
    addSubRow.add_child(subEntry);
    card.add_child(addSubRow);

    return card;
}
