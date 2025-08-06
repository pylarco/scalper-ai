import { config } from './src/lib/config';
import { loadData } from './src/lib/data-feeder';
import { createMarketSnapshot } from './src/lib/analysis';
import { getLLMDecision } from './src/lib/llm';
import { createBacktestEngine } from './src/lib/backtest-engine';
import { generateReport } from './src/lib/reporting';
import type { AccountState, Trade, OHLCV, LLMDecision } from './src/types';
import chalk from 'chalk';

const closeFinalPosition = (accountState: AccountState, lastCandle: OHLCV): AccountState => {
    if (!accountState.position) {
        return accountState;
    }
    
    console.log(chalk.yellow('Closing open position at the end of the backtest...'));
    const { position } = accountState;
    const finalTradeValue = lastCandle.close * position.size;
    const finalTrade: Trade = {
        entryTimestamp: position.entryTimestamp,
        exitTimestamp: lastCandle.timestamp,
        entryPrice: position.entryPrice,
        exitPrice: lastCandle.close,
        size: position.size,
        pnl: (lastCandle.close - position.entryPrice) * position.size,
        pnlPercentage: ((lastCandle.close - position.entryPrice) / position.entryPrice) * 100,
    };

    return {
        ...accountState,
        cash: accountState.cash + finalTradeValue,
        position: null,
        trades: [...accountState.trades, Object.freeze(finalTrade)],
    };
}


const main = async () => {
  console.log(chalk.bold.inverse(' --- Starting Scalper.ai Backtest --- '));
  
  const historicalData = await loadData(config.data.file_path);
  if (historicalData.length === 0) {
    console.error('No data to process. Exiting.');
    return;
  }
  
  const runBacktest = createBacktestEngine(config);

  let accountState: AccountState = {
    cash: config.account.initial_cash,
    position: null,
    trades: [],
    initialValue: config.account.initial_cash,
    peakValue: config.account.initial_cash,
    maxDrawdown: 0,
  };

  // The main backtesting loop
  for (let i = 0; i < historicalData.length; i++) {
    const currentData = historicalData[i];
    if (!currentData) continue;
    // Slice up to `i` to get history *before* the current point
    const history = historicalData.slice(0, i);
    
    // 1. Analyze market (using history + current data point)
    const marketSnapshot = createMarketSnapshot(currentData, history, config);

    // 2. Get signal from LLM (only decide to enter if not in a position)
    const decision: LLMDecision = accountState.position
      ? { signal: 'HOLD', reasoning: 'Already in position.', confidence: 1.0 }
      : await getLLMDecision(marketSnapshot, config);

    if (i % 100 === 0) { // Log progress periodically
        const status = accountState.position ? `IN POS @ ${accountState.position.entryPrice.toFixed(2)}` : 'FLAT';
        console.log(`[${new Date(currentData.timestamp * 1000).toISOString()}] Price: ${marketSnapshot.currentPrice.toFixed(2)}, Signal: ${decision.signal}, Status: ${status}, Cash: ${accountState.cash.toFixed(2)}`);
    }

    // 3. Execute strategy
    accountState = runBacktest(
      accountState,
      decision,
      currentData,
    );

    // 4. Update portfolio value and drawdown after trade execution
    const currentPortfolioValue = accountState.cash + (accountState.position ? accountState.position.size * currentData.close : 0);
    const peakValue = Math.max(accountState.peakValue, currentPortfolioValue);
    const drawdown = peakValue > 0 ? (peakValue - currentPortfolioValue) / peakValue : 0;
    const maxDrawdown = Math.max(accountState.maxDrawdown, drawdown);

    accountState = { ...accountState, peakValue, maxDrawdown };
  }

  // 5. Finalize and report
  const lastDataPoint = historicalData[historicalData.length - 1];
  if (lastDataPoint) {
      accountState = closeFinalPosition(accountState, lastDataPoint);
  }

  generateReport(accountState, config);
  console.log(chalk.bold.inverse(' --- Backtest Complete --- '));
};

main().catch((err: unknown) => {
    console.error("An unexpected error occurred:", err);
    process.exit(1);
});