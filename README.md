# Enquetes em tempo real

API REST para criar enquetes de múltipla escolha, registrar votos e transmitir o placar por Server-Sent Events (SSE). O PostgreSQL mantém os contadores e impede que uma tentativa repetida registre o mesmo voto duas vezes.

[Swagger UI](http://127.0.0.1:3333/docs/) · [OpenAPI](http://127.0.0.1:3333/docs/json) · [Bruno](bruno) · [Postman](postman/enquetes-api.postman_collection.json) · [Exemplos HTTP](request.http) · [Suítes de testes](TESTES.md)

![Captura do Swagger da API de Enquetes](image.png)

## Execução local

Use Node.js 24, npm e Docker Compose v2. Execute os comandos na raiz do projeto, em PowerShell. A API roda no host e o PostgreSQL 18 roda em contêiner.

### Primeira execução

```powershell
npm ci
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
}
docker compose up -d --wait banco
npm run db:migrate
npm run dev
```

Em outro terminal, verifique o processo e a conexão com o banco.

```powershell
Invoke-RestMethod http://127.0.0.1:3333/health
Invoke-RestMethod http://127.0.0.1:3333/ready
```

`/health` retorna `200 ok`. `/ready` executa `SELECT 1` e retorna `200 ready` ou `503 unavailable`. Para inspecionar as tabelas, execute `docker compose exec banco psql -U enquete -d enquete_api -c "\dt"`.

### Rotina de desenvolvimento

```powershell
docker compose up -d --wait banco
npm run db:migrate
npm run dev
```

O Node reinicia a API ao salvar alterações. Use `Ctrl+C` para encerrar o processo e `docker compose down` para remover os contêineres. O volume `dados` mantém o banco de desenvolvimento. A opção `-v` também remove esse volume.

| Serviço                       | Endereço local                    | Configuração                          |
| ----------------------------- | --------------------------------- | ------------------------------------- |
| API Fastify 5                 | `127.0.0.1:3333`                  | `HOST`, `PORT` e `NODE_ENV` em `.env` |
| PostgreSQL de desenvolvimento | `127.0.0.1:5433/enquete_api`      | `DATABASE_URL` em `.env`              |
| PostgreSQL de testes          | `127.0.0.1:5434/enquete_api_test` | `TEST_DATABASE_URL` em `.env.test`    |

## Coleções de API

Com a API em execução, abra a pasta [bruno/](bruno) no Bruno e selecione **Local**, ou importe [enquetes-api.postman_collection.json](postman/enquetes-api.postman_collection.json) no Postman. Execute a coleção completa em ordem, com uma iteração.

Os 15 testes HTTP criam uma enquete, verificam os filtros, abrem a votação, exercitam a idempotência e excluem a enquete criada. O Bruno inclui uma requisição SSE para acompanhamento manual. Consulte o [guia de execução](TESTES.md#coleções-http) para reproduzir o fluxo pela linha de comando.

## Testar pelo Swagger

Abra o [Swagger UI](http://127.0.0.1:3333/docs/) e use **Try it out** e **Execute** nas operações abaixo. Os UUIDs nos exemplos são ilustrativos.

1. Em **Enquetes**, execute `POST /polls` com o exemplo de criação. Copie o `id` retornado.
2. Em **Opções**, informe esse `id` para acrescentar alternativas antes da abertura.
3. Em **Enquetes**, execute `PATCH /polls/{id}` com o exemplo para abrir a votação. Copie o `id` de uma opção da resposta.
4. Em **Votação**, use o ID da enquete no caminho e o da opção em `optionId`. Informe `Idempotency-Key` e vote. Repita a chamada para verificar o conflito 409.
5. Consulte `GET /polls/{id}` para conferir o placar. Para o fluxo contínuo em **Tempo real**, use o comando `curl.exe` abaixo.

## Contrato HTTP

| Método | Rota                 | Operação                                     | Sucesso |
| ------ | -------------------- | -------------------------------------------- | ------- |
| POST   | `/polls`             | Criar enquete e opções                       | 201     |
| GET    | `/polls`             | Listar ou filtrar por `?status=STARTED`      | 200     |
| GET    | `/polls/:id`         | Consultar pergunta, período, estado e placar | 200     |
| PATCH  | `/polls/:id`         | Alterar campos ou substituir todas as opções | 200     |
| POST   | `/polls/:id/options` | Adicionar um lote de opções                  | 201     |
| POST   | `/polls/:id/votes`   | Votar com o cabeçalho `Idempotency-Key`      | 200     |
| GET    | `/polls/:id/events`  | Assinar o placar em `text/event-stream`      | 200     |
| DELETE | `/polls/:id`         | Excluir enquete e opções em cascata          | 204     |

### Criar uma enquete e votar

Envie o corpo abaixo para `POST /polls` com `Content-Type: application/json`. A resposta contém o `id` da enquete e o `id` de cada opção.

```json
{
  "question": "Qual linguagem você usa mais?",
  "startDate": "2020-01-01T00:00:00Z",
  "endDate": "2099-01-01T00:00:00Z",
  "options": ["TypeScript", "Go", "Python"]
}
```

Use os identificadores retornados na requisição de voto. O arquivo [request.http](request.http) encadeia essas chamadas no REST Client.

```http
POST /polls/{id}/votes
Content-Type: application/json
Idempotency-Key: 90bb5979-d390-46b8-ac4e-6414c5e14b25

{"optionId":"d097e1ee-254d-4191-9c91-297cd99b22af"}
```

A resposta inclui `pollId`, `optionId` e o contador atualizado `votes`. Para acompanhar a votação, substitua `{id}` e mantenha o terminal aberto.

```powershell
curl.exe -N "http://127.0.0.1:3333/polls/{id}/events"
```

Cada evento `poll.updated` contém `pollId`, `totalVotes` e `options`. A conexão recebe o placar inicial e as alterações confirmadas. A exclusão da enquete encerra o canal.

### Regras e limites

A pergunta e os textos das opções devem ter conteúdo. A criação exige pelo menos três opções. A API aceita lotes adicionais sem limite de negócio por enquete, respeitando 1 MiB por requisição. As datas usam ISO 8601 com fuso e são retornadas em UTC. O término deve ser posterior ao início.

| Estado calculado | Condição                  | Operações de escrita                |
| ---------------- | ------------------------- | ----------------------------------- |
| `NOT_STARTED`    | Antes do início           | Editar, adicionar opções ou excluir |
| `STARTED`        | Período aberto, sem votos | Votar ou excluir                    |
| `IN_PROGRESS`    | Período aberto, com votos | Votar ou excluir                    |
| `FINISHED`       | A partir do término       | Excluir                             |

A votação inclui o instante inicial e exclui o final. Uma enquete pode nascer aberta. O `PATCH` exige ao menos um campo e verifica o início original antes de alterar as datas.

### Idempotência

Gere uma chave por intenção de voto e reutilize-a após falhas de rede. A chave aceita de 1 a 255 caracteres ASCII visíveis, sem espaços. Seu escopo é a enquete.

| Situação                                  | HTTP | Efeito                              |
| ----------------------------------------- | ---- | ----------------------------------- |
| Primeira tentativa válida                 | 200  | Incrementa a opção uma vez          |
| Cabeçalho ou corpo inválido               | 400  | Rejeita a entrada                   |
| Enquete ausente ou opção de outra enquete | 404  | Desfaz a reserva                    |
| Fora do período                           | 409  | Desfaz a reserva                    |
| Mesma chave e opção já confirmadas        | 409  | `IDEMPOTENCY_KEY_ALREADY_PROCESSED` |
| Mesma chave confirmada e outra opção      | 422  | `IDEMPOTENCY_KEY_MISMATCH`          |

As chaves persistem sem expiração. Repetições não reproduzem a resposta original. A API não autentica eleitores nem limita votos por pessoa. As operações administrativas também são públicas.

## Arquitetura

O Fastify valida contratos Zod e publica o OpenAPI. Os módulos em [src/polls](src/polls) concentram regras, consultas, votação e SSE. O Drizzle executa as operações transacionais no PostgreSQL.

Cada operação em [src/polls/routes](src/polls/routes) tem um teste ao lado, como `vote.ts` e `vote.test.ts`. As [factories](src/tests/factories) preparam os dados sem depender de outras rotas.

```mermaid
flowchart TD
    A[Requisição de voto] --> B[Fastify e Zod]
    B --> C[Reservar chave na transação]
    C -->|Conflito| D[Comparar SHA-256 do corpo normalizado]
    D --> E[Responder 409 ou 422]
    C -->|Nova chave| F[Bloquear a enquete e validar o período]
    F --> G[Incrementar a opção da enquete em SQL]
    F -->|Falha| H[Rollback da reserva e do voto]
    G -->|Falha| H
    G --> I[Commit]
    I --> J[Resposta HTTP 200]
    I --> K[Atualizar assinantes SSE]
```

A chave composta coordena tentativas concorrentes com `ON CONFLICT DO NOTHING`. O bloqueio `FOR UPDATE` serializa gravações na mesma enquete. Os avisos SSE ficam em memória em uma única instância. Ao reconectar, o cliente recebe o placar atual do banco.

```mermaid
erDiagram
    POLLS ||--|{ OPTIONS : possui
    POLLS {
        uuid id PK
        varchar question
        timestamptz start_date
        timestamptz end_date
    }
    OPTIONS {
        uuid id PK
        uuid poll_id FK
        varchar text
        integer votes
    }
    IDEMPOTENCY_KEYS {
        varchar scope PK
        varchar key PK
        varchar request_hash
        timestamptz created_at
    }
```

## Manutenção

| Comando                                 | Uso                                                               |
| --------------------------------------- | ----------------------------------------------------------------- |
| `npm run db:generate`                   | Gerar SQL após alterar [schema.ts](src/shared/database/schema.ts) |
| `npm run db:migrate`                    | Aplicar as migrações revisadas de [drizzle/](drizzle)             |
| `npm run db:studio`                     | Inspecionar o banco pelo Drizzle Studio                           |
| `npm run format`                        | Corrigir chaves, espaçamento e indentação com ESLint e Prettier   |
| `npm run format:check` e `npm run lint` | Verificar estilo e regras estáticas                               |
| `npm run typecheck` e `npm run build`   | Validar TypeScript e compilar em `dist/`                          |
| `npm start`                             | Executar a versão compilada                                       |
| `npm test`                              | Rodar a suíte sem banco                                           |
| `npm run test:all`                      | Executar as suítes locais com PostgreSQL e cobertura              |

Consulte o [guia de testes](TESTES.md) para preparar o banco isolado, selecionar cenários e reproduzir o CI. Em produção, configure `NODE_ENV=production`, `HOST`, `PORT` e `DATABASE_URL`. Os logs usam JSON em produção e `pino-pretty` em desenvolvimento.

Adaptação do desafio de [Leandro Lopes](https://github.com/d3vlopes). Esta versão usa Fastify, Drizzle e Vitest para injeção HTTP, controle explícito das transações e testes TypeScript, respectivamente. O enunciado original especifica Express, Prisma e Jest.
