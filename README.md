# FinTrack AI

Plataforma SaaS de gestão financeira pessoal inteligente. Projeto Full Stack TypeScript com arquitetura de **Monólito Modular**, preparado para evolução incremental e integração consultiva com Inteligência Artificial.

## Status Atual do Projeto

- **Fase 0 — Fundação do Monorepo:** ✅ Concluída (`pnpm Workspaces`, `Turborepo`, `apps/web`, `apps/api`, `apps/worker`, Docker Compose, GitHub Actions CI e Dependabot).
- **Fase 1 — Infraestrutura e Backend Inicial:** ✅ Concluída (`@fintrack/database` com Prisma ORM, `@fintrack/contracts` com Zod v4, Swagger/OpenAPI em `/api/docs`, logs estruturados com Pino, filtro global de exceções RFC 7807 e Readiness Health Check real com PostgreSQL + Redis).
- **Fase 2 — Núcleo Financeiro (Backend):** ✅ Concluída (Contas Financeiras, Categorias por usuário com padrões automáticos, Transações com regime `SETTLED`/`PENDING`, resumo do período, cálculo determinístico de saldos em centavos, isolamento multi-tenant via JWT, trilha de auditoria `AuditEvent` e suíte de testes unitários + E2E com Vitest).

## Stack Tecnológica

- **Runtime & Monorepo:** Node.js 22 LTS+, pnpm 10+, Turborepo
- **Frontend (`apps/web`):** Next.js (App Router), React 19, TypeScript
- **Backend (`apps/api`):** NestJS 11, Fastify Adapter, Swagger/OpenAPI 3.0, Pino (`nestjs-pino`)
- **Persistência & Cache (`packages/database`):** PostgreSQL 17, Prisma ORM 6, Redis 7 (`ioredis`)
- **Contratos & Validação (`packages/contracts`):** Zod 4
- **Testes:** Vitest 4 + SWC (`@swc/core` / `unplugin-swc`) + Fastify `app.inject()`
- **Qualidade & CI/CD:** ESLint, Prettier, GitHub Actions, Dependabot

## Pré-requisitos

- Node.js 22 LTS ou superior
- pnpm 10 ou superior
- Docker Engine / Docker Desktop com Docker Compose

Ative o pnpm via Corepack, caso disponível:

```bash
corepack enable
corepack prepare pnpm@10.22.0 --activate
```

## Configuração Local

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm --filter @fintrack/database db:migrate
```

> **Atenção:** Defina `JWT_SECRET` no seu `.env` local (mínimo de 16 caracteres) antes de autenticar requisições na API.

## Executar Aplicações

Em terminais separados (ou via `pnpm dev`):

```bash
pnpm --filter @fintrack/web dev
pnpm --filter @fintrack/api dev
pnpm --filter @fintrack/worker dev
```

- **Web:** http://localhost:3000
- **API Base:** http://localhost:3001/api/v1
- **Swagger UI (OpenAPI):** http://localhost:3001/api/docs
- **Health Check (Readiness):** http://localhost:3001/api/v1/health
- **PostgreSQL:** `localhost:5432`
- **Redis:** `localhost:6379`

## Endpoints Implementados (`apps/api`)

### Monitoramento (Público)

- `GET /api/v1/health` — Readiness check real executando `SELECT 1` no PostgreSQL e `PING` no Redis em paralelo (`200 OK` se saudáveis, `503 Service Unavailable` se alguma dependência cair).

### Núcleo Financeiro (Autenticado via `Authorization: Bearer <jwt>`)

Todas as rotas abaixo exigem token JWT válido (HS256) e isolam estritamente os dados por `userId` extraído do token:

- **Contas Financeiras (`/api/v1/accounts`)**
  - `GET /api/v1/accounts` — Lista contas ativas com `balanceCents` calculado dinamicamente (`initialBalanceCents + INCOME SETTLED - EXPENSE SETTLED`).
  - `GET /api/v1/accounts/:id` — Detalha uma conta ativa com saldo calculado (`404` se inexistente, arquivada ou de outro usuário).
  - `POST /api/v1/accounts` — Cria conta financeira (`CHECKING`, `SAVINGS`, `CASH`, `OTHER`).
  - `PATCH /api/v1/accounts/:id` — Atualiza conta financeira.
  - `DELETE /api/v1/accounts/:id` — Arquiva conta via `archivedAt` (`204 No Content`).
- **Categorias (`/api/v1/categories`)**
  - `GET /api/v1/categories?type=INCOME|EXPENSE` — Provisiona automaticamente 13 categorias padrão no primeiro acesso do usuário e retorna categorias ativas.
  - `POST /api/v1/categories` — Cria categoria (`409 Conflict` em duplicidade de `name + type`).
  - `PATCH /api/v1/categories/:id` — Atualiza nome, cor ou ícone (sem alterar `type`).
  - `DELETE /api/v1/categories/:id` — Arquiva categoria via `archivedAt` (`204 No Content`).
- **Transações e Resumo (`/api/v1/transactions`)**
  - `GET /api/v1/transactions/summary` — Resumo financeiro do período separando `settled` (`incomeCents`, `expenseCents`, `resultCents`) e `pending` (`incomeCents`, `expenseCents`).
  - `GET /api/v1/transactions` — Listagem paginada com filtros (`from`, `to`, `accountId`, `categoryId`, `type`, `status`, `page`, `pageSize`).
  - `GET /api/v1/transactions/:id` — Detalha transação ativa do usuário.
  - `POST /api/v1/transactions` — Cria receita ou despesa validando posse/estado de conta e categoria e compatibilidade entre `category.type` e `transaction.type`.
  - `PATCH /api/v1/transactions/:id` — Atualiza transação revalidando referências e tipos.
  - `DELETE /api/v1/transactions/:id` — Soft delete via `deletedAt` (`204 No Content`).

## Regras de Engenharia e Domínio

- **Precisão Monetária:** Valores financeiros são sempre armazenados e trafegados como inteiros em centavos (`Int`, até `999_999_999` centavos por operação) — nunca ponto flutuante.
- **Datas Financeiras:** Datas de lançamento (`occurredOn`) usam `YYYY-MM-DD` (`@db.Date` em UTC), separadas de `createdAt`.
- **Preservação de Histórico:** Contas e categorias usam arquivamento (`archivedAt`); transações usam soft delete (`deletedAt`).
- **Auditoria:** Operações de escrita são gravadas em `AuditEvent` sem armazenar descrições pessoais sensíveis no `metadata`.
- **IA Consultiva:** Recursos futuros de IA serão estritamente consultivos, sem execução autônoma de movimentações financeiras.

## Testes e Verificações

```bash
# Qualidade de código e build
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm audit

