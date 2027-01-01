import GLib from 'gi://GLib';

export const WORKAREA_MARGIN = 16;
export const SNAP_THRESHOLD = 8;

// Kẹp tọa độ một khung (rộng w, cao h) cách mọi mép vùng làm việc tối thiểu margin (16px)
export function clampRectToArea(area, w, h, stageX, stageY, margin = WORKAREA_MARGIN) {
    const minX = area.x + margin;
    const minY = area.y + margin;
    const maxX = Math.max(minX, area.x + area.width - margin - w);
    const maxY = Math.max(minY, area.y + area.height - margin - h);
    return [
        Math.min(Math.max(stageX, minX), maxX),
        Math.min(Math.max(stageY, minY), maxY),
    ];
}

// Tự hút cạnh khung đang kéo (x, y, w, h) thẳng hàng với các món khác khi khoảng cách < 8px
export function snapRectToOthers(x, y, w, h, otherRects, threshold = SNAP_THRESHOLD) {
    let bestDx = threshold;
    let snappedX = x;
    let bestDy = threshold;
    let snappedY = y;

    for (const o of otherRects) {
        if (!o || o.w <= 0 || o.h <= 0)
            continue;

        const xCandidates = [
            o.x,             // trái trùng trái
            o.x + o.w - w,   // phải trùng phải
            o.x + o.w,       // trái chạm phải
            o.x - w,         // phải chạm trái
        ];
        for (const candX of xCandidates) {
            const dist = Math.abs(x - candX);
            if (dist < bestDx) {
                bestDx = dist;
                snappedX = candX;
            }
        }

        const yCandidates = [
            o.y,             // trên trùng trên
            o.y + o.h - h,   // dưới trùng dưới
            o.y + o.h,       // trên chạm dưới
            o.y - h,         // dưới chạm trên
        ];
        for (const candY of yCandidates) {
            const dist = Math.abs(y - candY);
            if (dist < bestDy) {
                bestDy = dist;
                snappedY = candY;
            }
        }
    }

    return [snappedX, snappedY];
}

// Kiểm tra chuỗi ngày "YYYY-MM-DD" có tồn tại thật trên lịch hay không
export function isValidDate(str) {
    if (typeof str !== 'string')
        return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!match)
        return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31)
        return false;

    const d = new Date(0);
    d.setFullYear(year, month - 1, day);
    return d.getFullYear() === year &&
        d.getMonth() === month - 1 &&
        d.getDate() === day;
}

