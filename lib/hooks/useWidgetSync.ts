import { getCurrencySymbol } from '@/lib/utils/currency';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { t } from '@/lib/i18n';

interface Transaction {
  amount: number;
  title: string;
  date: string;
}

interface WidgetSyncParams {
  transactions: Transaction[] | undefined;
  monthlySpent: number;
  monthlyBudget: number;
  currency: string;
}

const SUITE_NAME = 'group.app.spendler';

function writeToSharedStorage(data: Record<string, string>) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ExtensionStorage } = require('@bacons/apple-targets');
    const storage = new ExtensionStorage(SUITE_NAME);
    for (const [key, value] of Object.entries(data)) {
      storage.set(key, value);
    }
    ExtensionStorage.reloadWidget();
  } catch {
    // Native module unavailable (Android / simulator without prebuild)
  }
}

/**
 * Syncs spending data to the iOS widget via App Groups shared storage.
 * No-op on Android or when data is not yet loaded.
 */
export function useWidgetSync({
  transactions,
  monthlySpent,
  monthlyBudget,
  currency,
}: WidgetSyncParams) {
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    if (!transactions) return;

    const symbol = getCurrencySymbol(currency);

    // Today's spending: expenses are stored as negative amounts
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todaySpent = transactions
      .filter((tx) => tx.amount < 0 && tx.date.slice(0, 10) === todayStr)
      .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

    // Most recent expense for "last transaction"
    const lastExpense = transactions.find((tx) => tx.amount < 0);
    const lastTitle = lastExpense?.title ?? '';
    const lastAmount = lastExpense
      ? `${symbol}${Math.abs(lastExpense.amount).toFixed(0)}`
      : '';

    writeToSharedStorage({
      spendler_today_spent: String(todaySpent),
      spendler_monthly_spent: String(monthlySpent),
      spendler_monthly_budget: String(monthlyBudget),
      spendler_currency_symbol: symbol,
      spendler_last_tx_title: lastTitle,
      spendler_last_tx_amount: lastAmount,
      // Localized widget labels ({p} = percent, {a} = amount)
      spendler_label_today: t('widget.today'),
      spendler_label_month: t('widget.thisMonth'),
      spendler_label_last: t('widget.last'),
      spendler_label_percent_of: t('widget.percentOf'),
      spendler_label_of: t('widget.of'),
    });
  }, [transactions, monthlySpent, monthlyBudget, currency]);
}
