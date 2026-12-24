import {
  cycleEntryStatus,
  getSettings,
  incrementEntryExams,
  loadDemoData,
  restoreEntry,
  subscribe,
  updateSettings,
} from './store.js';
import { createCalendarUI } from './ui-calendar.js';
import { createModalUI } from './ui-modal.js';
import { createReportsUI } from './ui-reports.js';
import { createSettingsAndPlacesUI } from './ui-settings.js';
import { parseDateStr, todayStr } from './utils.js';

const now = new Date();
let viewYear = now.getFullYear();
let viewMonth = now.getMonth();
let selectedDate = todayStr();
let activeTab = 'calendar';
let deferredInstallPrompt = null;

/* ==================== TOAST SYSTEM ==================== */

const toastContainer = document.getElementById('toast-container');

function showToast(message, action = null) {
  const el = document.createElement('div');
  el.className = 'toast';

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  el.appendChild(textSpan);

  if (action && action.label && typeof action.onClick === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      action.onClick();
      el.remove();
    });
    el.appendChild(btn);
  }

  toastContainer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, action ? 5200 : 3000);
}

/* ==================== THEME ==================== */

const metaThemeColor = document.getElementById('meta-theme-color');
const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const pref = getSettings().theme || 'auto';
  const isDark = pref === 'dark' || (pref === 'auto' && darkMedia.matches);
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', isDark ? '#0B1215' : '#0D9488');
  }
}

darkMedia.addEventListener('change', applyTheme);

document.getElementById('btn-theme-toggle').addEventListener('click', () => {
  const isCurrentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
  updateSettings({ theme: isCurrentlyDark ? 'light' : 'dark' });
  applyTheme();
});

/* ==================== NAVIGATION ==================== */

const fabAdd = document.getElementById('fab-add');
const fabLabel = fabAdd.querySelector('.fab-label');
const topbarSub = document.getElementById('topbar-subtitle');

const TAB_SUBTITLES = {
  calendar: 'Agenda & Produção',
  reports: 'Resumo Financeiro',
  places: 'Clínicas & Hospitais',
  settings: 'Ajustes & Backup',
};

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${tab}`);
  });
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  topbarSub.textContent = TAB_SUBTITLES[tab] || 'Agenda & Produção';

  if (tab === 'calendar') {
    fabAdd.classList.remove('hidden');
    fabLabel.textContent = 'Novo';
  } else if (tab === 'places') {
    fabAdd.classList.remove('hidden');
    fabLabel.textContent = 'Local';
  } else {
    fabAdd.classList.add('hidden');
  }

  renderAll();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

/* ==================== CONTROLLERS ==================== */

const modals = createModalUI({
  showToast,
  onEntrySaved: (dateStr) => {
    selectedDate = dateStr;
    const d = parseDateStr(dateStr);
    viewYear = d.getFullYear();
    viewMonth = d.getMonth();
    renderAll();
  },
  onEntryDeleted: (removedEntry) => {
    showToast('Serviço excluído.', {
      label: 'Desfazer',
      onClick: () => {
        restoreEntry(removedEntry);
        showToast('Serviço restaurado!');
      },
    });
  },
});

const calendarUI = createCalendarUI({
  getViewMonth: () => ({ year: viewYear, month: viewMonth }),
  setViewMonth: (y, m, newSelectedDate = null) => {
    viewYear = y;
    viewMonth = m;
    if (newSelectedDate) {
      selectedDate = newSelectedDate;
    } else {
      const sel = parseDateStr(selectedDate);
      if (sel.getFullYear() !== y || sel.getMonth() !== m) {
        selectedDate = `${y}-${String(m + 1).padStart(2, '0')}-01`;
      }
    }
    renderAll();
  },
  getSelectedDate: () => selectedDate,
  setSelectedDate: (dateStr) => {
    selectedDate = dateStr;
    calendarUI.render();
  },
  onOpenNewEntry: (dateStr, presetId) => modals.openNewEntry(dateStr, presetId),
  onOpenEditEntry: (id) => modals.openEditEntry(id),
  onQuickIncrement: (id, delta) => {
    incrementEntryExams(id, delta);
  },
  onCycleStatus: (id) => {
    const updated = cycleEntryStatus(id);
    if (updated) {
      const labels = { agendado: 'Agendado', realizado: 'A receber', pago: 'Pago ✓' };
      showToast(`Status alterado para: ${labels[updated.status]}`);
    }
  },
  onLoadDemo: () => {
    loadDemoData();
    showToast('Dados de exemplo carregados! Explore o calendário e o Resumo.');
  },
});

const reportsUI = createReportsUI({
  getViewMonth: () => ({ year: viewYear, month: viewMonth }),
  setViewMonth: (y, m) => {
    viewYear = y;
    viewMonth = m;
    renderAll();
  },
  onOpenWhatsApp: (entries, label) => modals.openWhatsAppModal(entries, label),
  onOpenEditEntry: (id) => modals.openEditEntry(id),
  onCycleStatus: (id) => {
    cycleEntryStatus(id);
  },
  showToast,
});

const settingsUI = createSettingsAndPlacesUI({
  onOpenPlaceModal: (id) => modals.openPlaceModal(id),
  onOpenNewEntry: (dateStr, presetId) => {
    switchTab('calendar');
    modals.openNewEntry(dateStr, presetId);
  },
  openConfirm: modals.openConfirm,
  applyTheme,
  showToast,
  canPromptInstall: () => Boolean(deferredInstallPrompt),
  onTriggerInstall: triggerInstallPrompt,
});

fabAdd.addEventListener('click', () => {
  if (activeTab === 'places') {
    modals.openPlaceModal(null);
  } else {
    modals.openNewEntry(selectedDate);
  }
});

function renderAll() {
  if (activeTab === 'calendar') calendarUI.render();
  if (activeTab === 'reports') reportsUI.render();
  if (activeTab === 'places') settingsUI.renderPlaces();
  if (activeTab === 'settings') settingsUI.renderSettings();
}

subscribe(renderAll);

/* ==================== PWA INSTALL & SERVICE WORKER ==================== */

const btnInstallTop = document.getElementById('btn-install-top');

async function triggerInstallPrompt() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    showToast('Instalando PlantãoUSG na sua tela inicial!');
  }
  deferredInstallPrompt = null;
  btnInstallTop.classList.add('hidden');
  if (activeTab === 'settings') settingsUI.renderSettings();
}

btnInstallTop.addEventListener('click', triggerInstallPrompt);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  btnInstallTop.classList.remove('hidden');
  if (activeTab === 'settings') settingsUI.renderSettings();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  btnInstallTop.classList.add('hidden');
  showToast('PlantãoUSG instalado com sucesso!');
  if (activeTab === 'settings') settingsUI.renderSettings();
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker não registrado:', err);
    });
  });
}

/* ==================== URL SHORTCUTS & BOOT ==================== */

applyTheme();

const params = new URLSearchParams(window.location.search);
const initialTab = params.get('tab');
const initialAction = params.get('action');

if (initialTab && ['calendar', 'reports', 'places', 'settings'].includes(initialTab)) {
  switchTab(initialTab);
} else {
  renderAll();
}

if (initialAction === 'new') {
  modals.openNewEntry(selectedDate);
}
