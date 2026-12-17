# Suítes de testes

[Voltar à API](README.md) · [Configuração sem banco](vitest.config.ts) · [Integração](vitest.db.config.ts) · [Smoke test](vitest.smoke.config.ts) · [CI](.github/workflows/ci.yml)

O Vitest executa **55 testes locais** em dez arquivos. O smoke test é independente e exige uma API em execução.

| Suíte                          | Testes | Dependência                 | Comando              |
| ------------------------------ | -----: | --------------------------- | -------------------- |
| Ambiente, HTTP, logs e regras  |     23 | Node.js 24                  | `npm test`           |
| Integração, concorrência e SSE |     32 | PostgreSQL de testes        | `npm run test:db`    |
| Cobertura local completa       |     55 | PostgreSQL de testes        | `npm run test:all`   |
| Verificação após implantação   |      1 | API e credencial de leitura | `npm run test:smoke` |

## Execução

Na raiz do projeto, execute `npm ci` na primeira instalação. Os exemplos usam PowerShell.

### Sem banco

```powershell
npm test
npm run test:coverage
npm run test:watch
```

`test:coverage` mede somente a suíte sem banco. `test:watch` acompanha alterações até `Ctrl+C`.

### Com PostgreSQL

```powershell
if (-not (Test-Path .env.test)) {
  Copy-Item .env.test.example .env.test
}
docker compose up -d --wait testes
npm run test:db
npm run test:all
```

A suíte usa `TEST_DATABASE_URL` em `.env.test` e valida o destino `127.0.0.1:5434/enquete_api_test` e o usuário `enquete_test`. Os testes de persistência criam um schema por arquivo, aplicam migrações, limpam as tabelas entre casos e removem o schema ao final. Os testes HTTP usam `app.inject()` ou uma porta temporária. Não é preciso iniciar a API nem migrar o banco de desenvolvimento.

### Ordem aleatória e filtros

```powershell
npm run test:shuffle -- --sequence.seed=17 --maxWorkers=2
npm run test:shuffle -- --sequence.seed=83 --maxWorkers=1
npm test -- src/env.test.ts -t "recusa porta"
npx vitest run --config vitest.db.config.ts src/polls/vote.db.test.ts -t "50 votos concorrentes"
```

A primeira execução reproduz a ordem do CI. A segunda executa os arquivos em série. O filtro `-t` usa o nome do teste. Para encerrar só o banco temporário, execute `docker compose stop testes`.

## Matriz de cenários

Cada ID identifica um teste do Vitest, incluindo cada entrada de `it.each`. Sufixos como `a` e `b` separam verificações do mesmo teste. **Positivo** indica uma operação válida ou uma garantia observada. **Negativo** indica uma rejeição ou falha esperada. Os resultados abaixo são critérios de aprovação.

### Ambiente

[src/env.test.ts](src/env.test.ts) · `npm test -- src/env.test.ts`

