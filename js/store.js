import {
  calcEntryTotals,
  formatCurrency,
  formatDateWithWeekdayPt,
  formatDuration,
  MONTH_NAMES_PT,
  normalizePlaceKey,
  parseDateStr,
  STATUS_META,
  toDateStr,
  todayStr,
  TYPE_META,
  uid,
} from './utils.js';

const STORAGE_KEY = 'plantaousg_data_v1';

const DEFAULT_STATE = {
  version: 1,
  settings: {
    defaultExamRate: 40,
    monthlyGoal: 0,
    taxPercent: 0,
    theme: 'auto',
  },
  places: [],
  entries: [],
};

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {}),
      },
      places: Array.isArray(parsed.places) ? parsed.places : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch (err) {
    console.error('Erro ao ler dados salvos:', err);
    return structuredClone(DEFAULT_STATE);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Erro ao salvar dados:', err);
  }
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (e) {
      console.error('Erro no listener de estado:', e);
    }
  });
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

export function getSettings() {
  return state.settings;
}

export function updateSettings(patch) {
  state = {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
  persist();
}

/* ==================== PLACES ==================== */

export function getPlaces() {
  return [...state.places].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function getPlaceById(id) {
  return state.places.find((p) => p.id === id) || null;
}

export function findPlaceByName(name) {
  const key = normalizePlaceKey(name);
  return state.places.find((p) => normalizePlaceKey(p.name) === key) || null;
}

export function savePlace(placeData) {
  const clean = {
    id: placeData.id || uid(),
    name: String(placeData.name || '').trim(),
    type: placeData.type || 'usg',
    color: placeData.color || TYPE_META[placeData.type || 'usg'].defaultColor,
    startTime: placeData.startTime || '07:00',
    endTime: placeData.endTime || '13:00',
    fixedValue: Math.max(0, Number(placeData.fixedValue) || 0),
    examRate: placeData.examRate !== undefined && placeData.examRate !== ''
      ? Math.max(0, Number(placeData.examRate))
      : state.settings.defaultExamRate,
  };

  const idx = state.places.findIndex((p) => p.id === clean.id);
  const nextPlaces = [...state.places];
  if (idx >= 0) {
    nextPlaces[idx] = clean;
  } else {
    nextPlaces.push(clean);
  }
  state = { ...state, places: nextPlaces };
  persist();
  return clean;
}

export function deletePlace(id) {
  state = {
    ...state,
    places: state.places.filter((p) => p.id !== id),
  };
  persist();
}

/* ==================== ENTRIES ==================== */

function sortEntries(list) {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.startTime || '').localeCompare(b.startTime || '');
  });
}

export function getEntries() {
  return sortEntries(state.entries);
}

export function getEntryById(id) {
  return state.entries.find((e) => e.id === id) || null;
}

export function getEntriesByDate(dateStr) {
  return sortEntries(state.entries.filter((e) => e.date === dateStr));
}

export function getEntriesByMonth(year, monthIndex) {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  return sortEntries(state.entries.filter((e) => e.date.startsWith(prefix)));
}

export function getEntriesByYear(year) {
  const prefix = `${year}-`;
  return sortEntries(state.entries.filter((e) => e.date.startsWith(prefix)));
}

export function getEntriesLastNMonths(anchorYear, anchorMonthIndex, n = 6) {
  const start = new Date(anchorYear, anchorMonthIndex - (n - 1), 1);
  const end = new Date(anchorYear, anchorMonthIndex + 1, 0);
  const startStr = toDateStr(start);
  const endStr = toDateStr(end);
  return sortEntries(
    state.entries.filter((e) => e.date >= startStr && e.date <= endStr)
  );
}

