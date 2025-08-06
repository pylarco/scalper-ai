# Directory Structure
```
docs/
  plan.md
src/
  analysis.ts
  config.ts
  data.ts
  llm.ts
  main.ts
  reporting.ts
  trading.ts
  types.ts
package.json
tsconfig.json
```

# Files

## File: src/analysis.ts
```typescript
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
    const changes = prices.slice(1).map((price, i) => price - prices[i]);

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
```

## File: src/config.ts
```typescript
import { z } from 'zod';
import path from 'path';

export const configSchema = z.object({
  DATA_FILE_PATH: z.string().default(path.join(process.cwd(), 'data', 'btc_1h_sample.csv')),
  LLM_PROVIDER: z.enum(['MOCK', 'GEMINI', 'OPENAI']).default('MOCK'),
  PROMPT_TEMPLATE: z.string().default(`
Given the following market data:
- Current Price: {currentPrice}
- 24h Volume: {volume24h}
- Buy/Sell Pressure Ratio: {buySellPressure}
- 14-period RSI: {rsi}

Based on this data, should I BUY, SELL, or HOLD my position in BTC?
An RSI above 70 indicates overbought conditions (potential SELL), and below 30 indicates oversold conditions (potential BUY).
Provide your response as a JSON object with 'reasoning' and 'signal' fields.
Example: {"reasoning": "The RSI is below 30, indicating the asset is oversold and may be due for a price bounce.", "signal": "BUY"}
`),
  ANALYSIS: z.object({
    RSI_PERIOD: z.number().int().positive().default(14),
  }),
  RISK_MANAGEMENT: z.object({
    STOP_LOSS_PERCENTAGE: z.number().min(0).max(100).default(2.0),
    TAKE_PROFIT_PERCENTAGE: z.number().min(0).max(100).default(4.0),
    POSITION_SIZE_PERCENTAGE: z.number().min(0).max(100).default(50.0), // % of cash to use per trade
  }),
  ACCOUNT: z.object({
    INITIAL_CASH: z.number().positive().default(10000),
  }),
});

// Parse from environment variables, but use defaults if not set.
// This allows for easy overrides via `DATA_FILE_PATH=... bun run index.ts`
export const config = configSchema.parse(process.env);
```

## File: src/data.ts
```typescript
import type { OHLCV, DataFeeder } from '@/types';

const parseCSV = (csv: string): readonly OHLCV[] => {
  const lines = csv.trim().split('\n');
  const headers = lines[0].split(',');

  const indices = {
    timestamp: headers.indexOf('timestamp'),
    open: headers.indexOf('open'),
    high: headers.indexOf('high'),
    low: headers.indexOf('low'),
    close: headers.indexOf('close'),
    volume: headers.indexOf('volume'),
  };

  if (Object.values(indices).some(i => i === -1)) {
    throw new Error('CSV file is missing required headers (timestamp, open, high, low, close, volume)');
  }

  return lines.slice(1).map(line => {
    const values = line.split(',');
    return Object.freeze({
      timestamp: parseInt(values[indices.timestamp], 10),
      open: parseFloat(values[indices.open]),
      high: parseFloat(values[indices.high]),
      low: parseFloat(values[indices.low]),
      close: parseFloat(values[indices.close]),
      volume: parseFloat(values[indices.volume]),
    });
  });
};


export const loadData: DataFeeder = async (filePath) => {
  try {
    const file = Bun.file(filePath);
    const fileContent = await file.text();
    const data = parseCSV(fileContent);
    console.log(`Loaded ${data.length} data points from ${filePath}`);
    return data;
  } catch (error) {
    console.error(`Failed to load data from ${filePath}:`, error);
    throw error;
  }
};
```

## File: src/llm.ts
```typescript
import type {
  LLMProvider,
  LLMResponse,
  MarketSnapshot,
  AppConfig,
  TradingSignal
} from '@/types';
import { LLMResponseSchema } from '@/types';

// Mock provider that returns random signals for testing
const createMockLLMProvider = (): LLMProvider => {
  return async (prompt: string): Promise<LLMResponse> => {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 50));

    const signals = ['BUY', 'SELL', 'HOLD'] as const;
    const randomSignal = signals[Math.floor(Math.random() * signals.length)];
    
    // console.log(`LLM Mock: Responding with ${randomSignal}.`);

    return {
      reasoning: `This is a mock response. The signal is randomly chosen as ${randomSignal}.`,
      signal: randomSignal,
    };
  };
};

const getLLMProvider = (config: AppConfig): LLMProvider => {
  switch (config.LLM_PROVIDER) {
    case 'MOCK':
      console.log('Using MOCK LLM Provider.');
      return createMockLLMProvider();
    case 'GEMINI':
      // Placeholder for future Gemini implementation
      throw new Error('GEMINI provider is not yet implemented.');
    case 'OPENAI':
      // Placeholder for future OpenAI implementation
      throw new Error('OPENAI provider is not yet implemented.');
    default:
      throw new Error(`Unknown LLM provider: ${config.LLM_PROVIDER}`);
  }
};

const createPrompt = (
  snapshot: MarketSnapshot,
  template: string
): string => {
  return template
    .replace('{currentPrice}', snapshot.currentPrice.toFixed(2))
    .replace('{volume24h}', snapshot.volume24h.toFixed(2))
    .replace('{buySellPressure}', snapshot.buySellPressure.toFixed(4))
    .replace('{rsi}', snapshot.rsi.toFixed(2));
};

export const getTradingSignal = async (
  snapshot: MarketSnapshot,
  config: AppConfig
): Promise<TradingSignal> => {
  const provider = getLLMProvider(config);
  const prompt = createPrompt(snapshot, config.PROMPT_TEMPLATE);
  
  // A real implementation would have more robust error handling and retries
  const response = await provider(prompt);
  
  const parsed = LLMResponseSchema.safeParse(response);
  if (!parsed.success) {
    console.error('LLM response validation failed:', parsed.error);
    // Default to HOLD on invalid response
    return 'HOLD';
  }
  
  return parsed.data.signal;
};
```

