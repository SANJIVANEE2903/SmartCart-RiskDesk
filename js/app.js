/**
 * Main application controller for SmartCart RiskDesk.
 * Connects pure scoring, validation, reporting, and UI rendering modules.
 */

import { scoreTransactions, scoreTransaction } from './scoring.js';
import {
  SAMPLE_CSV_TEXT,
  BAD_SAMPLE_CSV_TEXT,
  processCsvText,
  validateSingleTransaction,
} from './validation.js';
import {
  buildSummary,
  getReviewQueue,
  searchByTransactionId,
  queryTransactions,
  generateReviewQueueCsv,
  generateFullReportCsv,
} from './report.js';
import {
  renderKpis,
  renderBusinessSummary,
  renderRiskChart,
  renderStatusChart,
  renderSearchBanner,
  renderTransactionsTable,
  renderReviewQueueTable,
  renderRejectedTable,
  renderDetailDrawer,
} from './ui.js';

const THEME_STORAGE_KEY = 'smartcart_riskdesk_theme';

const state = {
  activeView: 'overview',
  validTransactions: [],
  scoredTransactions: [],
  rejectedRecords: [],
  lastProcessedAt: null,
  searchQuery: '',
  filterRisk: 'ALL',
  filterStatus: 'ALL',
  sortBy: 'id',
  sortDir: 'asc',
  selectedTxId: null,
  lastFocusedElement: null,
};

const els = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  sidebarOpenBtn: document.getElementById('sidebar-open-btn'),
  sidebarCloseBtn: document.getElementById('sidebar-close-btn'),
  navButtons: Array.from(document.querySelectorAll('.nav-item[data-view]')),
  navCountTx: document.getElementById('nav-count-transactions'),
  navCountHigh: document.getElementById('nav-count-high'),
  navCountRejected: document.getElementById('nav-count-rejected'),

  globalSearch: document.getElementById('global-search'),
  globalSearchClear: document.getElementById('global-search-clear'),
  searchBanner: document.getElementById('search-banner'),
  lastProcessedTime: document.getElementById('last-processed-time'),

  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeIconSun: document.getElementById('theme-icon-sun'),
  themeIconMoon: document.getElementById('theme-icon-moon'),
  themeLabel: document.getElementById('theme-label'),

  views: {
    overview: document.getElementById('view-overview'),
    transactions: document.getElementById('view-transactions'),
    'review-queue': document.getElementById('view-review-queue'),
    rejected: document.getElementById('view-rejected'),
    import: document.getElementById('view-import'),
  },

  kpiGrid: document.getElementById('kpi-grid'),
  businessSummaryBody: document.getElementById('business-summary-body'),
  riskChartContainer: document.getElementById('risk-chart-container'),
  statusChartContainer: document.getElementById('status-chart-container'),
  overviewQueueContainer: document.getElementById('overview-queue-container'),

  filterRisk: document.getElementById('filter-risk'),
  filterStatus: document.getElementById('filter-status'),
  txFilterSummary: document.getElementById('tx-filter-summary'),
  btnResetFilters: document.getElementById('btn-reset-filters'),
  transactionsTableContainer: document.getElementById('transactions-table-container'),

  reviewQueueTableContainer: document.getElementById('review-queue-table-container'),
  rejectedTableContainer: document.getElementById('rejected-table-container'),

  csvDropzone: document.getElementById('csv-dropzone'),
  csvFileInput: document.getElementById('csv-file-input'),
  csvPasteInput: document.getElementById('csv-paste-input'),
  importFeedback: document.getElementById('import-feedback'),

  singleTxForm: document.getElementById('single-tx-form'),
  singleTxError: document.getElementById('single-tx-error'),
  singleTxSuccess: document.getElementById('single-tx-success'),

  drawerBackdrop: document.getElementById('drawer-backdrop'),
  detailDrawer: document.getElementById('detail-drawer'),
  drawerTitle: document.getElementById('drawer-title'),
  drawerBody: document.getElementById('drawer-body'),
  drawerCloseBtn: document.getElementById('drawer-close-btn'),
};

function formatTimestamp(date) {
  const formatted = date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return formatted.replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}

function downloadCsvFile(filename, csvContent) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  els.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
  els.themeIconSun.hidden = !isDark;
  els.themeIconMoon.hidden = isDark;
  els.themeLabel.textContent = isDark ? 'Light' : 'Dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function initTheme() {
  let saved = 'light';
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      saved = stored;
    }
  } catch {
    // Default to light
  }
  applyTheme(saved);
}

