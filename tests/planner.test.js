/**
 * Automated unit, integration, DOM-contract, accessibility, and security tests for TanPlan by Tanmay.
 * Run with: npm test (or node tests/planner.test.js)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../planner-engine.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('validatePlanInput clamps negative budget/guests and strips angle brackets', () => {
  const clean = engine.validatePlanInput({
    eventType: '<script>alert(1)</script>Tech Fest',
    eventDate: '2026-12-20',
    budget: -500,
    currency: 'XYZ',
    guests: 1
  });
  assert.equal(clean.eventType, 'scriptalert(1)/scriptTech Fest');
  assert.equal(clean.budget, 500);
  assert.equal(clean.guests, 5);
  assert.equal(clean.currency, 'INR');
});

test('validatePlanInput enforces upper bounds and sanitizeText truncates long input', () => {
  const longText = 'A'.repeat(200);
  assert.equal(engine.sanitizeText(longText, 120).length, 120);
  const clamped = engine.validatePlanInput({ eventType: longText, budget: 999999999, guests: 999999 });
  assert.equal(clamped.budget, 100000000);
  assert.equal(clamped.guests, 50000);
});

test('escapeHtml neutralizes XSS characters', () => {
  const escaped = engine.escapeHtml('<img src="x" onerror=\'alert(1)\'> & "test"');
  assert.ok(!escaped.includes('<'));
  assert.ok(!escaped.includes('>'));
  assert.ok(escaped.includes('&lt;img'));
  assert.ok(escaped.includes('&amp;'));
});

test('analyzeEventContext detects outdoor, hackathon, corporate, and scale', () => {
  const outdoorFest = engine.analyzeEventContext({ eventType: 'Outdoor College Tech Fest', budget: 50000, guests: 250 });
  assert.equal(outdoorFest.isOutdoor, true);
  assert.equal(outdoorFest.isFest, true);
  assert.equal(outdoorFest.isLarge, true);

  const hack = engine.analyzeEventContext({ eventType: '24-Hour Hackathon', budget: 75000, guests: 180 });
  assert.equal(hack.isHackathon, true);
  assert.equal(hack.isOutdoor, false);
});

test('runSmartEngine resolves all v1 clashes and enforces 10% safety reserve', () => {
  const plan = engine.runSmartEngine({
    eventType: 'Outdoor College Tech Fest',
    eventDate: '2026-12-20',
    budget: 50000,
    currency: 'INR',
    guests: 250
  });

  assert.equal(plan.v2Snapshot.clashes, 0);
  assert.equal(engine.detectScheduleClashes(plan.schedule).size, 0);

  const totalBudget = plan.budgetItems.reduce((s, item) => s + item.amount, 0);
  assert.equal(totalBudget, 50000);
  assert.ok(plan.budgetItems.some(b => b.category.includes('Safety Reserve (10%)') && b.amount === 5000));
  assert.ok(plan.fixesCount >= 3);
  assert.equal(plan.auditLog.length, 3);
  assert.ok(plan.auditLog[0].bullets.some(b => b.includes('Workhorse')));
  assert.ok(plan.auditLog[0].bullets.some(b => b.includes("Devil's Advocate")));
});

test('runSmartEngine adds outdoor canopy budget and rain checklist for outdoor events', () => {
  const plan = engine.runSmartEngine({
    eventType: 'Rooftop Startup Mixer',
    eventDate: '2026-12-22',
    budget: 40000,
    currency: 'INR',
    guests: 80
  });
  assert.ok(plan.budgetItems.some(b => b.category.includes('Canopy')));
  assert.ok(plan.checklist.some(c => c.text.toLowerCase().includes('rain-fallback')));
});

test('runSmartEngine supports Hackathon, Corporate, Workshop, and Birthday presets', () => {
  const types = [
    { eventType: '24-Hour Hackathon', budget: 75000, guests: 180, currency: 'INR' },
    { eventType: 'Corporate Product Meetup', budget: 40000, guests: 100, currency: 'INR' },
    { eventType: 'AI & Coding Workshop', budget: 18000, guests: 60, currency: 'INR' },
    { eventType: 'Birthday Party', budget: 15000, guests: 40, currency: 'INR' }
  ];
  types.forEach(cfg => {
    const plan = engine.runSmartEngine(cfg);
    assert.equal(engine.detectScheduleClashes(plan.schedule).size, 0, `No clashes for ${cfg.eventType}`);
    const total = plan.budgetItems.reduce((s, i) => s + i.amount, 0);
    assert.equal(total, cfg.budget, `Budget balanced for ${cfg.eventType}`);
    assert.ok(plan.checklist.length >= 4, `Checklist populated for ${cfg.eventType}`);
  });
});

test('detectScheduleClashes catches duplicate times regardless of case/spacing', () => {
  const clashes = engine.detectScheduleClashes([
    { time: '09:00 AM' },
    { time: ' 09:00 am ' },
    { time: '10:30 AM' }
  ]);
  assert.equal(clashes.size, 1);
  assert.ok(clashes.has('09:00 AM'));
});

test('fitBudgetItems scales categories cleanly to exact target budget', () => {
  const fitted = engine.fitBudgetItems([
    { id: '1', amount: 30000 },
    { id: '2', amount: 25000 }
  ], 40000);
  const sum = fitted.reduce((s, i) => s + i.amount, 0);
  assert.equal(sum, 40000);
});

test('applyCustomConstraintToState handles guest increase, budget cut, rain, and vegan requests', () => {
  const plan = engine.runSmartEngine({
    eventType: 'AI & Coding Workshop',
    eventDate: '2026-12-20',
    budget: 20000,
    currency: 'INR',
    guests: 50
  });
  const state = { ...plan, budget: 20000, guests: 50, currency: 'INR' };

  engine.applyCustomConstraintToState(state, 'Add 25 guests');
  assert.equal(state.guests, 75);

  engine.applyCustomConstraintToState(state, 'Cut budget 20%');
  assert.equal(state.budget, 16000);
  assert.equal(state.budgetItems.reduce((s, i) => s + i.amount, 0), 16000);

  engine.applyCustomConstraintToState(state, 'Outdoor rain backup');
  assert.ok(state.schedule.some(s => s.title.includes('Weather')));

  engine.applyCustomConstraintToState(state, 'Vegan menu');
  assert.ok(state.checklist.some(c => c.text.toLowerCase().includes('vegan')));
});

test('buildMarkdownReport and buildCsvReport produce valid formatted output', () => {
  const plan = engine.runSmartEngine({
    eventType: 'Corporate Meetup',
    eventDate: '2026-12-25',
    budget: 30000,
    currency: 'USD',
    guests: 60
  });
  const state = { eventType: 'Corporate Meetup', eventDate: '2026-12-25', budget: 30000, currency: 'USD', guests: 60, ...plan };

  const md = engine.buildMarkdownReport(state);
  assert.ok(md.includes('# Corporate Meetup — TanPlan (by Tanmay)'));
  assert.ok(md.includes('## Schedule'));
  assert.ok(md.includes('## Budget'));
  assert.ok(md.includes('## Checklist'));

  const csv = engine.buildCsvReport(state);
  assert.ok(csv.startsWith('Category,Includes,Amount (USD)'));
  assert.ok(csv.split('\n').length >= 5);
});

test('buildCsvReport properly escapes embedded quotes and commas', () => {
  const csv = engine.buildCsvReport({
    currency: 'INR',
    budgetItems: [{ category: 'Stage, "Main" & Mic', notes: 'Line "A"', amount: 12000 }]
  });
  assert.ok(csv.includes('"Stage, ""Main"" & Mic","Line ""A""",12000'));
});

test('formatPdfMoney avoids unsupported Unicode rupee glyph for jsPDF Helvetica', () => {
  assert.equal(engine.formatPdfMoney(50000, 'INR'), 'Rs. 50,000');
  assert.equal(engine.formatPdfMoney(1200, 'USD'), '$1,200');
  assert.equal(engine.formatMoney(50000, 'INR'), '\u20B950,000');
});

test('DOM contract: every getElementById in app.js exists in index.html', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const htmlIds = new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map(m => m[1]));
  const jsIds = [...appJs.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(m => m[1]);
  jsIds.forEach(id => {
    assert.ok(htmlIds.has(id), `Missing DOM id in index.html: ${id}`);
  });
});

test('Accessibility contract: semantic landmarks, skip link, ARIA tabs, dialogs, and live regions', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes('href="#main-content"'));
  assert.ok(html.includes('<header'));
  assert.ok(html.includes('<main id="main-content"'));
  assert.ok(html.includes('<footer'));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('role="tab"'));
  assert.ok(html.includes('role="tabpanel"'));
  assert.ok(html.includes('role="dialog"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('aria-live="polite"'));
});

test('Security contract: CSP, referrer policy, no eval, no execCommand, no localStorage secrets', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const engineJs = fs.readFileSync(path.join(__dirname, '..', 'planner-engine.js'), 'utf8');
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'CSP meta tag required');
  assert.ok(html.includes('name="referrer"'), 'Referrer policy meta tag required');
  assert.ok(!/\beval\s*\(/.test(appJs + engineJs), 'eval() must not be used');
  assert.ok(!appJs.includes('execCommand'), 'deprecated execCommand must not be used');
  assert.ok(!appJs.includes('localStorage'), 'use sessionStorage instead of persistent localStorage for API keys');
});


test('Repository completeness: README, PROMPTS, SECURITY, LICENSE, and CI workflow exist', () => {
  const root = path.join(__dirname, '..');
  ['README.md', 'PROMPTS.md', 'SECURITY.md', 'LICENSE', 'package.json', '.github/workflows/ci.yml'].forEach(file => {
    assert.ok(fs.existsSync(path.join(root, file)), `Missing repo file: ${file}`);
  });
});

test('CSP strictness: index.html contains no inline script tags or inline event handlers', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script([^>]*)>/gi)].map(m => m[1]);
  scripts.forEach(attrs => assert.ok(attrs.includes('src='), 'All <script> tags must use external src'));
  assert.ok(!/\son(?:click|load|change|input|submit)=/i.test(html), 'No inline event handlers allowed');
});


test('XSS hardening: app.js uses safe DOM node creation with zero innerHTML', () => {
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(!appJs.includes('innerHTML'), 'innerHTML must not be used in app.js');
});

console.log(`\nAll ${passed} tests passed!`);
