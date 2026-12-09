/**
 * TanPlan by Tanmay — Browser UI Controller & Accessibility Manager
 * Depends on window.TanPlanEngine (planner-engine.js).
 */
(function () {
  'use strict';

  const engine = window.TanPlanEngine;
  let budgetChartInstance = null;
  let geminiApiKey = '';
  let lastFocusedEl = null;

  try {
    geminiApiKey = sessionStorage.getItem('tanplan_gemini_key') || '';
  } catch {
    geminiApiKey = '';
  }

  const state = {
    eventType: 'Outdoor College Tech Fest',
    eventDate: '',
    budget: 50000,
    currency: 'INR',
    guests: 250,
    schedule: [],
    budgetItems: [],
    checklist: [],
    auditLog: [],
    v1Snapshot: { total: 0, clashes: 0, missingItems: 0 },
    v2Snapshot: { total: 0, clashes: 0, contingency: 0 },
    fixesCount: 0,
    phaseFilter: 'All'
  };


  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (v === false || v === null || v === undefined) return;
        if (k === 'className') node.className = v;
        else if (k === 'checked') node.checked = Boolean(v);
        else if (k === 'value') node.value = String(v);
        else node.setAttribute(k, String(v));
      });
    }
    children.flat().forEach(ch => {
      if (ch === null || ch === undefined || ch === false) return;
      node.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
    });
    return node;
  }

  const fmt = amount => engine.formatMoney(amount, state.currency);
  const fmtPdf = amount => engine.formatPdfMoney(amount, state.currency);

  function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = msg;
    toast.classList.remove('hidden');
    toast.classList.add('flex');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
      toast.classList.remove('flex');
    }, 2600);
  }

  function setAgentStatus(agent, text, classes, active) {
    const statusEl = document.getElementById(`status${agent}`);
    const cardEl = document.getElementById(`card${agent}`);
    statusEl.textContent = text;
    statusEl.className = `text-[11px] font-semibold px-2 py-0.5 rounded-md ${classes}`;
    cardEl.classList.toggle('agent-highlight', active);
  }

  /**
   * Optional live Google Gemini 2.5 Flash reasoning call.
   * @param {Object} input
   * @returns {Promise<Object>}
   */
  async function runGeminiEngine(input) {
    const prompt = `Plan an event with 3 agents (Mastermind, Workhorse, Devil's Advocate):
Event: ${input.eventType} | Date: ${input.eventDate} | Budget: ${input.budget} ${input.currency} | Guests: ${input.guests}.
Return ONLY JSON:
{
  "mastermindSummary": "string",
  "workhorseSummary": "string",
  "advocateSummary": "string",
  "fixesCount": number,
  "v1Snapshot": {"total": number, "clashes": number, "missingItems": number},
  "v2Snapshot": {"total": number, "clashes": 0, "contingency": number},
  "schedule": [{"id": "s1", "time": "09:00 AM", "duration": "45 min", "title": "string", "owner": "string", "fixedByAdvocate": boolean}],
  "budgetItems": [{"id": "b1", "category": "string", "notes": "string", "amount": number}],
  "checklist": [{"id": "c1", "phase": "Pre-Event|Day Before|Event Day", "priority": "High|Medium|Low", "text": "string", "done": false}],
  "auditLog": [{"agent": "Mastermind|Workhorse|Devil's Advocate", "role": "string", "message": "string", "bullets": ["string"]}]
}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.35 }
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rawText = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
    if (!rawText) throw new Error("Empty Gemini response");
    const parsed = JSON.parse(rawText);
    parsed.auditLog = (parsed.auditLog || []).map(entry => ({
      ...entry,
      badgeClass: entry.agent === 'Mastermind' ? 'bg-zinc-100 text-zinc-800'
        : entry.agent === "Devil's Advocate" ? 'bg-amber-100 text-amber-900' : 'bg-blue-50 text-[#1E3A8A]'
    }));
    return parsed;
  }

  async function executeAgentPipeline(e) {
    if (e) e.preventDefault();
    const validated = engine.validatePlanInput({
      eventType: document.getElementById('eventType').value,
      eventDate: document.getElementById('eventDate').value,
      budget: document.getElementById('eventBudget').value,
      currency: document.getElementById('eventCurrency').value,
      guests: document.getElementById('eventGuests').value
    });
    Object.assign(state, validated);

    const btn = document.getElementById('btnRunAgents');
    btn.disabled = true;
    btn.classList.add('opacity-70');

    setAgentStatus('Mastermind', 'Planning...', 'bg-zinc-900 text-white', true);
    setAgentStatus('Workhorse', 'Waiting', 'bg-zinc-100 text-zinc-700', false);
    setAgentStatus('Advocate', 'Waiting', 'bg-zinc-100 text-zinc-700', false);

    let result;
    try {
      if (geminiApiKey) {
        result = await runGeminiEngine(state);
      } else {
        await new Promise(r => setTimeout(r, 180));
        result = engine.runSmartEngine(state);
      }
    } catch {
      showToast('Using Smart Mode (API unavailable).');
      result = engine.runSmartEngine(state);
    }

    document.getElementById('logMastermind').textContent = result.mastermindSummary;
    setAgentStatus('Mastermind', 'Done', 'bg-zinc-200 text-zinc-900', false);

    setAgentStatus('Workhorse', 'Drafting...', 'bg-[#1E3A8A] text-white', true);
    await new Promise(r => setTimeout(r, 150));

    setAgentStatus('Advocate', 'Checking...', 'bg-[#D97706] text-white', true);
    document.getElementById('logAdvocate').textContent = result.advocateSummary;
    await new Promise(r => setTimeout(r, 180));
    setAgentStatus('Advocate', `${result.fixesCount} Fixed`, 'bg-amber-100 text-amber-900', false);

    document.getElementById('logWorkhorse').textContent = result.workhorseSummary;
    setAgentStatus('Workhorse', 'Ready', 'bg-blue-50 text-[#1E3A8A]', false);

    state.schedule = result.schedule || [];
    state.budgetItems = result.budgetItems || [];
    state.checklist = result.checklist || [];
    state.auditLog = result.auditLog || [];
    state.v1Snapshot = result.v1Snapshot || { total: 0, clashes: 1, missingItems: 2 };
    state.v2Snapshot = result.v2Snapshot || { total: state.budget, clashes: 0, contingency: 0 };
    state.fixesCount = result.fixesCount || 0;

    renderAll();
    btn.disabled = false;
    btn.classList.remove('opacity-70');
    showToast('TanPlan checked & verified!');
  }

  function renderAll() {
    renderKPIs();
    renderSchedule();
    renderBudget();
    renderChecklist();
    renderAuditLog();
    if (window.lucide) window.lucide.createIcons();
  }

  function renderKPIs() {
    const totalAllocated = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const diff = state.budget - totalAllocated;
    const perGuest = state.guests > 0 ? totalAllocated / state.guests : 0;
    const doneCount = state.checklist.filter(c => c.done).length;
    const clashes = engine.detectScheduleClashes(state.schedule);

    document.getElementById('kpiAllocated').textContent = fmt(totalAllocated);
    const budgetSub = document.getElementById('kpiBudgetSub');
    if (diff >= 0) {
      budgetSub.textContent = `${fmt(diff)} under limit`;
      budgetSub.className = 'text-[11px] font-medium text-emerald-700 mt-0.5';
    } else {
      budgetSub.textContent = `${fmt(Math.abs(diff))} over budget`;
      budgetSub.className = 'text-[11px] font-semibold text-amber-800 mt-0.5';
    }

    document.getElementById('kpiPerGuest').textContent = fmt(perGuest);
    document.getElementById('kpiGuestsSub').textContent = `${state.guests} guests on ${state.eventDate}`;

    const bufferPlates = Math.ceil(state.guests * 1.1);
    const volunteers = Math.max(2, Math.ceil(state.guests / 25));
    document.getElementById('kpiBuffer').textContent = `${bufferPlates} Plates`;
    document.getElementById('kpiStaffSub').textContent = `~${volunteers} crew recommended`;

    const ok = diff >= 0 && clashes.size === 0;
    const healthEl = document.getElementById('kpiHealth');
    healthEl.textContent = ok ? '100% Checked' : 'Needs Review';
    healthEl.className = `text-xl font-bold num mt-0.5 ${ok ? 'text-emerald-700' : 'text-amber-800'}`;
    document.getElementById('kpiChecklistSub').textContent = `${doneCount}/${state.checklist.length} tasks done`;
    document.getElementById('auditBadge').textContent = state.fixesCount;
  }

  function renderSchedule() {
    const container = document.getElementById('scheduleList');
    const clashes = engine.detectScheduleClashes(state.schedule);
    const nodes = state.schedule.map(item => {
      const isClashing = clashes.has(String(item.time || '').trim().toUpperCase());
      return el('div', {
        className: `flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7F5F0]/70 border ${isClashing ? 'border-amber-500 bg-amber-50/40' : 'border-[#E5E0D8]'}`
      },
      el('div', { className: 'flex items-center gap-3.5 min-w-0' },
        el('span', { className: 'px-2.5 py-1 rounded-lg bg-white border border-[#E5E0D8] text-zinc-900 num font-semibold text-xs whitespace-nowrap' }, item.time),
        el('div', { className: 'min-w-0' },
          el('div', { className: 'flex flex-wrap items-center gap-2' },
            el('p', { className: 'text-sm font-semibold text-zinc-900 truncate' }, item.title),
            item.fixedByAdvocate ? el('span', { className: 'px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-900' }, 'Verified Fix') : null,
            isClashing ? el('span', { className: 'px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-100 text-red-800' }, 'Time Clash') : null
          ),
          el('p', { className: 'text-xs text-zinc-600 mt-0.5' }, `${item.duration} · ${item.owner}`)
        )
      ),
      el('button', {
        type: 'button',
        'data-del-sched': item.id,
        'aria-label': `Remove schedule item: ${item.title}`,
        className: 'p-1.5 rounded-lg text-zinc-600 hover:text-red-700 hover:bg-zinc-200/60 transition no-print cursor-pointer',
        title: 'Remove'
      }, el('i', { 'data-lucide': 'trash-2', className: 'w-4 h-4', 'aria-hidden': 'true' })));
    });
    container.replaceChildren(...nodes);
  }

  function renderBudget() {
    const tbody = document.getElementById('budgetTableBody');
    const total = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);

    const rows = state.budgetItems.map(item => el('tr', null,
      el('td', { className: 'py-3 pr-3 font-medium text-zinc-900' }, item.category),
      el('td', { className: 'py-3 px-3 text-xs text-zinc-600' }, item.notes),
      el('td', { className: 'py-3 pl-3 text-right' },
        el('input', {
          type: 'number',
          min: '0',
          step: '100',
          value: Number(item.amount) || 0,
          'data-budget-id': item.id,
          'aria-label': `${item.category} amount`,
          className: 'w-28 px-2.5 py-1 rounded-lg bg-[#F7F5F0] border border-[#E5E0D8] text-right text-xs num font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A] focus:bg-white'
        })
      )
    ));
    tbody.replaceChildren(...rows);

    document.getElementById('budgetTotalAmt').textContent = fmt(total);

    const ctx = document.getElementById('budgetChart').getContext('2d');
    const palette = ['#18181B', '#1E3A8A', '#D97706', '#15803D', '#52525B', '#0F766E', '#71717A'];
    if (budgetChartInstance) budgetChartInstance.destroy();
    budgetChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: state.budgetItems.map(i => i.category),
        datasets: [{
          data: state.budgetItems.map(i => i.amount),
          backgroundColor: state.budgetItems.map((_, idx) => palette[idx % palette.length]),
          borderColor: '#F7F5F0',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#27272A', boxWidth: 12, font: { size: 11 } } }
        }
      }
    });
  }

  function renderChecklist() {
    const container = document.getElementById('checklistContainer');
    const done = state.checklist.filter(c => c.done).length;
    const pct = state.checklist.length ? Math.round((done / state.checklist.length) * 100) : 0;
    const bar = document.getElementById('checklistProgressBar');
    bar.style.width = `${pct}%`;
    bar.setAttribute('aria-valuenow', String(pct));

    const filtered = state.phaseFilter === 'All'
      ? state.checklist
      : state.checklist.filter(c => c.phase === state.phaseFilter);

    if (!filtered.length) {
      container.replaceChildren(el('p', { className: 'text-sm text-zinc-600 col-span-2' }, 'No tasks in this phase.'));
      return;
    }

    const items = filtered.map(item => el('div', {
      className: 'flex items-start justify-between gap-2 p-3.5 rounded-xl bg-[#F7F5F0]/70 border border-[#E5E0D8]'
    },
    el('label', { className: 'flex items-start gap-3 flex-1 min-w-0 cursor-pointer' },
      el('input', { type: 'checkbox', checked: item.done, 'data-check-id': item.id, className: 'mt-0.5 w-4 h-4 rounded accent-[#1E3A8A]' }),
      el('div', { className: 'min-w-0 flex-1' },
        el('p', { className: `text-sm ${item.done ? 'line-through text-zinc-500' : 'text-zinc-900 font-medium'}` }, item.text),
        el('span', { className: 'inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-200/80 text-zinc-800' }, item.phase)
      )
    ),
    el('button', {
      type: 'button',
      'data-del-task': item.id,
      'aria-label': `Delete task: ${item.text}`,
      className: 'p-1 rounded text-zinc-600 hover:text-red-700 no-print cursor-pointer',
      title: 'Delete'
    }, el('i', { 'data-lucide': 'x', className: 'w-3.5 h-3.5', 'aria-hidden': 'true' }))));
    container.replaceChildren(...items);
  }

  function renderAuditLog() {
    document.getElementById('diffSummaryGrid').replaceChildren(
      el('div', { className: 'p-4 rounded-xl bg-amber-50/70 border border-amber-200' },
        el('p', { className: 'text-xs font-bold text-amber-900 mb-1.5' }, "Before Devil's Advocate (First Draft)"),
        el('p', { className: 'text-xs text-zinc-700' },
          'Budget: ', el('strong', { className: 'num' }, fmt(state.v1Snapshot.total)),
          ` (Over limit) · ${state.v1Snapshot.clashes} timing clash · Missing safety items`
        )
      ),
      el('div', { className: 'p-4 rounded-xl bg-emerald-50/70 border border-emerald-200' },
        el('p', { className: 'text-xs font-bold text-emerald-900 mb-1.5' }, 'After Fixes (Final Checked Plan)'),
        el('p', { className: 'text-xs text-zinc-700' },
          'Budget: ', el('strong', { className: 'num' }, fmt(state.v2Snapshot.total)),
          ` (Includes ${fmt(state.v2Snapshot.contingency)} reserve) · 0 clashes`
        )
      )
    );

    const logNodes = state.auditLog.map(entry => el('div', {
      className: 'p-4 rounded-xl bg-[#F7F5F0]/70 border border-[#E5E0D8] space-y-2'
    },
    el('div', { className: 'flex items-center gap-2' },
      el('span', { className: `px-2.5 py-0.5 rounded-md text-xs font-semibold ${entry.badgeClass}` }, entry.agent),
      el('span', { className: 'text-xs text-zinc-600' }, entry.role)
    ),
    el('p', { className: 'text-sm text-zinc-800' }, entry.message),
    entry.bullets && entry.bullets.length
      ? el('ul', { className: 'list-disc list-inside space-y-1 text-xs text-zinc-700 pl-1' },
        entry.bullets.map(b => el('li', null, b)))
      : null));
    document.getElementById('auditLogContainer').replaceChildren(...logNodes);
  }

  function applyCustomConstraint() {
    const inputEl = document.getElementById('customConstraintInput');
    const text = inputEl.value.trim();
    if (!text) return showToast('Type a request or constraint first.');
    engine.applyCustomConstraintToState(state, text);
    document.getElementById('eventGuests').value = state.guests;
    document.getElementById('eventBudget').value = state.budget;
    inputEl.value = '';
    renderAll();
    showToast('Agents updated your plan!');
  }

  function simulateMistakeDemo() {
    if (state.schedule.length > 0) {
      state.schedule.push({ id: 's_err_' + Date.now(), time: state.schedule[0].time, duration: '30 min', title: 'Unchecked Overlap Slot (Demo)', owner: 'Test', fixedByAdvocate: false });
    }
    if (state.budgetItems.length > 0) {
      state.budgetItems[0].amount += 5000;
    }
    state.auditLog.push({
      agent: "Devil's Advocate",
      role: 'Live Mistake Catch Demo',
      badgeClass: 'bg-amber-100 text-amber-900',
      message: 'Caught an injected +5,000 budget overrun and a duplicate schedule slot! Use "Fit to Budget" or delete the clashing slot to restore 100% Checked status.',
      bullets: ['Overrun detected in Plan Health KPI', 'Time Clash badge highlighted in Schedule tab']
    });
    state.fixesCount += 1;
    renderAll();
    showToast("Mistake injected & caught by Devil's Advocate!");
  }

  function buildPrintableHtml() {
    const total = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${engine.escapeHtml(state.eventType)} — TanPlan Brief</title>
      <style>body{font-family:system-ui,sans-serif;max-width:800px;margin:40px auto;padding:0 20px;color:#18181B;line-height:1.5}h1{margin-bottom:4px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border-bottom:1px solid #e4e4e7;padding:8px;text-align:left}th{background:#f4f4f5}.num{text-align:right}</style>
    </head><body>
      <h1>${engine.escapeHtml(state.eventType)}</h1>
      <p><strong>Date:</strong> ${engine.escapeHtml(state.eventDate)} &bull; <strong>Guests:</strong> ${state.guests} (+10% buffer: ${Math.ceil(state.guests * 1.1)} plates) &bull; <strong>Total Budget:</strong> ${engine.escapeHtml(fmt(total))}</p>
      <h2>Schedule</h2>
      <ul>${state.schedule.map(s => `<li><strong>${engine.escapeHtml(s.time)}</strong> (${engine.escapeHtml(s.duration)}) — ${engine.escapeHtml(s.title)} <em>(${engine.escapeHtml(s.owner)})</em></li>`).join('')}</ul>
      <h2>Budget Split</h2>
      <table><thead><tr><th>Category</th><th>Notes</th><th class="num">Amount</th></tr></thead><tbody>
      ${state.budgetItems.map(b => `<tr><td>${engine.escapeHtml(b.category)}</td><td>${engine.escapeHtml(b.notes)}</td><td class="num">${engine.escapeHtml(fmt(b.amount))}</td></tr>`).join('')}
      </tbody></table>
      <h2>Action Checklist</h2>
      <ul>${state.checklist.map(c => `<li>[${c.done ? 'x' : ' '}] <strong>${engine.escapeHtml(c.phase)}:</strong> ${engine.escapeHtml(c.text)}</li>`).join('')}</ul>
    </body></html>`;
  }

  function generatePdfFile() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast('PDF library still loading; try again in a second.');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 44;
    const maxW = pageW - margin * 2;
    let y = 50;

    function ensureSpace(needed) {
      if (y + needed > pageH - 44) {
        doc.addPage();
        y = 50;
      }
    }

    doc.setFillColor(24, 24, 27);
    doc.rect(0, 0, pageW, 74, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(state.eventType, margin, 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const total = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    doc.text(
      `TanPlan by Tanmay  |  Date: ${state.eventDate}  |  Guests: ${state.guests} (+10% buffer: ${Math.ceil(state.guests * 1.1)})  |  Budget: ${fmtPdf(total)}`,
      margin,
      54
    );
    y = 100;

    function writeHeading(title) {
      ensureSpace(32);
      doc.setTextColor(30, 58, 138);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(title, margin, y);
      y += 6;
      doc.setDrawColor(229, 224, 216);
      doc.line(margin, y, pageW - margin, y);
      y += 16;
    }

    writeHeading(`Run-of-Show Schedule (${state.schedule.length} Blocks)`);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    state.schedule.forEach(s => {
      const line = `${s.time} (${s.duration}) - ${s.title} [${s.owner}]`;
      const wrapped = doc.splitTextToSize(line, maxW);
      ensureSpace(wrapped.length * 14 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 3;
    });
    y += 12;

    writeHeading('Itemized Budget Split');
    state.budgetItems.forEach(b => {
      ensureSpace(18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(b.category, margin, y);
      doc.text(fmtPdf(b.amount), pageW - margin, y, { align: 'right' });
      y += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(82, 82, 91);
      doc.text(b.notes, margin, y);
      y += 14;
    });
    ensureSpace(24);
    doc.setDrawColor(24, 24, 27);
    doc.line(margin, y - 4, pageW - margin, y - 4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    doc.text('Total Allocated', margin, y + 10);
    doc.text(fmtPdf(total), pageW - margin, y + 10, { align: 'right' });
    y += 30;

    writeHeading(`Action Checklist (${state.checklist.length} Tasks)`);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    state.checklist.forEach(c => {
      const status = c.done ? '[Done]' : '[ ]';
      const wrapped = doc.splitTextToSize(`${status} (${c.phase}) ${c.text}`, maxW);
      ensureSpace(wrapped.length * 14 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 3;
    });

    const filename = `${state.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tanplan.pdf`;
    doc.save(filename);
    showToast('PDF downloaded!');
  }

  function openModal(modalId, focusId) {
    lastFocusedEl = document.activeElement;
    const modal = document.getElementById(modalId);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) el.focus();
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function openReportModal() {
    const total = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    document.getElementById('reportPreviewBody').replaceChildren(
      el('div', { className: 'p-4 rounded-xl bg-[#F7F5F0] border border-[#E5E0D8]' },
        el('h3', { className: 'font-serif-display text-lg font-bold text-zinc-900' }, state.eventType),
        el('p', { className: 'text-xs text-zinc-600 mt-1' },
          'Date: ', el('strong', null, state.eventDate),
          ' · Guests: ', el('strong', null, state.guests),
          ' · Allocated: ', el('strong', null, fmt(total))
        )
      ),
      el('div', null,
        el('h4', { className: 'text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2' }, `Schedule (${state.schedule.length} slots)`),
        el('ul', { className: 'space-y-1 text-xs' },
          state.schedule.map(s => el('li', null, el('strong', null, s.time), ` — ${s.title} (${s.duration})`)))
      ),
      el('div', null,
        el('h4', { className: 'text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2' }, 'Budget Split'),
        el('ul', { className: 'space-y-1 text-xs' },
          state.budgetItems.map(b => el('li', null, el('strong', null, `${b.category}: `), fmt(b.amount))))
      ),
      el('div', null,
        el('h4', { className: 'text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2' }, `Checklist (${state.checklist.length} tasks)`),
        el('ul', { className: 'space-y-1 text-xs' },
          state.checklist.map(c => el('li', null, `${c.done ? '☑' : '☐'} `, el('strong', null, `${c.phase}: `), c.text)))
      )
    );
    openModal('reportModal', 'btnCloseReport');
    if (window.lucide) window.lucide.createIcons();
  }

  function downloadBlob(content, mime, filename) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function activateTab(target) {
    document.querySelectorAll('.tab-btn').forEach(b => {
      const isSelected = b.dataset.tab === target;
      b.setAttribute('aria-selected', String(isSelected));
      b.className = isSelected
        ? 'tab-btn px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#18181B] text-white transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer'
        : 'tab-btn px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/60 transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer';
    });
    document.querySelectorAll('.tab-panel').forEach(p => {
      p.classList.toggle('hidden', p.id !== `panel-${target}`);
    });
  }

  function updateApiBadge() {
    document.getElementById('apiModeLabel').textContent = geminiApiKey ? 'Gemini Live' : 'Smart Mode';
    document.getElementById('apiDot').className = geminiApiKey ? 'w-2 h-2 rounded-full bg-amber-400' : 'w-2 h-2 rounded-full bg-emerald-400';
  }

  // Event Listeners
  document.getElementById('eventForm').addEventListener('submit', executeAgentPipeline);

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('eventType').value = btn.dataset.type;
      document.getElementById('eventBudget').value = btn.dataset.budget;
      document.getElementById('eventGuests').value = btn.dataset.guests;
      document.getElementById('eventCurrency').value = btn.dataset.currency;
      executeAgentPipeline();
    });
  });

  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab));
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') {
        const next = tabBtns[(idx + 1) % tabBtns.length];
        next.focus();
        activateTab(next.dataset.tab);
      } else if (e.key === 'ArrowLeft') {
        const prev = tabBtns[(idx - 1 + tabBtns.length) % tabBtns.length];
        prev.focus();
        activateTab(prev.dataset.tab);
      }
    });
  });

  document.getElementById('scheduleList').addEventListener('click', e => {
    const btn = e.target.closest('[data-del-sched]');
    if (!btn) return;
    state.schedule = state.schedule.filter(s => s.id !== btn.dataset.delSched);
    renderKPIs();
    renderSchedule();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('btnAddSched').addEventListener('click', () => {
    const timeEl = document.getElementById('newSchedTime');
    const titleEl = document.getElementById('newSchedTitle');
    const time = engine.sanitizeText(timeEl.value, 20) || '04:30 PM';
    const title = engine.sanitizeText(titleEl.value, 100);
    if (!title) return showToast('Enter an activity name first.');
    state.schedule.push({ id: 's_' + Date.now(), time, duration: '30 min', title, owner: 'Organizer', fixedByAdvocate: false });
    timeEl.value = '';
    titleEl.value = '';
    renderKPIs();
    renderSchedule();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('budgetTableBody').addEventListener('input', e => {
    const input = e.target.closest('[data-budget-id]');
    if (!input) return;
    const item = state.budgetItems.find(b => b.id === input.dataset.budgetId);
    if (item) {
      item.amount = Math.max(0, Number(input.value) || 0);
      const total = state.budgetItems.reduce((s, i) => s + i.amount, 0);
      document.getElementById('budgetTotalAmt').textContent = fmt(total);
      if (budgetChartInstance) {
        budgetChartInstance.data.datasets[0].data = state.budgetItems.map(i => i.amount);
        budgetChartInstance.update();
      }
      renderKPIs();
    }
  });

  document.getElementById('btnAutoBalance').addEventListener('click', () => {
    if (!state.budgetItems.length) return;
    state.budgetItems = engine.fitBudgetItems(state.budgetItems, state.budget);
    renderKPIs();
    renderBudget();
    showToast(`Budget fitted to ${fmt(state.budget)}.`);
  });

  document.getElementById('checklistContainer').addEventListener('change', e => {
    const cb = e.target.closest('[data-check-id]');
    if (!cb) return;
    const item = state.checklist.find(c => c.id === cb.dataset.checkId);
    if (item) {
      item.done = cb.checked;
      renderKPIs();
      renderChecklist();
      if (window.lucide) window.lucide.createIcons();
    }
  });

  document.getElementById('checklistContainer').addEventListener('click', e => {
    const delBtn = e.target.closest('[data-del-task]');
    if (!delBtn) return;
    state.checklist = state.checklist.filter(c => c.id !== delBtn.dataset.delTask);
    renderKPIs();
    renderChecklist();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('phaseFilterBar').addEventListener('click', e => {
    const btn = e.target.closest('.phase-filter');
    if (!btn) return;
    state.phaseFilter = btn.dataset.phase;
    document.querySelectorAll('.phase-filter').forEach(b => {
      const active = b.dataset.phase === state.phaseFilter;
      b.setAttribute('aria-pressed', String(active));
      b.className = active
        ? 'phase-filter px-2.5 py-1 rounded-md text-xs font-semibold bg-[#18181B] text-white cursor-pointer'
        : 'phase-filter px-2.5 py-1 rounded-md text-xs font-medium bg-[#F7F5F0] text-zinc-700 hover:bg-zinc-200 cursor-pointer';
    });
    renderChecklist();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('btnAddTask').addEventListener('click', () => {
    const phase = document.getElementById('newTaskPhase').value;
    const textEl = document.getElementById('newTaskText');
    const text = engine.sanitizeText(textEl.value, 140);
    if (!text) return showToast('Enter a task first.');
    state.checklist.push({ id: 'c_' + Date.now(), phase, priority: 'Medium', text, done: false });
    textEl.value = '';
    renderKPIs();
    renderChecklist();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('btnTestMistake').addEventListener('click', () => {
    const total = state.budgetItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const clashes = engine.detectScheduleClashes(state.schedule);
    const findings = [
      total > state.budget
        ? `Over Budget: Current total is ${fmt(total)} (${fmt(total - state.budget)} over cap).`
        : `Budget OK: ${fmt(total)} fits within ${fmt(state.budget)}.`,
      clashes.size > 0
        ? `Time Clash: ${clashes.size} overlapping time slot(s) found.`
        : 'Schedule OK: 0 overlapping time slots.'
    ];
    state.auditLog.push({
      agent: "Devil's Advocate",
      role: 'Live Re-Check',
      badgeClass: 'bg-amber-100 text-amber-900',
      message: 'Re-checked your current edits:',
      bullets: findings
    });
    renderAuditLog();
    activateTab('audit');
    showToast("Devil's Advocate re-check complete!");
  });

  document.getElementById('btnApplyConstraint').addEventListener('click', applyCustomConstraint);
  document.getElementById('customConstraintInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCustomConstraint();
    }
  });
  document.getElementById('btnSimulateMistake').addEventListener('click', simulateMistakeDemo);

  document.getElementById('btnCopyPlan').addEventListener('click', async () => {
    const md = engine.buildMarkdownReport(state);
    try {
      await navigator.clipboard.writeText(md);
      showToast('Plan copied!');
    } catch {
      showToast('Clipboard blocked — use Export PDF / Print -> Markdown.');
    }
  });

  document.getElementById('btnExportCsv').addEventListener('click', () => {
    const csv = engine.buildCsvReport(state);
    downloadBlob(csv, 'text/csv;charset=utf-8', `${state.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-budget.csv`);
    showToast('CSV downloaded!');
  });

  document.getElementById('btnOpenReport').addEventListener('click', openReportModal);
  document.getElementById('btnCloseReport').addEventListener('click', () => closeModal('reportModal'));
  document.getElementById('btnDownloadPdf').addEventListener('click', generatePdfFile);
  document.getElementById('btnDownloadReportHtml').addEventListener('click', () => {
    downloadBlob(buildPrintableHtml(), 'text/html;charset=utf-8', `${state.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.html`);
    showToast('Printable HTML report downloaded!');
  });
  document.getElementById('btnDownloadReportMd').addEventListener('click', () => {
    downloadBlob(engine.buildMarkdownReport(state), 'text/markdown;charset=utf-8', `${state.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-plan.md`);
    showToast('Markdown plan downloaded!');
  });
  document.getElementById('btnNativePrint').addEventListener('click', () => {
    closeModal('reportModal');
    try {
      window.print();
    } catch {
      showToast('Use Download PDF to save as PDF.');
    }
  });

  document.getElementById('btnApiSettings').addEventListener('click', () => {
    document.getElementById('geminiKeyInput').value = geminiApiKey;
    openModal('apiModal', 'geminiKeyInput');
  });
  document.getElementById('btnCloseModal').addEventListener('click', () => closeModal('apiModal'));
  document.getElementById('btnSaveKey').addEventListener('click', () => {
    geminiApiKey = document.getElementById('geminiKeyInput').value.trim();
    try { sessionStorage.setItem('tanplan_gemini_key', geminiApiKey); } catch {}
    updateApiBadge();
    closeModal('apiModal');
    showToast(geminiApiKey ? 'Gemini Live enabled!' : 'Using Smart Mode.');
  });
  document.getElementById('btnClearKey').addEventListener('click', () => {
    geminiApiKey = '';
    document.getElementById('geminiKeyInput').value = '';
    try { sessionStorage.removeItem('tanplan_gemini_key'); } catch {}
    updateApiBadge();
    closeModal('apiModal');
    showToast('Switched to Smart Mode.');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!document.getElementById('reportModal').classList.contains('hidden')) closeModal('reportModal');
      if (!document.getElementById('apiModal').classList.contains('hidden')) closeModal('apiModal');
    }
  });

  window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('eventDate').value = engine.getDefaultDate();
    updateApiBadge();
    executeAgentPipeline();
  });
})();
