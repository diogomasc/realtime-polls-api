# Suítes de testes

[Voltar à API](README.md) · [Configuração sem banco](vitest.config.ts) · [Integração](vitest.db.config.ts) · [Suíte completa](vitest.all.config.ts) · [Smoke test](vitest.smoke.config.ts) · [CI](.github/workflows/ci.yml)

O Vitest executa **69 testes locais** em 15 arquivos. O smoke test é independente e exige uma API em execução.

| Suíte                          | Testes | Dependência                 | Comando              |
| ------------------------------ | -----: | --------------------------- | -------------------- |
| Ambiente, HTTP, logs e regras  |     23 | Node.js 24                  | `npm test`           |
| Integração, concorrência e SSE |     46 | PostgreSQL de testes        | `npm run test:db`    |
| Cobertura local completa       |     69 | PostgreSQL de testes        | `npm run test:all`   |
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

### Organização dos testes

Cada rota tem um arquivo de mesmo nome com o sufixo `.test.ts` em [src/polls/routes](src/polls/routes). O Vitest inclui esses arquivos e os testes `.db.test.ts` na suíte com PostgreSQL. O teste do Swagger fica em [src/tests](src/tests) porque percorre várias rotas.

| Recurso                                                 | Uso                                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [useTestApi](src/tests/use-test-api.ts)                 | Registra a API e fornece o banco isolado do arquivo.                                                     |
| [makePollInput](src/tests/factories/make-poll-input.ts) | Monta um corpo de criação com campos opcionais para sobrescrever, sem consultar o banco.                 |
| [makePoll](src/tests/factories/make-poll.ts)            | Insere uma enquete com três opções via Drizzle. Aceita os quatro estados e usa `NOT_STARTED` por padrão. |

Por exemplo, `await makePoll(db, 'STARTED')` prepara uma enquete aberta sem chamar `POST /polls`. Use o comando de cada seção para executar uma rota isoladamente.

### Ordem aleatória e filtros

```powershell
npm run test:shuffle -- --sequence.seed=17 --maxWorkers=2
npm run test:shuffle -- --sequence.seed=83 --maxWorkers=1
npm test -- src/env.test.ts -t "recusa porta"
npm run test:db -- src/polls/routes/vote.test.ts -t "50 votos concorrentes"
```

A primeira execução reproduz a ordem do CI. A segunda executa os arquivos em série. O filtro `-t` usa o nome do teste. Para encerrar só o banco temporário, execute `docker compose stop testes`.

## Coleções HTTP

As coleções exercitam a API em execução. Os resultados são independentes da contagem do Vitest. Use um ambiente local ou descartável. A execução grava dados e exclui a enquete criada ao final. A reserva de idempotência permanece no banco. Se interromper o fluxo, use a requisição de exclusão da própria coleção para remover a enquete pendente.

