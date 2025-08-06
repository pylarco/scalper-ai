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