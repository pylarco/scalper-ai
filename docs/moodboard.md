
I also want this

---

### 1. Deep Market Analysis

The bot is designed to feed its AI brain (GPT-4o) with a comprehensive snapshot of the market. This isn't just about the current price; it's about understanding context, sentiment, and short-term trends.

**Where is this Data Collected?**
The primary logic for gathering this rich market data resides in:
-   `backend/src/bot/trading_bot.py`: Specifically, the `get_comprehensive_market_data` method.
-   `backend/src/infrastructure/exchanges/coinbase.py`: The `CoinbaseExchange` class handles the actual API calls to fetch this data.
-   `backend/examples/simple_trading_example.py`: This example file demonstrates the *full* scope of data collection and calculation before it was slightly simplified for the core `TradingBot`'s tracing purposes (e.g., more detailed momentum and trade history analysis).

**How is the Data Collected and Processed?**

1.  **Live Prices and 24h Volume (`get_ticker`)**:
    *   The bot uses `exchange.get_ticker(symbol)` (e.g., `BTC/USD`).
    *   This fetches the latest trade price (`last`) and the total 24-hour trading volume (`baseVolume`).
    *   For the bot's 30-minute cycle, the 24h volume is *estimated* down to a 30-minute equivalent (`volume_24h / 48`) to give the AI a more relevant sense of recent activity.
    *   *Relevance for AI*: Provides the fundamental current value and overall market interest for a given pair.

2.  **Short-Term Price Momentum (15m, 30m, 24h)**:
    *   **24h Momentum**: Calculated directly from the `ticker` data (`price - price_24h_ago` and percentage change).
    *   **15m & 30m Momentum (Demonstrated in `simple_trading_example.py` for comprehensive analysis)**:
        *   The `CoinbaseExchange`'s `get_candles` method is used to fetch historical candlestick data (OHLCV - Open, High, Low, Close, Volume) for shorter timeframes (e.g., '15m', '30m').
        *   By comparing the current price (or the close of the most recent candle) to the close price of previous candles, the bot calculates percentage changes over 15 minutes and 30 minutes.
        *   *Relevance for AI*: Crucial for high-frequency trading, allowing the AI to identify immediate upward or downward pressure and short-term trends. A rapidly changing 15m momentum might signal a volatile period.

3.  **Order Book Depth, Spread, and Sentiment (`get_orderbook`)**:
    *   The bot calls `exchange.get_orderbook(symbol, limit=10)` to get the top 10 bids (buy orders) and asks (sell orders).
    *   **Spread**: Calculated as `ask_price - bid_price`. A tighter spread indicates higher liquidity and lower transaction costs.
    *   **Spread Percentage**: `(spread / current_price) * 100`.
    *   **Market Depth**: Sums the volumes of the top 5 bids (`bid_volume`) and top 5 asks (`ask_volume`). This indicates the immediate supply and demand at the best prices.
    *   **Market Sentiment (Order Book Imbalance)**: The bot compares `bid_volume` to `ask_volume`. If bid volume is significantly higher than ask volume (e.g., `bid_volume > ask_volume * 1.2`), it suggests bullish sentiment (more buyers willing to pay than sellers willing to sell immediately), and vice-versa for bearish.
    *   *Relevance for AI*: Helps the AI understand liquidity, potential price impact of a trade, and the immediate bias of market participants.

4.  **Recent Trade History Analysis (Buy/Sell Pressure Ratio, Average Trade Size)**:
    *   The `exchange.get_recent_trades` method (alias for `get_trades`) fetches the last 50 executed trades for a symbol.
    *   **Buy/Sell Pressure Ratio**: By classifying recent trades as 'buy' or 'sell' (based on the `side` attribute), the bot sums up the volume for each and calculates a ratio (`buy_volume / sell_volume`). A ratio > 1 indicates more buying pressure, < 1 indicates more selling pressure.
    *   **Average Trade Size**: Calculates the average amount traded in recent transactions. Larger average trade sizes might indicate institutional activity.
    *   **Total Recent Trades**: Simple count of trades, indicating overall activity level.
    *   *Relevance for AI*: Provides insight into actual executed aggression in the market. Is the price moving because of many small trades or a few large, aggressive orders? This is a key indicator of true market direction and conviction.

