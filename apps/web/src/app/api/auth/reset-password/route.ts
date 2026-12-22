import { NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/server-session';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json()) as unknown;
    const upstream = await fetch(`${getApiBaseUrl()}/auth/reset-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }

    const data = (await upstream.json().catch(() => ({}))) as unknown;
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { message: 'Não foi possível conectar ao servidor da API.' },
      { status: 502 },
    );
  }
}
