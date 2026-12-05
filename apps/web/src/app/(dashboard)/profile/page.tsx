'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import {
  Button,
  Card,
  ErrorAlert,
  FormInput,
  FormSelect,
  SectionHeader,
} from '@/components/ui/primitives';
import { ApiClientError, apiFetch, type UserProfile } from '@/lib/api-client';

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [preferredCurrency, setPreferredCurrency] = useState('BRL');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  const userQuery = useQuery({
    queryKey: ['users', 'me'],
    queryFn: () => apiFetch<UserProfile>('users/me'),
  });

  useEffect(() => {
    if (userQuery.data) {
      setFullName(userQuery.data.fullName);
      setPreferredCurrency(userQuery.data.preferredCurrency);
      setTimezone(userQuery.data.timezone);
    }
  }, [userQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: (payload: { fullName: string; preferredCurrency: string; timezone: string }) =>
      apiFetch<UserProfile>('users/me', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setProfileErr(null);
      setProfileMsg('Perfil atualizado com sucesso.');
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
    },
    onError: (err) => {
      setProfileMsg(null);
      setProfileErr(err instanceof ApiClientError ? err.message : 'Erro ao atualizar perfil.');
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      apiFetch<void>('users/me/password', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setPassErr(null);
      setPassMsg('Senha alterada com sucesso. Sessões anteriores foram revogadas.');
    },
    onError: (err) => {
      setPassMsg(null);
      setPassErr(err instanceof ApiClientError ? err.message : 'Erro ao alterar senha.');
    },
  });

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    updateProfileMutation.mutate({ fullName: fullName.trim(), preferredCurrency, timezone });
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Perfil e Preferências"
        description="Gerencie seus dados pessoais, moeda preferida e segurança da conta."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-base font-semibold text-slate-900">Dados do perfil</h2>
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            {profileErr ? <ErrorAlert message={profileErr} /> : null}
            {profileMsg ? (
              <p
                role="status"
                className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
              >
                {profileMsg}
              </p>
            ) : null}
            <FormInput
              label="E-mail"
              value={userQuery.data?.email ?? ''}
              disabled
              className="bg-slate-100 text-slate-500"
            />
            <FormInput
              label="Nome completo"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect
                label="Moeda padrão"
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value)}
              >
                <option value="BRL">BRL (Real)</option>
                <option value="USD">USD (Dólar)</option>
                <option value="EUR">EUR (Euro)</option>
              </FormSelect>
              <FormInput
                label="Fuso horário"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={updateProfileMutation.isPending}>
              {updateProfileMutation.isPending ? 'Salvando...' : 'Salvar perfil'}
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-4 text-base font-semibold text-slate-900">Alterar senha</h2>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {passErr ? <ErrorAlert message={passErr} /> : null}
            {passMsg ? (
              <p
                role="status"
                className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
              >
                {passMsg}
              </p>
            ) : null}
            <FormInput
              label="Senha atual"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <FormInput
              label="Nova senha"
              type="password"
              autoComplete="new-password"
              hint="Mín. 8 caracteres com letra maiúscula, minúscula e número."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="secondary" disabled={changePasswordMutation.isPending}>
              {changePasswordMutation.isPending ? 'Alterando...' : 'Atualizar senha'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
