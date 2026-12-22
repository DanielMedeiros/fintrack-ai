import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  clearAuthCookies,
  getApiBaseUrl,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
} from '@/lib/server-session';

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

const ALLOWED_PREFIXES = new Set([
  'users',
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'goals',
  'recurring-transactions',
  'reports',
  'health',
]);

async function forward(
  request: Request,
  pathSegments: string[],
  accessToken: string | undefined,
  bodyText: string | undefined,
): Promise<Response> {
  const url = new URL(request.url);
  const targetUrl = `${getApiBaseUrl()}/${pathSegments.join('/')}${url.search}`;

  const headers = new Headers();
  if (accessToken) {
    headers.set('authorization', `Bearer ${accessToken}`);
  }
  if (bodyText !== undefined && bodyText.length > 0) {
    headers.set('content-type', 'application/json');
  }

  return fetch(targetUrl, {
    method: request.method,
    headers,
    body: bodyText && bodyText.length > 0 ? bodyText : undefined,
    cache: 'no-store',
  });
}

async function handleProxy(request: Request, context: RouteContext): Promise<NextResponse> {
  const { path } = await context.params;
  const firstSegment = path[0];
  if (!firstSegment || !ALLOWED_PREFIXES.has(firstSegment)) {
    return NextResponse.json({ message: 'Rota não permitida' }, { status: 403 });
  }

  const cookieStore = await cookies();
  let accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const bodyText = hasBody ? await request.text() : undefined;

  let refreshedTokens: { accessToken: string; refreshToken: string; expiresIn: number } | undefined;

  try {
    let upstream = await forward(request, path, accessToken, bodyText);

    if (upstream.status === 401 && refreshToken) {
      const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });

      if (refreshRes.ok) {
        refreshedTokens = (await refreshRes.json()) as {
          accessToken: string;
          refreshToken: string;
          expiresIn: number;
        };
        accessToken = refreshedTokens.accessToken;
        upstream = await forward(request, path, accessToken, bodyText);
      } else {
        const unauthRes = NextResponse.json({ message: 'Sessão expirada' }, { status: 401 });
        clearAuthCookies(unauthRes);
        return unauthRes;
      }
    }

    if (upstream.status === 204) {
      const noContent = new NextResponse(null, { status: 204 });
      if (refreshedTokens) setAuthCookies(noContent, refreshedTokens);
      return noContent;
    }

    const contentType = upstream.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const bodyBuffer = await upstream.arrayBuffer();
      const rawResponse = new NextResponse(bodyBuffer, { status: upstream.status });
      for (const headerName of [
        'content-type',
        'content-disposition',
        'cache-control',
        'x-content-type-options',
      ]) {
        const value = upstream.headers.get(headerName);
        if (value) {
          rawResponse.headers.set(headerName, value);
        }
      }
      if (refreshedTokens) {
        setAuthCookies(rawResponse, refreshedTokens);
      }
      return rawResponse;
    }

    const payload = (await upstream.json().catch(() => null)) as unknown;
    const response = NextResponse.json(payload, { status: upstream.status });
    if (refreshedTokens) {
      setAuthCookies(response, refreshedTokens);
    }
    return response;
  } catch {
    return NextResponse.json(
      { message: 'API indisponível no momento. Verifique se o backend está em execução.' },
      { status: 502 },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
