import React, { useEffect, useRef } from 'react';
import { 
  createChart, 
  ColorType, 
  CandlestickSeries, 
  HistogramSeries, 
  LineSeries,
  createSeriesMarkers 
} from 'lightweight-charts';
import { calculateEMA } from '../services/indicators';

export default function TradingChart({ candles, signals = [], selectedAsset, timeframe }) {
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const emaFastSeriesRef = useRef(null);
  const emaSlowSeriesRef = useRef(null);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Clear container
    chartContainerRef.current.innerHTML = '';

    // Create TradingView Lightweight Chart Engine
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#0f172a' },
        textColor: '#9ca3af',
        fontSize: 12,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#f97316', width: 1, style: 2 },
        horzLine: { color: '#f97316', width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.25 },
      },
      localization: {
        locale: 'en-IN',
        dateFormat: 'dd MMM \'yy',
        timeFormatter: (time) => {
          if (!time) return '';
          const ts = typeof time === 'number'
            ? time * 1000
            : (typeof time === 'object' && time.year
              ? new Date(time.year, time.month - 1, time.day).getTime()
              : new Date(time).getTime());
          const date = new Date(ts);
          return date.toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: timeframe === '1m' ? '2-digit' : undefined,
            hour12: false,
          }) + ' IST';
        },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: timeframe === '1m',
        tickMarkFormatter: (time, tickMarkType) => {
          if (!time) return '';
          const ts = typeof time === 'number'
            ? time * 1000
            : (typeof time === 'object' && time.year
              ? new Date(time.year, time.month - 1, time.day).getTime()
              : new Date(time).getTime());
          const date = new Date(ts);

          // tickMarkType: 0 = Year, 1 = Month, 2 = DayOfMonth, 3 = Time, 4 = TimeWithSeconds
          if (tickMarkType === 0) {
            return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric' });
          }
          if (tickMarkType === 1) {
            return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });
          }
          if (tickMarkType === 2) {
            return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
          }
          return date.toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: (timeframe === '1m' && tickMarkType === 4) ? '2-digit' : undefined,
            hour12: false,
          });
        },
      },
      handleScroll: true,
      handleScale: true,
    });

    chartRef.current = chart;

    // Add Candlestick Series
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });
    candleSeriesRef.current = candleSeries;

    // Add Volume Histogram Series
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: '#26a69a',
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    volumeSeriesRef.current = volumeSeries;

    // Add EMA 20 & EMA 50 Line Series
    const emaFastSeries = chart.addSeries(LineSeries, {
      color: '#3b82f6',
      lineWidth: 2,
      title: 'EMA 20',
    });
    emaFastSeriesRef.current = emaFastSeries;

    const emaSlowSeries = chart.addSeries(LineSeries, {
      color: '#a855f7',
      lineWidth: 2,
      title: 'EMA 50',
    });
    emaSlowSeriesRef.current = emaSlowSeries;

    // Auto-resize
    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [timeframe]);

  // Update Candles & Indicators on Data Change
  useEffect(() => {
    if (!candles || candles.length === 0 || !candleSeriesRef.current) return;

    // Sort chronologically
    const sortedCandles = [...candles].sort((a, b) => a.time - b.time);

    candleSeriesRef.current.setData(sortedCandles);

    // Volume Series
    const volumeData = sortedCandles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)',
    }));
    volumeSeriesRef.current.setData(volumeData);

    // EMA Indicators
    const emaFastData = calculateEMA(sortedCandles, 20).filter((d) => d !== null);
    const emaSlowData = calculateEMA(sortedCandles, 50).filter((d) => d !== null);

    emaFastSeriesRef.current.setData(emaFastData);
    emaSlowSeriesRef.current.setData(emaSlowData);

    // Signal Markers (Buy / Sell Arrows)
    if (signals && signals.length > 0) {
      const markers = signals
        .map((s) => ({
          time: s.time,
          position: s.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: s.type === 'BUY' ? '#10b981' : '#ef4444',
          shape: s.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: s.type === 'BUY' ? `BUY ₹${s.price}` : `SELL ₹${s.price}`,
        }))
        .filter((m) => m.time);

      try {
        if (typeof createSeriesMarkers === 'function') {
          createSeriesMarkers(candleSeriesRef.current, markers);
        } else if (candleSeriesRef.current.setMarkers) {
          candleSeriesRef.current.setMarkers(markers);
        }
      } catch (e) {}
    }
  }, [candles, signals]);

  return (
    <div className="glass-panel p-4 flex flex-col h-[500px]">
      {/* Chart Header */}
      <div className="flex items-center justify-between mb-2 pb-2 border-b border-gray-800 text-xs text-gray-400">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-orange-400 font-mono font-bold text-sm">{selectedAsset}</span> ({timeframe}) - ₹ INR
          </span>
          <span className="flex items-center gap-1 text-blue-400 font-mono text-[11px]">
            <span className="w-3 h-0.5 bg-blue-500 inline-block"></span> EMA 20
          </span>
          <span className="flex items-center gap-1 text-purple-400 font-mono text-[11px]">
            <span className="w-3 h-0.5 bg-purple-500 inline-block"></span> EMA 50
          </span>
        </div>
        <div className="text-gray-400 text-[11px] font-mono">
          Scroll to zoom • Drag to pan
        </div>
      </div>

      {/* HTML5 Canvas Chart Container */}
      <div ref={chartContainerRef} className="w-full flex-1 min-h-0 relative rounded-lg overflow-hidden border border-gray-800" />
    </div>
  );
}
