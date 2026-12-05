'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ErrorAlert,
  FormInput,
  FormSelect,
  SectionHeader,
} from '@/components/ui/primitives';
import { ApiClientError, apiFetch, type Category } from '@/lib/api-client';

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [color, setColor] = useState('#10b981');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('categories'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; type: 'EXPENSE' | 'INCOME'; color: string }) =>
      apiFetch<Category>('categories', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setName('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Erro ao criar categoria.');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Informe o nome da categoria.');
      return;
    }
    createMutation.mutate({ name: name.trim(), type, color });
  };

  const categories = categoriesQuery.data ?? [];
  const expenses = categories.filter((c) => c.type === 'EXPENSE');
  const incomes = categories.filter((c) => c.type === 'INCOME');

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Categorias"
        description="As 13 categorias padrão são criadas automaticamente no primeiro acesso."
      />

      <Card>
        <h2 className="mb-4 text-base font-semibold text-slate-900">Nova categoria</h2>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-4 sm:items-end">
          {formError ? (
            <div className="sm:col-span-4">
              <ErrorAlert message={formError} />
            </div>
          ) : null}
          <FormInput
            label="Nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Viagens, Dividendos"
            required
          />
          <FormSelect
            label="Tipo"
            value={type}
            onChange={(e) => setType(e.target.value as 'EXPENSE' | 'INCOME')}
          >
            <option value="EXPENSE">Despesa</option>
            <option value="INCOME">Receita</option>
          </FormSelect>
          <FormInput
            label="Cor"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-10 p-1"
          />
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Criando...' : 'Criar categoria'}
          </Button>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {[
          { title: 'Despesas', items: expenses, tone: 'danger' as const },
          { title: 'Receitas', items: incomes, tone: 'success' as const },
        ].map((group) => (
          <Card key={group.title} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{group.title}</h2>
              <Badge tone={group.tone}>{group.items.length}</Badge>
            </div>
            <ul className="divide-y divide-slate-100">
              {group.items.map((cat) => (
                <li key={cat.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: cat.color ?? '#64748b' }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-800">{cat.name}</span>
                    {cat.isDefault ? <Badge>Padrão</Badge> : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => archiveMutation.mutate(cat.id)}
                    disabled={archiveMutation.isPending}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" /> Arquivar
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
