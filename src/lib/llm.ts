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