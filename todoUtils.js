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

// Tách @YYYY-MM-DD hợp lệ khỏi câu nhập; ngày sai giữ nguyên trong text
export function parseTodoInput(raw) {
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
    return due ? {text, done: false, due} : {text, done: false};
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
    return true;
}
