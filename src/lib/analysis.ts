import type { OHLCV, MarketSnapshot, AnalysisFn, AppConfig } from '@/types';
import { mean } from 'simple-statistics';

// Calculate RSI (Relative Strength Index)
const calculateRSI = (
  history: readonly OHLCV[],
  period: number,
): number => {
  if (history.length < period + 1) return 50; // Neutral if not enough data

  const relevantHistory = history.slice(-(period + 1));
  let gains = 0;
  let losses = 0;

  for (let i = 1; i < relevantHistory.length; i++) {
    const current = relevantHistory[i];
    const prev = relevantHistory[i-1];
    if(!current || !prev) continue;
    const change = current.close - prev.close;
    if (change > 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }
  
  if (losses === 0) return 100;
  
  const avgGain = gains / period;
  const avgLoss = losses / period;
  
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
};

// Calculate ATR (Average True Range) for volatility
const calculateATR = (history: readonly OHLCV[], period: number): number => {
  // We need `period` true ranges, which requires `period + 1` data points.
  if (history.length < period + 1) return 0;

  const relevantHistory = history.slice(-(period + 1));
  const trueRanges: number[] = [];

  for (let i = 1; i < relevantHistory.length; i++) {
    const candle = relevantHistory[i]!;
    const prev = relevantHistory[i - 1]!;

    const highLow = candle.high - candle.low;
    const highPrevClose = Math.abs(candle.high - prev.close);
    const lowPrevClose = Math.abs(candle.low - prev.close);
    trueRanges.push(Math.max(highLow, highPrevClose, lowPrevClose));
  }

  if (trueRanges.length === 0) return 0;

  // A simple ATR is the average of the true ranges.
  // This is consistent with the simplified RSI calculation method in this file.
  return mean(trueRanges);
};

// Calculate price change momentum over various periods
const calculateMomentum = (
  history: readonly OHLCV[],
  periods: readonly number[],
): readonly { period: number; change: number }[] => {
  const currentPrice = history[history.length - 1]?.close;
  if (!currentPrice) return [];

  return periods.map(period => {
    if (history.length < period) {
      return { period, change: 0 };
    }
    const pastPrice = history[history.length - period]?.close;
    if (pastPrice === undefined || pastPrice === 0) {
      return { period, change: 0 };
    }
    const change = ((currentPrice - pastPrice) / pastPrice) * 100;
    return { period, change };
  });
};

const calculate24hVolume = (history: readonly OHLCV[]): number => {
    const relevantHistory = history.slice(-24); // Assuming 1h data
    return relevantHistory.reduce((sum, item) => sum + item.volume, 0);
};

export const createMarketSnapshot: AnalysisFn = (
  currentData: OHLCV,
  history: readonly OHLCV[],
  config: AppConfig,
): MarketSnapshot => {
  // The history for calculation should include the current point
  const fullHistory = [...history, currentData];

  return Object.freeze({
    currentPrice: currentData.close,
    timestamp: currentData.timestamp,
    volume24h: calculate24hVolume(fullHistory),
    rsi: calculateRSI(fullHistory, config.analysis.rsi_period),
    atr: calculateATR(fullHistory, config.analysis.volatility_period),
    momentum: calculateMomentum(fullHistory, config.analysis.momentum_periods),
  });
};