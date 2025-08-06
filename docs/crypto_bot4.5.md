# Directory Structure
```
frank_agent_examples/
  crypto_bot4.5/
    backend/
      examples/
        market_data_example.py
        README.md
        simple_trading_example.py
        test_trading_bot.py
        trading_example.py
      src/
        api/
          routers/
            strategy.py
          deps.py
          main.py
        bot/
          __init__.py
          trading_bot.py
        configs/
          exchanges/
            coinbase_production.yaml
            coinbase_sandbox_official.yaml
            coinbase_sandbox.yaml
          bot_config.yaml
          llm.yaml
        infrastructure/
          exchanges/
            __init__.py
            base.py
            binance.py
            coinbase_official.py
            coinbase.py
            factory.py
            README.md
          logging/
            __init__.py
          observability/
            logging.py
            tracing.py
          storage/
            base.py
            postgres_store.py
            s3_store.py
            sqlite_store.py
        strategies/
          traditional/
            __init__.py
            moving_average.py
          __init__.py
          base.py
          llm_strategy.py
          strategy_manager.py
      venv_clean/
        Scripts/
          activate
          activate.bat
          Activate.ps1
          deactivate.bat
        pyvenv.cfg
      env.example
      requirements_simple.txt
      run_bot.py
    frontend/
      index.html
    README.md
    start_backend.py
    start_frontend.bat
    start_frontend.sh
```

# Files

## File: frank_agent_examples/crypto_bot4.5/backend/examples/market_data_example.py
````python
import asyncio
import aiohttp
import json
from datetime import datetime


class CoinbaseMarketData:


    def __init__(self):
        self.base_url = "https://api.coinbase.com"
        self.session = None

    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()

    async def get_products(self):

        url = f"{self.base_url}/api/v3/brokerage/market/products"
        async with self.session.get(url) as response:
            data = await response.json()
            return data.get('products', [])

    async def get_ticker(self, product_id):

        url = f"{self.base_url}/api/v3/brokerage/market/products/{product_id}/ticker"
        async with self.session.get(url) as response:
            data = await response.json()


            if 'trades' in data and data['trades']:

                latest_trade = data['trades'][0]
                current_price = latest_trade.get('price', 'N/A')


                total_volume = sum(float(trade.get('size', 0)) for trade in data['trades'])

                return {
                    'price': current_price,
                    'volume_24h': f"{total_volume:.4f}",
                    'best_bid': data.get('best_bid', 'N/A'),
                    'best_ask': data.get('best_ask', 'N/A'),
                    'trades_count': len(data['trades'])
                }
            else:
                return {
                    'price': data.get('best_bid', 'N/A'),
                    'volume_24h': 'N/A',
                    'best_bid': data.get('best_bid', 'N/A'),
                    'best_ask': data.get('best_ask', 'N/A'),
                    'trades_count': 0
                }

    async def get_order_book(self, product_id, limit=10):

        url = f"{self.base_url}/api/v3/brokerage/market/product_book"
        params = {"product_id": product_id, "limit": limit}
        async with self.session.get(url, params=params) as response:
            return await response.json()

    async def get_candles(self, product_id, granularity="ONE_HOUR", limit=10):

        url = f"{self.base_url}/api/v3/brokerage/market/products/{product_id}/candles"
        params = {
            "granularity": granularity,
            "limit": limit
        }
        async with self.session.get(url, params=params) as response:
            return await response.json()


async def market_data_demo():


    print("📊 COINBASE REAL MARKET DATA")
    print("=" * 50)
    print("🌍 Accessing live production data")
    print("🔓 No authentication required")
    print("=" * 50)

    async with CoinbaseMarketData() as market:


        print("\n📋 AVAILABLE TRADING PAIRS")
        print("-" * 30)
        products = await market.get_products()


        active_products = [p for p in products if p.get('status') == 'online']
        print(f"📊 Total active products: {len(active_products)}")


        popular_pairs = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'ADA-USD']
        available_popular = [p for p in active_products if p.get('product_id') in popular_pairs]

        print("🔥 Popular pairs available:")
        for product in available_popular[:5]:
            print(f"  • {product['product_id']}: {product.get('display_name', 'N/A')}")


        print(f"\n💰 REAL-TIME BITCOIN PRICE")
        print("-" * 30)
        btc_ticker = await market.get_ticker("BTC-USD")
        btc_price = btc_ticker.get('price', 'N/A')
        volume_recent = btc_ticker.get('volume_24h', 'N/A')
        best_bid = btc_ticker.get('best_bid', 'N/A')
        best_ask = btc_ticker.get('best_ask', 'N/A')
        trades_count = btc_ticker.get('trades_count', 0)

        print(f"💰 BTC/USD Price: ${btc_price}")
        print(f"📈 Best Bid: ${best_bid}")
        print(f"📉 Best Ask: ${best_ask}")
        print(f"📊 Recent Volume: {volume_recent} BTC ({trades_count} trades)")
        print(f"⏰ Last updated: {datetime.now().strftime('%H:%M:%S')}")


        print(f"\n📈 LIVE ORDER BOOK (BTC/USD)")
        print("-" * 30)
        order_book = await market.get_order_book("BTC-USD", limit=5)

        bids = order_book.get('pricebook', {}).get('bids', [])
        asks = order_book.get('pricebook', {}).get('asks', [])

        print("📈 Top 5 Bids (buyers):")
        for i, bid in enumerate(bids[:5], 1):
            print(f"  {i}. ${bid['price']} (size: {bid['size']})")

        print("📉 Top 5 Asks (sellers):")
        for i, ask in enumerate(asks[:5], 1):
            print(f"  {i}. ${ask['price']} (size: {ask['size']})")


        print(f"\n📊 HISTORICAL CANDLES (BTC/USD)")
        print("-" * 30)
        candles = await market.get_candles("BTC-USD", granularity="ONE_HOUR", limit=5)

        if 'candles' in candles:
            print("🕐 Last 5 hourly candles (High/Low/Close):")
            for i, candle in enumerate(candles['candles'][:5], 1):
                high = candle['high']
                low = candle['low']
                close = candle['close']
                timestamp = datetime.fromtimestamp(int(candle['start']))
                print(f"  {i}. {timestamp.strftime('%H:%M')} - H:${high} L:${low} C:${close}")


        print(f"\n🔥 OTHER POPULAR CRYPTOCURRENCIES")
        print("-" * 40)
        other_coins = ['ETH-USD', 'SOL-USD', 'XRP-USD']

        for coin in other_coins:
            try:
                ticker = await market.get_ticker(coin)
                price = ticker.get('price', 'N/A')
                bid = ticker.get('best_bid', 'N/A')
                ask = ticker.get('best_ask', 'N/A')
                print(f"💰 {coin}: ${price} (Bid: ${bid}, Ask: ${ask})")
            except Exception as e:
                print(f"❌ {coin}: Error - {e}")

        print("\n✅ REAL MARKET DATA SUCCESS!")
        print("🎉 You now have access to live crypto market data!")


async def main():

    print("🚀 COINBASE MARKET DATA ACCESS")
    print("")
    print("This example demonstrates:")
    print("• Real-time cryptocurrency prices")
    print("• Live order books and trading data")
    print("• Historical price charts")
    print("• 700+ trading pairs available")
    print("• NO authentication required!")
    print("")

    await market_data_demo()

    print("\n" + "=" * 50)
    print("✅ MARKET DATA DEMO COMPLETE!")
    print("=" * 50)
    print("💡 Key Benefits:")
    print("• Real-time data for trading decisions")
    print("• No API keys needed for market data")
    print("• Perfect for price monitoring bots")
    print("• Ready for technical analysis!")
    print("")
    print("Next: Try trading_example.py for safe sandbox trading!")


if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/backend/examples/README.md
````markdown
# Coinbase Exchange Examples

**Clean, focused examples for crypto trading bot development.**

## 🎯 **Three Essential Examples**

### 📊 **Market Data** = Real production data, no authentication needed
### 🧪 **Trading** = Safe sandbox, authentication required  
### 🤖 **LLM Strategy** = AI-powered trading decisions with GPT-4o

---

## 📊 **Market Data Example** (No Auth Needed)

### `market_data_example.py` 🌟 
- **Real-time cryptocurrency prices** (700+ trading pairs)
- **Live order books** with bid/ask spreads
- **Historical candles** and volume data
- **Zero setup** - no API keys needed!

**Run it:**
```bash
python examples/market_data_example.py
```

**Perfect for:** Price monitoring, market analysis, technical analysis, portfolio tracking

---

## 🧪 **Trading Example** (Auth Required)

### `trading_example.py` 🛡️
- **Safe sandbox trading** with test funds
- **Account balance management**
- **Order placement and cancellation**  
- **Complete safety** - no real money involved

**Run it:**
```bash
python examples/trading_example.py
```

**Perfect for:** Testing trading strategies, learning order management, bot development

---

## 🤖 **LLM Strategy Pipeline** (OpenAI + Coinbase)

### `llm_strategy_pipeline_example.py` 🧠
- **GPT-4o powered trading decisions** with real market analysis
- **Complete pipeline**: Market data → Portfolio → LLM → Trading decision
- **Real market data** + safe sandbox trading
- **Intelligent reasoning** with confidence scores

**Setup:**
```bash
# 1. Add OpenAI API key to .env:
echo "OPENAI_API_KEY=your_openai_key" >> .env

# 2. Run the pipeline:
python examples/llm_strategy_pipeline_example.py
```

**What it does:**
1. Collects real market data (BTC ~$105K, live prices)
2. Gets sandbox account balance  
3. Feeds data to GPT-4o: "Using momentum strategy, what should I do?"
4. Returns structured trading decision with reasoning

**Perfect for:** AI trading bots, strategy backtesting, autonomous trading systems

---

## 🚀 **Quick Start**

### **Step 1: Market Data** (No setup needed)
```bash
python examples/market_data_example.py
```
✅ **See live crypto prices instantly!**

### **Step 2: Trading Setup** (One-time)
1. Get Coinbase Advanced Trade sandbox API credentials
2. Create `.env` file:
   ```
   COINBASE_SANDBOX_API_KEY=your_key
   COINBASE_SANDBOX_API_SECRET=your_secret
   ```
3. Test trading:
   ```bash
   python examples/trading_example.py
   ```
✅ **Practice trading safely!**

### **Step 3: AI Trading** (Optional)
1. Add OpenAI API key to `.env`:
   ```
   OPENAI_API_KEY=your_openai_key
   ```
2. Run AI pipeline:
   ```bash
   python examples/llm_strategy_pipeline_example.py
   ```
✅ **See AI make trading decisions!**

---

## 📊 **What You'll See**

### Market Data:
- **Real BTC price**: ~$105,000
- **Live order book**: Real bids/asks with trading sizes
- **Historical data**: Hourly candles with High/Low/Close
- **700+ pairs**: All major cryptocurrencies

### Trading:
- **Sandbox balance**: Test funds (BTC: 0.5, USDC: 100, etc.)
- **Safe orders**: Demo placement with automatic cancellation
- **Full API access**: All trading functions work safely

### LLM Strategy:
- **Real market analysis**: "BTC price is exceptionally high at $104K+"
- **Smart decisions**: GPT-4o chooses hold/buy/sell with reasoning
- **High confidence**: 0.90+ confidence scores on clear decisions
- **Risk awareness**: Won't trade with $0 balance or overvalued assets

---

## 🎯 **Perfect Foundation For:**

- **📊 Price monitoring bots** (market_data_example.py)
- **🧪 Trading strategy testers** (trading_example.py)  
- **🤖 AI trading systems** (llm_strategy_pipeline_example.py)
- **📈 Portfolio trackers** (market_data_example.py)
- **🤖 Arbitrage bots** (combine examples)
- **📊 Technical analysis tools** (market_data_example.py)

---

## 🛡️ **Safety**

- **Market data**: Public endpoints, no authentication, zero risk
- **Trading**: Sandbox only, test funds, zero financial risk
- **LLM decisions**: Analysis only, safe sandbox execution
- **Clean separation**: Market data and trading are completely independent

---

## 🔧 **Dependencies**

```bash
pip install aiohttp python-dotenv pyyaml openai
```

---

**🎉 Clean, focused, and ready for crypto bot development!**

- **📊 Market data**: `market_data_example.py` - real-time, no auth
- **🧪 Trading**: `trading_example.py` - safe sandbox, auth required
- **🤖 AI Strategy**: `llm_strategy_pipeline_example.py` - GPT-4o trading decisions

**That's it! Everything you need for modern crypto trading bots. 🚀**
````

## File: frank_agent_examples/crypto_bot4.5/backend/examples/simple_trading_example.py
````python
import asyncio
import sys
import os


sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'src'))

from infrastructure.exchanges.factory import ExchangeFactory, ExchangeType, Environment
from strategies.llm_strategy import LLMStrategy
from strategies.base import MarketData, PortfolioData


async def main():



    factory = ExchangeFactory()
    exchange = factory.create_exchange(ExchangeType.COINBASE_SANDBOX, Environment.SANDBOX)

    try:

        print("1. Getting complete market data...")

        symbols = ['BTC/USD', 'ETH/USD']
        prices = {}
        volumes = {}
        order_books = {}
        trades_history = {}
        momentum = {}

        for symbol in symbols:
            print(f"   Getting {symbol} data...")


            ticker = await exchange.get_ticker(symbol)
            price = float(ticker['last'])
            volume_24h = float(ticker.get('baseVolume', 0))
            volume_30min = volume_24h / 48


            try:

                candles_15m = await exchange.get_candles(symbol, timeframe='15m', limit=3)
                candles_30m = await exchange.get_candles(symbol, timeframe='30m', limit=2)

                if candles_15m and len(candles_15m) >= 2:

                    price_15m_ago = float(candles_15m[-2][4])
                    price_change_15m = price - price_15m_ago
                    price_change_pct_15m = (price_change_15m / price_15m_ago) * 100 if price_15m_ago > 0 else 0
                else:
                    price_change_pct_15m = 0

                if candles_30m and len(candles_30m) >= 2:

                    price_30m_ago = float(candles_30m[-2][4])
                    price_change_30m = price - price_30m_ago
                    price_change_pct_30m = (price_change_30m / price_30m_ago) * 100 if price_30m_ago > 0 else 0
                else:
                    price_change_pct_30m = 0

            except Exception as e:
                print(f"      ⚠️ Could not get candle data for momentum: {e}")
                price_change_pct_15m = 0
                price_change_pct_30m = 0


            price_24h_ago = float(ticker.get('open', price))
            price_change_24h = price - price_24h_ago
            price_change_pct_24h = (price_change_24h / price_24h_ago) * 100 if price_24h_ago > 0 else 0


            order_book = await exchange.get_orderbook(symbol, limit=10)


            try:
                recent_trades = await exchange.get_recent_trades(symbol, limit=50)


                if recent_trades:
                    recent_volumes = [float(trade['amount']) for trade in recent_trades[-10:]]
                    avg_trade_size = sum(recent_volumes) / len(recent_volumes) if recent_volumes else 0


                    buy_volume = sum([float(trade['amount']) for trade in recent_trades[-20:] if trade.get('side') == 'buy'])
                    sell_volume = sum([float(trade['amount']) for trade in recent_trades[-20:] if trade.get('side') == 'sell'])
                    buy_sell_ratio = buy_volume / sell_volume if sell_volume > 0 else 1

                    trades_history[symbol] = {
                        'avg_trade_size': avg_trade_size,
                        'buy_volume': buy_volume,
                        'sell_volume': sell_volume,
                        'buy_sell_ratio': buy_sell_ratio,
                        'total_recent_trades': len(recent_trades)
                    }
                else:
                    trades_history[symbol] = {'avg_trade_size': 0, 'buy_sell_ratio': 1}
            except Exception as e:
                print(f"      ⚠️ Could not get trades history: {e}")
                trades_history[symbol] = {'avg_trade_size': 0, 'buy_sell_ratio': 1}


            if order_book['bids'] and order_book['asks']:
                bid_price = order_book['bids'][0][0]
                ask_price = order_book['asks'][0][0]
                spread = ask_price - bid_price
                spread_pct = (spread / price) * 100


                bid_volume = sum([bid[1] for bid in order_book['bids'][:5]])
                ask_volume = sum([ask[1] for ask in order_book['asks'][:5]])


                volatility = abs(price_change_pct_24h)


                market_sentiment = "BULLISH" if bid_volume > ask_volume * 1.2 else "BEARISH" if ask_volume > bid_volume * 1.2 else "NEUTRAL"


                trade_data = trades_history.get(symbol, {})
                activity_level = "HIGH" if trade_data.get('total_recent_trades', 0) > 30 else "MEDIUM" if trade_data.get('total_recent_trades', 0) > 15 else "LOW"

                print(f"      Price: ${price:,.2f} ({price_change_pct_15m:+.2f}% 15m, {price_change_pct_30m:+.2f}% 30m, {price_change_pct_24h:+.2f}% 24h)")
                print(f"      Volume: {volume_30min:.4f} (30min est)")
                print(f"      Spread: ${spread:.2f} ({spread_pct:.3f}%)")
                print(f"      Market Depth: Bids {bid_volume:.2f}, Asks {ask_volume:.2f}")
                print(f"      Sentiment: {market_sentiment} | Activity: {activity_level}")
                print(f"      Buy/Sell Ratio: {trade_data.get('buy_sell_ratio', 1):.2f}")
                print(f"      Volatility: {volatility:.2f}%")


                momentum[symbol] = {
                    'price_change_15m': price_change_pct_15m,
                    'price_change_30m': price_change_pct_30m,
                    'price_change_24h': price_change_24h,
                    'price_change_pct_24h': price_change_pct_24h,
                    'volatility': volatility,
                    'market_sentiment': market_sentiment,
                    'activity_level': activity_level
                }


                prices[symbol] = price
                volumes[symbol] = volume_30min
                order_books[symbol] = {
                    'bids': order_book['bids'],
                    'asks': order_book['asks'],
                    'spread': spread,
                    'spread_pct': spread_pct,
                    'bid_volume': bid_volume,
                    'ask_volume': ask_volume,
                    'market_depth_ratio': bid_volume / ask_volume if ask_volume > 0 else 1
                }
            else:
                prices[symbol] = price
                volumes[symbol] = volume_30min
                order_books[symbol] = {'spread': 0, 'spread_pct': 0}
                momentum[symbol] = {'price_change_pct_24h': 0, 'volatility': 0}

        market_data = MarketData(
            prices=prices,
            volumes=volumes,
            order_books=order_books,
            trades_history=trades_history,
            momentum=momentum
        )


        print("2. Getting balance...")

        balances_raw = await exchange.get_balance()
        portfolio_balances = {}

        for currency, balance_info in balances_raw.items():
            if isinstance(balance_info, dict):
                available = float(balance_info.get('free', 0))
            else:
                available = float(balance_info)

            if available > 0:
                portfolio_balances[currency] = available
                print(f"   {currency}: {available:.4f}")

        portfolio_data = PortfolioData(balances=portfolio_balances, total_value_usd=0)


        print("3. Sending to LLM...")

        strategy = LLMStrategy()
        decisions = await strategy.analyze_multi_asset(market_data, portfolio_data)


        print("4. LLM Response:")
        print(f"   Confidence: {decisions.overall_confidence:.2f}")

        for decision in decisions.decisions:
            print(f"   {decision.asset}: {decision.action} ${decision.amount_usd:.0f}")
            print(f"      Strategy: {decision.reasoning}")

    finally:
        await exchange.close()


