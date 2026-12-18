/**
 * DOM rendering module for SmartCart RiskDesk.
 * All dynamic strings are HTML-escaped before insertion.
 */

import { formatINR } from './scoring.js';

/**
 * Escapes HTML special characters to prevent XSS.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Returns HTML for a tinted risk level badge.
 * @param {'LOW'|'MEDIUM'|'HIGH'} level
 * @returns {string}
 */
export function renderRiskBadge(level) {
  const cls =
    level === 'HIGH'
      ? 'pill-risk-high'
      : level === 'MEDIUM'
        ? 'pill-risk-medium'
        : 'pill-risk-low';
  const label = level === 'HIGH' ? 'HIGH · Needs review' : level;
  return `<span class="pill ${cls}">${escapeHtml(label)}</span>`;
}

/**
 * Returns HTML for payment status text label.
 * @param {'SUCCESS'|'FAILED'|'PENDING'} status
 * @returns {string}
 */
export function renderStatusLabel(status) {
  const cls =
    status === 'SUCCESS'
      ? 'status-success'
      : status === 'FAILED'
        ? 'status-failed'
        : 'status-pending';
  return `<span class="status-label ${cls}">${escapeHtml(status)}</span>`;
}

/**
 * Renders reason chips for triggered risk rules.
 * @param {string[]} reasons
 * @returns {string}
 */
export function renderReasonChips(reasons) {
  if (!reasons || reasons.length === 0) {
    return '<div class="reason-chips"><span class="reason-chip reason-chip-none">No risk signals</span></div>';
  }
  const chips = reasons
    .map((reason) => `<span class="reason-chip">${escapeHtml(reason)}</span>`)
    .join('');
  return `<div class="reason-chips">${chips}</div>`;
}

/**
 * Renders the 5 Summary KPI cards into #kpi-grid.
 * @param {HTMLElement} container
 * @param {ReturnType<import('./report.js').buildSummary>} summary
 */
export function renderKpis(container, summary) {
  const { totalValid, statusCounts, successfulValue, successRate, riskCounts, highestValueTx } =
    summary;

  const successRateDisplay = totalValid > 0 ? `${successRate}%` : '—';
  const highestAmount = highestValueTx ? formatINR(highestValueTx.amount) : '—';
  const highestMeta = highestValueTx
    ? `${escapeHtml(highestValueTx.id)} · ${escapeHtml(highestValueTx.status)} · Regardless of status`
    : 'No valid transactions';

  container.innerHTML = `
    <article class="kpi-card">
      <span class="kpi-label">Valid Transactions</span>
      <span class="kpi-value mono">${totalValid}</span>
      <span class="kpi-detail">Unique validated records</span>
    </article>

    <article class="kpi-card">
      <span class="kpi-label">Success Rate</span>
      <span class="kpi-value mono">${successRateDisplay}</span>
      <span class="kpi-detail tabular">
        <span>Success ${statusCounts.SUCCESS}</span>
        <span aria-hidden="true">·</span>
        <span>Failed ${statusCounts.FAILED}</span>
        <span aria-hidden="true">·</span>
        <span>Pending ${statusCounts.PENDING}</span>
      </span>
    </article>

    <article class="kpi-card">
      <span class="kpi-label">Successful Payment Value</span>
      <span class="kpi-value mono">${escapeHtml(formatINR(successfulValue))}</span>
      <span class="kpi-detail">Across ${statusCounts.SUCCESS} successful order${statusCounts.SUCCESS === 1 ? '' : 's'}</span>
    </article>

    <article class="kpi-card">
      <span class="kpi-label">Risk Split (Low / Med / High)</span>
      <span class="kpi-value mono">${riskCounts.LOW} / ${riskCounts.MEDIUM} / ${riskCounts.HIGH}</span>
      <span class="kpi-detail">${riskCounts.HIGH} high-risk item${riskCounts.HIGH === 1 ? '' : 's'} in review queue</span>
    </article>

    <article class="kpi-card">
      <span class="kpi-label">Highest-Value Transaction</span>
      <span class="kpi-value mono">${escapeHtml(highestAmount)}</span>
      <span class="kpi-detail">${highestMeta}</span>
    </article>
  `;
}

