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