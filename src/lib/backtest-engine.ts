import type { AccountState, Position, Trade, AppConfig, OHLCV, BacktestEngineFn, LLMDecision } from '@/types';

const createTrade = (
  position: Position,
  exitPrice: number,
  exitTimestamp: number,
): Trade => {
  const pnl = (exitPrice - position.entryPrice) * position.size;
  const pnlPercentage = (pnl / (position.entryPrice * position.size)) * 100;

  return Object.freeze({
    entryTimestamp: position.entryTimestamp,
    exitTimestamp,
    entryPrice: position.entryPrice,
    exitPrice,
    size: position.size,
    pnl,
    pnlPercentage,
  });
};

const executeBuy = (
  account: AccountState,
  price: number,
  timestamp: number,
  config: AppConfig
): AccountState => {
  if (account.position) return account; // Already in a position

  const investment = account.cash * (config.risk_management.position_size_percentage / 100);
  if (investment <= 10) return account; // Don't trade with dust

  const size = investment / price;
  const newPosition: Position = {
    type: 'LONG',
    entryPrice: price,
    size,
    entryTimestamp: timestamp,
  };
  
  return Object.freeze({
    ...account,
    cash: account.cash - investment,
    position: newPosition,
  });
};

const executeSell = (
  account: AccountState,
  price: number,
  timestamp: number
): AccountState => {
  if (!account.position) return account;

  const tradeValue = price * account.position.size;
  const trade = createTrade(account.position, price, timestamp);

  return Object.freeze({
    ...account,
    cash: account.cash + tradeValue,
    position: null,
    trades: [...account.trades, trade],
  });
};

const updateOpenPositions = (
  account: AccountState,
  currentData: OHLCV,
  config: AppConfig
): AccountState => {
  if (!account.position) {
    return account;
  }

  const { entryPrice } = account.position;
  const { stop_loss_percentage, take_profit_percentage } = config.risk_management;
  
  const stopLossPrice = entryPrice * (1 - stop_loss_percentage / 100);
  const takeProfitPrice = entryPrice * (1 + take_profit_percentage / 100);

  // Check high/low of the candle for SL/TP triggers
  let triggerPrice: number | null = null;
  let exitReason: string | null = null;
  
  // Favorable exit (TP) is checked first
  if (currentData.high >= takeProfitPrice) {
    triggerPrice = takeProfitPrice;
    exitReason = 'Take-Profit';
  } else if (currentData.low <= stopLossPrice) {
    triggerPrice = stopLossPrice;
    exitReason = 'Stop-Loss';
  }
  
  if (triggerPrice) {
    console.log(`-- ${exitReason} triggered at ${triggerPrice.toFixed(2)} --`);
    return executeSell(account, triggerPrice, currentData.timestamp);
  }

  return account;
};

// HOF to create the engine, injecting config
export const createBacktestEngine = (config: AppConfig): BacktestEngineFn => {
  return (
    account: AccountState,
    decision: LLMDecision,
    currentData: OHLCV,
  ): AccountState => {
    // 1. Check for stop-loss or take-profit on existing positions
    const accountAfterSLTP = updateOpenPositions(account, currentData, config);
    
    // If position was closed, don't open a new one in the same candle
    if (accountAfterSLTP.position !== account.position) {
      return accountAfterSLTP;
    }

    // 2. If no SL/TP, act on the LLM signal
    // We can add logic to only trade on high confidence
    // if (decision.confidence < 0.7) {
    //    return accountAfterSLTP;
    // }

    const { close: currentPrice, timestamp: currentTimestamp } = currentData;
    switch (decision.signal) {
      case 'BUY':
        return executeBuy(accountAfterSLTP, currentPrice, currentTimestamp, config);
      case 'SELL':
        // A 'SELL' signal from the LLM closes any open long position
        return executeSell(accountAfterSLTP, currentPrice, currentTimestamp);
      case 'HOLD':
      default:
        return accountAfterSLTP;
    }
  };
};