## File: src/main.ts
```typescript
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
  accountState = closeFinalPosition(
      accountState,
      historicalData[historicalData.length - 1].close,
      historicalData[historicalData.length - 1].timestamp
  );

  generateReport(accountState);
};
```

## File: src/reporting.ts
```typescript
import chalk from 'chalk';
import type { AccountState, ReportingFn, Trade } from '@/types';

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
};

const formatPercentage = (value: number) => {
    return `${value.toFixed(2)}%`;
};

export const generateReport: ReportingFn = (finalState: AccountState) => {
    const { trades, initialValue, maxDrawdown } = finalState;
    
    // Final value is cash on hand. If a position was open, it should be closed before calling reporting.
    const finalValue = finalState.cash;
    const totalPnl = finalValue - initialValue;
    const totalPnlPercentage = (totalPnl / initialValue) * 100;

    const wins = trades.filter(t => t.pnl > 0);
    const losses = trades.filter(t => t.pnl <= 0);
    const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;

    const totalPnlColor = totalPnl > 0 ? chalk.green : chalk.red;

    console.log(chalk.bold.cyan('\n--- Backtest Summary ---'));
    console.log(`
Initial Account Value: ${chalk.yellow(formatCurrency(initialValue))}
Final Account Value:   ${chalk.yellow(formatCurrency(finalValue))}
--------------------------
Total PnL:             ${totalPnlColor(formatCurrency(totalPnl))} (${totalPnlColor(formatPercentage(totalPnlPercentage))})
Total Trades:          ${chalk.white(trades.length)}
Win Rate:              ${chalk.white(formatPercentage(winRate))}
Max Drawdown:          ${chalk.red(formatPercentage(maxDrawdown * 100))}
  - Wins:              ${chalk.green(wins.length)}
  - Losses:            ${chalk.red(losses.length)}
    `);
    
    if (finalState.position) {
        console.log(chalk.yellow(`Warning: Report generated with an open position. PnL may be inaccurate.`));
    }
};
```

## File: src/trading.ts
```typescript
import type { AccountState, Position, Trade, AppConfig, TradingSignal } from '@/types';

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
  
  return Object.freeze({
    ...account,
    cash: account.cash - investment,
    position: {
      type: 'LONG',
      entryPrice: price,
      size,
      entryTimestamp: timestamp,
    },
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
```

## File: src/types.ts
```typescript
import { z } from 'zod';
import { configSchema } from '@/config';

// Basic data types
export type OHLCV = {
  readonly timestamp: number;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number;
};

// Enriched data with analysis
export type MarketSnapshot = {
  readonly currentPrice: number;
  readonly timestamp: number;
  readonly volume24h: number; // Example indicator
  readonly buySellPressure: number; // Example derived metric
  readonly rsi: number; // Relative Strength Index
  // Future indicators like MACD would go here
};

// LLM interaction types
export type TradingSignal = 'BUY' | 'SELL' | 'HOLD';

export const LLMResponseSchema = z.object({
  reasoning: z.string(),
  signal: z.enum(['BUY', 'SELL', 'HOLD']),
});
export type LLMResponse = z.infer<typeof LLMResponseSchema>;

export type LLMProvider = (prompt: string) => Promise<LLMResponse>;

// Trading and account state
export type Position = {
  readonly entryPrice: number;
  readonly size: number; // in BTC
  readonly type: 'LONG' | 'SHORT';
  readonly entryTimestamp: number;
};

export type Trade = {
  readonly entryTimestamp: number;
  readonly exitTimestamp: number;
  readonly entryPrice: number;
  readonly exitPrice: number;
  readonly size: number;
  readonly pnl: number;
  readonly pnlPercentage: number;
};

export type AccountState = {
  readonly cash: number;
  readonly position: Position | null;
  readonly trades: readonly Trade[];
  readonly initialValue: number;
  readonly peakValue: number; // For max drawdown calculation
  readonly maxDrawdown: number; // In percentage
};

// Configuration
export type AppConfig = z.infer<typeof configSchema>;

// Core function types for dependency injection
export type DataFeeder = (path: string) => Promise<readonly OHLCV[]>;
export type AnalysisFn = (
  currentData: OHLCV,
  history: readonly OHLCV[],
  config: AppConfig,
) => MarketSnapshot;
export type StrategyFn = (
  account: AccountState,
  signal: TradingSignal,
  currentData: OHLCV,
) => AccountState;
export type ReportingFn = (finalState: AccountState) => void;
```

