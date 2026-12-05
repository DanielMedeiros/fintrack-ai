'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeftRight, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  FormInput,
  FormSelect,
  MoneyValue,
  SectionHeader,
} from '@/components/ui/primitives';
import { ApiClientError, apiFetch, type FinancialAccount } from '@/lib/api-client';
import { parseCurrencyInputToCents, todayIsoDate } from '@/lib/money';

const ACCOUNT_TYPE_LABELS: Record<FinancialAccount['type'], string> = {
  CHECKING: 'Conta Corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  OTHER: 'Outros',
};

export default function AccountsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [type, setType] = useState<FinancialAccount['type']>('CHECKING');
  const [initialBalance, setInitialBalance] = useState('0,00');
  const [formError, setFormError] = useState<string | null>(null);

  const [sourceAccountId, setSourceAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(todayIsoDate());
  const [transferDesc, setTransferDesc] = useState('Transferência entre contas');
  const [transferError, setTransferError] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<FinancialAccount[]>('accounts'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      type: FinancialAccount['type'];
      initialBalanceCents: number;
    }) => apiFetch<FinancialAccount>('accounts', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setName('');
      setInitialBalance('0,00');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar conta.');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`accounts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });

  const transferMutation = useMutation({
    mutationFn: (payload: {
      sourceAccountId: string;
      destinationAccountId: string;
      amountCents: number;
      occurredOn: string;
      description: string;
    }) => apiFetch('transactions/transfers', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setTransferAmount('');
      setTransferError(null);
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
    onError: (err) => {
      setTransferError(err instanceof ApiClientError ? err.message : 'Erro ao transferir.');
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cents = parseCurrencyInputToCents(initialBalance);
    if (!name.trim()) {
      setFormError('Informe o nome da conta.');
      return;
    }
    if (cents === null) {
      setFormError('Saldo inicial inválido. Use formato como 1500,00 ou -200,00.');
      return;
    }
    createMutation.mutate({ name: name.trim(), type, initialBalanceCents: cents });
  };

  const handleTransfer = (e: FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const cents = parseCurrencyInputToCents(transferAmount);
    if (!sourceAccountId || !destinationAccountId) {
      setTransferError('Selecione as contas de origem e destino.');
      return;
    }
    if (sourceAccountId === destinationAccountId) {
      setTransferError('A conta de destino deve ser diferente da conta de origem.');
      return;
    }
    if (cents === null || cents <= 0) {
      setTransferError('Informe um valor positivo válido.');
      return;
    }
    transferMutation.mutate({
      sourceAccountId,
      destinationAccountId,
      amountCents: cents,
      occurredOn: transferDate,
      description: transferDesc.trim() || 'Transferência entre contas',
    });
  };

  const accounts = accountsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Contas Financeiras"
        description="Saldos calculados dinamicamente a partir de lançamentos realizados (SETTLED)."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Nova conta */}
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Nova conta
          </h2>
          <form onSubmit={handleCreate} className="space-y-4">
            {formError ? <ErrorAlert message={formError} /> : null}
            <FormInput
              label="Nome da conta"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Nubank, Carteira, Poupança"
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect
                label="Tipo"
                value={type}
                onChange={(e) => setType(e.target.value as FinancialAccount['type'])}
              >
                <option value="CHECKING">Conta Corrente</option>
                <option value="SAVINGS">Poupança</option>
                <option value="CASH">Dinheiro</option>
                <option value="OTHER">Outros</option>
              </FormSelect>
              <FormInput
                label="Saldo inicial (R$)"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Salvando...' : 'Criar conta'}
            </Button>
          </form>
        </Card>

        {/* Transferência entre contas */}
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
            <ArrowLeftRight className="h-4 w-4 text-sky-600" aria-hidden="true" /> Transferência
            entre contas
          </h2>
          <form onSubmit={handleTransfer} className="space-y-4">
            {transferError ? <ErrorAlert message={transferError} /> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect
                label="Origem"
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
              >
                <option value="">Selecione...</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </FormSelect>
              <FormSelect
                label="Destino"
                value={destinationAccountId}
                onChange={(e) => setDestinationAccountId(e.target.value)}
              >
                <option value="">Selecione...</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </FormSelect>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Valor (R$)"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="250,00"
              />
              <FormInput
                label="Data"
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
            </div>
            <FormInput
              label="Descrição"
              value={transferDesc}
              onChange={(e) => setTransferDesc(e.target.value)}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={transferMutation.isPending || accounts.length < 2}
            >
              {transferMutation.isPending ? 'Transferindo...' : 'Transferir'}
            </Button>
          </form>
        </Card>
      </div>

      {/* Lista de contas */}
      {accountsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Carregando contas...</p>
      ) : accounts.length === 0 ? (
        <EmptyState
          title="Nenhuma conta cadastrada"
          description="Adicione sua primeira conta financeira acima para começar."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{acc.name}</h3>
                  <Badge tone="info">{ACCOUNT_TYPE_LABELS[acc.type]}</Badge>
                </div>
                <p className="mt-3 text-2xl font-bold">
                  <MoneyValue cents={acc.balanceCents} colored />
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Saldo inicial: <MoneyValue cents={acc.initialBalanceCents} />
                </p>
              </div>
              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => archiveMutation.mutate(acc.id)}
                  disabled={archiveMutation.isPending}
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" /> Arquivar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
