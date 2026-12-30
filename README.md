# Stage Clock

A fullscreen stage presentation clock with a countdown timer, Excel/CSV agenda import, and an "Up Next" display. The app is implemented from scratch as a dependency-light static web app with no framework and no build step.

## Features

### Display modes
- **Current Time** — fullscreen digital clock with the current date.
- **Countdown** — large countdown timer with a current-time row, optional "Up Next" information, and speaker controls.
- **Agenda** — complete agenda with current, next, and completed items highlighted.

### Agenda management
- Import agendas from Excel (`.xlsx`, `.xls`) or CSV files using SheetJS.
- Parse **Time**, **Title**, **Speaker**, and **Duration** columns with case-insensitive and partial header matching.
- Select any agenda item to make it current and load its duration.
- Edit an item's title, speaker, start time, and duration directly in Agenda view.
- Changing a start time or duration recalculates later items' start and end times.
- Load a built-in sample agenda or clear the current agenda.

### Timer
- Customizable duration in minutes and seconds.
- Start, pause, reset, and stop controls.
- Yellow warning under five minutes and red warning under one minute.
- Next and Previous speaker buttons start the selected item at the exact current time and recalculate the agenda.
- Start over button restarts the agenda from the first item.
- Overtime continues as a red `+MM:SS` counter after zero.
- Three-beep alarm through the Web Audio API when overtime begins.
- Timer duration is based on the current timestamp to avoid interval drift.

### Presenter tools
- Presenter overlay with current item, next item, countdown, and timer status.
- Fullscreen mode for the audience display, with a small button at the bottom right and the `F` shortcut.
- Custom text and background colors, plus a reset-to-default button.

### Persistence and shortcuts
- Settings and agenda are saved in browser local storage.
- Responsive countdown layout with a large centered clock, speaker controls below it, Start over fixed at the top left, and Up Next at the bottom in portrait or to the right in landscape.
- Keyboard shortcuts for timer, display modes, settings, fullscreen, and agenda navigation.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start / pause the timer |
| `R` | Reset the timer |
| `F` | Toggle fullscreen |
| `S` | Toggle settings |
| `1` | Current Time mode |
| `2` | Countdown mode |
| `3` | Agenda mode |
| `→` | Next agenda item |
| `←` | Previous agenda item |
| `Esc` | Close agenda editor, presenter overlay, or settings |

## Agenda file format

Excel and CSV files should contain a header row with these columns. Header matching is case-insensitive and accepts partial matches.

| Time | Title | Speaker | Duration |
| --- | --- | --- | --- |
| 09:00 | Welcome & Opening | Jane Doe | 10 |
| 09:10 | Keynote | John Smith | 45 |

- **Time** — start time such as `09:00` or an Excel time value.
- **Title** — agenda item title.
- **Speaker** — presenter name.
- **Duration** — length in minutes; used when the item is selected.

## Running

No build step is required. Open `index.html` directly in a browser, or serve the directory locally:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

Excel/CSV parsing loads SheetJS from a CDN, so file import requires network access. The rest of the app runs locally.

## Deploying to GitHub Pages

1. Push the repository to GitHub.
2. Open the repository settings and enable **Pages**.
3. Set the source branch to `main` and the folder to `/ (root)`.
4. The app will be available at `https://<your-username>.github.io/Stageclock/`.

## Tech

- Vanilla HTML, CSS, and JavaScript.
- SheetJS for Excel/CSV parsing.
- Web Audio API for the alarm sound.
- Browser local storage for persistence.
