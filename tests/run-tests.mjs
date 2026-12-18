/**
 * Zero-dependency test suite for SmartCart RiskDesk.
 * Run with: node tests/run-tests.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreTransaction, scoreTransactions, formatINR } from '../js/scoring.js';
import {
  SAMPLE_CSV_TEXT,
  BAD_SAMPLE_CSV_TEXT,
  processCsvText,
  validateSingleTransaction,
} from '../js/validation.js';
import {
  buildSummary,
  getReviewQueue,
  searchByTransactionId,
  generateReviewQueueCsv,
  generateFullReportCsv,
} from '../js/report.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err.message });
    console.error(`FAIL: ${name}\n  -> ${err.message}`);
  }
}

test('Boundary: 10000 / 3 logins / KNOWN gives score 4, HIGH', () => {
  const scored = scoreTransaction({
    id: 'T1',
    amount: 10000,
    status: 'FAILED',
    failedLogins: 3,
    device: 'KNOWN',
  });
  assert.equal(scored.score, 4);
  assert.equal(scored.riskLevel, 'HIGH');
  assert.equal(scored.reasonsText, 'High amount · Failed logins');
});

test('Boundary: 9999 / 2 logins / NEW gives score 1, LOW', () => {
  const scored = scoreTransaction({
    id: 'T2',
    amount: 9999,
    status: 'PENDING',
    failedLogins: 2,
    device: 'NEW',
  });
  assert.equal(scored.score, 1);
  assert.equal(scored.riskLevel, 'LOW');
  assert.equal(scored.reasonsText, 'New device');
});

test('SUCCESS payment with HIGH risk is possible (TX105)', () => {
  const scored = scoreTransaction({
    id: 'TX105',
    amount: 10000,
    status: 'SUCCESS',
    failedLogins: 3,
    device: 'KNOWN',
  });
  assert.equal(scored.status, 'SUCCESS');
  assert.equal(scored.score, 4);
  assert.equal(scored.riskLevel, 'HIGH');
});

test('Payment status never changes the risk score', () => {
  const base = { id: 'TX_STATUS', amount: 12000, failedLogins: 3, device: 'NEW' };
  const s1 = scoreTransaction({ ...base, status: 'SUCCESS' });
  const s2 = scoreTransaction({ ...base, status: 'FAILED' });
  const s3 = scoreTransaction({ ...base, status: 'PENDING' });
  assert.equal(s1.score, 5);
  assert.equal(s2.score, 5);
  assert.equal(s3.score, 5);
});

test('Sample data yields exact expected table, KPIs, and review queue', () => {
  const { valid, rejected } = processCsvText(SAMPLE_CSV_TEXT);
  assert.equal(rejected.length, 0);
  assert.equal(valid.length, 8);

  const scored = scoreTransactions(valid);
  const summary = buildSummary(scored);

  assert.equal(summary.totalValid, 8);
  assert.equal(summary.statusCounts.SUCCESS, 4);
  assert.equal(summary.statusCounts.FAILED, 3);
  assert.equal(summary.statusCounts.PENDING, 1);
  assert.equal(summary.successfulValue, 32000);
  assert.equal(formatINR(summary.successfulValue), '₹32,000');
  assert.equal(summary.successRate, 50);
  assert.deepEqual(summary.riskCounts, { LOW: 3, MEDIUM: 2, HIGH: 3 });

  assert.ok(summary.highestValueTx);
  assert.equal(summary.highestValueTx.id, 'TX108');
  assert.equal(summary.highestValueTx.amount, 20000);
  assert.equal(formatINR(summary.highestValueTx.amount), '₹20,000');

  const queue = getReviewQueue(scored);
  assert.deepEqual(
    queue.map((t) => [t.id, t.score]),
    [
      ['TX102', 5],
      ['TX105', 4],
      ['TX108', 4],
    ]
  );
});

test('Search by ID is case-insensitive and trimmed (TX103 and TX999)', () => {
  const { valid } = processCsvText(SAMPLE_CSV_TEXT);
  const scored = scoreTransactions(valid);

  for (const variant of ['tx103', ' TX103 ', 'TX103']) {
    const found = searchByTransactionId(scored, variant);
    assert.ok(found.exactMatch, `Expected exact match for "${variant}"`);
    assert.equal(found.exactMatch.score, 3);
    assert.equal(found.exactMatch.riskLevel, 'MEDIUM');
  }

  const missing = searchByTransactionId(scored, 'TX999');
  assert.equal(missing.exactMatch, null);
  assert.equal(missing.matches.length, 0);
});

test('Normalizes case-insensitive status/device and formatted INR amounts ("10,000", "₹10000")', () => {
  const csv = [
    'tx901,"10,000",success,3,new',
    'tx902,₹10000,pending,0,known',
    'tx903,"₹ 12,500",failed,1,New',
  ].join('\n');

  const { valid, rejected } = processCsvText(csv);
  assert.equal(rejected.length, 0);
  assert.equal(valid.length, 3);

  assert.equal(valid[0].id, 'TX901');
  assert.equal(valid[0].amount, 10000);
  assert.equal(valid[0].status, 'SUCCESS');
  assert.equal(valid[0].device, 'NEW');

  assert.equal(valid[1].amount, 10000);
  assert.equal(valid[1].status, 'PENDING');
  assert.equal(valid[1].device, 'KNOWN');

  assert.equal(valid[2].amount, 12500);
  assert.equal(valid[2].status, 'FAILED');
  assert.equal(valid[2].device, 'NEW');
});

test('Case-insensitive duplicate IDs keep first valid occurrence with reason "Duplicate ID"', () => {
  const csv = [
    'TX101,abc,SUCCESS,0,KNOWN',       // invalid row 1 (must NOT block row 2)
    'TX101,2500,SUCCESS,0,KNOWN',      // first valid occurrence
    ' tx101 ,9900,FAILED,1,NEW',       // case-insensitive trimmed duplicate
    'TX202,-50,SUCCESS,0,KNOWN',       // negative amount
    'TX203,abc,FAILED,0,KNOWN',        // non-numeric amount
    ',1500,SUCCESS,0,KNOWN',           // missing ID
    'TX204,1500,SUCCESS,0,UNKNOWN',    // unknown device
    'TX205,1500,SUCCESS,2.5,NEW',      // non-integer logins
    'TX206,1500,HOLD,0,KNOWN',         // unknown status
    'TX207,1500,SUCCESS,-1,KNOWN',     // negative logins
    'TX208,1500,SUCCESS,two,KNOWN',    // non-numeric logins
  ].join('\n');

  const { valid, rejected } = processCsvText(csv);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].id, 'TX101');
  assert.equal(valid[0].amount, 2500);
  assert.equal(rejected.length, 10);
  assert.equal(rejected[1].reason, 'Duplicate ID');

  const singleDup = validateSingleTransaction(
    { id: ' tx101 ', amount: '5000', status: 'success', failedLogins: '0', device: 'known' },
    ['TX101']
  );
  assert.equal(singleDup.ok, false);
  assert.equal(singleDup.reason, 'Duplicate ID');
});

test('Handles empty CSV, header-only CSV, wrong header, missing columns, and 0-valid summary safely', () => {
  const emptyRes = processCsvText('   \n  ');
  assert.equal(emptyRes.meta.isEmpty, true);
  assert.equal(emptyRes.valid.length, 0);

  const headerOnlyRes = processCsvText('id,amount,status,failed_logins,device\n');
  assert.equal(headerOnlyRes.meta.headerOnly, true);
  assert.equal(headerOnlyRes.valid.length, 0);

  const wrongHeaderRes = processCsvText('order_ref,price,state,retries,platform\nA1,100,OK,0,WEB');
  assert.ok(wrongHeaderRes.meta.headerError);
  assert.equal(wrongHeaderRes.valid.length, 0);
  assert.equal(wrongHeaderRes.rejected.length, 1);

  const missingColsRes = processCsvText('TX501,5000,SUCCESS');
  assert.equal(missingColsRes.valid.length, 0);
  assert.equal(missingColsRes.rejected.length, 1);

  const emptySummary = buildSummary([]);
  assert.equal(emptySummary.totalValid, 0);
  assert.equal(emptySummary.successRate, 0);
  assert.equal(Number.isNaN(emptySummary.successRate), false);
  assert.equal(emptySummary.successfulValue, 0);
  assert.equal(emptySummary.highestValueTx, null);
});

test('data/bad-sample.csv yields exactly 8 valid and 6 rejected rows with summary unchanged', () => {
  const badCsvFromFile = fs.readFileSync(path.join(__dirname, '..', 'data', 'bad-sample.csv'), 'utf8');
  assert.equal(badCsvFromFile.trim(), BAD_SAMPLE_CSV_TEXT.trim());

  const { valid, rejected } = processCsvText(badCsvFromFile);
  assert.equal(valid.length, 8);
  assert.equal(rejected.length, 6);

  const summary = buildSummary(scoreTransactions(valid));
  assert.equal(summary.totalValid, 8);
  assert.equal(summary.successfulValue, 32000);
  assert.equal(summary.successRate, 50);
  assert.equal(summary.highestValueTx.id, 'TX108');
  assert.deepEqual(summary.riskCounts, { LOW: 3, MEDIUM: 2, HIGH: 3 });
});

test('Tie-break sorting in Review Queue and highest-value tie-break work', () => {
  const txs = scoreTransactions([
    { id: 'TX300', amount: 25000, status: 'PENDING', failedLogins: 3, device: 'KNOWN' },
    { id: 'TX200', amount: 25000, status: 'FAILED', failedLogins: 3, device: 'KNOWN' },
    { id: 'TX150', amount: 18000, status: 'SUCCESS', failedLogins: 4, device: 'NEW' },
  ]);

  const summary = buildSummary(txs);
  assert.equal(summary.highestValueTx.id, 'TX200');

  const queue = getReviewQueue(txs);
  assert.deepEqual(
    queue.map((t) => [t.id, t.score]),
    [
      ['TX150', 5],
      ['TX200', 4],
      ['TX300', 4],
    ]
  );
});

test('CSV export generators output expected headers and rows', () => {
  const { valid } = processCsvText(SAMPLE_CSV_TEXT);
  const scored = scoreTransactions(valid);
  const queueCsv = generateReviewQueueCsv(scored);
  const fullCsv = generateFullReportCsv(scored);

  assert.equal(queueCsv.split('\n').length, 4);
  assert.equal(fullCsv.split('\n').length, 9);
});

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
if (failed.length > 0) {
  process.exit(1);
}
