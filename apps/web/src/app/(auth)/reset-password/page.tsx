'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Card, ErrorAlert, FormInput } from '@/components/ui/primitives';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const resetSchema = z.object({
  token: z.string().trim().min(1, 'Informe o token de recuperação'),
  newPassword: z
    .string()
    .min(8, 'A senha deve conter no mínimo 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'A senha deve conter ao menos uma letra minúscula')
    .regex(/[0-9]/, 'A senha deve conter ao menos um número'),
});
type ResetFormValues = z.infer<typeof resetSchema>;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [serverError, setServerError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      token: initialToken,
      newPassword: '',
    },
  });

  const onSubmit = async (values: ResetFormValues) => {
    setServerError(null);
    try {
      await apiFetch<void>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setCompleted(true);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Erro inesperado ao redefinir senha.',
      );
    }
  };

  if (completed) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Senha redefinida com sucesso. Todas as sessões anteriores foram encerradas por segurança.
        </div>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError ? <ErrorAlert message={serverError} /> : null}

      <FormInput
        label="Token de recuperação"
        type="text"
        autoComplete="off"
        placeholder="Cole o token recebido"
        error={errors.token?.message}
        {...register('token')}
      />

      <FormInput
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        placeholder="Mín. 8 caracteres, maiúscula, minúscula e número"
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Redefinindo...' : 'Redefinir senha'}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Wallet className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Redefinir senha</h1>
          <p className="mt-1 text-sm text-slate-600">
            Informe o token de uso único e defina uma nova senha forte.
          </p>
        </div>

        <Card>
          <Suspense fallback={<p className="text-sm text-slate-500">Carregando formulário...</p>}>
            <ResetPasswordForm />
          </Suspense>
        </Card>

        <p className="text-center text-sm text-slate-600">
          Precisa de um novo token?{' '}
          <Link
            href="/forgot-password"
            className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            Solicitar recuperação
          </Link>
        </p>
      </div>
    </main>
  );
}
