// End-to-end check of every feature, driven through a real browser.
// Usage: serve the workspace folder (python3 -m http.server 8765 -d workspace),
// then: node workspace/tests/e2e.js [http://localhost:8765/] [screenshot-dir]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const URL = process.argv[2] || 'http://localhost:8765/';
const SHOTS = process.argv[3] || null;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

function localToday() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.sidebar .brand');

  // ---- Spaces ----
  const spaces = await page.locator('[aria-labelledby="spaces-label"] .side-btn:not(.add)').allTextContents();
  check('Default spaces are Work, Content, Research, Personal', JSON.stringify(spaces) === JSON.stringify(['Work', 'Content', 'Research', 'Personal']), spaces.join(', '));
  await page.click('text=New space');
  await page.fill('.space-input', 'Side projects');
  await page.keyboard.press('Enter');
  check('New space can be added and opens', (await page.textContent('.space-name')) === 'Side projects');
  await page.click('.sidebar .side-btn:text-is(\"Work\")');
  check('Switching spaces works', (await page.textContent('.space-name')) === 'Work');
  const tabs = await page.locator('.tab').allTextContents();
  check('Sections are Notes, Documents, Tasks, Databases', tabs.join('|') === 'Notes|Documents|Tasks|Databases');

  // ---- Notes editor ----
  await page.click('button:has-text("New note")');
  await page.keyboard.type('Weekly planning');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/head');
  await page.waitForSelector('#slash-menu');
  const opts = await page.locator('#slash-menu .slash-item').count();
  check('Slash menu opens and filters', opts === 3, `${opts} heading options`);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Goals');
  check('/ command turns block into Heading 1', await page.locator('.block.b-h1 .text', { hasText: 'Goals' }).count() === 1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('/bul');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ship the draft');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Review analytics');
  check('Bulleted list continues on Enter', await page.locator('.block.b-ul').count() === 2);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // empty item -> leaves list
  check('Enter on an empty list item leaves the list', await page.locator('.block.b-ul').count() === 2 && await page.locator('.block.b-p').count() >= 1);
  await page.keyboard.type('/num');
  await page.keyboard.press('Enter');
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  const markers = await page.locator('.block.b-ol .marker').allTextContents();
  check('Numbered list numbers items', markers.join(',') === '1.,2.', markers.join(','));
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/check');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Book dentist');
  await page.locator('.block.b-todo input[type=checkbox]').check();
  check('Checkbox block can be checked', await page.locator('.block.b-todo.checked').count() === 1);
  await page.keyboard.press('Escape');
  // Arrow keys work in the slash menu
  await page.locator('.block.b-todo .text').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Backspace'); // converts new empty todo to paragraph
  await page.keyboard.type('/');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter'); // Heading 2
  await page.keyboard.type('Notes');
  check('Arrow keys pick a slash command (Heading 2)', await page.locator('.block.b-h2 .text', { hasText: 'Notes' }).count() === 1);
  await page.keyboard.press('Escape');
  const pageTitle = await page.locator('.page-link[aria-current="true"] .pl-title').textContent();
  check('Note title shows in list', pageTitle === 'Weekly planning');
  await shot('01-note-editor');

  // ---- Documents ----
  await page.click('.tab:has-text("Documents")');
  await page.click('button:has-text("New document")');
  await page.keyboard.type('Brand guidelines');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Use the teal logo on dark backgrounds.');
  check('Document created', await page.locator('.page-link').count() === 1);

  // ---- Tasks ----
  const today = localToday();
  await page.click('.tab:has-text("Tasks")');
  await page.fill('.add-row .grow', 'Send invoice');
  await page.fill('.add-row input[type=date]', today);
  await page.click('.add-row button[type=submit]');
  await page.fill('.add-row .grow', 'Plan Q1 roadmap');
  await page.fill('.add-row input[type=date]', '2020-01-01');
  await page.click('.add-row button[type=submit]');
  await page.fill('.add-row .grow', 'Someday idea');
  await page.click('.add-row button[type=submit]');
  { const n = await page.locator('.task').count(); check('Tasks added with due dates', n === 3, n + ' tasks'); }
  check('Overdue task is flagged', await page.locator('.task.overdue .title').inputValue({ timeout: 3000 }).catch(() => '') === 'Plan Q1 roadmap');
  await shot('02-tasks');

  // Task in another space due today
  await page.click('.sidebar .side-btn:text-is(\"Personal\")');
  await page.fill('.add-row .grow', 'Call mom');
  await page.fill('.add-row input[type=date]', today);
  await page.click('.add-row button[type=submit]');

  // ---- Today ----
  await page.click('.sidebar .side-btn:text-is(\"Today\")');
  const todayTitles = await page.locator('.task .title').evaluateAll((els) => els.map((e) => e.value));
  check('Today shows overdue + due-today tasks from all spaces', todayTitles.length === 3 && todayTitles.includes('Call mom') && todayTitles.includes('Plan Q1 roadmap') && !todayTitles.includes('Someday idea'), todayTitles.join(', '));
  check('Sidebar shows due count', (await page.textContent('.count')) === '3');
  await page.locator('.task').filter({ has: page.locator('.title') }).nth(await page.locator('.task .title').evaluateAll((e) => e.findIndex((x) => x.value === 'Send invoice'))).locator('input[type=checkbox]').click();
  check('Completing a task updates count', (await page.textContent('.count')) === '2');
  await page.fill('.add-row .grow', 'Water plants');
  await page.selectOption('.add-row select', { label: 'Personal' });
  await page.click('.add-row button[type=submit]');
  check('Quick add from Today lands due today', (await page.locator('.task .title').evaluateAll((e) => e.map((x) => x.value))).includes('Water plants'));
  await shot('03-today');

  // ---- Databases ----
  await page.click('.sidebar .side-btn:text-is(\"Content\")');
  await page.click('.tab:has-text("Databases")');
  await page.click('button:has-text("New database")');
  await page.keyboard.type('Content calendar');
  const cols = await page.locator('.db th input').evaluateAll((els) => els.map((e) => e.value));
  check('New database has Title, Status, Date columns', cols.join(',') === 'Title,Status,Date', cols.join(','));
  for (const [t, d] of [['Launch post', '2026-12-20'], ['Newsletter #12', '2026-12-22'], ['Podcast notes', '']]) {
    await page.click('.new-row');
    await page.keyboard.type(t);
    if (d) await page.locator('tbody tr').last().locator('input[type=date]').fill(d);
  }
  await page.locator('tbody tr').nth(1).locator('select').selectOption('In progress');
  check('Rows added in table view', await page.locator('tbody tr').count() === 3);
  await page.selectOption('.add-col select', 'text');
  await page.keyboard.type('Channel');
  check('Text column can be added', (await page.locator('.db th input').evaluateAll((e) => e.map((x) => x.value))).includes('Channel'));
  await page.locator('tbody tr').first().locator('td').nth(3).locator('input').fill('Blog');
  await shot('04-db-table');

  await page.click('.seg button:has-text("Board")');
  const laneCounts = await page.locator('.lane-count').allTextContents();
  check('Board groups rows by status', laneCounts.join(',') === '2,1,0', laneCounts.join(','));
  await page.dragAndDrop('.card:has-text("Launch post")', '.lane[data-status="Done"]');
  const after = await page.locator('.lane-count').allTextContents();
  check('Dragging a card changes its status', after.join(',') === '1,1,1', after.join(','));
  await page.click('.lane[data-status="In progress"] .lane-add');
  await page.keyboard.type('Video script');
  await page.keyboard.press('Enter');
  check('New card from board lane', await page.locator('.lane[data-status="In progress"] .card:has-text("Video script")').count() === 1);
  await shot('05-db-board');
  await page.click('.seg button:has-text("Table")');
  const statuses = await page.locator('tbody select[data-status]').evaluateAll((e) => e.map((x) => x.value));
  check('Board changes show in table view', statuses.join(',') === 'Done,In progress,Not started,In progress', statuses.join(','));

  // ---- Search ----
  await page.keyboard.press('Control+k');
  await page.waitForSelector('.search-input');
  await page.keyboard.type('teal');
  const kinds = await page.locator('.result .r-kind').allTextContents();
  check('Search finds text inside a document', kinds.some((k) => k.startsWith('Document')), kinds.join(' | '));
  await page.fill('.search-input', 'invoice');
  check('Search finds tasks', (await page.locator('.result .r-kind').allTextContents()).some((k) => k.startsWith('Task')));
  await page.fill('.search-input', 'blog');
  check('Search finds database rows', (await page.locator('.result .r-kind').allTextContents()).some((k) => k.startsWith('Row')));
  await page.fill('.search-input', 'dentist');
  await shot('06-search');
  await page.keyboard.press('Enter');
  check('Choosing a result opens it', (await page.textContent('.space-name')) === 'Work' && (await page.locator('.page-title').textContent()) === 'Weekly planning');

  // ---- Persistence ----
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('.sidebar .brand');
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('workspace.v1')));
  check('Data saved to localStorage', persisted && persisted.pages.length === 2 && persisted.tasks.length === 5 && persisted.databases.length === 1);
  check('After reload the last view is restored', (await page.textContent('.space-name')) === 'Work' && (await page.locator('.page-title').textContent()) === 'Weekly planning');
  const types = await page.locator('.blocks .block').evaluateAll((els) => els.map((e) => e.className.match(/b-(\w+)/)[1]));
  check('Note blocks survive reload', ['h1', 'ul', 'ol', 'todo', 'h2'].every((t) => types.includes(t)) && await page.locator('.block.b-todo.checked').count() === 1, types.join(','));
  check('New space survives reload', (await page.locator('[aria-labelledby="spaces-label"] .side-btn').allTextContents()).includes('Side projects'));

  // ---- Delete with in-page confirmation ----
  await page.click('.tab:has-text("Documents")');
  await page.click('.page-meta button:has-text("Delete document")');
  await page.click('.dialog button:has-text("Cancel")');
  check('Cancelling delete keeps the document', await page.locator('.page-link').count() === 1);
  await page.click('.page-meta button:has-text("Delete document")');
  await page.click('.dialog button:has-text("Delete document")');
  check('Confirming delete removes the document', await page.locator('.page-link').count() === 0 && await page.locator('.empty').count() === 1);

  // ---- Mobile layout ----
  await page.setViewportSize({ width: 390, height: 800 });
  await page.click('.menu-btn');
  await page.waitForTimeout(300);
  check('Sidebar opens on small screens', await page.locator('.app.side-open').count() === 1);
  await shot('07-mobile-sidebar');
  await page.click('.sidebar .side-btn:text-is(\"Today\")');
  await page.waitForTimeout(300);
  check('Sidebar closes after choosing a view', await page.locator('.app.side-open').count() === 0);
  await shot('08-mobile-today');

  check('No JavaScript errors', errors.length === 0, errors.join(' / '));
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
