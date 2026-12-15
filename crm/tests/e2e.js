// End-to-end tests for Libro CRM.
// Usage: serve the crm/ folder (python3 -m http.server 8765), then
//   CRM_URL=http://localhost:8765/ SHOTS=./shots node tests/e2e.js
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');

const URL = process.env.CRM_URL || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '';
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('  ✓', name); }
  catch (e) { if (SHOTS && globalThis.__page) await globalThis.__page.screenshot({ path: `${SHOTS}/FAIL-${results.length}.png` }).catch(() => {}); results.push(['FAIL', name, e.message]); console.log('  ✗', name, '\n     ', e.message.split('\n').slice(0, 6).join(' | ')); }
}
const parseMoney = (s) => Number(String(s).replace(/[^\d.-]/g, ''));

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  globalThis.__page = page;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { errors.push('native dialog used: ' + d.message()); d.dismiss(); });  // hosted pages cannot use confirm()
  const db = () => page.evaluate(() => JSON.parse(JSON.stringify(window.SilverbackCRM.db)));

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL + '#overview');
  await page.waitForSelector('[data-testid="stats"]');

  await step('First run: empty CRM shows a welcome with "Load sample data"', async () => {
    await page.waitForSelector('[data-testid="welcome"]');
    assert.strictEqual(await page.locator('[data-stat="leads"] .stat-value').textContent(), '0');
    assert.ok((await page.locator('#save-state').textContent()).includes('this browser'));
    await page.click('[data-testid="welcome"] [data-action="load-sample"]');
    await page.waitForSelector('[data-testid="welcome"]', { state: 'detached' });
  });

  await step('Overview loads with demo data and no JS errors', async () => {
    assert.strictEqual(await page.locator('#page-title').textContent(), 'Overview');
    assert.ok((await page.locator('[data-testid="followup"]').count()) > 0, 'expected follow-ups today');
    assert.deepStrictEqual(errors, []);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-overview.png`, fullPage: true });
  });

  await step('Silverback branding: logo loads, gold accent, favicon', async () => {
    const ok = await page.evaluate(() => { const i = document.querySelector('.brand-mark'); return i.complete && i.naturalWidth > 0; });
    assert.ok(ok, 'logo image loaded');
    assert.strictEqual(await page.locator('.brand-name').textContent(), 'Silverback');
    const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    assert.strictEqual(accent.toLowerCase(), '#f6ba1b');
    assert.ok(await page.locator('link[rel="icon"]').count() === 1);
  });

  await step('Top cards match the data (leads, open deals, pipeline, won) in MXN', async () => {
    const d = await db();
    const leads = d.contacts.filter(c => c.type === 'lead').length;
    const open = d.deals.filter(x => x.stage !== 'won');
    const pipe = open.reduce((n, x) => n + x.value, 0);
    const won = d.deals.filter(x => x.stage === 'won').length;
    const val = (k) => page.locator(`[data-stat="${k}"] .stat-value`).textContent();
    assert.strictEqual(Number(await val('leads')), leads);
    assert.strictEqual(Number(await val('open')), open.length);
    const p = await val('pipeline');
    assert.ok(p.startsWith('$') && p.includes('MXN'), 'pipeline shows $… MXN: ' + p);
    assert.strictEqual(parseMoney(p.replace('MXN', '')), pipe);
    assert.strictEqual(Number(await val('won')), won);
  });

  await page.goto(URL + '#pipeline');
  await page.waitForSelector('[data-testid="board"]');

  await step('Pipeline has the 5 stages with correct per-stage totals', async () => {
    const names = await page.locator('.col-title').allTextContents();
    assert.deepStrictEqual(names.map(n => n.replace(/\d+$/, '').trim()), ['New lead', 'Qualified', 'Proposal', 'Negotiation', 'Won']);
    const d = await db();
    for (const s of ['new', 'qualified', 'proposal', 'negotiation', 'won']) {
      const expect = d.deals.filter(x => x.stage === s).reduce((n, x) => n + x.value, 0);
      const shown = parseMoney((await page.getByTestId(`total-${s}`).textContent()).replace('MXN', ''));
      assert.strictEqual(shown, expect, `stage ${s}`);
      const cards = await page.locator(`.col[data-stage="${s}"] .deal`).count();
      assert.strictEqual(Number(await page.getByTestId(`count-${s}`).textContent()), cards);
    }
    // every card shows a value
    const vals = await page.getByTestId('deal-value').allTextContents();
    assert.ok(vals.length >= 15 && vals.every(v => /^\$[\d,]+$/.test(v)), 'card values formatted');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-pipeline.png`, fullPage: true });
  });

  await step('Drag & drop moves a deal, updates totals, logs activity and persists', async () => {
    const card = page.locator('.deal', { hasText: 'Fleet routing pilot' });
    const before = parseMoney((await page.getByTestId('total-qualified').textContent()).replace('MXN', ''));
    await card.dragTo(page.locator('.col[data-stage="qualified"] .col-body'));
    await page.waitForSelector('.col[data-stage="qualified"] .deal:has-text("Fleet routing pilot")');
    const after = parseMoney((await page.getByTestId('total-qualified').textContent()).replace('MXN', ''));
    assert.strictEqual(after - before, 165000);
    const d = await db();
    const deal = d.deals.find(x => x.title === 'Fleet routing pilot');
    assert.strictEqual(deal.stage, 'qualified');
    assert.ok(d.activities.some(a => a.contactId === deal.contactId && a.type === 'stage' && a.text.includes('to Qualified')));
    await page.reload();
    await page.waitForSelector('.col[data-stage="qualified"] .deal:has-text("Fleet routing pilot")');
  });

  await step('Dropping on Won updates Won card count and turns the lead into a client', async () => {
    const wonBefore = Number(await page.locator('[data-stat="won"] .stat-value').textContent());
    await page.locator('.deal', { hasText: 'Coffee shop POS' }).dragTo(page.locator('.col[data-stage="won"] .col-body'));
    await page.waitForSelector('.col[data-stage="won"] .deal:has-text("Coffee shop POS")');
    assert.strictEqual(Number(await page.locator('[data-stat="won"] .stat-value').textContent()), wonBefore + 1);
    const d = await db();
    assert.strictEqual(d.contacts.find(c => c.name === 'Diego Ramírez').type, 'client');
    await page.locator('.toast', { hasText: 'is now a client' }).waitFor();
  });

  await step('Arrow button advances a deal one stage (touch/keyboard alternative)', async () => {
    const card = page.locator('.deal', { hasText: 'E-commerce catalog' });
    await card.hover();
    await card.locator('.advance').click();
    await page.waitForSelector('.col[data-stage="qualified"] .deal:has-text("E-commerce catalog")');
  });

  await step('Pipeline filters narrow the board', async () => {
    await page.selectOption('[data-filter="pipe.company"]', { label: 'Hotel Casa Marina' });
    const titles = await page.locator('.deal .deal-title').allTextContents();
    assert.deepStrictEqual(titles.sort(), ['Booking engine integration', 'Hotel loyalty program', 'Wedding season package'].sort());
    await page.click('[data-action="clear-filters"]');
    await page.fill('[data-filter="pipe.q"]', 'audit');
    assert.deepStrictEqual(await page.locator('.deal .deal-title').allTextContents(), ['Production line audit']);
    await page.fill('[data-filter="pipe.q"]', '');
  });

  await step('Create a lead (with validation) and see it in Leads', async () => {
    await page.click('#new-btn');
    await page.click('#new-menu [data-type="lead"]');
    await page.click('#modal-form button[type="submit"]');
    assert.ok(await page.locator('[data-field="name"].invalid').isVisible(), 'name required error shown');
    await page.fill('#f-name', 'Regina Paredes');
    await page.fill('#f-email', 'not-an-email');
    await page.click('#modal-form button[type="submit"]');
    assert.ok(await page.locator('[data-field="email"].invalid').isVisible(), 'email validation');
    await page.fill('#f-email', 'regina@panaderiaparedes.mx');
    await page.fill('#f-phone', '33 4455 6677');
    await page.fill('#f-company', 'Panadería Paredes');
    await page.selectOption('#f-source', 'Event');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('#drawer:not([hidden]) h2:has-text("Regina Paredes")');
    const d = await db();
    const r = d.contacts.find(c => c.name === 'Regina Paredes');
    assert.strictEqual(r.type, 'lead');
    assert.ok(d.companies.find(c => c.id === r.companyId && c.name === 'Panadería Paredes'), 'company auto-created');
    await page.keyboard.press('Escape');
    await page.goto(URL + '#leads');
    await page.waitForSelector('[data-testid="people-table"] tr:has-text("Regina Paredes")');
  });

  await step('Activity log: log a call and an email on a client', async () => {
    await page.goto(URL + '#clients');
    await page.click('[data-testid="people-table"] tr:has-text("Mariana Ortega")');
    await page.waitForSelector('#drawer:not([hidden])');
    const before = await page.locator('#drawer [data-testid="activity"]').count();
    await page.click('#drawer [data-action="compose"][data-type="call"]');
    await page.fill('#composer-text', 'Agreed on 5% discount, sending contract tomorrow.');
    await page.click('#drawer [data-action="log-activity"]');
    await page.waitForSelector('#drawer [data-testid="activity"]:has-text("Agreed on 5% discount")');
    await page.click('#drawer .seg [data-type="email"]');
    await page.fill('#composer-text', 'Contract draft sent.');
    await page.click('#drawer [data-action="log-activity"]');
    await page.waitForSelector('#drawer [data-testid="activity"]:has-text("Contract draft sent.")');
    assert.strictEqual(await page.locator('#drawer [data-testid="activity"]').count(), before + 2);
    const first = page.locator('#drawer [data-testid="activity"]').first();
    assert.ok((await first.textContent()).includes('Email'), 'newest first, typed as Email');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-contact-drawer.png` });
    await page.keyboard.press('Escape');
  });

  await step('Tasks: new follow-up due today shows in reminder list; completing removes it', async () => {
    await page.goto(URL + '#tasks');
    const count0 = await page.locator('[data-testid="followups-panel"] [data-testid="followup"]').count();
    await page.click('#view [data-action="new-task"]');
    await page.fill('#f-title', 'Call about bread order');
    await page.selectOption('#f-contactId', { label: 'Regina Paredes · Panadería Paredes' });
    await page.click('#modal-form button[type="submit"]');
    const fu = page.locator('[data-testid="followups-panel"] [data-testid="followup"]', { hasText: 'Call about bread order' });
    await fu.waitFor();
    assert.strictEqual(await page.locator('[data-testid="followups-panel"] [data-testid="followup"]').count(), count0 + 1);
    assert.ok((await page.locator('#nc-tasks').textContent()) === String(count0 + 1), 'sidebar badge');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-tasks.png`, fullPage: true });
    await fu.locator('[data-action="toggle-task"]').click();
    await fu.waitFor({ state: 'detached' });
    await page.click('[data-action="task-status"][data-status="done"]');
    await page.waitForSelector('[data-testid="task-list"] .task-row.is-done:has-text("Call about bread order")');
    // overdue filter only shows overdue
    await page.click('[data-action="task-status"][data-status="overdue"]');
    const badges = await page.locator('[data-testid="task-list"] .badge').allTextContents();
    assert.ok(badges.length > 0 && badges.every(b => /overdue|Yesterday/.test(b)), badges.join());
  });

  await step('Global search finds people, companies and deals', async () => {
    await page.keyboard.press('/');
    await page.keyboard.type('altamira');
    await page.waitForSelector('#search-results:not([hidden])');
    const groups = await page.locator('.sr-group').allTextContents();
    assert.ok(groups.includes('People') && groups.includes('Companies'), groups.join());
    await page.click('.sr-group:text-is("Companies") + .sr-item');
    await page.waitForSelector('#drawer h2:has-text("Grupo Altamira")');
    await page.keyboard.press('Escape');
    await page.fill('#global-search', 'loyalty');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#modal[open] #f-title');
    assert.strictEqual(await page.inputValue('#f-title'), 'Hotel loyalty program');
    await page.keyboard.press('Escape');
  });

  await step('People filters: source + company + accent-insensitive search', async () => {
    await page.goto(URL + '#people');
    await page.selectOption('[data-filter="people.source"]', 'Referral');
    const rows = await page.locator('[data-testid="people-table"] tbody tr').count();
    const d = await db();
    assert.strictEqual(rows, d.contacts.filter(c => c.source === 'Referral').length);
    await page.click('[data-action="clear-filters"]');
    await page.fill('[data-filter="people.q"]', 'sofia hernandez');
    assert.strictEqual(await page.locator('[data-testid="people-table"] tbody tr').count(), 1);
    await page.fill('[data-filter="people.q"]', '');
  });

  await step('Companies view and edit a deal value updates totals', async () => {
    await page.goto(URL + '#companies');
    assert.ok((await page.locator('[data-testid="companies-table"] tbody tr').count()) >= 9);
    await page.goto(URL + '#pipeline');
    const before = parseMoney((await page.locator('[data-stat="pipeline"] .stat-value').textContent()).replace('MXN', ''));
    await page.click('.deal:has-text("Production line audit")');
    await page.fill('#f-value', '150000');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('#modal').open);
    const after = parseMoney((await page.locator('[data-stat="pipeline"] .stat-value').textContent()).replace('MXN', ''));
    assert.strictEqual(after - before, 24000);
  });

  await step('User input is escaped (no HTML injection)', async () => {
    await page.click('#new-btn'); await page.click('#new-menu [data-type="contact"]');
    await page.fill('#f-name', '<img src=x onerror="window.__pwned=1">Eve');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('#drawer:not([hidden])');
    assert.strictEqual(await page.evaluate(() => window.__pwned), undefined);
    assert.ok((await page.locator('#drawer h2').textContent()).includes('<img'));
    await page.click('#drawer [data-action="delete-contact"]');
    await page.click('#confirm button[value="cancel"]');
    assert.ok(await page.locator('#drawer').isVisible(), 'cancel keeps the contact');
    await page.click('#drawer [data-action="delete-contact"]');
    await page.click('#confirm-ok');
    await page.waitForSelector('#drawer', { state: 'hidden' });
  });

  await step('Data survives a full reload (localStorage)', async () => {
    await page.reload();
    const d = await db();
    assert.ok(d.contacts.some(c => c.name === 'Regina Paredes'));
    assert.ok(d.activities.some(a => a.text === 'Contract draft sent.'));
    assert.strictEqual(d.deals.find(x => x.title === 'Coffee shop POS + inventory').stage, 'won');
  });

  await step('Mobile layout renders without horizontal page overflow', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const mp = await m.newPage();
    await mp.goto(URL + '#overview');
    await mp.waitForSelector('[data-testid="stats"]');
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, 'overflow ' + overflow);
    if (SHOTS) await mp.screenshot({ path: `${SHOTS}/5-mobile.png` });
    await m.close();
  });

  await step('Retainers: set up a monthly retainer, add deliverables, track production, MRR updates', async () => {
    await page.goto(URL + '#retainers');
    await page.waitForSelector('[data-testid="retainers-table"]');
    const d0 = await db();
    const mrr0 = d0.contacts.filter(c => c.retainer && c.retainer.status !== 'paused').reduce((n, c) => n + c.retainer.fee, 0);
    assert.strictEqual(parseMoney((await page.locator('[data-stat="mrr"] .stat-value').textContent()).replace('MXN', '')), mrr0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/7-retainers.png`, fullPage: true });
    // set up a retainer on a lead -> becomes a client
    await page.goto(URL + '#leads');
    await page.click('[data-testid="people-table"] tr:has-text("Sofía Hernández")');
    await page.click('#drawer [data-action="edit-retainer"]');
    await page.fill('#f-fee', '30000');
    await page.fill('#f-scope', 'Monthly content for the plant blog and LinkedIn.');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('#drawer [data-testid="retainer-fee"]:has-text("$30,000")');
    assert.ok((await page.locator('#drawer .pill').first().textContent()).includes('Client'), 'lead became a client');
    for (const [name, n] of [['Blog articles', '4'], ['Instagram posts', '8']]) {
      await page.click('#drawer [data-action="new-deliverable"]');
      await page.fill('#f-name', name); await page.fill('#f-perMonth', n);
      await page.click('#modal-form button[type="submit"]');
      await page.waitForSelector(`#drawer [data-testid="deliverable"]:has-text("${name}")`);
    }
    const blog = page.locator('#drawer [data-testid="deliverable"]', { hasText: 'Blog articles' });
    await blog.locator('[data-step="1"]').click();
    await blog.locator('[data-step="1"]').click();
    await blog.locator('[data-step="-1"]').click();
    await page.waitForFunction(() => document.querySelector('#drawer [data-testid="production-total"]').textContent === '1/12');
    const d1 = await db();
    const sofia = d1.contacts.find(c => c.name === 'Sofía Hernández');
    assert.strictEqual(sofia.type, 'client');
    assert.strictEqual(sofia.deliverables.find(x => x.name === 'Blog articles').done[Object.keys(sofia.deliverables.find(x => x.name === 'Blog articles').done)[0]], 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/8-retainer-drawer.png` });
    await page.keyboard.press('Escape');
    await page.goto(URL + '#retainers');
    assert.strictEqual(parseMoney((await page.locator('[data-stat="mrr"] .stat-value').textContent()).replace('MXN', '')), mrr0 + 30000);
    await page.waitForSelector('[data-testid="retainers-table"] tr:has-text("Sofía Hernández")');
    // ending the retainer asks first
    await page.click('[data-testid="retainers-table"] tr:has-text("Sofía Hernández")');
    await page.click('#drawer [data-action="edit-retainer"]');
    await page.click('[data-action="modal-delete"]');
    await page.click('#confirm-ok');
    await page.waitForSelector('#drawer .retainer-empty');
    await page.keyboard.press('Escape');
  });

  await step('Deadlines: overdue deliverables show in Production due; +1 done clears them', async () => {
    // Make Valeria's SEO report due on day 1 through the form, so it is overdue whatever today is (except the 1st).
    await page.goto(URL + '#retainers');
    await page.click('[data-testid="retainers-table"] tr:has-text("Valeria")');
    const seo = page.locator('#drawer [data-testid="deliverable"]', { hasText: 'SEO report' });
    await seo.locator('[data-action="edit-deliverable"]').click();
    await page.selectOption('#f-schedule', 'deadline');
    await page.fill('#f-dueDay', '1');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('#drawer [data-testid="deliverable"]:has-text("All due by day 1")');
    const d = await db();
    const v = d.contacts.find(c => c.name.startsWith('Valeria')).deliverables.find(x => x.name === 'SEO report');
    assert.strictEqual(v.schedule, 'deadline'); assert.strictEqual(v.dueDay, 1);
    await page.keyboard.press('Escape');
    if (new Date().getDate() === 1) return;
    await page.goto(URL + '#overview');
    const row = page.locator('[data-testid="production-due"]', { hasText: 'SEO report' });
    await row.waitFor();
    assert.ok((await row.textContent()).includes('overdue'), 'shows as overdue');
    assert.ok(await page.locator('#nc-ret.hot').count(), 'nav badge turns hot when something is overdue');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/9-production-due.png` });
    await row.locator('[data-step="1"]').click();
    await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid="production-due"]')].some(e => e.textContent.includes('SEO report')));
    // the Tasks page shows the same reminders
    await page.goto(URL + '#tasks');
    await page.waitForSelector('[data-testid="production-panel"]');
    // the retainers table shows a next-deadline column
    await page.goto(URL + '#retainers');
    assert.ok(await page.locator('[data-testid="retainers-table"] th:text-is("Next deadline")').count());
  });

  await step('Cotizaciones: build from the machote, IVA and discount, PDF, sent → deal → accepted', async () => {
    await page.goto(URL + '#clients');
    await page.click('[data-testid="people-table"] tr:has-text("Valeria Torres")');
    await page.click('#drawer [data-testid="quotes-section"] [data-action="new-quote"]');
    await page.waitForSelector('[data-testid="quote-editor"]');
    const d0 = await db();
    const q0 = d0.quotes[d0.quotes.length - 1];
    assert.strictEqual(d0.contacts.find(c => c.id === q0.contactId).name, 'Valeria Torres');
    assert.ok(/^COT-\d{4}-\d{3}$/.test(q0.number));
    await page.fill('#q-title', 'Campaña de verano');
    const svc = (n) => d0.services.find(s => s.name === n).id;
    await page.selectOption('#q-add-service', svc('Video para anuncios'));
    await page.waitForSelector('[data-testid="quote-line"]:has-text("") >> nth=0');
    await page.selectOption('#q-add-service', svc('Administración de Meta Ads'));
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="quote-line"]').length === 2);
    const line = page.locator('[data-testid="quote-line"]').first();
    await line.locator('[data-f="qty"]').fill('3');
    // 3 × 6,000 + 7,000 = 25,000 + 16% IVA
    await page.waitForFunction(() => document.querySelector('[data-testid="quote-total"]').textContent === '$29,000.00');
    await page.uncheck('#q-iva');
    await page.waitForFunction(() => document.querySelector('[data-testid="quote-total"]').textContent === '$25,000.00');
    assert.ok((await page.locator('#q-preview').textContent()).includes('Precios sin IVA'));
    await page.check('#q-iva');
    await page.fill('#q-discount', '1000');
    await page.waitForFunction(() => document.querySelector('[data-testid="quote-total"]').textContent === '$27,840.00');
    assert.ok((await page.locator('#q-preview').textContent()).includes('Campaña de verano'));
    // English version: lines from the price list are translated, the edited one is kept; the client remembers it
    await page.click('[data-action="quote-lang"][data-lang="en"]');
    await page.waitForFunction(() => document.querySelector('#q-preview .qdoc-kind').textContent.startsWith('QUOTE'));
    const pv = await page.locator('#q-preview').textContent();
    assert.ok(pv.includes('Video for ads') && pv.includes('Meta Ads management') && pv.includes('Prepared for') && pv.includes('per month'), 'English document');
    assert.ok(pv.includes('Subject to the Silverback Media Agency Terms and Conditions'));
    assert.strictEqual((await db()).contacts.find(c => c.name === 'Valeria Torres').quoteLang, 'en');
    await page.click('[data-action="quote-lang"][data-lang="es"]');
    await page.waitForFunction(() => document.querySelector('#q-preview').textContent.includes('Video para anuncios'));
    // custom line
    await page.click('[data-action="quote-line-add"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="quote-line"]').length === 3);
    await page.keyboard.type('Drone');
    const last = page.locator('[data-testid="quote-line"]').last();
    await last.locator('[data-f="price"]').fill('2000');
    await page.waitForFunction(() => document.querySelector('[data-testid="quote-total"]').textContent === '$30,160.00');
    await page.waitForTimeout(450);  // saved after a short pause
    const q1 = (await db()).quotes.find(q => q.id === q0.id);
    assert.strictEqual(q1.items.length, 3); assert.strictEqual(q1.items[2].name, 'Drone'); assert.strictEqual(q1.discount, 1000); assert.strictEqual(q1.iva, true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/10-quote-editor.png`, fullPage: true });
    // add a new client without leaving the quote
    const qid = q0.id;
    await page.click('[data-action="quote-new-client"]');
    await page.fill('#f-name', 'Jessica Miller');
    await page.selectOption('#f-quoteLang', 'en');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('#q-preview .qdoc-kind').textContent.startsWith('QUOTE') && document.querySelector('#q-preview').textContent.includes('Jessica Miller'));
    const dj = await db(); const jm = dj.contacts.find(c => c.name === 'Jessica Miller');
    assert.strictEqual(dj.quotes.find(q => q.id === qid).contactId, jm.id); assert.strictEqual(jm.type, 'client');
    assert.ok(await page.locator('[data-testid="quote-editor"]').count(), 'still on the quote');
    await page.selectOption('#q-contactId', d0.contacts.find(c => c.name === 'Valeria Torres').id);
    await page.click('[data-action="quote-lang"][data-lang="es"]');
    await page.waitForFunction(() => document.querySelector('#q-preview').textContent.includes('Valeria Torres') && document.querySelector('#q-preview .qdoc-kind').textContent.startsWith('COTIZ'));
    // PDF
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="quote-pdf"]')]);
    assert.ok(download.suggestedFilename().startsWith(q0.number) && download.suggestedFilename().endsWith('.pdf'));
    const pdfPath = await download.path();
    assert.strictEqual(fs.readFileSync(pdfPath).subarray(0, 5).toString(), '%PDF-');
    if (SHOTS) fs.copyFileSync(pdfPath, `${SHOTS}/quote.pdf`);
    // sent -> nav count, add as deal, accepted -> deal won
    const sent0 = Number(await page.locator('#nc-quotes').textContent() || 0);
    await page.selectOption('#q-status', 'sent');
    await page.waitForFunction((n) => Number(document.querySelector('#nc-quotes').textContent) === n + 1, sent0);
    await page.click('[data-action="quote-deal"]');
    await page.waitForSelector('.q-grid [data-action="open-contact"]:has-text("Proposal deal")');
    let d1 = await db(); let q2 = d1.quotes.find(q => q.id === q0.id); let deal = d1.deals.find(x => x.id === q2.dealId);
    assert.strictEqual(deal.value, 26000);  // pipeline value is before IVA assert.strictEqual(deal.stage, 'proposal');
    await page.selectOption('#q-status', 'accepted');
    await page.waitForFunction((id) => window.SilverbackCRM.db.deals.find(x => x.id === id).stage === 'won', deal.id);
    // list, filter and reload
    await page.click('[data-action="close-quote"]');
    await page.click('[data-action="quote-status-filter"][data-status="accepted"]');
    await page.waitForSelector(`[data-testid="quotes-table"] tr:has-text("${q0.number}")`);
    await page.reload();
    await page.goto(URL + '#quotes');
    await page.waitForSelector(`[data-testid="quotes-table"] tr:has-text("${q0.number}")`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/11-quotes.png` });
    // machote: edit a price; business details
    await page.click('[data-action="quotes-tab"][data-tab="prices"]');
    await page.click('[data-testid="price-table"] tr:has-text("Video comercial")');
    await page.fill('#f-price', '30000');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('[data-testid="price-table"] tr:has-text("Video comercial"):has-text("$30,000")');
    await page.click('[data-action="quotes-tab"][data-tab="business"]');
    await page.click('[data-action="edit-business"]');
    await page.fill('#f-rfc', 'SIL240101AB1');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('[data-testid="business-panel"]:has-text("SIL240101AB1")');
    // the RFC shows on cotizaciones; duplicate + delete
    await page.click('[data-action="quotes-tab"][data-tab="list"]');
    await page.click(`[data-testid="quotes-table"] tr:has-text("${q0.number}")`);
    assert.ok((await page.locator('#q-preview').textContent()).includes('RFC SIL240101AB1'));
    await page.click('[data-action="quote-duplicate"]');
    await page.waitForFunction((n) => { const t = document.querySelector('.q-num')?.textContent; return t && t !== n; }, q0.number);
    const copyNum = await page.locator('.q-num').textContent();
    await page.click('[data-action="quote-delete"]');
    await page.click('#confirm-ok');
    await page.waitForSelector('[data-testid="quotes-table"]');
    assert.ok(!(await db()).quotes.some(q => q.number === copyNum));
  });

  await step('Monthly packages: edit a package, quote it, start a monthly retainer from it', async () => {
    await page.goto(URL + '#quotes');
    await page.click('[data-action="quotes-tab"][data-tab="prices"]');
    for (const n of ['Starter package', 'Growth package', 'Pro package', 'Elite package']) await page.waitForSelector(`[data-testid="package-table"] tr:has-text("${n}")`);
    const d0 = await db();
    const reel = d0.services.find(x => x.name === 'Reel / video corto');
    const pro = d0.services.find(x => x.nameEn === 'Pro package');
    await page.click('[data-testid="package-table"] tr:has-text("Pro package")');
    await page.fill(`#f-inc_${reel.id}`, '10');
    await page.click('#modal-form button[type="submit"]');
    await page.waitForSelector('[data-testid="package-table"] tr:has-text("10 × Reel / short video")');
    // quote it for Mariana (Spanish by default)
    await page.goto(URL + '#clients');
    await page.click('[data-testid="people-table"] tr:has-text("Mariana Ortega")');
    await page.click('#drawer [data-testid="quotes-section"] [data-action="new-quote"]');
    await page.waitForSelector('[data-testid="quote-editor"]');
    await page.selectOption('#q-add-service', pro.id);
    await page.waitForFunction(() => document.querySelector('#q-preview').textContent.includes('Incluye al mes: 10 × Reel / video corto, 1 × Administración de Meta Ads'));
    assert.ok((await page.locator('#q-preview').textContent()).includes('Paquete Pro'));
    await page.waitForFunction(() => document.querySelector('[data-testid="quote-total"]').textContent === '$27,840.00');  // 24,000 + IVA
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/12-package-quote.png` });
    // start the retainer (Mariana already has one, so it asks first)
    await page.click('[data-action="quote-retainer"]');
    await page.click('#confirm-ok');
    await page.waitForSelector('.q-grid [data-action="open-contact"]:has-text("Retainer active")');
    const m = (await db()).contacts.find(c => c.name === 'Mariana Ortega');
    assert.strictEqual(m.retainer.fee, 24000);
    assert.deepStrictEqual(m.deliverables.map(x => [x.name, x.perMonth]), [['Reel / short video', 10], ['Meta Ads management', 1]]);
  });

  await step('Erase everything asks first, then empties the CRM', async () => {
    await page.click('[data-action="erase"]');
    await page.click('#confirm-ok');
    await page.goto(URL + '#overview');
    await page.waitForSelector('[data-testid="welcome"]');
    assert.strictEqual((await db()).contacts.length, 0);
  });

  await step('Online mode: sample data, edits and deletes sync to the store; remote changes appear live', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await c2.addInitScript(() => {
      const F = window.__fake = { docs: new Map(), listeners: new Map(), saves: [] };
      const meta = { fromCache: false, hasPendingWrites: false };
      F.emit = (coll) => {
        const docs = [...F.docs].filter(([p]) => p.split('/')[0] === coll)
          .map(([p, b]) => ({ id: p.split('/')[1], exists: true, data: () => b, metadata: meta }));
        (F.listeners.get(coll) || []).forEach(cb => cb({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta }));
      };
      const api = {
        collection: (c) => ({ onSnapshot: (cb) => { if (!F.listeners.has(c)) F.listeners.set(c, []); F.listeners.get(c).push(cb); setTimeout(() => F.emit(c), 30); return () => {}; } }),
        doc: (p) => ({
          set: async (b) => { await new Promise(r => setTimeout(r, 3)); F.docs.set(p, Object.freeze(JSON.parse(JSON.stringify(b)))); F.emit(p.split('/')[0]); },
          delete: async () => { await new Promise(r => setTimeout(r, 3)); F.docs.delete(p); F.emit(p.split('/')[0]); },
        }),
      };
      window.claude = { use: async (n) => n === 'db' ? api : n === 'downloads' ? { save: async (r) => { F.saves.push(r); return { status: 'saved' }; } } : null };
    });
    const p = await c2.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push('online: ' + e.message));
    p.on('dialog', d => { errors.push('online native dialog'); d.dismiss(); });
    await p.goto(URL + '#overview');
    await p.waitForSelector('[data-testid="welcome"]');
    assert.strictEqual(await p.evaluate(() => window.SilverbackCRM.mode), 'cloud');
    await p.click('[data-testid="welcome"] [data-action="load-sample"]');
    await p.waitForFunction(() => document.querySelector('#save-state').textContent.includes('saved online'));
    const counts = await p.evaluate(() => { const c = {}; for (const k of window.__fake.docs.keys()) { const n = k.split('/')[0]; c[n] = (c[n] || 0) + 1; } return c; });
    const local = await p.evaluate(() => Object.fromEntries(['companies', 'contacts', 'deals', 'activities', 'tasks', 'services', 'quotes', 'settings'].map(k => [k, window.SilverbackCRM.db[k].length])));
    assert.deepStrictEqual(counts, local, 'every record stored as its own document');
    // drag a deal -> stored stage changes
    await p.goto(URL + '#pipeline');
    await p.locator('.deal', { hasText: 'Fleet routing pilot' }).dragTo(p.locator('.col[data-stage="proposal"] .col-body'));
    await p.waitForFunction(() => [...window.__fake.docs.values()].some(b => b.title === 'Fleet routing pilot' && b.stage === 'proposal'));
    // another device adds a lead -> appears without reload
    await p.evaluate(() => { window.__fake.docs.set('contacts/remote1', Object.freeze({ id: 'remote1', name: 'Remote Rita', type: 'lead', companyId: '', createdAt: window.SilverbackCRM.today() })); window.__fake.emit('contacts'); });
    await p.goto(URL + '#leads');
    await p.waitForSelector('[data-testid="people-table"] tr:has-text("Remote Rita")');
    // delete from this device -> removed from the store
    await p.click('tr:has-text("Remote Rita")');
    await p.click('#drawer [data-action="delete-contact"]');
    await p.click('#confirm-ok');
    await p.waitForFunction(() => !window.__fake.docs.has('contacts/remote1'));
    // export uses the downloads capability
    await p.click('[data-action="export"]');
    await p.waitForFunction(() => window.__fake.saves.length === 1);
    const saved = await p.evaluate(() => window.__fake.saves[0]);
    assert.ok(saved.filename.endsWith('.json') && JSON.parse(saved.data).contacts.length > 0);
    // a cotización PDF goes through the downloads capability too
    await p.goto(URL + '#quotes');
    await p.click('[data-testid="quotes-table"] tbody tr >> nth=0');
    // typing keeps the caret even when another device's change re-renders the page
    await p.click('#q-title'); await p.keyboard.press('End'); await p.keyboard.type(' A');
    await p.evaluate(() => window.__fake.emit('contacts'));
    await p.keyboard.type('B');
    assert.ok((await p.inputValue('#q-title')).endsWith(' AB'), 'typing survived a live update');
    await p.click('[data-action="quote-pdf"]');
    await p.waitForFunction(() => window.__fake.saves.length === 2);
    const pdf = await p.evaluate(async () => { const r = window.__fake.saves[1]; return { name: r.filename, head: await r.data.slice(0, 5).text(), size: r.data.size }; });
    assert.ok(/^COT-\d{4}-\d{3} .+\.pdf$/.test(pdf.name), pdf.name);
    assert.strictEqual(pdf.head, '%PDF-'); assert.ok(pdf.size > 5000);
    await p.waitForFunction(() => [...window.__fake.docs.values()].some(b => typeof b.title === 'string' && b.title.endsWith(' AB')));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/6-online.png` });
    await c2.close();
  });

  await step('No JS errors during the whole run', async () => assert.deepStrictEqual(errors, []));

  await browser.close();
  const failed = results.filter(r => r[0] === 'FAIL');
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})();
