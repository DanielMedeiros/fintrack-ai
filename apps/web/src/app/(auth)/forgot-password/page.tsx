'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Card, ErrorAlert, FormInput } from '@/components/ui/primitives';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const forgotSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido'),
});
type ForgotFormValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const response = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSuccessMessage(
        response?.message ??
          'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir sua senha.',
      );
    } catch (err) {
      setServerError(
        err instanceof ApiClientError
          ? err.message
          : 'Erro inesperado ao solicitar recuperação de senha.',
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Wallet className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Recuperar senha</h1>
          <p className="mt-1 text-sm text-slate-600">
            Informe seu e-mail para receber o token de redefinição.
          </p>
        </div>

        <Card>
          {successMessage ? (
            <div className="space-y-4">
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                {successMessage}
              </div>
              <Link
                href="/reset-password"
                className="inline-flex w-full items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Já tenho o token de recuperação
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError ? <ErrorAlert message={serverError} /> : null}

              <FormInput
                label="E-mail"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                error={errors.email?.message}
                {...register('email')}
              />

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Enviando...' : 'Solicitar redefinição'}
              </Button>
            </form>
          )}
        </Card>

        <p className="text-center text-sm text-slate-600">
          Lembrou sua senha?{' '}
          <Link
            href="/login"
            className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            Voltar para o login
          </Link>
        </p>
      </div>
    </main>
  );
}