if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/backend/examples/test_trading_bot.py
````python
import asyncio
import sys
import os
import traceback


sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'src'))


print("🧪 Testing imports...")
try:
    from bot.trading_bot import TradingBot
    print("✅ TradingBot import successful")
except Exception as e:
    print(f"❌ TradingBot import failed: {e}")
    traceback.print_exc()
    sys.exit(1)

try:
    from keywordsai_tracing.main import KeywordsAITelemetry
    print("✅ KeywordsAI import successful")
except Exception as e:
    print(f"❌ KeywordsAI import failed: {e}")
    traceback.print_exc()

async def test_bot_initialization():

    print("\n🧪 Testing bot initialization...")

    try:

        bot = TradingBot()
        print("✅ Bot initialized with default config")
        print(f"   Interval: {bot.interval_minutes} minutes")
        print(f"   Min confidence: {bot.min_confidence}")
        print(f"   Max trade size: ${bot.max_trade_size}")
        print(f"   Supported symbols: {bot.supported_symbols}")


        if bot.exchange:
            print("✅ Exchange component initialized")
        else:
            print("❌ Exchange component failed")

        if bot.strategy:
            print("✅ Strategy component initialized")
        else:
            print("❌ Strategy component failed")

        return bot

    except Exception as e:
        print(f"❌ Bot initialization failed: {e}")
        traceback.print_exc()
        return None

async def test_market_data_collection(bot):

    print("\n🧪 Testing market data collection...")

    try:
        market_data = await bot.get_comprehensive_market_data()
        print("✅ Market data collection successful")
        print(f"   Symbols: {list(market_data.prices.keys())}")
        print(f"   Prices: {market_data.prices}")
        print(f"   Has volumes: {bool(market_data.volumes)}")
        print(f"   Has momentum: {bool(market_data.momentum)}")
        return market_data

    except Exception as e:
        print(f"❌ Market data collection failed: {e}")
        traceback.print_exc()
        return None

async def test_portfolio_data(bot):

    print("\n🧪 Testing portfolio data collection...")

    try:
        portfolio_data = await bot.get_portfolio_data()
        print("✅ Portfolio data collection successful")
        print(f"   Balances: {portfolio_data.balances}")
        print(f"   Total value: ${portfolio_data.total_value_usd:.2f}")
        return portfolio_data

    except Exception as e:
        print(f"❌ Portfolio data collection failed: {e}")
        traceback.print_exc()
        return None

async def test_ai_decisions(bot, market_data, portfolio_data):

    print("\n🧪 Testing AI decision making...")

    if not market_data or not portfolio_data:
        print("⏸️  Skipping AI test - missing market or portfolio data")
        return None

    try:
        decisions = await bot.make_ai_decisions(market_data, portfolio_data)
        print("✅ AI decision making successful")
        print(f"   Overall confidence: {decisions.overall_confidence:.2f}")
        print(f"   Number of decisions: {len(decisions.decisions)}")

        for i, decision in enumerate(decisions.decisions):
            print(f"   Decision {i+1}: {decision.action} ${decision.amount_usd} {decision.asset}")
            print(f"      Confidence: {decision.confidence:.2f}")
            print(f"      Reasoning: {decision.reasoning}")

        return decisions

    except Exception as e:
        print(f"❌ AI decision making failed: {e}")
        traceback.print_exc()
        return None

async def test_single_cycle(bot):

    print("\n🧪 Testing single trading cycle (using workflow)...")

    try:

        cycle_result = await bot.execute_trading_cycle()

        print("✅ Trading cycle workflow completed successfully!")
        print(f"   Cycle number: {cycle_result['cycle_number']}")
        print(f"   Status: {cycle_result['status']}")


        if cycle_result['market_data']:
            market_data = cycle_result['market_data']
            print(f"   Market data: {list(market_data.prices.keys())}")
            print(f"   Prices: {market_data.prices}")

        if cycle_result['portfolio_data']:
            portfolio_data = cycle_result['portfolio_data']
            print(f"   Portfolio: {portfolio_data.balances}")
            print(f"   Total value: ${portfolio_data.total_value_usd:.2f}")

        if cycle_result['decisions']:
            decisions = cycle_result['decisions']
            print(f"   AI confidence: {decisions.overall_confidence:.2f}")
            print(f"   Number of decisions: {len(decisions.decisions)}")
            for i, decision in enumerate(decisions.decisions):
                print(f"   Decision {i+1}: {decision.action} ${decision.amount_usd} {decision.asset}")

        if cycle_result['executed_trades']:
            print(f"   Trades executed: {len(cycle_result['executed_trades'])}")

        return True

    except Exception as e:
        print(f"❌ Trading cycle workflow failed: {e}")
        traceback.print_exc()
        return False

async def main():

    print("🚀 Starting Trading Bot Test Suite")
    print("=" * 50)


    bot = await test_bot_initialization()
    if not bot:
        print("\n❌ Tests failed at initialization")
        return


    print("\n📊 Testing individual components...")


    success = await test_single_cycle(bot)


    await bot.cleanup()


    print("\n" + "=" * 50)
    if success:
        print("🎉 All tests passed! Bot is ready to run.")
        print("\n🚀 You can now run the bot with:")
        print("   python run_bot.py")
    else:
        print("❌ Some tests failed. Check the errors above.")

    print("\n📊 Next: Monitor your bot on KeywordsAI platform")
    print("   Make sure to set environment variables:")
    print("   - OPENAI_API_KEY")
    print("   - KEYWORDSAI_API_KEY")

if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/backend/examples/trading_example.py
````python
import asyncio
import sys
import os


sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'src'))

from infrastructure.exchanges.factory import create_coinbase_sandbox_exchange


async def trading_demo():


    print("🧪 COINBASE SANDBOX TRADING")
    print("=" * 50)
    print("🛡️ Safe testing environment")
    print("💰 No real money involved")
    print("=" * 50)


    exchange = create_coinbase_sandbox_exchange()

    try:

        env_info = exchange.get_environment_info()
        print(f"🔗 Environment: {env_info['environment']}")
        print(f"🧪 Sandbox: {env_info['is_sandbox']}")
        print(f"🔐 Authenticated: {env_info['authenticated']}")


        print("\n💰 SANDBOX ACCOUNT BALANCE")
        print("-" * 40)
        balance = await exchange.get_balance()

        print("💰 Available test funds:")
        for currency, amount in balance.items():
            try:

                if isinstance(amount, dict):
                    free_amount = amount.get('free', 0)
                    if float(free_amount) > 0:
                        print(f"  {currency}: {free_amount}")
                else:
                    if float(amount) > 0:
                        print(f"  {currency}: {amount}")
            except (ValueError, TypeError):
                print(f"  {currency}: {amount}")


        print("\n📋 ACCOUNT INFORMATION")
        print("-" * 30)
        account_info = await exchange.get_account_info()
        accounts = account_info.get('accounts', [])
        print(f"📊 Total sandbox accounts: {len(accounts)}")


        print("\n📝 ORDER HISTORY")
        print("-" * 20)
        orders = await exchange.get_order_history(limit=5)
        print(f"📝 Recent orders: {len(orders)}")

        if orders:
            print("🔍 Recent order details:")
            for i, order in enumerate(orders[:3], 1):
                order_id = order.get('id', 'N/A')[:8]
                side = order.get('side', 'N/A')
                symbol = order.get('symbol', 'N/A')
                status = order.get('status', 'N/A')
                print(f"  {i}. {order_id}... {side} {symbol} ({status})")


        print("\n📋 OPEN ORDERS")
        print("-" * 20)
        open_orders = await exchange.get_open_orders()
        print(f"📋 Currently open: {len(open_orders)}")


        print("\n🧪 SAFE ORDER PLACEMENT DEMO")
        print("-" * 35)
        print("🛡️ This is completely safe - sandbox only!")


        test_symbol = "BTC/USD"
        test_amount = 0.001
        test_price = 30000

        print(f"💡 Demo: Place limit order for {test_amount} {test_symbol}")
        print(f"💡 Price: ${test_price} (safely below market)")
        print(f"💡 This order will NOT execute (price too low)")

        try:
            order_result = await exchange.place_limit_order(
                symbol=test_symbol,
                side="buy",
                amount=test_amount,
                price=test_price
            )

            order_id = order_result.get('id', 'N/A')
            print(f"✅ Demo order placed: {order_id}")
            print("🛡️ Safe: This order won't execute (price too low)")


            print(f"\n🗑️ CANCELING DEMO ORDER")
            print("-" * 25)
            try:
                cancel_result = await exchange.cancel_order(order_id, test_symbol)
                print("✅ Demo order canceled successfully")
            except Exception as e:
                print(f"ℹ️ Cancel info: {e}")

        except Exception as e:
            print(f"ℹ️ Order demo: {e}")


        print("\n📚 TRADING ORDER TYPES")
        print("-" * 30)
        print("📊 Market Order:")
        print("  • Executes immediately at current price")
        print("  • Use: exchange.place_market_order(symbol, side, amount)")
        print("")
        print("📊 Limit Order:")
        print("  • Executes only at specified price or better")
        print("  • Use: exchange.place_limit_order(symbol, side, amount, price)")
        print("")
        print("🛡️ All orders in sandbox are safe - no real money!")

        print("\n✅ SANDBOX TRADING SUCCESS!")
        print("🎉 Safe trading environment is working perfectly!")

    except Exception as e:
        print(f"❌ Error: {e}")
        print("\n🔧 Troubleshooting:")
        print("1. Check .env file has COINBASE_SANDBOX_API_KEY and COINBASE_SANDBOX_API_SECRET")
        print("2. Verify credentials are for Advanced Trade API")
        print("3. Ensure credentials are sandbox (not production)")

    finally:
        await exchange.close()


async def main():

    print("🚀 COINBASE SANDBOX TRADING")
    print("")
    print("This example demonstrates:")
    print("• Safe sandbox trading environment")
    print("• Account balance and management")
    print("• Order placement and cancellation")
    print("• Trading history and open orders")
    print("• Complete safety (no real money)")
    print("")

    await trading_demo()

    print("\n" + "=" * 50)
    print("✅ TRADING DEMO COMPLETE!")
    print("=" * 50)
    print("💡 Key Benefits:")
    print("• Test trading strategies safely")
    print("• No financial risk during development")
    print("• Full API functionality available")
    print("• Easy transition to production")
    print("")
    print("Next: Combine with market_data_example.py for complete bot!")


if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/api/routers/strategy.py
````python
from fastapi import APIRouter, HTTPException
from datetime import datetime
import sys
import os


sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))

from infrastructure.exchanges.factory import ExchangeFactory, ExchangeType, Environment
from strategies.base import MarketData, PortfolioData

router = APIRouter()


_exchange = None

async def get_exchange():

    global _exchange
    if _exchange is None:
        factory = ExchangeFactory()
        _exchange = factory.create_exchange(ExchangeType.COINBASE_SANDBOX, Environment.SANDBOX)
    return _exchange

async def get_portfolio_data():

    try:
        exchange = await get_exchange()


        balances_raw = await exchange.get_balance()
        portfolio_balances = {}
        total_value_usd = 0


        for currency, balance_info in balances_raw.items():
            if isinstance(balance_info, dict):
                available = float(balance_info.get('free', 0))
            else:
                available = float(balance_info)

            if available > 0:
                portfolio_balances[currency] = available


        current_prices = {}
        current_values = {}


        if 'BTC' in portfolio_balances:
            try:
                btc_ticker = await exchange.get_ticker('BTC/USD')
                btc_price = float(btc_ticker['last'])
                current_prices['BTC'] = btc_price
                current_values['BTC'] = portfolio_balances['BTC'] * btc_price
                total_value_usd += current_values['BTC']
            except Exception as e:
                print(f"Error getting BTC price: {e}")
                current_prices['BTC'] = 50000
                current_values['BTC'] = portfolio_balances['BTC'] * 50000
                total_value_usd += current_values['BTC']

        if 'ETH' in portfolio_balances:
            try:
                eth_ticker = await exchange.get_ticker('ETH/USD')
                eth_price = float(eth_ticker['last'])
                current_prices['ETH'] = eth_price
                current_values['ETH'] = portfolio_balances['ETH'] * eth_price
                total_value_usd += current_values['ETH']
            except Exception as e:
                print(f"Error getting ETH price: {e}")
                current_prices['ETH'] = 3000
                current_values['ETH'] = portfolio_balances['ETH'] * 3000
                total_value_usd += current_values['ETH']


        for currency in ['USD', 'USDT', 'USDC']:
            if currency in portfolio_balances:
                current_prices[currency] = 1.0
                current_values[currency] = portfolio_balances[currency]
                total_value_usd += current_values[currency]

        return {
            'portfolio_balances': portfolio_balances,
            'current_prices': current_prices,
            'current_values': current_values,
            'total_value_usd': total_value_usd
        }

    except Exception as e:
        print(f"Error getting portfolio data: {e}")

        return {
            'portfolio_balances': {'USD': 100.0, 'USDC': 100.0, 'BTC': 0.5, 'ETH': 1.0},
            'current_prices': {'USD': 1.0, 'USDC': 1.0, 'BTC': 50000, 'ETH': 3000},
            'current_values': {'USD': 100.0, 'USDC': 100.0, 'BTC': 25000.0, 'ETH': 3000.0},
            'total_value_usd': 28200.0
        }




FIXED_START_VALUE = (0.5 * 104365) + (1.0 * 2497) + 100 + 100

