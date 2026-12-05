export function formatCents(cents: number, currency = 'BRL'): string {
  const formatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
  });
  return formatter.format(cents / 100);
}

/**
 * Converte texto de moeda (ex.: "1.250,50", "1250.50", "-45,90", "100")
 * em inteiro exato de centavos usando aritmética de string (sem erro de ponto flutuante).
 */
export function parseCurrencyInputToCents(raw: string): number | null {
  const trimmed = raw.trim().replace(/[R$\s]/g, '');
  if (!trimmed) return null;

  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;

  if (!/^\d+([.,]\d+)*$/.test(unsigned)) {
    return null;
  }

  let normalized = unsigned;
  const lastComma = unsigned.lastIndexOf(',');
  const lastDot = unsigned.lastIndexOf('.');

  if (lastComma > lastDot) {
    // Formato brasileiro: 1.250,50
    const intPart = unsigned.slice(0, lastComma).replace(/\./g, '');
    const decPart = unsigned.slice(lastComma + 1);
    if (decPart.length > 2 || !/^\d+$/.test(intPart) || !/^\d+$/.test(decPart)) {
      return null;
    }
    normalized = `${intPart}.${decPart.padEnd(2, '0')}`;
  } else if (lastDot > -1) {
    const afterDot = unsigned.slice(lastDot + 1);
    const beforeDot = unsigned.slice(0, lastDot);
    if (afterDot.length <= 2 && !beforeDot.includes('.')) {
      normalized = `${beforeDot}.${afterDot.padEnd(2, '0')}`;
    } else {
      // Separador de milhar sem decimais: 1.000
      const intOnly = unsigned.replace(/\./g, '');
      if (!/^\d+$/.test(intOnly)) return null;
      normalized = `${intOnly}.00`;
    }
  } else {
    normalized = `${unsigned}.00`;
  }

  const [wholeStr, fracStr = '00'] = normalized.split('.');
  const cents = Number.parseInt(wholeStr!, 10) * 100 + Number.parseInt(fracStr.slice(0, 2), 10);
  if (!Number.isSafeInteger(cents)) return null;

  return isNegative ? -cents : cents;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthRange(): { from: string; to: string; month: number; year: number } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const m = String(month).padStart(2, '0');
  return {
    from: `${year}-${m}-01`,
    to: `${year}-${m}-${String(lastDay).padStart(2, '0')}`,
    month,
    year,
  };
}
