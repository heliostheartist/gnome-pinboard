# Pinboard (`pinboard@helios.local`)

A personal desktop pinboard extension for **GNOME Shell 46** (Wayland) — always visible right on your wallpaper, sitting unobtrusively beneath every application window, with no standalone app or browser tab required. Built completely offline with native GNOME Shell APIs and zero external dependencies.

<p align="center">
  <img src="screenshots/overview.jpg" alt="Pinboard on the GNOME desktop: todo box, sticky note and glass photo pins" width="100%">
</p>

---

## Features

- **Two-Level Task Management (Main Tasks & Sub-tasks)**:
  - Each **Main Task** card features a completion checkbox, click-to-edit inline title, an automatic progress bar tracking completed sub-tasks, and an inline sub-task list.
  - The task list automatically scrolls via `St.ScrollView` once its height exceeds `400px`.
  - Deleting a main task, sub-task, or sticky note reveals a **5-second Undo** (`Hoàn tác`) button.
- **Detachable Floating Task Cards**:
  - Click the **pin** icon on any main task to detach it out of the Todo box into an independent, freely draggable card on the desktop; click the pin icon again to dock it back into the Todo box.

  <p align="center">
    <img src="screenshots/task-card.png" alt="A detached floating task card with sub-tasks and progress bar" width="360">
  </p>
- **Inline Mini Month Calendar**:
  - Click `CHỌN NGÀY` (or an existing `DD/MM` badge) to pop up a lightweight month calendar right next to the task (month navigation `‹`/`›`, quick **Today** / **Clear due date** actions). Typing `@YYYY-MM-DD` inline is also supported.
  - Deadlines automatically highlight in **orange** when due today and **red** when overdue, mute when completed, and refresh automatically across midnight.

  <p align="center">
    <img src="screenshots/calendar.png" alt="Inline mini month calendar popup for picking a due date" width="340">
  </p>
- **Multi-line Sticky Notes**:
  - Add notes (`220px` wide) from the `+ Note` button, type multi-line text with full IME support (`Enter` inserts a newline, `Esc` saves and releases keyboard focus), and cycle through 3 translucent color tints (yellow, pink, blue) on the same smoked-glass surface as the Todo box. The text sits directly on the note with no inner box; the border lights up while typing, and the color/remove buttons only fade in on hover.

  <p align="center">
    <img src="screenshots/sticky-notes.png" alt="Two glass sticky notes tinted pink and blue" width="380">
  </p>
- **Frameless Glass Photo Pins**:
  - Click `+ Ảnh` to select `.png`, `.jpg`, or `.webp` images asynchronously via `zenity`. Selected images are copied into local app data and preserve their original aspect ratio across 3 preset widths (`160px`, `280px`, `420px`).
  - Styled as a `6px` borderless glass frame with true `12px` rounded photo corners and floating circular resize (`⤢`) and remove (`✕`) controls that fade in/out smoothly over `150ms` on hover without shifting layout dimensions.
- **Smart Spatial Layout & Unified Glass UI**:
  - Smoked-glass styling (`18px` outer radius, specular top-edge highlight, hover border glow, deeper elevation shadow while dragging) ensures crisp, high-contrast text readability over both bright and dark wallpapers.
  - Every item maintains a minimum `16px` margin from all work-area edges (never overlapping the Top Bar or Dock), **magnetically snaps into alignment** when dragged within `8px` of another item's edges, and automatically rises above sibling pinboard items when touched.

---

## Architecture & How It Is Built

Pinboard targets **GNOME Shell 46** on **Ubuntu 24.04 (Wayland)** using modern **GJS ES Modules** and native GNOME libraries (`St`, `Clutter`, `GLib`, `Gio`, `GdkPixbuf`, `Pango`) — without Electron, in-process GTK widgets, third-party packages, or network access.

### Key Technical Decisions
1. **Desktop-Layer Placement**: All pinboard actors (Todo box, detached Task cards, Sticky Notes, Glass Photos, and the Calendar popup) are mounted inside `Main.layoutManager._backgroundGroup`, keeping them above the desktop wallpaper while remaining strictly underneath all normal application windows.
2. **Wayland Modal Keyboard & Pointer Grabs**:
   - Because background-group actors do not receive window focus automatically, text editing and calendar popups acquire focus cleanly via `Main.pushModal` / `Main.popModal` (compatible with IBus input methods) and guarantee focus release on `Enter`, `Esc`, or outside clicks.
   - Dragging uses `global.stage.grab` with movement thresholds, clamped to `Main.layoutManager.getWorkAreaForMonitor` and dynamically repositioned on `monitors-changed` and `workareas-changed`.
3. **Native `St` Glass & True Rounded Image Clipping**:
   - Photo widgets combine `St.Widget` CSS `background-image` with `border-radius: 12px`, triggering `StThemeNode`'s Cairo prerendering path (`cairo_clip`) so image corners are genuinely anti-aliased and clipped without rectangular texture bleed.
   - Vertical translucent gradients, outer `box-shadow`, and an overlaid `inset 0 1px 0 0` highlight layer create a glass rim without relying on unsupported web CSS properties like `backdrop-filter`.
4. **Non-Blocking File Picker & Resilient Local Persistence**:
   - File selection spawns `zenity --file-selection` asynchronously via `Gio.Subprocess` after releasing all active grabs so the desktop never freezes.
   - Changes are persisted immediately to JSON. If any JSON file is malformed or corrupted, Pinboard backs it up to `.bak` and falls back safely instead of crashing GNOME Shell.
   - Every actor, signal connection, timer, subprocess, and grab created in `enable()` is torn down cleanly in `disable()`.

