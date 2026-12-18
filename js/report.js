/**
 * Reporting, KPI aggregation, searching, sorting, and CSV export module
 * for SmartCart RiskDesk.
 */

import { formatINR } from './scoring.js';

const RISK_ORDER = { LOW: 1, MEDIUM: 2, HIGH: 3 };
const STATUS_ORDER = { SUCCESS: 1, PENDING: 2, FAILED: 3 };

/**
 * Computes summary KPIs strictly from valid, unique scored transactions.
 * @param {Array} scoredTransactions
 */
export function buildSummary(scoredTransactions) {
  const totalValid = scoredTransactions.length;

  const statusCounts = { SUCCESS: 0, FAILED: 0, PENDING: 0 };
  const statusValues = { SUCCESS: 0, FAILED: 0, PENDING: 0 };
  const riskCounts = { LOW: 0, MEDIUM: 0, HIGH: 0 };

  let highestValueTx = null;

  for (const tx of scoredTransactions) {
    statusCounts[tx.status] += 1;
    statusValues[tx.status] += tx.amount;
    riskCounts[tx.riskLevel] += 1;

    if (
      highestValueTx === null ||
      tx.amount > highestValueTx.amount ||
      (tx.amount === highestValueTx.amount && tx.id.localeCompare(highestValueTx.id) < 0)
    ) {
      highestValueTx = tx;
    }
  }

  const successfulValue = statusValues.SUCCESS;
  const successRate =
    totalValid > 0 ? Math.round((statusCounts.SUCCESS / totalValid) * 1000) / 10 : 0;

  return {
    totalValid,
    statusCounts,
    statusValues,
    successfulValue,
    successRate,
    riskCounts,
    highestValueTx,
  };
}

/**
 * Returns HIGH-risk transactions sorted by score descending, ties broken by ID ascending.
 * @param {Array} scoredTransactions
 */
export function getReviewQueue(scoredTransactions) {
  return scoredTransactions
    .filter((tx) => tx.riskLevel === 'HIGH')
    .slice()
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    });
}

/**
 * Case-insensitive trimmed search by transaction ID.
 * Returns exact match if present, or partial matches if query is a prefix/substring.
 * @param {Array} scoredTransactions
 * @param {string} rawQuery
 */
export function searchByTransactionId(scoredTransactions, rawQuery) {
  const normalized = String(rawQuery ?? '').trim().toUpperCase();
  if (!normalized) {
    return {
      query: '',
      exactMatch: null,
      matches: scoredTransactions,
    };
  }

  const exactMatch = scoredTransactions.find((tx) => tx.id === normalized) || null;
  const matches = exactMatch
    ? [exactMatch]
    : scoredTransactions.filter((tx) => tx.id.includes(normalized));

  return {
    query: normalized,
    exactMatch,
    matches,
  };
}

/**
 * Filters and sorts scored transactions for the Transactions table.
 * @param {Array} scoredTransactions
 * @param {{ query?: string, riskLevel?: string, status?: string, sortBy?: string, sortDir?: 'asc'|'desc' }} options
 */
export function queryTransactions(
  scoredTransactions,
  { query = '', riskLevel = 'ALL', status = 'ALL', sortBy = 'id', sortDir = 'asc' } = {}
) {
  const { matches } = searchByTransactionId(scoredTransactions, query);

  const filtered = matches.filter((tx) => {
    if (riskLevel !== 'ALL' && tx.riskLevel !== riskLevel) return false;
    if (status !== 'ALL' && tx.status !== status) return false;
    return true;
  });

  const multiplier = sortDir === 'desc' ? -1 : 1;

  return filtered.slice().sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'amount':
        cmp = a.amount - b.amount;
        break;
      case 'status':
        cmp = (STATUS_ORDER[a.status] || 0) - (STATUS_ORDER[b.status] || 0);
        break;
      case 'score':
        cmp = a.score - b.score;
        break;
      case 'riskLevel':
        cmp = (RISK_ORDER[a.riskLevel] || 0) - (RISK_ORDER[b.riskLevel] || 0);
        break;
      case 'id':
      default:
        cmp = a.id.localeCompare(b.id);
        break;
    }

    if (cmp !== 0) return cmp * multiplier;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Escapes a single CSV field cleanly.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds CSV string for the High-Risk Review Queue.
 * @param {Array} scoredTransactions
 * @returns {string}
 */
export function generateReviewQueueCsv(scoredTransactions) {
  const queue = getReviewQueue(scoredTransactions);
  const header = [
    'transaction_id',
    'amount_inr',
    'formatted_amount',
    'payment_status',
    'failed_logins',
    'device',
    'score',
    'risk_level',
    'reasons',
    'suggested_action',
  ];

  const rows = queue.map((tx) =>
    [
      tx.id,
      tx.amount,
      formatINR(tx.amount),
      tx.status,
      tx.failedLogins,
      tx.device,
      `${tx.score}/5`,
      tx.riskLevel,
      tx.reasonsText,
      tx.suggestedAction,
    ]
      .map(escapeCsvField)
      .join(',')
  );

  return [header.join(','), ...rows].join('\n');
}

/**
 * Builds CSV string for the Full Risk Report (all valid scored transactions).
 * @param {Array} scoredTransactions
 * @returns {string}
 */
export function generateFullReportCsv(scoredTransactions) {
  const sorted = queryTransactions(scoredTransactions, { sortBy: 'id', sortDir: 'asc' });
  const header = [
    'transaction_id',
    'amount_inr',
    'formatted_amount',
    'payment_status',
    'failed_logins',
    'device',
    'score',
    'risk_level',
    'reasons',
    'suggested_action',
  ];

  const rows = sorted.map((tx) =>
    [
      tx.id,
      tx.amount,
      formatINR(tx.amount),
      tx.status,
      tx.failedLogins,
      tx.device,
      `${tx.score}/5`,
      tx.riskLevel,
      tx.reasonsText,
      tx.suggestedAction,
    ]
      .map(escapeCsvField)
      .join(',')
  );

  return [header.join(','), ...rows].join('\n');
}