# Testes unitários (apps/api)
pnpm --filter @fintrack/api test

# Testes E2E contra PostgreSQL real (requer Docker ativo e migration aplicada)
pnpm --filter @fintrack/api test:e2e
```

## Banco de Dados (`@fintrack/database`)

```bash
pnpm --filter @fintrack/database db:generate   # Gera o Prisma Client
pnpm --filter @fintrack/database db:migrate    # Aplica migrations em desenvolvimento
pnpm --filter @fintrack/database db:seed       # Executa script de seed
```

## Infraestrutura Local

```bash
pnpm infra:up
pnpm infra:logs
pnpm infra:down
```

Os dados locais ficam em volumes Docker nomeados. Para apagar também os dados persistidos, use `docker compose down -v` (operação destrutiva).

## Estrutura do Monorepo

```text
apps/
  web/               Next.js frontend (App Router)
  api/               NestJS HTTP API (Fastify, Swagger, Pino, Vitest)
  worker/            Worker Node.js para jobs assíncronos
packages/
  database/          Prisma ORM schema, migrations, seed e client compartilhado
  contracts/         Schemas Zod e tipos compartilhados (API-First)
docs/
  adr/               Architecture Decision Records (0001–0004)
  architecture/      Solution Blueprint v1.0 e visão arquitetural
infrastructure/      Recursos Docker e futuros módulos Cloud/Terraform/Monitoring
.github/
  workflows/ci.yml   Pipeline de CI (format, lint, typecheck, build e smoke test)
  dependabot.yml     Atualizações semanais agrupadas de dependências
```

## CI/CD

O repositório possui integração contínua via **GitHub Actions** em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) disparado em pushes e pull requests na branch `main`:

- **Lint, Typecheck & Format:** Prettier (`format:check`), ESLint (`lint`) e TypeScript (`typecheck`).
- **Build:** Compilação de todos os apps e pacotes com Turborepo (`build`).
- **Smoke Test de Infraestrutura:** Validação de inicialização e healthcheck dos contêineres Docker (PostgreSQL 17 e Redis 7).

## Segurança

- O `.env` é local e ignorado pelo Git; nunca versione segredos ou credenciais reais.
- As credenciais padrão de `.env.example` e `docker-compose.yml` são exclusivamente para desenvolvimento local.
- Respostas de erro seguem formato estruturado (RFC 7807) sem vazamento de stack traces ou detalhes internos.

## Arquitetura e Documentação

- [Solution Blueprint v1.0](docs/architecture/solution-blueprint.md)
- [Architecture Decision Records (`docs/adr/`)](docs/adr/)
- [Diretrizes de Agentes (`AGENTS.md`)](AGENTS.md)