| ID    | Funcionalidade | Cenário                  | Tipo     | Descrição                           | Resultado esperado                  |
| ----- | -------------- | ------------------------ | -------- | ----------------------------------- | ----------------------------------- |
| ENV01 | Porta          | Padrão e substituição    | Positivo | Ler `PORT` ausente e depois `4000`  | Retorna 3333 e 4000                 |
| ENV02 | Porta          | Zero                     | Negativo | Informar `0`                        | Configuração rejeitada              |
| ENV03 | Porta          | Acima do limite          | Negativo | Informar `65536`                    | Configuração rejeitada              |
| ENV04 | Porta          | Texto                    | Negativo | Informar `abc`                      | Configuração rejeitada              |
| ENV05 | Porta          | Decimal                  | Negativo | Informar `1.2`                      | Configuração rejeitada              |
| ENV06 | Conexão        | URL vazia                | Negativo | Enviar string vazia                 | Configuração rejeitada              |
| ENV07 | Conexão        | Protocolo incorreto      | Negativo | Usar HTTPS                          | Configuração rejeitada              |
| ENV08 | Conexão        | Sem nome de banco        | Negativo | Usar `postgres://localhost`         | Configuração rejeitada              |
| ENV09 | Conexão        | URL malformada           | Negativo | Usar `invalid`                      | Configuração rejeitada              |
| ENV10 | Isolamento     | Duas URLs definidas      | Positivo | Selecionar conexão no modo de teste | Usa `TEST_DATABASE_URL`             |
| ENV11 | Isolamento     | Sem URL de teste         | Negativo | Omitir a variável específica        | Rejeita sem recorrer ao banco local |
| ENV12 | Isolamento     | Banco de desenvolvimento | Negativo | Reutilizar a URL de desenvolvimento | Destino bloqueado                   |
| ENV13 | Isolamento     | Porta errada             | Negativo | Trocar 5434 por 5433                | Destino bloqueado                   |
| ENV14 | Isolamento     | Banco errado             | Negativo | Remover o sufixo `_test`            | Destino bloqueado                   |
| ENV15 | Isolamento     | Parâmetro adicional      | Negativo | Anexar `?host=outro`                | Destino bloqueado                   |
| ENV16 | Isolamento     | Host externo             | Negativo | Trocar o IP por `example.org`       | Destino bloqueado                   |
| ENV17 | Ambiente       | Modo desconhecido        | Negativo | Definir `NODE_ENV=staging`          | Configuração rejeitada              |

### Saúde e contrato HTTP

[src/app.test.ts](src/app.test.ts) · `npm test -- src/app.test.ts`

| ID     | Funcionalidade | Cenário                | Tipo     | Descrição                                          | Resultado esperado                                                  |
| ------ | -------------- | ---------------------- | -------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| API01a | Saúde          | Banco indisponível     | Positivo | Consultar `/health`                                | 200 e `ok` sem consultar o banco                                    |
| API01b | Prontidão      | Falha de conexão       | Negativo | Consultar `/ready` com falha simulada              | 503 e `unavailable` sem detalhes internos                           |
| API02a | Prontidão      | Conexão disponível     | Positivo | Simular verificação bem-sucedida                   | 200 e `ready`                                                       |
| API02b | OpenAPI        | Contrato publicado     | Positivo | Consultar `/docs/json`                             | 200 com rotas, chave obrigatória e `text/event-stream`              |
| API03  | Swagger UI     | Agrupamento e formatos | Positivo | Conferir título, tags, identificadores e respostas | Dez operações em cinco grupos, SSE separado de JSON e 204 sem corpo |

### Logs

[src/development-logging.test.ts](src/development-logging.test.ts) · `npm test -- src/development-logging.test.ts`

| ID    | Funcionalidade | Cenário                  | Tipo     | Descrição                               | Resultado esperado                                        |
| ----- | -------------- | ------------------------ | -------- | --------------------------------------- | --------------------------------------------------------- |
| LOG01 | Resumo HTTP    | Respostas 200, 404 e 503 | Positivo | Acessar três URLs com token na consulta | Três registros nos níveis 30, 40 e 50 sem o valor privado |

### Limites temporais

[src/polls/rules.test.ts](src/polls/rules.test.ts) · `npm test -- src/polls/rules.test.ts`

| ID     | Funcionalidade | Cenário        | Tipo     | Descrição                                 | Resultado esperado |
| ------ | -------------- | -------------- | -------- | ----------------------------------------- | ------------------ |
| REG01a | Edição         | Antes de abrir | Positivo | Validar 1 ms antes do início              | Permite editar     |
| REG01b | Edição         | Abertura       | Negativo | Validar no início exato                   | Bloqueia edição    |
| REG02a | Votação        | Antecipada     | Negativo | Validar 1 ms antes do início              | Bloqueia voto      |
| REG02b | Votação        | Janela aberta  | Positivo | Validar no início e 1 ms antes do término | Aceita ambos       |
| REG02c | Votação        | Encerramento   | Negativo | Validar no término exato                  | Bloqueia voto      |

### Servidor HTTP