export function saveEntry(entryData) {
  const type = entryData.type || 'usg';
  const clean = {
    id: entryData.id || uid(),
    date: entryData.date || todayStr(),
    type,
    place: String(entryData.place || '').trim(),
    color: entryData.color || TYPE_META[type].defaultColor,
    startTime: entryData.startTime || '07:00',
    endTime: entryData.endTime || '13:00',
    fixedValue: Math.max(0, Number(entryData.fixedValue) || 0),
    examCount: Math.max(0, parseInt(entryData.examCount, 10) || 0),
    examRate: entryData.examRate !== undefined && entryData.examRate !== ''
      ? Math.max(0, Number(entryData.examRate))
      : state.settings.defaultExamRate,
    status: entryData.status || 'agendado',
    notes: String(entryData.notes || '').trim(),
    updatedAt: new Date().toISOString(),
  };

  const idx = state.entries.findIndex((e) => e.id === clean.id);
  const nextEntries = [...state.entries];
  if (idx >= 0) {
    nextEntries[idx] = clean;
  } else {
    nextEntries.push(clean);
  }
  state = { ...state, entries: nextEntries };
  persist();
  return clean;
}

export function addMultipleEntries(list) {
  const prepared = list.map((entryData) => {
    const type = entryData.type || 'usg';
    return {
      id: entryData.id || uid(),
      date: entryData.date || todayStr(),
      type,
      place: String(entryData.place || '').trim(),
      color: entryData.color || TYPE_META[type].defaultColor,
      startTime: entryData.startTime || '07:00',
      endTime: entryData.endTime || '13:00',
      fixedValue: Math.max(0, Number(entryData.fixedValue) || 0),
      examCount: Math.max(0, parseInt(entryData.examCount, 10) || 0),
      examRate: entryData.examRate !== undefined && entryData.examRate !== ''
        ? Math.max(0, Number(entryData.examRate))
        : state.settings.defaultExamRate,
      status: entryData.status || 'agendado',
      notes: String(entryData.notes || '').trim(),
      updatedAt: new Date().toISOString(),
    };
  });
  state = {
    ...state,
    entries: [...state.entries, ...prepared],
  };
  persist();
  return prepared;
}

export function deleteEntry(id) {
  const removed = getEntryById(id);
  if (!removed) return null;
  state = {
    ...state,
    entries: state.entries.filter((e) => e.id !== id),
  };
  persist();
  return removed;
}

export function restoreEntry(entry) {
  if (!entry) return;
  if (getEntryById(entry.id)) return;
  state = {
    ...state,
    entries: [...state.entries, entry],
  };
  persist();
}

export function incrementEntryExams(id, delta) {
  const entry = getEntryById(id);
  if (!entry) return null;
  const nextCount = Math.max(0, (parseInt(entry.examCount, 10) || 0) + delta);
  let nextStatus = entry.status;
  // Auto-mark as 'realizado' if user logs exams on today or a past shift that was still 'agendado'
  if (nextCount > 0 && entry.status === 'agendado' && entry.date <= todayStr()) {
    nextStatus = 'realizado';
  }
  return saveEntry({
    ...entry,
    examCount: nextCount,
    status: nextStatus,
  });
}

export function cycleEntryStatus(id) {
  const entry = getEntryById(id);
  if (!entry) return null;
  const nextStatus = STATUS_META[entry.status]?.next || 'realizado';
  return saveEntry({
    ...entry,
    status: nextStatus,
  });
}

export function markEntriesPaidByPlace(entryIds) {
  const idSet = new Set(entryIds);
  let changed = 0;
  const nextEntries = state.entries.map((e) => {
    if (idSet.has(e.id) && e.status !== 'pago') {
      changed++;
      return { ...e, status: 'pago', updatedAt: new Date().toISOString() };
    }
    return e;
  });
  if (changed > 0) {
    state = { ...state, entries: nextEntries };
    persist();
  }
  return changed;
}

/* ==================== AGGREGATIONS ==================== */