// Ngày hôm nay theo giờ máy dạng "YYYY-MM-DD"
export function todayString(now = new Date()) {
    const y = String(now.getFullYear()).padStart(4, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Đổi "YYYY-MM-DD" thành "DD/MM" để hiển thị ngắn gọn
export function formatDue(due) {
    const [, mm, dd] = due.split('-');
    return `${dd}/${mm}`;
}

// Tạo lưới lịch tháng (bắt đầu từ Thứ 2 đến Chủ nhật), mỗi tuần 7 ô
export function buildCalendarMonth(year, month) {
    const first = new Date(0);
    first.setFullYear(year, month - 1, 1);
    const last = new Date(0);
    last.setFullYear(year, month, 0);

    const daysInMonth = last.getDate();
    const startOffset = (first.getDay() + 6) % 7;

    const cells = [];
    for (let i = 0; i < startOffset; i++)
        cells.push(null);

    const yStr = String(year).padStart(4, '0');
    const mStr = String(month).padStart(2, '0');
    for (let day = 1; day <= daysInMonth; day++) {
        const dStr = String(day).padStart(2, '0');
        cells.push({day, dateStr: `${yStr}-${mStr}-${dStr}`});
    }

    while (cells.length % 7 !== 0)
        cells.push(null);

    const weeks = [];
    for (let i = 0; i < cells.length; i += 7)
        weeks.push(cells.slice(i, i + 7));
    return weeks;
}

// Tách câu nhập task/sub-task (vẫn hỗ trợ gõ tắt @YYYY-MM-DD nếu người dùng muốn)
export function parseTaskText(raw) {
    const tokens = raw.trim().split(/\s+/);
    const kept = [];
    let due;

    for (const token of tokens) {
        if (due === undefined && /^@\d{4}-\d{2}-\d{2}$/.test(token)) {
            const candidate = token.slice(1);
            if (isValidDate(candidate)) {
                due = candidate;
                continue;
            }
        }
        kept.push(token);
    }

    const text = kept.join(' ').trim();
    if (!text)
        return null;
    const item = {text, done: false};
    if (due !== undefined)
        item.due = due;
    return item;
}

export function isValidSubtask(sub) {
    if (sub === null || typeof sub !== 'object' || Array.isArray(sub))
        return false;
    if (typeof sub.text !== 'string' || typeof sub.done !== 'boolean')
        return false;
    if (sub.due !== undefined && !isValidDate(sub.due))
        return false;
    return true;
}

// Kiểm tra task chính trong todos.json (tương thích hoàn toàn với file cũ)
export function isValidTodo(item) {
    if (item === null || typeof item !== 'object' || Array.isArray(item))
        return false;
    if (typeof item.text !== 'string' || typeof item.done !== 'boolean')
        return false;
    if (item.due !== undefined && !isValidDate(item.due))
        return false;
    if (item.subtasks !== undefined &&
        (!Array.isArray(item.subtasks) || !item.subtasks.every(isValidSubtask)))
        return false;
    if (item.pinned !== undefined) {
        const p = item.pinned;
        if (p === null || typeof p !== 'object' || Array.isArray(p) ||
            typeof p.x !== 'number' || !Number.isFinite(p.x) ||
            typeof p.y !== 'number' || !Number.isFinite(p.y))
            return false;
    }
    return true;
}

// Chuẩn hóa bản ghi từ todos.json (bỏ trường tag cũ, đảm bảo subtasks là mảng trong bộ nhớ)
export function normalizeTodo(raw) {
    const task = {
        text: raw.text,
        done: raw.done,
        subtasks: Array.isArray(raw.subtasks)
            ? raw.subtasks.map(s => {
                const sub = {text: s.text, done: s.done};
                if (s.due !== undefined)
                    sub.due = s.due;
                return sub;
            })
            : [],
    };
    if (raw.due !== undefined)
        task.due = raw.due;
    if (raw.pinned !== undefined)
        task.pinned = {x: Math.round(raw.pinned.x), y: Math.round(raw.pinned.y)};
    return task;
}

// Chuẩn bị dữ liệu gọn trước khi ghi xuống todos.json
export function serializeTodo(task) {
    const out = {text: task.text, done: Boolean(task.done)};
    if (task.due !== undefined)
        out.due = task.due;
    if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
        out.subtasks = task.subtasks.map(s => {
            const sub = {text: s.text, done: Boolean(s.done)};
            if (s.due !== undefined)
                sub.due = s.due;
            return sub;
        });
    }
    if (task.pinned !== undefined)
        out.pinned = {x: Math.round(task.pinned.x), y: Math.round(task.pinned.y)};
    return out;
}

// Tính tỉ lệ hoàn thành (0..1) cho thanh tiến độ của Task chính
export function taskProgress(task) {
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    if (subs.length === 0)
        return task.done ? 1 : 0;
    const doneCount = subs.filter(s => s.done).length;
    return doneCount / subs.length;
}

// Đọc file JSON an toàn; nếu hỏng thì giữ lại bản .bak và trả giá trị mặc định
export function loadJsonSafe(path, fallback, validate) {
    if (!GLib.file_test(path, GLib.FileTest.EXISTS))
        return fallback;
    try {
        const [, bytes] = GLib.file_get_contents(path);
        const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
        const data = JSON.parse(text);
        if (!validate(data))
            throw new Error(`Dữ liệu không hợp lệ trong ${path}`);
        return data;
    } catch (e) {
        console.error(e);
        GLib.rename(path, `${path}.bak`);
        return fallback;
    }
}

export function saveJsonSafe(dir, path, data) {
    try {
        GLib.mkdir_with_parents(dir, 0o700);
        GLib.file_set_contents(path, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(e);
    }
}

const VALID_COLORS = new Set(['yellow', 'pink', 'blue']);
const VALID_SIZES = new Set([160, 280, 420]);

export function isValidBoardItem(item) {
    if (item === null || typeof item !== 'object' || Array.isArray(item))
        return false;
    if (typeof item.id !== 'string' || !item.id.trim())
        return false;
    if (typeof item.x !== 'number' || !Number.isFinite(item.x) ||
        typeof item.y !== 'number' || !Number.isFinite(item.y))
        return false;

    if (item.type === 'note') {
        if (item.color !== undefined && !VALID_COLORS.has(item.color))
            return false;
        if (item.text !== undefined && typeof item.text !== 'string')
            return false;
        return true;
    }

    if (item.type === 'image') {
        if (typeof item.file !== 'string' || !item.file.trim() ||
            item.file.includes('/') || item.file.includes('..'))
            return false;
        if (item.size !== undefined && !VALID_SIZES.has(item.size))
            return false;
        return true;
    }

    return false;
}

export function normalizeBoardItem(raw) {
    if (raw.type === 'note') {
        return {
            id: raw.id,
            type: 'note',
            x: Math.round(raw.x),
            y: Math.round(raw.y),
            color: raw.color ?? 'yellow',
            text: raw.text ?? '',
        };
    }
    return {
        id: raw.id,
        type: 'image',
        x: Math.round(raw.x),
        y: Math.round(raw.y),
        file: raw.file,
        size: raw.size ?? 280,
    };
}
