# TanPlan by Tanmay — The Agent Trio (AI Event Planner)

Built for the **PromptWars x Syntax Squad** Hackathon (9 December 2026).

**TanPlan** is an accessible, modular AI Event Planner where three specialized agents collaborate in a genuine 4-stage pipeline to turn **event type, date, budget, and guest count** into a practical, audited **run-of-show schedule, budget split, and phase-filtered checklist**.

## Architecture

```text
tanplan-agent-trio/
├── index.html           # Semantic HTML5 + WCAG 2.1 AA ARIA + Content Security Policy
├── styles.css           # Editorial cream/navy/saffron theme + :focus-visible rules
├── planner-engine.js    # Modular UMD Agent Trio engine (browser + Node.js)
├── app.js               # Browser UI controller, Chart.js, jsPDF export, Gemini Live
├── tests/
│   └── planner.test.js  # Zero-dependency Node.js unit & integration test suite
├── package.json         # Test runner metadata (npm test)
├── PROMPTS.md           # Exact system prompts for Mastermind, Workhorse, Devil's Advocate
└── SECURITY.md          # Client-side security, CSP, and XSS mitigation policy
```

## How the Agent Trio Works

1. **Mastermind** — Decomposes the event request into 4 structured workstreams (timeline, budget allocation, risk audit, logistics) and assigns them.
2. **Workhorse (v1 Draft)** — Generates the initial run-of-show schedule, category budget split, and task checklist.
3. **Devil's Advocate (Audit & Risk Check)** — Algorithmically inspects the draft for real risks:
   - Budget overruns and tight per-guest budgets
   - Clashing/duplicate start times and missing setup buffers
   - Outdoor weather & canopy safety risks
   - +10% Smart Guest Buffer & crew-sizing recommendations
4. **Workhorse (v2 Revised)** — Applies every fix, reserves a 10% safety contingency, logs a **Before vs. After Audit** diff, and supports natural-language **Send Back & Fix** revisions.

## Key Features

- **5 Presets:** Outdoor Fest, Workshop, Corporate, Birthday, Hackathon.
- **Interactive Schedule, Budget & Checklist:** Add/remove slots, edit budget lines with live Chart.js doughnut visualization, **Fit to Budget** auto-balancer, and phase-filtered checklist (`All`, `Pre-Event`, `Day Before`, `Event Day`).
- **Demo Mistake Catch & Re-Check:** Intentionally inject a schedule clash + budget overrun to watch Devil's Advocate catch and repair it live.
- **Export PDF / Print Modal:** Direct A4 `.pdf` download via `jsPDF`, Printable HTML download, Markdown export, CSV budget export, and Copy Plan.
- **Dual Mode (Offline Smart Engine + Google Gemini 2.5 Flash):** Works 100% offline out-of-the-box, with optional live **Google Gemini API** reasoning via the Settings modal.

## Run Locally & Run Tests

```bash
# Run automated unit & integration tests (Node.js 18+)
npm test

# Serve locally
python3 -m http.server 8000
```

## Problem Statement Alignment

| Requirement | TanPlan Implementation |
| --- | --- |
| Inputs: Event type, date, budget, guests | Validated form (`index.html`) + 5 instant presets + INR/USD/EUR support |
| Mastermind: breaks task & assigns steps | Stage 1 decomposes into 4 tracks tagged `[Assigned -> Workhorse]` / `[Assigned -> Devil's Advocate]` |
| Workhorse: completes each step | Stage 2 generates chronological schedule, itemized budget split, and phase-tagged checklist |
| Devil's Advocate: checks risks & sends back | Stage 3 audits budget overruns, clashing times, outdoor weather, and per-guest limits; Stage 4 applies fixes |
| Practical, checked & ready-to-use plan | Live Before-vs-After diff, natural-language `Send Back & Fix`, `npm test` (16 tests), A4 PDF/HTML/CSV/MD export |

## Google Services Integration

- **Google Gemini API (`gemini-2.5-flash`):** Optional live LLM mode in `app.js` using structured JSON output (`responseMimeType: 'application/json'`).
- **Google Fonts (`Fraunces` & `DM Sans`):** Editorial typography loaded via `fonts.googleapis.com`.
- **Google Antigravity:** Built and packaged for single-branch GitHub + Vercel deployment.
