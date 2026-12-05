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

const registerFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Nome completo deve ter no mínimo 2 caracteres'),
  email: z.string().trim().email('Informe um e-mail válido'),
  password: z
    .string()
    .min(8, 'Mínimo de 8 caracteres')
    .regex(/[A-Z]/, 'Inclua ao menos uma letra maiúscula')
    .regex(/[a-z]/, 'Inclua ao menos uma letra minúscula')
    .regex(/[0-9]/, 'Inclua ao menos um número'),
});
type RegisterFormValues = z.infer<typeof registerFormSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          preferredCurrency: 'BRL',
          timezone: 'America/Sao_Paulo',
        }),
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Erro inesperado ao criar conta.',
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
            Criar conta no FinTrack AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize sua vida financeira com controle total dos seus dados.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError ? <ErrorAlert message={serverError} /> : null}

            <FormInput
              label="Nome completo"
              type="text"
              autoComplete="name"
              placeholder="Maria Silva"
              error={errors.fullName?.message}
              {...register('fullName')}
            />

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
              autoComplete="new-password"
              placeholder="Mín. 8 caracteres com maiúscula, minúscula e número"
              hint="Use ao menos 8 caracteres, com letras maiúsculas, minúsculas e números."
              error={errors.password?.message}
              {...register('password')}
            />

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Criando conta...' : 'Criar conta'}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-600">
          Já possui uma conta?{' '}
          <Link
            href="/login"
            className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            Fazer login
          </Link>
        </p>
      </div>
    </main>
  );
}
