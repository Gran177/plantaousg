import {
  getEntries,
  getEntriesByDate,
  getEntriesByMonth,
  getPlaces,
  summarizeEntries,
} from './store.js';
import {
  calcEntryTotals,
  escapeHtml,
  formatCurrency,
  formatCurrencyCompactBRL,
  formatCurrencyShort,
  formatDuration,
  formatFullDatePt,
  getMonthGridDays,
  haptic,
  MONTH_NAMES_PT,
  parseDateStr,
  STATUS_META,
  todayStr,
  TYPE_META,
} from './utils.js';

export function createCalendarUI(callbacks) {
  const monthLabelEl = document.getElementById('calendar-month-label');
  const summaryStripEl = document.getElementById('month-summary-strip');
  const gridEl = document.getElementById('calendar-grid');
  const dayHeaderEl = document.getElementById('day-panel-header');
  const dayListEl = document.getElementById('day-entries-list');
  const swipeArea = document.getElementById('calendar-swipe-area');

  // Navigation buttons
  document.getElementById('btn-prev-month').addEventListener('click', () => {
    const { year, month } = callbacks.getViewMonth();
    const d = new Date(year, month - 1, 1);
    callbacks.setViewMonth(d.getFullYear(), d.getMonth());
  });

  document.getElementById('btn-next-month').addEventListener('click', () => {
    const { year, month } = callbacks.getViewMonth();
    const d = new Date(year, month + 1, 1);
    callbacks.setViewMonth(d.getFullYear(), d.getMonth());
  });

  const goToday = () => {
    const now = new Date();
    callbacks.setViewMonth(now.getFullYear(), now.getMonth(), todayStr());
  };

  document.getElementById('btn-today').addEventListener('click', goToday);
  document.getElementById('btn-month-label').addEventListener('click', goToday);

  // Horizontal swipe on calendar for mobile month switching
  let touchStartX = 0;
  let touchStartY = 0;
  swipeArea.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  swipeArea.addEventListener('touchend', (e) => {
    if (!touchStartX || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    touchStartX = 0;
    touchStartY = 0;
    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const { year, month } = callbacks.getViewMonth();
      const delta = dx < 0 ? 1 : -1;
      const d = new Date(year, month + delta, 1);
      callbacks.setViewMonth(d.getFullYear(), d.getMonth());
    }
  }, { passive: true });

  // Event delegation on calendar grid
  gridEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.cal-cell');
    if (!cell) return;
    const dateStr = cell.dataset.date;
    if (!dateStr) return;
    haptic(8);
    const parsed = parseDateStr(dateStr);
    const { year, month } = callbacks.getViewMonth();
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month) {
      callbacks.setViewMonth(parsed.getFullYear(), parsed.getMonth(), dateStr);
    } else {
      callbacks.setSelectedDate(dateStr);
    }
  });

  // Event delegation on selected day entries list
  dayListEl.addEventListener('click', (e) => {
    const quickPlaceBtn = e.target.closest('[data-quick-place-id]');
    if (quickPlaceBtn) {
      callbacks.onOpenNewEntry(callbacks.getSelectedDate(), quickPlaceBtn.dataset.quickPlaceId);
      return;
    }

    if (e.target.closest('[data-action="new-on-day"]')) {
      callbacks.onOpenNewEntry(callbacks.getSelectedDate());
      return;
    }

    if (e.target.closest('[data-action="load-demo"]')) {
      callbacks.onLoadDemo();
      return;
    }

    const stepBtn = e.target.closest('[data-step-entry]');
    if (stepBtn) {
      e.stopPropagation();
      const id = stepBtn.dataset.stepEntry;
      const delta = Number(stepBtn.dataset.delta);
      haptic(12);
      callbacks.onQuickIncrement(id, delta);
      return;
    }

    const statusBtn = e.target.closest('[data-cycle-status]');
    if (statusBtn) {
      e.stopPropagation();
      haptic(10);
      callbacks.onCycleStatus(statusBtn.dataset.cycleStatus);
      return;
    }

    const editTrigger = e.target.closest('[data-edit-entry]');
    if (editTrigger) {
      callbacks.onOpenEditEntry(editTrigger.dataset.editEntry);
    }
  });

  dayHeaderEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="add-selected-day"]')) {
      callbacks.onOpenNewEntry(callbacks.getSelectedDate());
    }
  });

  function render() {
    const { year, month } = callbacks.getViewMonth();
    const selectedDate = callbacks.getSelectedDate();

    monthLabelEl.textContent = `${MONTH_NAMES_PT[month]} ${year}`;

    const monthEntries = getEntriesByMonth(year, month);
    const monthSum = summarizeEntries(monthEntries);

    // 1. Month Summary Strip
    const paidPct = monthSum.total > 0 ? Math.round((monthSum.paidTotal / monthSum.total) * 100) : 0;
    summaryStripEl.innerHTML = `
      <div class="strip-tile highlight">
        <div class="strip-label">Total mês</div>
        <div class="strip-value">${formatCurrencyCompactBRL(monthSum.total)}</div>
        <div class="strip-sub">${monthSum.count} serv · ${paidPct}% pago</div>
      </div>
      <div class="strip-tile">
        <div class="strip-label">Exames</div>
        <div class="strip-value">${monthSum.examCount} ex</div>
        <div class="strip-sub">${formatCurrencyCompactBRL(monthSum.examTotal)}</div>
      </div>
      <div class="strip-tile">
        <div class="strip-label">Horas</div>
        <div class="strip-value">${formatDuration(monthSum.totalMinutes)}</div>
        <div class="strip-sub">${monthSum.avgHourly > 0 ? `${formatCurrency(monthSum.avgHourly)}/h` : '—'}</div>
      </div>
    `;

    // 2. Calendar Grid
    const allEntries = getEntries();
    const entriesByDate = new Map();
    for (const entry of allEntries) {
      if (!entriesByDate.has(entry.date)) entriesByDate.set(entry.date, []);
      entriesByDate.get(entry.date).push(entry);
    }

    const cells = getMonthGridDays(year, month);
    gridEl.innerHTML = cells.map((cell) => {
      const list = entriesByDate.get(cell.dateStr) || [];
      const hasEntries = list.length > 0;
      let dayTotal = 0;
      let allPaid = hasEntries;
      let hasPending = false;
      for (const item of list) {
        dayTotal += calcEntryTotals(item).total;
        if (item.status !== 'pago') allPaid = false;
        if (item.status === 'realizado') hasPending = true;
      }

      const dotsHtml = list.slice(0, 3).map((item) => {
        const col = item.color || TYPE_META[item.type || 'usg'].defaultColor;
        return `<span class="cal-dot" style="background:${escapeHtml(col)}"></span>`;
      }).join('') + (list.length > 3 ? `<span class="cal-more">+${list.length - 3}</span>` : '');

      const statusMark = allPaid
        ? '<span class="cal-status-mark paid" title="Pago"></span>'
        : hasPending
          ? '<span class="cal-status-mark pending" title="A receber"></span>'
          : '';

      const classes = [
        'cal-cell',
        cell.inMonth ? '' : 'outside',
        cell.isToday ? 'today' : '',
        cell.dateStr === selectedDate ? 'selected' : '',
        hasEntries ? 'has-entries' : '',
      ].filter(Boolean).join(' ');

      return `
        <button type="button" class="${classes}" data-date="${cell.dateStr}" aria-label="${formatFullDatePt(cell.dateStr)}">
          ${statusMark}
          <span class="cal-day-num">${cell.day}</span>
          <span class="cal-dots">${dotsHtml}</span>
          ${hasEntries && dayTotal > 0 ? `<span class="cal-amount">${formatCurrencyShort(dayTotal)}</span>` : ''}
        </button>
      `;
    }).join('');

    // 3. Selected Day Panel
    const dayEntries = getEntriesByDate(selectedDate);
    const daySum = summarizeEntries(dayEntries);
    const isToday = selectedDate === todayStr();

    dayHeaderEl.innerHTML = `
      <div class="day-title-wrap">
        <h2 class="day-title">${escapeHtml(formatFullDatePt(selectedDate))}${isToday ? ' <span class="badge badge-usg">Hoje</span>' : ''}</h2>
        <div class="day-subtitle">
          ${dayEntries.length > 0
            ? `${dayEntries.length} ${dayEntries.length === 1 ? 'serviço' : 'serviços'} · ${formatDuration(daySum.totalMinutes)} · <strong>${formatCurrency(daySum.total)}</strong>`
            : 'Nenhum serviço lançado'}
        </div>
      </div>
      <button type="button" class="pill-btn pill-primary" data-action="add-selected-day">+ Adicionar</button>
    `;

    if (dayEntries.length === 0) {
      const places = getPlaces();
      const isAppBrandNew = allEntries.length === 0;
      dayListEl.innerHTML = `
        <div class="empty-card">
          <div class="empty-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="14" x2="12" y2="18"/><line x1="10" y1="16" x2="14" y2="16"/></svg>
          </div>
          <p class="empty-title">Dia livre na agenda</p>
          <p class="empty-desc">Adicione um plantão ou agenda de USG neste dia para calcular seu fixo e exames.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="new-on-day">+ Lançar serviço neste dia</button>
          ${places.length > 0 ? `
            <div class="quick-places-wrap">
              ${places.slice(0, 4).map((p) => `
                <button type="button" class="place-chip" data-quick-place-id="${escapeHtml(p.id)}">
                  <span class="dot" style="background:${escapeHtml(p.color)}"></span>
                  <span>+ ${escapeHtml(p.name)}</span>
                </button>
              `).join('')}
            </div>
          ` : ''}
          ${isAppBrandNew ? `
            <div class="onboarding-banner">
              <h4>Quer ver o app preenchido primeiro?</h4>
              <p>Carregue um mês de exemplo com clínicas, agendas de USG e plantões para testar os cálculos, gráficos e resumo para WhatsApp.</p>
              <button type="button" class="btn btn-secondary btn-sm" data-action="load-demo">Carregar dados de exemplo</button>
            </div>
          ` : ''}
        </div>
      `;
      return;
    }

    dayListEl.innerHTML = dayEntries.map((entry) => {
      const calc = calcEntryTotals(entry);
      const typeInfo = TYPE_META[entry.type] || TYPE_META.usg;
      const statusInfo = STATUS_META[entry.status] || STATUS_META.agendado;
      const accent = entry.color || typeInfo.defaultColor;

      const breakdownParts = [];
      if (calc.fixed > 0) {
        breakdownParts.push(`Fixo <strong>${formatCurrency(calc.fixed)}</strong>`);
      }
      if (calc.exams > 0 || entry.type === 'usg') {
        breakdownParts.push(`${calc.exams} ex × ${formatCurrency(calc.rate)} (<strong>${formatCurrency(calc.examTotal)}</strong>)`);
      }
      if (breakdownParts.length === 0) {
        breakdownParts.push('Sem valor lançado ainda');
      }

      return `
        <article class="entry-card" style="--accent:${escapeHtml(accent)}" data-edit-entry="${escapeHtml(entry.id)}">
          <div class="entry-card-top">
            <div class="entry-place-wrap">
              <div class="entry-place">${escapeHtml(entry.place || 'Sem local')}</div>
              <div class="entry-meta-row">
                <span class="badge ${typeInfo.badgeClass}">${typeInfo.label}</span>
                <span>${escapeHtml(entry.startTime)} – ${escapeHtml(entry.endTime)}${calc.isOvernight ? ' (+1d)' : ''}</span>
                <span>· ${formatDuration(calc.minutes)}</span>
              </div>
            </div>
            <button type="button" class="status-pill ${statusInfo.badgeClass}" data-cycle-status="${escapeHtml(entry.id)}" title="Toque para mudar status (Agendado → A receber → Pago)">
              ${statusInfo.label}
            </button>
          </div>

          <div class="entry-finance-row">
            <div class="entry-breakdown">${breakdownParts.join(' + ')}</div>
            <div class="entry-total-col">
              <div class="entry-total">${formatCurrency(calc.total)}</div>
              <div class="entry-hourly">${calc.hourlyRate > 0 ? `${formatCurrency(calc.hourlyRate)}/h` : '—'}</div>
            </div>
          </div>

          ${entry.notes ? `<div class="entry-notes">${escapeHtml(entry.notes)}</div>` : ''}

          <div class="entry-actions-bar">
            <div class="inline-stepper" title="Ajuste rápido de exames realizados">
              <button type="button" class="inline-step-btn" data-step-entry="${escapeHtml(entry.id)}" data-delta="-1" aria-label="Remover 1 exame">−</button>
              <span class="inline-step-count">${calc.exams} ${calc.exams === 1 ? 'exame' : 'exames'}</span>
              <button type="button" class="inline-step-btn plus" data-step-entry="${escapeHtml(entry.id)}" data-delta="1" aria-label="Somar 1 exame">+</button>
            </div>
            <button type="button" class="entry-edit-btn" data-edit-entry="${escapeHtml(entry.id)}">Editar detalhes</button>
          </div>
        </article>
      `;
    }).join('');
  }

  return { render };
}
