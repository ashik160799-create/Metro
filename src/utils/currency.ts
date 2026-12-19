import { CurrencyCode, CurrencyInfo } from '../types/finance';

export const DEFAULT_CURRENCIES: CurrencyInfo[] = [
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', locale: 'en-AE', decimals: 2, rateFromUSD: 3.6725 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', locale: 'en-IN', decimals: 2, rateFromUSD: 84.85 },
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US', decimals: 2, rateFromUSD: 1.0 },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'en-IE', decimals: 2, rateFromUSD: 0.945 },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB', decimals: 2, rateFromUSD: 0.788 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', locale: 'en-US', decimals: 2, rateFromUSD: 3.75 },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR', locale: 'en-US', decimals: 2, rateFromUSD: 3.64 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KWD', locale: 'en-US', decimals: 3, rateFromUSD: 0.307 },
  { code: 'OMR', name: 'Omani Rial', symbol: 'OMR', locale: 'en-US', decimals: 3, rateFromUSD: 0.385 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BHD', locale: 'en-US', decimals: 3, rateFromUSD: 0.376 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', locale: 'en-CA', decimals: 2, rateFromUSD: 1.41 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU', decimals: 2, rateFromUSD: 1.54 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', locale: 'en-SG', decimals: 2, rateFromUSD: 1.34 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', locale: 'en-PH', decimals: 2, rateFromUSD: 58.6 },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', locale: 'en-PK', decimals: 2, rateFromUSD: 278.5 },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', locale: 'en-BD', decimals: 2, rateFromUSD: 119.5 },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'LKR', locale: 'en-LK', decimals: 2, rateFromUSD: 292.0 },
];

export function getCurrencyInfo(code: CurrencyCode, currencies: CurrencyInfo[]): CurrencyInfo {
  const found = currencies.find((c) => c.code === code);
  if (found) return found;
  return {
    code,
    name: code,
    symbol: code,
    locale: 'en-US',
    decimals: 2,
    rateFromUSD: 1,
  };
}

/**
 * Convert an amount from one currency to another via USD pivot rates.
 */
export function convertCurrency(
  amount: number,
  fromCode: CurrencyCode,
  toCode: CurrencyCode,
  currencies: CurrencyInfo[]
): number {
  if (!Number.isFinite(amount)) return 0;
  if (fromCode === toCode) return amount;
  const from = getCurrencyInfo(fromCode, currencies);
  const to = getCurrencyInfo(toCode, currencies);
  if (!from.rateFromUSD || !to.rateFromUSD) return amount;
  const inUsd = amount / from.rateFromUSD;
  return inUsd * to.rateFromUSD;
}

/**
 * Format currency using appropriate locale grouping (e.g. en-IN for INR -> ₹9,16,600; AED 5,500).
 */
export function formatMoney(
  amount: number,
  currencyCode: CurrencyCode,
  currencies: CurrencyInfo[],
  options?: { compact?: boolean; hideDecimalsIfWhole?: boolean }
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const info = getCurrencyInfo(currencyCode, currencies);
  const abs = Math.abs(safeAmount);
  const sign = safeAmount < 0 ? '-' : '';
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  const maxFrac = options?.hideDecimalsIfWhole && isWhole ? 0 : info.decimals;
  const minFrac = options?.hideDecimalsIfWhole && isWhole ? 0 : info.decimals === 3 ? 3 : isWhole ? 0 : 2;

  const formattedNumber = new Intl.NumberFormat(info.locale, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
    notation: options?.compact && abs >= 1000000 ? 'compact' : 'standard',
  }).format(abs);

  const needsSpace = info.symbol.length > 1 && /^[A-Za-z]+$/.test(info.symbol);
  return `${sign}${info.symbol}${needsSpace ? ' ' : ''}${formattedNumber}`;
}

/**
 * Format an amount showing the primary dashboard currency FIRST, followed by the
 * original foreign currency in parentheses when different (e.g. "AED 199.10 (₹4,600)").
 */
export function formatDualMoney(
  amount: number,
  currencyCode: CurrencyCode,
  primaryCurrency: CurrencyCode,
  currencies: CurrencyInfo[],
  options?: { hideDecimalsIfWhole?: boolean; convertedOverride?: number }
): string {
  const opts = { hideDecimalsIfWhole: options?.hideDecimalsIfWhole ?? true };
  if (currencyCode === primaryCurrency || Math.abs(amount) < 0.005) {
    return formatMoney(amount, primaryCurrency, currencies, opts);
  }
  const converted =
    options?.convertedOverride !== undefined
      ? options.convertedOverride
      : convertCurrency(amount, currencyCode, primaryCurrency, currencies);
  const primaryStr = formatMoney(converted, primaryCurrency, currencies, opts);
  const origStr = formatMoney(amount, currencyCode, currencies, opts);
  return `${primaryStr} (${origStr})`;
}

export function getExchangeRate(
  fromCode: CurrencyCode,
  toCode: CurrencyCode,
  currencies: CurrencyInfo[]
): number {
  return convertCurrency(1, fromCode, toCode, currencies);
}

/**
 * Fetch live exchange rates from open.er-api.com (no API key required, CORS-enabled).
 */
export async function fetchLiveExchangeRates(
  existingCurrencies: CurrencyInfo[]
): Promise<{ currencies: CurrencyInfo[]; updatedAt: string }> {
  const res = await fetch('https://open.er-api.com/v6/latest/USD');
  if (!res.ok) {
    throw new Error('Unable to reach exchange rate provider.');
  }
  const data = await res.json();
  if (!data || data.result !== 'success' || !data.rates) {
    throw new Error('Invalid exchange rate response.');
  }

  const updated = existingCurrencies.map((curr) => {
    const rate = data.rates[curr.code];
    if (typeof rate === 'number' && rate > 0) {
      return { ...curr, rateFromUSD: Number(rate.toFixed(6)) };
    }
    return curr;
  });

  return {
    currencies: updated,
    updatedAt: new Date().toISOString(),
  };
}
