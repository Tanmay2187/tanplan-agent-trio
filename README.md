# TanPlan by Tanmay — The Agent Trio (AI Event Planner)

Built for the **PromptWars x Syntax Squad** Hackathon (9 December 2026).

**TanPlan** is an editorial, human-crafted AI Event Planner where three specialized agents collaborate in a genuine 4-stage pipeline to turn **event type, date, budget, and guest count** into a practical, audited **run-of-show schedule, budget split, and phase-filtered checklist**.

## How the Agent Trio Works

1. **Mastermind** — Decomposes the event request into structured planning steps (timeline, budget allocation, risk audit, logistics) and assigns them.
2. **Workhorse (v1 Draft)** — Builds the initial run-of-show schedule, category budget split, and task checklist.
3. **Devil's Advocate (Audit & Risk Check)** — Algorithmically inspects the draft for real risks:
   - Budget overruns and tight per-guest budgets
   - Clashing/duplicate start times and missing setup buffers
   - Outdoor weather & canopy safety risks
   - +10% Smart Guest Buffer & crew-sizing recommendations
4. **Workhorse (v2 Revised)** — Applies every fix, logs a **Before vs. After Audit** diff, and lets the user **Send Back & Fix** with natural-language instructions.

## Key Features

- **5 Ready-to-Test Presets:** Outdoor Fest, Workshop, Corporate, Birthday, Hackathon.
- **Interactive Schedule, Budget & Checklist:** Add/delete schedule slots, adjust budget lines with live Chart.js visualization, **Fit to Budget** auto-balancer, and phase-filtered checklist (`All`, `Pre-Event`, `Event Day`, `Post-Event`).
- **Demo Mistake Catch & Re-Check:** Intentionally inject a schedule clash + budget overrun to watch Devil's Advocate catch and fix it live.
- **Export PDF / Print Modal:** Direct A4 `.pdf` download via `jsPDF`, Printable HTML download, Markdown export, CSV budget export, and Copy Plan.
- **Dual Mode (Offline Smart Engine + Live Gemini API):** Works 100% offline out-of-the-box with zero API keys required, and optionally connects to Google Gemini (`gemini-2.5-flash`) via the top-right Mode toggle.

## Tech Stack

- Single-file static web app (`index.html`, < 100 KB total)
- Tailwind CSS, Chart.js, jsPDF, Lucide Icons
- Google Gemini API (`gemini-2.5-flash`) optional live mode

## Run Locally

Open `index.html` directly in any modern browser, or serve it with:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