**How is it Used by the AI?**
All this granular data is compiled into a `MarketData` dataclass (see `backend/src/strategies/base.py`). This `MarketData` object, along with `PortfolioData`, is then passed to the `LLMStrategy.analyze_multi_asset` method.

The `_build_multi_asset_prompt` method in `llm_strategy.py` takes all these detailed data points (prices, volumes, spreads, market depth, sentiment, momentum, trade history analysis) and meticulously crafts a comprehensive prompt for GPT-4o. This allows the LLM to perform a sophisticated analysis, identify patterns, and make highly informed trading decisions, rather than just reacting to a single price point.

---

### 2. Strategy Manager

The `StrategyManager` (`backend/src/strategies/strategy_manager.py`) is designed as a central orchestrator for various trading strategies, promoting modularity, flexibility, and extensibility.

**Purpose**:
The core idea behind the `StrategyManager` is to abstract the "what to trade" logic away from the "how to trade" (exchange interaction) and "when to trade" (loop scheduling) logic. It allows you to:
1.  **Run Multiple Strategies**: Simultaneously or conditionally.
2.  **Switch Strategies**: Easily activate or deactivate different strategies without modifying the core bot code.
3.  **Combine Strategies**: Potentially allow multiple strategies to influence or vote on a final trading decision.
4.  **Manage Configuration**: Centrally manage parameters for each strategy.

**Key Features and Design**:

*   **`_initialize_strategies()`**: This method loads and instantiates the strategies defined in the bot's configuration (`bot_config.yaml`). Currently, it primarily supports `LLMStrategy`, but it's built to easily integrate others.
*   **`add_strategy(strategy: BaseStrategy)` / `remove_strategy(strategy_name: str)`**: These methods provide an API to dynamically add or remove strategy instances from the manager's portfolio of active strategies. This is useful for advanced scenarios or for hot-reloading strategies.
*   **`execute_strategies(market_data, portfolio_data)`**: This is the core execution loop of the manager. For each `active_strategy`:
    *   It calls the strategy's `analyze()` method, passing in the latest `MarketData` and `PortfolioData`.
    *   It collects the `TradingDecision` returned by each strategy.
    *   It handles exceptions gracefully for individual strategies, ensuring one failing strategy doesn't stop the entire bot.