1. Inicie o banco, aplique as migrações e execute `npm run dev` conforme o [README](README.md#execução-local).
2. No Bruno, use **Open Collection** e escolha a pasta [bruno/](bruno) que contém `opencollection.yml`. Selecione **Local**. No Postman, use **Import** e selecione o [JSON da coleção](postman/enquetes-api.postman_collection.json).
3. Confira `baseUrl`, por padrão `http://127.0.0.1:3333`. No Postman, evite variáveis de ambiente com o mesmo nome das variáveis da coleção.
4. No **Collection Runner**, execute todas as pastas em ordem, uma vez, sem paralelismo. O resultado esperado é de 15 testes aprovados por cliente.

| Pasta                     | Testes | Verificações                                                                                    |
| ------------------------- | -----: | ----------------------------------------------------------------------------------------------- |
| 01 · Saúde                |      2 | Disponibilidade e conexão com PostgreSQL                                                        |
| 02 · Enquetes e opções    |      6 | Criação, listagem, filtro, inclusão de Rust, abertura e bloqueio de edição                      |
| 03 · Votação e tempo real |      5 | Ausência de chave (400), voto (200), repetição (409), troca de opção (422) e placar com um voto |
| 04 · Encerramento         |      2 | Exclusão (204) e confirmação de ausência (404)                                                  |

A criação define `pollId` e `voteKey`. A abertura captura `optionId` e `otherOptionId` pelos textos TypeScript e Go. Cada execução usa uma nova chave, mantida nas tentativas do mesmo voto. Os códigos 4xx previstos são verificações de comportamento e contam como sucesso quando correspondem ao contrato.

### Executar pelo terminal

Em outro terminal, na raiz do projeto, escolha um dos comandos. O `npx` baixa a ferramenta na primeira execução.

```powershell
Push-Location bruno
try {
  npx --yes @usebruno/cli@4.4.0 run --env Local --bail
} finally {
  Pop-Location
}
```

```powershell
npx --yes newman@6 run postman/enquetes-api.postman_collection.json --bail
```

### Acompanhar SSE no Bruno

O runner pula **Acompanhar o placar ao vivo** para evitar que a conexão aberta bloqueie a execução. Para observar o fluxo, execute manualmente as requisições da pasta 02 em ordem. Na pasta 03, abra o placar e mantenha a aba conectada. Em outra aba, envie **Registrar voto em TypeScript**. O evento `poll.updated` deve mudar de zero para um voto. Repetir a chamada não deve incrementar o placar. Finalize pela pasta 04.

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

[src/server.db.test.ts](src/server.db.test.ts) · `npm run test:db -- src/server.db.test.ts`

| ID    | Funcionalidade | Cenário          | Tipo     | Descrição                                  | Resultado esperado                 |
| ----- | -------------- | ---------------- | -------- | ------------------------------------------ | ---------------------------------- |
| SRV01 | Ciclo de vida  | Porta temporária | Positivo | Iniciar API, consultar `/ready` e encerrar | Retorna `ready` e deixa de escutar |

### Integridade do banco

[src/shared/database/schema.db.test.ts](src/shared/database/schema.db.test.ts) · `npm run test:db -- src/shared/database/schema.db.test.ts`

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

### Criação de enquetes

[src/polls/routes/create-poll.test.ts](src/polls/routes/create-poll.test.ts) · `npm run test:db -- src/polls/routes/create-poll.test.ts`

| ID    | Funcionalidade | Cenário               | Tipo     | Descrição                                  | Resultado esperado                                          |
| ----- | -------------- | --------------------- | -------- | ------------------------------------------ | ----------------------------------------------------------- |
| ENQ01 | Criação        | Três opções           | Positivo | Criar e consultar pelo ID                  | 201, `NOT_STARTED`, três opções zeradas e consulta idêntica |
| ENQ02 | Criação        | Cem opções            | Positivo | Criar e consultar um lote grande           | 201, `NOT_STARTED`, cem opções zeradas e consulta idêntica  |
| ENQ03 | Pergunta       | Em branco             | Negativo | Enviar só espaço                           | 400                                                         |
| ENQ04 | Pergunta       | Caractere nulo        | Negativo | Incluir `U+0000` no texto                  | 400                                                         |
| ENQ05 | Pergunta       | Ausente               | Negativo | Omitir `question`                          | 400                                                         |
| ENQ06 | Período        | Sem início            | Negativo | Omitir `startDate`                         | 400                                                         |
| ENQ07 | Período        | Sem término           | Negativo | Omitir `endDate`                           | 400                                                         |
| ENQ08 | Período        | Duração zero          | Negativo | Igualar início e fim                       | 400                                                         |
| ENQ09 | Período        | Datas invertidas      | Negativo | Antecipar o fim para antes do início       | 400                                                         |
| ENQ10 | Opções         | Abaixo do mínimo      | Negativo | Enviar duas opções                         | 400                                                         |
| ENQ11 | Opções         | Texto vazio           | Negativo | Enviar terceira opção em branco            | 400                                                         |
| ENQ12 | Criação        | Contador manual       | Negativo | Incluir `votes`                            | 400                                                         |
| ENQ13 | Criação        | Estado manual         | Negativo | Incluir `status`                           | 400                                                         |
| ENQ14 | Transação      | Falha durante criação | Negativo | Forçar rejeição de uma opção no PostgreSQL | 500 e nenhuma enquete persistida                            |

### Consulta de enquete

[src/polls/routes/get-poll.test.ts](src/polls/routes/get-poll.test.ts) · `npm run test:db -- src/polls/routes/get-poll.test.ts`

| ID    | Funcionalidade | Cenário              | Tipo     | Descrição                                | Resultado esperado                                          |
| ----- | -------------- | -------------------- | -------- | ---------------------------------------- | ----------------------------------------------------------- |
| GET01 | Consulta       | Enquete em andamento | Positivo | Consultar a enquete após o primeiro voto | 200 com ID, pergunta, estado e opções com os votos corretos |
| GET02 | Consulta       | UUID inválido        | Negativo | Consultar `/polls/abc`                   | 400                                                         |
| GET03 | Consulta       | Enquete ausente      | Negativo | Consultar ID inexistente                 | 404                                                         |

### Listagem e filtros

[src/polls/routes/list-polls.test.ts](src/polls/routes/list-polls.test.ts) · `npm run test:db -- src/polls/routes/list-polls.test.ts`

| ID    | Funcionalidade | Cenário         | Tipo     | Descrição                                            | Resultado esperado                        |
| ----- | -------------- | --------------- | -------- | ---------------------------------------------------- | ----------------------------------------- |
| LST01 | Listagem       | Base vazia      | Positivo | Consultar sem registros                              | Lista vazia                               |
| LST02 | Filtro         | Quatro estados  | Positivo | Preparar uma enquete por estado e filtrar cada valor | Quatro no total e o ID correto por filtro |
| LST03 | Filtro         | Estado inválido | Negativo | Usar `status=abc`                                    | 400                                       |

### Edição de enquete

[src/polls/routes/edit-poll.test.ts](src/polls/routes/edit-poll.test.ts) · `npm run test:db -- src/polls/routes/edit-poll.test.ts`

| ID    | Funcionalidade | Cenário               | Tipo     | Descrição                                                           | Resultado esperado                                  |
| ----- | -------------- | --------------------- | -------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| EDT01 | Edição         | Enquete ausente       | Negativo | Alterar pergunta em ID inexistente                                  | 404                                                 |
| EDT02 | Edição         | Corpo inválido        | Negativo | Enviar corpo vazio, votos, estado, uma opção ou fim igual ao início | 400 em cada tentativa                               |
| EDT03 | Edição         | Fuso horário          | Positivo | Reagendar para 03h em UTC+3                                         | Retorna 00h UTC na mesma data                       |
| EDT04 | Edição         | Substituição          | Positivo | Alterar pergunta e opções                                           | 200 com a nova pergunta e três novas opções zeradas |
| EDT05 | Edição         | Enquete encerrada     | Negativo | Tentar adiar o início                                               | 409                                                 |
| EDT06 | Edição         | Enquete aberta        | Negativo | Tentar adiar o início                                               | 409                                                 |
| EDT07 | Transação      | Falha na substituição | Negativo | Forçar rejeição de uma opção no banco                               | 500 e enquete original intacta                      |

### Inclusão de opções

[src/polls/routes/add-options.test.ts](src/polls/routes/add-options.test.ts) · `npm run test:db -- src/polls/routes/add-options.test.ts`

| ID    | Funcionalidade | Cenário           | Tipo     | Descrição                         | Resultado esperado                                               |
| ----- | -------------- | ----------------- | -------- | --------------------------------- | ---------------------------------------------------------------- |
| OPT01 | Opções         | Enquete ausente   | Negativo | Adicionar opção a ID inexistente  | 404                                                              |
| OPT02 | Opções         | Texto em branco   | Negativo | Adicionar opção sem conteúdo      | 400                                                              |
| OPT03 | Opções         | Lotes sucessivos  | Positivo | Adicionar uma opção e depois duas | 201 em ambos os lotes e seis opções com as originais preservadas |
| OPT04 | Opções         | Enquete encerrada | Negativo | Tentar incluir opção              | 409                                                              |
| OPT05 | Opções         | Enquete aberta    | Negativo | Tentar incluir opção              | 409                                                              |

### Exclusão de enquete

[src/polls/routes/delete-poll.test.ts](src/polls/routes/delete-poll.test.ts) · `npm run test:db -- src/polls/routes/delete-poll.test.ts`

| ID     | Funcionalidade | Cenário       | Tipo     | Descrição                                | Resultado esperado            |
| ------ | -------------- | ------------- | -------- | ---------------------------------------- | ----------------------------- |
| DEL01a | Exclusão       | Duas enquetes | Positivo | Excluir a primeira e consultar a segunda | 204 e segunda enquete intacta |
| DEL01b | Exclusão       | Repetição     | Negativo | Excluir novamente o mesmo ID             | 404                           |

### Votação e idempotência

[src/polls/routes/vote.test.ts](src/polls/routes/vote.test.ts) · `npm run test:db -- src/polls/routes/vote.test.ts`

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

[src/tests/swagger.db.test.ts](src/tests/swagger.db.test.ts) · `npm run test:db -- src/tests/swagger.db.test.ts`

| ID     | Funcionalidade | Cenário          | Tipo     | Descrição                                        | Resultado esperado                             |
| ------ | -------------- | ---------------- | -------- | ------------------------------------------------ | ---------------------------------------------- |
| DOC01a | Exemplos       | Abertura         | Positivo | Usar os exemplos de criação, opções e edição     | 201 nas inclusões e estado STARTED após edição |
| DOC01b | Votação        | Chave de exemplo | Positivo | Usar a chave publicada e o ID real da opção      | 200                                            |
| DOC01c | Votação        | Reutilização     | Negativo | Repetir a chave com a mesma opção e depois outra | 409 e 422                                      |

### Placar em tempo real

[src/polls/routes/poll-events.test.ts](src/polls/routes/poll-events.test.ts) · `npm run test:db -- src/polls/routes/poll-events.test.ts`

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
