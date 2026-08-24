/**
 * Transaction Cost Engine Module (Phase 12 Core Audit Fixed)
 * Versioned transaction cost engine explicitly supporting INDIAN_EQUITY_MIS_V1:
 * - Brokerage: 0.03% or max ₹20 per executed order
 * - STT: 0.025% on SELL-side only for intraday MIS
 * - Exchange Transaction Fee: 0.00345% (NSE)
 * - GST: 18% on (Brokerage + Exchange Fee)
 * - Stamp Duty: 0.003% on BUY-side only
 * - SEBI Charges: ₹10 per crore (0.0001%)
 */

export const COST_PRESETS = {
  INDIAN_EQUITY_MIS_V1: {
    id: 'INDIAN_EQUITY_MIS_V1',
    name: 'Zerodha / NSE Intraday MIS V1 Presets',
    brokerageFlatMax: 20,
    brokeragePct: 0.0003, // 0.03% or max ₹20
    sttSellPct: 0.00025, // 0.025% STT on sell side for intraday
    exchangeFeePct: 0.0000345, // 0.00345% NSE exchange fee
    gstPct: 0.18, // 18% GST on (Brokerage + Exchange fee)
    stampDutyBuyPct: 0.00003, // 0.003% Stamp Duty on buy side
    sebiFeePct: 0.000001, // 0.0001% SEBI charge (₹10 / crore)
  },
  INDIAN_EQUITY_MIS: {
    id: 'INDIAN_EQUITY_MIS',
    name: 'Zerodha / NSE Intraday MIS Presets',
    brokerageFlatMax: 20,
    brokeragePct: 0.0003,
    sttSellPct: 0.00025,
    exchangeFeePct: 0.0000345,
    gstPct: 0.18,
    stampDutyBuyPct: 0.00003,
    sebiFeePct: 0.000001,
  },
  FLAT_PERCENTAGE: {
    id: 'FLAT_PERCENTAGE',
    name: 'Flat Percentage Fee',
    flatFeePct: 0.001, // 0.1% flat per order
  },
  ZERO_COST: {
    id: 'ZERO_COST',
    name: 'Zero Cost Simulation',
  },
};

/**
 * Calculate transaction costs for an order fill
 */
export function calculateTransactionCosts(turnover, isSell = false, config = {}) {
  const presetId = config.preset || 'INDIAN_EQUITY_MIS_V1';
  const preset = COST_PRESETS[presetId] || COST_PRESETS.INDIAN_EQUITY_MIS_V1;

  if (presetId === 'ZERO_COST') {
    return {
      totalCost: 0,
      side: isSell ? 'SELL' : 'BUY',
      turnover,
      breakdown: { brokerage: 0, stt: 0, exchangeFee: 0, gst: 0, stampDuty: 0, sebiFee: 0 },
    };
  }

  if (presetId === 'FLAT_PERCENTAGE') {
    const flatCost = turnover * (config.flatFeePct || preset.flatFeePct || 0.001);
    return {
      totalCost: Number(flatCost.toFixed(2)),
      side: isSell ? 'SELL' : 'BUY',
      turnover,
      breakdown: { brokerage: Number(flatCost.toFixed(2)), stt: 0, exchangeFee: 0, gst: 0, stampDuty: 0, sebiFee: 0 },
    };
  }

  // Indian Equity MIS Presets
  const brokerage = Math.min(
    config.brokerageFlatMax ?? preset.brokerageFlatMax,
    turnover * (config.brokeragePct ?? preset.brokeragePct)
  );

  const stt = isSell ? turnover * (config.sttSellPct ?? preset.sttSellPct) : 0;
  const exchangeFee = turnover * (config.exchangeFeePct ?? preset.exchangeFeePct);
  const gst = (brokerage + exchangeFee) * (config.gstPct ?? preset.gstPct);
  const stampDuty = !isSell ? turnover * (config.stampDutyBuyPct ?? preset.stampDutyBuyPct) : 0;
  const sebiFee = turnover * (config.sebiFeePct ?? preset.sebiFeePct);

  const totalCost = brokerage + stt + exchangeFee + gst + stampDuty + sebiFee;

  return {
    totalCost: Number(totalCost.toFixed(2)),
    side: isSell ? 'SELL' : 'BUY',
    turnover: Number(turnover.toFixed(2)),
    breakdown: {
      brokerage: Number(brokerage.toFixed(2)),
      stt: Number(stt.toFixed(2)),
      exchangeFee: Number(exchangeFee.toFixed(2)),
      gst: Number(gst.toFixed(2)),
      stampDuty: Number(stampDuty.toFixed(2)),
      sebiFee: Number(sebiFee.toFixed(2)),
    },
  };
}