function setActiveView(viewName) {
  state.activeView = viewName;
  for (const [key, section] of Object.entries(els.views)) {
    section.hidden = key !== viewName;
  }
  for (const btn of els.navButtons) {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle('is-active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  }
  closeMobileSidebar();
}

function openMobileSidebar() {
  els.sidebar.classList.add('is-open');
  els.sidebarBackdrop.hidden = false;
  els.sidebarOpenBtn.setAttribute('aria-expanded', 'true');
}

function closeMobileSidebar() {
  els.sidebar.classList.remove('is-open');
  els.sidebarBackdrop.hidden = true;
  els.sidebarOpenBtn.setAttribute('aria-expanded', 'false');
}

function openDetailDrawer(txId) {
  const tx = state.scoredTransactions.find((item) => item.id === txId);
  if (!tx) return;
  state.selectedTxId = tx.id;
  state.lastFocusedElement = document.activeElement;
  renderDetailDrawer(els.drawerBody, els.drawerTitle, tx);
  els.drawerBackdrop.hidden = false;
  els.detailDrawer.hidden = false;
  els.drawerCloseBtn.focus();
}

function closeDetailDrawer() {
  if (els.detailDrawer.hidden) return;
  els.detailDrawer.hidden = true;
  els.drawerBackdrop.hidden = true;
  state.selectedTxId = null;
  if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
    state.lastFocusedElement.focus();
  }
}

function renderAll() {
  const summary = buildSummary(state.scoredTransactions);
  const reviewQueue = getReviewQueue(state.scoredTransactions);
  const searchResult = searchByTransactionId(state.scoredTransactions, state.searchQuery);
  const tableRows = queryTransactions(state.scoredTransactions, {
    query: state.searchQuery,
    riskLevel: state.filterRisk,
    status: state.filterStatus,
    sortBy: state.sortBy,
    sortDir: state.sortDir,
  });

  els.navCountTx.textContent = String(summary.totalValid);
  els.navCountHigh.textContent = String(summary.riskCounts.HIGH);
  els.navCountRejected.textContent = String(state.rejectedRecords.length);

  els.lastProcessedTime.textContent = state.lastProcessedAt
    ? formatTimestamp(state.lastProcessedAt)
    : 'Not processed';

  els.globalSearchClear.hidden = !state.searchQuery.trim();

  renderSearchBanner(els.searchBanner, searchResult);
  renderKpis(els.kpiGrid, summary);
  renderBusinessSummary(els.businessSummaryBody, summary, reviewQueue);
  renderRiskChart(els.riskChartContainer, summary.riskCounts, summary.totalValid);
  renderStatusChart(
    els.statusChartContainer,
    summary.statusCounts,
    summary.statusValues,
    summary.totalValid
  );
  renderReviewQueueTable(els.overviewQueueContainer, reviewQueue);
  renderReviewQueueTable(els.reviewQueueTableContainer, reviewQueue);
  renderRejectedTable(els.rejectedTableContainer, state.rejectedRecords);

  const hasFilters =
    Boolean(state.searchQuery.trim()) ||
    state.filterRisk !== 'ALL' ||
    state.filterStatus !== 'ALL';
  els.btnResetFilters.hidden = !hasFilters;
  els.txFilterSummary.textContent = `Showing ${tableRows.length} of ${summary.totalValid} valid transactions`;

  renderTransactionsTable(els.transactionsTableContainer, tableRows, {
    sortBy: state.sortBy,
    sortDir: state.sortDir,
    emptyQuery: state.searchQuery.trim().toUpperCase(),
    totalValid: summary.totalValid,
  });
}

function showImportFeedback(message, isWarning = false) {
  els.importFeedback.hidden = false;
  els.importFeedback.className = `feedback-banner ${isWarning ? 'is-warning' : 'is-success'}`;
  els.importFeedback.textContent = message;
}

function loadCsvBatch(csvText, mode = 'replace') {
  const existingIds =
    mode === 'append' ? state.validTransactions.map((tx) => tx.id) : [];
  const { valid, rejected, meta } = processCsvText(csvText, existingIds);

  if (meta.isEmpty) {
    showImportFeedback('The CSV input is empty. Existing valid data was preserved.', true);
    return;
  }

  if (meta.headerOnly) {
    showImportFeedback(
      'The CSV contains only a header row and no transactions. Existing valid data was preserved.',
      true
    );
    return;
  }

  if (meta.headerError) {
    state.rejectedRecords =
      mode === 'append' ? [...state.rejectedRecords, ...rejected] : rejected;
    renderAll();
    showImportFeedback(`${meta.headerError}. Existing valid data was preserved.`, true);
    return;
  }

  // If a bad CSV produces 0 valid rows when valid records already exist, preserve valid summary
  if (valid.length === 0 && state.validTransactions.length > 0) {
    state.rejectedRecords =
      mode === 'append' ? [...state.rejectedRecords, ...rejected] : rejected;
    renderAll();
    showImportFeedback(
      `No valid rows found in CSV (${rejected.length} row${rejected.length === 1 ? '' : 's'} rejected). Existing valid summary preserved.`,
      true
    );
    return;
  }

  if (mode === 'append') {
    state.validTransactions = [...state.validTransactions, ...valid];
    state.rejectedRecords = [...state.rejectedRecords, ...rejected];
  } else {
    state.validTransactions = valid;
    state.rejectedRecords = rejected;
  }

  state.scoredTransactions = scoreTransactions(state.validTransactions);
  state.lastProcessedAt = new Date();
  renderAll();

  const summaryMsg =
    rejected.length > 0
      ? `Processed ${valid.length} valid record${valid.length === 1 ? '' : 's'}; rejected ${rejected.length} row${rejected.length === 1 ? '' : 's'} (see Rejected Records).`
      : `Loaded ${valid.length} valid transaction${valid.length === 1 ? '' : 's'} with 0 rejections.`;
  showImportFeedback(summaryMsg, rejected.length > 0);
}

function loadSampleData() {
  const { valid, rejected } = processCsvText(SAMPLE_CSV_TEXT);
  state.validTransactions = valid;
  state.rejectedRecords = rejected;
  state.scoredTransactions = scoreTransactions(valid);
  state.lastProcessedAt = new Date();
  els.importFeedback.hidden = true;
  renderAll();
}

function clearAllData() {
  closeDetailDrawer();
  state.validTransactions = [];
  state.scoredTransactions = [];
  state.rejectedRecords = [];
  state.lastProcessedAt = null;
  state.searchQuery = '';
  state.filterRisk = 'ALL';
  state.filterStatus = 'ALL';
  els.globalSearch.value = '';
  els.filterRisk.value = 'ALL';
  els.filterStatus.value = 'ALL';
  els.csvPasteInput.value = '';
  els.singleTxError.hidden = true;
  els.singleTxSuccess.hidden = true;
  showImportFeedback('Dataset cleared. Load sample data, upload a CSV, or add a transaction.', false);
  renderAll();
}

function getSelectedImportMode() {
  const checked = document.querySelector('input[name="import-mode"]:checked');
  return checked ? checked.value : 'replace';
}

function handleCsvFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    loadCsvBatch(String(reader.result ?? ''), getSelectedImportMode());
  };
  reader.readAsText(file);
}

