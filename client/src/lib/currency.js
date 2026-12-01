const CURRENCY_SYMBOLS = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'A$',
};

export function getCurrencySymbol(currency = 'USD') {
  const code = String(currency || 'USD').trim().toUpperCase();
  return CURRENCY_SYMBOLS[code] || `${code} `;
}

export function formatMoney(amount, currency = 'USD') {
  const symbol = getCurrencySymbol(currency);
  const num = Number(amount ?? 0);
  const formatted = Number.isFinite(num) ? num : 0;
  return `${symbol}${formatted}`;
}