@router.get("/balance")
async def get_balance():

    try:

        portfolio_data = await get_portfolio_data()


        current_total = portfolio_data['total_value_usd']
        pnl = current_total - FIXED_START_VALUE
        pnl_percentage = (pnl / FIXED_START_VALUE) * 100 if FIXED_START_VALUE > 0 else 0


        start_portfolio = {
            'USD': 100.0,
            'USDC': 100.0,
            'BTC': 0.5,
            'ETH': 1.0
        }


        start_prices = {
            'USD': 1.0,
            'USDC': 1.0,
            'BTC': 104365.0,
            'ETH': 2497.0
        }

        return {
            "start_portfolio": start_portfolio,
            "start_prices": start_prices,
            "start_total_value": FIXED_START_VALUE,
            "current_holdings": portfolio_data['portfolio_balances'],
            "current_prices": portfolio_data['current_prices'],
            "current_values": portfolio_data['current_values'],
            "current_total_value": current_total,
            "pnl": pnl,
            "pnl_percentage": pnl_percentage,
            "last_update": datetime.now().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/refresh")
async def refresh_balance():

    return await get_balance()
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/api/deps.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/api/main.py
````python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routers import strategy

app = FastAPI(title="Balance Tracker API", description="Simple balance tracking API")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(strategy.router, prefix="/v1/strategy")
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/bot/__init__.py
````python
from .trading_bot import TradingBot

__all__ = ['TradingBot']
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/bot/trading_bot.py
````python
import asyncio
import signal
import sys
import os
import logging
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
from keywordsai_tracing.main import get_client


sys.path.append(os.path.join(os.path.dirname(__file__), '..'))


from keywordsai_tracing.decorators import workflow, task
from keywordsai_tracing.main import KeywordsAITelemetry
from dotenv import load_dotenv


from infrastructure.exchanges.factory import ExchangeFactory, ExchangeType, Environment
from strategies.llm_strategy import LLMStrategy
from strategies.base import MarketData, PortfolioData, TradingDecision


load_dotenv()


k_tl = KeywordsAITelemetry(block_instruments={"requests"})


class TradingBot:


    def __init__(self, config: Dict[str, Any] = None):

        self.config = config or self._get_default_config()


        self.is_running = False
        self.cycle_count = 0
        self.start_time = None


        self.exchange = None
        self.strategy = None


        self.interval_minutes = self.config.get('interval_minutes', 30)
        self.min_confidence = self.config.get('min_confidence_threshold', 0.6)
        self.max_trade_size = self.config.get('max_trade_size_usd', 1000)
        self.supported_symbols = self.config.get('supported_symbols', ['BTC/USD', 'ETH/USD'])


        self.logger = logging.getLogger(__name__)
        logging.basicConfig(
            level=logging.INFO,
            format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )


        self._initialize_components()

    def _get_default_config(self) -> Dict[str, Any]:

        return {
            'interval_minutes': 30,
            'min_confidence_threshold': 0.6,
            'max_trade_size_usd': 1000,
            'max_daily_trades': 20,
            'supported_symbols': ['BTC/USD', 'ETH/USD'],
            'environment': 'sandbox',
            'customer_identifier': 'crypto_trading_bot_v1'
        }

    def _initialize_components(self):

        try:

            factory = ExchangeFactory()
            self.exchange = factory.create_exchange(
                ExchangeType.COINBASE_SANDBOX,
                Environment.SANDBOX
            )


            self.strategy = LLMStrategy()

            self.logger.info("✅ Bot components initialized successfully")

        except Exception as e:
            self.logger.error(f"❌ Failed to initialize bot components: {e}")
            raise

    async def run_30min_loop(self):

        self.is_running = True
        self.start_time = datetime.now()

        self.logger.info(f"🚀 Starting 30-minute trading bot loop")
        self.logger.info(f"📊 KeywordsAI tracing: {'enabled' if k_tl else 'disabled'}")
        self.logger.info(f"⚙️  Configuration: {self.interval_minutes}min interval, "
                        f"min confidence {self.min_confidence}, max trade ${self.max_trade_size}")

        while self.is_running:
            try:
                cycle_start = datetime.now()
                self.cycle_count += 1

                self.logger.info(f"🔄 Trading cycle #{self.cycle_count} started at {cycle_start}")


                cycle_result = await self.execute_trading_cycle()

                cycle_duration = (datetime.now() - cycle_start).total_seconds()
                self.logger.info(f"✅ Cycle #{self.cycle_count} completed in {cycle_duration:.1f}s")


                if self.is_running:
                    self.logger.info(f"⏰ Waiting {self.interval_minutes} minutes for next cycle...")
                    await asyncio.sleep(self.interval_minutes * 60)

            except Exception as e:
                self.logger.error(f"❌ Trading cycle #{self.cycle_count} error: {e}")

                if self.is_running:
                    await asyncio.sleep(60)

    @workflow(name="trading_cycle")
    async def execute_trading_cycle(self) -> Dict[str, Any]:

        cycle_data = {
            'cycle_number': self.cycle_count,
            'timestamp': datetime.now().isoformat(),
            'market_data': None,
            'portfolio_data': None,
            'decisions': None,
            'executed_trades': None,
            'status': 'started'
        }

        try:

            self.logger.info("📊 Step 1: Getting comprehensive market data...")
            cycle_data['market_data'] = await self.get_comprehensive_market_data()


            self.logger.info("💰 Step 2: Getting portfolio data...")
            cycle_data['portfolio_data'] = await self.get_portfolio_data()


            self.logger.info("🤖 Step 3: AI decision making...")
            cycle_data['decisions'] = await self.make_ai_decisions(
                cycle_data['market_data'],
                cycle_data['portfolio_data']
            )


            self.logger.info("⚡ Step 4: Mock executing trades...")
            cycle_data['executed_trades'] = await self.mock_execute_decisions(cycle_data['decisions'])

            cycle_data['status'] = 'completed'


            self._log_cycle_summary(cycle_data)

            return cycle_data

        except Exception as e:
            cycle_data['status'] = 'failed'
            cycle_data['error'] = str(e)
            self.logger.error(f"❌ Trading cycle failed: {e}")
            raise

    @task(name="get_market_data")
    async def get_comprehensive_market_data(self) -> MarketData:

        self.logger.info(f"   Collecting data for symbols: {self.supported_symbols}")
        kai_client = get_client()
        kai_client.update_current_span(
            keywordsai_params={
                "metadata":{
                    "test":"test_market_data"
                }
            }
        )


        symbols = self.supported_symbols
        prices = {}
        volumes = {}
        order_books = {}
        trades_history = {}
        momentum = {}

        for symbol in symbols:
            try:
                self.logger.info(f"   Getting {symbol} data...")


                ticker = await self.exchange.get_ticker(symbol)
                price = float(ticker['last'])
                volume_24h = float(ticker.get('baseVolume', 0))
                volume_30min = volume_24h / 48


                price_24h_ago = float(ticker.get('open', price))
                price_change_pct_24h = ((price - price_24h_ago) / price_24h_ago) * 100 if price_24h_ago > 0 else 0


                order_book = await self.exchange.get_orderbook(symbol, limit=10)


                spread = 0
                spread_pct = 0
                bid_volume = 0
                ask_volume = 0
                market_sentiment = "NEUTRAL"

                if order_book['bids'] and order_book['asks']:
                    bid_price = order_book['bids'][0][0]
                    ask_price = order_book['asks'][0][0]
                    spread = ask_price - bid_price
                    spread_pct = (spread / price) * 100


                    bid_volume = sum([bid[1] for bid in order_book['bids'][:5]])
                    ask_volume = sum([ask[1] for ask in order_book['asks'][:5]])


                    if bid_volume > ask_volume * 1.2:
                        market_sentiment = "BULLISH"
                    elif ask_volume > bid_volume * 1.2:
                        market_sentiment = "BEARISH"


                trades_history[symbol] = {'buy_sell_ratio': 1.0, 'avg_trade_size': 0}


                prices[symbol] = price
                volumes[symbol] = volume_30min

                order_books[symbol] = {
                    'bids': order_book['bids'],
                    'asks': order_book['asks'],
                    'spread': spread,
                    'spread_pct': spread_pct,
                    'bid_volume': bid_volume,
                    'ask_volume': ask_volume,
                    'market_depth_ratio': bid_volume / ask_volume if ask_volume > 0 else 1
                }

                momentum[symbol] = {
                    'price_change_24h': price_change_pct_24h,
                    'price_change_pct_24h': price_change_pct_24h,
                    'volatility': abs(price_change_pct_24h),
                    'market_sentiment': market_sentiment,
                    'activity_level': "MEDIUM"
                }


                self.logger.info(f"      Price: ${price:,.2f} ({price_change_pct_24h:+.2f}% 24h)")
                self.logger.info(f"      Sentiment: {market_sentiment} | Spread: {spread_pct:.3f}%")

            except Exception as e:
                self.logger.error(f"❌ Failed to get data for {symbol}: {e}")

                prices[symbol] = 0
                volumes[symbol] = 0
                order_books[symbol] = {'spread': 0, 'spread_pct': 0}
                momentum[symbol] = {'price_change_pct_24h': 0, 'volatility': 0, 'market_sentiment': 'NEUTRAL'}
                trades_history[symbol] = {'buy_sell_ratio': 1}

        market_data = MarketData(
            prices=prices,
            volumes=volumes,
            order_books=order_books,
            trades_history=trades_history,
            momentum=momentum
        )

        return market_data

    @task(name="get_portfolio_data")
    async def get_portfolio_data(self) -> PortfolioData:

        try:

            balances_raw = await self.exchange.get_balance()
            portfolio_balances = {}
            total_value_usd = 0


            for currency, balance_info in balances_raw.items():
                if isinstance(balance_info, dict):
                    available = float(balance_info.get('free', 0))
                else:
                    available = float(balance_info)

                if available > 0:
                    portfolio_balances[currency] = available
                    self.logger.info(f"   {currency}: {available:.6f}")


            for currency, amount in portfolio_balances.items():
                if currency in ['USD', 'USDC', 'USDT']:
                    total_value_usd += amount


            portfolio_data = PortfolioData(
                balances=portfolio_balances,
                total_value_usd=total_value_usd
            )

            return portfolio_data

        except Exception as e:
            self.logger.error(f"❌ Failed to get portfolio data: {e}")

            return PortfolioData(balances={}, total_value_usd=0)

    @task(name="ai_decision_making")
    async def make_ai_decisions(self, market_data: MarketData, portfolio_data: PortfolioData):

        try:

            decisions = await self.strategy.analyze_multi_asset(market_data, portfolio_data)

            self.logger.info(f"   AI Confidence: {decisions.overall_confidence:.2f}")
            self.logger.info(f"   Decisions: {len(decisions.decisions)}")

            for decision in decisions.decisions:
                self.logger.info(f"   {decision.asset}: {decision.action} ${decision.amount_usd:.0f} "
                               f"(confidence: {decision.confidence:.2f}) - {decision.reasoning}")

            return decisions

        except Exception as e:
            self.logger.error(f"❌ AI decision making failed: {e}")

            from strategies.base import MultiAssetTradingDecision, AssetDecision
            return MultiAssetTradingDecision(
                decisions=[],
                overall_strategy="error_fallback",
                overall_confidence=0.0,
                timestamp=datetime.now().isoformat()
            )

    @task(name="mock_execute_trades")
    async def mock_execute_decisions(self, decisions):

        executed_trades = []

        if decisions.overall_confidence <= self.min_confidence:
            self.logger.info(f"   ⏸️  Confidence {decisions.overall_confidence:.2f} below threshold {self.min_confidence}. No trades would be executed.")
            return executed_trades


        for decision in decisions.decisions:
            if decision.action in ['buy', 'sell'] and decision.amount_usd > 0:
                self.logger.info(f"   🔄 MOCK: Would {decision.action} ${decision.amount_usd} {decision.asset}")

                trade_result = {
                    'decision': decision,
                    'status': 'mock_success',
                    'usd_amount': decision.amount_usd,
                    'executed_at': datetime.now().isoformat(),
                    'note': 'Mock execution - no real trade placed'
                }

                executed_trades.append(trade_result)
                self.logger.info(f"   ✅ MOCK: Would execute {decision.action} {decision.asset} for ${decision.amount_usd}")

        return executed_trades

    def _log_cycle_summary(self, cycle_data: Dict[str, Any]):

        self.logger.info("📊 Cycle Summary:")
        self.logger.info(f"   Market data: {len(cycle_data['market_data'].prices)} symbols")
        self.logger.info(f"   Portfolio value: ${cycle_data['portfolio_data'].total_value_usd:.2f}")
        self.logger.info(f"   AI confidence: {cycle_data['decisions'].overall_confidence:.2f}")
        self.logger.info(f"   Mock trades: {len(cycle_data['executed_trades'])}")
        self.logger.info(f"   Status: {cycle_data['status']}")

    def stop(self):

        self.logger.info("🛑 Stopping trading bot...")
        self.is_running = False

    async def cleanup(self):

        if self.exchange:
            await self.exchange.close()
        self.logger.info("✅ Bot cleanup completed")


async def main():


    bot = None

    def signal_handler(signum, frame):
        print(f"\n🛑 Received signal {signum}. Shutting down bot...")
        if bot:
            bot.stop()

    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    try:

        bot = TradingBot()

        print("🚀 Starting 30-minute autonomous trading bot (simplified)...")
        print("📊 KeywordsAI basic tracing enabled")
        print("🛡️  Running in SANDBOX mode with MOCK trading")
        print("⏸️  Press Ctrl+C to stop gracefully")

        await bot.run_30min_loop()

    except KeyboardInterrupt:
        print("\n🛑 Bot stopped by user")
    except Exception as e:
        print(f"❌ Bot error: {e}")
    finally:
        if bot:
            await bot.cleanup()
        print("✅ Bot shutdown complete")


if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/configs/exchanges/coinbase_production.yaml
````yaml
api_key: ${COINBASE_PRODUCTION_API_KEY}
api_secret: ${COINBASE_PRODUCTION_API_SECRET}

endpoint: https://api.coinbase.com
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/configs/exchanges/coinbase_sandbox_official.yaml
````yaml
api_key: ${COINBASE_SANDBOX_API_KEY}
api_secret: ${COINBASE_SANDBOX_API_SECRET}

endpoint: https://api.sandbox.coinbase.com
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/configs/exchanges/coinbase_sandbox.yaml
````yaml
api_key: ${COINBASE_SANDBOX_API_KEY}
api_secret: ${COINBASE_SANDBOX_API_SECRET}
passphrase: ${COINBASE_SANDBOX_PASSPHRASE}
endpoint: https://api-public.sandbox.exchange.coinbase.com
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/configs/bot_config.yaml
````yaml
bot:
  name: "30-Minute Crypto Trading Bot"
  version: "1.0"
  interval_minutes: 30
  environment: "sandbox"
  customer_identifier: "crypto_trading_bot_v1"


trading:
  min_confidence_threshold: 0.6
  max_trade_size_usd: 1000
  max_daily_trades: 20
  supported_symbols:
    - "BTC/USD"
    - "ETH/USD"


exchange:
  type: "coinbase_sandbox"
  config_path: "src/configs/exchanges/coinbase_sandbox.yaml"


strategy:
  type: "llm_strategy"
  config_path: "src/configs/llm.yaml"


keywordsai:
  enabled: true
  api_key: "${KEYWORDSAI_API_KEY}"
  base_url: "https://api.keywordsai.co/api"
  app_name: "crypto_trading_bot"
  disable_batch: true


risk_management:
  max_portfolio_risk_percent: 5.0
  emergency_stop_loss_percent: 10.0
  max_consecutive_losses: 3


logging:
  level: "INFO"
  file: "trading_bot.log"
  format: "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/configs/llm.yaml
````yaml
provider: openai
model: gpt-4o
api_key: ${OPENAI_API_KEY}


keywordsai:
  enabled: true
  api_key: ${KEYWORDSAI_API_KEY}
  endpoint: "https://api.keywordsai.co/api/request-logs/create/"
  customer_identifier: "crypto_trading_bot"


temperature: 0.3
max_tokens: 1000
timeout: 30


system_prompt: |
  You are a HIGH-FREQUENCY crypto trading AI. 10 minutes per trade,
  I need to make a difference in 2 days.
  TRADING PHILOSOPHY:
  - Be aggressive but calculated
  REASONS GIVE THE A STRATEGY THAT ACTUALLY EXIST


max_trade_size_usd: 5000
confidence_threshold: 0.7
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/__init__.py
````python
from .base import BaseExchange
from .coinbase import CoinbaseExchange, create_coinbase_exchange
from .coinbase_official import CoinbaseOfficialExchange, create_coinbase_official_exchange
from .factory import ExchangeFactory

__all__ = [
    'BaseExchange',
    'CoinbaseExchange',
    'create_coinbase_exchange',
    'CoinbaseOfficialExchange',
    'create_coinbase_official_exchange',
    'ExchangeFactory'
]
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/base.py
````python
from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Any
import ccxt
import asyncio
from datetime import datetime
import yaml
import os
from dotenv import load_dotenv


class BaseExchange(ABC):


    def __init__(self, config_path: str):


        self._load_dotenv()
        self.config = self._load_config(config_path)
        self.exchange = None
        self._initialize_exchange()

    def _load_dotenv(self) -> None:


        env_paths = [
            os.path.join(os.getcwd(), '.env'),
            os.path.join(os.path.dirname(os.getcwd()), '.env'),
            os.path.join(os.path.dirname(__file__), '..', '..', '..', '.env'),
        ]

        for env_path in env_paths:
            if os.path.exists(env_path):
                try:
                    load_dotenv(env_path)
                    print(f"🔑 Loaded environment variables from: {env_path}")
                    break
                except UnicodeDecodeError as e:
                    print(f"⚠️  Warning: Could not load {env_path} due to encoding issue: {e}")
                    print("   Make sure your .env file is saved as UTF-8 text format.")
                except Exception as e:
                    print(f"⚠️  Warning: Could not load {env_path}: {e}")
        else:
            print("ℹ️  No .env file found. Using system environment variables.")

    def _load_config(self, config_path: str) -> Dict[str, Any]:

        if not os.path.exists(config_path):
            raise FileNotFoundError(f"Configuration file not found: {config_path}")

        with open(config_path, 'r') as file:
            config = yaml.safe_load(file)


        return self._substitute_env_vars(config)

    def _substitute_env_vars(self, config: Dict[str, Any]) -> Dict[str, Any]:

        if isinstance(config, dict):
            result = {}
            for key, value in config.items():
                result[key] = self._substitute_env_vars(value)
            return result
        elif isinstance(config, list):
            return [self._substitute_env_vars(item) for item in config]
        elif isinstance(config, str):

            if config.startswith('${') and config.endswith('}'):
                env_var = config[2:-1]
                env_value = os.getenv(env_var)
                if env_value is None:
                    print(f"⚠️  Environment variable {env_var} not found, using original value")
                    return config
                return env_value
            return config
        else:
            return config

    @abstractmethod
    def _initialize_exchange(self) -> None:

        pass

    async def get_balance(self) -> Dict[str, Any]:

        try:
            balance = await self.exchange.fetch_balance()
            return balance
        except Exception as e:
            raise Exception(f"Failed to fetch balance: {str(e)}")

    async def get_ticker(self, symbol: str) -> Dict[str, Any]:

        try:
            ticker = await self.exchange.fetch_ticker(symbol)
            return ticker
        except Exception as e:
            raise Exception(f"Failed to fetch ticker for {symbol}: {str(e)}")

    async def get_orderbook(self, symbol: str, limit: int = 100) -> Dict[str, Any]:

        try:
            orderbook = await self.exchange.fetch_order_book(symbol, limit)
            return orderbook
        except Exception as e:
            raise Exception(f"Failed to fetch orderbook for {symbol}: {str(e)}")

    async def place_market_order(self, symbol: str, side: str, amount: float) -> Dict[str, Any]:

        try:
            order = await self.exchange.create_market_order(symbol, side, amount)
            return order
        except Exception as e:
            raise Exception(f"Failed to place market order: {str(e)}")

    async def place_limit_order(self, symbol: str, side: str, amount: float, price: float) -> Dict[str, Any]:

        try:
            order = await self.exchange.create_limit_order(symbol, side, amount, price)
            return order
        except Exception as e:
            raise Exception(f"Failed to place limit order: {str(e)}")

    async def cancel_order(self, order_id: str, symbol: str) -> Dict[str, Any]:

        try:
            result = await self.exchange.cancel_order(order_id, symbol)
            return result
        except Exception as e:
            raise Exception(f"Failed to cancel order {order_id}: {str(e)}")

    async def get_order_status(self, order_id: str, symbol: str) -> Dict[str, Any]:

        try:
            order = await self.exchange.fetch_order(order_id, symbol)
            return order
        except Exception as e:
            raise Exception(f"Failed to fetch order {order_id}: {str(e)}")

    async def get_open_orders(self, symbol: Optional[str] = None) -> List[Dict[str, Any]]:

        try:
            orders = await self.exchange.fetch_open_orders(symbol)
            return orders
        except Exception as e:
            raise Exception(f"Failed to fetch open orders: {str(e)}")

    async def get_order_history(self, symbol: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:

        try:
            orders = await self.exchange.fetch_orders(symbol, limit=limit)
            return orders
        except Exception as e:
            raise Exception(f"Failed to fetch order history: {str(e)}")

    async def get_trading_fees(self, symbol: Optional[str] = None) -> Dict[str, Any]:

        try:
            fees = await self.exchange.fetch_trading_fees()
            return fees
        except Exception as e:
            raise Exception(f"Failed to fetch trading fees: {str(e)}")

    async def close(self) -> None:

        if self.exchange:
            await self.exchange.close()

    def __enter__(self):
        return self

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.close()

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/binance.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/coinbase_official.py
````python
from typing import Dict, Any, List, Optional
from .base import BaseExchange

class CoinbaseOfficialExchange(BaseExchange):


    def __init__(self, config_path: str):
        super().__init__(config_path)
        self._initialize_exchange()

    def _initialize_exchange(self) -> None:

        print("⚠️  Production environment not implemented yet")
        print("   Use sandbox environment for testing")
        raise NotImplementedError("Production environment not implemented yet. Use sandbox instead.")

    def get_environment_info(self) -> Dict[str, Any]:

        return {
            'exchange': 'coinbase_production',
            'environment': 'production',
            'is_sandbox': False,
            'is_production': True,
            'api_type': 'coinbase_advanced_trade_production',
            'endpoint': 'https://api.coinbase.com',
            'warning': 'REAL MONEY TRANSACTIONS!',
            'authenticated': False,
            'status': 'Not implemented yet'
        }


    async def get_supported_symbols(self) -> List[str]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_ticker(self, symbol: str) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_orderbook(self, symbol: str, limit: int = 100) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_candles(self, symbol: str, timeframe: str = '1d', limit: int = 100) -> List[List]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_trades(self, symbol: str, limit: int = 100) -> List[Dict[str, Any]]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_balance(self) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_account_info(self) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_open_orders(self, symbol: str = None) -> List[Dict[str, Any]]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_order_history(self, symbol: str = None, limit: int = 100) -> List[Dict[str, Any]]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_trading_fees(self) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def place_market_order(self, symbol: str, side: str, amount: float) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def place_limit_order(self, symbol: str, side: str, amount: float, price: float) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def cancel_order(self, order_id: str, symbol: str = None) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    async def get_order_status(self, order_id: str, symbol: str = None) -> Dict[str, Any]:
        raise NotImplementedError("Production environment not implemented yet")

    def get_supported_trading_features(self) -> Dict[str, Any]:
        return {
            'status': 'Not implemented yet',
            'note': 'Use sandbox environment for testing'
        }

    async def close(self) -> None:
        print("🔌 Production environment not available")


def create_coinbase_official_exchange(config_path: str = None) -> CoinbaseOfficialExchange:

    if config_path is None:

        import os
        config_path = os.path.join(
            os.path.dirname(__file__),
            '..', '..', 'configs', 'exchanges', 'coinbase_production.yaml'
        )

    return CoinbaseOfficialExchange(config_path)
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/coinbase.py
````python
import os
import time
import hmac
import hashlib
import base64
import requests
import json
from typing import Dict, Any, List, Optional
from .base import BaseExchange

class CoinbaseExchange(BaseExchange):


    def __init__(self, config_path: str):
        super().__init__(config_path)
        self._initialize_exchange()

    def _initialize_exchange(self) -> None:


        api_key = self.config.get('api_key')
        api_secret = self.config.get('api_secret')

        if not api_key or not api_secret:
            print("🔓 No API credentials provided - public endpoints only")
            self._authenticated = False
            self._api_key = None
            self._api_secret = None
        else:
            print("🔐 API credentials loaded successfully")
            self._authenticated = True
            self._api_key = api_key
            self._api_secret = api_secret


        self._base_url = "https://api-sandbox.coinbase.com"
        self._market_data_url = "https://api.coinbase.com"
        print(f"🧪 Using HYBRID Advanced Trade environment:")
        print(f"   📊 Market data: {self._market_data_url} (public endpoints)")
        print(f"   💰 Trading/accounts: {self._base_url} (sandbox)")

    def _make_request(self, method: str, path: str, body: str = "") -> Dict[str, Any]:

        timestamp = str(int(time.time()))


        if self._authenticated:
            message = f"{timestamp}{method.upper()}{path}{body}".encode()
            signature = hmac.new(
                base64.b64decode(self._api_secret),
                message,
                hashlib.sha256
            ).digest()
            signature_b64 = base64.b64encode(signature).decode()

            headers = {
                "CB-ACCESS-KEY": self._api_key,
                "CB-ACCESS-SIGN": signature_b64,
                "CB-ACCESS-TIMESTAMP": timestamp,
                "Content-Type": "application/json"
            }
        else:
            headers = {
                "Content-Type": "application/json"
            }

        url = self._base_url + path

        try:
            if method.upper() == "GET":
                response = requests.get(url, headers=headers, timeout=10)
            elif method.upper() == "POST":
                response = requests.post(url, headers=headers, data=body, timeout=10)
            else:
                raise ValueError(f"Unsupported HTTP method: {method}")

            response.raise_for_status()
            return response.json()

        except requests.exceptions.RequestException as e:
            raise Exception(f"Request failed: {str(e)}")
        except json.JSONDecodeError as e:
            raise Exception(f"Invalid JSON response: {str(e)}")

    def _make_public_request(self, path: str) -> Dict[str, Any]:

        url = self._market_data_url + path
        headers = {"Content-Type": "application/json"}

        try:
            response = requests.get(url, headers=headers, timeout=10)
            response.raise_for_status()
            return response.json()

        except requests.exceptions.RequestException as e:
            raise Exception(f"Public request failed: {str(e)}")
        except json.JSONDecodeError as e:
            raise Exception(f"Invalid JSON response: {str(e)}")

    def get_environment_info(self) -> Dict[str, Any]:

        return {
            'exchange': 'coinbase_sandbox',
            'environment': 'sandbox',
            'is_sandbox': True,
            'is_production': False,
            'api_type': 'coinbase_advanced_trade_manual',
            'endpoint': self._base_url,
            'warning': 'Safe testing environment',
            'authenticated': self._authenticated
        }

    async def get_supported_symbols(self) -> List[str]:

        try:
            print("📡 Fetching real symbols from production public API...")
            data = self._make_public_request("/api/v3/brokerage/market/products")
            symbols = []

            for product in data.get('products', []):
                if product.get('status') == 'online':

                    symbol = product.get('product_id', '').replace('-', '/')
                    if symbol:
                        symbols.append(symbol)

            print(f"✅ Retrieved {len(symbols)} real trading symbols")
            return symbols
        except Exception as e:
            print("⚠️  Failed to fetch real symbols, using fallback list")
            return [
                'BTC/USD', 'ETH/USD', 'ADA/USD', 'SOL/USD', 'DOGE/USD',
                'BTC/USDC', 'ETH/USDC', 'LTC/USD', 'DOT/USD', 'MATIC/USD'
            ]

    async def get_ticker(self, symbol: str) -> Dict[str, Any]:

        try:

            product_id = symbol.replace('/', '-')
            data = self._make_public_request(f"/api/v3/brokerage/market/products/{product_id}/ticker")


            if 'trades' in data and data['trades']:

                latest_trade = data['trades'][0]
                current_price = float(latest_trade.get('price', 0))


                total_volume = sum(float(trade.get('size', 0)) for trade in data['trades'])

                return {
                    'symbol': symbol,
                    'last': current_price,
                    'bid': data.get('best_bid', current_price * 0.999),
                    'ask': data.get('best_ask', current_price * 1.001),
                    'baseVolume': total_volume,
                    'timestamp': None,
                    'datetime': None,
                }
            else:

                bid = float(data.get('best_bid', 0)) if data.get('best_bid') else 0
                ask = float(data.get('best_ask', 0)) if data.get('best_ask') else 0
                price = (bid + ask) / 2 if bid and ask else bid or ask

                return {
                    'symbol': symbol,
                    'last': price,
                    'bid': bid,
                    'ask': ask,
                    'baseVolume': 0,
                    'timestamp': None,
                    'datetime': None,
                }
        except Exception as e:

            print(f"⚠️  Production market data failed for {symbol}, using mock data: {e}")
            import random
            base_price = 105000 if 'BTC' in symbol else 4000 if 'ETH' in symbol else 100
            mock_price = base_price + random.uniform(-1000, 1000)

            return {
                'symbol': symbol,
                'last': round(mock_price, 2),
                'bid': round(mock_price * 0.999, 2),
                'ask': round(mock_price * 1.001, 2),
                'baseVolume': round(random.uniform(1, 10), 4),
                'timestamp': None,
                'datetime': None,
            }

    async def get_orderbook(self, symbol: str, limit: int = 100) -> Dict[str, Any]:

        try:

            product_id = symbol.replace('/', '-')
            params = f"?product_id={product_id}&limit={limit}"
            data = self._make_public_request(f"/api/v3/brokerage/market/product_book{params}")

            pricebook = data.get('pricebook', {})

            return {
                'symbol': symbol,
                'bids': [[float(bid.get('price', 0)), float(bid.get('size', 0))]
                        for bid in pricebook.get('bids', [])],
                'asks': [[float(ask.get('price', 0)), float(ask.get('size', 0))]
                        for ask in pricebook.get('asks', [])],
                'timestamp': None,
                'datetime': None,
            }
        except Exception as e:
            raise Exception(f"Failed to fetch orderbook for {symbol}: {str(e)}")

    async def get_candles(self, symbol: str, timeframe: str = '1d', limit: int = 100) -> List[List]:

        try:
            product_id = symbol.replace('/', '-')


            granularity_map = {
                '1m': 'ONE_MINUTE',
                '5m': 'FIVE_MINUTE',
                '15m': 'FIFTEEN_MINUTE',
                '1h': 'ONE_HOUR',
                '6h': 'SIX_HOUR',
                '1d': 'ONE_DAY'
            }

            granularity = granularity_map.get(timeframe, 'ONE_DAY')


            import datetime
            end_time = datetime.datetime.now()


            if timeframe in ['1m', '5m']:
                start_time = end_time - datetime.timedelta(hours=3)
            elif timeframe in ['15m', '1h']:
                start_time = end_time - datetime.timedelta(hours=24)
            else:
                start_time = end_time - datetime.timedelta(days=7)

            params = (f"?start={int(start_time.timestamp())}"
                     f"&end={int(end_time.timestamp())}"
                     f"&granularity={granularity}")

            data = self._make_public_request(f"/api/v3/brokerage/market/products/{product_id}/candles{params}")


            ohlcv_data = []
            for candle in data.get('candles', []):
                ohlcv_data.append([
                    int(candle.get('start', 0)),
                    float(candle.get('open', 0)),
                    float(candle.get('high', 0)),
                    float(candle.get('low', 0)),
                    float(candle.get('close', 0)),
                    float(candle.get('volume', 0))
                ])

            return ohlcv_data[:limit]
        except Exception as e:
            raise Exception(f"Failed to fetch candles for {symbol}: {str(e)}")

    async def get_short_term_data(self, symbol: str) -> Dict[str, Any]:

        try:

            candles_30m = await self.get_candles(symbol, '15m', limit=4)
            candles_5m = await self.get_candles(symbol, '5m', limit=6)

            if not candles_30m or not candles_5m:
                return {
                    'symbol': symbol,
                    'short_term_volume': 0,
                    'recent_change_percent': 0,
                    'momentum': 'neutral',
                    'trend': 'sideways'
                }


            short_term_volume = sum(candle[5] for candle in candles_5m)


            if len(candles_30m) >= 2:
                recent_open = candles_30m[-1][1]
                recent_close = candles_30m[0][4]
                recent_change_percent = ((recent_close - recent_open) / recent_open) * 100
            else:
                recent_change_percent = 0


            if recent_change_percent > 0.1:
                momentum = 'bullish'
            elif recent_change_percent < -0.1:
                momentum = 'bearish'
            else:
                momentum = 'neutral'


            if len(candles_5m) >= 3:
                recent_highs = [candle[2] for candle in candles_5m[:3]]
                if recent_highs[0] > recent_highs[1] > recent_highs[2]:
                    trend = 'uptrend'
                elif recent_highs[0] < recent_highs[1] < recent_highs[2]:
                    trend = 'downtrend'
                else:
                    trend = 'sideways'
            else:
                trend = 'sideways'

            return {
                'symbol': symbol,
                'short_term_volume': short_term_volume,
                'recent_change_percent': recent_change_percent,
                'momentum': momentum,
                'trend': trend,
                'candles_5m': candles_5m[:3],
                'last_price': candles_5m[0][4] if candles_5m else 0
            }

        except Exception as e:
            raise Exception(f"Failed to fetch short-term data for {symbol}: {str(e)}")

    async def get_trades(self, symbol: str, limit: int = 100) -> List[Dict[str, Any]]:

        try:
            product_id = symbol.replace('/', '-')
            params = f"?limit={limit}"
            data = self._make_public_request(f"/api/v3/brokerage/market/products/{product_id}/ticker{params}")

            trade_list = []
            for trade in data.get('trades', []):

                time_str = trade.get('time', '')
                try:
                    if time_str:

                        from datetime import datetime
                        dt = datetime.fromisoformat(time_str.replace('Z', '+00:00'))
                        timestamp = int(dt.timestamp())
                    else:
                        timestamp = 0
                except (ValueError, AttributeError):
                    timestamp = 0

                trade_list.append({
                    'id': trade.get('trade_id'),
                    'timestamp': timestamp,
                    'datetime': time_str,
                    'symbol': symbol,
                    'side': trade.get('side', '').lower(),
                    'amount': float(trade.get('size', 0)),
                    'price': float(trade.get('price', 0)),
                    'cost': float(trade.get('size', 0)) * float(trade.get('price', 0)),
                })

            return trade_list
        except Exception as e:
            raise Exception(f"Failed to fetch trades for {symbol}: {str(e)}")

    async def get_recent_trades(self, symbol: str, limit: int = 50) -> List[Dict[str, Any]]:

        return await self.get_trades(symbol, limit)

    async def get_balance(self) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for balance information")

        try:
            data = self._make_request("GET", "/api/v3/brokerage/accounts")

            balance = {}
            for account in data.get('accounts', []):
                currency = account.get('currency')
                if currency:
                    available = account.get('available_balance', {})
                    hold = account.get('hold', {})
                    total_balance = account.get('balance', {})

                    balance[currency] = {
                        'free': float(available.get('value', 0)),
                        'used': float(hold.get('value', 0)),
                        'total': float(total_balance.get('value', 0)),
                    }

            return balance
        except Exception as e:
            raise Exception(f"Failed to fetch balance: {str(e)}")

    async def get_account_info(self) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for account information")

        try:
            data = self._make_request("GET", "/api/v3/brokerage/accounts")
            return {
                'accounts': data.get('accounts', []),
                'exchange_info': self.get_environment_info()
            }
        except Exception as e:
            raise Exception(f"Failed to fetch account info: {str(e)}")

    async def get_open_orders(self, symbol: str = None) -> List[Dict[str, Any]]:

        if not self._authenticated:
            raise Exception("Authentication required for order information")

        try:
            params = "?order_status=OPEN"
            if symbol:
                product_id = symbol.replace('/', '-')
                params += f"&product_id={product_id}"

            data = self._make_request("GET", f"/api/v3/brokerage/orders/historical/batch{params}")

            orders = []
            for order in data.get('orders', []):
                orders.append({
                    'id': order.get('order_id'),
                    'symbol': order.get('product_id', '').replace('-', '/'),
                    'side': order.get('side', '').lower(),
                    'amount': float(order.get('order_configuration', {}).get('base_size', 0)),
                    'price': float(order.get('order_configuration', {}).get('limit_price', 0)),
                    'status': order.get('status', '').lower(),
                    'type': order.get('order_type', '').lower(),
                    'timestamp': order.get('created_time'),
                })

            return orders
        except Exception as e:
            raise Exception(f"Failed to fetch open orders: {str(e)}")

    async def get_order_history(self, symbol: str = None, limit: int = 100) -> List[Dict[str, Any]]:

        if not self._authenticated:
            raise Exception("Authentication required for order history")

        try:
            params = f"?limit={limit}"
            if symbol:
                product_id = symbol.replace('/', '-')
                params += f"&product_id={product_id}"

            data = self._make_request("GET", f"/api/v3/brokerage/orders/historical/batch{params}")

            orders = []
            for order in data.get('orders', []):
                orders.append({
                    'id': order.get('order_id'),
                    'symbol': order.get('product_id', '').replace('-', '/'),
                    'side': order.get('side', '').lower(),
                    'amount': float(order.get('order_configuration', {}).get('base_size', 0)),
                    'price': float(order.get('order_configuration', {}).get('limit_price', 0)),
                    'status': order.get('status', '').lower(),
                    'type': order.get('order_type', '').lower(),
                    'timestamp': order.get('created_time'),
                })

            return orders
        except Exception as e:
            raise Exception(f"Failed to fetch order history: {str(e)}")

    async def get_trading_fees(self) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for trading fees")

        try:
            data = self._make_request("GET", "/api/v3/brokerage/transaction_summary")
            return data
        except Exception as e:
            raise Exception(f"Failed to fetch trading fees: {str(e)}")


    async def place_market_order(self, symbol: str, side: str, amount: float) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for placing orders")

        try:
            product_id = symbol.replace('/', '-')

            if side.lower() == 'buy':
                order_config = {
                    "market_market_ioc": {
                        "quote_size": str(amount)
                    }
                }
            else:
                order_config = {
                    "market_market_ioc": {
                        "base_size": str(amount)
                    }
                }

            order_data = {
                "client_order_id": f"{int(time.time() * 1000)}",
                "product_id": product_id,
                "side": side.upper(),
                "order_configuration": order_config
            }

            data = self._make_request("POST", "/api/v3/brokerage/orders", json.dumps(order_data))
            return data

        except Exception as e:
            raise Exception(f"Failed to place market order: {str(e)}")

    async def place_limit_order(self, symbol: str, side: str, amount: float, price: float) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for placing orders")

        try:
            product_id = symbol.replace('/', '-')

            order_config = {
                "limit_limit_gtc": {
                    "base_size": str(amount),
                    "limit_price": str(price)
                }
            }

            order_data = {
                "client_order_id": f"{int(time.time() * 1000)}",
                "product_id": product_id,
                "side": side.upper(),
                "order_configuration": order_config
            }

            data = self._make_request("POST", "/api/v3/brokerage/orders", json.dumps(order_data))
            return data

        except Exception as e:
            raise Exception(f"Failed to place limit order: {str(e)}")

    async def cancel_order(self, order_id: str, symbol: str = None) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for canceling orders")

        try:
            cancel_data = {
                "order_ids": [order_id]
            }

            data = self._make_request("POST", "/api/v3/brokerage/orders/batch_cancel", json.dumps(cancel_data))
            return data

        except Exception as e:
            raise Exception(f"Failed to cancel order: {str(e)}")

    async def get_order_status(self, order_id: str, symbol: str = None) -> Dict[str, Any]:

        if not self._authenticated:
            raise Exception("Authentication required for order status")

        try:
            data = self._make_request("GET", f"/api/v3/brokerage/orders/historical/{order_id}")

            order = data.get('order', {})
            return {
                'id': order.get('order_id'),
                'symbol': order.get('product_id', '').replace('-', '/'),
                'side': order.get('side', '').lower(),
                'amount': float(order.get('order_configuration', {}).get('base_size', 0)),
                'price': float(order.get('order_configuration', {}).get('limit_price', 0)),
                'status': order.get('status', '').lower(),
                'type': order.get('order_type', '').lower(),
                'timestamp': order.get('created_time'),
            }

        except Exception as e:
            raise Exception(f"Failed to get order status: {str(e)}")

    def get_supported_trading_features(self) -> Dict[str, Any]:

        return {
            'spot_trading': True,
            'margin_trading': False,
            'futures_trading': False,
            'options_trading': False,
            'stop_orders': True,
            'limit_orders': True,
            'market_orders': True,
            'order_types': ['market', 'limit', 'stop'],
            'time_in_force': ['GTC', 'IOC', 'FOK'],
            'sandbox_available': True,
            'websocket_available': True
        }

    async def close(self) -> None:

        print("🔌 Coinbase sandbox connection closed")


def create_coinbase_exchange(config_path: str = None) -> CoinbaseExchange:

    if config_path is None:

        config_path = os.path.join(
            os.path.dirname(__file__),
            '..', '..', 'configs', 'exchanges', 'coinbase_sandbox.yaml'
        )

    return CoinbaseExchange(config_path)
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/factory.py
````python
import os
from enum import Enum
from typing import Optional

from .base import BaseExchange

class ExchangeType(Enum):

    COINBASE_SANDBOX = "coinbase_sandbox"
    COINBASE_PRODUCTION = "coinbase_production"

class Environment(Enum):

    SANDBOX = "sandbox"
    PRODUCTION = "production"

def create_exchange(exchange_type: ExchangeType, environment: Environment = Environment.SANDBOX,
                   config_path: Optional[str] = None) -> BaseExchange:

    factory = ExchangeFactory()
    return factory.create_exchange(exchange_type, environment, config_path)

class ExchangeFactory:


    def create_exchange(self, exchange_type: ExchangeType, environment: Environment = Environment.SANDBOX,
                       config_path: Optional[str] = None) -> BaseExchange:

        if exchange_type == ExchangeType.COINBASE_SANDBOX:
            return self._create_coinbase_sandbox(config_path)
        elif exchange_type == ExchangeType.COINBASE_PRODUCTION:
            return self._create_coinbase_production(config_path)
        else:
            raise ValueError(f"Unsupported exchange type: {exchange_type}")

    def _create_coinbase_sandbox(self, config_path: Optional[str] = None):

        from .coinbase import create_coinbase_exchange

        if config_path is None:
            config_path = os.path.join(
                os.path.dirname(__file__),
                '..', '..', 'configs', 'exchanges', 'coinbase_sandbox.yaml'
            )

        print("🧪 Creating Coinbase SANDBOX exchange (manual HTTP)")
        return create_coinbase_exchange(config_path)

    def _create_coinbase_production(self, config_path: Optional[str] = None):

        from .coinbase_official import create_coinbase_official_exchange

        if config_path is None:
            config_path = os.path.join(
                os.path.dirname(__file__),
                '..', '..', 'configs', 'exchanges', 'coinbase_production.yaml'
            )

        print("⚠️  Production environment not implemented yet")
        return create_coinbase_official_exchange(config_path)


def create_coinbase_sandbox_exchange(config_path: Optional[str] = None) -> BaseExchange:

    return create_exchange(ExchangeType.COINBASE_SANDBOX, Environment.SANDBOX, config_path)

def create_coinbase_production_exchange(config_path: Optional[str] = None) -> BaseExchange:

    return create_exchange(ExchangeType.COINBASE_PRODUCTION, Environment.PRODUCTION, config_path)


def create_default_exchange(config_path: Optional[str] = None) -> BaseExchange:

    print("🛡️  Creating default exchange (Coinbase SANDBOX for safety)")
    return create_coinbase_sandbox_exchange(config_path)
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/exchanges/README.md
````markdown
# Exchange Infrastructure

This module provides standardized interfaces for cryptocurrency exchange interactions using CCXT as the underlying library.

## Overview

The exchange infrastructure consists of:

- **BaseExchange**: Abstract base class defining the standard interface
- **CoinbaseExchange**: Coinbase-specific implementation
- Configuration files for different environments (sandbox/production)

## Features

### Supported Operations

- ✅ **Market Data**: Tickers, order books, historical candles, trades
- ✅ **Account Management**: Balance, account info, trading fees
- ✅ **Order Management**: Place/cancel orders, order status, order history
- ✅ **Trading**: Market orders, limit orders, stop orders
- ✅ **Transfers**: Deposits, withdrawals, account transfers (where supported)

### Exchange Support

- ✅ **Coinbase Pro** (legacy API)
- ✅ **Coinbase Advanced Trade** (newer API)
- 🔄 **Binance** (placeholder - implement similar to Coinbase)

## Quick Start

### 1. Configuration

Update your API credentials in the configuration file:

```yaml
# backend/src/configs/exchanges/coinbase_sandbox.yaml
api_key: YOUR_API_KEY
api_secret: YOUR_API_SECRET
passphrase: YOUR_PASSPHRASE  # Required for Coinbase Pro API
endpoint: https://api-public.sandbox.exchange.coinbase.com
```

### 2. Basic Usage

```python
import asyncio
from infrastructure.exchanges import create_coinbase_exchange

async def main():
    # Create exchange instance
    exchange = create_coinbase_exchange()
    
    try:
        # Get market data (no auth needed)
        ticker = await exchange.get_ticker('BTC/USD')
        print(f"BTC Price: ${ticker['last']}")
        
        # Get account balance (auth needed)
        balance = await exchange.get_balance()
        print(f"USD Balance: {balance['USD']['free']}")
        
        # Place a limit order
        order = await exchange.place_limit_order(
            symbol='BTC/USD',
            side='buy',
            amount=0.001,
            price=50000.0
        )
        print(f"Order placed: {order['id']}")
        
    finally:
        await exchange.close()

# Run the example
asyncio.run(main())
```

### 3. Using Custom Configuration

```python
from infrastructure.exchanges import CoinbaseExchange

# Use custom config file
exchange = CoinbaseExchange('/path/to/your/config.yaml')
```

## API Reference

### BaseExchange Methods

#### Market Data (Public - No Authentication Required)
- `get_ticker(symbol)` - Get current price and volume data
- `get_orderbook(symbol, limit)` - Get order book depth
- `get_candles(symbol, timeframe, limit)` - Get OHLCV candlestick data
- `get_trades(symbol, limit)` - Get recent public trades
- `get_supported_symbols()` - Get all available trading pairs
- `get_market_info(symbol)` - Get detailed market information

#### Account Management (Private - Authentication Required)
- `get_balance()` - Get account balances for all currencies
- `get_account_info()` - Get detailed account information
- `get_trading_fees(symbol)` - Get trading fee information

#### Order Management (Private - Authentication Required)
- `place_market_order(symbol, side, amount)` - Place market order
- `place_limit_order(symbol, side, amount, price)` - Place limit order
- `cancel_order(order_id, symbol)` - Cancel existing order
- `get_order_status(order_id, symbol)` - Check order status
- `get_open_orders(symbol)` - Get all open orders
- `get_order_history(symbol, limit)` - Get order history
- `get_my_trades(symbol, limit)` - Get user's trade history

#### Advanced Trading (Private - Coinbase Specific)
- `place_stop_order(symbol, side, amount, stop_price, limit_price)` - Place stop orders
- `transfer(currency, amount, from_account, to_account)` - Transfer between accounts
- `get_deposit_address(currency)` - Get deposit address
- `withdraw(currency, amount, address, tag)` - Withdraw funds

## Configuration Files

### Environment Configurations

1. **Sandbox** (`coinbase_sandbox.yaml`)
   - For testing and development
   - Uses Coinbase sandbox environment
   - Safe for testing without real money

2. **Production** (`coinbase_production.yaml`)
   - For live trading
   - Uses real Coinbase exchange
   - ⚠️ **WARNING**: Real money transactions

### Configuration Format

```yaml
api_key: YOUR_API_KEY
api_secret: YOUR_API_SECRET
passphrase: YOUR_PASSPHRASE  # For Coinbase Pro API
endpoint: https://api-public.sandbox.exchange.coinbase.com

# Configuration notes:
# 1. For Coinbase Pro: api_key, api_secret, and passphrase required
# 2. For Advanced Trade: only api_key and api_secret required
# 3. Sandbox/production determined by endpoint URL
```

## Security Best Practices

1. **API Permissions**: Only grant necessary permissions to your API keys
2. **Environment Variables**: Store sensitive credentials as environment variables
3. **Rate Limiting**: The wrapper includes built-in rate limiting
4. **Error Handling**: Always use try-catch blocks for API calls
5. **Connection Management**: Always close connections when done

### Environment Variable Example

```yaml
api_key: ${COINBASE_API_KEY}
api_secret: ${COINBASE_API_SECRET}
passphrase: ${COINBASE_PASSPHRASE}
```

## Error Handling

The exchange wrapper provides detailed error messages:

```python
try:
    balance = await exchange.get_balance()
except Exception as e:
    print(f"Error: {e}")
    # Handle specific error cases
```

Common error scenarios:
- Invalid API credentials
- Insufficient balance
- Invalid trading pair
- Network connectivity issues
- Rate limit exceeded

## Testing

Run the example script to test your configuration:

```bash
cd backend
python examples/coinbase_example.py
```

The example script tests both public endpoints (no auth needed) and private endpoints (auth required).

## Advanced Usage

### Custom Exchange Implementation

To add support for a new exchange:

1. Create a new file (e.g., `binance.py`)
2. Extend `BaseExchange`
3. Implement `_initialize_exchange()` method
4. Add exchange-specific methods as needed

```python
from .base import BaseExchange
import ccxt.async_support as ccxt

class BinanceExchange(BaseExchange):
    def _initialize_exchange(self):
        self.exchange = ccxt.binance({
            'apiKey': self.config['api_key'],
            'secret': self.config['api_secret'],
            'sandbox': self.config.get('sandbox', False)
        })
```

### Async Context Manager

Use the exchange as an async context manager for automatic cleanup:

```python
async with create_coinbase_exchange() as exchange:
    balance = await exchange.get_balance()
    # Connection automatically closed
```

## Dependencies

- **ccxt**: Cryptocurrency exchange library
- **pyyaml**: YAML configuration file support
- **asyncio**: Asynchronous programming support

## Troubleshooting

### Common Issues

1. **Authentication Errors**
   - Verify API credentials in configuration file
   - Check API key permissions on Coinbase
   - Ensure correct endpoint (sandbox vs production)

2. **Connection Errors**
   - Check internet connectivity
   - Verify endpoint URLs
   - Check for firewall/proxy issues

3. **Rate Limiting**
   - The wrapper includes automatic rate limiting
   - Reduce request frequency if needed
   - Check Coinbase rate limit documentation

### Debug Mode

Enable debug logging to see detailed API interactions:

```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

## License

This exchange infrastructure is part of the crypto trading bot project.
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/logging/__init__.py
````python
# Infrastructure logging module
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/observability/logging.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/observability/tracing.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/storage/base.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/storage/postgres_store.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/storage/s3_store.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/infrastructure/storage/sqlite_store.py
````python

````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/traditional/__init__.py
````python
__all__ = [



]
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/traditional/moving_average.py
````python
from typing import Dict, Any
import numpy as np

from ..base import BaseStrategy, TradingDecision, MarketData, PortfolioData


class MovingAverageStrategy(BaseStrategy):


    def __init__(self, config: Dict[str, Any] = None):

        super().__init__("Moving_Average_Strategy", config)


        self.short_window = self.get_config('short_window', 10)
        self.long_window = self.get_config('long_window', 30)
        self.symbol = self.get_config('symbol', 'BTC/USD')
        self.trade_amount = self.get_config('trade_amount', 0.001)


        self.price_history = []
        self.position = None

    async def analyze(self, market_data: MarketData, portfolio_data: PortfolioData) -> TradingDecision:









        current_price = market_data.prices.get(self.symbol, 0)


        decision = TradingDecision(
            action='hold',
            symbol=self.symbol,
            amount=0.0,
            order_type='market',
            reasoning="Placeholder: Moving average strategy not fully implemented",
            confidence=0.5,
            strategy_used=self.name
        )

        self.record_decision(decision)
        return decision

    def _calculate_moving_averages(self, prices: list) -> tuple:

        if len(prices) < self.long_window:
            return None, None

        short_ma = np.mean(prices[-self.short_window:])
        long_ma = np.mean(prices[-self.long_window:])

        return short_ma, long_ma

    def get_strategy_info(self) -> Dict[str, Any]:

        return {
            'name': self.name,
            'type': 'Traditional Calculation-Based',
            'description': 'Moving Average Crossover Strategy',
            'parameters': {
                'short_window': self.short_window,
                'long_window': self.long_window,
                'symbol': self.symbol,
                'trade_amount': self.trade_amount
            },
            'status': 'Placeholder implementation'
        }
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/__init__.py
````python
from .base import BaseStrategy
from .llm_strategy import LLMStrategy
from .strategy_manager import StrategyManager

__all__ = [
    'BaseStrategy',
    'LLMStrategy',
    'StrategyManager'
]
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/base.py
````python
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, List
from dataclasses import dataclass
from datetime import datetime
import asyncio


@dataclass
class TradingDecision:


    action: str
    symbol: str
    amount: float
    order_type: str
    price: Optional[float] = None
    reasoning: str = ""
    confidence: float = 0.0
    strategy_used: str = ""
    timestamp: datetime = None

    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.now()


@dataclass
class MarketData:


    prices: Dict[str, float]
    order_books: Dict[str, Dict] = None
    volumes: Dict[str, float] = None
    candles: Dict[str, list] = None
    trades: Dict[str, list] = None
    trades_history: Dict[str, Dict] = None
    momentum: Dict[str, Dict] = None
    timestamp: datetime = None

    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.now()


@dataclass
class PortfolioData:


    balances: Dict[str, float]
    open_orders: list = None
    recent_trades: list = None
    total_value_usd: float = 0.0
    timestamp: datetime = None

    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.now()


@dataclass
class AssetDecision:

    asset: str
    action: str
    target_symbol: str
    amount_usd: float
    confidence: float
    reasoning: str


@dataclass
class MultiAssetTradingDecision:

    decisions: List[AssetDecision]
    overall_strategy: str
    overall_confidence: float
    timestamp: str


class BaseStrategy(ABC):


    def __init__(self, name: str, config: Dict[str, Any] = None):

        self.name = name
        self.config = config or {}
        self.is_active = True
        self.last_decision = None
        self.decision_history = []

    @abstractmethod
    async def analyze(self, market_data: MarketData, portfolio_data: PortfolioData) -> TradingDecision:

        pass

    @abstractmethod
    def get_strategy_info(self) -> Dict[str, Any]:

        pass

    def record_decision(self, decision: TradingDecision):

        self.last_decision = decision
        self.decision_history.append(decision)


        if len(self.decision_history) > 100:
            self.decision_history = self.decision_history[-100:]

    def get_config(self, key: str, default: Any = None) -> Any:

        return self.config.get(key, default)

    def set_config(self, key: str, value: Any):

        self.config[key] = value

    def activate(self):

        self.is_active = True

    def deactivate(self):

        self.is_active = False

    def get_status(self) -> Dict[str, Any]:

        return {
            'name': self.name,
            'active': self.is_active,
            'last_decision': self.last_decision.action if self.last_decision else None,
            'last_decision_time': self.last_decision.timestamp if self.last_decision else None,
            'total_decisions': len(self.decision_history),
            'config': self.config
        }
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/llm_strategy.py
````python
import json
import asyncio
import time
from typing import Dict, Any
from datetime import datetime
import aiohttp
import os

from .base import BaseStrategy, TradingDecision, MarketData, PortfolioData, MultiAssetTradingDecision, AssetDecision

try:
    import openai
except ImportError:
    openai = None


class LLMStrategy(BaseStrategy):


    def _load_llm_config(self) -> Dict[str, Any]:

        import yaml
        import os

        config_path = os.path.join(
            os.path.dirname(__file__), '..', 'configs', 'llm.yaml'
        )

        try:
            with open(config_path, 'r') as f:
                config = yaml.safe_load(f)
                return config or {}
        except FileNotFoundError:
            print(f"⚠️  LLM config file not found: {config_path}")
            return {}
        except Exception as e:
            print(f"⚠️  Error loading LLM config: {e}")
            return {}

    def _resolve_api_key(self, api_key_config: str) -> str:

        import os

        if not api_key_config:
            return None


        if api_key_config.startswith('${') and api_key_config.endswith('}'):
            env_var_name = api_key_config[2:-1]  # Remove ${ and }
            resolved_key = os.environ.get(env_var_name)
            if not resolved_key:
                print(f"⚠️  Environment variable {env_var_name} not found")
            return resolved_key
        else:
            # It's a direct API key value
            return api_key_config

    def __init__(self, config: Dict[str, Any] = None):


        if config is None:
            config = self._load_llm_config()

        super().__init__("LLM_Strategy", config)


        self.model = self.get_config('model', 'gpt-4o')
        self.api_key = self._resolve_api_key(self.get_config('api_key', None))
        self.temperature = self.get_config('temperature', 0.1)
        self.max_tokens = self.get_config('max_tokens', 500)


        self.max_trade_size_usd = self.get_config('max_trade_size_usd', 50)
        self.max_positions = self.get_config('max_positions', 3)
        self.supported_symbols = self.get_config('supported_symbols', ['BTC/USD', 'ETH/USD'])


        if openai and self.api_key:

            from openai import OpenAI
            self.client = OpenAI(api_key=self.api_key)
        elif not openai:
            raise ImportError("OpenAI package not installed. Run: pip install openai")
        elif not self.api_key:
            raise ValueError("OpenAI API key not provided in config")


        print(f"📊 KeywordsAI tracing: enabled (via decorators)")
        print(f"📊 KeywordsAI logging: enabled (for LLM calls)")


        self.keywordsai_api_key = os.getenv('KEYWORDSAI_API_KEY')
        self.keywordsai_endpoint = 'https://api.keywordsai.co/api/request-logs/create/'
        self.llm_logging_enabled = bool(self.keywordsai_api_key)

    async def _log_llm_call(self, model: str, prompt_messages: list, completion_message: dict,
                           prompt_tokens: int, completion_tokens: int, latency: float) -> None:

        if not self.llm_logging_enabled:
            return

        try:

            input_cost = (prompt_tokens / 1000) * 0.0025
            output_cost = (completion_tokens / 1000) * 0.01
            cost = input_cost + output_cost

            payload = {
                "model": model,
                "prompt_messages": prompt_messages,
                "completion_message": completion_message,
                "customer_params": {
                    "customer_identifier": "crypto_trading_bot",
                    "name": "AI Trading Decision"
                },
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cost": cost,
                "latency": latency,
                "timestamp": datetime.now().isoformat(),
                "metadata": {"component": "ai_decision_making", "purpose": "trading_analysis"},
                "stream": False,
                "status_code": 200,
                "type": "text"
            }

            headers = {
                "Authorization": f"Bearer {self.keywordsai_api_key}",
                "Content-Type": "application/json"
            }

            async with aiohttp.ClientSession() as session:
                async with session.post(self.keywordsai_endpoint, headers=headers, json=payload,
                                      timeout=aiohttp.ClientTimeout(total=5)) as response:
                    if response.status in [200, 201]:
                        print(f"✅ KeywordsAI: Logged LLM call ({model}, {completion_tokens} tokens)")
                    else:
                        print(f"⚠️  LLM logging failed: {response.status}")

        except Exception as e:
            print(f"⚠️  LLM logging error: {e}")

    async def analyze(self, market_data: MarketData, portfolio_data: PortfolioData) -> TradingDecision:

        try:

            prompt = self._build_analysis_prompt(market_data, portfolio_data)


            llm_response = await self._get_llm_decision(prompt)


            decision = self._parse_llm_response(llm_response)


            self.record_decision(decision)

            return decision

        except Exception as e:

            fallback_decision = TradingDecision(
                action='hold',
                symbol='BTC/USD',
                amount=0.0,
                order_type='market',
                reasoning=f"LLM analysis failed: {str(e)}. Defaulting to hold.",
                confidence=0.0,
                strategy_used=self.name
            )
            self.record_decision(fallback_decision)
            return fallback_decision

    def _build_analysis_prompt(self, market_data: MarketData, portfolio_data: PortfolioData) -> str:



        market_summary = []
        for symbol, price in market_data.prices.items():
            if symbol in self.supported_symbols:
                market_summary.append(f"{symbol}: ${price:,.2f}")


        portfolio_summary = []
        total_value = 0
        for asset, balance in portfolio_data.balances.items():
            if balance > 0:

                if asset == 'USD' or asset == 'USDC':
                    usd_value = balance
                elif f"{asset}/USD" in market_data.prices:
                    usd_value = balance * market_data.prices[f"{asset}/USD"]
                else:
                    usd_value = 0

                total_value += usd_value
                portfolio_summary.append(f"{asset}: {balance:.4f} (~${usd_value:.2f})")

        prompt = f"""You are an autonomous crypto trading AI. Analyze the current market and portfolio state, then make ONE trading decision.

CURRENT MARKET DATA:
{chr(10).join(market_summary)}

CURRENT PORTFOLIO:
{chr(10).join(portfolio_summary)}
Total Portfolio Value: ~${total_value:.2f}

TRADING CONSTRAINTS:
- Max trade size: ${self.max_trade_size_usd}
- Supported symbols: {', '.join(self.supported_symbols)}
- You can only make ONE trade decision
- Available actions: buy, sell, hold

TASK:
1. Analyze current market conditions
2. Choose the best trading strategy for this moment (momentum, mean reversion, DCA, etc.)
3. Make ONE specific trading decision
4. Give ONLY the strategy name as reasoning (no explanations)

Respond ONLY with a JSON object in this exact format:
{{
    "strategy_chosen": "momentum_trading|mean_reversion|dca|arbitrage|hold",
    "action": "buy|sell|hold",
    "symbol": "BTC/USD|ETH/USD",
    "amount": 0.001,
    "order_type": "market|limit",
    "price": null,
    "reasoning": "Momentum Trading",
    "confidence": 0.85
}}

Important:
- Only trade if you see a clear opportunity
- Consider your current portfolio balance
- For "reasoning" field, use ONLY strategy names like: "Momentum Trading", "Mean Reversion", "Market Making", "Scalping", "Hold Strategy"
- Set confidence between 0.0 and 1.0"""

        return prompt

    async def _get_llm_decision(self, prompt: str) -> str:


        try:
            start_time = time.time()

            prompt_messages = [
                {
                    "role": "system",
                    "content": self.get_config('system_prompt', 'You are a professional crypto trading AI.')
                },
                {"role": "user", "content": prompt}
            ]

            response = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.client.chat.completions.create(
                    model=self.model,
                    messages=prompt_messages,
                    temperature=self.temperature,
                    max_tokens=self.max_tokens
                )
            )

            latency = time.time() - start_time
            content = response.choices[0].message.content.strip()


            completion_message = {"role": "assistant", "content": content}
            await self._log_llm_call(
                model=self.model,
                prompt_messages=prompt_messages,
                completion_message=completion_message,
                prompt_tokens=response.usage.prompt_tokens,
                completion_tokens=response.usage.completion_tokens,
                latency=latency
            )

            return content

        except Exception as e:
            raise Exception(f"LLM API call failed: {str(e)}")

    async def _get_llm_multi_asset_decision(self, prompt: str) -> str:

        try:

            tools = [
                {
                    "type": "function",
                    "function": {
                        "name": "make_trading_decisions",
                        "description": "Make trading decisions for multiple crypto assets",
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "decisions": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "symbol": {
                                                "type": "string",
                                                "description": "Trading symbol like BTC/USD or ETH/USD"
                                            },
                                            "action": {
                                                "type": "string",
                                                "enum": ["buy", "sell", "hold"],
                                                "description": "Trading action to take"
                                            },
                                            "amount_usd": {
                                                "type": "number",
                                                "minimum": 0,
                                                "maximum": 5000,
                                                "description": "Amount in USD to trade (0 for hold, max $5000)"
                                            },
                                            "confidence": {
                                                "type": "number",
                                                "minimum": 0.0,
                                                "maximum": 1.0,
                                                "description": "Confidence level for this decision"
                                            }
                                        },
                                        "required": ["symbol", "action", "amount_usd", "confidence"]
                                    }
                                },
                                "overall_strategy": {
                                    "type": "string",
                                    "description": "Overall trading strategy being employed"
                                },
                                "reasoning": {
                                    "type": "string",
                                    "description": "Strategy name only (e.g. 'Momentum Trading', 'Market Making')"
                                }
                            },
                            "required": ["decisions", "overall_strategy", "reasoning"]
                        }
                    }
                }
            ]


            start_time = time.time()

            prompt_messages = [
                {
                    "role": "system",
                    "content": self.get_config('system_prompt', 'You are a professional crypto trading AI.')
                },
                {"role": "user", "content": prompt}
            ]

            response = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.client.chat.completions.create(
                    model=self.model,
                    messages=prompt_messages,
                    tools=tools,
                    tool_choice={"type": "function", "function": {"name": "make_trading_decisions"}},
                    temperature=self.temperature,
                    max_tokens=self.max_tokens
                )
            )


            end_time = time.time()
            latency = end_time - start_time


            tool_call = response.choices[0].message.tool_calls[0]
            function_args = tool_call.function.arguments


            completion_message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": tool_call.id,
                        "type": "function",
                        "function": {
                            "name": tool_call.function.name,
                            "arguments": function_args
                        }
                    }
                ]
            }

            await self._log_llm_call(
                model=self.model,
                prompt_messages=prompt_messages,
                completion_message=completion_message,
                prompt_tokens=response.usage.prompt_tokens,
                completion_tokens=response.usage.completion_tokens,
                latency=latency
            )

            return function_args

        except Exception as e:
            raise Exception(f"LLM function call failed: {str(e)}")

    def _parse_llm_response(self, response: str) -> TradingDecision:


        try:

            response_clean = response.strip()
            if response_clean.startswith('```json'):
                response_clean = response_clean[7:]
            if response_clean.endswith('```'):
                response_clean = response_clean[:-3]

            data = json.loads(response_clean)


            required_fields = ['action', 'symbol', 'amount', 'order_type', 'reasoning']
            for field in required_fields:
                if field not in data:
                    raise ValueError(f"Missing required field: {field}")


            if data['action'] not in ['buy', 'sell', 'hold']:
                raise ValueError(f"Invalid action: {data['action']}")


            if data['symbol'] not in self.supported_symbols:
                raise ValueError(f"Unsupported symbol: {data['symbol']}")


            amount = float(data['amount'])
            if amount < 0:
                raise ValueError("Amount cannot be negative")


            decision = TradingDecision(
                action=data['action'],
                symbol=data['symbol'],
                amount=amount,
                order_type=data['order_type'],
                price=data.get('price'),
                reasoning=data['reasoning'],
                confidence=float(data.get('confidence', 0.5)),
                strategy_used=f"{self.name} ({data.get('strategy_chosen', 'unknown')})"
            )

            return decision

        except json.JSONDecodeError as e:
            raise ValueError(f"Invalid JSON response from LLM: {str(e)}")
        except Exception as e:
            raise ValueError(f"Failed to parse LLM response: {str(e)}")

    def get_strategy_info(self) -> Dict[str, Any]:

        return {
            'name': self.name,
            'type': 'LLM-powered',
            'model': self.model,
            'description': 'Autonomous trading using GPT-4o AI',
            'features': [
                'Market condition analysis',
                'Autonomous strategy selection',
                'Reasoning for decisions',
                'Adaptive to market changes'
            ],
            'supported_symbols': self.supported_symbols,
            'max_trade_size_usd': self.max_trade_size_usd,
            'parameters': {
                'temperature': self.temperature,
                'max_tokens': self.max_tokens,
                'max_positions': self.max_positions
            }
        }

    async def analyze_multi_asset(self, market_data: MarketData, portfolio_data: PortfolioData) -> MultiAssetTradingDecision:

        try:

            prompt = self._build_multi_asset_prompt(market_data, portfolio_data)


            llm_response = await self._get_llm_multi_asset_decision(prompt)


            decision = self._parse_multi_asset_function_response(llm_response)

            return decision

        except Exception as e:
            # Fallback to safe 'hold' decisions for all assets
            fallback_decisions = []

            for asset in ['BTC', 'ETH', 'USDT']:
                if asset in portfolio_data.balances and portfolio_data.balances[asset] > 0:
                    fallback_decisions.append(AssetDecision(
                        asset=asset,
                        action='hold',
                        target_symbol=f"{asset}/USD",
                        amount_usd=0.0,
                        confidence=0.0,
                        reasoning=f"LLM analysis failed: {str(e)}. Defaulting to hold."
                    ))

            return MultiAssetTradingDecision(
                decisions=fallback_decisions,
                overall_strategy="emergency_hold",
                overall_confidence=0.0,
                timestamp=datetime.now().isoformat()
            )

    def _build_multi_asset_prompt(self, market_data: MarketData, portfolio_data: PortfolioData) -> str:


        # Get system prompt from config
        system_prompt = self.get_config('system_prompt', '')

        # Get current prices and format market data
        btc_price = market_data.prices.get('BTC/USD', 0)
        eth_price = market_data.prices.get('ETH/USD', 0)
        btc_volume = market_data.volumes.get('BTC/USD', 0)
        eth_volume = market_data.volumes.get('ETH/USD', 0)

        # Format portfolio data with USD values
        portfolio_details = []
        total_usd_value = 0
        for asset, balance in portfolio_data.balances.items():
            if balance > 0:
                if asset == 'USD' or asset == 'USDT' or asset == 'USDC':
                    usd_value = balance
                elif asset == 'BTC':
                    usd_value = balance * btc_price
                elif asset == 'ETH':
                    usd_value = balance * eth_price
                else:
                    usd_value = 0

                total_usd_value += usd_value
                portfolio_details.append(f"{asset}: {balance:.4f} (~${usd_value:.2f})")

        # Build COMPREHENSIVE HIGH-FREQUENCY market data section
        market_data_text = f"""HIGH-FREQUENCY MARKET DATA:
BTC/USD: ${btc_price:,.2f} (30-min Volume: {btc_volume:.4f})
ETH/USD: ${eth_price:,.2f} (30-min Volume: {eth_volume:.4f})"""

        # Add comprehensive market analysis data
        for symbol in ['BTC/USD', 'ETH/USD']:
            if symbol in market_data.prices:
                # Add spread data
                if market_data.order_books and symbol in market_data.order_books:
                    order_book = market_data.order_books[symbol]
                    if order_book.get('spread') is not None:
                        spread = order_book.get('spread', 0)
                        spread_pct = order_book.get('spread_pct', 0)
                        market_data_text += f"\n{symbol} Spread: ${spread:.2f} ({spread_pct:.3f}%)"

                        # Add market depth and sentiment
                        bid_volume = order_book.get('bid_volume', 0)
                        ask_volume = order_book.get('ask_volume', 0)
                        market_data_text += f"\n{symbol} Market Depth: Bids {bid_volume:.2f}, Asks {ask_volume:.2f}"

                # Add momentum data (15min, 30min, 24h changes)
                if market_data.momentum and symbol in market_data.momentum:
                    momentum = market_data.momentum[symbol]
                    change_15m = momentum.get('price_change_15m', 0)
                    change_30m = momentum.get('price_change_30m', 0)
                    change_24h = momentum.get('price_change_pct_24h', 0)
                    volatility = momentum.get('volatility', 0)
                    sentiment = momentum.get('market_sentiment', 'NEUTRAL')
                    activity = momentum.get('activity_level', 'MEDIUM')

                    market_data_text += f"\n{symbol} Momentum: {change_15m:+.2f}% (15m), {change_30m:+.2f}% (30m), {change_24h:+.2f}% (24h)"
                    market_data_text += f"\n{symbol} Market: {sentiment} sentiment, {activity} activity, {volatility:.2f}% volatility"

                # Add trading activity data
                if market_data.trades_history and symbol in market_data.trades_history:
                    trades = market_data.trades_history[symbol]
                    buy_sell_ratio = trades.get('buy_sell_ratio', 1)
                    avg_trade_size = trades.get('avg_trade_size', 0)
                    total_trades = trades.get('total_recent_trades', 0)

                    market_data_text += f"\n{symbol} Trading: Buy/Sell ratio {buy_sell_ratio:.2f}, Avg size {avg_trade_size:.4f}, {total_trades} recent trades"

        portfolio_text = f"""CURRENT PORTFOLIO:
{chr(10).join(portfolio_details)}
Total Value: ~${total_usd_value:.2f}"""

        # Build the user prompt with market and portfolio data only
        # System prompt is handled separately in the API call
        prompt = f"""{market_data_text}

{portfolio_text}"""

        # Debug: Show what's being sent to LLM
        print("🔍 DEBUG: Prompt being sent to LLM:")
        print("=" * 60)
        print(prompt)
        print("=" * 60)

        return prompt

    def _parse_multi_asset_function_response(self, response: str) -> MultiAssetTradingDecision:

        try:

            data = json.loads(response)


            decisions = []
            for decision_data in data.get('decisions', []):
                asset = decision_data['symbol'].split('/')[0]


                amount_usd = float(decision_data['amount_usd'])
                if amount_usd > self.max_trade_size_usd:
                    print(f"⚠️  Limiting {asset} trade from ${amount_usd:.0f} to ${self.max_trade_size_usd}")
                    amount_usd = self.max_trade_size_usd

                decisions.append(AssetDecision(
                    asset=asset,
                    action=decision_data['action'],
                    target_symbol=decision_data['symbol'],
                    amount_usd=amount_usd,
                    confidence=float(decision_data['confidence']),
                    reasoning=data.get('reasoning', f"{decision_data['action']} {decision_data['symbol']}")
                ))

            from datetime import datetime
            return MultiAssetTradingDecision(
                decisions=decisions,
                overall_strategy=data.get('overall_strategy', 'multi_asset_analysis'),
                overall_confidence=sum(d.confidence for d in decisions) / len(decisions) if decisions else 0.0,
                timestamp=datetime.now().isoformat()
            )

        except Exception as e:
            raise ValueError(f"Failed to parse LLM function response: {e}\nResponse was: {response}")

    def _parse_multi_asset_response(self, response: str) -> MultiAssetTradingDecision:

        try:
            print(f"🔍 DEBUG: Raw LLM response:\n{response}")






            lines = response.strip().split('\n')
            decisions = []
            reasoning = ""

            for line in lines:
                line = line.strip()
                if not line:
                    continue

                print(f"🔍 DEBUG: Processing line: '{line}'")


                if ':' in line and ('BTC/USD' in line or 'ETH/USD' in line):
                    parts = line.split(':', 1)
                    symbol = parts[0].strip()
                    decision_text = parts[1].strip()

                    print(f"  🎯 Found symbol decision: {symbol} -> {decision_text}")


                    if ',' in decision_text:
                        action_part, amount_part = decision_text.split(',', 1)
                        action = action_part.strip()


                        amount_str = amount_part.strip().replace('$', '').replace(',', '')
                        try:
                            amount = float(amount_str)
                        except ValueError:
                            amount = 0.0
                    else:
                        action = decision_text.strip()
                        amount = 0.0

                    print(f"    ➤ Action: {action}, Amount: ${amount}")


                    asset = symbol.split('/')[0]
                    decisions.append(AssetDecision(
                        asset=asset,
                        action=action,
                        target_symbol=symbol,
                        amount_usd=amount,
                        confidence=0.8,
                        reasoning=f"{action} {symbol}"
                    ))


                elif line.lower().startswith('reasoning:'):
                    reasoning = line[10:].strip()
                    print(f"  📝 Found reasoning: {reasoning}")

            print(f"🎯 Parsed {len(decisions)} decisions with reasoning: '{reasoning}'")


            if reasoning:
                for decision in decisions:
                    decision.reasoning = reasoning


            from datetime import datetime
            return MultiAssetTradingDecision(
                decisions=decisions,
                overall_strategy="multi_asset_analysis",
                overall_confidence=0.8,
                timestamp=datetime.now().isoformat()
            )

        except Exception as e:
            raise ValueError(f"Failed to parse LLM multi-asset response: {e}\nResponse was: {response}")
````

## File: frank_agent_examples/crypto_bot4.5/backend/src/strategies/strategy_manager.py
````python
import asyncio
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
import yaml

from .base import BaseStrategy, TradingDecision, MarketData, PortfolioData
from .llm_strategy import LLMStrategy


class StrategyManager:


    def __init__(self, config_path: str = None, config_dict: Dict[str, Any] = None):

        self.strategies: Dict[str, BaseStrategy] = {}
        self.is_running = False
        self.execution_task = None


        if config_path:
            self.config = self._load_config_file(config_path)
        elif config_dict:
            self.config = config_dict
        else:
            self.config = self._get_default_config()


        self.interval_minutes = self.config.get('interval_minutes', 30)
        self.active_strategies = self.config.get('active_strategies', ['LLM_Strategy'])


        self._initialize_strategies()


        self.logger = logging.getLogger(__name__)

    def _load_config_file(self, config_path: str) -> Dict[str, Any]:

        try:
            with open(config_path, 'r') as file:
                return yaml.safe_load(file)
        except FileNotFoundError:
            self.logger.warning(f"Config file {config_path} not found, using defaults")
            return self._get_default_config()
        except Exception as e:
            self.logger.error(f"Error loading config: {e}")
            return self._get_default_config()

    def _get_default_config(self) -> Dict[str, Any]:

        return {
            'interval_minutes': 30,
            'active_strategies': ['LLM_Strategy'],
            'strategies': {
                'LLM_Strategy': {
                    'model': 'gpt-4o',
                    'temperature': 0.1,
                    'max_tokens': 500,
                    'max_trade_size_usd': 50,
                    'max_positions': 3,
                    'supported_symbols': ['BTC/USD', 'ETH/USD']
                }
            }
        }

    def _initialize_strategies(self):

        strategy_configs = self.config.get('strategies', {})

        for strategy_name in self.active_strategies:
            try:
                if strategy_name == 'LLM_Strategy':
                    config = strategy_configs.get(strategy_name, {})
                    strategy = LLMStrategy(config)
                    self.strategies[strategy_name] = strategy
                    self.logger.info(f"Initialized strategy: {strategy_name}")
                else:
                    self.logger.warning(f"Unknown strategy: {strategy_name}")

            except Exception as e:
                self.logger.error(f"Failed to initialize strategy {strategy_name}: {e}")

    def add_strategy(self, strategy: BaseStrategy):

        self.strategies[strategy.name] = strategy
        self.logger.info(f"Added strategy: {strategy.name}")

    def remove_strategy(self, strategy_name: str):

        if strategy_name in self.strategies:
            del self.strategies[strategy_name]
            self.logger.info(f"Removed strategy: {strategy_name}")

    def get_strategy(self, strategy_name: str) -> Optional[BaseStrategy]:

        return self.strategies.get(strategy_name)

    def list_strategies(self) -> List[Dict[str, Any]]:

        return [strategy.get_status() for strategy in self.strategies.values()]

    async def execute_strategies(self, market_data: MarketData, portfolio_data: PortfolioData) -> List[TradingDecision]:

        decisions = []

        for strategy_name, strategy in self.strategies.items():
            if not strategy.is_active:
                continue

            try:
                self.logger.info(f"Executing strategy: {strategy_name}")
                decision = await strategy.analyze(market_data, portfolio_data)
                decisions.append(decision)

                self.logger.info(
                    f"Strategy {strategy_name} decision: "
                    f"{decision.action} {decision.amount} {decision.symbol} "
                    f"(confidence: {decision.confidence:.2f})"
                )

            except Exception as e:
                self.logger.error(f"Strategy {strategy_name} failed: {e}")

                continue

        return decisions

    async def start_trading_loop(self, data_provider_func, execution_func):

        if self.is_running:
            self.logger.warning("Trading loop is already running")
            return

        self.is_running = True
        self.logger.info(f"Starting trading loop (interval: {self.interval_minutes} minutes)")

        self.execution_task = asyncio.create_task(
            self._trading_loop(data_provider_func, execution_func)
        )

        try:
            await self.execution_task
        except asyncio.CancelledError:
            self.logger.info("Trading loop cancelled")
        except Exception as e:
            self.logger.error(f"Trading loop error: {e}")
        finally:
            self.is_running = False

    async def _trading_loop(self, data_provider_func, execution_func):


        while self.is_running:
            try:
                loop_start = datetime.now()
                self.logger.info(f"Trading loop iteration started at {loop_start}")


                market_data, portfolio_data = await data_provider_func()


                decisions = await self.execute_strategies(market_data, portfolio_data)


                if decisions:
                    await execution_func(decisions)
                else:
                    self.logger.info("No trading decisions made this iteration")


                next_execution = loop_start + timedelta(minutes=self.interval_minutes)
                sleep_seconds = (next_execution - datetime.now()).total_seconds()

                if sleep_seconds > 0:
                    self.logger.info(f"Next execution in {sleep_seconds/60:.1f} minutes")
                    await asyncio.sleep(sleep_seconds)
                else:
                    self.logger.warning("Trading loop is running behind schedule")

            except Exception as e:
                self.logger.error(f"Error in trading loop: {e}")

                await asyncio.sleep(60)

    def stop_trading_loop(self):

        if self.execution_task:
            self.execution_task.cancel()
        self.is_running = False
        self.logger.info("Trading loop stop requested")

    def update_interval(self, minutes: int):

        self.interval_minutes = minutes
        self.logger.info(f"Updated execution interval to {minutes} minutes")

    def get_status(self) -> Dict[str, Any]:

        return {
            'is_running': self.is_running,
            'interval_minutes': self.interval_minutes,
            'active_strategies': [name for name, strategy in self.strategies.items() if strategy.is_active],
            'total_strategies': len(self.strategies),
            'strategies': self.list_strategies()
        }
````

## File: frank_agent_examples/crypto_bot4.5/backend/venv_clean/Scripts/activate
````
# This file must be used with "source bin/activate" *from bash*
# you cannot run it directly

deactivate () {
    # reset old environment variables
    if [ -n "${_OLD_VIRTUAL_PATH:-}" ] ; then
        PATH="${_OLD_VIRTUAL_PATH:-}"
        export PATH
        unset _OLD_VIRTUAL_PATH
    fi
    if [ -n "${_OLD_VIRTUAL_PYTHONHOME:-}" ] ; then
        PYTHONHOME="${_OLD_VIRTUAL_PYTHONHOME:-}"
        export PYTHONHOME
        unset _OLD_VIRTUAL_PYTHONHOME
    fi

    # This should detect bash and zsh, which have a hash command that must
    # be called to get it to forget past commands.  Without forgetting
    # past commands the $PATH changes we made may not be respected
    if [ -n "${BASH:-}" -o -n "${ZSH_VERSION:-}" ] ; then
        hash -r 2> /dev/null
    fi

    if [ -n "${_OLD_VIRTUAL_PS1:-}" ] ; then
        PS1="${_OLD_VIRTUAL_PS1:-}"
        export PS1
        unset _OLD_VIRTUAL_PS1
    fi

    unset VIRTUAL_ENV
    unset VIRTUAL_ENV_PROMPT
    if [ ! "${1:-}" = "nondestructive" ] ; then
    # Self destruct!
        unset -f deactivate
    fi
}

# unset irrelevant variables
deactivate nondestructive

VIRTUAL_ENV="C:\Users\csiha\Downloads\Keywordsai_samples\crypto_bot04\backend\venv_clean"
export VIRTUAL_ENV

_OLD_VIRTUAL_PATH="$PATH"
PATH="$VIRTUAL_ENV/Scripts:$PATH"
export PATH

# unset PYTHONHOME if set
# this will fail if PYTHONHOME is set to the empty string (which is bad anyway)
# could use `if (set -u; : $PYTHONHOME) ;` in bash
if [ -n "${PYTHONHOME:-}" ] ; then
    _OLD_VIRTUAL_PYTHONHOME="${PYTHONHOME:-}"
    unset PYTHONHOME
fi

if [ -z "${VIRTUAL_ENV_DISABLE_PROMPT:-}" ] ; then
    _OLD_VIRTUAL_PS1="${PS1:-}"
    PS1="(venv_clean) ${PS1:-}"
    export PS1
    VIRTUAL_ENV_PROMPT="(venv_clean) "
    export VIRTUAL_ENV_PROMPT
fi

# This should detect bash and zsh, which have a hash command that must
# be called to get it to forget past commands.  Without forgetting
# past commands the $PATH changes we made may not be respected
if [ -n "${BASH:-}" -o -n "${ZSH_VERSION:-}" ] ; then
    hash -r 2> /dev/null
fi
````

## File: frank_agent_examples/crypto_bot4.5/backend/venv_clean/Scripts/activate.bat
````
@echo off

rem This file is UTF-8 encoded, so we need to update the current code page while executing it
for /f "tokens=2 delims=:." %%a in ('"%SystemRoot%\System32\chcp.com"') do (
    set _OLD_CODEPAGE=%%a
)
if defined _OLD_CODEPAGE (
    "%SystemRoot%\System32\chcp.com" 65001 > nul
)

set VIRTUAL_ENV=C:\Users\csiha\Downloads\Keywordsai_samples\crypto_bot04\backend\venv_clean

if not defined PROMPT set PROMPT=$P$G

if defined _OLD_VIRTUAL_PROMPT set PROMPT=%_OLD_VIRTUAL_PROMPT%
if defined _OLD_VIRTUAL_PYTHONHOME set PYTHONHOME=%_OLD_VIRTUAL_PYTHONHOME%

set _OLD_VIRTUAL_PROMPT=%PROMPT%
set PROMPT=(venv_clean) %PROMPT%

if defined PYTHONHOME set _OLD_VIRTUAL_PYTHONHOME=%PYTHONHOME%
set PYTHONHOME=

if defined _OLD_VIRTUAL_PATH set PATH=%_OLD_VIRTUAL_PATH%
if not defined _OLD_VIRTUAL_PATH set _OLD_VIRTUAL_PATH=%PATH%

set PATH=%VIRTUAL_ENV%\Scripts;%PATH%
set VIRTUAL_ENV_PROMPT=(venv_clean) 

:END
if defined _OLD_CODEPAGE (
    "%SystemRoot%\System32\chcp.com" %_OLD_CODEPAGE% > nul
    set _OLD_CODEPAGE=
)
````

## File: frank_agent_examples/crypto_bot4.5/backend/venv_clean/Scripts/Activate.ps1
````powershell
<#
.Synopsis
Activate a Python virtual environment for the current PowerShell session.

.Description
Pushes the python executable for a virtual environment to the front of the
$Env:PATH environment variable and sets the prompt to signify that you are
in a Python virtual environment. Makes use of the command line switches as
well as the `pyvenv.cfg` file values present in the virtual environment.

.Parameter VenvDir
Path to the directory that contains the virtual environment to activate. The
default value for this is the parent of the directory that the Activate.ps1
script is located within.

.Parameter Prompt
The prompt prefix to display when this virtual environment is activated. By
default, this prompt is the name of the virtual environment folder (VenvDir)
surrounded by parentheses and followed by a single space (ie. '(.venv) ').

.Example
Activate.ps1
Activates the Python virtual environment that contains the Activate.ps1 script.

.Example
Activate.ps1 -Verbose
Activates the Python virtual environment that contains the Activate.ps1 script,
and shows extra information about the activation as it executes.

.Example
Activate.ps1 -VenvDir C:\Users\MyUser\Common\.venv
Activates the Python virtual environment located in the specified location.

.Example
Activate.ps1 -Prompt "MyPython"
Activates the Python virtual environment that contains the Activate.ps1 script,
and prefixes the current prompt with the specified string (surrounded in
parentheses) while the virtual environment is active.

.Notes
On Windows, it may be required to enable this Activate.ps1 script by setting the
execution policy for the user. You can do this by issuing the following PowerShell
command:

PS C:\> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser

For more information on Execution Policies: 
https://go.microsoft.com/fwlink/?LinkID=135170

#>
Param(
    [Parameter(Mandatory = $false)]
    [String]
    $VenvDir,
    [Parameter(Mandatory = $false)]
    [String]
    $Prompt
)

<# Function declarations --------------------------------------------------- #>

<#
.Synopsis
Remove all shell session elements added by the Activate script, including the
addition of the virtual environment's Python executable from the beginning of
the PATH variable.

.Parameter NonDestructive
If present, do not remove this function from the global namespace for the
session.

#>
function global:deactivate ([switch]$NonDestructive) {
    # Revert to original values

    # The prior prompt:
    if (Test-Path -Path Function:_OLD_VIRTUAL_PROMPT) {
        Copy-Item -Path Function:_OLD_VIRTUAL_PROMPT -Destination Function:prompt
        Remove-Item -Path Function:_OLD_VIRTUAL_PROMPT
    }

    # The prior PYTHONHOME:
    if (Test-Path -Path Env:_OLD_VIRTUAL_PYTHONHOME) {
        Copy-Item -Path Env:_OLD_VIRTUAL_PYTHONHOME -Destination Env:PYTHONHOME
        Remove-Item -Path Env:_OLD_VIRTUAL_PYTHONHOME
    }

    # The prior PATH:
    if (Test-Path -Path Env:_OLD_VIRTUAL_PATH) {
        Copy-Item -Path Env:_OLD_VIRTUAL_PATH -Destination Env:PATH
        Remove-Item -Path Env:_OLD_VIRTUAL_PATH
    }

    # Just remove the VIRTUAL_ENV altogether:
    if (Test-Path -Path Env:VIRTUAL_ENV) {
        Remove-Item -Path env:VIRTUAL_ENV
    }

    # Just remove VIRTUAL_ENV_PROMPT altogether.
    if (Test-Path -Path Env:VIRTUAL_ENV_PROMPT) {
        Remove-Item -Path env:VIRTUAL_ENV_PROMPT
    }

    # Just remove the _PYTHON_VENV_PROMPT_PREFIX altogether:
    if (Get-Variable -Name "_PYTHON_VENV_PROMPT_PREFIX" -ErrorAction SilentlyContinue) {
        Remove-Variable -Name _PYTHON_VENV_PROMPT_PREFIX -Scope Global -Force
    }

    # Leave deactivate function in the global namespace if requested:
    if (-not $NonDestructive) {
        Remove-Item -Path function:deactivate
    }
}

<#
.Description
Get-PyVenvConfig parses the values from the pyvenv.cfg file located in the
given folder, and returns them in a map.

For each line in the pyvenv.cfg file, if that line can be parsed into exactly
two strings separated by `=` (with any amount of whitespace surrounding the =)
then it is considered a `key = value` line. The left hand string is the key,
the right hand is the value.

If the value starts with a `'` or a `"` then the first and last character is
stripped from the value before being captured.

.Parameter ConfigDir
Path to the directory that contains the `pyvenv.cfg` file.
#>
function Get-PyVenvConfig(
    [String]
    $ConfigDir
) {
    Write-Verbose "Given ConfigDir=$ConfigDir, obtain values in pyvenv.cfg"

    # Ensure the file exists, and issue a warning if it doesn't (but still allow the function to continue).
    $pyvenvConfigPath = Join-Path -Resolve -Path $ConfigDir -ChildPath 'pyvenv.cfg' -ErrorAction Continue

    # An empty map will be returned if no config file is found.
    $pyvenvConfig = @{ }

    if ($pyvenvConfigPath) {

        Write-Verbose "File exists, parse `key = value` lines"
        $pyvenvConfigContent = Get-Content -Path $pyvenvConfigPath

        $pyvenvConfigContent | ForEach-Object {
            $keyval = $PSItem -split "\s*=\s*", 2
            if ($keyval[0] -and $keyval[1]) {
                $val = $keyval[1]

                # Remove extraneous quotations around a string value.
                if ("'""".Contains($val.Substring(0, 1))) {
                    $val = $val.Substring(1, $val.Length - 2)
                }

                $pyvenvConfig[$keyval[0]] = $val
                Write-Verbose "Adding Key: '$($keyval[0])'='$val'"
            }
        }
    }
    return $pyvenvConfig
}


<# Begin Activate script --------------------------------------------------- #>

# Determine the containing directory of this script
$VenvExecPath = Split-Path -Parent $MyInvocation.MyCommand.Definition
$VenvExecDir = Get-Item -Path $VenvExecPath

Write-Verbose "Activation script is located in path: '$VenvExecPath'"
Write-Verbose "VenvExecDir Fullname: '$($VenvExecDir.FullName)"
Write-Verbose "VenvExecDir Name: '$($VenvExecDir.Name)"

# Set values required in priority: CmdLine, ConfigFile, Default
# First, get the location of the virtual environment, it might not be
# VenvExecDir if specified on the command line.
if ($VenvDir) {
    Write-Verbose "VenvDir given as parameter, using '$VenvDir' to determine values"
}
else {
    Write-Verbose "VenvDir not given as a parameter, using parent directory name as VenvDir."
    $VenvDir = $VenvExecDir.Parent.FullName.TrimEnd("\\/")
    Write-Verbose "VenvDir=$VenvDir"
}

# Next, read the `pyvenv.cfg` file to determine any required value such
# as `prompt`.
$pyvenvCfg = Get-PyVenvConfig -ConfigDir $VenvDir

# Next, set the prompt from the command line, or the config file, or
# just use the name of the virtual environment folder.
if ($Prompt) {
    Write-Verbose "Prompt specified as argument, using '$Prompt'"
}
else {
    Write-Verbose "Prompt not specified as argument to script, checking pyvenv.cfg value"
    if ($pyvenvCfg -and $pyvenvCfg['prompt']) {
        Write-Verbose "  Setting based on value in pyvenv.cfg='$($pyvenvCfg['prompt'])'"
        $Prompt = $pyvenvCfg['prompt'];
    }
    else {
        Write-Verbose "  Setting prompt based on parent's directory's name. (Is the directory name passed to venv module when creating the virtual environment)"
        Write-Verbose "  Got leaf-name of $VenvDir='$(Split-Path -Path $venvDir -Leaf)'"
        $Prompt = Split-Path -Path $venvDir -Leaf
    }
}

Write-Verbose "Prompt = '$Prompt'"
Write-Verbose "VenvDir='$VenvDir'"

# Deactivate any currently active virtual environment, but leave the
# deactivate function in place.
deactivate -nondestructive

# Now set the environment variable VIRTUAL_ENV, used by many tools to determine
# that there is an activated venv.
$env:VIRTUAL_ENV = $VenvDir

if (-not $Env:VIRTUAL_ENV_DISABLE_PROMPT) {

    Write-Verbose "Setting prompt to '$Prompt'"

    # Set the prompt to include the env name
    # Make sure _OLD_VIRTUAL_PROMPT is global
    function global:_OLD_VIRTUAL_PROMPT { "" }
    Copy-Item -Path function:prompt -Destination function:_OLD_VIRTUAL_PROMPT
    New-Variable -Name _PYTHON_VENV_PROMPT_PREFIX -Description "Python virtual environment prompt prefix" -Scope Global -Option ReadOnly -Visibility Public -Value $Prompt

    function global:prompt {
        Write-Host -NoNewline -ForegroundColor Green "($_PYTHON_VENV_PROMPT_PREFIX) "
        _OLD_VIRTUAL_PROMPT
    }
    $env:VIRTUAL_ENV_PROMPT = $Prompt
}

# Clear PYTHONHOME
if (Test-Path -Path Env:PYTHONHOME) {
    Copy-Item -Path Env:PYTHONHOME -Destination Env:_OLD_VIRTUAL_PYTHONHOME
    Remove-Item -Path Env:PYTHONHOME
}

# Add the venv to the PATH
Copy-Item -Path Env:PATH -Destination Env:_OLD_VIRTUAL_PATH
$Env:PATH = "$VenvExecDir$([System.IO.Path]::PathSeparator)$Env:PATH"
````

## File: frank_agent_examples/crypto_bot4.5/backend/venv_clean/Scripts/deactivate.bat
````
@echo off

if defined _OLD_VIRTUAL_PROMPT (
    set "PROMPT=%_OLD_VIRTUAL_PROMPT%"
)
set _OLD_VIRTUAL_PROMPT=

if defined _OLD_VIRTUAL_PYTHONHOME (
    set "PYTHONHOME=%_OLD_VIRTUAL_PYTHONHOME%"
    set _OLD_VIRTUAL_PYTHONHOME=
)

if defined _OLD_VIRTUAL_PATH (
    set "PATH=%_OLD_VIRTUAL_PATH%"
)

set _OLD_VIRTUAL_PATH=

set VIRTUAL_ENV=
set VIRTUAL_ENV_PROMPT=

:END
````

## File: frank_agent_examples/crypto_bot4.5/backend/venv_clean/pyvenv.cfg
````
home = C:\Users\csiha\anaconda3
include-system-site-packages = false
version = 3.10.9
````

## File: frank_agent_examples/crypto_bot4.5/backend/env.example
````
# OpenAI API Key (required for LLM strategy)
OPENAI_API_KEY=your_openai_api_key_here

# Keywords AI API Key (for logging)
KEYWORDSAI_API_KEY=your_keywordsai_api_key_here

# Coinbase API Credentials (for live trading)
COINBASE_SANDBOX_API_KEY=your_coinbase_api_key
COINBASE_SANDBOX_API_SECRET=your_coinbase_api_secret

KEYWORDSAI_BASE_URL="https://api.keywordsai.co/api"
````

## File: frank_agent_examples/crypto_bot4.5/backend/requirements_simple.txt
````
# Core dependencies
openai
requests
keywordsai-tracing
python-dotenv

# OpenTelemetry instrumentation packages (matching working sample)
opentelemetry-api>=1.15.0
opentelemetry-sdk>=1.15.0
opentelemetry-instrumentation>=0.36b0
opentelemetry-instrumentation-urllib3>=0.36b0
opentelemetry-instrumentation-requests>=0.36b0
opentelemetry-instrumentation-openai>=0.36b0
opentelemetry-exporter-otlp>=1.15.0

# Trading dependencies
ccxt==4.1.77
coinbase-advanced-py==1.8.2
pandas==2.1.4
numpy==1.24.4
aiohttp==3.12.9
PyYAML==6.0.1
````

## File: frank_agent_examples/crypto_bot4.5/backend/run_bot.py
````python
import asyncio
import sys
import os


sys.path.append(os.path.join(os.path.dirname(__file__), 'src'))

from bot.trading_bot import TradingBot

async def main():

    print("🚀 Starting 30-Minute Autonomous Crypto Trading Bot")
    print("="*50)
    print("📊 Features:")
    print("   • AI-powered trading decisions (GPT-4o)")
    print("   • KeywordsAI tracing and monitoring")
    print("   • 30-minute automated cycles")
    print("   • Comprehensive market analysis")
    print("   • Safe sandbox environment")
    print()
    print("⏸️  Press Ctrl+C to stop gracefully")
    print("="*50)


    bot = TradingBot()

    try:
        await bot.run_30min_loop()
    except KeyboardInterrupt:
        print("\n🛑 Bot stopped by user")
    except Exception as e:
        print(f"❌ Bot error: {e}")
    finally:
        await bot.cleanup()
        print("✅ Bot shutdown complete")

if __name__ == "__main__":
    asyncio.run(main())
````

## File: frank_agent_examples/crypto_bot4.5/frontend/index.html
````html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Crypto Portfolio Dashboard</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            color: #333;
            padding: 20px;
        }

        .container {
            max-width: 1000px;
            margin: 0 auto;
        }

        .header {
            text-align: center;
            margin-bottom: 30px;
            color: white;
        }

        .header h1 {
            font-size: 2.5rem;
            font-weight: 300;
            margin-bottom: 10px;
        }

        .header p {
            font-size: 1.1rem;
            opacity: 0.9;
        }

        .dashboard {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
        }

        .card {
            background: white;
            border-radius: 12px;
            padding: 25px;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
        }

        .card h3 {
            font-size: 1.3rem;
            margin-bottom: 20px;
            color: #4a5568;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 10px;
        }

        .total-section {
            text-align: center;
            margin-bottom: 20px;
        }

        .total-label {
            font-size: 1rem;
            color: #718096;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 5px;
        }

        .total-amount {
            font-size: 2.5rem;
            font-weight: bold;
            color: #2d3748;
            margin: 5px 0;
        }

        .pnl-display {
            margin-top: 15px;
            padding: 12px;
            border-radius: 8px;
            font-size: 1.1rem;
            font-weight: 600;
            text-align: center;
        }

        .positive {
            color: #38a169;
            background: #f0fff4;
        }

        .negative {
            color: #e53e3e;
            background: #fff5f5;
        }

        .neutral {
            color: #718096;
            background: #f7fafc;
        }

        .asset-list {
            display: flex;
            flex-direction: column;
            gap: 15px;
        }

        .asset-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 15px;
            background: #f8fafc;
            border-radius: 8px;
            border-left: 4px solid #4299e1;
        }

        .asset-info {
            display: flex;
            flex-direction: column;
        }

        .asset-symbol {
            font-weight: 600;
            font-size: 1.1rem;
            color: #2d3748;
        }

        .asset-amount {
            font-size: 0.9rem;
            color: #718096;
        }

        .asset-values {
            text-align: right;
        }

        .asset-price {
            font-weight: 600;
            color: #4299e1;
            font-size: 0.9rem;
        }

        .asset-value {
            font-weight: bold;
            font-size: 1.1rem;
            color: #2d3748;
        }

        .controls {
            text-align: center;
            margin-top: 20px;
        }

        .btn {
            padding: 12px 24px;
            border: none;
            border-radius: 8px;
            font-size: 1rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            background: linear-gradient(135deg, #4299e1 0%, #3182ce 100%);
            color: white;
        }

        .btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15);
        }

        .last-update {
            text-align: center;
            margin-top: 15px;
            font-size: 0.9rem;
            color: #718096;
        }

        .error {
            color: #e53e3e;
            background: #fff5f5;
            padding: 12px;
            border-radius: 8px;
            margin: 10px 0;
            border-left: 4px solid #e53e3e;
        }

        .success {
            color: #38a169;
            background: #f0fff4;
            padding: 12px;
            border-radius: 8px;
            margin: 10px 0;
            border-left: 4px solid #38a169;
        }

        .loading {
            opacity: 0.6;
            pointer-events: none;
        }

        .crypto-colors {
            border-left-color: #f7931a !important; /* Bitcoin orange */
        }

        .crypto-colors.ETH {
            border-left-color: #627eea !important; /* Ethereum blue */
        }

        .crypto-colors.USD {
            border-left-color: #48bb78 !important; /* Green for USD */
        }

                 .crypto-colors.USDT {
             border-left-color: #26a69a !important; /* Teal for USDT */
         }

         .crypto-colors.USDC {
             border-left-color: #2775ca !important; /* Blue for USDC */
         }

        .crypto-colors.USDC {
            border-left-color: #2775ca !important; /* Blue for USDC */
        }

        @media (max-width: 768px) {
            .dashboard {
                grid-template-columns: 1fr;
                gap: 15px;
            }

            .total-amount {
                font-size: 2rem;
            }

            .asset-item {
                padding: 12px;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>💰 Crypto Portfolio Sandbox</h1>
            <p>Real-time portfolio tracking with live crypto prices</p>
        </div>

        <div class="dashboard">

            <div class="card">
                <h3>📊 Portfolio Overview</h3>

                <div class="total-section">
                    <div class="total-label">Start Total Value</div>
                    <div class="total-amount" id="startTotal">$3,300.00</div>
                </div>

                <div class="total-section">
                    <div class="total-label">Current Total Value</div>
                    <div class="total-amount" id="currentTotal">$3,300.00</div>
                </div>

                <div class="pnl-display neutral" id="pnlDisplay">
                    <div>P&L: <span id="pnlAmount">+$0.00</span> (<span id="pnlPercent">0.00%</span>)</div>
                </div>

                <div class="controls">
                    <button class="btn" onclick="refreshPortfolio()">
                        🔄 Refresh Prices
                    </button>
                </div>

                <div class="last-update">
                    Last Updated: <span id="lastUpdate">Never</span>
                </div>
            </div>


            <div class="card">
                <h3>🪙 Asset Breakdown</h3>
                <div class="asset-list" id="assetList">

                </div>
            </div>
        </div>


        <div id="messages"></div>
    </div>

    <script>
        const API_BASE = 'http://localhost:8000/v1';
        let updateInterval;

        // Initialize the dashboard
        async function init() {
            await updatePortfolio();

            // Start auto-refresh every 30 seconds (don't spam the API)
            updateInterval = setInterval(updatePortfolio, 30000);
        }

        // Update portfolio information
        async function updatePortfolio() {
            try {
                const response = await fetch(`${API_BASE}/strategy/balance`);
                const data = await response.json();

                if (data.start_total_value !== undefined) {
                    // Update totals
                    document.getElementById('startTotal').textContent =
                        `$${data.start_total_value.toLocaleString('en-US', {minimumFractionDigits: 2})}`;
                    document.getElementById('currentTotal').textContent =
                        `$${data.current_total_value.toLocaleString('en-US', {minimumFractionDigits: 2})}`;

                    // Update P&L
                    const pnl = data.pnl;
                    const pnlPercent = data.pnl_percentage;

                    document.getElementById('pnlAmount').textContent =
                        `${pnl >= 0 ? '+' : ''}$${Math.abs(pnl).toFixed(2)}`;
                    document.getElementById('pnlPercent').textContent =
                        `${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%`;

                    const pnlElement = document.getElementById('pnlDisplay');
                    pnlElement.className = `pnl-display ${pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral'}`;

                    // Update asset breakdown
                    updateAssetBreakdown(data);

                    // Update timestamp
                    const updateTime = new Date(data.last_update).toLocaleTimeString();
                    document.getElementById('lastUpdate').textContent = updateTime;

                    // Remove loading state
                    document.querySelector('.btn').disabled = false;
                    document.querySelector('.btn').textContent = '🔄 Refresh Prices';
                }
            } catch (error) {
                console.error('Failed to update portfolio:', error);
                showMessage('Failed to connect to backend API', 'error');

                // Remove loading state
                document.querySelector('.btn').disabled = false;
                document.querySelector('.btn').textContent = '🔄 Refresh Prices';
            }
        }

        // Update asset breakdown display
        function updateAssetBreakdown(data) {
            const assetList = document.getElementById('assetList');
            assetList.innerHTML = '';

            // Get all assets from the portfolio dynamically
            const assets = Object.keys(data.current_holdings || {});

            // Sort assets: USD currencies first, then crypto
            assets.sort((a, b) => {
                const isUsdA = ['USD', 'USDT', 'USDC'].includes(a);
                const isUsdB = ['USD', 'USDT', 'USDC'].includes(b);

                if (isUsdA && !isUsdB) return -1;
                if (!isUsdA && isUsdB) return 1;
                return a.localeCompare(b);
            });

            assets.forEach(asset => {
                if (data.current_holdings[asset] && data.current_holdings[asset] > 0) {
                    const assetDiv = document.createElement('div');
                    assetDiv.className = `asset-item crypto-colors ${asset}`;

                    const amount = data.current_holdings[asset];
                    const price = data.current_prices[asset] || 1.0;
                    const value = data.current_values[asset] || amount;

                    assetDiv.innerHTML = `
                        <div class="asset-info">
                            <div class="asset-symbol">${asset}</div>
                            <div class="asset-amount">${amount.toLocaleString()} ${asset}</div>
                        </div>
                        <div class="asset-values">
                            <div class="asset-price">$${price.toLocaleString('en-US', {minimumFractionDigits: 2})}</div>
                            <div class="asset-value">$${value.toLocaleString('en-US', {minimumFractionDigits: 2})}</div>
                        </div>
                    `;

                    assetList.appendChild(assetDiv);
                }
            });
        }

        // Refresh portfolio data
        async function refreshPortfolio() {
            try {
                // Show loading state
                const btn = document.querySelector('.btn');
                btn.disabled = true;
                btn.textContent = '🔄 Refreshing...';

                const response = await fetch(`${API_BASE}/strategy/refresh`, {
                    method: 'POST'
                });
                const data = await response.json();

                if (data.start_total_value !== undefined) {
                    showMessage('Portfolio refreshed with latest prices!', 'success');

                    // Update display with new data
                    document.getElementById('startTotal').textContent =
                        `$${data.start_total_value.toLocaleString('en-US', {minimumFractionDigits: 2})}`;
                    document.getElementById('currentTotal').textContent =
                        `$${data.current_total_value.toLocaleString('en-US', {minimumFractionDigits: 2})}`;

                    const pnl = data.pnl;
                    const pnlPercent = data.pnl_percentage;

                    document.getElementById('pnlAmount').textContent =
                        `${pnl >= 0 ? '+' : ''}$${Math.abs(pnl).toFixed(2)}`;
                    document.getElementById('pnlPercent').textContent =
                        `${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%`;

                    const pnlElement = document.getElementById('pnlDisplay');
                    pnlElement.className = `pnl-display ${pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral'}`;

                    updateAssetBreakdown(data);

                    const updateTime = new Date(data.last_update).toLocaleTimeString();
                    document.getElementById('lastUpdate').textContent = updateTime;
                } else {
                    showMessage('Failed to refresh portfolio', 'error');
                }
            } catch (error) {
                showMessage('Error refreshing portfolio: ' + error.message, 'error');
            } finally {
                // Remove loading state
                const btn = document.querySelector('.btn');
                btn.disabled = false;
                btn.textContent = '🔄 Refresh Prices';
            }
        }

        // Show message to user
        function showMessage(message, type) {
            const messagesDiv = document.getElementById('messages');
            const messageDiv = document.createElement('div');
            messageDiv.className = type;
            messageDiv.textContent = message;

            messagesDiv.appendChild(messageDiv);

            // Remove message after 4 seconds
            setTimeout(() => {
                if (messageDiv.parentNode) {
                    messagesDiv.removeChild(messageDiv);
                }
            }, 4000);
        }

        // Initialize when page loads
        window.addEventListener('load', init);

        // Cleanup on page unload
        window.addEventListener('beforeunload', () => {
            if (updateInterval) {
                clearInterval(updateInterval);
            }
        });
    </script>
</body>
</html>
````

## File: frank_agent_examples/crypto_bot4.5/README.md
````markdown
# 🤖 AI Crypto Trading Bot (Please Read)

A sophisticated crypto trading bot powered by GPT-4o with real-time monitoring and Keywords AI logging integration. Only test for Coinbase Sandbox now!!!!!!!

## ✨ Features

- **AI-Powered Trading**: Uses GPT-4o to analyze market conditions and make autonomous trading decisions
- **Real-time Dashboard**: Beautiful web interface showing live balance, P&L, and trading activity
- **Keywords AI Integration**: All LLM requests are logged to Keywords AI for analytics and monitoring
- **Coinbase Integration**: Supports both sandbox and production trading via Coinbase Advanced Trade API
- **Multiple Trading Strategies**: LLM dynamically chooses between momentum, mean reversion, DCA, and other strategies
- **Demo Mode**: Simulate trades and activity for demonstrations without real money

## 🏗️ Architecture

```
crypto_bot04/
├── backend/              # FastAPI backend
│   ├── src/
│   │   ├── api/         # REST API endpoints
│   │   │   ├── strategies/  # Trading strategies (LLM-based)
│   │   │   ├── infrastructure/
│   │   │   │   ├── exchanges/   # Exchange integrations (Coinbase, CCXT)
│   │   │   │   └── logging/     # Keywords AI logging
│   │   │   └── configs/     # Configuration files
│   │   └── requirements.txt
│   └── frontend/            # Simple HTML/CSS/JS dashboard
│       └── index.html       # Trading bot dashboard
```

## 🚀 Quick Start

### 1. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create and activate virtual environment
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Environment Configuration

Create a `.env` file in the `backend` directory:

```env
# OpenAI API Key (required for LLM strategy)
OPENAI_API_KEY=your_openai_api_key_here

# Keywords AI API Key (for logging)
KEYWORDSAI_API_KEY=your_keywordsai_api_key_here

# Coinbase API Credentials (for live trading)
COINBASE_SANDBOX_API_KEY=your_coinbase_api_key
COINBASE_SANDBOX_API_SECRET=your_coinbase_api_secret
```

### 3. Start the Backend

```bash
# From the backend directory
cd src
python -m uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000`

### 4. Open the Frontend

Simply open `frontend/index.html` in your web browser, or serve it locally:

```bash
# Option 1: Direct file opening
# Open frontend/index.html in your browser

# Option 2: Simple HTTP server (Python)
cd frontend
python -m http.server 3000
# Then visit http://localhost:3000

# Option 3: Simple HTTP server (Node.js)
cd frontend
npx serve .
```

## 🔧 API Endpoints

### Strategy Endpoints (`/v1/strategy/`)
- `GET /balance` - Get current portfolio balance
- `GET /status` - Get bot status and activity
- `GET /positions` - Get current trading positions
- `GET /trades` - Get recent trade history
- `POST /start` - Start the trading bot
- `POST /stop` - Stop the trading bot
- `POST /simulate-trade` - Simulate a trade for demo
- `POST /reset-demo` - Reset demo data

### LLM Endpoints (`/v1/llm/`)
- `GET /activity` - Get LLM activity and Keywords AI logs
- `GET /config` - Get LLM configuration
- `POST /log-demo-request` - Send demo log to Keywords AI

## ⚙️ Configuration

### LLM Strategy (`backend/src/configs/llm.yaml`)
```yaml
model: "gpt-4o"
temperature: 0.1
max_tokens: 500
max_trade_size_usd: 50
supported_symbols: ["BTC/USD", "ETH/USD"]

keywordsai:
  enabled: true
  api_key: "${KEYWORDSAI_API_KEY}"
  customer_identifier: "crypto_trading_bot"
```

### Exchange Configuration
- Supports Coinbase Advanced Trade API
- Sandbox mode for safe testing
- CCXT integration for multiple exchanges

## 🛡️ Safety Features

- **Sandbox Mode**: Test with fake money
- **Position Limits**: Maximum position sizes
- **Error Handling**: Graceful fallbacks when LLM fails
- **Demo Mode**: Simulate everything without real trades

## 🤝 Contributing

This is a demonstration project. Feel free to fork and modify for your own use cases!

## ⚠️ Disclaimer

Do not use with real money without thorough testing and understanding of the risks involved in cryptocurrency trading.

## 📝 License

MIT License - feel free to use for educational purposes.
````

## File: frank_agent_examples/crypto_bot4.5/start_backend.py
````python
import os
import sys
import subprocess
from pathlib import Path

def main():

    root_dir = Path(__file__).parent
    backend_dir = root_dir / "backend"
    src_dir = backend_dir / "src"


    if not backend_dir.exists():
        print("❌ Backend directory not found!")
        print("Please make sure you're running this from the project root directory.")
        sys.exit(1)


    venv_dir = backend_dir / "venv"
    if not venv_dir.exists():
        print("❌ Virtual environment not found!")
        print("Please create a virtual environment first:")
        print("  cd backend")
        print("  python -m venv venv")
        print("  venv\\Scripts\\activate  # Windows")
        print("  source venv/bin/activate  # macOS/Linux")
        print("  pip install -r requirements.txt")
        sys.exit(1)


    env_file = backend_dir / ".env"
    if not env_file.exists():
        print("⚠️  .env file not found!")
        print("Creating a template .env file...")

        env_template = """# OpenAI API Key (required for LLM strategy)
OPENAI_API_KEY=your_openai_api_key_here

# Keywords AI API Key (for logging)
KEYWORDSAI_API_KEY=your_keywordsai_api_key_here

# Coinbase API Credentials (for live trading)
COINBASE_SANDBOX_API_KEY=your_coinbase_api_key
COINBASE_SANDBOX_API_SECRET=your_coinbase_api_secret
"""
        with open(env_file, 'w') as f:
            f.write(env_template)

        print(f"✅ Created {env_file}")
        print("Please edit the .env file with your actual API keys before starting the server.")
        return


    if os.name == 'nt':
        python_exe = venv_dir / "Scripts" / "python.exe"
        activate_script = venv_dir / "Scripts" / "activate.bat"
    else:
        python_exe = venv_dir / "bin" / "python"
        activate_script = venv_dir / "bin" / "activate"


    if not python_exe.exists():
        print("❌ Python not found in virtual environment!")
        print("Please reinstall the virtual environment.")
        sys.exit(1)

    print("🚀 Starting AI Crypto Trading Bot Backend...")
    print(f"📁 Working directory: {src_dir}")
    print(f"🐍 Python: {python_exe}")
    print("🌐 Server will be available at: http://localhost:8000")
    print("📊 API docs: http://localhost:8000/docs")
    print("🎨 Frontend: Open frontend/index.html in your browser")
    print("\n" + "="*60)

    try:

        os.chdir(src_dir)


        cmd = [
            str(python_exe),
            "-m", "uvicorn",
            "api.main:app",
            "--reload",
            "--host", "0.0.0.0",
            "--port", "8000"
        ]

        subprocess.run(cmd, check=True)

    except KeyboardInterrupt:
        print("\n\n🛑 Server stopped by user")
    except subprocess.CalledProcessError as e:
        print(f"\n❌ Failed to start server: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"\n❌ Unexpected error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
````

## File: frank_agent_examples/crypto_bot4.5/start_frontend.bat
````
@echo off
echo 🎨 Starting AI Crypto Trading Bot Frontend...
echo.
echo Make sure the backend is running first:
echo   python start_backend.py
echo.
echo Opening frontend in your default browser...
echo Frontend URL: file://%~dp0frontend\index.html
echo.
start "" "%~dp0frontend\index.html"
echo.
echo ✅ Frontend opened! 
echo If it doesn't work, manually open: frontend\index.html
pause
````

## File: frank_agent_examples/crypto_bot4.5/start_frontend.sh
````bash
echo "🎨 Starting AI Crypto Trading Bot Frontend..."
echo
echo "Make sure the backend is running first:"
echo "  python start_backend.py"
echo
echo "Opening frontend in your default browser..."


DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
FRONTEND_PATH="$DIR/frontend/index.html"

echo "Frontend URL: file://$FRONTEND_PATH"
echo


if command -v open &> /dev/null; then

    open "$FRONTEND_PATH"
elif command -v xdg-open &> /dev/null; then

    xdg-open "$FRONTEND_PATH"
else
    echo "❌ Could not automatically open browser."
    echo "Please manually open: $FRONTEND_PATH"
    exit 1
fi

echo "✅ Frontend opened!"
echo "If it doesn't work, manually open: frontend/index.html"
````