/**
 * Renders the single-glance Business Summary card on Overview.
 * @param {HTMLElement} container
 * @param {ReturnType<import('./report.js').buildSummary>} summary
 * @param {Array} reviewQueue
 */
export function renderBusinessSummary(container, summary, reviewQueue) {
  const { totalValid, statusCounts, successfulValue, successRate, riskCounts, highestValueTx } =
    summary;

  const rateText = totalValid > 0 ? `${successRate}%` : '0%';
  const highestText = highestValueTx
    ? `${highestValueTx.id} (${formatINR(highestValueTx.amount)})`
    : '—';
  const queueText =
    reviewQueue.length > 0
      ? reviewQueue.map((tx) => `${tx.id} (${tx.score})`).join(' → ')
      : 'None (0 high-risk rows)';

  container.innerHTML = `
    <div class="business-summary-grid">
      <div class="bs-item">
        <span class="bs-label">Valid &amp; Unique Volume</span>
        <span class="bs-value mono">Valid ${totalValid} | Successful ${statusCounts.SUCCESS} | Failed ${statusCounts.FAILED} | Pending ${statusCounts.PENDING}</span>
      </div>
      <div class="bs-item">
        <span class="bs-label">Successful Payment Value &amp; Rate</span>
        <span class="bs-value mono">${escapeHtml(formatINR(successfulValue))} · Success rate ${rateText}</span>
      </div>
      <div class="bs-item">
        <span class="bs-label">Risk Tier Distribution</span>
        <span class="bs-value mono">Low ${riskCounts.LOW} | Medium ${riskCounts.MEDIUM} | High ${riskCounts.HIGH}</span>
      </div>
      <div class="bs-item">
        <span class="bs-label">Highest-Value Transaction</span>
        <span class="bs-value mono">${escapeHtml(highestText)}</span>
      </div>
      <div class="bs-item">
        <span class="bs-label">High-Risk Review Queue Order</span>
        <span class="bs-value mono">${escapeHtml(queueText)}</span>
      </div>
      <div class="bs-item">
        <span class="bs-label">Policy Note</span>
        <span class="bs-value">HIGH indicates manual review needed, not confirmed fraud</span>
      </div>
    </div>
  `;
}

/**
 * Renders the Risk Level Distribution SVG donut chart and legend.
 * @param {HTMLElement} container
 * @param {{ LOW: number, MEDIUM: number, HIGH: number }} riskCounts
 * @param {number} totalValid
 */
