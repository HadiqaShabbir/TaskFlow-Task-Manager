# TaskFlow

A clean, fast and privacy-friendly to-do list that runs entirely in your browser. No accounts, no servers, no build step.

## Screenshots

![TaskFlow screenshot 1](assets/screenshot_1.png)

![TaskFlow screenshot 2](assets/screenshot_2.png)

## About this project

TaskFlow started as a learning project. I built it to practice front-end fundamentals by making something I would actually use, then kept improving it version by version.

### Concepts used in this project

- **DOM manipulation:** building and re-rendering the task list from a single source of truth (the `tasks` array).
- **State management in vanilla JavaScript:** keeping filters, sorting, search and edits in sync without a framework.
- **Browser storage:** saving data with `localStorage`, handling errors, and protecting against corrupted data.
- **Event handling:** using event delegation so one listener manages every task button.
- **CSS architecture:** design tokens with custom properties, a light and dark theme, and responsive layouts with Flexbox and Grid.
- **Modern HTML:** the native `<dialog>` element for the edit form instead of `prompt()`.
- **File APIs:** exporting a JSON backup with `Blob` and importing it safely with `FileReader`.
- **Pointer events:** building drag and drop reordering that works with mouse, touch and pen, plus keyboard support.
- **Date logic:** calculating the next due date for daily, weekly and monthly recurring tasks.
- **Progressive Web Apps:** writing a web app manifest and a service worker for installation and offline use.
- **Notifications API:** asking for permission and showing reminders through the service worker.
- **Data modelling:** extending the task object with tags, subtasks and flags without breaking older saved data.
- **Security basics:** escaping user input before rendering it as HTML.
- **Accessibility:** keyboard shortcuts, visible focus states, ARIA labels and reduced motion support.
- **Git and GitHub:** committing changes, pushing updates, and publishing the app with GitHub Pages.

## Features

- Add, edit, complete and delete tasks
- Priorities (high, medium, low) and categories (pick a default or type your own)
- Due dates with an optional due time and automatic overdue highlighting
- Optional notes for every task
- Subtasks and checklists with live progress (for example 2/5 done)
- Tags: add several per task and click one to filter
- Browser reminders when a task is due (see below)
- Recurring tasks (daily, weekly or monthly): completing one creates the next automatically
- Drag and drop reordering with a handle, or with the arrow keys for keyboard users
- Installable as an app (PWA) and works offline
- Live search and filters: All, Active, Completed, High Priority, Overdue
- Sorting by manual order, newest, oldest, priority, A to Z or due date
- Progress bar and live statistics
- Undo after deleting a task
- Dark mode (follows your system, remembers your choice)
- Export and import your tasks as a JSON backup
- Keyboard friendly: press `/` to search, `Enter` to add
- Responsive layout and reduced motion support
- Data is saved automatically with `localStorage`

## Project structure

```
taskflow/
  index.html     Page structure
  style.css      Styles, themes and responsive rules
  script.js      App logic
  manifest.json  PWA details (name, icons, colors)
  sw.js          Service worker for offline support
  README.md      Project documentation
  assets/        App icons and the README screenshot
```

## Getting started

1. Clone the repository:
   ```bash
   git clone https://github.com/HadiqaShabbir/TaskFlow-Task-Manager.git
   cd TaskFlow-Task-Manager
   ```
2. Open `index.html` in any modern browser.

Optional: serve it locally with `python -m http.server 8000` and visit `http://localhost:8000`.

## Install as an app

TaskFlow is a Progressive Web App. Open the live site in Chrome, Edge or on Android and use **Install app** (in the footer) or the browser's install option. On iPhone, use Safari's **Share > Add to Home Screen**. After the first visit it also works without internet.

## Using drag and drop

Choose **Sort: Manual (drag)**, select the **All** filter and clear the search box. Then drag a task by its handle on the left, or focus the handle and press the up or down arrow key.

## Reminders

Click **Reminders: Off** in the footer and allow notifications. TaskFlow then notifies you when a task reaches its due time, or at 9:00 AM for tasks that only have a date. Reminders are checked while TaskFlow is open in a browser tab or as an installed app. There is no server, so nothing is sent when it is fully closed.

## Data and privacy

All tasks stay in your browser's `localStorage`. Clearing site data removes them, so use **Export** to keep a backup.

## Tech stack

HTML5, CSS3 (custom properties), vanilla JavaScript, Service Worker, Web App Manifest and the Notifications API. Fonts: Sora and Inter from Google Fonts.
