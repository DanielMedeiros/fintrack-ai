# FinTrack AI

Plataforma SaaS de gestão financeira pessoal inteligente. Projeto Full Stack TypeScript com arquitetura de **Monólito Modular**, preparado para evolução incremental e integração consultiva com Inteligência Artificial.

## Status Atual do Projeto

- **Fase 0 — Fundação do Monorepo:** ✅ Concluída (`pnpm Workspaces`, `Turborepo`, `apps/web`, `apps/api`, `apps/worker`, Docker Compose, GitHub Actions CI e Dependabot).
- **Fase 1 — Infraestrutura e Backend Inicial:** ✅ Concluída (`@fintrack/database` com Prisma ORM, `@fintrack/contracts` com Zod v4, Swagger/OpenAPI em `/api/docs`, logs estruturados com Pino, filtro global de exceções RFC 7807 e Readiness Health Check real com PostgreSQL + Redis).
- **Fase 2 — Núcleo Financeiro (Backend):** ✅ Concluída (Contas Financeiras, Categorias por usuário com padrões automáticos, Transações `SETTLED`/`PENDING`, resumo do período, cálculo determinístico de saldos em centavos, isolamento multi-tenant via JWT, trilha de auditoria `AuditEvent` e suíte Vitest).
- **Parte 1 — Identidade & Autenticação:** ✅ Concluída (Cadastro com Argon2id, Login JWT, Refresh Token com rotação e detecção de reuso por `familyId`, Logout, Recuperação/Redefinição de senha anti-enumeração, Rate Limiting e perfil `/api/v1/users/me`).
- **Parte 2 — Core Financeiro (Avançado):** ✅ Concluída (Transferências pareadas entre contas com soft delete atômico, Orçamentos Mensais com status `OK`/`WARNING`/`EXCEEDED`, Metas Financeiras com aportes e conclusão automática, e Transações Recorrentes com materialização atômica).
- **Parte 3 — Frontend (`apps/web`):** ✅ Concluída (Next.js 16 App Router, Tailwind CSS 4, TanStack Query, React Hook Form + Zod, BFF seguro com cookies `HttpOnly` e renovação automática de refresh token, telas de Login, Cadastro, Esqueci/Redefinir senha, Dashboard, Contas + Transferências, Transações, Categorias, Orçamentos, Metas + Aportes, Recorrentes + Materialização, Relatórios + Exportação CSV e Perfil, além de testes Vitest + Testing Library).
- **Fase 5 — Planejamento e Relatórios:** ✅ Concluída (`ReportsModule` com relatório mensal/anual, comparação de períodos, próximos vencimentos e exportação CSV RFC 4180 com UTF-8 BOM e proteção contra CSV Formula Injection; UI em `/reports`, Dashboard analítico com evolução mensal/categorias/vencimentos, exportação CSV em `/transactions` e testes unitários + E2E).

## Stack Tecnológica

- **Runtime & Monorepo:** Node.js 22 LTS+, pnpm 10+, Turborepo
- **Frontend (`apps/web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Hook Form, Zod, Lucide Icons, Vitest + Testing Library
- **Backend (`apps/api`):** NestJS 11, Fastify Adapter, Swagger/OpenAPI 3.0, Pino (`nestjs-pino`), Argon2id (`argon2`)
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

### Identidade & Autenticação (`/api/v1/auth` e `/api/v1/users`)

- `POST /api/v1/auth/register` — Cadastra usuário com hash **Argon2id** e retorna `user` + par `accessToken`/`refreshToken` (`409 Conflict` em e-mail duplicado).
- `POST /api/v1/auth/login` — Autentica usuário com proteção de **Rate Limiting** (`429`) e mensagem genérica `401`.
- `POST /api/v1/auth/refresh` — Rotaciona o refresh token na mesma família (`familyId`) e revoga toda a família em caso de reutilização de token já revogado.
- `POST /api/v1/auth/logout` _(Autenticado)_ — Revoga a sessão atual (ou todas as sessões ativas do usuário).
- `POST /api/v1/auth/forgot-password` — Gera token opaco SHA-256 com TTL de 30 min e retorna resposta genérica anti-enumeração.
- `POST /api/v1/auth/reset-password` — Redefine senha com token de uso único e revoga todas as sessões ativas.
- `GET /api/v1/users/me` _(Autenticado)_ — Retorna perfil do usuário sem `passwordHash`.
- `PATCH /api/v1/users/me` _(Autenticado)_ — Atualiza `fullName`, `preferredCurrency` e `timezone`.
- `PATCH /api/v1/users/me/password` _(Autenticado)_ — Altera senha atual e revoga sessões anteriores.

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
- **Transações, Transferências e Resumo (`/api/v1/transactions`)**
  - `GET /api/v1/transactions/summary` — Resumo financeiro do período separando `settled` (`incomeCents`, `expenseCents`, `resultCents`) e `pending` (`incomeCents`, `expenseCents`), excluindo transferências internas.
  - `GET /api/v1/transactions` — Listagem paginada com filtros (`from`, `to`, `accountId`, `categoryId`, `type`, `status`, `page`, `pageSize`).
  - `GET /api/v1/transactions/:id` — Detalha transação ativa do usuário.
  - `POST /api/v1/transactions` — Cria receita ou despesa validando posse/estado de conta e categoria e compatibilidade entre `category.type` e `transaction.type`.
  - `POST /api/v1/transactions/transfers` — Realiza transferência atômica entre duas contas do usuário (`transferGroupId`), preservando saldo total invariante.
  - `PATCH /api/v1/transactions/:id` — Atualiza transação revalidando referências e tipos (bloqueia edição parcial de transferências).
  - `DELETE /api/v1/transactions/:id` — Soft delete via `deletedAt` (`204 No Content`), estornando ambas as pernas quando for transferência.
- **Orçamentos Mensais (`/api/v1/budgets`)**
  - `GET /api/v1/budgets?month=&year=` — Lista orçamentos do mês/ano com `spentCents`, `remainingCents`, `usagePercent` e `status` (`OK`, `WARNING`, `EXCEEDED`).
  - `POST /api/v1/budgets` — Cria orçamento mensal para categoria `EXPENSE` (`409` em duplicidade).
  - `PATCH /api/v1/budgets/:id` — Atualiza limite do orçamento.
  - `DELETE /api/v1/budgets/:id` — Remove orçamento (`204 No Content`).
- **Metas Financeiras (`/api/v1/goals`)**
  - `GET /api/v1/goals?status=` — Lista metas com `progressPercent` e `remainingCents`.
  - `GET /api/v1/goals/:id` — Detalha meta financeira do usuário.
  - `POST /api/v1/goals` — Cria meta financeira.
  - `PATCH /api/v1/goals/:id` — Atualiza dados ou status da meta.
  - `POST /api/v1/goals/:id/contribute` — Registra aporte em centavos e marca como `COMPLETED` ao atingir `targetAmountCents`.
  - `DELETE /api/v1/goals/:id` — Remove meta (`204 No Content`).
- **Transações Recorrentes (`/api/v1/recurring-transactions`)**
  - `GET /api/v1/recurring-transactions` — Lista recorrências ativas ordenadas por `nextRunDate`.
  - `POST /api/v1/recurring-transactions` — Cria regra recorrente (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`).
  - `PATCH /api/v1/recurring-transactions/:id` — Atualiza ou pausa/retoma recorrência.
  - `POST /api/v1/recurring-transactions/:id/materialize` — Gera lançamento em `Transaction`, avança `nextRunDate` preservando fim de mês/bissexto e desativa automaticamente ao ultrapassar `endDate`.
  - `DELETE /api/v1/recurring-transactions/:id` — Desativa recorrência (`204 No Content`).
