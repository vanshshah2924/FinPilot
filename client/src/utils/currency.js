// Display-only formatting. Stored amounts are never converted when the currency preference changes.
const LOCALE = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB' };
export const formatMoney = (amount, currency = 'INR') =>
  new Intl.NumberFormat(LOCALE[currency] || 'en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(amount) || 0);
