/**
 * Market Regime, Time-of-Day, Day-of-Week & Trade Distribution Analyzer (Phase 5)
 * Analyzes strategy performance across distinct market regimes (Trending, Sideways, High/Low Volatility),
 * intraday time buckets, day of the week, trade win/loss distribution percentiles, and risk of ruin.
 */

/**
 * Classify market regime for a set of candles
 */
export function classifyMarketRegimes(candles = []) {
  if (candles.length < 20) return [];

  const regimes = [];
  for (let i = 20; i < candles.length; i++) {
    const slice = candles.slice(i - 20, i + 1);
    const startPrice = slice[0].close;
    const endPrice = slice[slice.length - 1].close;
    const priceChangePct = Math.abs((endPrice - startPrice) / startPrice) * 100;

    let volatilitySum = 0;
    for (let k = 1; k < slice.length; k++) {
      volatilitySum += Math.abs((slice[k].high - slice[k].low) / slice[k].close) * 100;
    }
    const avgVolatility = volatilitySum / 20;

    let regimeType = 'Sideways';
    if (priceChangePct > 1.5) regimeType = 'Trending';
    else if (avgVolatility > 0.8) regimeType = 'High Volatility';
    else if (avgVolatility < 0.3) regimeType = 'Low Volatility';

    regimes.push({
      time: candles[i].time,
      timeStr: candles[i].timeStr,
      regimeType,
    });
  }

  return regimes;
}

/**
 * Perform Time-of-Day intraday breakdown (09:15-10:00, 10:00-11:00, etc.)
 */
export function analyzeTimeOfDay(trades = []) {
  const buckets = {
    '09:15-10:00': { trades: 0, winCount: 0, netPnl: 0 },
    '10:00-11:00': { trades: 0, winCount: 0, netPnl: 0 },
    '11:00-12:00': { trades: 0, winCount: 0, netPnl: 0 },
    '12:00-13:00': { trades: 0, winCount: 0, netPnl: 0 },
    '13:00-14:00': { trades: 0, winCount: 0, netPnl: 0 },
    '14:00-15:00': { trades: 0, winCount: 0, netPnl: 0 },
  };

  trades.forEach((t) => {
    const entryDate = new Date(t.entryTime || t.entryTimestamp * 1000);
    // Convert to IST HH:MM
    const istHours = (entryDate.getUTCHours() + 5 + Math.floor((entryDate.getUTCMinutes() + 30) / 60)) % 24;

    let bucketKey = '14:00-15:00';
    if (istHours <= 9) bucketKey = '09:15-10:00';
    else if (istHours === 10) bucketKey = '10:00-11:00';
    else if (istHours === 11) bucketKey = '11:00-12:00';
    else if (istHours === 12) bucketKey = '12:00-13:00';
    else if (istHours === 13) bucketKey = '13:00-14:00';

    buckets[bucketKey].trades++;
    buckets[bucketKey].netPnl += t.netPnl;
    if (t.netPnl > 0) buckets[bucketKey].winCount++;
  });

  return Object.keys(buckets).map((key) => {
    const b = buckets[key];
    const winRate = b.trades > 0 ? Number(((b.winCount / b.trades) * 100).toFixed(1)) : 0;
    return {
      bucket: key,
      trades: b.trades,
      winRatePct: winRate,
      netPnl: Number(b.netPnl.toFixed(2)),
    };
  });
}

/**
 * Perform Day-of-Week breakdown (Monday - Friday)
 */
export function analyzeDayOfWeek(trades = []) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayStats = {
    Monday: { trades: 0, winCount: 0, netPnl: 0 },
    Tuesday: { trades: 0, winCount: 0, netPnl: 0 },
    Wednesday: { trades: 0, winCount: 0, netPnl: 0 },
    Thursday: { trades: 0, winCount: 0, netPnl: 0 },
    Friday: { trades: 0, winCount: 0, netPnl: 0 },
  };

  trades.forEach((t) => {
    const date = new Date(t.entryTime || t.entryTimestamp * 1000);
    const dayName = days[date.getUTCDay()];
    if (dayStats[dayName]) {
      dayStats[dayName].trades++;
      dayStats[dayName].netPnl += t.netPnl;
      if (t.netPnl > 0) dayStats[dayName].winCount++;
    }
  });

  return Object.keys(dayStats).map((day) => {
    const s = dayStats[day];
    const winRate = s.trades > 0 ? Number(((s.winCount / s.trades) * 100).toFixed(1)) : 0;
    return {
      day,
      trades: s.trades,
      winRatePct: winRate,
      netPnl: Number(s.netPnl.toFixed(2)),
    };
  });
}

/**
 * Perform Trade Distribution Statistics (Average Win, Median, Max Win, Risk of Ruin)
 */
export function analyzeTradeDistribution(trades = []) {
  if (!trades || trades.length === 0) {
    return {
      totalTrades: 0,
      avgWin: 0,
      avgLoss: 0,
      maxWin: 0,
      maxLoss: 0,
      maxConsecutiveWins: 0,
      maxConsecutiveLosses: 0,
      riskOfRuinPct: 0,
    };
  }

  const wins = trades.filter((t) => t.netPnl > 0).map((t) => t.netPnl);
  const losses = trades.filter((t) => t.netPnl <= 0).map((t) => Math.abs(t.netPnl));

  const avgWin = wins.length > 0 ? wins.reduce((a, b) => a + b, 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / losses.length : 0;
  const maxWin = wins.length > 0 ? Math.max(...wins) : 0;
  const maxLoss = losses.length > 0 ? Math.max(...losses) : 0;

  // Streak calculations
  let maxConsecWins = 0;
  let maxConsecLosses = 0;
  let curWins = 0;
  let curLosses = 0;

  trades.forEach((t) => {
    if (t.netPnl > 0) {
      curWins++;
      curLosses = 0;
      if (curWins > maxConsecWins) maxConsecWins = curWins;
    } else {
      curLosses++;
      curWins = 0;
      if (curLosses > maxConsecLosses) maxConsecLosses = curLosses;
    }
  });

  // Empirical Risk of Ruin Formula: ((1 - W)/(1 + W))^Capital_Units
  const winRate = trades.length > 0 ? wins.length / trades.length : 0;
  const W = winRate;
  const riskOfRuin = W > 0.5 ? Math.pow((1 - W) / (1 + W), 10) * 100 : 99.9;

  return {
    totalTrades: trades.length,
    winCount: wins.length,
    lossCount: losses.length,
    avgWin: Number(avgWin.toFixed(2)),
    avgLoss: Number(avgLoss.toFixed(2)),
    maxWin: Number(maxWin.toFixed(2)),
    maxLoss: Number(maxLoss.toFixed(2)),
    maxConsecutiveWins: maxConsecWins,
    maxConsecutiveLosses: maxConsecLosses,
    riskOfRuinPct: Number(riskOfRuin.toFixed(2)),
  };
}
