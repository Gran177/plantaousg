import {
  buildCSV,
  getEntriesByMonth,
  getEntriesByYear,
  getEntriesLastNMonths,
  getSettings,
  markEntriesPaidByPlace,
  summarizeEntries,
} from './store.js';
import {
  calcEntryTotals,
  escapeHtml,
  formatCurrency,
  formatCurrencyCompactBRL,
  formatCurrencyShort,
  formatDateWithWeekdayPt,
  formatDuration,
  haptic,
  MONTH_NAMES_PT,
  MONTH_SHORT_PT,
  STATUS_META,
  TYPE_META,
} from './utils.js';

export function createReportsUI(callbacks) {
  const container = document.getElementById('reports-container');
  let periodMode = 'month'; // 'month' | '6m' | 'year'
  let statusFilter = null; // null | 'pago' | 'realizado' | 'agendado'

  function getPeriodEntries() {
    const { year, month } = callbacks.getViewMonth();
    if (periodMode === 'month') {
      return {
        entries: getEntriesByMonth(year, month),
        label: `${MONTH_NAMES_PT[month]} ${year}`,
      };
    }
    if (periodMode === '6m') {
      return {
        entries: getEntriesLastNMonths(year, month, 6),
        label: `Últimos 6 meses (até ${MONTH_SHORT_PT[month]}/${year})`,
      };
    }
    return {
      entries: getEntriesByYear(year),
      label: `Ano ${year}`,
    };
  }

  function buildSixMonthChartSVG(anchorYear, anchorMonth) {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(anchorYear, anchorMonth - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const sum = summarizeEntries(getEntriesByMonth(y, m));
      months.push({
        label: MONTH_SHORT_PT[m],
        fixed: sum.fixedTotal,
        exams: sum.examTotal,
        total: sum.total,
        isCurrent: i === 0,
      });
    }

    const maxVal = Math.max(100, ...months.map((m) => m.total));
    const width = 360;
    const height = 165;
    const topPad = 24;
    const bottomPad = 26;
    const chartH = height - topPad - bottomPad;
    const colW = width / months.length;
    const barW = 28;

    const bars = months.map((m, idx) => {
      const x = idx * colW + (colW - barW) / 2;
      const totalH = (m.total / maxVal) * chartH;
      const fixedH = (m.fixed / maxVal) * chartH;
      const examsH = Math.max(0, totalH - fixedH);
      const yExams = topPad + (chartH - totalH);
      const yFixed = topPad + (chartH - fixedH);
      const labelY = Math.max(14, yExams - 6);

      return `
        <g>
          ${m.total > 0 ? `
            <rect x="${x}" y="${yExams}" width="${barW}" height="${Math.max(2, examsH)}" rx="4" fill="#14B8A6" opacity="${m.isCurrent ? '1' : '0.82'}" />
            ${fixedH > 0 ? `<rect x="${x}" y="${yFixed}" width="${barW}" height="${Math.max(2, fixedH)}" rx="3" fill="#3B82F6" opacity="${m.isCurrent ? '1' : '0.82'}" />` : ''}
            <text x="${x + barW / 2}" y="${labelY}" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor" opacity="0.8">${formatCurrencyShort(m.total)}</text>
          ` : `
            <rect x="${x}" y="${topPad + chartH - 3}" width="${barW}" height="3" rx="1.5" fill="currentColor" opacity="0.12" />
          `}
          <text x="${x + barW / 2}" y="${height - 7}" text-anchor="middle" font-size="10.5" font-weight="${m.isCurrent ? '800' : '600'}" fill="currentColor" opacity="${m.isCurrent ? '1' : '0.62'}">${m.label}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Gráfico de faturamento nos últimos 6 meses">
        <line x1="8" y1="${topPad + chartH}" x2="${width - 8}" y2="${topPad + chartH}" stroke="currentColor" stroke-opacity="0.12" stroke-width="1" />
        ${bars}
      </svg>
    `;
  }

  function downloadCSV(entries, label) {
    const csv = buildCSV(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `plantaousg-${safeName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    callbacks.showToast('Planilha CSV baixada!');
  }

  container.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-report-mode]');
    if (modeBtn) {
      periodMode = modeBtn.dataset.reportMode;
      statusFilter = null;
      render();
      return;
    }

    if (e.target.closest('[data-report-nav="prev"]')) {
      const { year, month } = callbacks.getViewMonth();
      if (periodMode === 'year') {
        callbacks.setViewMonth(year - 1, month);
      } else {
        const d = new Date(year, month - 1, 1);
        callbacks.setViewMonth(d.getFullYear(), d.getMonth());
      }
      return;
    }

    if (e.target.closest('[data-report-nav="next"]')) {
      const { year, month } = callbacks.getViewMonth();
      if (periodMode === 'year') {
        callbacks.setViewMonth(year + 1, month);
      } else {
        const d = new Date(year, month + 1, 1);
        callbacks.setViewMonth(d.getFullYear(), d.getMonth());
      }
      return;
    }

    const filterCard = e.target.closest('[data-status-filter]');
    if (filterCard) {
      const val = filterCard.dataset.statusFilter;
      statusFilter = statusFilter === val ? null : val;
      render();
      return;
    }

    if (e.target.closest('[data-action="open-wa"]')) {
      const { entries, label } = getPeriodEntries();
      callbacks.onOpenWhatsApp(entries, label);
      return;
    }

    if (e.target.closest('[data-action="export-csv"]')) {
      const { entries, label } = getPeriodEntries();
      if (entries.length === 0) {
        callbacks.showToast('Nenhum registro para exportar neste período.');
        return;
      }
      downloadCSV(entries, label);
      return;
    }

    const markPaidBtn = e.target.closest('[data-mark-paid-ids]');
    if (markPaidBtn) {
      const ids = markPaidBtn.dataset.markPaidIds.split(',').filter(Boolean);
      const count = markEntriesPaidByPlace(ids);
      if (count > 0) {
        haptic(15);
        callbacks.showToast(`${count} ${count === 1 ? 'serviço marcado' : 'serviços marcados'} como Pago!`);
      }
      return;
    }

    const statusBtn = e.target.closest('[data-cycle-status]');
    if (statusBtn) {
      e.stopPropagation();
      haptic(10);
      callbacks.onCycleStatus(statusBtn.dataset.cycleStatus);
      return;
    }

    const editEl = e.target.closest('[data-edit-entry]');
    if (editEl) {
      callbacks.onOpenEditEntry(editEl.dataset.editEntry);
    }
  });

  function render() {
    const { year, month } = callbacks.getViewMonth();
    const { entries, label } = getPeriodEntries();
    const sum = summarizeEntries(entries);
    const settings = getSettings();

    const fixedPct = sum.total > 0 ? Math.round((sum.fixedTotal / sum.total) * 100) : 0;
    const examsPct = sum.total > 0 ? 100 - fixedPct : 0;

    const taxPct = Number(settings.taxPercent) || 0;
    const netEstimate = taxPct > 0 ? sum.total * (1 - taxPct / 100) : null;

    const goal = Number(settings.monthlyGoal) || 0;
    const showGoal = periodMode === 'month' && goal > 0;
    const goalPct = showGoal ? Math.min(100, Math.round((sum.total / goal) * 100)) : 0;

    const avgTicket = sum.count > 0 ? sum.total / sum.count : 0;
    const filteredList = statusFilter ? entries.filter((e) => e.status === statusFilter) : [];

    container.innerHTML = `
      <div class="section-header-row">
        <div class="month-nav-group">
          <button type="button" class="icon-btn" data-report-nav="prev" aria-label="Período anterior">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <h2 class="section-title">${escapeHtml(label)}</h2>
          <button type="button" class="icon-btn" data-report-nav="next" aria-label="Próximo período">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>

        <div class="segmented-control" style="min-width:210px">
          <button type="button" class="seg-btn ${periodMode === 'month' ? 'active' : ''}" data-report-mode="month">Mês</button>
          <button type="button" class="seg-btn ${periodMode === '6m' ? 'active' : ''}" data-report-mode="6m">6 meses</button>
          <button type="button" class="seg-btn ${periodMode === 'year' ? 'active' : ''}" data-report-mode="year">Ano</button>
        </div>
      </div>

      <!-- Hero Revenue Card -->
      <div class="hero-report-card">
        <div class="hero-top">
          <div>
            <div class="hero-eyebrow">Faturamento total</div>
            <div class="hero-total">${formatCurrency(sum.total)}</div>
            ${netEstimate !== null ? `<div class="hero-net">Líquido estimado (-${taxPct}%): <strong>${formatCurrency(netEstimate)}</strong></div>` : ''}
          </div>
          <span class="badge" style="background:rgba(255,255,255,0.2);color:#fff">${sum.count} ${sum.count === 1 ? 'serviço' : 'serviços'}</span>
        </div>

        <div class="split-bar" aria-label="Proporção Fixo vs Exames">
          <div class="split-bar-fixed" style="width:${fixedPct}%"></div>
          <div class="split-bar-exams" style="width:${examsPct}%"></div>
        </div>
        <div class="split-legend">
          <span class="split-legend-item">
            <i class="swatch-tiny" style="background:#93C5FD"></i>
            Fixo: <strong>${formatCurrency(sum.fixedTotal)}</strong> (${fixedPct}%)
          </span>
          <span class="split-legend-item">
            <i class="swatch-tiny" style="background:#6EE7B7"></i>
            Exames: <strong>${formatCurrency(sum.examTotal)}</strong> (${examsPct}%)
          </span>
        </div>

        ${showGoal ? `
          <div class="goal-wrap">
            <div class="goal-row">
              <span>Meta mensal (${formatCurrency(goal)})</span>
              <strong>${goalPct}%</strong>
            </div>
            <div class="goal-track"><div class="goal-fill" style="width:${goalPct}%"></div></div>
          </div>
        ` : ''}
      </div>

      <!-- Payment Status Interactive Filter -->
      <div class="status-cards-grid">
        <button type="button" class="status-filter-card ${statusFilter === 'pago' ? 'active' : ''}" data-status-filter="pago">
          <div class="sfc-label">Recebido</div>
          <div class="sfc-val paid">${formatCurrencyCompactBRL(sum.paidTotal)}</div>
        </button>
        <button type="button" class="status-filter-card ${statusFilter === 'realizado' ? 'active' : ''}" data-status-filter="realizado">
          <div class="sfc-label">A receber</div>
          <div class="sfc-val pending">${formatCurrencyCompactBRL(sum.pendingTotal)}</div>
        </button>
        <button type="button" class="status-filter-card ${statusFilter === 'agendado' ? 'active' : ''}" data-status-filter="agendado">
          <div class="sfc-label">Agendado</div>
          <div class="sfc-val scheduled">${formatCurrencyCompactBRL(sum.scheduledTotal)}</div>
        </button>
      </div>

      ${statusFilter ? `
        <div class="report-block">
          <h3 class="block-title">
            <span>Filtro: ${STATUS_META[statusFilter].label} (${filteredList.length})</span>
            <button type="button" class="chip-mini" data-status-filter="${statusFilter}">Limpar filtro</button>
          </h3>
          ${filteredList.length === 0
            ? `<div class="empty-card"><p class="empty-desc" style="margin:0">Nenhum serviço com status "${STATUS_META[statusFilter].label}".</p></div>`
            : `<div class="entries-list">${filteredList.map((e) => {
              const c = calcEntryTotals(e);
              const sInfo = STATUS_META[e.status] || STATUS_META.agendado;
              return `
                <div class="entry-card" style="--accent:${escapeHtml(e.color || '#0D9488')}" data-edit-entry="${escapeHtml(e.id)}">
                  <div class="entry-card-top" style="margin-bottom:0">
                    <div>
                      <div class="entry-place">${escapeHtml(e.place)}</div>
                      <div class="entry-meta-row">
                        <span>${formatDateWithWeekdayPt(e.date)}</span>
                        <span>· ${e.startTime}–${e.endTime}</span>
                        <span>· ${c.exams} ex</span>
                        <span>· <strong>${formatCurrency(c.total)}</strong></span>
                      </div>
                    </div>
                    <button type="button" class="status-pill ${sInfo.badgeClass}" data-cycle-status="${escapeHtml(e.id)}">${sInfo.label}</button>
                  </div>
                </div>
              `;
            }).join('')}</div>`
          }
        </div>
      ` : ''}

      <!-- 4 Key Metrics -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Exames realizados</div>
          <div class="kpi-value">${sum.examCount}</div>
          <div class="kpi-sub">${sum.avgExamsPerUsg > 0 ? `Média ${sum.avgExamsPerUsg.toFixed(1).replace('.', ',')} / agenda` : '—'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Horas trabalhadas</div>
          <div class="kpi-value">${formatDuration(sum.totalMinutes)}</div>
          <div class="kpi-sub">${sum.usgCount} USG · ${sum.plantaoCount} plantões</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Média por hora</div>
          <div class="kpi-value">${sum.avgHourly > 0 ? formatCurrency(sum.avgHourly) : '—'}</div>
          <div class="kpi-sub">Rendimento efetivo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Média por serviço</div>
          <div class="kpi-value">${avgTicket > 0 ? formatCurrency(avgTicket) : '—'}</div>
          <div class="kpi-sub">Fixo + exames</div>
        </div>
      </div>

      <!-- Export Actions -->
      <div class="export-bar">
        <button type="button" class="btn btn-primary btn-sm flex-1" data-action="open-wa">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          WhatsApp / NF
        </button>
        <button type="button" class="btn btn-ghost btn-sm flex-1" data-action="export-csv">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Planilha CSV
        </button>
      </div>

      <!-- Breakdown by Place -->
      <div class="report-block">
        <h3 class="block-title">Desempenho por local</h3>
        ${sum.byPlace.length === 0 ? `
          <div class="empty-card">
            <p class="empty-desc" style="margin:0">Nenhum serviço lançado neste período ainda.</p>
          </div>
        ` : sum.byPlace.map((p) => `
          <div class="place-report-card" style="--accent:${escapeHtml(p.color)}">
            <div class="prc-top">
              <div class="prc-name">${escapeHtml(p.name)}</div>
              <div class="prc-total">${formatCurrency(p.total)}</div>
            </div>
            <div class="prc-stats">
              <span>${p.count} ${p.count === 1 ? 'serv.' : 'servs.'}</span>
              <span>${formatDuration(p.minutes)}</span>
              <span><strong>${p.exams}</strong> exames</span>
              <span>Fixo ${formatCurrency(p.fixedTotal)}</span>
              <span><strong>${formatCurrency(p.avgHourly)}/h</strong></span>
            </div>
            ${p.unpaidIds.length > 0 ? `
              <div class="prc-footer">
                <span style="color:var(--warning);font-weight:700">A receber: ${formatCurrency(p.pendingTotal)}</span>
                <button type="button" class="pill-btn" data-mark-paid-ids="${escapeHtml(p.unpaidIds.join(','))}">Marcar pago ✓</button>
              </div>
            ` : p.paidTotal > 0 && p.scheduledTotal === 0 ? `
              <div class="prc-footer">
                <span style="color:var(--success);font-weight:700">Tudo recebido ✓</span>
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>

      <!-- 6-Month Chart -->
      <div class="report-block">
        <h3 class="block-title">Evolução nos últimos 6 meses</h3>
        <div class="chart-card">
          ${buildSixMonthChartSVG(year, month)}
          <div class="chart-legend">
            <span class="split-legend-item"><i class="swatch-tiny" style="background:#3B82F6"></i>Valor fixo</span>
            <span class="split-legend-item"><i class="swatch-tiny" style="background:#14B8A6"></i>Produção exames</span>
          </div>
        </div>
      </div>
    `;
  }

  return { render };
}