function bindEvents() {
  // Navigation
  for (const btn of els.navButtons) {
    btn.addEventListener('click', () => {
      setActiveView(btn.dataset.view);
    });
  }

  els.sidebarOpenBtn.addEventListener('click', openMobileSidebar);
  els.sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
  els.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  // Theme toggle
  els.themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Global search
  els.globalSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderAll();
  });

  els.globalSearchClear.addEventListener('click', () => {
    state.searchQuery = '';
    els.globalSearch.value = '';
    els.globalSearch.focus();
    renderAll();
  });

  // Search banner delegated clicks
  els.searchBanner.addEventListener('click', (e) => {
    const inspectBtn = e.target.closest('[data-inspect-id]');
    if (inspectBtn) {
      openDetailDrawer(inspectBtn.dataset.inspectId);
      return;
    }
    if (e.target.closest('[data-clear-search]')) {
      state.searchQuery = '';
      els.globalSearch.value = '';
      renderAll();
    }
  });

  // Filters
  els.filterRisk.addEventListener('change', (e) => {
    state.filterRisk = e.target.value;
    renderAll();
  });

  els.filterStatus.addEventListener('change', (e) => {
    state.filterStatus = e.target.value;
    renderAll();
  });

  els.btnResetFilters.addEventListener('click', () => {
    state.searchQuery = '';
    state.filterRisk = 'ALL';
    state.filterStatus = 'ALL';
    els.globalSearch.value = '';
    els.filterRisk.value = 'ALL';
    els.filterStatus.value = 'ALL';
    renderAll();
  });

  // Table sort, empty action, & row inspect (Transactions table)
  els.transactionsTableContainer.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      const col = sortBtn.dataset.sort;
      if (state.sortBy === col) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortBy = col;
        state.sortDir = col === 'score' || col === 'amount' ? 'desc' : 'asc';
      }
      renderAll();
      return;
    }

    if (e.target.closest('[data-clear-search]')) {
      state.searchQuery = '';
      els.globalSearch.value = '';
      renderAll();
      return;
    }

    if (e.target.closest('[data-load-sample]')) {
      loadSampleData();
      return;
    }

    const row = e.target.closest('[data-tx-id]');
    if (row) {
      openDetailDrawer(row.dataset.txId);
    }
  });

  // Keyboard activation for table rows
  function handleTableKeydown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      const row = e.target.closest('tr[data-tx-id]');
      if (row) {
        e.preventDefault();
        openDetailDrawer(row.dataset.txId);
      }
    }
  }

  els.transactionsTableContainer.addEventListener('keydown', handleTableKeydown);
  els.overviewQueueContainer.addEventListener('keydown', handleTableKeydown);
  els.reviewQueueTableContainer.addEventListener('keydown', handleTableKeydown);

  // Queue row clicks
  els.overviewQueueContainer.addEventListener('click', (e) => {
    const row = e.target.closest('[data-tx-id]');
    if (row) openDetailDrawer(row.dataset.txId);
  });

  els.reviewQueueTableContainer.addEventListener('click', (e) => {
    const row = e.target.closest('[data-tx-id]');
    if (row) openDetailDrawer(row.dataset.txId);
  });

  // Detail Drawer close & global keyboard shortcuts (Esc and "/")
  els.drawerCloseBtn.addEventListener('click', closeDetailDrawer);
  els.drawerBackdrop.addEventListener('click', closeDetailDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDetailDrawer();
      closeMobileSidebar();
      return;
    }
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')
    ) {
      e.preventDefault();
      els.globalSearch.focus();
      els.globalSearch.select();
    }
  });

  // Overview & View Shortcut Buttons
  document.getElementById('btn-view-all-queue').addEventListener('click', () => {
    setActiveView('review-queue');
  });
  document.getElementById('btn-go-import-tx').addEventListener('click', () => {
    setActiveView('import');
  });
  document.getElementById('btn-go-import-rejected').addEventListener('click', () => {
    setActiveView('import');
  });
  document.getElementById('btn-load-sample-overview').addEventListener('click', loadSampleData);
  document.getElementById('btn-load-sample-import').addEventListener('click', loadSampleData);
  document.getElementById('btn-clear-data-overview').addEventListener('click', clearAllData);
  document.getElementById('btn-clear-data-import').addEventListener('click', clearAllData);

  // Exports
  const exportQueueHandler = () => {
    downloadCsvFile('smartcart-review-queue.csv', generateReviewQueueCsv(state.scoredTransactions));
  };
  const exportFullHandler = () => {
    downloadCsvFile('smartcart-full-report.csv', generateFullReportCsv(state.scoredTransactions));
  };

  document.getElementById('topbar-export-btn').addEventListener('click', exportQueueHandler);
  document.getElementById('btn-export-queue-view').addEventListener('click', exportQueueHandler);
  document.getElementById('btn-export-full-overview').addEventListener('click', exportFullHandler);
  document.getElementById('btn-export-full-tx').addEventListener('click', exportFullHandler);

  // CSV Dropzone & Input
  els.csvDropzone.addEventListener('click', () => els.csvFileInput.click());
  els.csvDropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.csvFileInput.click();
    }
  });

  els.csvFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    handleCsvFile(file);
    els.csvFileInput.value = '';
  });

  els.csvDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.csvDropzone.classList.add('is-dragover');
  });

  els.csvDropzone.addEventListener('dragleave', () => {
    els.csvDropzone.classList.remove('is-dragover');
  });

  els.csvDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.csvDropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    handleCsvFile(file);
  });

  document.getElementById('btn-process-pasted-csv').addEventListener('click', () => {
    const text = els.csvPasteInput.value;
    loadCsvBatch(text, getSelectedImportMode());
  });

  document.getElementById('btn-load-validation-demo').addEventListener('click', () => {
    els.csvPasteInput.value = BAD_SAMPLE_CSV_TEXT;
    loadCsvBatch(BAD_SAMPLE_CSV_TEXT, 'replace');
  });

  // Single Transaction Form
  els.singleTxForm.addEventListener('submit', (e) => {
    e.preventDefault();
    els.singleTxError.hidden = true;
    els.singleTxSuccess.hidden = true;

    const formData = new FormData(els.singleTxForm);
    const payload = {
      id: formData.get('id'),
      amount: formData.get('amount'),
      status: formData.get('status'),
      failedLogins: formData.get('failedLogins'),
      device: formData.get('device'),
    };

    const existingIds = state.validTransactions.map((tx) => tx.id);
    const validation = validateSingleTransaction(payload, existingIds);

    if (!validation.ok) {
      els.singleTxError.textContent = validation.reason;
      els.singleTxError.hidden = false;
      return;
    }

    const validTx = validation.value;
    const scored = scoreTransaction(validTx);
    state.validTransactions = [...state.validTransactions, validTx];
    state.scoredTransactions = [...state.scoredTransactions, scored];
    state.lastProcessedAt = new Date();
    renderAll();

    els.singleTxSuccess.textContent = `Added ${scored.id} — Score ${scored.score}/5 (${scored.riskLevel}).`;
    els.singleTxSuccess.hidden = false;
    els.singleTxForm.reset();
  });

  document.getElementById('btn-clear-tx-form').addEventListener('click', () => {
    els.singleTxError.hidden = true;
    els.singleTxSuccess.hidden = true;
  });
}

function init() {
  initTheme();
  bindEvents();
  loadSampleData();
}

init();
