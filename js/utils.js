export const MONTH_NAMES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const MONTH_SHORT_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

export const WEEKDAYS_PT = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado',
];

export const WEEKDAYS_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const COLOR_PALETTE = [
  '#0D9488', // Teal (Agenda USG)
  '#2563EB', // Azul (Plantão)
  '#D97706', // Âmbar (Extra)
  '#059669', // Esmeralda
  '#7C3AED', // Roxo
  '#E11D48', // Rosa
  '#0891B2', // Ciano
  '#475569', // Grafite
];

export const TYPE_META = {
  usg: {
    label: 'Agenda USG',
    shortLabel: 'USG',
    defaultColor: '#0D9488',
    badgeClass: 'badge-usg',
  },
  plantao: {
    label: 'Plantão',
    shortLabel: 'Plantão',
    defaultColor: '#2563EB',
    badgeClass: 'badge-plantao',
  },
  extra: {
    label: 'Extra / Sobreaviso',
    shortLabel: 'Extra',
    defaultColor: '#D97706',
    badgeClass: 'badge-extra',
  },
};

export const STATUS_META = {
  agendado: {
    label: 'Agendado',
    next: 'realizado',
    badgeClass: 'status-agendado',
  },
  realizado: {
    label: 'A receber',
    next: 'pago',
    badgeClass: 'status-realizado',
  },
  pago: {
    label: 'Pago',
    next: 'agendado',
    badgeClass: 'status-pago',
  },
};

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const brlNoDecimalsFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export function formatCurrency(value) {
  const num = Number(value) || 0;
  return brlFormatter.format(num);
}

export function formatCurrencyShort(value) {
  const num = Number(value) || 0;
  if (Math.abs(num) >= 1000) {
    const k = num / 1000;
    const formatted = k >= 10
      ? k.toFixed(0)
      : k.toFixed(1).replace('.', ',').replace(',0', '');
    return `${formatted}k`;
  }
  return `${Math.round(num)}`;
}

export function formatCurrencyCompactBRL(value) {
  const num = Number(value) || 0;
  if (Math.abs(num) >= 10000) {
    return brlNoDecimalsFormatter.format(num);
  }
  return brlFormatter.format(num);
}

export function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayStr() {
  return toDateStr(new Date());
}

export function formatFullDatePt(dateStr) {
  const d = parseDateStr(dateStr);
  const weekday = WEEKDAYS_PT[d.getDay()];
  const day = d.getDate();
  const month = MONTH_NAMES_PT[d.getMonth()];
  const currentYear = new Date().getFullYear();
  const yearSuffix = d.getFullYear() !== currentYear ? ` de ${d.getFullYear()}` : '';
  return `${weekday}, ${day} de ${month}${yearSuffix}`;
}

export function formatShortDatePt(dateStr) {
  const d = parseDateStr(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export function formatDateWithWeekdayPt(dateStr) {
  const d = parseDateStr(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const wd = WEEKDAYS_SHORT_PT[d.getDay()];
  return `${day}/${month} (${wd})`;
}

export function parseTimeToMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function calcDurationMinutes(startTime, endTime) {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (e > s) {
    return { minutes: e - s, isOvernight: false };
  }
  // Overnight shift (e.g. 19:00 -> 07:00 = 12h) or full 24h shift (07:00 -> 07:00)
  return { minutes: 1440 - s + e, isOvernight: true };
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function calcEntryTotals(entry) {
  const fixed = Math.max(0, Number(entry.fixedValue) || 0);
  const exams = Math.max(0, parseInt(entry.examCount, 10) || 0);
  const rate = entry.examRate !== undefined && entry.examRate !== null
    ? Math.max(0, Number(entry.examRate))
    : 40;
  const examTotal = exams * rate;
  const total = fixed + examTotal;
  const { minutes, isOvernight } = calcDurationMinutes(entry.startTime, entry.endTime);
  const hours = minutes / 60;
  const hourlyRate = hours > 0 ? total / hours : 0;

  return {
    fixed,
    exams,
    rate,
    examTotal,
    total,
    minutes,
    hours,
    isOvernight,
    hourlyRate,
  };
}

export function getMonthGridDays(year, monthIndex) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDow = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startDow + daysInMonth > 35 ? 42 : 35;
  const today = todayStr();

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, monthIndex, 1 - startDow + i);
    const dateStr = toDateStr(d);
    cells.push({
      dateStr,
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex && d.getFullYear() === year,
      isToday: dateStr === today,
    });
  }
  return cells;
}

export function generateRepeatDates(baseDateStr, mode) {
  const base = parseDateStr(baseDateStr);
  const dates = [baseDateStr];
  if (!mode || mode === 'none') return dates;

  if (mode === 'month_weekly') {
    const targetMonth = base.getMonth();
    let cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7);
    while (cur.getMonth() === targetMonth) {
      dates.push(toDateStr(cur));
      cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 7);
    }
  } else if (mode === '4_weeks') {
    for (let w = 1; w <= 3; w++) {
      const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + w * 7);
      dates.push(toDateStr(next));
    }
  }
  return dates;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function haptic(ms = 12) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch (_) {
    // Ignore on unsupported devices
  }
}

export function normalizePlaceKey(name) {
  return String(name || '').trim().toLowerCase();
}
