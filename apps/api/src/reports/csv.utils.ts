export interface CsvTransactionRow {
  occurredOn: string;
  description: string;
  type: 'INCOME' | 'EXPENSE';
  status: 'PENDING' | 'SETTLED';
  categoryName: string;
  accountName: string;
  amountCents: number;
  isTransfer: boolean;
}

const CSV_HEADER = [
  'Data',
  'Descrição',
  'Tipo',
  'Situação',
  'Categoria',
  'Conta',
  'Valor (Centavos)',
  'Valor (BRL)',
] as const;

const FORMULA_PREFIX_CHARS = new Set(['=', '+', '-', '@']);

/**
 * Converte centavos inteiros em decimal brasileiro exato (ex.: 12345 -> "123,45", -50 -> "-0,50")
 * sem utilizar aritmética de ponto flutuante.
 */
export function formatCentsToBrlDecimal(cents: number): string {
  const isNegative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.trunc(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${isNegative ? '-' : ''}${whole},${frac}`;
}

/**
 * Neutraliza CSV Formula Injection (Excel / Calc / Sheets) prefixando com apóstrofo
 * valores textuais que iniciam com operadores de fórmula ou caracteres de controle de planilha.
 */
export function sanitizeCsvFormulaCell(value: string): string {
  if (value.length === 0) {
    return value;
  }

  const firstChar = value[0]!;
  if (firstChar === '\t' || firstChar === '\r') {
    return `'${value}`;
  }

  const trimmedStart = value.trimStart();
  if (trimmedStart.length > 0 && FORMULA_PREFIX_CHARS.has(trimmedStart[0]!)) {
    return `'${value}`;
  }

  return value;
}

/**
 * Escapa célula conforme RFC 4180 (aspas duplas obrigatórias quando houver vírgula, aspas ou quebra de linha).
 */
export function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function serializeCsvRow(cells: readonly string[]): string {
  return cells.map(escapeCsvCell).join(',');
}

/**
 * Gera CSV RFC 4180 com UTF-8 BOM para abertura correta de acentos no Excel.
 */
export function buildTransactionsCsv(rows: readonly CsvTransactionRow[]): string {
  const lines: string[] = [serializeCsvRow(CSV_HEADER)];

  for (const row of rows) {
    const signedCents = row.type === 'INCOME' ? row.amountCents : -row.amountCents;
    const typeLabel = row.isTransfer
      ? row.type === 'INCOME'
        ? 'Transferência (Entrada)'
        : 'Transferência (Saída)'
      : row.type === 'INCOME'
        ? 'Receita'
        : 'Despesa';
    const statusLabel = row.status === 'SETTLED' ? 'Realizado' : 'Pendente';

    const cells = [
      row.occurredOn,
      sanitizeCsvFormulaCell(row.description),
      typeLabel,
      statusLabel,
      sanitizeCsvFormulaCell(row.categoryName),
      sanitizeCsvFormulaCell(row.accountName),
      String(signedCents),
      formatCentsToBrlDecimal(signedCents),
    ];

    lines.push(serializeCsvRow(cells));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
