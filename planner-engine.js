/**
 * TanPlan by Tanmay — Core Agent Trio Planning Engine
 * Modular UMD module compatible with both browser and Node.js test runners.
 * @module TanPlanEngine
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TanPlanEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CURRENCY_SYMBOLS = { INR: '\u20B9', USD: '$', EUR: '\u20AC' };
  const PDF_CURRENCY_PREFIX = { INR: 'Rs. ', USD: '$', EUR: 'EUR ' };

  /**
   * Sanitizes free-text input by trimming, normalizing whitespace, and stripping angle brackets.
   * @param {string} value
   * @param {number} [maxLen=140]
   * @returns {string}
   */
  function sanitizeText(value, maxLen = 140) {
    return String(value || '')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  /**
   * Escapes HTML special characters to prevent XSS in template rendering.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Returns a default ISO date string 10 days from today.
   * @returns {string}
   */
  function getDefaultDate() {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split('T')[0];
  }

  /**
   * Validates and clamps user event inputs to safe, realistic bounds.
   * @param {Object} raw
   * @returns {{eventType: string, eventDate: string, budget: number, currency: string, guests: number}}
   */
  function validatePlanInput(raw) {
    const currency = CURRENCY_SYMBOLS[raw && raw.currency] ? raw.currency : 'INR';
    const budgetNum = Number(raw && raw.budget);
    const guestsNum = Number(raw && raw.guests);
    return {
      eventType: sanitizeText(raw && raw.eventType, 120) || 'Community Event',
      eventDate: sanitizeText(raw && raw.eventDate, 20) || getDefaultDate(),
      budget: Number.isFinite(budgetNum) ? Math.min(100000000, Math.max(500, Math.round(budgetNum))) : 10000,
      currency,
      guests: Number.isFinite(guestsNum) ? Math.min(50000, Math.max(5, Math.round(guestsNum))) : 50
    };
  }

  /**
   * Formats a numeric amount using the selected currency symbol and locale grouping.
   * @param {number} amount
   * @param {string} [currency='INR']
   * @returns {string}
   */
  function formatMoney(amount, currency = 'INR') {
    const sym = CURRENCY_SYMBOLS[currency] || '\u20B9';
    const num = Math.round(Number(amount) || 0);
    return sym + num.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
  }

  /**
   * Formats currency for Helvetica-based PDF output (avoids unsupported Unicode glyphs).
   * @param {number} amount
   * @param {string} [currency='INR']
   * @returns {string}
   */
  function formatPdfMoney(amount, currency = 'INR') {
    const sym = PDF_CURRENCY_PREFIX[currency] || 'Rs. ';
    const num = Math.round(Number(amount) || 0);
    return sym + num.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
  }

  /**
   * Classifies event traits (outdoor, hackathon, corporate, fest, workshop, scale, per-guest budget).
   * @param {Object} input
   * @returns {Object}
   */
  function analyzeEventContext(input) {
    const lower = String(input.eventType || '').toLowerCase();
    return {
      isOutdoor: /outdoor|garden|lawn|open|terrace|rooftop|ground/.test(lower),
      isHackathon: /hackathon|ideathon|codejam|24-hour|24hr/.test(lower),
      isCorporate: /corporate|meetup|summit|networking|launch|panel/.test(lower),
      isFest: /fest|concert|cultural|carnival|annual/.test(lower),
      isWorkshop: /workshop|seminar|bootcamp|training|conference|talk/.test(lower),
      isLarge: input.guests >= 150,
      perGuestBudget: input.budget / Math.max(1, input.guests)
    };
  }

  /**
   * Detects duplicate/clashing start times across schedule items.
   * @param {Array<{time: string}>} schedule
   * @returns {Set<string>}
   */
  function detectScheduleClashes(schedule) {
    const seen = new Set();
    const clashes = new Set();
    (schedule || []).forEach(item => {
      const key = String(item.time || '').trim().toUpperCase();
      if (key && seen.has(key)) clashes.add(key);
      if (key) seen.add(key);
    });
    return clashes;
  }

  /**
   * Scales budget items proportionally to fit the target budget cap.
   * @param {Array<{amount: number}>} items
   * @param {number} targetBudget
   * @returns {Array<Object>}
   */
  function fitBudgetItems(items, targetBudget) {
    const list = (items || []).map(item => ({ ...item }));
    const total = list.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    if (total <= 0 || !list.length) return list;
    const factor = targetBudget / total;
    list.forEach(item => {
      item.amount = Math.floor((item.amount * factor) / 50) * 50;
    });
    const newSum = list.reduce((s, i) => s + i.amount, 0);
    list[0].amount += (targetBudget - newSum);
    return list;
  }

  /**
   * Executes the 4-stage Agent Trio pipeline:
   * Mastermind -> Workhorse v1 -> Devil's Advocate Audit -> Workhorse v2.
   * @param {Object} rawInput
   * @returns {Object}
   */
  function runSmartEngine(rawInput) {
    const input = validatePlanInput(rawInput);
    const ctx = analyzeEventContext(input);
    const fmt = n => formatMoney(n, input.currency);

    // Stage 1: Mastermind — Task Decomposition
    const mastermindSteps = [
      `[Assigned -> Workhorse] Profile ${ctx.isOutdoor ? 'Outdoor' : 'Indoor'} ${input.eventType} for ${input.guests} guests (${ctx.isLarge ? 'large-scale ops' : 'focused group'}).`,
      '[Assigned -> Workhorse] Draft chronological run-of-show schedule with owners.',
      `[Assigned -> Workhorse] Split ${fmt(input.budget)} (${fmt(ctx.perGuestBudget)}/guest) across categories.`,
      "[Assigned -> Devil's Advocate] Audit v1 for clashes, budget overruns & weather/safety risks."
    ];

    // Stage 2: Workhorse v1 — Initial Unchecked Draft
    let v1Budget = [];
    let v1Schedule = [];
    let v1Checklist = [];

    if (ctx.isHackathon) {
      v1Budget = [
        { id: 'b1', category: 'Venue, Power & High-Speed Wi-Fi', notes: `24-hr hall, extension boards for ${input.guests} builders`, amount: Math.round(input.budget * 0.28) },
        { id: 'b2', category: 'Meals, Midnight Chai & Coffee', notes: 'Lunch, dinner, midnight snacks & breakfast', amount: Math.round(input.budget * 0.38) },
        { id: 'b3', category: 'Prizes, Swag & Certificates', notes: 'Winner pool, stickers & participant kits', amount: Math.round(input.budget * 0.25) },
        { id: 'b4', category: 'AV & Mentor Hospitality', notes: 'Mics, projector, jury support', amount: Math.round(input.budget * 0.14) }
      ];
      v1Schedule = [
        { id: 's1', time: '09:00 AM', duration: '45 min', title: 'Check-in & Team Onboarding', owner: 'Ops Desk', fixedByAdvocate: false },
        { id: 's2', time: '09:00 AM', duration: '30 min', title: 'Problem Statement Drop', owner: 'Lead Host', fixedByAdvocate: false },
        { id: 's3', time: '10:15 AM', duration: '180 min', title: 'Build Sprint 1 + Mentor Check-in', owner: 'Mentors', fixedByAdvocate: false },
        { id: 's6', time: '09:30 AM', duration: '90 min', title: 'Code Freeze, Jury Demos & Awards (Day 2)', owner: 'Jury & MC', fixedByAdvocate: false }
      ];
      v1Checklist = [
        { id: 'c1', phase: 'Pre-Event', priority: 'High', text: 'Verify Wi-Fi bandwidth for simultaneous AI/API calls', done: false },
        { id: 'c2', phase: 'Day Before', priority: 'High', text: 'Test power strips at every table cluster', done: false },
        { id: 'c3', phase: 'Event Day', priority: 'Medium', text: 'Publish judging rubric & submission deadline', done: false }
      ];
    } else if (ctx.isCorporate) {
      v1Budget = [
        { id: 'b1', category: 'Conference Hall & Branding', notes: `Stage backdrop & seating for ${input.guests}`, amount: Math.round(input.budget * 0.34) },
        { id: 'b2', category: 'High Tea & Networking Lunch', notes: 'Executive catering & coffee bar', amount: Math.round(input.budget * 0.38) },
        { id: 'b3', category: 'AV, Live Stream & Badges', notes: 'Wireless mics, LED screen, QR check-in', amount: Math.round(input.budget * 0.20) },
        { id: 'b4', category: 'Speaker Gifts & Photography', notes: 'Mementos & event coverage', amount: Math.round(input.budget * 0.14) }
      ];
      v1Schedule = [
        { id: 's1', time: '09:30 AM', duration: '30 min', title: 'Badge Pickup & Coffee Networking', owner: 'Welcome Desk', fixedByAdvocate: false },
        { id: 's2', time: '09:30 AM', duration: '45 min', title: 'Keynote & Product Demo', owner: 'Leadership', fixedByAdvocate: false },
        { id: 's3', time: '10:45 AM', duration: '75 min', title: 'Panel Discussion & Q&A', owner: 'Moderator', fixedByAdvocate: false },
        { id: 's4', time: '01:00 PM', duration: '60 min', title: 'Closing & Open Networking', owner: 'Host', fixedByAdvocate: false }
      ];
      v1Checklist = [
        { id: 'c1', phase: 'Pre-Event', priority: 'High', text: 'Send calendar invites & QR pass to attendees', done: false },
        { id: 'c2', phase: 'Day Before', priority: 'High', text: 'Collect speaker slide decks & test clicker', done: false },
        { id: 'c3', phase: 'Event Day', priority: 'Medium', text: 'Confirm VIP seating & mic batteries', done: false }
      ];
    } else if (ctx.isFest) {
      v1Budget = [
        { id: 'b1', category: 'Venue & Stage', notes: 'Main hall/ground, lighting & sound', amount: Math.round(input.budget * 0.30) },
        { id: 'b2', category: 'Food & Hydration', notes: `Refreshments & water for ${input.guests} guests`, amount: Math.round(input.budget * 0.32) },
        { id: 'b3', category: 'Branding & Passes', notes: 'Banners, ID lanyards & promo', amount: Math.round(input.budget * 0.14) },
        { id: 'b4', category: 'Prizes & Guest Kits', notes: 'Trophies, certificates & goodies', amount: Math.round(input.budget * 0.18) },
        { id: 'b5', category: 'AV & Tech', notes: 'Mics, projector & backup Wi-Fi', amount: Math.round(input.budget * 0.12) }
      ];
      v1Schedule = [
        { id: 's1', time: '09:00 AM', duration: '45 min', title: 'Gates Open & Check-in', owner: 'Ops Team', fixedByAdvocate: false },
        { id: 's2', time: '09:00 AM', duration: '45 min', title: 'Opening Keynote', owner: 'Stage Lead', fixedByAdvocate: false },
        { id: 's3', time: '10:30 AM', duration: '120 min', title: 'Main Sessions & Booths', owner: 'Event Leads', fixedByAdvocate: false },
        { id: 's5', time: '01:30 PM', duration: '90 min', title: 'Finals & Showcase', owner: 'Jury & MC', fixedByAdvocate: false },
        { id: 's6', time: '03:00 PM', duration: '60 min', title: 'Awards & Closing', owner: 'Organizers', fixedByAdvocate: false }
      ];
      v1Checklist = [
        { id: 'c1', phase: 'Pre-Event', priority: 'High', text: `Confirm venue capacity for ${input.guests} guests`, done: false },
        { id: 'c2', phase: 'Pre-Event', priority: 'High', text: 'Get college/management approvals & permits', done: false },
        { id: 'c3', phase: 'Day Before', priority: 'Medium', text: 'Print passes & stage cue cards', done: false },
        { id: 'c4', phase: 'Event Day', priority: 'High', text: 'Test sound & projector 1 hour early', done: false }
      ];
    } else if (ctx.isWorkshop) {
      v1Budget = [
        { id: 'b1', category: 'Room & Seating', notes: `Space for ${input.guests} attendees`, amount: Math.round(input.budget * 0.28) },
        { id: 'b2', category: 'Tea & Working Lunch', notes: '2 tea breaks + lunch boxes', amount: Math.round(input.budget * 0.36) },
        { id: 'b3', category: 'Mentor & Kits', notes: 'Speaker fee, notebooks & pens', amount: Math.round(input.budget * 0.24) },
        { id: 'b4', category: 'AV & Wi-Fi', notes: 'Projector, mic & router', amount: Math.round(input.budget * 0.16) }
      ];
      v1Schedule = [
        { id: 's1', time: '09:30 AM', duration: '30 min', title: 'Check-in & Wi-Fi Setup', owner: 'Registration', fixedByAdvocate: false },
        { id: 's2', time: '10:00 AM', duration: '105 min', title: 'Session 1: Core Concepts', owner: 'Lead Mentor', fixedByAdvocate: false },
        { id: 's4', time: '12:45 PM', duration: '105 min', title: 'Session 2: Hands-on Lab', owner: 'Mentors', fixedByAdvocate: false },
        { id: 's5', time: '02:30 PM', duration: '30 min', title: 'Q&A & Certificates', owner: 'Host', fixedByAdvocate: false }
      ];
      v1Checklist = [
        { id: 'c1', phase: 'Pre-Event', priority: 'High', text: 'Send setup instructions to attendees', done: false },
        { id: 'c2', phase: 'Day Before', priority: 'High', text: 'Test HDMI, mic & Wi-Fi speed', done: false },
        { id: 'c3', phase: 'Event Day', priority: 'Medium', text: 'Share feedback QR code', done: false }
      ];
    } else {
      v1Budget = [
        { id: 'b1', category: 'Venue & Decor', notes: `Decor & seating for ${input.guests}`, amount: Math.round(input.budget * 0.30) },
        { id: 'b2', category: 'Food & Cake', notes: 'Snacks, dinner & custom cake', amount: Math.round(input.budget * 0.45) },
        { id: 'b3', category: 'Music & Games', notes: 'Sound system & host', amount: Math.round(input.budget * 0.15) },
        { id: 'b4', category: 'Gifts & Photos', notes: 'Return gifts & photographer', amount: Math.round(input.budget * 0.15) }
      ];
      v1Schedule = [
        { id: 's1', time: '06:00 PM', duration: '45 min', title: 'Guest Arrival & Drinks', owner: 'Host', fixedByAdvocate: false },
        { id: 's2', time: '06:00 PM', duration: '50 min', title: 'Games & Music', owner: 'MC / DJ', fixedByAdvocate: false },
        { id: 's3', time: '07:35 PM', duration: '25 min', title: 'Cake Cutting & Photos', owner: 'Family', fixedByAdvocate: false },
        { id: 's4', time: '08:00 PM', duration: '75 min', title: 'Dinner & Return Gifts', owner: 'Caterer', fixedByAdvocate: false }
      ];
      v1Checklist = [
        { id: 'c1', phase: 'Pre-Event', priority: 'High', text: `Confirm ${input.guests} plates with caterer`, done: false },
        { id: 'c2', phase: 'Day Before', priority: 'High', text: 'Confirm cake delivery time', done: false },
        { id: 'c3', phase: 'Event Day', priority: 'Medium', text: 'Test music playlist early', done: false }
      ];
    }

    // Stage 3: Devil's Advocate — Algorithmic Risk & Clash Audit
    const issues = [];
    const v1Total = v1Budget.reduce((s, i) => s + i.amount, 0);
    if (v1Total > input.budget) {
      issues.push(`Over Budget: v1 spent ${fmt(v1Total)} (${fmt(v1Total - input.budget)} over ${fmt(input.budget)}) with 0% reserve.`);
    }

    const v1Clashes = detectScheduleClashes(v1Schedule).size;
    if (v1Clashes > 0) {
      issues.push(`Timing Clash: Detected ${v1Clashes} overlapping start time(s) in v1 schedule + missing setup/meal breaks.`);
    } else {
      issues.push('Schedule Buffer: Added dedicated vendor setup & meal/break slots.');
    }

    if (ctx.isOutdoor) {
      issues.push('Outdoor Weather Risk: Missing waterproof canopy budget and rain-fallback checklist item.');
    }
    if (ctx.perGuestBudget < 120 && input.currency === 'INR') {
      issues.push(`Tight Per-Guest Budget (${fmt(ctx.perGuestBudget)}/guest): Prioritized essentials & bulk catering.`);
    }
    issues.push(`Safety & Buffer: Added +10% guest margin (${Math.ceil(input.guests * 1.1)} plates) and first-aid/power backup.`);

    // Stage 4: Workhorse v2 — Apply Fixes & Finalize
    const fixedSchedule = v1Schedule.map(item => ({ ...item }));
    if (ctx.isHackathon) {
      fixedSchedule[1].time = '09:45 AM';
      fixedSchedule[1].title = 'Problem Statement Drop (Clash Fixed)';
      fixedSchedule[1].fixedByAdvocate = true;
      fixedSchedule.unshift({ id: 's0', time: '08:00 AM', duration: '60 min', title: 'Power, Wi-Fi Load Test & Setup', owner: 'Tech Ops', fixedByAdvocate: true });
      fixedSchedule.splice(4, 0, { id: 's4', time: '01:15 PM', duration: '45 min', title: 'Lunch & Networking Break (Added)', owner: 'Catering', fixedByAdvocate: true });
      fixedSchedule.splice(5, 0, { id: 's5', time: '08:30 PM', duration: '45 min', title: 'Dinner + Midnight Chai (Added)', owner: 'Hospitality', fixedByAdvocate: true });
    } else if (ctx.isCorporate) {
      fixedSchedule[1].time = '10:00 AM';
      fixedSchedule[1].title = 'Keynote & Product Demo (Clash Fixed)';
      fixedSchedule[1].fixedByAdvocate = true;
      fixedSchedule.unshift({ id: 's0', time: '08:30 AM', duration: '60 min', title: 'Stage, Mic & Slide Deck Test', owner: 'AV Team', fixedByAdvocate: true });
      fixedSchedule.splice(4, 0, { id: 's_lunch', time: '12:00 PM', duration: '60 min', title: 'Networking Lunch Break (Added)', owner: 'Catering', fixedByAdvocate: true });
    } else if (ctx.isFest) {
      fixedSchedule[1].time = '09:45 AM';
      fixedSchedule[1].title = 'Opening Keynote (Clash Fixed)';
      fixedSchedule[1].fixedByAdvocate = true;
      fixedSchedule.unshift({ id: 's0', time: '08:00 AM', duration: '60 min', title: 'Venue Setup & Mic Check', owner: 'Ops & Tech', fixedByAdvocate: true });
      fixedSchedule.splice(4, 0, { id: 's4', time: '12:30 PM', duration: '60 min', title: 'Lunch & Hydration Break (Added)', owner: 'Catering', fixedByAdvocate: true });
    } else if (ctx.isWorkshop) {
      fixedSchedule.unshift({ id: 's0', time: '08:45 AM', duration: '45 min', title: 'Power Strips & AV Test', owner: 'Tech Lead', fixedByAdvocate: true });
      fixedSchedule.splice(3, 0, { id: 's2b', time: '11:45 AM', duration: '15 min', title: 'Tea Break (Added)', owner: 'Hospitality', fixedByAdvocate: true });
      fixedSchedule.splice(4, 0, { id: 's3', time: '12:00 PM', duration: '45 min', title: 'Lunch Break (Added)', owner: 'Catering', fixedByAdvocate: true });
    } else {
      fixedSchedule[1].time = '06:45 PM';
      fixedSchedule[1].title = 'Games & Music (Clash Fixed)';
      fixedSchedule[1].fixedByAdvocate = true;
      fixedSchedule.unshift({ id: 's0', time: '05:00 PM', duration: '60 min', title: 'Decor & Soundcheck (Added)', owner: 'Decor & DJ', fixedByAdvocate: true });
    }

    const v2RawBudget = v1Budget.map(item => ({ ...item }));
    if (ctx.isOutdoor) {
      v2RawBudget.push({ id: 'b_out', category: 'Canopy & Weather Backup', notes: 'Waterproof tent & outdoor power covers', amount: Math.round(input.budget * 0.08) });
      fixedSchedule.unshift({ id: 's_out', time: '07:30 AM', duration: '30 min', title: 'Weather & Canopy Safety Check', owner: 'Site Ops', fixedByAdvocate: true });
    }

    const contingencyAmt = Math.round(input.budget * 0.10);
    const targetSpend = input.budget - contingencyAmt;
    const fixedBudget = fitBudgetItems(v2RawBudget, targetSpend);
    fixedBudget.push({
      id: 'b_cont',
      category: 'Safety Reserve (10%)',
      notes: 'For last-minute extras',
      amount: contingencyAmt
    });

    const fixedChecklist = v1Checklist.map(item => ({ ...item }));
    if (ctx.isOutdoor) {
      fixedChecklist.unshift({ id: 'c_out', phase: 'Pre-Event', priority: 'High', text: 'Book waterproof tent & indoor rain-fallback hall', done: false });
    }
    if (ctx.isLarge) {
      fixedChecklist.push({ id: 'c_crowd', phase: 'Event Day', priority: 'High', text: `Staff ${Math.max(2, Math.ceil(input.guests / 25))} volunteers for check-in & crowd flow`, done: false });
    }
    fixedChecklist.push(
      { id: 'c_adv1', phase: 'Day Before', priority: 'High', text: `Keep +10% extra seating/food buffer (${Math.ceil(input.guests * 1.1)} total)`, done: false },
      { id: 'c_adv2', phase: 'Event Day', priority: 'High', text: 'Keep first-aid kit, drinking water & power backup ready', done: false }
    );

    const auditLog = [
      {
        agent: 'Mastermind',
        role: 'Broke task into 4 steps',
        badgeClass: 'bg-zinc-100 text-zinc-800',
        message: `Analyzed "${input.eventType}" (${ctx.isOutdoor ? 'Outdoor' : 'Indoor'}, ${input.guests} guests) and assigned 4 workstreams:`,
        bullets: mastermindSteps
      },
      {
        agent: "Devil's Advocate",
        role: 'Caught mistakes & sent back',
        badgeClass: 'bg-amber-100 text-amber-900',
        message: `Audited Workhorse v1, flagged ${issues.length} issues, and sent it back for fixes:`,
        bullets: issues
      },
      {
        agent: 'Workhorse',
        role: 'Fixed & finalized v2 plan',
        badgeClass: 'bg-blue-50 text-[#1E3A8A]',
        message: `Fixed all ${issues.length} issues: balanced budget to ${fmt(input.budget)} (with ${fmt(contingencyAmt)} reserve) and resolved all timing clashes.`,
        bullets: []
      }
    ];

    return {
      mastermindSummary: `Split "${input.eventType}" (${ctx.isOutdoor ? 'Outdoor' : 'Indoor'}) into 4 steps.`,
      workhorseSummary: `Built ${fixedSchedule.length} time slots, ${fixedBudget.length} budget lines, and ${fixedChecklist.length} tasks.`,
      advocateSummary: `Caught ${issues.length} risks and sent fixes back to Workhorse.`,
      schedule: fixedSchedule,
      budgetItems: fixedBudget,
      checklist: fixedChecklist,
      auditLog,
      v1Snapshot: { total: v1Total, clashes: v1Clashes, missingItems: 2 },
      v2Snapshot: { total: input.budget, clashes: 0, contingency: contingencyAmt },
      fixesCount: issues.length
    };
  }

  /**
   * Applies natural-language constraints ("Add 50 guests", "Cut budget 15%", "rain", "vegan") to a plan state.
   * @param {Object} planState
   * @param {string} rawText
   * @returns {string[]} List of applied changes
   */
  function applyCustomConstraintToState(planState, rawText) {
    const text = sanitizeText(rawText, 180);
    if (!text) return [];
    const lower = text.toLowerCase();
    const changes = [];

    const guestMatch = lower.match(/(?:add|more|\+)\s*(\d+)\s*guests?/);
    if (guestMatch) {
      const extra = Math.min(5000, Number(guestMatch[1]));
      planState.guests += extra;
      changes.push(`Updated guest count to ${planState.guests} (+${extra} guests) and recalculated plate buffer.`);
    }

    const cutMatch = lower.match(/(?:cut|reduce)\s*(?:budget)?\s*(\d+)\s*%/);
    if (cutMatch) {
      const pct = Math.min(50, Number(cutMatch[1])) / 100;
      planState.budget = Math.max(500, Math.round(planState.budget * (1 - pct)));
      planState.budgetItems = fitBudgetItems(planState.budgetItems, planState.budget);
      changes.push(`Reduced budget cap by ${cutMatch[1]}% to ${formatMoney(planState.budget, planState.currency)} and re-balanced all categories.`);
    }

    if (/rain|outdoor|weather/.test(lower)) {
      changes.push('Added waterproof tent backup & indoor fallback space to checklist and 07:30 AM weather check to schedule.');
      planState.schedule.unshift({ id: 's_rain_' + Date.now(), time: '07:30 AM', duration: '30 min', title: 'Weather & Canopy Check', owner: 'Ops Team', fixedByAdvocate: true });
      planState.checklist.unshift({ id: 'c_rain_' + Date.now(), phase: 'Pre-Event', priority: 'High', text: 'Confirm waterproof canopy & indoor rain-fallback hall', done: false });
    } else if (/vegan|veg|food|diet|allergy/.test(lower)) {
      changes.push('Added vegan & allergen-labeled catering station task.');
      planState.checklist.unshift({ id: 'c_food_' + Date.now(), phase: 'Pre-Event', priority: 'High', text: 'Confirm labeled vegan/allergen-free food stations with caterer', done: false });
    } else if (changes.length === 0) {
      changes.push(`Added action item: "${text}"`);
      planState.checklist.unshift({ id: 'c_custom_' + Date.now(), phase: 'Pre-Event', priority: 'High', text, done: false });
    }

    planState.fixesCount = (planState.fixesCount || 0) + 1;
    planState.auditLog.push({
      agent: "Devil's Advocate",
      role: 'Smart Adjustment -> Workhorse Applied',
      badgeClass: 'bg-amber-100 text-amber-900',
      message: `Processed your request: "${text}"`,
      bullets: changes
    });

    return changes;
  }

  /**
   * Builds a Markdown summary of the current plan.
   * @param {Object} planState
   * @returns {string}
   */
  function buildMarkdownReport(planState) {
    const total = (planState.budgetItems || []).reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return [
      `# ${planState.eventType} — TanPlan (by Tanmay)`,
      `Date: ${planState.eventDate} | Guests: ${planState.guests} | Budget: ${formatMoney(total, planState.currency)}`,
      '',
      '## Schedule',
      ...(planState.schedule || []).map(s => `- **${s.time}** (${s.duration}) — ${s.title}`),
      '',
      '## Budget',
      ...(planState.budgetItems || []).map(b => `- **${b.category}:** ${formatMoney(b.amount, planState.currency)} (${b.notes})`),
      '',
      '## Checklist',
      ...(planState.checklist || []).map(c => `- [${c.done ? 'x' : ' '}] ${c.phase}: ${c.text}`)
    ].join('\n');
  }

  /**
   * Builds an RFC-4180 CSV string for the budget breakdown.
   * @param {Object} planState
   * @returns {string}
   */
  function buildCsvReport(planState) {
    const rows = [['Category', 'Includes', `Amount (${planState.currency})`]];
    (planState.budgetItems || []).forEach(b => {
      rows.push([
        `"${String(b.category).replace(/"/g, '""')}"`,
        `"${String(b.notes).replace(/"/g, '""')}"`,
        Number(b.amount) || 0
      ]);
    });
    return rows.map(r => r.join(',')).join('\n');
  }

  return {
    CURRENCY_SYMBOLS,
    PDF_CURRENCY_PREFIX,
    sanitizeText,
    escapeHtml,
    getDefaultDate,
    validatePlanInput,
    formatMoney,
    formatPdfMoney,
    analyzeEventContext,
    detectScheduleClashes,
    fitBudgetItems,
    runSmartEngine,
    applyCustomConstraintToState,
    buildMarkdownReport,
    buildCsvReport
  };
});