- **Relatórios, Analytics e Exportação CSV (`/api/v1/reports`)**
  - `GET /api/v1/reports/monthly?month=&year=` — Relatório mensal com realizado/pendente, taxa de poupança, comparação vs mês anterior, distribuição por categoria e resumo de orçamentos.
  - `GET /api/v1/reports/annual?year=` — Relatório anual com evolução dos 12 meses, totais, médias mensais, melhor/pior mês e distribuição anual por categoria.
  - `GET /api/v1/reports/comparison?fromA=&toA=&fromB=&toB=` — Comparação entre dois períodos com deltas em centavos/percentual e comparativo por categoria.
  - `GET /api/v1/reports/upcoming?days=30` — Próximos vencimentos unificando transações `PENDING` (incluindo atrasadas) e recorrências ativas.
  - `GET /api/v1/reports/export/csv` — Exporta transações filtradas em CSV (RFC 4180, UTF-8 BOM, proteção contra CSV Formula Injection, limite de 10.000 linhas e auditoria `report.csv_exported`).

## Regras de Engenharia e Domínio

- **Precisão Monetária:** Valores financeiros são sempre armazenados e trafegados como inteiros em centavos (`Int`, até `999_999_999` centavos por operação) — nunca ponto flutuante.
- **Datas Financeiras:** Datas de lançamento (`occurredOn`, `deadline`, `startDate`, `endDate`, `nextRunDate`) usam `YYYY-MM-DD` (`@db.Date` em UTC), separadas de `createdAt`.
- **Preservação de Histórico:** Contas e categorias usam arquivamento (`archivedAt`); transações usam soft delete (`deletedAt`).
- **Auditoria:** Operações sensíveis e de escrita são gravadas em `AuditEvent` sem armazenar descrições pessoais sensíveis no `metadata`.
- **IA Consultiva:** Recursos futuros de IA serão estritamente consultivos, sem execução autônoma de movimentações financeiras.

## Testes e Verificações

```bash
# Qualidade de código e build
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm audit

# Testes unitários (apps/api e apps/web)
pnpm --filter @fintrack/api test
pnpm --filter @fintrack/web test

# Testes E2E contra PostgreSQL real (apps/api — auth, financial-core, advanced-financial-core e reports)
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
  api/               NestJS HTTP API (Fastify, Swagger, Pino, Argon2id, Vitest)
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
  dependabot.yml     Atualizações semanais agrupadas (minor/patch) de dependências
```

## CI/CD

O repositório possui integração contínua via **GitHub Actions** em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) disparado em pushes e pull requests na branch `main`:

- **Lint, Typecheck & Format:** Prettier (`format:check`), ESLint (`lint`) e TypeScript (`typecheck`).
- **Build:** Compilação de todos os apps e pacotes com Turborepo (`build`).
- **Smoke Test de Infraestrutura:** Validação de inicialização e healthcheck dos contêineres Docker (PostgreSQL 17 e Redis 7).

## Segurança

- O `.env` é local e ignorado pelo Git; nunca versione segredos ou credenciais reais.
- As credenciais padrão de `.env.example` e `docker-compose.yml` são exclusivamente para desenvolvimento local.
- Senhas são armazenadas com **Argon2id**, refresh tokens e tokens de reset com hash **SHA-256**, e respostas de erro seguem RFC 7807 sem vazamento de stack traces.

## Arquitetura e Documentação

- [Solution Blueprint v1.0](docs/architecture/solution-blueprint.md)
- [Architecture Decision Records (`docs/adr/`)](docs/adr/)
- [Diretrizes de Agentes (`AGENTS.md`)](AGENTS.md)
