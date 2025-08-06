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