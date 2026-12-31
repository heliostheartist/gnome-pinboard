import GLib from 'gi://GLib';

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
    // getDay(): 0=CN, 1=T2..6=T7 -> đổi sang 0=T2..6=CN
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

// Tách @YYYY-MM-DD hợp lệ và một #tag (không phân biệt hoa thường) khỏi câu nhập
export function parseTodoInput(raw) {
    const tokens = raw.trim().split(/\s+/);
    const kept = [];
    let due;
    let tag;

    for (const token of tokens) {
        if (due === undefined && /^@\d{4}-\d{2}-\d{2}$/.test(token)) {
            const candidate = token.slice(1);
            if (isValidDate(candidate)) {
                due = candidate;
                continue;
            }
        }
        if (tag === undefined && /^#[^\s#@]+$/.test(token)) {
            tag = token.slice(1).toLowerCase();
            continue;
        }
        kept.push(token);
    }

    const text = kept.join(' ').trim();
    if (!text)
        return null;

    const todo = {text, done: false};
    if (due !== undefined)
        todo.due = due;
    if (tag !== undefined)
        todo.tag = tag;
    return todo;
}

// Gom nhóm theo tag (xếp A-Z, không tag vào "Khác" ở cuối) và sắp xếp trong nhóm
export function groupAndSortTodos(todos) {
    const taggedGroups = new Map();
    const untagged = [];

    todos.forEach((todo, index) => {
        const entry = {todo, index};
        const rawTag = typeof todo.tag === 'string' ? todo.tag.trim().toLowerCase() : '';
        if (rawTag) {
            if (!taggedGroups.has(rawTag))
                taggedGroups.set(rawTag, []);
            taggedGroups.get(rawTag).push(entry);
        } else {
            untagged.push(entry);
        }
    });

    const soSanhTrongNhom = (a, b) => {
        // Chưa xong lên trước
        if (a.todo.done !== b.todo.done)
            return a.todo.done ? 1 : -1;
        // Hạn gần lên trước, việc có hạn đứng trước việc không hạn
        if (a.todo.due && b.todo.due && a.todo.due !== b.todo.due)
            return a.todo.due < b.todo.due ? -1 : 1;
        if (a.todo.due && !b.todo.due)
            return -1;
        if (!a.todo.due && b.todo.due)
            return 1;
        return a.index - b.index;
    };

    const sortedTags = [...taggedGroups.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
    const result = sortedTags.map(tag => ({
        title: `#${tag}`,
        items: taggedGroups.get(tag).sort(soSanhTrongNhom),
    }));

    if (untagged.length > 0) {
        result.push({
            title: 'Khác',
            items: untagged.sort(soSanhTrongNhom),
        });
    }

    return result;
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

export function isValidTodo(item) {
    if (item === null || typeof item !== 'object' || Array.isArray(item))
        return false;
    if (typeof item.text !== 'string' || typeof item.done !== 'boolean')
        return false;
    if (item.due !== undefined && !isValidDate(item.due))
        return false;
    if (item.tag !== undefined && (typeof item.tag !== 'string' || !item.tag.trim()))
        return false;
    return true;
}

const VALID_COLORS = new Set(['yellow', 'pink', 'blue']);
const VALID_SIZES = new Set([160, 280, 420]);

// Kiểm tra một phần tử trong board.json (note hoặc image)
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

// Chuẩn hóa bản ghi board.json về đúng lược đồ {id, type, x, y, color, text, file, size}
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
