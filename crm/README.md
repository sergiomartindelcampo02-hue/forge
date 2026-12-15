# Silverback CRM

![Silverback](assets/emblem.png)

The Silverback CRM, styled in the brand colours: black `#050505` and gold `#F6BA1B`.

A local, single-user CRM that runs entirely in your browser. No server, no account, no build step.
All data is saved on your computer (browser `localStorage`). Amounts are in **MXN**.

## Online version

Published at https://claude.ai/artifact/GDLD6nDWoJS6k7CrnE1EAd (private to the owner until shared).
Online, every record is saved on Claude's servers and syncs live across devices; teammates invited
as Contributor or Editor share the same data. Viewers can't read the data.

## Run it locally

Double-click `index.html`. That's it.

Or serve the folder (recommended if your browser restricts local files):

```bash
cd crm
python3 -m http.server 8765
# open http://localhost:8765
```

The first launch is empty: click **Load sample data** to explore, and **Erase everything** (bottom of
the sidebar) when you're ready for real data. Locally, data is kept in that browser only. Use **Export backup** regularly. It downloads a JSON
file you can bring back with **Import backup**, on this or another computer.

> Data lives in the browser you use. Clearing that browser's site data deletes it, so keep backups.

## Brand assets

`assets/` holds the logo (`silverback-logo.jpg`), the circular emblem used in the sidebar (`emblem.png`)
and the browser-tab icon (`favicon.png`). Brand colours are set at the top of `styles.css`.

## What's inside

| Area | What it does |
| --- | --- |
| **Overview** | Top cards (total leads, open deals, pipeline value, won deals), who to follow up with today, deals closing in 2 weeks, pipeline by stage, recent activity |
| **Pipeline** | Board with New lead → Qualified → Proposal → Negotiation → Won. Drag cards between stages (or use the → button on a card). Each column shows deal count and total value. Filter by text, company, close date |
| **Leads / Clients / All contacts** | People with type, company, source, last activity, next task and open pipeline. Filter by company and source, sort, search |
| **Retainers** | Clients on a monthly retainer: fee, status, start date, billing day and scope. Each lists what you produce every month (e.g. 12 Instagram posts, 4 blog articles) with a +/− counter, so you see progress and who is behind pace. Shows monthly recurring revenue (MRR) |
| **Deadlines** | Each deliverable is either spread evenly through the month or all due by a set day. A **Production due** list (on the Overview and Tasks pages) shows what is overdue, due today or due in the next 7 days, with a "+1 done" button. The Retainers menu badge turns gold with the overdue count, and the Retainers table shows each client's next deadline |
| **Quotes** | Quotes built from your **price list** (commercial videos, videos for ads, talking-head videos, photos, posts, Meta Ads, Google Ads, personal brand…). Each quote is written in **English or Spanish** for US or Mexican clients; services have names in both languages and the CRM remembers each client's language. Change quantities and prices per quote, add custom lines and a discount, and tick the invoice (factura) box to add 16% IVA. Live preview and a branded **PDF**. Add a new client without leaving the quote. Track Draft → Sent → Accepted / Rejected, add a quote to the pipeline as a deal (value before IVA), duplicate quotes. Business details, terms and bank details (in each language) print on every quote |
| **Monthly packages** | Bundles in the price list (e.g. Starter: 4 reels a month, up to Elite: 12 reels + Meta Ads + Google Ads) with one monthly price and the saving shown. Add a package to a quote in one click; it lists what's included each month in the quote's language. When it's accepted, **Start monthly retainer** sets the client's monthly fee and deliverables so production is tracked in Retainers |
| **Companies** | Accounts with their people, open pipeline and won revenue |
| **Contact panel** | Click anyone to log calls, emails, meetings and notes, add follow-ups and deals, or convert a lead to a client |
| **Tasks** | Tasks with due dates; Open / Today / Overdue / Upcoming / Done; "Who to follow up with today" list |
| **Search** | Press `/` anywhere to search people, companies and deals |

Small automations: moving a deal to **Won** turns its lead into a client. Every stage change and
completed task is written to the contact's activity log.

## Tests

End-to-end browser tests (Playwright) cover all of the above:

```bash
python3 -m http.server 8765 &        # from crm/
npm i -D playwright && npx playwright install chromium   # once
CRM_URL=http://localhost:8765/ node tests/e2e.js
```

PDFs are made with [jsPDF](https://github.com/parallax/jsPDF) (MIT), included in `vendor/`.
