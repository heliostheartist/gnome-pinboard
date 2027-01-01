import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {GlassContainer} from './glassShadow.js';
import {
    buildCalendarMonth,
    isValidDate,
    todayString,
    WORKAREA_MARGIN,
} from './todoUtils.js';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// Lịch tháng mini bung ngay trên bảng để chọn hạn chót YYYY-MM-DD
export class CalendarPopup {
    constructor(ext) {
        this._ext = ext;
        this._overlay = null;
        this._grab = null;
    }

    open(anchorActor, currentDue, onSelect) {
        this.close();
        this._ext.releaseDrag();
        this._ext.releaseKeyboard();

        const now = new Date();
        let viewYear = now.getFullYear();
        let viewMonth = now.getMonth() + 1;
        if (currentDue && isValidDate(currentDue)) {
            const [y, m] = currentDue.split('-').map(Number);
            viewYear = y;
            viewMonth = m;
        }

        // Lớp phủ trong suốt để bắt click ra ngoài và giữ modal grab
        const overlay = new St.Widget({
            reactive: true,
            x: 0,
            y: 0,
            width: global.stage.width,
            height: global.stage.height,
        });

        const calWrap = new GlassContainer({
            radius: 16,
            reactive: true,
        });
        const calBox = new St.BoxLayout({
            style_class: 'pinboard-calendar',
            vertical: true,
            reactive: true,
        });
        calWrap.addLayer(calBox);
        overlay.add_child(calWrap);

        const renderMonth = () => {
            calBox.destroy_all_children();
            const today = todayString();

            // Thanh tiêu đề tháng: ‹ Tháng MM/YYYY ›
            const nav = new St.BoxLayout({style_class: 'pinboard-cal-nav'});
            const prevBtn = new St.Button({
                label: '‹',
                style_class: 'pinboard-cal-nav-btn',
            });
            const monthLabel = new St.Label({
                text: `Tháng ${String(viewMonth).padStart(2, '0')}/${viewYear}`,
                x_expand: true,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'pinboard-cal-title',
            });
            const nextBtn = new St.Button({
                label: '›',
                style_class: 'pinboard-cal-nav-btn',
            });

            prevBtn.connect('clicked', () => {
                viewMonth -= 1;
                if (viewMonth < 1) {
                    viewMonth = 12;
                    viewYear -= 1;
                }
                renderMonth();
                placePopup();
            });
            nextBtn.connect('clicked', () => {
                viewMonth += 1;
                if (viewMonth > 12) {
                    viewMonth = 1;
                    viewYear += 1;
                }
                renderMonth();
                placePopup();
            });

            nav.add_child(prevBtn);
            nav.add_child(monthLabel);
            nav.add_child(nextBtn);
            calBox.add_child(nav);

            // Hàng thứ T2..CN
            const headRow = new St.BoxLayout({style_class: 'pinboard-cal-row'});
            for (const wd of WEEKDAYS) {
                headRow.add_child(new St.Label({
                    text: wd,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'pinboard-cal-weekday',
                }));
            }
            calBox.add_child(headRow);

            // Các tuần trong tháng
            const weeks = buildCalendarMonth(viewYear, viewMonth);
            for (const week of weeks) {
                const row = new St.BoxLayout({style_class: 'pinboard-cal-row'});
                for (const cell of week) {
                    if (!cell) {
                        row.add_child(new St.Widget({style_class: 'pinboard-cal-empty'}));
                        continue;
                    }

                    let cls = 'pinboard-cal-day';
                    if (cell.dateStr === today)
                        cls += ' pinboard-cal-today';
                    if (cell.dateStr === currentDue)
                        cls += ' pinboard-cal-selected';

                    const dayBtn = new St.Button({
                        label: String(cell.day),
                        style_class: cls,
                    });
                    dayBtn.connect('clicked', () => {
                        this.close();
                        onSelect(cell.dateStr);
                    });
                    row.add_child(dayBtn);
                }
                calBox.add_child(row);
            }

            // Hàng nút tác vụ nhanh: Hôm nay / Xóa hạn
            const actions = new St.BoxLayout({style_class: 'pinboard-cal-actions'});
            const todayBtn = new St.Button({
                label: 'Hôm nay',
                x_expand: true,
                style_class: 'pinboard-cal-action-btn',
            });
            todayBtn.connect('clicked', () => {
                this.close();
                onSelect(todayString());
            });
            actions.add_child(todayBtn);

            if (currentDue) {
                const clearBtn = new St.Button({
                    label: 'Xóa hạn',
                    x_expand: true,
                    style_class: 'pinboard-cal-action-btn pinboard-cal-clear-btn',
                });
                clearBtn.connect('clicked', () => {
                    this.close();
                    onSelect(undefined);
                });
                actions.add_child(clearBtn);
            }

            calBox.add_child(actions);
        };

        const placePopup = () => {
            let [ax, ay] = [80, 80];
            let [aw, ah] = [0, 0];
            if (anchorActor) {
                [ax, ay] = anchorActor.get_transformed_position();
                [aw, ah] = anchorActor.get_transformed_size();
            }

            const [, natW] = calWrap.get_preferred_width(-1);
            const [, natH] = calWrap.get_preferred_height(natW);

            let targetX = ax + aw - natW;
            let targetY = ay + ah + 6;

            const idx = Main.layoutManager.primaryIndex;
            const monitor = Main.layoutManager.primaryMonitor;
            const area = (monitor && idx >= 0)
                ? (Main.layoutManager.getWorkAreaForMonitor(idx) ?? monitor)
                : null;

            // Nếu bung xuống dưới bị tràn lề 16px cạnh dưới thì lật lên phía trên nút
            if (area && targetY + natH > area.y + area.height - WORKAREA_MARGIN)
                targetY = ay - natH - 6;

            const [cx, cy] = this._ext.clampToWorkArea(calWrap, targetX, targetY);
            calWrap.set_position(Math.round(cx), Math.round(cy));
        };

        overlay.connect('button-press-event', (_actor, event) => {
            const src = event.get_source();
            if (!src || (src !== calWrap && !calWrap.contains(src))) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        overlay.connect('captured-event', (_actor, event) => {
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                event.get_key_symbol() === Clutter.KEY_Escape) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        Main.layoutManager._backgroundGroup.add_child(overlay);
        overlay.get_parent()?.set_child_above_sibling(overlay, null);
        this._overlay = overlay;

        renderMonth();
        placePopup();

        this._grab = Main.pushModal(overlay, {
            actionMode: Shell.ActionMode.POPUP,
        });
    }

    close() {
        if (this._grab) {
            const grab = this._grab;
            this._grab = null;
            Main.popModal(grab);
        }
        if (this._overlay) {
            const ov = this._overlay;
            this._overlay = null;
            ov.destroy();
        }
    }

    destroy() {
        this.close();
    }
}

