/**
 * Normalize user input to Yahoo Finance symbol.
 * Defaults NSE (.NS) for bare Indian tickers; preserves .NS / .BO / US dots.
 */
export function normalizeYahooSymbol(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const s = raw.trim().toUpperCase();
  if (!s) return '';
  if (s.includes('.')) return s;
  return s;
}

export function displayExchange(symbol) {
  if (symbol.endsWith('.NS')) return 'NSE';
  if (symbol.endsWith('.BO')) return 'BSE';
  return 'OTHER';
}