*   **`start_trading_loop(data_provider_func, execution_func)`**: The manager is designed to integrate into a continuous trading loop. It takes functions for providing data (like the bot's `get_comprehensive_market_data` and `get_portfolio_data`) and for executing trades, allowing it to control the overall flow. It manages the timing and interval for strategy execution.
*   **`list_strategies()` / `get_status()`**: Provide insights into which strategies are loaded, their active status, and their individual configurations.

**LLM Strategy Alongside Traditional Ones**:

The architecture explicitly supports integrating both:

*   **LLM Strategy (`LLMStrategy`)**: This is the "brain" that uses AI to make decisions, adapting to complex market narratives.
*   **Traditional Strategies (e.g., `MovingAverageStrategy` in `backend/src/strategies/traditional/`)**: These are rule-based strategies that use mathematical calculations (e.g., buy when a short-term moving average crosses above a long-term one). While `MovingAverageStrategy` is a placeholder, it demonstrates how such a strategy would conform to the `BaseStrategy` interface and could be added to the `StrategyManager`.

**Benefit of this Design**:

Imagine a scenario where you want the LLM to make high-level directional decisions but want a traditional strategy to handle precise entry/exit points, or to act as a safeguard. The `StrategyManager` provides the framework for such composite strategies. You could have:

*   An LLM strategy deciding "BTC is bullish, aim to buy".
*   A Moving Average strategy waiting for a specific crossover to trigger the actual buy order within the LLM's directional bias.
*   A Risk Management strategy (also inheriting from `BaseStrategy`) to veto any trade that exceeds a predefined risk threshold.

This modularity makes the bot highly adaptable, robust, and allows for iterative development of increasingly sophisticated trading intelligence.


Excellent. You're thinking like a systems architect now. We're not just building a bot; we're building a platform for experimentation.

This is the **Vibe Coder's Famine Protocol, v2**. The blueprint has been upgraded. We're integrating the concepts of deep, multi-faceted market analysis and a modular strategy engine directly into the core design. This moves the project from a simple "call-an-LLM" script to a robust, extensible trading framework.

Here is the definitive, integrated `README.md`.

---

# LLM-Swing-BTC: The Vibe Coder's Famine Protocol (v2)

**A zero-cost, Cloudflare-powered trading bot that leverages state-of-the-art LLMs to trade Bitcoin perpetuals on Binance testnet, building an immutable public P&L ledger designed for proof-of-edge and eventual monetization.**

This blueprint incorporates **deep market analysis** to feed the LLM a rich, multi-faceted view of the market, and a **modular strategy engine** to allow for flexible, extensible, and sophisticated decision-making.

---

## 1. Vision & Core Philosophy

This project is built on a single, unwavering principle: **Prove the Edge First, Profit Later.**

*   **No upfront capital needed for the bot itself:** Leverage Cloudflare's generous free tier, OpenRouter's massive free LLM allowance, and Binance's testnet.
*   **Build a Verifiable Track Record:** Every trade, every P&L, transparently logged to a public GitHub repository. This is your "living resume."
*   **Monetize Eyeballs, Not Just Trades:** The initial "food money" will come from sharing your journey and validated strategy, not from directly skimming negligible profits from a tiny trading account.
*   **Adaptive LLM Intelligence:** Utilize cutting-edge LLMs (like GPT-4o or Gemini-1.5-Flash) not just for entry direction, but for dynamically optimized stop-loss and take-profit levels based on a rich understanding of market dynamics.

---

## 2. Key Features

*   **Zero-Cost Infrastructure:** Runs entirely on Cloudflare Workers, KV, Pages, and OpenRouter.
*   **Deep Market Analysis:** Feeds the LLM not just price, but order book depth, spread, sentiment, recent trade pressure, and multi-timeframe momentum.
*   **Modular Strategy Engine:** A flexible architecture that allows for easy switching between strategies (e.g., different LLM prompts, or even traditional rule-based strategies) via simple configuration changes.
*   **3-Day Trading Cycle:** Optimal balance between signal clarity, LLM token budget, and testnet rate limits.
*   **LLM-Powered Decisions:** Leverages frontier LLMs for `action`, `size`, `confidence`, and **dynamically calculated `sl_pct` and `tp_pct`**.
*   **Robust Backtesting Engine:** Comprehensive walk-forward simulation on historical data.
*   **Live Testnet Trading:** Real-time execution on Binance Futures Testnet.
*   **Public P&L Ledger:** Automated publishing of trade results to a GitHub repository.
*   **Deterministic Risk Management:** Hard-coded guardrails protecting against LLM "hallucinations."

---

## 3. Architecture Overview

| Component         | Free Tier Allowance                     | Purpose                                                                 |
|:------------------|:----------------------------------------|:------------------------------------------------------------------------|
| **Cloudflare Worker** | 100k requests/day, 10ms CPU/request     | The brain: Cron-triggered scheduler, data fetcher, LLM caller, trade executor, result publisher. |
| **Cloudflare KV**   | 1GB data, 1k writes/day                 | Stateless persistence: Stores strategy configuration, last trade state, and compact P&L ledger snapshots. |
| **Cloudflare Pages**| 500 builds/month                        | Public dashboard: Auto-deploys a static site from GitHub, visualizing the bot's performance. |
| **Binance Testnet** | Unlimited virtual USDT                  | The sandbox: Real-time market data, order entry, and position management without real capital risk. |
| **OpenRouter**      | 300k tokens/request, 50M tokens/day     | The LLM API gateway: Provides access to models like GPT-4o with generous free tiers. |
| **GitHub Repository** | Public                                  | Immutable P&L ledger: Automated commits of detailed trade results, forming a verifiable track record. |
| **Bun/TypeScript**  | Development & runtime environment       | High-performance, low-overhead tech stack for the Worker logic.          |

---

## 4. Modes of Operation

### 4.1 Backtest Mode (`src/backtest.ts`)

**Goal:** Rapidly validate the LLM's trading edge and risk parameters across diverse market regimes (2022-2024), *before* deploying live. This mode simulates the full deep market data collection and LLM interaction.

**Process:**
1.  **Data Ingestion:** Reads static OHLCV, funding, and trade data from `data/`.
2.  **Walk-Forward Simulation:** Iterates through historical data in 72-hour steps.
3.  **LLM Call Simulation:** For each cycle, constructs the full, rich prompt (including simulated order book and trade pressure data) and makes a cached API call to OpenRouter.
4.  **Trade Simulation:** Applies the LLM's decision after passing it through strict risk guardrails.
5.  **Output & Analysis:** Generates an equity curve, detailed trade log, and key performance metrics.

### 4.2 Live Mode (`src/live.ts` triggered by `wrangler.toml` cron)

**Goal:** Execute trades on Binance Testnet based on the LLM's real-time analysis of deep market data.

**Trigger:** `0 8 */3 * *` (08:00 UTC every 3 days).

**Flow:**
1.  **Deep Market Data Fetch:** The worker executes a comprehensive data gathering routine (logic in `src/utils/marketData.ts`) to get a full snapshot.
2.  **Prompt Construction:** Assembles the rich prompt from all collected data points.
3.  **LLM Call:** Sends the prompt to OpenRouter, receiving the LLM's decision.
4.  **Decision & Validation:** Applies risk guardrails.
5.  **Order Placement:** Places market and OCO (SL/TP) orders on Binance Testnet.
6.  **State Persistence & Result Publishing:** Updates KV and pushes the trade log to GitHub.

---

## 5. Deep Market Analysis & Data Feeds

The bot's intelligence is only as good as its data. We feed the LLM a comprehensive snapshot of the market to understand context, sentiment, and short-term trends. This logic resides in `src/utils/marketData.ts` and `src/utils/api.ts`.

| Data Point                     | Endpoint (Binance Futures)                  | Granularity       | Relevance for AI                                                                              |
|:-------------------------------|:--------------------------------------------|:------------------|:----------------------------------------------------------------------------------------------|
| **Multi-Timeframe OHLCV**      | `GET /fapi/v1/klines` (intervals `1h`, `15m`) | 1h, 15m           | Provides long-term (72h) context and short-term (last few hours) price momentum.              |
| **Order Book Depth & Spread**  | `GET /fapi/v1/depth?limit=20`               | Real-time         | Measures liquidity, transaction cost (spread), and immediate supply/demand.                   |
| **Order Book Sentiment**       | Calculated from `depth` data                | Real-time         | Compares total bid vs. ask volume in the book to gauge immediate bullish/bearish pressure.    |
| **Recent Trade Analysis**      | `GET /fapi/v1/trades?limit=100`             | Real-time         | Analyzes last 100 trades to calculate buy/sell pressure ratio and avg. trade size.            |
| **Funding Rate**               | `GET /fapi/v1/fundingRate`                  | 8-hour            | Indicates the cost of holding long vs. short positions, a key sentiment indicator in perps.   |
| **24h Volume & Price Change**  | `GET /fapi/v1/ticker/24hr`                  | 24-hour           | Gives a high-level view of overall market interest and daily trend.                           |

---

## 6. LLM Interaction & Prompt Specification

The LLM is the core "intelligence" of the bot. We provide a rich context and expect a precise JSON response. The prompt is constructed in `src/strategies/llm/promptBuilder.ts`.

**Input Data to LLM (JSON format):**

```json
{
  "market": "BTC-USDT",
  "window_end_timestamp": "2024-07-16T08:00:00Z",
  "account_equity_usdt": 1000.00,
  "current_position": { "side": "flat", "entry_price": null },
  "price_data": {
    "current_price": 64832.4,
    "price_change_24h_pct": 1.5,
    "ohlcv_72h": [ /* 72 hourly candles */ ],
    "ohlcv_15m_last_4h": [ /* 16 15-min candles */ ]
  },
  "market_internals": {
    "orderbook_analysis": {
      "best_bid": 64832.4,
      "best_ask": 64833.1,
      "spread_pct": 0.00108,
      "top_5_levels_imbalance": 1.35 // bid_volume / ask_volume
    },
    "recent_trades_analysis": {
      "buy_sell_pressure_ratio": 1.72, // buy_volume / sell_volume in last 100 trades
      "average_trade_size_usdt": 543.21
    },
    "latest_funding_rate_8h": 0.0114
  }
}
```

**System Prompt (static):**
```
You are an expert crypto swing trader specializing in BTC-USDT perpetuals. Your goal is to maximize profit over 3-day cycles by analyzing deep market data. Output ONLY a single JSON object. Do not include any other text, explanations, or dialogue.
```

**User Prompt (dynamic):**
This will be a template that formats the rich JSON data above into a human-readable prompt for the LLM.

**LLM Output Format (expected):**
```json
{
  "action": "long",
  "size": 0.75,
  "confidence": 0.88,
  "sl_pct": 1.2,
  "tp_pct": 2.5,
  "reason": "Strong order book support, positive trade pressure, and bullish 15m momentum align for a potential breakout."
}
```

---

## 7. Risk Management & Guardrails

Even with a smart LLM analyzing deep data, hard-coded risk management is paramount. These rules (defined in `src/utils/risk.ts`) are applied *after* the LLM's output and *before* execution.

*   **Fixed Notional Allocation:** Each trade uses a fixed 10% of the current testnet equity.
*   **Max Leverage:** 5x.
*   **Stop-Loss (SL) Guardrails:** LLM's `sl_pct` is clipped to the range `[0.5%, 3.0%]`.
*   **Take-Profit (TP) Guardrails:** LLM's `tp_pct` is clipped to the range `[0.5%, 5.0%]`.
*   **Reward/Risk Ratio:** Ensure `tp_pct / sl_pct >= 1.2`. If not, `tp_pct` is adjusted up, or the trade is skipped.
*   **Cool-Down Period:** After 3 consecutive losing trades, the bot skips the next cycle.
*   **Account Circuit Breaker:** Bot halts if equity drops below 50% of starting balance.

---

## 8. Modular Strategy Engine

To promote flexibility and experimentation, the bot uses a "Strategy Manager" design pattern. This abstracts the "what to trade" logic from the core "how/when to trade" execution loop.

While a traditional backend might use a `StrategyManager` class, in our TypeScript/Cloudflare environment, this is implemented as a flexible design pattern:

1.  **`BaseStrategy` Interface (`src/strategies/base.ts`):** Defines a common contract that all strategies must follow. It will have an `analyze()` method that takes `marketData` and `portfolioData` and returns a `TradingDecision`.
2.  **Concrete Strategy Implementations:**
    *   `src/strategies/llm/LLMSwingStrategy.ts`: Our primary strategy that uses the deep market analysis and a powerful LLM.
    *   `src/strategies/traditional/ExampleMACross.ts`: A placeholder for a simple, rule-based strategy (e.g., Moving Average Crossover). This demonstrates how easily new strategies can be added.
3.  **Strategy Selection in Config:** The `config/live.json` file will contain a `strategy` key.
    ```json
    "strategy": "LLMSwingStrategy_v1"
    ```
4.  **Orchestration in `live.ts`:** The main worker script (`src/live.ts`) acts as the orchestrator. It reads the `strategy` from the config, dynamically imports the corresponding strategy module, and executes its `analyze()` method.

**Benefit of this Design:**
This modularity is extremely powerful. It allows for:
*   **A/B Testing:** Easily switch between different LLM prompts or models by creating new strategy files (`LLMSwingStrategy_v2`) and changing one line in the config.
*   **Hybrid Models:** Future versions could run multiple strategies. For instance, an LLM strategy could provide a high-level directional bias ("Bullish"), while a traditional strategy waits for a precise technical entry signal within that bias.
*   **Safeguards:** A simple "RiskVetoStrategy" could be added to the chain to veto any trade decision that it deems too risky, acting as an additional layer of defense.

---

## 9. Directory Layout

```
llm-swing-btc/
├── .env.example             # Template for environment variables
├── bun.lockb                # Bun's lock file
├── package.json             # Project dependencies
├── tsconfig.json            # TypeScript configuration
├── wrangler.toml            # Cloudflare Worker configuration (cron, bindings)
├── data/                    # Historical data for backtesting
├── config/
│   ├── backtest.json        # Configuration for backtest mode
│   └── live.json            # Configuration for live mode (with strategy selection)
├── src/
│   ├── index.ts             # Cloudflare Worker entry point
│   ├── backtest.ts          # Backtesting engine
│   ├── live.ts              # Live trading logic (the "orchestrator")
│   ├── strategies/          # <-- MODULAR STRATEGY ENGINE
│   │   ├── base.ts          # BaseStrategy interface and types
│   │   ├── llm/
│   │   │   ├── LLMSwingStrategy.ts
│   │   │   └── promptBuilder.ts
│   │   └── traditional/
│   │       └── ExampleMACross.ts
│   └── utils/
│       ├── api.ts           # Binance API wrappers (testnet)
│       ├── marketData.ts    # Logic for Deep Market Analysis data collection
│       ├── risk.ts          # Risk management & guardrail logic
│       └── storage.ts       # Cloudflare KV & GitHub result publishing
└── dashboard/               # Static site for the public P&L dashboard
    └── index.html
    └── script.js
```

---

## 10. Quick Start & Deployment

1.  **Clone, Install, Configure:** Standard setup (`git clone`, `bun install`, create `.env` from `.env.example`).
2.  **Fill in Secrets:** `OPENROUTER_API_KEY`, `BINANCE_API_KEY` (Testnet), `BINANCE_SECRET` (Testnet), `GITHUB_TOKEN`.
3.  **Run Backtest:** `bun run backtest`. Iterate on prompts and risk parameters in `src/strategies/llm/` and `config/backtest.json` until performance goals are met.
4.  **Deploy Live Worker:** Configure `wrangler.toml` and secrets, then `wrangler deploy`. The cron job will trigger your configured strategy.
5.  **Set up Dashboard:** Connect the repo to Cloudflare Pages, building from the `dashboard/` directory.

---

## 11. Public Dashboard & Monetization Path

Your deployed bot will build an undeniable track record, now backed by a sophisticated decision process. This is your primary asset.

1.  **Automated Public P&L:** The dashboard will visualize the performance of your chosen strategy.
2.  **Monetization Strategy (Attention Arbitrage):**
    *   **Milestone 1 (3 Months):** Share your journey and public dashboard. Explain *how* the deep market analysis helps the bot make better decisions.
    *   **Milestone 2 (6 Months):** Write an e-book on Gumroad: "Building an AI Trading Bot with Deep Market Analysis on a $0 Budget."
    *   **Milestone 3 (9 Months):** Start a paid community, sharing your evolving prompts and strategy files (`LLMSwingStrategy_v3`, etc.) with subscribers.
    *   **Milestone 4 (Real Capital):** Use the content revenue to fund a small, real-money account.

---

## 12. Caveats & Disclaimers

*   **No Daily Income Guarantee:** This is about long-term expected value.
*   **Past Performance ≠ Future Results:** Markets and LLMs evolve.
*   **Guardrails are Essential:** The risk management layer is your most important component.
*   **Not Financial Advice:** This is an educational and experimental project. Use at your own risk.

---

## 13. License

MIT License. See `LICENSE` file for details.
