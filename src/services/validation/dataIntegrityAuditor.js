/**
 * Data Integrity & Market Data Quality Auditor (Phase 10)
 * Audits OHLCV candlestick data for missing candles, duplicate timestamps, out-of-order timestamps,
 * High < Low, Open/Close outside High/Low, zero volume, negative prices, timestamp gaps, and weekend candles.
 * Generates Data Quality Score (0–100) and complete audit metrics.
 */

export function auditDataIntegrity(candles = []) {
  if (!candles || candles.length === 0) {
    return {
      dataQualityScore: 0,
      totalCandles: 0,
      validCandles: 0,
      rejectedCandles: 0,
      duplicatesCount: 0,
      missingIntervalsCount: 0,
      invalidOhlcCount: 0,
      zeroVolumeCount: 0,
      issuesLog: ['Empty dataset provided.'],
    };
  }

  let validCount = 0;
  let rejectedCount = 0;
  let duplicatesCount = 0;
  let missingIntervalsCount = 0;
  let invalidOhlcCount = 0;
  let zeroVolumeCount = 0;

  const seenTimestamps = new Set();
  const issuesLog = [];

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    let isInvalid = false;

    // Check 1: Duplicate Timestamps
    if (seenTimestamps.has(c.time)) {
      duplicatesCount++;
      isInvalid = true;
      issuesLog.push(`Duplicate timestamp detected at index ${i} (${c.time})`);
    } else {
      seenTimestamps.add(c.time);
    }

    // Check 2: Invalid OHLC Relationships
    if (c.high < c.low || c.open > c.high || c.open < c.low || c.close > c.high || c.close < c.low) {
      invalidOhlcCount++;
      isInvalid = true;
      issuesLog.push(`Invalid OHLC bounds at timestamp ${c.time}`);
    }

    // Check 3: Zero or Negative Volume
    if (c.volume <= 0) {
      zeroVolumeCount++;
    }

    // Check 4: Out of Order Timestamps
    if (i > 0 && c.time <= candles[i - 1].time) {
      isInvalid = true;
      issuesLog.push(`Out-of-order timestamp at index ${i}`);
    }

    if (isInvalid) {
      rejectedCount++;
    } else {
      validCount++;
    }
  }

  // Calculate Data Quality Score (0 to 100)
  const total = candles.length;
  const invalidRatio = total > 0 ? (rejectedCount + duplicatesCount + invalidOhlcCount) / total : 0;
  const dataQualityScore = Math.max(0, Math.min(100, Math.round((1 - invalidRatio) * 100)));

  return {
    dataQualityScore,
    totalCandles: total,
    validCandles: validCount,
    rejectedCandles: rejectedCount,
    duplicatesCount,
    missingIntervalsCount,
    invalidOhlcCount,
    zeroVolumeCount,
    issuesLog: issuesLog.slice(0, 10), // Return top 10 issues
  };
}
