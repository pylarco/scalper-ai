# Directory Structure
```
config/
  backtest.yaml
  llm.yaml
data/
  btc_1h_sample.csv
docs/
  plan.md
src/
  lib/
    analysis.ts
    backtest-engine.ts
    config.ts
    data-feeder.ts
    llm.ts
    reporting.ts
  types.ts
.env.example
package.json
run_backtest.ts
tsconfig.json
```

# Files

## File: config/backtest.yaml
```yaml
data:
  file_path: "data/btc_1h_sample.csv" # relative to project root

analysis:
  rsi_period: 14
  momentum_periods: [1, 4, 12, 24] # in data periods (e.g., hours for 1h data)
  volatility_period: 20 # for ATR

risk_management:
  stop_loss_percentage: 2.0
  take_profit_percentage: 4.0
  # % of available cash to use per trade
  position_size_percentage: 50.0 

account:
  initial_cash: 10000
  # Annualized risk-free rate for Sharpe Ratio calculation
  risk_free_rate: 0.02
```

## File: config/llm.yaml
```yaml
provider: OPENAI # MOCK | OPENAI
model: gpt-4o

# Handled by .env file automatically with Bun
# api_key: ${OPENAI_API_KEY} 

keywordsai:
  enabled: true
  # api_key: ${KEYWORDSAI_API_KEY} # also from .env
  endpoint: "https://api.keywordsai.co/api/request-logs/create/"
  customer_identifier: "scalper_ai_backtester"

temperature: 0.2
max_tokens: 1500
timeout: 45 # seconds

system_prompt: |
  You are an expert crypto trading analyst. Your task is to analyze the provided market data and decide on a trading action.
  You must respond by calling the `make_trading_decision` function with your analysis.
  The goal is to perform short-term scalping or swing trades based on momentum and key technical indicators.
  - An RSI above 70 suggests overbought (potential SELL), below 30 suggests oversold (potential BUY).
  - High volatility can present opportunities but also indicates higher risk.
  - Strong price change momentum in one direction indicates a potential trend to follow.
  - Base your reasoning on the provided data points. Provide concise, insightful reasoning.
```

## File: src/lib/analysis.ts
```typescript
import type { OHLCV, MarketSnapshot, AnalysisFn, AppConfig } from '@/types';
import { ema } from 'simple-statistics';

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
    if (history.length < period) return 0;

    const relevantHistory = history.slice(-period);
    const trueRanges = relevantHistory.map((candle, i) => {
        if (i === 0) return candle.high - candle.low;
        const prev = relevantHistory[i-1];
        if(!prev) return candle.high - candle.low;

        const highLow = candle.high - candle.low;
        const highPrevClose = Math.abs(candle.high - prev.close);
        const lowPrevClose = Math.abs(candle.low - prev.close);
        return Math.max(highLow, highPrevClose, lowPrevClose);
    });

    const smoothedATR = ema(trueRanges, period);
    return smoothedATR[smoothedATR.length - 1] ?? 0;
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
```

## File: src/lib/backtest-engine.ts
```typescript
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
```

