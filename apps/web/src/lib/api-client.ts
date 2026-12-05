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
