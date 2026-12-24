import {
  clearAllData,
  exportBackupJSON,
  getEntries,
  getPlaces,
  getSettings,
  importBackupJSON,
  loadDemoData,
  updateSettings,
} from './store.js';
import {
  calcDurationMinutes,
  escapeHtml,
  formatCurrency,
  formatDuration,
  normalizePlaceKey,
  todayStr,
  TYPE_META,
} from './utils.js';

export function createSettingsAndPlacesUI(callbacks) {
  const placesContainer = document.getElementById('places-container');
  const settingsContainer = document.getElementById('settings-container');
  const backupFileInput = document.getElementById('backup-file-input');

  /* ==================== PLACES VIEW ==================== */

  placesContainer.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="new-place"]')) {
      callbacks.onOpenPlaceModal(null);
      return;
    }
    const editBtn = e.target.closest('[data-edit-place]');
    if (editBtn) {
      callbacks.onOpenPlaceModal(editBtn.dataset.editPlace);
      return;
    }
    const launchBtn = e.target.closest('[data-launch-place]');
    if (launchBtn) {
      callbacks.onOpenNewEntry(todayStr(), launchBtn.dataset.launchPlace);
    }
  });

  function renderPlaces() {
    const places = getPlaces();
    const allEntries = getEntries();

    const usageCount = new Map();
    for (const entry of allEntries) {
      const k = normalizePlaceKey(entry.place);
      usageCount.set(k, (usageCount.get(k) || 0) + 1);
    }

    placesContainer.innerHTML = `
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Locais e modelos</h2>
          <span class="brand-sub">Salve suas clínicas e hospitais para preencher tudo em 1 toque</span>
        </div>
        <button type="button" class="pill-btn pill-primary" data-action="new-place">+ Novo local</button>
      </div>

      ${places.length === 0 ? `
        <div class="empty-card">
          <div class="empty-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>
          </div>
          <p class="empty-title">Nenhum local salvo ainda</p>
          <p class="empty-desc">Cadastre as clínicas e hospitais onde você trabalha com horário, valor fixo e taxa por exame padrão.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="new-place">+ Cadastrar primeiro local</button>
        </div>
      ` : `
        <div class="places-grid">
          ${places.map((p) => {
            const typeInfo = TYPE_META[p.type] || TYPE_META.usg;
            const { minutes, isOvernight } = calcDurationMinutes(p.startTime, p.endTime);
            const used = usageCount.get(normalizePlaceKey(p.name)) || 0;
            return `
              <div class="place-card" style="--accent:${escapeHtml(p.color)}">
                <div class="place-card-top">
                  <div>
                    <div class="entry-place">${escapeHtml(p.name)}</div>
                    <div class="entry-meta-row">
                      <span class="badge ${typeInfo.badgeClass}">${typeInfo.label}</span>
                      <span>${p.startTime}–${p.endTime}${isOvernight ? ' (+1d)' : ''} (${formatDuration(minutes)})</span>
                    </div>
                  </div>
                  <span class="badge badge-muted">${used} lanç.</span>
                </div>
                <div class="entry-meta-row">
                  <span>Fixo: <strong>${formatCurrency(p.fixedValue)}</strong></span>
                  <span>· Exame: <strong>${formatCurrency(p.examRate)}</strong></span>
                </div>
                <div class="place-card-actions">
                  <button type="button" class="btn btn-secondary btn-sm flex-1" data-launch-place="${escapeHtml(p.id)}">+ Lançar hoje</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-place="${escapeHtml(p.id)}">Editar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  /* ==================== SETTINGS VIEW ==================== */

  settingsContainer.addEventListener('submit', (e) => {
    if (e.target.id !== 'settings-finance-form') return;
    e.preventDefault();
    const rate = Math.max(0, Number(document.getElementById('set-exam-rate').value) || 0);
    const goal = Math.max(0, Number(document.getElementById('set-monthly-goal').value) || 0);
    const tax = Math.min(99, Math.max(0, Number(document.getElementById('set-tax-percent').value) || 0));

    updateSettings({
      defaultExamRate: rate,
      monthlyGoal: goal,
      taxPercent: tax,
    });
    callbacks.showToast('Configurações financeiras salvas!');
  });

  settingsContainer.addEventListener('click', async (e) => {
    const themeBtn = e.target.closest('[data-theme-choice]');
    if (themeBtn) {
      updateSettings({ theme: themeBtn.dataset.themeChoice });
      callbacks.applyTheme();
      renderSettings();
      return;
    }

    if (e.target.closest('[data-action="install-pwa"]')) {
      callbacks.onTriggerInstall();
      return;
    }

    if (e.target.closest('[data-action="export-json"]')) {
      const json = exportBackupJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plantaousg-backup-${todayStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      callbacks.showToast('Backup JSON baixado!');
      return;
    }

    if (e.target.closest('[data-action="import-json"]')) {
      backupFileInput.value = '';
      backupFileInput.click();
      return;
    }

    if (e.target.closest('[data-action="load-demo-settings"]')) {
      const hasData = getEntries().length > 0;
      if (hasData) {
        const ok = await callbacks.openConfirm(
          'Carregar dados de exemplo?',
          'Isso substituirá seus lançamentos atuais por um mês de demonstração. Faça um backup antes se precisar.',
          'Carregar exemplo'
        );
        if (!ok) return;
      }
      loadDemoData();
      callbacks.showToast('Dados de exemplo carregados!');
      return;
    }

    if (e.target.closest('[data-action="clear-all"]')) {
      const ok = await callbacks.openConfirm(
        'Apagar todos os dados?',
        'Todos os plantões, agendas e locais salvos neste aparelho serão removidos permanentemente.',
        'Apagar tudo'
      );
      if (!ok) return;
      clearAllData();
      callbacks.showToast('Todos os dados foram apagados.');
    }
  });

  backupFileInput.addEventListener('change', async () => {
    const file = backupFileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = await callbacks.openConfirm(
        'Restaurar backup?',
        'Os dados do arquivo serão mesclados com sua agenda atual (sem duplicar registros existentes).',
        'Restaurar'
      );
      if (!ok) return;
      const result = importBackupJSON(text, 'merge');
      callbacks.showToast(`Backup restaurado! (${result.entriesCount} serviços no total)`);
    } catch (err) {
      callbacks.showToast('Erro ao ler arquivo de backup JSON.');
    }
  });

  function renderSettings() {
    const settings = getSettings();
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const canInstall = callbacks.canPromptInstall();
    const totalEntries = getEntries().length;
    const totalPlaces = getPlaces().length;

    settingsContainer.innerHTML = `
      <div class="section-header-row">
        <h2 class="section-title">Ajustes e Backup</h2>
      </div>

      <div class="settings-stack">
        <!-- PWA / Android Shortcut -->
        <div class="settings-card">
          <h3>Atalho como App no Android</h3>
          <p class="settings-desc">Funciona em tela cheia, com ícone na tela inicial e acesso mesmo sem internet dentro de hospitais ou salas de USG.</p>

          ${isStandalone ? `
            <div class="pwa-badge-installed">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              <span>App instalado e rodando em modo nativo!</span>
            </div>
          ` : `
            ${canInstall ? `
              <button type="button" class="btn btn-primary" style="width:100%" data-action="install-pwa">
                Instalar PlantãoUSG na tela inicial
              </button>
            ` : ''}
            <ol class="pwa-steps">
              <li>Abra o site no <strong>Google Chrome</strong> do seu Android.</li>
              <li>Toque no menu <strong>⋮</strong> (três pontinhos no canto superior direito).</li>
              <li>Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
              <li>Confirme — o ícone do <strong>PlantãoUSG</strong> aparecerá junto aos seus outros apps!</li>
            </ol>
          `}
        </div>

        <!-- Financial Defaults -->
        <div class="settings-card">
          <h3>Valores padrão e metas</h3>
          <p class="settings-desc">O valor padrão por exame (R$ 40,00) é preenchido automaticamente em cada novo lançamento, mas você pode ajustar quando quiser.</p>
          <form id="settings-finance-form">
            <div class="form-row">
              <div class="form-group flex-1">
                <label for="set-exam-rate" class="form-label">Valor por exame (R$)</label>
                <input type="number" id="set-exam-rate" class="input input-num" min="0" step="1" value="${settings.defaultExamRate}" />
              </div>
              <div class="form-group flex-1">
                <label for="set-tax-percent" class="form-label">Imposto est. (%)</label>
                <input type="number" id="set-tax-percent" class="input input-num" min="0" max="99" step="0.5" value="${settings.taxPercent}" placeholder="Ex: 6" />
              </div>
            </div>
            <div class="form-group">
              <label for="set-monthly-goal" class="form-label">Meta mensal (R$) — deixe 0 para ocultar</label>
              <input type="number" id="set-monthly-goal" class="input input-num" min="0" step="500" value="${settings.monthlyGoal}" placeholder="Ex: 15000" />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Salvar preferências</button>
          </form>
        </div>

        <!-- Theme -->
        <div class="settings-card">
          <h3>Aparência</h3>
          <p class="settings-desc">O modo escuro é ideal para consultar a escala em plantões noturnos.</p>
          <div class="segmented-control">
            <button type="button" class="seg-btn ${settings.theme === 'auto' ? 'active' : ''}" data-theme-choice="auto">Automático</button>
            <button type="button" class="seg-btn ${settings.theme === 'light' ? 'active' : ''}" data-theme-choice="light">Claro</button>
            <button type="button" class="seg-btn ${settings.theme === 'dark' ? 'active' : ''}" data-theme-choice="dark">Escuro</button>
          </div>
        </div>

        <!-- Backup & Data -->
        <div class="settings-card">
          <h3>Backup e dados locais</h3>
          <p class="settings-desc">Seus dados ficam salvos com privacidade no aparelho (${totalEntries} serviços e ${totalPlaces} locais). Exporte um backup periodicamente ou ao trocar de celular.</p>
          <div class="settings-btn-grid">
            <button type="button" class="btn btn-secondary btn-sm" data-action="export-json">Exportar backup (.json)</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="import-json">Restaurar backup</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="load-demo-settings">Carregar dados de exemplo</button>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-action="clear-all">Apagar todos os dados</button>
          </div>
        </div>

        <div class="app-footer-info">
          PlantãoUSG v1.0 · Armazenamento offline local · Feito para agendas de USG e plantões
        </div>
      </div>
    `;
  }

  return {
    renderPlaces,
    renderSettings,
  };
}