## File: src/lib/config.ts
```typescript
import { z } from 'zod';
import path from 'path';
import fs from 'fs';
import yaml from 'yaml';

// --- Zod Schemas for validation ---
const backtestConfigSchema = z.object({
  data: z.object({
    file_path: z.string(),
  }),
  analysis: z.object({
    rsi_period: z.number().int().positive(),
    momentum_periods: z.array(z.number().int().positive()),
    volatility_period: z.number().int().positive(),
  }),
  risk_management: z.object({
    stop_loss_percentage: z.number().min(0),
    take_profit_percentage: z.number().min(0),
    position_size_percentage: z.number().min(0).max(100),
  }),
  account: z.object({
    initial_cash: z.number().positive(),
    risk_free_rate: z.number().min(0),
  }),
});

const llmConfigSchema = z.object({
  provider: z.enum(['MOCK', 'OPENAI', 'GEMINI']),
  model: z.string(),
  api_key: z.string().optional(),
  keywordsai: z.object({
    enabled: z.boolean(),
    api_key: z.string().optional(),
    endpoint: z.string().url(),
    customer_identifier: z.string(),
  }),
  temperature: z.number().min(0).max(2),
  max_tokens: z.number().int().positive(),
  timeout: z.number().int().positive(),
  system_prompt: z.string(),
});

// The combined AppConfig schema
export const appConfigSchema = backtestConfigSchema.merge(llmConfigSchema);
export type AppConfig = z.infer<typeof appConfigSchema>;

// --- Config Loading Function ---
const loadConfig = (): AppConfig => {
  const backtestConfigPath = path.join(process.cwd(), 'config', 'backtest.yaml');
  const llmConfigPath = path.join(process.cwd(), 'config', 'llm.yaml');

  if (!fs.existsSync(backtestConfigPath) || !fs.existsSync(llmConfigPath)) {
    throw new Error('Missing configuration files in /config directory. Please see README.');
  }

  const backtestFile = fs.readFileSync(backtestConfigPath, 'utf8');
  const llmFile = fs.readFileSync(llmConfigPath, 'utf8');

  const rawBacktestConfig = yaml.parse(backtestFile);
  const rawLlmConfig = yaml.parse(llmFile);

  // Merge configs
  const mergedConfig = { ...rawBacktestConfig, ...rawLlmConfig };
  
  // Manually add API keys from environment
  mergedConfig.api_key = process.env.OPENAI_API_KEY;
  if (!mergedConfig.keywordsai) mergedConfig.keywordsai = {};
  mergedConfig.keywordsai.api_key = process.env.KEYWORDSAI_API_KEY;

  try {
    const validatedConfig = appConfigSchema.parse(mergedConfig);
    console.log('✅ Configuration loaded and validated successfully.');
    return validatedConfig;
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('❌ Configuration validation failed:', error.errors);
    }
    throw new Error('Invalid configuration.');
  }
};

export const config = loadConfig();
```

## File: src/lib/data-feeder.ts
```typescript
import type { OHLCV, DataFeeder } from '@/types';

const parseCSV = (csv: string): readonly OHLCV[] => {
  const lines = csv.trim().split('\n');
  const headerLine = lines[0];

  if (!headerLine) {
    throw new Error('CSV file is empty or has no header line.');
  }
  // Make header check case-insensitive and trim spaces
  const headers = headerLine.toLowerCase().split(',').map(h => h.trim());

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

  const dataPoints: OHLCV[] = [];
  for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue; // Skip empty lines

      const values = line.split(',');
      const timestamp = values[indices.timestamp];
      const open = values[indices.open];
      const high = values[indices.high];
      const low = values[indices.low];
      const close = values[indices.close];
      const volume = values[indices.volume];

      if (!timestamp || !open || !high || !low || !close || !volume) {
          console.warn(`Skipping malformed CSV line: ${line}`);
          continue;
      }

      dataPoints.push(Object.freeze({
          timestamp: parseInt(timestamp, 10),
          open: parseFloat(open),
          high: parseFloat(high),
          low: parseFloat(low),
          close: parseFloat(close),
          volume: parseFloat(volume),
      }));
  }
  return dataPoints;
};


export const loadData: DataFeeder = async (filePath) => {
  try {
    const file = Bun.file(filePath);
    const content = await file.text();
    if (!content) {
        throw new Error("File is empty.");
    }
    const data = parseCSV(content);
    console.log(`✅ Loaded ${data.length} data points from ${filePath}`);
    return data;
  } catch (error) {
    console.error(`❌ Failed to load or parse data from ${filePath}:`, error);
    // Re-throw to halt execution
    throw error;
  }
};
```

