import type { AccountState, Position, Trade, AppConfig, TradingSignal, OHLCV } from '@/types';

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

  const investment = account.cash * (config.RISK_MANAGEMENT.POSITION_SIZE_PERCENTAGE / 100);
  if (investment <= 0) return account;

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
  const { STOP_LOSS_PERCENTAGE, TAKE_PROFIT_PERCENTAGE } = config.RISK_MANAGEMENT;
  
  const stopLossPrice = entryPrice * (1 - STOP_LOSS_PERCENTAGE / 100);
  const takeProfitPrice = entryPrice * (1 + TAKE_PROFIT_PERCENTAGE / 100);

  // In a single candle, check for take profit first (favorable to the trader).
  let triggerPrice: number | null = null;
  if (currentData.high >= takeProfitPrice) {
    console.log(`-- Take-profit triggered at ${takeProfitPrice.toFixed(2)} --`);
    triggerPrice = takeProfitPrice;
  } else if (currentData.low <= stopLossPrice) {
    console.log(`-- Stop-loss triggered at ${stopLossPrice.toFixed(2)} --`);
    triggerPrice = stopLossPrice;
  }
  
  if (triggerPrice) {
    // We pass currentTimestamp because that's when the check happens
    return executeSell(account, triggerPrice, currentData.timestamp);
  }

  return account;
};

// Higher-Order Function to create the strategy runner, injecting dependencies like config
export const createStrategyRunner = (config: AppConfig) => {
  return (
    account: AccountState,
    signal: TradingSignal,
    currentData: OHLCV,
  ): AccountState => {
    // 1. First, check if an existing position should be closed due to SL/TP.
    const accountAfterSLTP = updateOpenPositions(account, currentData, config);
    
    // If a position was closed by SL/TP, don't open a new one in the same cycle
    if (accountAfterSLTP.position !== account.position) {
      return accountAfterSLTP;
    }

    // 2. If no SL/TP, then act on the LLM signal using the closing price.
    const { close: currentPrice, timestamp: currentTimestamp } = currentData;
    switch (signal) {
      case 'BUY':
        return executeBuy(accountAfterSLTP, currentPrice, currentTimestamp, config);
      case 'SELL':
        // A 'SELL' signal from the LLM closes the current long position.
        return executeSell(accountAfterSLTP, currentPrice, currentTimestamp);
      case 'HOLD':
      default:
        return accountAfterSLTP;
    }
  };
};