export function summarizeEntries(entries) {
  let total = 0;
  let fixedTotal = 0;
  let examTotal = 0;
  let examCount = 0;
  let totalMinutes = 0;
  let paidTotal = 0;
  let pendingTotal = 0;
  let scheduledTotal = 0;
  let usgCount = 0;
  let plantaoCount = 0;
  let extraCount = 0;
  let entriesWithExams = 0;

  const byPlaceMap = new Map();

  for (const entry of entries) {
    const calc = calcEntryTotals(entry);
    total += calc.total;
    fixedTotal += calc.fixed;
    examTotal += calc.examTotal;
    examCount += calc.exams;
    totalMinutes += calc.minutes;

    if (entry.status === 'pago') paidTotal += calc.total;
    else if (entry.status === 'realizado') pendingTotal += calc.total;
    else scheduledTotal += calc.total;

    if (entry.type === 'usg') usgCount++;
    else if (entry.type === 'plantao') plantaoCount++;
    else extraCount++;

    if (calc.exams > 0 || entry.type === 'usg') entriesWithExams++;

    const placeKey = normalizePlaceKey(entry.place) || '__sem_local__';
    if (!byPlaceMap.has(placeKey)) {
      byPlaceMap.set(placeKey, {
        name: entry.place || 'Sem local',
        color: entry.color || TYPE_META[entry.type || 'usg'].defaultColor,
        count: 0,
        exams: 0,
        fixedTotal: 0,
        examTotal: 0,
        total: 0,
        minutes: 0,
        paidTotal: 0,
        pendingTotal: 0,
        scheduledTotal: 0,
        unpaidIds: [],
      });
    }
    const p = byPlaceMap.get(placeKey);
    p.count++;
    p.exams += calc.exams;
    p.fixedTotal += calc.fixed;
    p.examTotal += calc.examTotal;
    p.total += calc.total;
    p.minutes += calc.minutes;
    if (entry.status === 'pago') {
      p.paidTotal += calc.total;
    } else if (entry.status === 'realizado') {
      p.pendingTotal += calc.total;
      p.unpaidIds.push(entry.id);
    } else {
      p.scheduledTotal += calc.total;
    }
  }

  const totalHours = totalMinutes / 60;
  const avgHourly = totalHours > 0 ? total / totalHours : 0;
  const avgExamsPerUsg = entriesWithExams > 0 ? examCount / entriesWithExams : 0;

  const byPlace = Array.from(byPlaceMap.values())
    .map((p) => ({
      ...p,
      hours: p.minutes / 60,
      avgHourly: p.minutes > 0 ? p.total / (p.minutes / 60) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    count: entries.length,
    total,
    fixedTotal,
    examTotal,
    examCount,
    totalMinutes,
    totalHours,
    avgHourly,
    avgExamsPerUsg,
    paidTotal,
    pendingTotal,
    scheduledTotal,
    usgCount,
    plantaoCount,
    extraCount,
    byPlace,
  };
}

/* ==================== EXPORT (WHATSAPP, CSV, JSON) ==================== */

export function buildWhatsAppReport(entries, periodLabel, placeFilter = '__all__') {
  const filtered = placeFilter === '__all__'
    ? entries
    : entries.filter((e) => normalizePlaceKey(e.place) === normalizePlaceKey(placeFilter));

  const titlePlace = placeFilter === '__all__' ? 'Todos os locais' : placeFilter;
  const sum = summarizeEntries(filtered);

  const lines = [];
  lines.push(`*Resumo de Produção — ${periodLabel}*`);
  lines.push(`Local: ${titlePlace}`);
  lines.push('');

  if (filtered.length === 0) {
    lines.push('Nenhum serviço registrado neste período.');
    return lines.join('\n');
  }

  for (const e of filtered) {
    const c = calcEntryTotals(e);
    const typeTag = TYPE_META[e.type]?.shortLabel || 'Serviço';
    const datePart = formatDateWithWeekdayPt(e.date);
    const placePart = placeFilter === '__all__' ? ` · ${e.place}` : '';
    const detailParts = [];
    if (c.fixed > 0) detailParts.push(`Fixo ${formatCurrency(c.fixed)}`);
    if (c.exams > 0) detailParts.push(`${c.exams} ex × ${formatCurrency(c.rate)} (${formatCurrency(c.examTotal)})`);
    const detailsStr = detailParts.length > 0 ? detailParts.join(' + ') : 'Sem valor lançado';

    lines.push(`• *${datePart}* (${e.startTime}–${e.endTime}, ${formatDuration(c.minutes)}) — ${typeTag}${placePart}`);
    lines.push(`  ${detailsStr} = *${formatCurrency(c.total)}*`);
  }

  lines.push('');
  lines.push('────────────────────');
  lines.push(`Serviços: ${sum.count} | Horas: ${formatDuration(sum.totalMinutes)}`);
  if (sum.fixedTotal > 0) lines.push(`Total Fixo: ${formatCurrency(sum.fixedTotal)}`);
  if (sum.examCount > 0) lines.push(`Total Exames: ${sum.examCount} exames (${formatCurrency(sum.examTotal)})`);
  lines.push(`*TOTAL GERAL: ${formatCurrency(sum.total)}*`);

  return lines.join('\n');
}

export function buildCSV(entries) {
  const header = [
    'Data',
    'Tipo',
    'Local',
    'Início',
    'Fim',
    'Duração (h)',
    'Fixo (R$)',
    'Exames',
    'Valor/Exame (R$)',
    'Total Exames (R$)',
    'Total Geral (R$)',
    'R$/Hora',
    'Status',
    'Observações',
  ];

  const escapeCsv = (val) => {
    const s = String(val ?? '');
    if (/[;"\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const numBR = (n) => Number(n || 0).toFixed(2).replace('.', ',');

  const rows = entries.map((e) => {
    const c = calcEntryTotals(e);
    return [
      e.date,
      TYPE_META[e.type]?.label || e.type,
      e.place,
      e.startTime,
      e.endTime,
      numBR(c.hours),
      numBR(c.fixed),
      c.exams,
      numBR(c.rate),
      numBR(c.examTotal),
      numBR(c.total),
      numBR(c.hourlyRate),
      STATUS_META[e.status]?.label || e.status,
      e.notes || '',
    ].map(escapeCsv).join(';');
  });

  // UTF-8 BOM for proper accent handling in Excel on Windows
  return '\uFEFF' + [header.join(';'), ...rows].join('\r\n');
}

export function exportBackupJSON() {
  return JSON.stringify(
    {
      app: 'PlantãoUSG',
      exportedAt: new Date().toISOString(),
      ...state,
    },
    null,
    2
  );
}

export function importBackupJSON(jsonString, mode = 'replace') {
  const parsed = JSON.parse(jsonString);
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('Arquivo de backup inválido.');
  }

  const incomingPlaces = Array.isArray(parsed.places) ? parsed.places : [];
  const incomingEntries = parsed.entries;

  if (mode === 'replace') {
    state = {
      version: 1,
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {}),
      },
      places: incomingPlaces,
      entries: incomingEntries,
    };
  } else {
    const existingEntryIds = new Set(state.entries.map((e) => e.id));
    const existingPlaceKeys = new Set(state.places.map((p) => normalizePlaceKey(p.name)));
    const mergedEntries = [
      ...state.entries,
      ...incomingEntries.filter((e) => !existingEntryIds.has(e.id)),
    ];
    const mergedPlaces = [
      ...state.places,
      ...incomingPlaces.filter((p) => !existingPlaceKeys.has(normalizePlaceKey(p.name))),
    ];
    state = {
      ...state,
      places: mergedPlaces,
      entries: mergedEntries,
    };
  }

  persist();
  return {
    entriesCount: state.entries.length,
    placesCount: state.places.length,
  };
}

export function clearAllData() {
  state = structuredClone(DEFAULT_STATE);
  persist();
}

export function loadDemoData() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = todayStr();

  const places = [
    {
      id: uid(),
      name: 'Clínica Imagem Centro',
      type: 'usg',
      color: '#0D9488',
      startTime: '07:30',
      endTime: '12:30',
      fixedValue: 300,
      examRate: 40,
    },
    {
      id: uid(),
      name: 'Hospital Santa Vida',
      type: 'plantao',
      color: '#2563EB',
      startTime: '19:00',
      endTime: '07:00',
      fixedValue: 1350,
      examRate: 40,
    },
    {
      id: uid(),
      name: 'Diagnóstico Sul',
      type: 'usg',
      color: '#059669',
      startTime: '13:30',
      endTime: '18:30',
      fixedValue: 0,
      examRate: 40,
    },
  ];

  const entries = [];
  const makeDate = (year, month, day) => {
    const maxDay = new Date(year, month + 1, 0).getDate();
    return toDateStr(new Date(year, month, Math.min(day, maxDay)));
  };

  // Current month entries
  const curMonthPlan = [
    { day: 2, p: 0, exams: 18, status: 'pago', notes: 'Agenda cheia, 2 dopplers' },
    { day: 4, p: 2, exams: 24, status: 'pago', notes: '' },
    { day: 6, p: 1, exams: 6, status: 'pago', notes: 'Plantão noturno tranquilo' },
    { day: 9, p: 0, exams: 21, status: 'realizado', notes: '' },
    { day: 11, p: 2, exams: 22, status: 'realizado', notes: '' },
    { day: 14, p: 1, exams: 9, status: 'realizado', notes: '6 urgências abdominais' },
    { day: 16, p: 0, exams: 19, status: 'realizado', notes: '' },
    { day: 18, p: 2, exams: 25, status: 'realizado', notes: 'Melhor tarde do mês' },
    { day: now.getDate(), p: 0, exams: 14, status: 'realizado', notes: 'Agenda em andamento — toque em + para somar exames' },
    { day: Math.min(28, now.getDate() + 2), p: 2, exams: 0, status: 'agendado', notes: '' },
    { day: Math.min(29, now.getDate() + 4), p: 1, exams: 0, status: 'agendado', notes: 'Plantão noturno confirmado' },
  ];

  for (const item of curMonthPlan) {
    const pl = places[item.p];
    const dStr = makeDate(y, m, item.day);
    let status = item.status;
    if (dStr > today) status = 'agendado';
    entries.push({
      id: uid(),
      date: dStr,
      type: pl.type,
      place: pl.name,
      color: pl.color,
      startTime: pl.startTime,
      endTime: pl.endTime,
      fixedValue: pl.fixedValue,
      examCount: dStr > today ? 0 : item.exams,
      examRate: pl.examRate,
      status,
      notes: item.notes,
      updatedAt: new Date().toISOString(),
    });
  }

  // Previous 3 months for chart visualization
  for (let offset = 1; offset <= 3; offset++) {
    const dt = new Date(y, m - offset, 1);
    const py = dt.getFullYear();
    const pm = dt.getMonth();
    const sampleDays = [
      { day: 3, p: 0, exams: 17 + offset },
      { day: 7, p: 2, exams: 21 + offset },
      { day: 11, p: 1, exams: 7 },
      { day: 15, p: 0, exams: 20 },
      { day: 20, p: 2, exams: 23 - offset },
      { day: 24, p: 1, exams: 5 + offset },
      { day: 27, p: 0, exams: 18 },
    ];
    for (const s of sampleDays) {
      const pl = places[s.p];
      entries.push({
        id: uid(),
        date: makeDate(py, pm, s.day),
        type: pl.type,
        place: pl.name,
        color: pl.color,
        startTime: pl.startTime,
        endTime: pl.endTime,
        fixedValue: pl.fixedValue,
        examCount: s.exams,
        examRate: pl.examRate,
        status: 'pago',
        notes: '',
        updatedAt: new Date().toISOString(),
      });
    }
  }

  state = {
    version: 1,
    settings: {
      ...state.settings,
      defaultExamRate: 40,
      monthlyGoal: 15000,
    },
    places,
    entries,
  };
  persist();
}