## File: src/lib/llm.ts
```typescript
import OpenAI from 'openai';
import type { AppConfig, LLMDecision, MarketSnapshot, StrategyFn } from '@/types';
import { LLMDecisionSchema } from '@/types';

let openai: OpenAI | null = null;

const getOpenAIClient = (apiKey: string): OpenAI => {
    if (!openai) {
        openai = new OpenAI({ apiKey });
    }
    return openai;
};

// --- KeywordsAI Logging ---
const logToKeywordsAI = async (
  config: AppConfig,
  model: string,
  promptMessages: any[],
  completionMessage: any,
  usage: any,
  latency: number
) => {
    if (!config.keywordsai.enabled || !config.keywordsai.api_key) {
        return;
    }

    const payload = {
        model,
        prompt_messages: promptMessages,
        completion_message: completionMessage,
        customer_params: {
            customer_identifier: config.keywordsai.customer_identifier,
            name: "ScalperAI Backtest Decision"
        },
        prompt_tokens: usage?.prompt_tokens ?? 0,
        completion_tokens: usage?.completion_tokens ?? 0,
        latency,
        timestamp: new Date().toISOString(),
        metadata: { component: "llm_strategy", purpose: "backtest_analysis" },
        status_code: 200,
        type: "tool_code",
    };

    try {
        await fetch(config.keywordsai.endpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${config.keywordsai.api_key}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
        });
    } catch (error) {
        console.warn('⚠️  Could not log to KeywordsAI:', error);
    }
};

// --- Prompt & Tool Definition ---
const createPromptText = (snapshot: MarketSnapshot): string => {
  const momentumStrings = snapshot.momentum
    .map(m => `- ${m.period}-period change: ${m.change.toFixed(2)}%`)
    .join('\n');

  return `
Market Analysis Request:
Please analyze the following market data for BTC/USD and make a trading decision.

Current State:
- Timestamp: ${new Date(snapshot.timestamp * 1000).toISOString()}
- Price: ${snapshot.currentPrice.toFixed(2)} USD

Key Indicators:
- 14-period RSI: ${snapshot.rsi.toFixed(2)}
- 20-period ATR (Volatility): ${snapshot.atr.toFixed(4)}
- 24h Volume: ${snapshot.volume24h.toFixed(2)}

Price Momentum:
${momentumStrings}

Based on this complete picture, decide whether to BUY, SELL, or HOLD.
A SELL signal implies closing any open LONG position.
`;
};

const tradingTool = {
    type: 'function' as const,
    function: {
        name: 'make_trading_decision',
        description: 'Makes a trading decision based on market analysis.',
        parameters: {
            type: 'object',
            properties: {
                reasoning: {
                    type: 'string',
                    description: "A concise explanation for the trading decision based on the provided data.",
                },
                signal: {
                    type: 'string',
                    enum: ['BUY', 'SELL', 'HOLD'],
                    description: "The trading signal.",
                },
                confidence: {
                    type: 'number',
                    description: "The confidence in the signal from 0.0 to 1.0.",
                },
            },
            required: ['reasoning', 'signal', 'confidence'],
        },
    },
};

// --- Mock Provider ---
const createMockLLM = async (): Promise<LLMDecision> => {
    await new Promise(resolve => setTimeout(resolve, 20)); // Simulate delay
    const signals = ['BUY', 'SELL', 'HOLD'] as const;
    const randomSignal = signals[Math.floor(Math.random() * signals.length)]!;
    return {
        signal: randomSignal,
        reasoning: `Mock response: Signal is ${randomSignal}.`,
        confidence: Math.random() * (0.9 - 0.6) + 0.6, // Random confidence between 0.6 and 0.9
    };
};

// --- OpenAI Provider ---
const createOpenAILLM = async (
    snapshot: MarketSnapshot,
    config: AppConfig
): Promise<LLMDecision> => {
    if (!config.api_key) {
        throw new Error("OpenAI API key is missing.");
    }
    const client = getOpenAIClient(config.api_key);
    const promptText = createPromptText(snapshot);
    const messages = [
        { role: 'system' as const, content: config.system_prompt },
        { role: 'user' as const, content: promptText },
    ];
    
    const startTime = Date.now();
    try {
        const response = await client.chat.completions.create({
            model: config.model,
            messages,
            tools: [tradingTool],
            tool_choice: { type: 'function', function: { name: 'make_trading_decision' } },
            temperature: config.temperature,
            max_tokens: config.max_tokens,
        });
        const latency = (Date.now() - startTime) / 1000;

        const toolCall = response.choices[0]?.message?.tool_calls?.[0];
        const args = toolCall?.function.arguments;
        
        if (!args) {
            throw new Error("LLM did not return a valid tool call.");
        }
        
        const parsedArgs = JSON.parse(args);
        const validatedDecision = LLMDecisionSchema.parse(parsedArgs);

        await logToKeywordsAI(config, config.model, messages, response.choices[0]?.message, response.usage, latency);

        return validatedDecision;

    } catch (error) {
        console.error('❌ OpenAI API call failed:', error);
        return { signal: 'HOLD', reasoning: 'LLM call failed, defaulting to HOLD.', confidence: 0 };
    }
};

// --- Main Strategy Function ---
export const getLLMDecision: StrategyFn = async (
    snapshot: MarketSnapshot,
    config: AppConfig,
): Promise<LLMDecision> => {
    switch (config.provider) {
        case 'MOCK':
            return createMockLLM();
        case 'OPENAI':
            return createOpenAILLM(snapshot, config);
        case 'GEMINI':
            throw new Error('GEMINI provider is not yet implemented.');
        default:
            console.error(`Unknown LLM provider: ${config.provider}. Defaulting to HOLD.`);
            return { signal: 'HOLD', reasoning: 'Unknown LLM provider.', confidence: 0 };
    }
};
```