## File: docs/plan.md
```markdown
execute the docs/plan.md . follow below rules

1. no OOP, no Classes
2. immutable
3. use HOF
4. no type of any, unknown or even casting as


===



## **Project Goal**

The primary objective of this project is to build a backtesting framework that systematically evaluates LLM-driven scalping strategies on historical Bitcoin (BTC) data. The system must be designed for rapid iteration to discover the optimal combination of:
1.  **SOTA LLM Model:** A pluggable interface for different LLMs (e.g., Gemini, GPT, local models via Ollama).
2.  **Prompting Strategy:** The specific instructions and data context given to the LLM.
3.  **Risk Management Strategy:** Rules to control position size, stop-loss, and take-profit.
4.  **Trading Cycle:** The frequency at which the system evaluates the market and makes decisions (e.g., every hour of historical data).

The ultimate goal is to identify a configuration that produces a high and consistent profit rate.

## **Core Architecture & Philosophy**

The system must be built on a modular and extensible architecture. The core philosophy is to simulate a "fast-forward" trading environment using one year of historical BTC data, allowing us to complete a year's worth of trading in minutes or hours.

**Key Architectural Components:**

1.  **Data Feeder (Simulator):** Reads a static historical data file (e.g., a 1-year BTC/USD OHLCV CSV file). It will iterate through this data row by row, simulating the passage of time (e.g., one row per simulated hour) and feeding the current market state to the Analysis Engine.
2.  **Market Analysis Engine:** Receives a data point from the Feeder. It calculates and enriches this data to create a comprehensive market snapshot. This snapshot should include:
    *   The current "live" price (from the data row).
    *   24h Volume (calculated from a rolling window).
    *   Short-Term Price Momentum (e.g., RSI, MACD calculated over a small period).
    *   **Derived** Order Book & Trade Sentiment: Since we only have OHLCV, derive proxy metrics. For example:
        *   **Buy/Sell Pressure Ratio:** Can be estimated from the candle body size and volume (e.g., large green candle on high volume = high buy pressure).
3.  **LLM Interaction Module:**
    *   Takes the rich market snapshot from the Analysis Engine.
    *   Formats this data into a structured prompt based on a configurable template.
    *   Sends the prompt to the selected LLM's API (design this to be pluggable to support various free-tier models).
    *   Must include logic to handle API rate limits gracefully (e.g., a small delay between calls).
    *   Parses the LLM's response, expecting a clear trading signal (e.g., `BUY`, `SELL`, `HOLD`).
4.  **Strategy Engine:**
    *   Receives the trading signal from the LLM.
    *   Applies the **Risk Management & Guardrails**. For example: "If LLM says BUY, what is our position size? Where is the stop-loss?"
    *   Makes the final decision and executes a simulated trade (e.g., logs a "BUY @ $PRICE").
5.  **Backtesting Core & PnL Tracker:**
    *   Maintains the state of a virtual trading account (e.g., cash balance, BTC balance).
    *   Logs all trades (entry price, exit price, size, PnL).
    *   At the end of the backtest, it calculates and prints a summary report: Total PnL, Win Rate, Max Drawdown, and number of trades.
6.  **Configuration Manager:** A single, easily editable file (`config.ts`) to manage all parameters: data file path, LLM API keys, risk management settings (e.g., stop-loss percentage), the LLM prompt template, and the trading cycle.

## **Technology Stack**

*   **Runtime:** Bun.sh
*   **Language:** TypeScript
*   **Key Libraries (suggestions):**
    *   `zod` for validating configuration and API responses.
    *   `chalk` for colorful console logging.
    *   A simple CSV parsing library if needed.
```

## File: package.json
```json
{
  "name": "scalper-ai",
  "module": "index.ts",
  "type": "module",
  "private": true,
  "dependencies": {
    "chalk": "^5.3.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/bun": "latest"
  },
  "peerDependencies": {
    "typescript": "^5"
  }
}
```

## File: tsconfig.json
```json
{
  "compilerOptions": {
    // Environment setup & latest features
    "lib": ["ESNext"],
    "target": "ESNext",
    "module": "Preserve",
    "moduleDetection": "force",
    "jsx": "react-jsx",
    "allowJs": true,

    // Bundler mode
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,

    // Path aliases
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"]
    },

    // Best practices
    "strict": true,
    "skipLibCheck": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,

    // Some stricter flags (disabled by default)
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noPropertyAccessFromIndexSignature": false
  }
}
```
