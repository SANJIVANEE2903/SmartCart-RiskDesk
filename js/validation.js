/**
 * Validation, CSV parsing, and duplicate handling module for SmartCart RiskDesk.
 *
 * Rules:
 *   - Reject missing/empty IDs
 *   - Accept amounts like "10,000" or "₹10000" by stripping commas, ₹, and spaces
 *   - Reject negative, empty, or non-numeric ("abc") amounts
 *   - Accept payment status (SUCCESS, FAILED, PENDING) and device (KNOWN, NEW) case-insensitively and normalize to uppercase
 *   - Reject negative, empty, or non-integer failed logins (e.g. 2.5, -1, "abc")
 *   - Treat duplicate IDs case-insensitively and trimmed ("tx101" == "TX101"); keep FIRST valid occurrence and reject later ones with reason "Duplicate ID"
 *   - Handle empty CSV, header-only CSV, missing columns, and wrong headers gracefully
 */

export const VALID_STATUSES = ['SUCCESS', 'FAILED', 'PENDING'];
export const VALID_DEVICES = ['KNOWN', 'NEW'];

export const SAMPLE_CSV_TEXT = [
  'TX101,2500,SUCCESS,0,KNOWN',
  'TX102,15000,FAILED,4,NEW',
  'TX103,12000,SUCCESS,0,NEW',
  'TX104,800,FAILED,3,KNOWN',
  'TX105,10000,SUCCESS,3,KNOWN',
  'TX106,500,PENDING,0,NEW',
  'TX107,7500,SUCCESS,1,KNOWN',
  'TX108,20000,FAILED,3,KNOWN',
].join('\n');

export const BAD_SAMPLE_CSV_TEXT = [
  'TX101,2500,SUCCESS,0,KNOWN',
  'TX102,15000,FAILED,4,NEW',
  'TX103,12000,SUCCESS,0,NEW',
  'TX104,800,FAILED,3,KNOWN',
  'TX105,10000,SUCCESS,3,KNOWN',
  'TX106,500,PENDING,0,NEW',
  'TX107,7500,SUCCESS,1,KNOWN',
  'TX108,20000,FAILED,3,KNOWN',
  ' tx101 ,9900,FAILED,1,NEW',
  'TX201,-500,FAILED,2,NEW',
  'TX202,abc,PENDING,0,KNOWN',
  ',4200,SUCCESS,0,KNOWN',
  'TX203,3000,SUCCESS,2.5,NEW',
  'TX204,11000,SUCCESS,0,UNKNOWN',
].join('\n');

/**
 * Splits a single CSV line respecting quoted values.
 * @param {string} line
 * @returns {string[]}
 */
export function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Checks whether a 5-column row matches the expected RiskDesk CSV header.
 * @param {string[]} cols
 * @returns {boolean}
 */