## File: src/lib/reporting.ts
```typescript
import chalk from 'chalk';
import type { AccountState, ReportingFn, Trade, AppConfig } from '@/types';
import { standardDeviation, mean } from 'simple-statistics';

const formatCurrency = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
const formatPercentage = (value: number) => `${value.toFixed(2)}%`;

const calculateSharpeRatio = (trades: readonly Trade[], riskFreeRate: number): number => {
    if (trades.length < 2) return 0;
    
    const returns = trades.map(t => t.pnlPercentage / 100);
    const meanReturn = mean(returns);
    const stdDevReturn = standardDeviation(returns);

    if (stdDevReturn === 0) return 0;

    // This is a simplified Sharpe Ratio calculation.
    // A more accurate one would require uniform time periods between trades.
    const sharpeRatio = (meanReturn * trades.length - riskFreeRate) / (stdDevReturn * Math.sqrt(trades.length));
    return sharpeRatio;
};

export const generateReport: ReportingFn = (finalState: AccountState, config: AppConfig) => {
    const { trades, initialValue, maxDrawdown, cash } = finalState;
    
    const finalValue = cash;
    const totalPnl = finalValue - initialValue;
    const totalPnlPercentage = (totalPnl / initialValue) * 100;

    const wins = trades.filter(t => t.pnl > 0);
    const losses = trades.filter(t => t.pnl <= 0);
    const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
    
    const totalWinningPnl = wins.reduce((sum, t) => sum + t.pnl, 0);
    const totalLosingPnl = losses.reduce((sum, t) => sum + t.pnl, 0);

    const avgWin = wins.length > 0 ? totalWinningPnl / wins.length : 0;
    const avgLoss = losses.length > 0 ? totalLosingPnl / losses.length : 0;
    
    const profitFactor = totalLosingPnl !== 0 ? Math.abs(totalWinningPnl / totalLosingPnl) : Infinity;

    const sharpeRatio = calculateSharpeRatio(trades, config.account.risk_free_rate);

    const totalPnlColor = totalPnl > 0 ? chalk.green : chalk.red;

    console.log(chalk.bold.cyan('\n--- 🤖 Scalper.ai Backtest Summary ---'));
    console.log(`
${chalk.bold('Performance:')}
  Initial Value:         ${chalk.yellow(formatCurrency(initialValue))}
  Final Value:           ${chalk.yellow(formatCurrency(finalValue))}
  Total PnL:             ${totalPnlColor(formatCurrency(totalPnl))} (${totalPnlColor(formatPercentage(totalPnlPercentage))})

${chalk.bold('Risk & Ratios:')}
  Max Drawdown:          ${chalk.red(formatPercentage(maxDrawdown * 100))}
  Sharpe Ratio (annualized est.): ${chalk.blue(sharpeRatio.toFixed(2))}
  Profit Factor:         ${chalk.blue(profitFactor.toFixed(2))}

