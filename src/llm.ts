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
    if (!randomSignal) {
        // This is logically unreachable but satisfies TypeScript's noUncheckedIndexedAccess rule.
        return { reasoning: 'This is a mock response. Defaulting to HOLD.', signal: 'HOLD' };
    }
    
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