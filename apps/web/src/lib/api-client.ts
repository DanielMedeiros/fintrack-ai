export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function extractMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const msg = (payload as { message?: unknown }).message;
    if (Array.isArray(msg)) return msg.join('; ');
    if (typeof msg === 'string' && msg.trim().length > 0) return msg;
  }
  return fallback;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = path.startsWith('/api/') ? path : `/api/proxy/${path.replace(/^\//, '')}`;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => null)) as unknown;

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/api/auth/')) {
      window.location.href = '/login';
    }
    throw new ApiClientError(
      res.status,
      extractMessage(data, `Erro ao processar requisição (${res.status})`),
    );
  }

  return data as T;
}

// ==========================================
// Tipos das respostas da API FinTrack
// ==========================================

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  preferredCurrency: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialAccount {
  id: string;
  name: string;
  type: 'CHECKING' | 'SAVINGS' | 'CASH' | 'OTHER';
  initialBalanceCents: number;
  balanceCents: number;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color: string | null;
  icon: string | null;
  isDefault: boolean;
}

export interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE';
  status: 'PENDING' | 'SETTLED';
  amountCents: number;
  occurredOn: string;
  description: string;
  transferGroupId: string | null;
  createdAt: string;
}

export interface PaginatedTransactions {
  items: Transaction[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TransactionsSummary {
  settled: {
    incomeCents: number;
    expenseCents: number;
    resultCents: number;
  };
  pending: {
    incomeCents: number;
    expenseCents: number;
  };
}

export interface BudgetWithUsage {
  id: string;
  categoryId: string;
  month: number;
  year: number;
  limitAmountCents: number;
  spentCents: number;
  remainingCents: number;
  usagePercent: number;
  status: 'OK' | 'WARNING' | 'EXCEEDED';
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmountCents: number;
  currentAmountCents: number;
  currency: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED';
  deadline: string | null;
  remainingCents: number;
  progressPercent: number;
}

export interface RecurringTransaction {
  id: string;
  accountId: string;
  categoryId: string;
  type: 'INCOME' | 'EXPENSE';
  amountCents: number;
  description: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  isActive: boolean;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  categoryName: string;
  color: string | null;
  icon: string | null;
  totalCents: number;
  transactionCount: number;
  sharePercent: number;
}

export interface MonthlyReportResponse {
  month: number;
  year: number;
  from: string;
  to: string;
  settled: {
    incomeCents: number;
    expenseCents: number;
    resultCents: number;
    savingsRatePercent: number | null;
  };
  pending: {
    incomeCents: number;
    expenseCents: number;
  };
  previousPeriod: {
    month: number;
    year: number;
    incomeCents: number;
    expenseCents: number;
    resultCents: number;
  };
  comparison: {
    incomeDeltaCents: number;
    incomeDeltaPercent: number | null;
    expenseDeltaCents: number;
    expenseDeltaPercent: number | null;
    resultDeltaCents: number;
    resultDeltaPercent: number | null;
  };
  expensesByCategory: CategoryBreakdownItem[];
  incomesByCategory: CategoryBreakdownItem[];
  budgetSummary: {
    totalBudgetedCents: number;
    totalSpentCents: number;
    okCount: number;
    warningCount: number;
    exceededCount: number;
  };
}

export interface AnnualMonthPoint {
  month: number;
  label: string;
  incomeCents: number;
  expenseCents: number;
  resultCents: number;
  savingsRatePercent: number | null;
}

export interface AnnualReportResponse {
  year: number;
  months: AnnualMonthPoint[];
  totals: {
    incomeCents: number;
    expenseCents: number;
    resultCents: number;
    savingsRatePercent: number | null;
    averageMonthlyIncomeCents: number;
    averageMonthlyExpenseCents: number;
  };
  bestMonth: AnnualMonthPoint | null;
  worstMonth: AnnualMonthPoint | null;
  expensesByCategory: CategoryBreakdownItem[];
  incomesByCategory: CategoryBreakdownItem[];
}

export interface PeriodSummaryMetrics {
  from: string;
  to: string;
  incomeCents: number;
  expenseCents: number;
  resultCents: number;
  transactionCount: number;
}

export interface CategoryComparisonItem {
  categoryId: string | null;
  categoryName: string;
  type: 'INCOME' | 'EXPENSE';
  color: string | null;
  periodACents: number;
  periodBCents: number;
  deltaCents: number;
  deltaPercent: number | null;
}

export interface PeriodComparisonResponse {
  periodA: PeriodSummaryMetrics;
  periodB: PeriodSummaryMetrics;
  deltas: {
    incomeDeltaCents: number;
    incomeDeltaPercent: number | null;
    expenseDeltaCents: number;
    expenseDeltaPercent: number | null;
    resultDeltaCents: number;
    resultDeltaPercent: number | null;
  };
  categoryDiffs: CategoryComparisonItem[];
}

export interface UpcomingDueItem {
  source: 'TRANSACTION' | 'RECURRING';
  id: string;
  description: string;
  type: 'INCOME' | 'EXPENSE';
  amountCents: number;
  dueDate: string;
  accountName: string;
  categoryName: string | null;
  overdue: boolean;
  frequency?: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
}

export interface UpcomingDueResponse {
  asOf: string;
  days: number;
  overdueCount: number;
  totalExpenseCents: number;
  totalIncomeCents: number;
  items: UpcomingDueItem[];
}

function parseFilenameFromDisposition(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const match = /filename="([^"]+)"/.exec(disposition);
  if (match?.[1]) return match[1];
  return fallback;
}

export async function downloadCsvReport(
  queryString: string,
  fallbackFilename = 'fintrack-transacoes.csv',
): Promise<void> {
  const url = queryString
    ? `/api/proxy/reports/export/csv?${queryString}`
    : '/api/proxy/reports/export/csv';

  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
  });

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    const errPayload = (await res.json().catch(() => null)) as unknown;
    throw new ApiClientError(
      res.status,
      extractMessage(errPayload, `Erro ao exportar CSV (${res.status})`),
    );
  }

  const blob = await res.blob();
  const filename = parseFilenameFromDisposition(
    res.headers.get('content-disposition'),
    fallbackFilename,
  );
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
