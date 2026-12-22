'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Card, ErrorAlert, FormInput } from '@/components/ui/primitives';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const loginFormSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido'),
  password: z.string().min(1, 'Informe sua senha'),
});
type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Erro inesperado ao realizar login.',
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
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Entrar no FinTrack AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhe suas contas, transações, orçamentos e metas.
          </p>
        </div>

        <Card>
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

            <FormInput
              label="Senha"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="text-right">
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                Esqueci minha senha
              </Link>
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-600">
          Ainda não tem conta?{' '}
          <Link
            href="/register"
            className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            Criar conta gratuita
          </Link>
        </p>
      </div>
    </main>
  );
}