function isExpectedHeaderRow(cols) {
  if (cols.length !== 5) return false;
  const norm = cols.map((c) => c.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const [c0, c1, c2, c3, c4] = norm;
  const validIdCol = ['id', 'tx_id', 'transaction_id', 'txn_id'].includes(c0);
  const validAmtCol = c1.includes('amount') || c1.includes('value') || c1 === 'inr';
  const validStatusCol = c2.includes('status');
  const validLoginCol = c3.includes('login');
  const validDeviceCol = c4.includes('device');
  return validIdCol && validAmtCol && validStatusCol && validLoginCol && validDeviceCol;
}

/**
 * Checks whether a first row looks like an invalid/wrong header rather than a data row.
 * @param {string[]} cols
 * @returns {boolean}
 */
function looksLikeWrongHeader(cols) {
  if (cols.length === 0) return false;
  if (cols.length !== 5) {
    // If all cells are alphabetic/header words (no digits), treat as malformed header
    const allWordLike = cols.every((c) => /^[a-zA-Z_\s-]+$/.test(c.trim()) && c.trim().length > 0);
    return allWordLike;
  }
  const c1Cleaned = cols[1].replace(/[₹,\s]/g, '');
  const c1IsNum = /^[+-]?\d+(\.\d+)?$/.test(c1Cleaned);
  const c2Upper = cols[2].trim().toUpperCase();
  const c3Cleaned = cols[3].trim();
  const c3IsNum = /^[+-]?\d+(\.\d+)?$/.test(c3Cleaned);
  const c4Upper = cols[4].trim().toUpperCase();
  const hasAnyDataSignal =
    c1IsNum ||
    VALID_STATUSES.includes(c2Upper) ||
    c3IsNum ||
    VALID_DEVICES.includes(c4Upper);
  const allHeaderWords = cols.every((c) => /^[a-zA-Z_\s-]+$/.test(c.trim()) && c.trim().length > 0);
  return allHeaderWords && !hasAnyDataSignal && !isExpectedHeaderRow(cols);
}

/**
 * Validates and normalizes a single transaction field set.
 * @param {{ id: unknown, amount: unknown, status: unknown, failedLogins: unknown, device: unknown }} raw
 * @returns {{ ok: true, value: { id: string, amount: number, status: 'SUCCESS'|'FAILED'|'PENDING', failedLogins: number, device: 'KNOWN'|'NEW' } } | { ok: false, reason: string }}
 */
export function validateTransactionFields(raw) {
  const id = String(raw.id ?? '').trim().toUpperCase();
  if (!id) {
    return { ok: false, reason: 'Missing transaction ID' };
  }

  const rawAmountStr = String(raw.amount ?? '').trim();
  const cleanedAmountStr = rawAmountStr.replace(/[₹,\s]/g, '');
  if (!cleanedAmountStr) {
    return { ok: false, reason: 'Missing amount' };
  }
  if (!/^[+-]?\d+(\.\d+)?$/.test(cleanedAmountStr)) {
    return { ok: false, reason: `Invalid amount "${rawAmountStr}" (must be numeric)` };
  }
  const amount = Number(cleanedAmountStr);
  if (!Number.isFinite(amount) || amount < 0) {
    return { ok: false, reason: `Invalid amount "${rawAmountStr}" (must be non-negative)` };
  }

  const status = String(raw.status ?? '').trim().toUpperCase();
  if (!VALID_STATUSES.includes(status)) {
    return {
      ok: false,
      reason: `Unknown payment status "${String(raw.status ?? '').trim()}" (expected SUCCESS, FAILED, or PENDING)`,
    };
  }

  const rawLoginsStr = String(raw.failedLogins ?? '').trim();
  if (!rawLoginsStr) {
    return { ok: false, reason: 'Missing failed logins count' };
  }
  if (!/^[+-]?\d+(\.\d+)?$/.test(rawLoginsStr)) {
    return {
      ok: false,
      reason: `Invalid failed logins "${rawLoginsStr}" (must be a non-negative integer)`,
    };
  }
  const failedLogins = Number(rawLoginsStr);
  if (!Number.isFinite(failedLogins) || !Number.isInteger(failedLogins) || failedLogins < 0) {
    return {
      ok: false,
      reason: `Invalid failed logins "${rawLoginsStr}" (must be a non-negative integer)`,
    };
  }

  const device = String(raw.device ?? '').trim().toUpperCase();
  if (!VALID_DEVICES.includes(device)) {
    return {
      ok: false,
      reason: `Unknown device "${String(raw.device ?? '').trim()}" (expected KNOWN or NEW)`,
    };
  }

  return {
    ok: true,
    value: {
      id,
      amount,
      status,
      failedLogins,
      device,
    },
  };
}

/**
 * Parses and validates CSV text into valid unique transactions, rejected records, and batch metadata.
 * Keeps the FIRST valid occurrence of a duplicate ID and rejects later occurrences with reason "Duplicate ID".
 *
 * @param {string} csvText
 * @param {Iterable<string>} [existingValidIds]
 * @returns {{
 *   valid: Array,
 *   rejected: Array<{ rowNumber: number, rawRow: string, reason: string }>,
 *   meta: { isEmpty: boolean, headerOnly: boolean, headerError: string | null }
 * }}
 */
export function processCsvText(csvText, existingValidIds = []) {
  const valid = [];
  const rejected = [];
  const seenValidIds = new Set();

  for (const existingId of existingValidIds) {
    const normalizedExisting = String(existingId ?? '').trim().toUpperCase();
    if (normalizedExisting) {
      seenValidIds.add(normalizedExisting);
    }
  }

  const lines = String(csvText ?? '').split(/\r?\n/);
  const nonEmptyLines = lines
    .map((line, index) => ({ rowNumber: index + 1, raw: line.trim() }))
    .filter((entry) => entry.raw.length > 0);

  if (nonEmptyLines.length === 0) {
    return {
      valid,
      rejected,
      meta: { isEmpty: true, headerOnly: false, headerError: null },
    };
  }

  let startIndex = 0;
  const firstCols = splitCsvLine(nonEmptyLines[0].raw);

  if (isExpectedHeaderRow(firstCols)) {
    startIndex = 1;
    if (nonEmptyLines.length === 1) {
      return {
        valid,
        rejected,
        meta: { isEmpty: false, headerOnly: true, headerError: null },
      };
    }
  } else if (looksLikeWrongHeader(firstCols)) {
    const headerError =
      firstCols.length !== 5
        ? `Invalid CSV header: expected 5 columns (id,amount,status,failed_logins,device), found ${firstCols.length}`
        : 'Unrecognized CSV header: expected columns id, amount, status, failed_logins, device';
    rejected.push({
      rowNumber: nonEmptyLines[0].rowNumber,
      rawRow: nonEmptyLines[0].raw,
      reason: headerError,
    });
    return {
      valid,
      rejected,
      meta: { isEmpty: false, headerOnly: false, headerError },
    };
  }

  for (let i = startIndex; i < nonEmptyLines.length; i += 1) {
    const { rowNumber, raw } = nonEmptyLines[i];
    const cols = splitCsvLine(raw);

    if (cols.length !== 5) {
      rejected.push({
        rowNumber,
        rawRow: raw,
        reason: `Expected 5 comma-separated columns, found ${cols.length}`,
      });
      continue;
    }

    const [id, amount, status, failedLogins, device] = cols;
    const validation = validateTransactionFields({
      id,
      amount,
      status,
      failedLogins,
      device,
    });

    if (!validation.ok) {
      rejected.push({
        rowNumber,
        rawRow: raw,
        reason: validation.reason,
      });
      continue;
    }

    const normalized = validation.value;
    if (seenValidIds.has(normalized.id)) {
      rejected.push({
        rowNumber,
        rawRow: raw,
        reason: 'Duplicate ID',
      });
      continue;
    }

    seenValidIds.add(normalized.id);
    valid.push(normalized);
  }

  return {
    valid,
    rejected,
    meta: { isEmpty: false, headerOnly: false, headerError: null },
  };
}

/**
 * Validates a single manual form submission against existing valid IDs.
 * @param {{ id: unknown, amount: unknown, status: unknown, failedLogins: unknown, device: unknown }} formData
 * @param {Iterable<string>} existingValidIds
 */
export function validateSingleTransaction(formData, existingValidIds = []) {
  const result = validateTransactionFields(formData);
  if (!result.ok) {
    return result;
  }

  const normalizedIds = new Set(
    Array.from(existingValidIds, (item) => String(item ?? '').trim().toUpperCase()).filter(Boolean)
  );

  if (normalizedIds.has(result.value.id)) {
    return {
      ok: false,
      reason: 'Duplicate ID',
    };
  }

  return result;
}
