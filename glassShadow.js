import Cairo from 'gi://cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

// Vùng đệm vẽ bóng xung quanh khung kính (không ảnh hưởng kích thước bố cục hay kẹp lề/hút cạnh)
const SHADOW_PAD = 38;

function traceRoundedRect(cr, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    cr.newSubPath();
    cr.arc(x + w - rad, y + rad, rad, -Math.PI / 2, 0);
    cr.arc(x + w - rad, y + h - rad, rad, 0, Math.PI / 2);
    cr.arc(x + rad, y + h - rad, rad, Math.PI / 2, Math.PI);
    cr.arc(x + rad, y + rad, rad, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
}

// Khung chứa cho các thẻ kính trong suốt: vẽ bóng đổ mềm bên ngoài và khoét rỗng 100% phần ruột
// (tránh lỗi box-shadow 9-slice của St vẽ đè mảng đen bên dưới lớp kính mờ)
export const GlassContainer = GObject.registerClass(
class GlassContainer extends St.Widget {
    _init(params = {}) {
        const {radius = 18, ...widgetParams} = params;
        super._init(widgetParams);

        this._radius = radius;
        this._dragging = false;
        this._lastW = 0;
        this._lastH = 0;
        this._lastScale = 0;

        this._shadowArea = new St.DrawingArea({reactive: false});
        this._shadowArea.connect('repaint', area => this._repaintShadow(area));
        this.add_child(this._shadowArea);

        this._layers = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
        });
        this.add_child(this._layers);
    }

    addLayer(actor) {
        this._layers.add_child(actor);
    }

    clearLayers() {
        this._layers.destroy_all_children();
    }

    setDragging(dragging) {
        const next = Boolean(dragging);
        if (this._dragging === next)
            return;
        this._dragging = next;
        this._shadowArea.queue_repaint();
    }

    vfunc_get_preferred_width(forHeight) {
        return this._layers.get_preferred_width(forHeight);
    }

    vfunc_get_preferred_height(forWidth) {
        return this._layers.get_preferred_height(forWidth);
    }

    vfunc_allocate(box) {
        this.set_allocation(box);
        const w = box.x2 - box.x1;
        const h = box.y2 - box.y1;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor || 1;
        const pad = SHADOW_PAD * scale;

        const shadowBox = new Clutter.ActorBox();
        shadowBox.x1 = -pad;
        shadowBox.y1 = -pad;
        shadowBox.x2 = w + pad;
        shadowBox.y2 = h + pad;
        this._shadowArea.allocate(shadowBox);

        const contentBox = new Clutter.ActorBox();
        contentBox.x1 = 0;
        contentBox.y1 = 0;
        contentBox.x2 = w;
        contentBox.y2 = h;
        this._layers.allocate(contentBox);

        if (w !== this._lastW || h !== this._lastH || scale !== this._lastScale) {
            this._lastW = w;
            this._lastH = h;
            this._lastScale = scale;
            this._shadowArea.queue_repaint();
        }
    }

    _repaintShadow(area) {
        const cr = area.get_context();
        const [surfW, surfH] = area.get_surface_size();
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor || 1;
        const pad = SHADOW_PAD * scale;
        const cardW = surfW - pad * 2;
        const cardH = surfH - pad * 2;

        if (cardW <= 2 || cardH <= 2) {
            cr.$dispose();
            return;
        }

        const r = this._radius * scale;

        // Cắt rỗng hoàn toàn phần bên trong thẻ kính bằng quy tắc EVEN_ODD
        cr.save();
        cr.rectangle(0, 0, surfW, surfH);
        traceRoundedRect(cr, pad + 0.4, pad + 0.4, cardW - 0.8, cardH - 0.8, Math.max(0, r - 0.4));
        cr.setFillRule(Cairo.FillRule.EVEN_ODD);
        cr.clip();

        const steps = 18;
        const maxSpread = (this._dragging ? 30 : 21) * scale;
        const offsetY = (this._dragging ? 11 : 6) * scale;
        const layerAlpha = this._dragging ? 0.036 : 0.022;

        for (let i = steps; i >= 1; i--) {
            const t = i / steps;
            const expand = maxSpread * (t * t * 0.65 + t * 0.35);
            const dy = offsetY * (0.3 + 0.7 * t);
            traceRoundedRect(
                cr,
                pad - expand,
                pad - expand * 0.75 + dy,
                cardW + expand * 2,
                cardH + expand * 1.75,
                r + expand
            );
            cr.setSourceRGBA(0, 0, 0, layerAlpha);
            cr.fill();
        }

        cr.restore();
        cr.$dispose();
    }
});

