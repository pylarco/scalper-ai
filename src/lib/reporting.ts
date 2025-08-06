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