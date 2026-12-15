# Workspace

A personal workspace that runs in your browser: notes, documents, tasks and simple databases, organised into spaces.

## Open it

From this folder's parent, start any static server and open the address it prints:

```
python3 -m http.server 8765 -d workspace
```

Then go to http://localhost:8765. You can also open `index.html` directly, but a server keeps your data tied to one stable address.

## What's in it

- **Spaces** in the sidebar (Work, Content, Research, Personal). Use **New space** to add more.
- **Notes** and **Documents**, each with a block editor. Type `/` for headings, bulleted and numbered lists, and checkboxes.
- **Tasks** with due dates. **Today** shows every open task that is due today or overdue, from all spaces.
- **Databases** with Title, Status and Date columns, plus any Text, Status or Date columns you add. Switch between **Table** and **Board** (drag cards between status lanes).
- **Search** everything with Ctrl K (⌘K on Mac).

## Your data

Everything is saved automatically in this browser's local storage, a moment after each change and again when you close the tab. It stays on your computer and is tied to this browser and address. Clearing site data in the browser deletes it.

## Tests

With the server running:

```
node workspace/tests/e2e.js http://localhost:8765/
```

This needs Playwright with Chromium (`npm i playwright && npx playwright install chromium`).
