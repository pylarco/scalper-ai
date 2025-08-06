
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
