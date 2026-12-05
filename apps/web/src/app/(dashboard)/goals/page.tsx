'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusCircle, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  FormInput,
  MoneyValue,
  SectionHeader,
} from '@/components/ui/primitives';
import { ApiClientError, apiFetch, type FinancialGoal } from '@/lib/api-client';
import { parseCurrencyInputToCents } from '@/lib/money';

export default function GoalsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [currentInput, setCurrentInput] = useState('0,00');
  const [deadline, setDeadline] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [contribByGoal, setContribByGoal] = useState<Record<string, string>>({});

  const goalsQuery = useQuery({
    queryKey: ['goals'],
    queryFn: () => apiFetch<FinancialGoal[]>('goals'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      targetAmountCents: number;
      currentAmountCents: number;
      deadline?: string;
    }) => apiFetch<FinancialGoal>('goals', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setName('');
      setTargetInput('');
      setCurrentInput('0,00');
      setDeadline('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar meta.');
    },
  });

  const contributeMutation = useMutation({
    mutationFn: ({ id, amountCents }: { id: string; amountCents: number }) =>
      apiFetch<FinancialGoal>(`goals/${id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({ amountCents }),
      }),
    onSuccess: (_data, vars) => {
      setContribByGoal((prev) => ({ ...prev, [vars.id]: '' }));
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`goals/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['goals'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const targetCents = parseCurrencyInputToCents(targetInput);
    const currentCents = parseCurrencyInputToCents(currentInput) ?? 0;
    if (!name.trim()) {
      setFormError('Informe o nome da meta.');
      return;
    }
    if (targetCents === null || targetCents <= 0) {
      setFormError('Informe um valor alvo positivo válido.');
      return;
    }
    if (currentCents < 0) {
      setFormError('O valor inicial não pode ser negativo.');
      return;
    }
    createMutation.mutate({
      name: name.trim(),
      targetAmountCents: targetCents,
      currentAmountCents: currentCents,
      ...(deadline ? { deadline } : {}),
    });
  };

  const goals = goalsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Metas Financeiras"
        description="Acompanhe seus objetivos e registre aportes até concluir cada meta."
      />

      <Card>
        <h2 className="mb-4 text-base font-semibold text-slate-900">Nova meta</h2>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-4 sm:items-end">
          {formError ? (
            <div className="sm:col-span-4">
              <ErrorAlert message={formError} />
            </div>
          ) : null}
          <FormInput
            label="Nome da meta"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Reserva de Emergência"
            required
          />
          <FormInput
            label="Valor alvo (R$)"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            placeholder="10.000,00"
            required
          />
          <FormInput
            label="Valor inicial (R$)"
            value={currentInput}
            onChange={(e) => setCurrentInput(e.target.value)}
            placeholder="0,00"
          />
          <FormInput
            label="Prazo (opcional)"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
          <div className="sm:col-span-4">
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Criando...' : 'Criar meta'}
            </Button>
          </div>
        </form>
      </Card>

      {goalsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Carregando metas...</p>
      ) : goals.length === 0 ? (
        <EmptyState
          title="Nenhuma meta cadastrada"
          description="Crie sua primeira meta financeira acima e acompanhe a evolução."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((goal) => (
            <Card key={goal.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">{goal.name}</h3>
                  <p className="text-xs text-slate-500">
                    {goal.deadline ? `Prazo: ${goal.deadline}` : 'Sem prazo definido'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      goal.status === 'COMPLETED'
                        ? 'success'
                        : goal.status === 'PAUSED'
                          ? 'warning'
                          : 'info'
                    }
                  >
                    {goal.status === 'COMPLETED'
                      ? 'Concluída'
                      : goal.status === 'PAUSED'
                        ? 'Pausada'
                        : 'Em andamento'}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Excluir meta ${goal.name}`}
                    onClick={() => deleteMutation.mutate(goal.id)}
                  >
                    <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>
                    <MoneyValue cents={goal.currentAmountCents} className="font-semibold" /> de{' '}
                    <MoneyValue cents={goal.targetAmountCents} />
                  </span>
                  <span className="font-semibold">{goal.progressPercent}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={goal.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className="h-full bg-emerald-600"
                    style={{ width: `${goal.progressPercent}%` }}
                  />
                </div>
              </div>

              {goal.status !== 'COMPLETED' ? (
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <FormInput
                      label="Registrar aporte (R$)"
                      id={`contrib-${goal.id}`}
                      value={contribByGoal[goal.id] ?? ''}
                      onChange={(e) =>
                        setContribByGoal((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      placeholder="200,00"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    disabled={contributeMutation.isPending}
                    onClick={() => {
                      const cents = parseCurrencyInputToCents(contribByGoal[goal.id] ?? '');
                      if (cents && cents > 0) {
                        contributeMutation.mutate({ id: goal.id, amountCents: cents });
                      }
                    }}
                  >
                    <PlusCircle className="h-4 w-4" aria-hidden="true" /> Aportar
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
