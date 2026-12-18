/**
 * Pure transaction risk scoring module for SmartCart RiskDesk.
 *
 * Business Rules:
 *   Score = sum of:
 *     +2 if amount >= 10000 (INR)
 *     +2 if failed_logins >= 3
 *     +1 if device === "NEW"
 *   Risk Level:
 *     0–1 => LOW
 *     2–3 => MEDIUM
 *     4–5 => HIGH (needs manual review, never confirmed fraud)
 *   Payment status (SUCCESS / FAILED / PENDING) NEVER affects the score.
 */

export const HIGH_AMOUNT_THRESHOLD = 10000;
export const FAILED_LOGIN_THRESHOLD = 3;

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a numeric INR amount using Indian digit grouping (e.g. ₹15,000).
 * @param {number} amount
 * @returns {string}
 */
export function formatINR(amount) {
  if (!Number.isFinite(amount)) return '₹0';
  return Number.isInteger(amount)
    ? inrWholeFormatter.format(amount)
    : inrDecimalFormatter.format(amount);
}

/**
 * Maps numeric risk score (0-5) to risk level.
 * @param {number} score
 * @returns {'LOW' | 'MEDIUM' | 'HIGH'}
 */
export function classifyRiskLevel(score) {
  if (score >= 4) return 'HIGH';
  if (score >= 2) return 'MEDIUM';
  return 'LOW';
}

/**
 * Returns a review-oriented recommended operational action.
 * Never labels transactions as confirmed fraud.
 * @param {number} score
 * @param {'LOW' | 'MEDIUM' | 'HIGH'} riskLevel
 * @param {'SUCCESS' | 'FAILED' | 'PENDING'} status
 * @returns {string}
 */
export function getSuggestedAction(score, riskLevel, status) {
  if (riskLevel === 'HIGH') {
    if (score === 5) {
      return status === 'SUCCESS'
        ? 'Manual review required — hold dispatch and request additional verification'
        : 'Manual review required — verify account ownership and request additional verification';
    }
    return 'Manual review required — request additional verification before settlement';
  }
  if (riskLevel === 'MEDIUM') {
    return 'Monitor transaction / light verification (e.g. OTP or 3DS check)';
  }
  return 'No action required — standard processing';
}

/**
 * Computes pure risk assessment for a single valid transaction.
 * @param {{ id: string, amount: number, status: 'SUCCESS'|'FAILED'|'PENDING', failedLogins: number, device: 'KNOWN'|'NEW' }} tx
 */
export function scoreTransaction(tx) {
  const highAmountTriggered = tx.amount >= HIGH_AMOUNT_THRESHOLD;
  const failedLoginsTriggered = tx.failedLogins >= FAILED_LOGIN_THRESHOLD;
  const newDeviceTriggered = tx.device === 'NEW';

  const amountPoints = highAmountTriggered ? 2 : 0;
  const failedLoginPoints = failedLoginsTriggered ? 2 : 0;
  const devicePoints = newDeviceTriggered ? 1 : 0;

  const score = amountPoints + failedLoginPoints + devicePoints;
  const riskLevel = classifyRiskLevel(score);

  const reasons = [];
  if (highAmountTriggered) reasons.push('High amount');
  if (failedLoginsTriggered) reasons.push('Failed logins');
  if (newDeviceTriggered) reasons.push('New device');

  const reasonsText = reasons.length > 0 ? reasons.join(' · ') : 'No risk signals';

  const breakdown = [
    {
      key: 'amount',
      label: `Amount ≥ ${formatINR(HIGH_AMOUNT_THRESHOLD)}`,
      observed: formatINR(tx.amount),
      triggered: highAmountTriggered,
      points: amountPoints,
      maxPoints: 2,
    },
    {
      key: 'failedLogins',
      label: `Failed logins ≥ ${FAILED_LOGIN_THRESHOLD}`,
      observed: `${tx.failedLogins} attempt${tx.failedLogins === 1 ? '' : 's'}`,
      triggered: failedLoginsTriggered,
      points: failedLoginPoints,
      maxPoints: 2,
    },
    {
      key: 'device',
      label: 'Device == NEW',
      observed: tx.device,
      triggered: newDeviceTriggered,
      points: devicePoints,
      maxPoints: 1,
    },
  ];

  return {
    ...tx,
    score,
    riskLevel,
    reasons,
    reasonsText,
    breakdown,
    suggestedAction: getSuggestedAction(score, riskLevel, tx.status),
  };
}

/**
 * Scores an array of valid transactions cleanly without mutating inputs.
 * @param {Array} transactions
 */
export function scoreTransactions(transactions) {
  return transactions.map(scoreTransaction);
}
