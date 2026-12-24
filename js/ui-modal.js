import {
  addMultipleEntries,
  buildWhatsAppReport,
  deleteEntry,
  deletePlace,
  findPlaceByName,
  getEntryById,
  getPlaceById,
  getPlaces,
  getSettings,
  saveEntry,
  savePlace,
} from './store.js';
import {
  calcDurationMinutes,
  calcEntryTotals,
  COLOR_PALETTE,
  escapeHtml,
  formatCurrency,
  formatDuration,
  generateRepeatDates,
  haptic,
  todayStr,
  TYPE_META,
} from './utils.js';

export function createModalUI({ showToast, onEntrySaved, onEntryDeleted }) {
  // Entry modal elements
  const entryModal = document.getElementById('entry-modal');
  const entryForm = document.getElementById('entry-form');
  const entryTitle = document.getElementById('entry-modal-title');
  const entryIdEl = document.getElementById('entry-id');
  const placeChipsWrap = document.getElementById('entry-place-chips-wrap');
  const placeChipsEl = document.getElementById('entry-place-chips');
  const typeGroup = document.getElementById('entry-type-group');
  const placeInput = document.getElementById('entry-place');
  const placesDatalist = document.getElementById('places-datalist');
  const dateInput = document.getElementById('entry-date');
  const startInput = document.getElementById('entry-start');
  const endInput = document.getElementById('entry-end');
  const durationBadge = document.getElementById('entry-duration-badge');
  const fixedInput = document.getElementById('entry-fixed');
  const examsInput = document.getElementById('entry-exams');
  const rateInput = document.getElementById('entry-rate');
  const liveBreakdown = document.getElementById('live-breakdown');
  const liveTotal = document.getElementById('live-total');
  const liveHourly = document.getElementById('live-hourly');
  const statusInput = document.getElementById('entry-status');
  const colorPicker = document.getElementById('entry-color-picker');
  const repeatGroup = document.getElementById('entry-repeat-group');
  const repeatSelect = document.getElementById('entry-repeat');
  const savePlaceRow = document.getElementById('save-place-row');
  const savePlaceCheck = document.getElementById('entry-save-place');
  const notesInput = document.getElementById('entry-notes');
  const btnDeleteEntry = document.getElementById('btn-delete-entry');
  const btnDuplicateEntry = document.getElementById('btn-duplicate-entry');

  // Place modal elements
  const placeModal = document.getElementById('place-modal');
  const placeForm = document.getElementById('place-form');
  const placeTitle = document.getElementById('place-modal-title');
  const placeIdEl = document.getElementById('place-id');
  const placeNameEl = document.getElementById('place-name');
  const placeTypeEl = document.getElementById('place-type');
  const placeColorPicker = document.getElementById('place-color-picker');
  const placeStartEl = document.getElementById('place-start');
  const placeEndEl = document.getElementById('place-end');
  const placeFixedEl = document.getElementById('place-fixed');
  const placeRateEl = document.getElementById('place-rate');
  const btnDeletePlace = document.getElementById('btn-delete-place');

  // WhatsApp modal elements
  const waModal = document.getElementById('whatsapp-modal');
  const waFilter = document.getElementById('wa-place-filter');
  const waPreview = document.getElementById('wa-preview-text');
  const btnWaCopy = document.getElementById('btn-wa-copy');
  const btnWaShare = document.getElementById('btn-wa-share');

  // Confirm modal elements
  const confirmModal = document.getElementById('confirm-modal');
  const confirmTitleEl = document.getElementById('confirm-title');
  const confirmMsgEl = document.getElementById('confirm-message');
  const confirmCancelBtn = document.getElementById('confirm-cancel');
  const confirmOkBtn = document.getElementById('confirm-ok');

  let currentEntryType = 'usg';
  let currentEntryColor = COLOR_PALETTE[0];
  let currentPlaceColor = COLOR_PALETTE[0];
  let waContext = { entries: [], periodLabel: '' };
  let confirmResolver = null;

  /* ==================== HELPERS ==================== */

  function openModal(el) {
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(el) {
    el.classList.add('hidden');
    if (document.querySelectorAll('.modal-backdrop:not(.hidden)').length === 0) {
      document.body.style.overflow = '';
    }
  }

  function renderSwatches(container, selectedColor, onSelect) {
    container.innerHTML = COLOR_PALETTE.map((hex) => `
      <button type="button" class="color-swatch ${hex === selectedColor ? 'active' : ''}" data-color="${hex}" style="background:${hex}" aria-label="Cor ${hex}"></button>
    `).join('');
    container.onclick = (e) => {
      const btn = e.target.closest('.color-swatch');
      if (!btn) return;
      onSelect(btn.dataset.color);
      renderSwatches(container, btn.dataset.color, onSelect);
    };
  }

  function setEntryType(type, updateColorIfDefault = false) {
    currentEntryType = type;
    typeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.type === type);
    });
    if (updateColorIfDefault) {
      currentEntryColor = TYPE_META[type]?.defaultColor || COLOR_PALETTE[0];
      renderSwatches(colorPicker, currentEntryColor, (c) => { currentEntryColor = c; });
    }
    updateLiveCalc();
  }

  function updateLiveCalc() {
    const startTime = startInput.value || '07:00';
    const endTime = endInput.value || '13:00';
    const { minutes, isOvernight } = calcDurationMinutes(startTime, endTime);
    durationBadge.textContent = `${formatDuration(minutes)}${isOvernight ? ' (+1 dia)' : ''}`;

    const calc = calcEntryTotals({
      startTime,
      endTime,
      fixedValue: fixedInput.value,
      examCount: examsInput.value,
      examRate: rateInput.value,
    });

    liveBreakdown.textContent = `Fixo ${formatCurrency(calc.fixed)} + ${calc.exams} ex × ${formatCurrency(calc.rate)} (${formatCurrency(calc.examTotal)})`;
    liveTotal.textContent = formatCurrency(calc.total);
    liveHourly.textContent = calc.hourlyRate > 0 ? `${formatCurrency(calc.hourlyRate)}/h` : '—';
  }

  function populateSavedPlaceChips(activePlaceId = null) {
    const places = getPlaces();
    placesDatalist.innerHTML = places.map((p) => `<option value="${escapeHtml(p.name)}"></option>`).join('');
    if (places.length === 0) {
      placeChipsWrap.classList.add('hidden');
      return;
    }
    placeChipsWrap.classList.remove('hidden');
    placeChipsEl.innerHTML = places.map((p) => `
      <button type="button" class="place-chip ${p.id === activePlaceId ? 'active' : ''}" data-preset-id="${escapeHtml(p.id)}">
        <span class="dot" style="background:${escapeHtml(p.color)}"></span>
        <span>${escapeHtml(p.name)}</span>
      </button>
    `).join('');
  }

  function applyPlacePreset(place) {
    if (!place) return;
    placeInput.value = place.name;
    setEntryType(place.type || 'usg', false);
    currentEntryColor = place.color || TYPE_META[place.type || 'usg'].defaultColor;
    renderSwatches(colorPicker, currentEntryColor, (c) => { currentEntryColor = c; });
    startInput.value = place.startTime || '07:00';
    endInput.value = place.endTime || '13:00';
    fixedInput.value = place.fixedValue || 0;
    rateInput.value = place.examRate ?? getSettings().defaultExamRate;
    savePlaceCheck.checked = false;
    placeChipsEl.querySelectorAll('.place-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.presetId === place.id);
    });
    updateLiveCalc();
  }

  /* ==================== ENTRY MODAL EVENTS ==================== */

  typeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    setEntryType(btn.dataset.type, true);
  });

  placeChipsEl.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-preset-id]');
    if (!chip) return;
    haptic(8);
    applyPlacePreset(getPlaceById(chip.dataset.presetId));
  });

  document.getElementById('quick-time-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip-mini');
    if (!chip) return;
    haptic(8);
    startInput.value = chip.dataset.start;
    endInput.value = chip.dataset.end;
    updateLiveCalc();
  });

  document.getElementById('btn-exam-minus').addEventListener('click', () => {
    haptic(10);
    const val = Math.max(0, (parseInt(examsInput.value, 10) || 0) - 1);
    examsInput.value = val;
    updateLiveCalc();
  });

  document.getElementById('btn-exam-plus').addEventListener('click', () => {
    haptic(10);
    const val = Math.max(0, (parseInt(examsInput.value, 10) || 0) + 1);
    examsInput.value = val;
    updateLiveCalc();
  });

  entryForm.querySelectorAll('[data-add-exams]').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic(10);
      const add = Number(btn.dataset.addExams);
      examsInput.value = Math.max(0, (parseInt(examsInput.value, 10) || 0) + add);
      updateLiveCalc();
    });
  });

  [startInput, endInput, fixedInput, examsInput, rateInput].forEach((el) => {
    el.addEventListener('input', updateLiveCalc);
    el.addEventListener('change', updateLiveCalc);
  });

  dateInput.addEventListener('change', () => {
    // Only auto-adjust status on brand new entry
    if (!entryIdEl.value) {
      statusInput.value = dateInput.value > todayStr() ? 'agendado' : 'realizado';
    }
  });

  entryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const placeName = placeInput.value.trim();
    if (!placeName) {
      placeInput.focus();
      showToast('Informe o nome do local ou clínica.');
      return;
    }

    const baseData = {
      type: currentEntryType,
      place: placeName,
      color: currentEntryColor,
      date: dateInput.value || todayStr(),
      startTime: startInput.value || '07:00',
      endTime: endInput.value || '13:00',
      fixedValue: Math.max(0, Number(fixedInput.value) || 0),
      examCount: Math.max(0, parseInt(examsInput.value, 10) || 0),
      examRate: rateInput.value !== '' ? Math.max(0, Number(rateInput.value)) : getSettings().defaultExamRate,
      status: statusInput.value || 'agendado',
      notes: notesInput.value.trim(),
    };

    const editingId = entryIdEl.value;

    if (editingId) {
      const saved = saveEntry({ ...baseData, id: editingId });
      closeModal(entryModal);
      onEntrySaved(saved.date);
      showToast('Serviço atualizado!');
      return;
    }

    // Save place as quick template if requested and doesn't already exist
    if (savePlaceCheck.checked && !findPlaceByName(placeName)) {
      savePlace({
        name: placeName,
        type: baseData.type,
        color: baseData.color,
        startTime: baseData.startTime,
        endTime: baseData.endTime,
        fixedValue: baseData.fixedValue,
        examRate: baseData.examRate,
      });
    }

    const repeatDates = generateRepeatDates(baseData.date, repeatSelect.value);
    if (repeatDates.length === 1) {
      const saved = saveEntry(baseData);
      closeModal(entryModal);
      onEntrySaved(saved.date);
      showToast('Serviço adicionado!');
    } else {
      const today = todayStr();
      const batch = repeatDates.map((d, idx) => ({
        ...baseData,
        date: d,
        // Future repeated shifts start with 0 exams and status 'agendado'
        examCount: idx === 0 ? baseData.examCount : (d > today ? 0 : baseData.examCount),
        status: idx === 0 ? baseData.status : (d > today ? 'agendado' : baseData.status),
      }));
      addMultipleEntries(batch);
      closeModal(entryModal);
      onEntrySaved(baseData.date);
      showToast(`${batch.length} datas adicionadas na agenda!`);
    }
  });

  btnDeleteEntry.addEventListener('click', () => {
    const id = entryIdEl.value;
    if (!id) return;
    const removed = deleteEntry(id);
    closeModal(entryModal);
    if (removed) {
      onEntryDeleted(removed);
    }
  });

  btnDuplicateEntry.addEventListener('click', () => {
    entryIdEl.value = '';
    entryTitle.textContent = 'Duplicar serviço';
    examsInput.value = '0';
    repeatGroup.classList.remove('hidden');
    repeatSelect.value = 'none';
    savePlaceRow.classList.add('hidden');
    btnDeleteEntry.classList.add('hidden');
    btnDuplicateEntry.classList.add('hidden');
    updateLiveCalc();
    dateInput.focus();
    showToast('Escolha a nova data e salve.');
  });

  /* ==================== PLACE MODAL EVENTS ==================== */

  placeTypeEl.addEventListener('change', () => {
    if (!placeIdEl.value) {
      currentPlaceColor = TYPE_META[placeTypeEl.value]?.defaultColor || COLOR_PALETTE[0];
      renderSwatches(placeColorPicker, currentPlaceColor, (c) => { currentPlaceColor = c; });
    }
  });

  placeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = placeNameEl.value.trim();
    if (!name) {
      placeNameEl.focus();
      showToast('Digite o nome da clínica ou hospital.');
      return;
    }

    savePlace({
      id: placeIdEl.value || undefined,
      name,
      type: placeTypeEl.value,
      color: currentPlaceColor,
      startTime: placeStartEl.value || '07:00',
      endTime: placeEndEl.value || '13:00',
      fixedValue: Math.max(0, Number(placeFixedEl.value) || 0),
      examRate: placeRateEl.value !== '' ? Math.max(0, Number(placeRateEl.value)) : getSettings().defaultExamRate,
    });

    closeModal(placeModal);
    showToast(placeIdEl.value ? 'Local atualizado!' : 'Local salvo como modelo!');
  });

  btnDeletePlace.addEventListener('click', async () => {
    const id = placeIdEl.value;
    if (!id) return;
    const ok = await openConfirm('Excluir local?', 'Os serviços já registrados neste local continuam salvos no calendário.');
    if (!ok) return;
    deletePlace(id);
    closeModal(placeModal);
    showToast('Local removido.');
  });

  /* ==================== WHATSAPP MODAL EVENTS ==================== */

  function refreshWhatsAppPreview() {
    waPreview.textContent = buildWhatsAppReport(
      waContext.entries,
      waContext.periodLabel,
      waFilter.value
    );
  }

  waFilter.addEventListener('change', refreshWhatsAppPreview);

  btnWaCopy.addEventListener('click', async () => {
    const text = waPreview.textContent;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumo copiado! Cole no WhatsApp ou e-mail.');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('Resumo copiado!');
    }
  });

  btnWaShare.addEventListener('click', async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `Resumo PlantãoUSG — ${waContext.periodLabel}`,
        text: waPreview.textContent,
      });
    } catch (_) {
      // User dismissed share sheet
    }
  });

  /* ==================== CONFIRM MODAL ==================== */

  function openConfirm(title, message, okLabel = 'Confirmar') {
    confirmTitleEl.textContent = title;
    confirmMsgEl.textContent = message;
    confirmOkBtn.textContent = okLabel;
    openModal(confirmModal);
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  confirmCancelBtn.addEventListener('click', () => {
    closeModal(confirmModal);
    if (confirmResolver) confirmResolver(false);
    confirmResolver = null;
  });

  confirmOkBtn.addEventListener('click', () => {
    closeModal(confirmModal);
    if (confirmResolver) confirmResolver(true);
    confirmResolver = null;
  });

  /* ==================== GLOBAL CLOSE HANDLERS ==================== */

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [entryModal, placeModal, waModal, confirmModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(backdrop);
        if (backdrop === confirmModal && confirmResolver) {
          confirmResolver(false);
          confirmResolver = null;
        }
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    [confirmModal, waModal, placeModal, entryModal].forEach((m) => {
      if (!m.classList.contains('hidden')) {
        closeModal(m);
        if (m === confirmModal && confirmResolver) {
          confirmResolver(false);
          confirmResolver = null;
        }
      }
    });
  });

  /* ==================== PUBLIC API ==================== */

  function openNewEntry(dateStr, placePresetId = null) {
    const settings = getSettings();
    const targetDate = dateStr || todayStr();

    entryIdEl.value = '';
    entryTitle.textContent = 'Novo serviço';
    placeInput.value = '';
    dateInput.value = targetDate;
    startInput.value = '07:00';
    endInput.value = '13:00';
    fixedInput.value = '';
    examsInput.value = '0';
    rateInput.value = settings.defaultExamRate;
    statusInput.value = targetDate > todayStr() ? 'agendado' : 'realizado';
    notesInput.value = '';
    repeatSelect.value = 'none';
    savePlaceCheck.checked = false;

    repeatGroup.classList.remove('hidden');
    savePlaceRow.classList.remove('hidden');
    btnDeleteEntry.classList.add('hidden');
    btnDuplicateEntry.classList.add('hidden');

    setEntryType('usg', true);
    populateSavedPlaceChips(placePresetId);

    if (placePresetId) {
      applyPlacePreset(getPlaceById(placePresetId));
    } else {
      updateLiveCalc();
    }

    openModal(entryModal);
  }

  function openEditEntry(id) {
    const entry = getEntryById(id);
    if (!entry) return;

    entryIdEl.value = entry.id;
    entryTitle.textContent = 'Editar serviço';
    placeInput.value = entry.place || '';
    dateInput.value = entry.date;
    startInput.value = entry.startTime || '07:00';
    endInput.value = entry.endTime || '13:00';
    fixedInput.value = entry.fixedValue || 0;
    examsInput.value = entry.examCount || 0;
    rateInput.value = entry.examRate ?? getSettings().defaultExamRate;
    statusInput.value = entry.status || 'agendado';
    notesInput.value = entry.notes || '';

    currentEntryColor = entry.color || TYPE_META[entry.type || 'usg'].defaultColor;
    setEntryType(entry.type || 'usg', false);
    renderSwatches(colorPicker, currentEntryColor, (c) => { currentEntryColor = c; });

    repeatGroup.classList.add('hidden');
    savePlaceRow.classList.add('hidden');
    btnDeleteEntry.classList.remove('hidden');
    btnDuplicateEntry.classList.remove('hidden');

    populateSavedPlaceChips(null);
    updateLiveCalc();
    openModal(entryModal);
  }

  function openPlaceModal(id = null) {
    const place = id ? getPlaceById(id) : null;
    const settings = getSettings();

    if (place) {
      placeIdEl.value = place.id;
      placeTitle.textContent = 'Editar local';
      placeNameEl.value = place.name;
      placeTypeEl.value = place.type || 'usg';
      placeStartEl.value = place.startTime || '07:00';
      placeEndEl.value = place.endTime || '13:00';
      placeFixedEl.value = place.fixedValue || 0;
      placeRateEl.value = place.examRate ?? settings.defaultExamRate;
      currentPlaceColor = place.color || TYPE_META[place.type || 'usg'].defaultColor;
      btnDeletePlace.classList.remove('hidden');
    } else {
      placeIdEl.value = '';
      placeTitle.textContent = 'Novo local / modelo';
      placeNameEl.value = '';
      placeTypeEl.value = 'usg';
      placeStartEl.value = '07:00';
      placeEndEl.value = '13:00';
      placeFixedEl.value = '0';
      placeRateEl.value = settings.defaultExamRate;
      currentPlaceColor = COLOR_PALETTE[0];
      btnDeletePlace.classList.add('hidden');
    }

    renderSwatches(placeColorPicker, currentPlaceColor, (c) => { currentPlaceColor = c; });
    openModal(placeModal);
    setTimeout(() => placeNameEl.focus(), 60);
  }

  function openWhatsAppModal(entries, periodLabel) {
    waContext = { entries, periodLabel };
    const uniquePlaces = Array.from(new Set(entries.map((e) => e.place).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));

    waFilter.innerHTML = `<option value="__all__">Todos os locais (${entries.length})</option>` +
      uniquePlaces.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');

    btnWaShare.classList.toggle('hidden', typeof navigator.share !== 'function');
    refreshWhatsAppPreview();
    openModal(waModal);
  }

  return {
    openNewEntry,
    openEditEntry,
    openPlaceModal,
    openWhatsAppModal,
    openConfirm,
  };
}
