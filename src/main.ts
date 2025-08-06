import { config } from '@/config';
import { loadData } from '@/data';
import { createMarketSnapshot } from '@/analysis';
import { getTradingSignal } from '@/llm';
import { createStrategyRunner } from '@/trading';
import { generateReport } from '@/reporting';
import type { AccountState, Trade } from '@/types';

const closeFinalPosition = (accountState: AccountState, lastPrice: number, lastTimestamp: number): AccountState => {
    if (!accountState.position) {
        return accountState;
    }
    
    console.log('Closing open position at the end of the backtest...');
    const { position } = accountState;
    const finalTradeValue = lastPrice * position.size;
    const finalTrade: Trade = {
        entryTimestamp: position.entryTimestamp,
        exitTimestamp: lastTimestamp,
        entryPrice: position.entryPrice,
        exitPrice: lastPrice,
        size: position.size,
        pnl: (lastPrice - position.entryPrice) * position.size,
        pnlPercentage: ((lastPrice - position.entryPrice) / position.entryPrice) * 100,
    };

    return {
        ...accountState,
        cash: accountState.cash + finalTradeValue,
        position: null,
        trades: [...accountState.trades, Object.freeze(finalTrade)],
    };
}


export const main = async () => {
  console.log('Starting Scalper.ai backtest...');
  console.log('Configuration:', config);

  const historicalData = await loadData(config.DATA_FILE_PATH);
  if (historicalData.length === 0) {
    console.error('No data to process. Exiting.');
    return;
  }
  
  const runStrategy = createStrategyRunner(config);

  let accountState: AccountState = {
    cash: config.ACCOUNT.INITIAL_CASH,
    position: null,
    trades: [],
    initialValue: config.ACCOUNT.INITIAL_CASH,
    peakValue: config.ACCOUNT.INITIAL_CASH,
    maxDrawdown: 0,
  };

  // The main backtesting loop
  for (let i = 0; i < historicalData.length; i++) {
    const currentData = historicalData[i];
    if (!currentData) continue; // Should not happen with this loop, but satisfies noUncheckedIndexedAccess
    const history = historicalData.slice(0, i);
    
    // 1. Analyze market
    const marketSnapshot = createMarketSnapshot(currentData, history, config);

    // 2. Get signal from LLM (only if not in a position already)
    // In a simple model, we only decide to enter. Exits are handled by SL/TP.
    const signal = accountState.position
      ? 'HOLD'
      : await getTradingSignal(marketSnapshot, config);

    if (i % 10 === 0) { // Log progress periodically
        console.log(`[${new Date(currentData.timestamp * 1000).toISOString()}] Price: ${marketSnapshot.currentPrice.toFixed(2)}, Signal: ${signal}, Cash: ${accountState.cash.toFixed(2)}`);
    }

    // 3. Execute strategy
    accountState = runStrategy(
      accountState,
      signal,
      currentData,
    );

    // After executing trade, update PnL and drawdown
    const currentPortfolioValue = accountState.cash + (accountState.position ? accountState.position.size * currentData.close : 0);
    const peakValue = Math.max(accountState.peakValue, currentPortfolioValue);
    const drawdown = (peakValue - currentPortfolioValue) / peakValue;
    const maxDrawdown = Math.max(accountState.maxDrawdown, drawdown);

    accountState = {
        ...accountState,
        peakValue,
        maxDrawdown,
    };
  }

  // 4. Finalize and report
  const lastDataPoint = historicalData[historicalData.length - 1];
  if (lastDataPoint) {
      accountState = closeFinalPosition(
          accountState,
          lastDataPoint.close,
          lastDataPoint.timestamp
      );
  }

  generateReport(accountState);
};