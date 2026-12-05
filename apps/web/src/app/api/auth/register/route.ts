import { NextResponse } from 'next/server';
import { getApiBaseUrl, setAuthCookies } from '@/lib/server-session';

interface AuthApiPayload {
  user?: unknown;
  tokens?: { accessToken: string; refreshToken: string; expiresIn: number };
  message?: string | string[];
  error?: string;
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json()) as unknown;
    const upstream = await fetch(`${getApiBaseUrl()}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const data = (await upstream.json().catch(() => ({}))) as AuthApiPayload;

    if (!upstream.ok || !data.tokens) {
      return NextResponse.json(data, { status: upstream.status });
    }

    const response = NextResponse.json({ user: data.user }, { status: 201 });
    setAuthCookies(response, data.tokens);
    return response;
  } catch {
    return NextResponse.json(
      { message: 'Não foi possível conectar ao servidor da API.' },
      { status: 502 },
    );
  }
}