[src/server.db.test.ts](src/server.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/server.db.test.ts`

| ID    | Funcionalidade | Cenário          | Tipo     | Descrição                                  | Resultado esperado                 |
| ----- | -------------- | ---------------- | -------- | ------------------------------------------ | ---------------------------------- |
| SRV01 | Ciclo de vida  | Porta temporária | Positivo | Iniciar API, consultar `/ready` e encerrar | Retorna `ready` e deixa de escutar |

### Integridade do banco

[src/shared/database/schema.db.test.ts](src/shared/database/schema.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/shared/database/schema.db.test.ts`

| ID    | Funcionalidade | Cenário         | Tipo     | Descrição                                                 | Resultado esperado                         |
| ----- | -------------- | --------------- | -------- | --------------------------------------------------------- | ------------------------------------------ |
| DB01  | Migração       | Modelo aplicado | Positivo | Comparar nomes das restrições Drizzle com `pg_constraint` | Verificações e chaves declaradas presentes |
| DB02a | Contador       | Votos negativos | Negativo | Inserir opção com −1 voto                                 | SQLSTATE `23514`                           |
| DB02b | Exclusão       | Cascata         | Positivo | Excluir a enquete com opção vinculada                     | Nenhuma opção remanescente                 |
| DB02c | Referência     | Opção órfã      | Negativo | Usar o ID da enquete excluída                             | SQLSTATE `23503`                           |
| DB03a | Período        | Datas iguais    | Negativo | Inserir início igual ao fim                               | SQLSTATE `23514`                           |
| DB03b | Pergunta       | Apenas espaço   | Negativo | Inserir texto em branco                                   | SQLSTATE `23514`                           |
| DB03c | Pergunta       | Valor nulo      | Negativo | Inserir `NULL`                                            | SQLSTATE `23502`                           |
| DB03d | Reserva        | Chave duplicada | Negativo | Repetir escopo e chave                                    | SQLSTATE `23505`                           |

### Enquetes e opções

[src/polls/polls.db.test.ts](src/polls/polls.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/polls/polls.db.test.ts`

| ID     | Funcionalidade | Cenário                    | Tipo     | Descrição                                                           | Resultado esperado                                          |
| ------ | -------------- | -------------------------- | -------- | ------------------------------------------------------------------- | ----------------------------------------------------------- |
| ENQ01  | Criação        | Três opções                | Positivo | Criar e consultar pelo ID                                           | 201, `NOT_STARTED`, três opções zeradas e consulta idêntica |
| ENQ02  | Criação        | Cem opções                 | Positivo | Criar e consultar um lote grande                                    | 201, `NOT_STARTED`, cem opções zeradas e consulta idêntica  |
| ENQ03  | Pergunta       | Em branco                  | Negativo | Enviar só espaço                                                    | 400                                                         |
| ENQ04  | Pergunta       | Caractere nulo             | Negativo | Incluir `U+0000` no texto                                           | 400                                                         |
| ENQ05  | Pergunta       | Ausente                    | Negativo | Omitir `question`                                                   | 400                                                         |
| ENQ06  | Período        | Sem início                 | Negativo | Omitir `startDate`                                                  | 400                                                         |
| ENQ07  | Período        | Sem término                | Negativo | Omitir `endDate`                                                    | 400                                                         |
| ENQ08  | Período        | Duração zero               | Negativo | Igualar início e fim                                                | 400                                                         |
| ENQ09  | Período        | Datas invertidas           | Negativo | Antecipar o fim para antes do início                                | 400                                                         |
| ENQ10  | Opções         | Abaixo do mínimo           | Negativo | Enviar duas opções                                                  | 400                                                         |
| ENQ11  | Opções         | Texto vazio                | Negativo | Enviar terceira opção em branco                                     | 400                                                         |
| ENQ12  | Criação        | Contador manual            | Negativo | Incluir `votes`                                                     | 400                                                         |
| ENQ13  | Criação        | Estado manual              | Negativo | Incluir `status`                                                    | 400                                                         |
| ENQ14a | Listagem       | Base vazia                 | Positivo | Consultar sem registros                                             | Lista vazia                                                 |
| ENQ14b | Filtro         | Quatro estados             | Positivo | Preparar uma enquete por estado e filtrar cada valor                | Quatro no total e uma correspondente por filtro             |
| ENQ15a | Consulta       | UUID inválido              | Negativo | Consultar `/polls/abc`                                              | 400                                                         |
| ENQ15b | Filtro         | Estado inválido            | Negativo | Usar `status=abc`                                                   | 400                                                         |
| ENQ15c | Recursos       | Enquete ausente            | Negativo | Consultar, editar e adicionar opção ao ID inexistente               | 404 nas três operações                                      |
| ENQ16a | Edição         | Corpo inválido             | Negativo | Enviar corpo vazio, votos, estado, uma opção ou fim igual ao início | 400 em cada tentativa                                       |
| ENQ16b | Edição         | Fuso horário               | Positivo | Reagendar para 03h em UTC+3                                         | Retorna 00h UTC na mesma data                               |
| ENQ16c | Lote           | Opção em branco            | Negativo | Adicionar uma opção sem texto                                       | 400                                                         |
| ENQ16d | Edição         | Substituição               | Positivo | Alterar pergunta e conjunto de opções                               | Nova pergunta e opção D com ID e zero votos                 |
| ENQ16e | Lotes          | Inclusões sucessivas       | Positivo | Adicionar uma opção e depois duas                                   | 201 em ambos os lotes e seis opções na consulta             |
| ENQ16f | Exclusão       | Duas enquetes              | Positivo | Excluir a primeira e consultar a segunda                            | 204 e segunda enquete intacta                               |
| ENQ16g | Exclusão       | Repetição                  | Negativo | Excluir novamente o mesmo ID                                        | 404                                                         |
| ENQ17  | Edição         | Enquete encerrada          | Negativo | Tentar adiar o início e incluir opção                               | 409 nas duas operações                                      |
| ENQ18  | Edição         | Enquete aberta             | Negativo | Tentar adiar o início e incluir opção                               | 409 nas duas operações                                      |
| ENQ19  | Transação      | Falha na gravação de opção | Negativo | Forçar erro no banco durante criação e edição                       | 500 nas duas operações e somente a enquete original intacta |

### Votação e idempotência

[src/polls/vote.db.test.ts](src/polls/vote.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/polls/vote.db.test.ts`

| ID     | Funcionalidade | Cenário                | Tipo     | Descrição                                            | Resultado esperado                      |
| ------ | -------------- | ---------------------- | -------- | ---------------------------------------------------- | --------------------------------------- |
| VOT01  | Concorrência   | Uma chave              | Negativo | Enviar 50 tentativas iguais                          | 1 voto, 1 reserva e 49 conflitos        |
| VOT02  | Concorrência   | Cinco chaves           | Negativo | Distribuir 50 tentativas entre cinco chaves          | 5 votos, 5 reservas e 45 conflitos      |
| VOT03  | Concorrência   | Dez chaves             | Negativo | Distribuir 50 tentativas entre dez chaves            | 10 votos, 10 reservas e 40 conflitos    |
| VOT04  | Concorrência   | Cinquenta chaves       | Positivo | Enviar 50 votos distintos                            | 50 votos, 50 reservas e nenhum conflito |
| VOT05a | Escopo         | Enquete inexistente    | Negativo | Votar em ID desconhecido                             | 404                                     |
| VOT05b | Integridade    | Opção de outra enquete | Negativo | Usar opção alheia                                    | 404 e nenhuma reserva após as falhas    |
| VOT05c | Rollback       | Nova tentativa         | Positivo | Corrigir a opção e manter a chave                    | 200                                     |
| VOT05d | Normalização   | Repetição equivalente  | Negativo | Reenviar os UUIDs em maiúsculas                      | 409                                     |
| VOT05e | Idempotência   | Conteúdo divergente    | Negativo | Trocar a opção mantendo a chave                      | 422 e `IDEMPOTENCY_KEY_MISMATCH`        |
| VOT05f | Escopo         | Outra enquete          | Positivo | Reutilizar a chave com opção válida em outra enquete | 200                                     |
| VOT06a | Cabeçalho      | Chave inválida         | Negativo | Omitir, enviar espaço ou 256 caracteres              | 400 em cada caso                        |
| VOT06b | Período        | Votação fechada        | Negativo | Votar antes da abertura ou após o término            | 409 nos dois casos e nenhuma reserva    |

Em VOT01 a VOT04, a suíte também confere a sequência dos contadores retornados com HTTP 200, o estado `IN_PROGRESS` e o saldo zero das demais opções. Cada conflito deve retornar 409 com `IDEMPOTENCY_KEY_ALREADY_PROCESSED`.

### Exemplos do Swagger

[src/polls/swagger.db.test.ts](src/polls/swagger.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/polls/swagger.db.test.ts`

| ID     | Funcionalidade | Cenário          | Tipo     | Descrição                                        | Resultado esperado                             |
| ------ | -------------- | ---------------- | -------- | ------------------------------------------------ | ---------------------------------------------- |
| DOC01a | Exemplos       | Abertura         | Positivo | Usar os exemplos de criação, opções e edição     | 201 nas inclusões e estado STARTED após edição |
| DOC01b | Votação        | Chave de exemplo | Positivo | Usar a chave publicada e o ID real da opção      | 200                                            |
| DOC01c | Votação        | Reutilização     | Negativo | Repetir a chave com a mesma opção e depois outra | 409 e 422                                      |

### Placar em tempo real

[src/polls/events.db.test.ts](src/polls/events.db.test.ts) · `npx vitest run --config vitest.db.config.ts src/polls/events.db.test.ts`

| ID     | Funcionalidade | Cenário             | Tipo     | Descrição                                           | Resultado esperado                                   |
| ------ | -------------- | ------------------- | -------- | --------------------------------------------------- | ---------------------------------------------------- |
| SSE01  | Assinatura     | Enquete inexistente | Negativo | Abrir o canal para um UUID ausente                  | 404                                                  |
| SSE02a | Conexão        | Placar inicial      | Positivo | Conectar dois clientes à mesma enquete e um a outra | Fluxos SSE com total zero                            |
| SSE02b | Publicação     | Opção alheia        | Negativo | Tentar votar em opção de outra enquete              | 404 sem placar indevido                              |
| SSE02c | Publicação     | Voto confirmado     | Positivo | Enviar 50 tentativas com a mesma chave              | Uma resposta 200 e ambos os clientes recebem total 1 |
| SSE02d | Sequência      | Segundo voto        | Positivo | Usar nova chave                                     | Próximo evento com total 2 para ambos                |
| SSE02e | Reconexão      | Novo assinante      | Positivo | Abrir o canal após os votos                         | Placar inicial com total 2                           |
| SSE02f | Isolamento     | Exclusão            | Positivo | Excluir as duas enquetes                            | Canais encerrados sem atualização cruzada            |

### Smoke test de leitura

[src/production.smoke.test.ts](src/production.smoke.test.ts) · `npm run test:smoke`

| ID     | Funcionalidade  | Cenário             | Tipo     | Descrição                                    | Resultado esperado                                 |
| ------ | --------------- | ------------------- | -------- | -------------------------------------------- | -------------------------------------------------- |
| SMK01a | Disponibilidade | API implantada      | Positivo | Consultar saúde e prontidão                  | 200 com `ok` e `ready`                             |
| SMK01b | Contrato        | Enquete de controle | Positivo | Validar o JSON retornado pelo ID configurado | 200, ID correto, `FINISHED` e ao menos três opções |
| SMK01c | Consistência    | Leitura do banco    | Positivo | Comparar placar com SQL ordenado por ID      | Mesmos IDs, textos e contadores                    |

Execute somente em um destino autorizado. Defina as variáveis no ambiente do processo antes de rodar `npm run test:smoke`. A suíte não cria registros nem executa migrações.

| Variável             | Valor                                                          |
| -------------------- | -------------------------------------------------------------- |
| `SMOKE_API_URL`      | Origem HTTP ou HTTPS da API                                    |
| `SMOKE_POLL_ID`      | UUID de uma enquete de controle encerrada                      |
| `SMOKE_READONLY_URL` | Conexão PostgreSQL com credencial de leitura do mesmo ambiente |

O teste compartilha um limite de 8 segundos entre as chamadas HTTP. A leitura SQL ocorre em transação `READ ONLY`. O limite total do Vitest é de 15 segundos.