export function renderRiskChart(container, riskCounts, totalValid) {
  if (totalValid === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No data to chart</p>
        <p class="empty-state-desc">Load sample data or upload a CSV to view risk distribution.</p>
      </div>
    `;
    return;
  }

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const tiers = [
    { key: 'LOW', label: 'Low Risk (0–1)', count: riskCounts.LOW, color: 'var(--risk-low)' },
    { key: 'MEDIUM', label: 'Medium Risk (2–3)', count: riskCounts.MEDIUM, color: 'var(--risk-med)' },
    { key: 'HIGH', label: 'High Risk (4–5)', count: riskCounts.HIGH, color: 'var(--risk-high)' },
  ];

  let offset = 0;
  const circles = tiers
    .filter((t) => t.count > 0)
    .map((tier) => {
      const length = (tier.count / totalValid) * circumference;
      const dashArray = `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`;
      const dashOffset = (-offset).toFixed(2);
      offset += length;
      return `
        <circle
          cx="88"
          cy="88"
          r="${radius}"
          fill="none"
          stroke="${tier.color}"
          stroke-width="22"
          stroke-dasharray="${dashArray}"
          stroke-dashoffset="${dashOffset}"
          transform="rotate(-90 88 88)"
        >
          <title>${escapeHtml(tier.label)}: ${tier.count}</title>
        </circle>
      `;
    })
    .join('');

  const legendRows = tiers
    .map((tier) => {
      const pct = Math.round((tier.count / totalValid) * 100);
      return `
        <div class="legend-row">
          <div class="legend-top">
            <span class="legend-label">
              <span class="legend-swatch" style="background-color: ${tier.color}"></span>
              ${escapeHtml(tier.label)}
            </span>
            <span class="mono">${tier.count} (${pct}%)</span>
          </div>
          <div class="legend-bar-track" aria-hidden="true">
            <div class="legend-bar-fill" style="width: ${pct}%; background-color: ${tier.color}"></div>
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="donut-layout">
      <div class="donut-svg-wrap">
        <svg width="176" height="176" viewBox="0 0 176 176" role="img" aria-label="Risk distribution chart: Low ${riskCounts.LOW}, Medium ${riskCounts.MEDIUM}, High ${riskCounts.HIGH}">
          <circle cx="88" cy="88" r="${radius}" fill="none" stroke="var(--bg-subtle)" stroke-width="22" />
          ${circles}
        </svg>
        <div class="donut-center-label">
          <span class="donut-center-num mono">${totalValid}</span>
          <span class="donut-center-text">Valid rows</span>
        </div>
      </div>
      <div class="chart-legend">
        ${legendRows}
      </div>
    </div>
  `;
}

/**
 * Renders the Payment Status Breakdown bar chart.
 * @param {HTMLElement} container
 * @param {{ SUCCESS: number, FAILED: number, PENDING: number }} statusCounts
 * @param {{ SUCCESS: number, FAILED: number, PENDING: number }} statusValues
 * @param {number} totalValid
 */
export function renderStatusChart(container, statusCounts, statusValues, totalValid) {
  if (totalValid === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No payment records</p>
        <p class="empty-state-desc">Upload a CSV or add transactions to view status breakdown.</p>
      </div>
    `;
    return;
  }

  const statuses = [
    { key: 'SUCCESS', label: 'Successful', color: 'var(--status-success)' },
    { key: 'FAILED', label: 'Failed', color: 'var(--status-failed)' },
    { key: 'PENDING', label: 'Pending', color: 'var(--status-pending)' },
  ];

  const rows = statuses
    .map((item) => {
      const count = statusCounts[item.key];
      const value = statusValues[item.key];
      const pct = Math.round((count / totalValid) * 100);
      return `
        <div class="status-bar-item">
          <div class="status-bar-head">
            <span class="status-bar-name">${escapeHtml(item.label)}</span>
            <span class="status-bar-meta mono">${count} tx (${pct}%) · ${escapeHtml(formatINR(value))}</span>
          </div>
          <div class="status-track" role="img" aria-label="${escapeHtml(item.label)}: ${count} transactions, ${pct}%">
            <div class="status-fill" style="width: ${pct}%; background-color: ${item.color}"></div>
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `<div class="status-bars">${rows}</div>`;
}

/**
 * Renders the search quick-result banner above views when search query is non-empty.
 * @param {HTMLElement} container
 * @param {{ query: string, exactMatch: any, matches: Array }} searchResult
 */
export function renderSearchBanner(container, searchResult) {
  if (!searchResult.query) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  container.hidden = false;
  if (searchResult.exactMatch) {
    const tx = searchResult.exactMatch;
    container.innerHTML = `
      <div class="search-banner-main">
        <span class="search-banner-title mono">${escapeHtml(tx.id)}</span>
        <span class="mono">Score ${tx.score}/5, ${escapeHtml(tx.riskLevel)}</span>
        ${renderRiskBadge(tx.riskLevel)}
        <span class="search-banner-meta">
          ${escapeHtml(formatINR(tx.amount))} · ${escapeHtml(tx.status)} · ${escapeHtml(tx.reasonsText)}
        </span>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-inspect-id="${escapeHtml(tx.id)}">
          Inspect Breakdown
        </button>
      </div>
    `;
    return;
  }

  if (searchResult.matches.length > 0) {
    container.innerHTML = `
      <div class="search-banner-main">
        <span class="search-banner-title">Showing ${searchResult.matches.length} partial match${searchResult.matches.length === 1 ? '' : 'es'} for <span class="mono">${escapeHtml(searchResult.query)}</span></span>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="search-banner-main">
      <span class="search-banner-title">No transaction found for <span class="mono">${escapeHtml(searchResult.query)}</span></span>
      <span class="search-banner-meta">Check the transaction ID or clear the search filter.</span>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" data-clear-search="true">
      Clear search
    </button>
  `;
}

/**
 * Renders the sortable Transactions table.
 * @param {HTMLElement} container
 * @param {Array} rows
 * @param {{ sortBy: string, sortDir: 'asc'|'desc', emptyQuery?: string, totalValid?: number }} options
 */
export function renderTransactionsTable(
  container,
  rows,
  { sortBy, sortDir, emptyQuery = '', totalValid = 0 }
) {
  if (totalValid === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No transactions loaded</p>
        <p class="empty-state-desc">Load the sample dataset, upload a CSV batch, or add a single transaction to begin.</p>
        <button type="button" class="btn btn-primary btn-sm" data-load-sample="true">Load Sample Data</button>
      </div>
    `;
    return;
  }

  if (rows.length === 0) {
    if (emptyQuery) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No transaction found for <span class="mono">${escapeHtml(emptyQuery)}</span></p>
          <p class="empty-state-desc">No valid record matches this search and filter combination.</p>
          <button type="button" class="btn btn-secondary btn-sm" data-clear-search="true">Clear search</button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No matching transactions</p>
          <p class="empty-state-desc">Adjust your risk level or payment status filters, or import new records.</p>
        </div>
      `;
    }
    return;
  }

  const columns = [
    { key: 'id', label: 'Transaction ID', numeric: false },
    { key: 'amount', label: 'Amount (INR)', numeric: true },
    { key: 'status', label: 'Payment Status', numeric: false },
    { key: 'score', label: 'Score', numeric: true },
    { key: 'riskLevel', label: 'Risk Level', numeric: false },
  ];

  const headerCells = columns
    .map((col) => {
      const isSorted = sortBy === col.key;
      const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
      const arrow = isSorted ? (sortDir === 'asc' ? '▲' : '▼') : '↕';
      return `
        <th class="${col.numeric ? 'is-numeric' : ''}" aria-sort="${ariaSort}">
          <button type="button" class="sort-btn" data-sort="${col.key}">
            <span>${escapeHtml(col.label)}</span>
            <span class="sort-indicator" aria-hidden="true">${arrow}</span>
          </button>
        </th>
      `;
    })
    .join('');

  const bodyRows = rows
    .map(
      (tx) => `
      <tr class="is-clickable" tabindex="0" data-tx-id="${escapeHtml(tx.id)}" aria-label="Inspect transaction ${escapeHtml(tx.id)}">
        <td class="tx-id-cell mono">${escapeHtml(tx.id)}</td>
        <td class="is-numeric mono">${escapeHtml(formatINR(tx.amount))}</td>
        <td>${renderStatusLabel(tx.status)}</td>
        <td class="is-numeric mono">${tx.score}/5</td>
        <td>${renderRiskBadge(tx.riskLevel)}</td>
        <td>${renderReasonChips(tx.reasons)}</td>
        <td class="is-numeric">
          <button type="button" class="btn btn-ghost btn-sm" data-tx-id="${escapeHtml(tx.id)}">
            Details
          </button>
        </td>
      </tr>
    `
    )
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          ${headerCells}
          <th>Score Reasons</th>
          <th class="is-numeric">Action</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;
}

/**
 * Renders the High-Risk Review Queue table (used on Overview preview and Review Queue page).
 * @param {HTMLElement} container
 * @param {Array} queueRows
 */
export function renderReviewQueueTable(container, queueRows) {
  if (queueRows.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No high-risk transactions in review queue</p>
        <p class="empty-state-desc">No valid transactions currently score 4–5 (HIGH).</p>
      </div>
    `;
    return;
  }

  const bodyRows = queueRows
    .map(
      (tx) => `
      <tr class="is-clickable" tabindex="0" data-tx-id="${escapeHtml(tx.id)}" aria-label="Review transaction ${escapeHtml(tx.id)}">
        <td class="tx-id-cell mono">${escapeHtml(tx.id)}</td>
        <td class="is-numeric mono">${escapeHtml(formatINR(tx.amount))}</td>
        <td>${renderStatusLabel(tx.status)}</td>
        <td class="is-numeric mono">${tx.score}/5</td>
        <td>${renderRiskBadge(tx.riskLevel)}</td>
        <td>${renderReasonChips(tx.reasons)}</td>
        <td class="reasons-text">${escapeHtml(tx.suggestedAction)}</td>
      </tr>
    `
    )
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Transaction ID</th>
          <th class="is-numeric">Amount (INR)</th>
          <th>Payment Status</th>
          <th class="is-numeric">Score</th>
          <th>Risk Level</th>
          <th>Score Reasons</th>
          <th>Suggested Review Action</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;
}

/**
 * Renders the Rejected Records table.
 * @param {HTMLElement} container
 * @param {Array<{ rowNumber: number, rawRow: string, reason: string }>} rejectedRecords
 */
export function renderRejectedTable(container, rejectedRecords) {
  if (rejectedRecords.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">All records passed validation</p>
        <p class="empty-state-desc">Zero invalid rows or duplicate transaction IDs were detected in the active batch.</p>
      </div>
    `;
    return;
  }

  const bodyRows = rejectedRecords
    .map(
      (item) => `
      <tr>
        <td class="mono">${item.rowNumber}</td>
        <td class="mono">${escapeHtml(item.rawRow)}</td>
        <td class="reasons-text">${escapeHtml(item.reason)}</td>
      </tr>
    `
    )
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Row #</th>
          <th>Raw Input Row</th>
          <th>Rejection Reason</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;
}

/**
 * Renders the per-row Detail Drawer body.
 * @param {HTMLElement} bodyContainer
 * @param {HTMLElement} titleElement
 * @param {any} tx
 */
export function renderDetailDrawer(bodyContainer, titleElement, tx) {
  titleElement.textContent = tx.id;

  const breakdownHtml = tx.breakdown
    .map(
      (item) => `
      <li class="breakdown-item ${item.triggered ? 'is-triggered' : ''}">
        <div>
          <div>${escapeHtml(item.label)}</div>
          <div class="card-subtitle mono">Observed: ${escapeHtml(item.observed)}</div>
        </div>
        <span class="breakdown-points mono ${item.triggered ? 'is-triggered' : 'is-zero'}">
          +${item.points} / ${item.maxPoints}
        </span>
      </li>
    `
    )
    .join('');

  bodyContainer.innerHTML = `
    <div class="drawer-summary-strip">
      <div>
        <div class="fact-label">Total Risk Score</div>
        <div class="drawer-score-big mono">${tx.score}/5</div>
      </div>
      <div>${renderRiskBadge(tx.riskLevel)}</div>
    </div>

    <div class="drawer-facts">
      <div class="fact-box">
        <div class="fact-label">Amount (INR)</div>
        <div class="fact-value mono">${escapeHtml(formatINR(tx.amount))}</div>
      </div>
      <div class="fact-box">
        <div class="fact-label">Payment Status</div>
        <div class="fact-value">${renderStatusLabel(tx.status)}</div>
      </div>
      <div class="fact-box">
        <div class="fact-label">Failed Logins</div>
        <div class="fact-value mono">${tx.failedLogins}</div>
      </div>
      <div class="fact-box">
        <div class="fact-label">Device</div>
        <div class="fact-value mono">${escapeHtml(tx.device)}</div>
      </div>
    </div>

    <section>
      <h3 class="drawer-section-title">Rule-by-Rule Score Breakdown</h3>
      <ul class="breakdown-list">
        ${breakdownHtml}
      </ul>
      <p class="card-subtitle" style="margin-top: 8px;">
        Payment status (${escapeHtml(tx.status)}) is recorded for operations context and never alters the risk score.
      </p>
    </section>

    <section class="action-box">
      <h3 class="action-box-title">Suggested Action</h3>
      <p class="action-box-text">${escapeHtml(tx.suggestedAction)}</p>
    </section>
  `;
}
