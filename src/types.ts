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