# Enquetes em tempo real

API para criar perguntas de múltipla escolha, acompanhar o placar ao vivo e repetir uma requisição de voto após uma falha de rede sem somar o mesmo voto duas vezes.

Esta é uma adaptação para portfólio do desafio de [Leandro Lopes](https://github.com/d3vlopes). O enunciado pede Express, Prisma e Jest. Esta versão usa Fastify para validar rotas e testá-las com `inject`, Drizzle para explicitar transações e SQL e Vitest para executar testes TypeScript. Node.js 24, TypeScript, PostgreSQL 18, Docker, Zod e Swagger completam a aplicação.

## Contrato do desafio

| Método | Rota                 | Resultado                                             |
| ------ | -------------------- | ----------------------------------------------------- |
| POST   | `/polls`             | 201 com a enquete e suas opções                       |
| GET    | `/polls`             | 200 com todas as enquetes ou filtro `?status=STARTED` |
| GET    | `/polls/:id`         | 200 com opções e contadores                           |
| PATCH  | `/polls/:id`         | 200 com a edição parcial                              |
| POST   | `/polls/:id/options` | 201 após adicionar um lote                            |
| DELETE | `/polls/:id`         | 204 em qualquer estado, com exclusão das opções       |
| POST   | `/polls/:id/votes`   | 200 com `pollId`, `optionId` e `votes`                |
| GET    | `/polls/:id/events`  | 200 com placar inicial e atualizações SSE             |

A pergunta e os textos das opções devem ter conteúdo. São necessárias três opções ou mais. Não há teto de opções por enquete. Envie lotes dentro do limite HTTP de 1 MiB. Informe início e término em ISO 8601 com fuso. A API responde em UTC. O término deve ser posterior ao início.

| Estado calculado | Condição            | Operações                                          |
| ---------------- | ------------------- | -------------------------------------------------- |
| NOT_STARTED      | Antes do início     | Editar pergunta, datas ou opções e adicionar lotes |
| STARTED          | Aberta sem votos    | Votar                                              |
| IN_PROGRESS      | Aberta com votos    | Votar                                              |
| FINISHED         | A partir do término | Consultar ou excluir                               |

É possível criar uma enquete já aberta. O primeiro voto diferencia os dois estados ativos. O status é calculado na consulta para evitar que uma coluna fique desatualizada. A edição verifica o início original antes de aplicar mudanças. Um PATCH com opções substitui todo o conjunto.

## Modelo de dados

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

## Caminho de um voto

```mermaid
flowchart TD
    A[Cliente] --> B[Fastify e Zod]
    B --> C[Reservar chave no PostgreSQL]
    C -->|Já usada| D[Comparar hash e responder 409 ou 422]
    C -->|Nova| E[Bloquear enquete e verificar período e opção]
    E -->|Falha| F[Desfazer voto e reserva]
    E -->|Válida| G[Incrementar contador em SQL]
    G --> H[Confirmar transação]
    H --> I[Resposta HTTP 200]
    H --> J[Atualizar assinantes SSE da enquete]
```

O cliente envia `Idempotency-Key` a cada voto e conserva a chave ao tentar novamente. O escopo é a enquete. A chave composta arbitra reservas concorrentes com `ON CONFLICT DO NOTHING`. O hash SHA-256 identifica o corpo validado. A mesma intenção confirmada retorna 409. Outra opção com a mesma chave retorna 422. Uma operação rejeitada libera a reserva. Dados inválidos retornam 400, recursos ausentes retornam 404 e conflitos de período retornam 409.

**Limites.** As chaves persistem sem expiração e sem reprodução da resposta original. Chaves distintas permitem vários votos por pessoa. Não há autenticação nem autorização administrativa. Restrinja o acesso antes de expor a API. Os avisos SSE vivem em uma instância e podem se perder após o commit. Ao reconectar, o cliente recebe o placar atual do banco.

## Ambiente local

O Docker executa os bancos de dados. A API roda no computador pelo npm. Execute os comandos **um por vez**, no PowerShell, na pasta que contém `package.json` e `compose.yaml`. Se um comando falhar, resolva o erro antes de continuar.

## Primeira execução

### 1. Confira os pré-requisitos

Instale o Node.js 24 com npm e inicie o Docker Desktop ou o Docker Engine com Compose v2.

```powershell
node --version
npm --version
docker compose version
docker info
```

O primeiro comando deve mostrar `v24.x.x`. Se `docker info` falhar ao conectar ao servidor, aguarde o Docker iniciar e repita o comando.

### 2. Prepare os arquivos de ambiente

Os comandos abaixo preservam os arquivos que já existem.

```powershell
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
}
if (-not (Test-Path .env.test)) {
  Copy-Item .env.test.example .env.test
}
```

| Uso             | Arquivo     | Variável            | Banco local        | Porta |
| --------------- | ----------- | ------------------- | ------------------ | ----- |
| Desenvolvimento | `.env`      | `DATABASE_URL`      | `enquete_api`      | 5433  |
| Testes          | `.env.test` | `TEST_DATABASE_URL` | `enquete_api_test` | 5434  |

Mantenha `NODE_ENV=development` em `.env` e `NODE_ENV=test` em `.env.test`. As credenciais dos exemplos são apenas para uso local. Nunca envie esses dois arquivos de ambiente ao Git.

### 3. Instale as dependências

```powershell
npm ci
```

Esse comando instala as versões registradas em `package-lock.json`. Repita quando o arquivo mudar.

### 4. Crie e inicie o banco de desenvolvimento

```powershell
docker compose up -d --wait banco
docker compose ps
```

Na primeira inicialização com o volume vazio, o PostgreSQL cria o banco `enquete_api`. Confira se o serviço `banco` aparece como `healthy`. Se houver erro, consulte `docker compose logs banco`.

### 5. Crie as tabelas aplicando as migrações

```powershell
npm run db:migrate
```

O Drizzle aplica as migrações pendentes da pasta `drizzle/`. As migrações já incluídas criam `idempotency_keys`, `polls` e `options`. **Pule o comando `db:generate` na primeira instalação.** Ele serve para registrar alterações futuras no esquema.

Para conferir as tabelas pelo terminal, execute o comando abaixo.

```powershell
docker compose exec banco psql -U enquete -d enquete_api -c "\dt"
```

### 6. Inicie a API

```powershell
npm run dev
```

Deixe este terminal aberto. O Node executa o TypeScript e reinicia o servidor quando você salva alterações.

Com `NODE_ENV=development`, o Fastify usa `pino-pretty` para mostrar horário local, nível e identificador da requisição. Use esse identificador para relacionar a rota ao status HTTP e ao tempo de resposta. Em produção, os logs continuam em JSON.

### 7. Verifique a API em um segundo terminal

```powershell
Invoke-RestMethod http://127.0.0.1:3333/health
Invoke-RestMethod http://127.0.0.1:3333/ready
```

Espere `ok` em `/health` e `ready` em `/ready`. Se apenas a segunda rota retornar HTTP 503, confira `docker compose ps` e a conexão em `.env`. Essa rota executa `SELECT 1`, então ela confirma a conexão, mas não verifica as tabelas.

Abra o [Swagger UI](http://127.0.0.1:3333/docs/) para testar as rotas ou consulte o [OpenAPI em JSON](http://127.0.0.1:3333/docs/json).

## Experimente a votação

Com a API em execução, abra [request.http](request.http) no REST Client ou use o PowerShell. O exemplo cria uma enquete aberta por uma hora.

```powershell
$api = 'http://127.0.0.1:3333'
$body = @{
  question = 'Qual linguagem você usa mais?'
  options = @('TypeScript', 'Go', 'Python')
  startDate = (Get-Date).ToUniversalTime().AddMinutes(-1).ToString('o')
  endDate = (Get-Date).ToUniversalTime().AddHours(1).ToString('o')
} | ConvertTo-Json
$poll = Invoke-RestMethod -Method Post -Uri "$api/polls" -ContentType 'application/json; charset=utf-8' -Body $body
$poll.options
"$api/polls/$($poll.id)/events"
```

Em outro terminal, execute `curl.exe -N` seguido da URL de eventos exibida. O evento `poll.updated` inclui `pollId`, `totalVotes` e as opções com seus votos. Mantenha o canal aberto e vote no primeiro terminal.

```powershell
$headers = @{ 'Idempotency-Key' = [guid]::NewGuid().ToString() }
$vote = @{ optionId = $poll.options[0].id } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$api/polls/$($poll.id)/votes" -Headers $headers -ContentType 'application/json' -Body $vote
```

Repita apenas a última linha para conferir o 409 sem novo incremento. Para um novo voto, gere outra chave. A API aceita de 1 a 255 caracteres ASCII visíveis sem espaços. Use um UUID por intenção. Em caso de timeout, mantenha a chave original e consulte o placar.

## Como começar a trabalhar nos próximos dias

Com as dependências instaladas e o Docker ativo, execute na ordem indicada.

```powershell
docker compose up -d --wait banco
npm run db:migrate
npm run dev
```

Use o segundo terminal para os testes e demais comandos.

## Como alterar o banco de desenvolvimento

1. Edite `src/shared/database/schema.ts`.
2. Gere a migração a partir das alterações.

```powershell
npm run db:generate
```

3. Revise o SQL gerado em `drizzle/`, principalmente remoções de tabelas ou colunas.
4. Inicie o banco e aplique a migração revisada.

```powershell
docker compose up -d --wait banco
npm run db:migrate
```

5. Se quiser inspecionar os dados, abra o Drizzle Studio e acesse o endereço exibido no terminal. Encerre com `Ctrl+C`.

```powershell
npm run db:studio
```

6. Rode os testes abaixo e versione o esquema junto com o SQL e os metadados de `drizzle/`.

## Como rodar os testes

### Testes sem Docker

Execute a suíte uma vez. O Vitest usa o Fastify em memória e dispensa o servidor em execução.

```powershell
npm test
```

Para repetir os testes ao salvar alterações, use o modo contínuo. Saia com `Ctrl+C` antes de executar o próximo comando.

```powershell
npm run test:watch
```

Para gerar o relatório de cobertura da suíte sem banco, execute o comando abaixo.

```powershell
npm run test:coverage
```

### Teste de integração com PostgreSQL

Com `.env.test` configurado, execute o comando abaixo.

```powershell
docker compose up -d --wait testes
npm run test:db
```

A suíte verifica o banco e o usuário. Cada arquivo de persistência aplica as migrações em um schema exclusivo e o remove ao terminar. Os testes cobrem rotas, transações, concorrência com até 50 chamadas e SSE em uma porta temporária. Se a conexão na porta 5434 for recusada, confira `docker compose ps` e `docker compose logs testes`.

## Como validar antes de enviar alterações

Para corrigir automaticamente as chaves dos blocos, a indentação e as linhas em branco entre funções e métodos, execute o comando abaixo.

```powershell
npm run format
```

Revise as alterações e execute as verificações do CI na ordem indicada.

```powershell
npm run format:check
npm run lint
npm run typecheck
npm run build
docker compose up -d --wait testes
npm run test:all
npm run test:shuffle -- --sequence.seed=17 --maxWorkers=2
```

O comando `test:all` mede a cobertura das suítes com e sem banco. Para reproduzir outra ordem em série, use `npm run test:shuffle -- --sequence.seed=83 --maxWorkers=1`.

### Verificação após implantação

Execute `npm run test:smoke` somente para um destino autorizado. Defina no ambiente `SMOKE_API_URL` com a origem da API, `SMOKE_POLL_ID` com o UUID de uma enquete de controle encerrada e `SMOKE_READONLY_URL` com a conexão de um usuário restrito à leitura. Proteja essa credencial no gerenciador de segredos. A suíte verifica saúde, prontidão e igualdade das opções e votos entre HTTP e PostgreSQL em transação de leitura. Ela fica fora das demais suítes e não aplica migrações.

## Como executar a versão compilada

Encerre `npm run dev` com `Ctrl+C` para liberar a porta 3333. O build gera JavaScript em `dist/`.

```powershell
docker compose up -d --wait banco
npm run db:migrate
npm run build
npm start
```

Em produção, defina `NODE_ENV=production`, `HOST`, `PORT` e `DATABASE_URL` no ambiente.

## Como encerrar o ambiente local

Encerre a API com `Ctrl+C` e execute o comando abaixo.

```powershell
docker compose down
```

Os dados de desenvolvimento ficam no volume `dados`. O banco de testes usa memória temporária e perde os dados quando o contêiner para. Evite `docker compose down -v` se quiser preservar o banco de desenvolvimento.

## Se o PostgreSQL informar que o usuário não existe

Se aparecer `role "enquete" does not exist`, o volume pode ter sido inicializado com outro usuário. Alterar as variáveis do Compose não recria usuários em um banco existente. Confira os logs antes de prosseguir.

```powershell
docker compose logs banco
```

Se precisar dos dados antigos, preserve o volume e recupere as credenciais usadas na primeira inicialização. Para desenvolver com **um banco vazio e separado**, pare a API e execute esta sequência uma única vez na pasta original do projeto.

```powershell
docker compose stop banco
$env:COMPOSE_PROJECT_NAME = 'enquetes-api-local'
docker compose up -d --wait banco
npm run db:migrate
docker compose exec banco psql -U enquete -d enquete_api -c "\dt"
```

Confirme que aparecem `idempotency_keys`, `polls` e `options` antes de executar `npm run dev`. O novo projeto Compose usa outro volume e mantém o anterior intacto. Para continuar usando esse projeto em novos terminais, defina `COMPOSE_PROJECT_NAME=enquetes-api-local` no arquivo `.env`. Apenas um banco pode ocupar a porta 5433 por vez.

Para voltar ao projeto original, execute `docker compose down` no projeto novo, remova a linha `COMPOSE_PROJECT_NAME` do `.env` e abra um novo terminal. O banco original ainda exigirá as credenciais anteriores.