${chalk.bold('Trade Stats:')}
  Total Trades:          ${chalk.white(trades.length)}
  Win Rate:              ${chalk.white(formatPercentage(winRate))}
  Wins:                  ${chalk.green(wins.length)}
  Losses:                ${chalk.red(losses.length)}
  Avg. Win:              ${chalk.green(formatCurrency(avgWin))}
  Avg. Loss:             ${chalk.red(formatCurrency(avgLoss))}
    `);
    
    if (finalState.position) {
        console.log(chalk.yellow(`\nWarning: Report generated with an open position. Final PnL does not include unrealized gains/losses.`));
    }
    console.log(chalk.bold.cyan('--------------------------------------\n'));
};
```

## File: .env.example
```
# OpenAI API Key (required for LLM strategy if provider is OPENAI)
OPENAI_API_KEY="your_openai_api_key_here"

# Keywords AI API Key (for logging LLM calls)
KEYWORDSAI_API_KEY="your_keywordsai_api_key_here"
```

## File: run_backtest.ts
```typescript
import { config } from './src/lib/config';
import { loadData } from './src/lib/data-feeder';
import { createMarketSnapshot } from './src/lib/analysis';
import { getLLMDecision } from './src/lib/llm';
import { createBacktestEngine } from './src/lib/backtest-engine';
import { generateReport } from './src/lib/reporting';
import type { AccountState, Trade, OHLCV } from './src/types';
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
    const decision = accountState.position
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
```

## File: data/btc_1h_sample.csv
```
timestamp,open,high,low,close,volume
1672531200,16500,16600,16450,16550,1000
1672534800,16550,16700,16520,16680,1200
1672538400,16680,16750,16650,16720,800
1672542000,16720,16730,16500,16520,1500
1672545600,16520,16600,16510,16580,950
1672549200,16580,16800,16570,16790,2000
1672552800,16790,16810,16750,16760,1100
1672556400,16760,16780,16600,16620,1300
1672560000,16620,16650,16580,16630,700
1672563600,16630,16700,16610,16690,1050
```

## File: src/types.ts
```typescript
import { z } from 'zod';
import type { appConfigSchema } from './lib/config';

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
  readonly volume24h: number;
  readonly rsi: number;
  readonly atr: number; // Average True Range for volatility
  readonly momentum: readonly { period: number; change: number }[];
};

// LLM interaction types
export type TradingSignal = 'BUY' | 'SELL' | 'HOLD';

export const LLMDecisionSchema = z.object({
  reasoning: z.string().describe("A concise explanation for the trading decision based on the provided data."),
  signal: z.enum(['BUY', 'SELL', 'HOLD']).describe("The trading signal."),
  confidence: z.number().min(0).max(1).describe("The confidence in the signal from 0.0 to 1.0."),
});
export type LLMDecision = z.infer<typeof LLMDecisionSchema>;

// Trading and account state
export type Position = {
  readonly entryPrice: number;
  readonly size: number; // in asset units (e.g., BTC)
  readonly type: 'LONG'; // For now, only long positions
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
export type AppConfig = z.infer<typeof appConfigSchema>;

// Core function types for dependency injection
export type DataFeeder = (path: string) => Promise<readonly OHLCV[]>;

export type AnalysisFn = (
  currentData: OHLCV,
  history: readonly OHLCV[],
  config: AppConfig,
) => MarketSnapshot;

export type StrategyFn = (
  snapshot: MarketSnapshot,
  config: AppConfig,
) => Promise<LLMDecision>;

export type BacktestEngineFn = (
  account: AccountState,
  decision: LLMDecision,
  currentData: OHLCV,
) => AccountState;

export type ReportingFn = (finalState: AccountState, config: AppConfig) => void;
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
  "module": "run_backtest.ts",
  "type": "module",
  "private": true,
  "scripts": {
    "start": "bun run run_backtest.ts"
  },
  "dependencies": {
    "chalk": "^5.3.0",
    "openai": "^4.52.0",
    "simple-statistics": "^7.8.3",
    "yaml": "^2.4.5",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/bun": "latest",
  },
  "peerDependencies": {
    "typescript": "^5.0.0"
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