### Repository Structure
| File / Directory | Purpose |
|---|---|
| `metadata.json` | Extension metadata, UUID (`pinboard@helios.local`), and supported GNOME Shell version (`46`) |
| `extension.js` | Extension lifecycle (`enable()` / `disable()`), main Todo box, detached Task wrappers, drag/snap engine, and modal grab manager |
| `taskCard.js` | Shared renderer for Main Task + Sub-task cards (used both inside the Todo box and when detached onto the desktop) |
| `calendarPopup.js` | Inline mini month calendar popup for picking or clearing due dates |
| `board.js` | Sticky Notes, `zenity` image import, glass photo cards, `board.json` persistence, and z-order stacking |
| `todoUtils.js` | Pure utilities: safe JSON I/O with `.bak` backup, calendar grid math, data normalization, `16px` work-area clamping, and `8px` edge snapping |
| `stylesheet.css` | Smoked-glass styling for Todo/Task/Photo/Calendar/Note cards, with 15% color tints for Sticky Notes |
| `icons/` | Custom symbolic SVG pushpin icons (`pin-symbolic.svg`, `pin-active-symbolic.svg`) |
| `screenshots/` | Images used in this README |
| `TEST.md` | Manual verification checklist for each feature milestone |
| `AGENTS.md` | Project specification and engineering constraints |

### Local Data Storage (`~/.local/share/pinboard/`)
- `todos.json`: Array of main tasks `[{text, done, due?, subtasks?: [{text, done, due?}], pinned?: {x, y}}]` (backward-compatible with flat todo lists from earlier versions).
- `settings.json`: Todo box position and relative stacking index `{x, y, z?}`.
- `board.json`: Sticky notes and pinned images `[{id, type: "note"|"image", x, y, color?, text?, file?, size?}]`.
- `images/`: Local copies of pinned `.png`, `.jpg`, and `.webp` files.

---

## Installation

### Prerequisites
- Ubuntu 24.04 or any Linux distribution running **GNOME Shell 46** (Wayland).
- `zenity` installed (pre-installed on Ubuntu Desktop; used for the image file chooser):
  ```bash
  which zenity
  ```

### Setup Steps
1. Clone this repository directly into your GNOME Shell extensions folder (or symlink your working directory):
   ```bash
   git clone <your-repo-url> ~/.local/share/gnome-shell/extensions/pinboard@helios.local
   ```
   *(Alternatively, if cloned to `~/pinboard`: `ln -s ~/pinboard ~/.local/share/gnome-shell/extensions/pinboard@helios.local`)*

2. Disable Ubuntu's **Desktop Icons NG (DING)** extension (its fullscreen transparent window intercepts desktop mouse clicks):
   ```bash
   gnome-extensions disable ding@rastersoft.com
   ```

3. **Log Out** and **Log In** again so GNOME Shell discovers the extension on Wayland, then enable it:
   ```bash
   gnome-extensions enable pinboard@helios.local
   ```

---

## Usage Guide

| Component | How to Use |
|---|---|
| **Main Tasks** | Click the dashed `+ Thêm task chính...` input at the bottom of the Todo box, type a title (optionally with `@YYYY-MM-DD`), and press `Enter`. Click any Main Task title to rename it inline. Drag the **Việc cần làm** header to move the Todo box. |
| **Sub-tasks & Progress** | Inside any task card, click `+ thêm việc nhỏ...` and press `Enter` to add sub-tasks. Toggle sub-task checkboxes to advance the progress bar, or toggle the main task checkbox to complete/uncomplete all sub-tasks at once. |
| **Detach / Dock Tasks** | Click the **pin** icon on a task header to detach it onto the desktop as an independent floating card (drag via `⠿` or by holding and dragging the title). Click the highlighted pin icon again to dock it back into the Todo box. |
| **Due Dates & Calendar** | Click `CHỌN NGÀY` (or an existing `DD/MM` date) to open the mini calendar. Pick a day, click **Hôm nay** (Today) or **Xóa hạn** (Clear), or press `Esc` / click outside to dismiss. |
| **Sticky Notes (`+ Note`)** | Click `+ Note` on the Todo header to spawn a note. Click inside to type multiple lines (`Enter` for newline, `Esc` to save and release keyboard). Click `●` (appears on hover) to cycle colors (yellow / pink / blue), and drag the padding around the text to reposition. |
| **Glass Photos (`+ Ảnh`)** | Click `+ Ảnh` to pick a `.png`, `.jpg`, or `.webp` image. Hold and drag directly on the photo (`>= 5px`) to move it. Hover over the photo to reveal `⤢` (cycle `160` / `280` / `420`px width) and `✕` (remove photo and delete its copied file). |
| **Undo & Snapping** | After deleting a main task, sub-task, or note via `✕`, click **Hoàn tác** (Undo) within `5 seconds` on the Todo box to restore it. Click any item to bring it to the front; drag within `8px` of another item's edge to snap into alignment. |

---

## Development & Debugging

- **Test changes in an isolated nested Wayland session** (without logging out of your main desktop; shares `~/.local/share/pinboard/`):
  ```bash
  dbus-run-session -- gnome-shell --nested --wayland
  ```
- **Follow live GNOME Shell logs**:
  ```bash
  journalctl -f -o cat /usr/bin/gnome-shell
  ```
- **Manual test suite**: See [TEST.md](./TEST.md) for step-by-step verification scenarios.

### Known Notes
- While typing or picking a calendar date, the extension holds a modal grab on keyboard and pointer input — press `Enter` (in single-line inputs) or `Esc` to return input focus to the desktop.
- On Wayland, the real GNOME Shell session only reloads modified `.js` files after logging out and logging back in.

---

## License

Released under the **MIT License** — see [LICENSE.md](./LICENSE.md) for details.
