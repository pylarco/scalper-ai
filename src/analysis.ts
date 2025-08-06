import type { OHLCV, MarketSnapshot, AnalysisFn, AppConfig } from '@/types';

// Simple buy/sell pressure estimation from candle body and volume
const calculateBuySellPressure = (data: OHLCV): number => {
  const bodySize = data.close - data.open;
  const priceRange = data.high - data.low;

  if (priceRange === 0) return 0.5; // Neutral if no price movement

  // Normalize body size by the total range to get a value between -1 and 1
  const pressure = bodySize / priceRange;
  return (pressure + 1) / 2; // Scale to 0-1 range
};

const calculate24hVolume = (currentData: OHLCV, history: readonly OHLCV[]): number => {
    // Assuming 1h data, so 24 periods
    const relevantHistory = history.slice(-23); // Last 23 + current one
    const totalVolume = relevantHistory.reduce((sum, item) => sum + item.volume, currentData.volume);
    return totalVolume;
}

const calculateRSI = (currentData: OHLCV, history: readonly OHLCV[], period: number): number => {
    if (history.length < period) {
        return 50; // Not enough data, return neutral RSI
    }

    const prices = [...history.map(h => h.close), currentData.close];
    const changes: number[] = [];
    // Using a standard loop to avoid issues with `noUncheckedIndexedAccess`
    for (let i = 1; i < prices.length; i++) {
        const currentPrice = prices[i];
        const prevPrice = prices[i - 1];
        // This check is to satisfy TypeScript's strictness
        if (currentPrice !== undefined && prevPrice !== undefined) {
            changes.push(currentPrice - prevPrice);
        }
    }

    // We need 'period' changes, which means 'period + 1' prices.
    // We take the last `period` changes for calculation.
    const relevantChanges = changes.slice(-period);

    const gains = relevantChanges.filter(change => change > 0).reduce((sum, gain) => sum + gain, 0);
    const losses = relevantChanges.filter(change => change < 0).reduce((sum, loss) => sum + Math.abs(loss), 0);

    if (losses === 0) {
        return 100; // All gains, max RSI
    }
    if (gains === 0) {
        return 0; // All losses, min RSI
    }

    const averageGain = gains / period;
    const averageLoss = losses / period;

    const rs = averageGain / averageLoss;
    const rsi = 100 - (100 / (1 + rs));

    return rsi;
};

export const createMarketSnapshot: AnalysisFn = (
  currentData: OHLCV,
  history: readonly OHLCV[],
  config: AppConfig
): MarketSnapshot => {
  return Object.freeze({
    currentPrice: currentData.close,
    timestamp: currentData.timestamp,
    volume24h: calculate24hVolume(currentData, history),
    buySellPressure: calculateBuySellPressure(currentData),
    rsi: calculateRSI(currentData, history, config.ANALYSIS.RSI_PERIOD),
  });
};