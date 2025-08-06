import chalk from 'chalk';
import type { AccountState, ReportingFn, Trade } from '@/types';

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
};

const formatPercentage = (value: number) => {
    return `${value.toFixed(2)}%`;
};

export const generateReport: ReportingFn = (finalState: AccountState) => {
    const { trades, initialValue, maxDrawdown } = finalState;
    
    // Final value is cash on hand. If a position was open, it should be closed before calling reporting.
    const finalValue = finalState.cash;
    const totalPnl = finalValue - initialValue;
    const totalPnlPercentage = (totalPnl / initialValue) * 100;

    const wins = trades.filter(t => t.pnl > 0);
    const losses = trades.filter(t => t.pnl <= 0);
    const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;

    const totalPnlColor = totalPnl > 0 ? chalk.green : chalk.red;

    console.log(chalk.bold.cyan('\n--- Backtest Summary ---'));
    console.log(`
Initial Account Value: ${chalk.yellow(formatCurrency(initialValue))}
Final Account Value:   ${chalk.yellow(formatCurrency(finalValue))}
--------------------------
Total PnL:             ${totalPnlColor(formatCurrency(totalPnl))} (${totalPnlColor(formatPercentage(totalPnlPercentage))})
Total Trades:          ${chalk.white(trades.length)}
Win Rate:              ${chalk.white(formatPercentage(winRate))}
Max Drawdown:          ${chalk.red(formatPercentage(maxDrawdown * 100))}
  - Wins:              ${chalk.green(wins.length)}
  - Losses:            ${chalk.red(losses.length)}
    `);
    
    if (finalState.position) {
        console.log(chalk.yellow(`Warning: Report generated with an open position. PnL may be inaccurate.`));
    }
};