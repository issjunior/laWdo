# Módulo central de placeholders (revisão 3)

Revisão da revisão 2 a partir de nova conferência no código. As marcas da revisão 2 foram incorporadas ao texto; as mudanças desta revisão estão marcadas com **[novo]** ou **[alterado]**.

Objetivos que orientam o plano:
- facilidade de manutenção, com modularidade onde ela traz benefício;
- padronização de comportamento: uma fonte de verdade de chaves, formatos e valores para todos os consumidores (editor, menu, IA, prévias, PDF, DOCX, backup e processo main).

## Registro de progresso
Este arquivo é atualizado a cada etapa concluída, decisão tomada ou informação nova. Em caso de divergência com o restante do texto, vale o registro.

### Situação (2026-12-05)
| Etapa | Situação |
|---|---|
| Preparação das branches | Concluída |
| Fase 0 | Concluída e commitada, após a Fase 1 |
| Fase 1 | Concluída e commitada; B-601 sem peças aceito sem teste no app |
| Fase 2 | Concluída, validada no app e commitada |
| Fase 3a | Concluída, dada como validada no app e commitada |
| Fase 3b | Concluída e commitada; validada por testes automatizados, não no app |
| Fase 4 | Concluída e commitada; validada por testes automatizados, não no app |
| Fase 5 | Não iniciada |

### Decisões da implementação
- **2026-12-05:** todas as alterações pendentes foram commitadas por feature em `feature/retencao-instaladores-release`, inclusive as de placeholders. Substitui a separação prévia descrita em "Estado da branch".
- **2026-12-05:** o plano é implementado em `feature/registro-placeholders`, criada a partir do último desses commits.
- **2026-12-05:** as 3 falhas de teste existentes foram corrigidas antes da Fase 0.
- **2026-12-05:** o plano passou de `Downloads` para `spec/01 planejamento/`, para ficar junto ao projeto. Commitado junto das Fases 0 e 1.
- **2026-12-05:** a pedido do usuário, a Fase 1 foi implementada antes da Fase 0, que continua pendente.
- **2026-12-05 (Fase 1), gramática:** a leitura aceita qualquer `{{...}}` sem chaves internas, e não só `[\w.-]+`. Sem isso, personalizado antigo com acento ou espaço deixaria de resolver. Só é substituído o que for chave conhecida.
- **2026-12-05 (Fase 1):** as prévias de `LaudosPage` e `GoogleDrivePage` resolviam o HTML duas vezes, o que varria os valores inseridos. Agora só o corpo é resolvido; cabeçalho e fechamento chegam prontos de `buildPdfHeaderConfig`.
- **2026-12-05 (Fase 1):** o contexto da IA também varria os valores inseridos; passou a resolver apenas os nós originais.
- **2026-12-05 (Fase 1):** referências em **atributos** HTML não são mais substituídas, só âncoras e nós de texto. O golden não mostrou diferença.
- **2026-12-05 (Fase 1):** o conteúdo da personalização por ocorrência continua tendo suas referências resolvidas, como antes: é texto do usuário, não valor inserido.
- **2026-12-05 (Fase 1):** o formato declarado vale apenas para valor produzido pelo sistema. Valor vindo do cadastro é sempre texto, mesmo em chave reservada a tabela.
- **2026-12-05 (Fase 1):** célula de tabela com marcação interna usa `MarcacaoTabela`; célula em string é escapada.
- **2026-12-05 (Fase 1):** `aliases` já estão declarados no registro, mas a resolução ainda usa as chaves do mapa atual. A troca é da Fase 2.
- **2026-12-05 (Fase 0), coexistência:** rótulo e chave de categoria são `UNIQUE`, então não podem se repetir. A categoria do usuário em conflito é **renomeada** (`Rótulo (personalizada)`, chave `..._personalizada`), mantendo placeholders e subcategorias. O conflito de chave, que abortava o seed, recebe o mesmo tratamento.
- **2026-12-05 (Fase 0):** o handler também recusa renomear a chave de um placeholder de sistema. O valor perde o corte de 1000 caracteres; a descrição mantém o limite. Campos que não sejam texto são recusados.
- **2026-12-05:** a pedido do usuário, a releitura dos dados do perito foi corrigida já, antes da Fase 3b. As regras de identidade não mudaram, e o restante da Fase 3b continua pendente.
- **2026-12-05:** o usuário aceitou as pendências anteriores à Fase 2: o bloco do B-601 sem peças fica sem validação no app, e `spec/01 planejamento/plan_I801.md` permanece excluído (exclusão ainda sem commit).
- **2026-12-05 (Fase 2), chaves canônicas:** `rep_prazo` virou `prazo_rep` e `perito.especialidade` virou `perito_especialidade`; as antigas são aliases. As duas entraram no catálogo comum, então aparecem no menu e na página. Os templates integrados não usavam chaves antigas: nada a converter neles.
- **2026-12-05 (Fase 2):** o mapa emite só chaves canônicas; `criarConsultaPlaceholder` resolve alias e maiúsculas, inclusive nos dados do perito gravados no laudo.
- **2026-12-05 (Fase 2):** personalizado gravado com alias é ignorado quando vazio ou quando usa `rep_`, `rep.` ou `perito.`, que o sistema sempre sobrepôs (`personalizadoIgnorado`). Sem isso, linhas antigas vazias esconderiam o valor canônico.
- **2026-12-05 (Fase 2):** os grupos de menu B-602 sem resolvedor (envolvido, material encaminhado, cartucho, estojo individuais) foram removidos.
- **2026-12-05 (Fase 2):** a prévia de templates usa o resolvedor; campo sem valor continua visível como `{{chave}}`. Deixaram de existir `{{laudo.numero}}`, `{{solicitante.nome}}`, `{{template.nome}}`, `{{tipo_exame.nome}}`, o formato de chave simples `{x}` e o negrito dos valores de exemplo.
- **2026-12-05 (Fase 2):** a lista `exam-fields/placeholders.ts` foi removida; rótulo e caminho JSON passaram ao catálogo B-602. Os caminhos inválidos continuam para a Fase 3b.
- **2026-12-05 (Fase 2):** `nome_envolvido`, `numero_bo`, `numero_ip`, `lacre_entrada` e `lacre_saida` deixam de ser tratadas como fixas; linhas antigas com essas chaves podem ser editadas e excluídas.
- **2026-12-05 (Fase 2):** na restauração, linha de sistema sem valor é descartada; com valor, é renomeada para `_importado_` e as referências são remapeadas.
- **2026-12-05 (Fase 3a), local:** a montagem dispensa DOM, então `resolvedor.ts`, `resolvedores/` e `naturezas.ts` ficam em `shared/placeholders/`. Foram junto `tabelas.ts`, `pendente.ts` e `shared/utils/numero-extenso.ts`; `valores.ts` reúne os auxiliares comuns.
- **2026-12-05 (Fase 3a), contrato:** em vez de `montarMapa`, há `montarValores(contexto)` e `resolverValores(valores, contexto)`, porque o ajuste de layout das tabelas (`aplicacao.ts`) fica entre os dois. O resolvedor de natureza acrescenta no objeto recebido, o que preserva o resultado parcial quando falha.
- **2026-12-05 (Fase 3a):** `criarSessaoPlaceholders` expõe `mapa` e `aplicarEmHtml`. `valorComoTexto` não foi criado por não ter consumidor; a IA segue recebendo o mapa do editor.
- **2026-12-05 (Fase 3a):** `LOC` não tem resolvedor (usa só o núcleo) e é a única exceção do teste cruzado.
- **2026-12-05 (Fase 3a), única diferença de comportamento:** na prévia e na exportação de laudo, cabeçalho e fechamento passam a usar a mesma sessão do corpo, com a largura útil das margens. Antes usavam a largura padrão de 16 cm; só afeta tabela balística colocada no cabeçalho ou fechamento.
- **2026-12-05 (Fase 3b), ambiente GDL:** prévia e exportação de laudo e prévia do Google Drive informam o ambiente, como o editor.
- **2026-12-05 (Fase 3b), Google Drive:** a prévia usa as margens configuradas, nas tabelas e no PDF (antes, o PDF saía com as margens padrão).
- **2026-12-05 (Fase 3b), templates:** a prévia monta uma só sessão; o cabeçalho passa a conhecer solicitante, tipo de exame e personalizados.
- **2026-12-05 (Fase 3b), perito, decisão do usuário:** dado ausente no perito gravado no laudo fica pendente (`XXX`) no cabeçalho e fechamento, sem ser completado pelo usuário atual.
- **2026-12-05 (Fase 3b), perito:** no cabeçalho repetido, dado gravado só com a chave antiga era sobreposto pelo do usuário atual; agora vale o do laudo. Correção de registro: não atingia a especialidade na prática, porque o usuário não tem esse campo.
- **2026-12-05 (Fase 3b), solicitante:** o órgão do GDL é lido no núcleo. A ordem é a mesma nas três naturezas e nas chaves comum, específica e tabela: solicitante da REP, informado no exame, órgão do GDL.
- **2026-12-05 (Fase 3b):** `b602_solicitante_nome` passa a seguir essa ordem; antes mostrava só o informado no exame, e a tabela B-602 saía com `-` quando só havia o órgão do GDL.
- **2026-12-05 (Fase 3b), menu B-602:** a contagem de armas usa `projetarB602ParaLaudo()`.
- **2026-12-05 (Fase 3b), caminhos B-602:** removidos os que o cadastro não grava e o de `b602.local`. O "[object Object]" não aparecia mais na saída; sem o caminho, não pode voltar.
- **2026-12-05 (Fase 3b), perito:** `shared/placeholders/perito.ts` (`montarBlocoPerito`) é usado pelo resolvedor, pelo main e pelo renderer. O retrato novo grava só chaves canônicas; as antigas continuam lidas por alias.
- **2026-12-05 (Fase 3b), perito:** personalizado que referencia o perito segue o gravado no laudo no cabeçalho e fechamento (`sessao.comValores`).
- **2026-12-05 (Fase 3b), formato:** nada a alterar; `apresentacao-placeholders.ts` já usa o formato que o resolvedor lê da definição.
- **2026-12-05 (Fase 4), local:** a normalização fica em `main/database/placeholders.migration.ts` e roda na migration v53 e na restauração do backup de configuração, para que backup antigo não devolva as cópias de sistema.
- **2026-12-05 (Fase 4), alias com valor:** linha com alias que o resolvedor ainda usa (ex.: `autoridade`) continua como personalizado, sem renomear, para não mudar a saída de conteúdo salvo.
- **2026-12-05 (Fase 4), sem categoria:** linha de sistema vazia e sem categoria é removida; só categoria criada pelo usuário torna o caso ambíguo.
- **2026-12-05 (Fase 4), listagem:** `placeholder:findAll` devolve os personalizados e, depois, as definições de sistema (`PLACEHOLDERS_LISTADOS`, ID `sistema:<chave>`), o mesmo conjunto que era semeado.
- **2026-12-05 (Fase 4), somente leitura:** placeholders e categorias de sistema não podem mais ser editados; antes, cor e ícone eram sobrescritos na abertura seguinte da página. `cat-personalizados` não pode ser excluída e só é criada se faltar.
- **2026-12-05 (Fase 4), seeds:** o seed do schema inicial e a migration v16 foram removidos; a v15 usa as mesmas âncoras (`CATEGORIAS_ANCORA`). O bloco da v52 foi absorvido pela v53.

### Histórico
**2026-12-05: Fase 4**
- Removidos `seedSistema`, `migrateSistema` e seus canais IPC; abrir a página Placeholders não grava nada.
- Testes em `placeholders-gravacao.integration.test.ts` (migração a partir da v52, listagem, categorias, paginação) e em `config-backup-regressao.integration.test.ts` (backup antigo).
- `type-check`, `lint`, `npm test` (2159 passam, 1 pulado), `build` e `smoke:schema` (versão 53) sem falhas; golden inalterado.
- Migração a partir de banco anterior à v15 não foi exercitada. **Não validado no Electron.**
**2026-12-05: saúde completa e auditoria observacional**
- O usuário rodou `npm ci`; `npm ls` voltou a passar. Node 24.15.0 e npm 11.12.1 estão abaixo do exigido em `engines`.
- `saude:completa` passou até o schema (cobertura: 2154 testes em 272 arquivos) e parou em `auditoria_completa` (8 altas, 6 moderadas), apesar de a fase ser observacional. `pack`, `smoke:imagens` e `git diff --check`, que ficaram sem rodar, passaram à parte. O painel de saúde não foi atualizado.
- Fora do plano, a pedido do usuário: em `scripts/saude/executar.mjs`, vulnerabilidades na auditoria completa viram alerta e não interrompem. Relatório inválido do `npm audit` continua sendo falha, e a auditoria de produção continua bloqueando.
- Validação da correção: `test:saude`, `lint` e `type-check` sem falhas; classificação conferida com o log real da auditoria. A saúde completa não foi repetida.

**2026-12-05: validação completa e commit da Fase 3b**
- Passaram: `type-check`, `lint`, `test:coverage` (2154 testes, 1 pulado), `test:release`, `test:carga:unitarios`, `test:saude`, `build`, `smoke:schema` (versão 52), `git diff --check`, `pack` e `smoke:imagens` no pacote Windows.
- `saude:completa --sem-pacote` parou na primeira fase (`npm ls`): o `node_modules` local está desatualizado em relação ao `package.json` (`react-router`, `typescript-eslint` e pacotes sobrando). As demais fases foram rodadas uma a uma; o painel de saúde não foi atualizado.
- `npm audit --omit=dev` aponta 3 vulnerabilidades altas na cadeia de `tar` (via `sqlite3`). As dependências não mudaram neste trabalho.
- A pedido do usuário, a Fase 4 não foi iniciada.

**2026-12-05: Fase 3b, demais itens**
- Golden atualizado com duas diferenças revisadas: `b602_solicitante_nome` preenchido pelo órgão do GDL e "Unidade Policial" da tabela B-602.
- `type-check`, `lint`, `npm test` (2154 passam, 1 pulado) e `build` sem falhas.
- Ordem do solicitante, contagem de armas e personalizado com perito conferidos por teste temporário, não mantido. **Não validado no Electron.**

**2026-12-05: Fase 3b, divergências**
- Golden inalterado. `type-check`, `lint`, `npm test` (2154 passam, 1 pulado) e `build` sem falhas.
- Perito conferido por teste temporário, não mantido; as páginas, só por leitura do código. **Não validado no Electron.**

**2026-12-05: validação da Fase 3a**
- O usuário deu como sem erros os três itens: prévia e PDF dos laudos B-601, B-602 e I-801; prévia de cópia no Google Drive; abertura e saída sem editar.

**2026-12-05: Fase 3a**
- Golden idêntico. `type-check`, `lint`, `npm test` (2154 passam, 1 pulado) e `build` sem falhas.
- Montagens por operação: 4 → 1 na prévia e na exportação de laudo e na prévia do Google Drive. Conferido por teste temporário, não mantido, em `buildPdfHeaderConfig` mais o corpo; as páginas, por leitura do código.
- B-602 com 30 peças (jsdom, mediana): cerca de 1,8 s → 0,85 s por operação.
- Teste cruzado entre `naturezas.ts` e `exam-fields` em `placeholders-consistencia.test.ts`.
- **Não validado no Electron.**

**2026-12-05: validação da Fase 2 e commits**
- O usuário validou a Fase 2 no app: menu de contexto B-602, página Placeholders, prévia de templates e abertura/saída sem editar.
- Commits separados, sem envio: Fase 2; escolha e seletor de BO/IP com os avisos do formulário; este plano; exclusão de `plan_I801.md`.

**2026-12-05: Fase 2**
- Novos: `renderer/lib/placeholders/campos-formulario.ts` e `placeholders-consistencia.test.ts` (consistência do registro e guarda de regex; exceção para `{{ALIGN:...}}`).
- Golden: só acréscimos (`prazo_rep` e `perito_especialidade`). A varredura passou a incluir as chaves antigas, que saíram idênticas.
- Validação: `type-check`, `lint`, `npm test` (2153 passam, 1 pulado) e `build` sem falhas. Colisão de chave de sistema na restauração conferida por teste temporário, não mantido. **Não validado no Electron.**

**2026-12-05: preparação**
- Commits em `feature/retencao-instaladores-release`:
  - `fe410dc` `corrige_atualizacao_proxy_e_copia_de_contato`;
  - `2fe4d77` `corrige_orgao_solicitante_por_origem_gdl`;
  - `917bcd8` `ajusta_categorias_e_listagem_de_placeholders` (v52, categorias, `listarTodos`, órgão do GDL no I-801).
- Testes ajustados, ainda **sem commit**, em `feature/registro-placeholders`:
  - menu de contexto: `solicitante_nome` é procurado na categoria Solicitante;
  - schema: o nome do snapshot usa `CURRENT_SCHEMA_VERSION` em vez de `-v51.db`.
- Validação: 2122 de 2122 testes, `type-check` e `lint` passam.

**2026-12-05: Fase 1**
- Criados: `shared/placeholders/{tipos,referencia,escape,registro}.ts`, `b602-placeholders.catalogo.ts` e `renderer/lib/placeholders/aplicacao.ts`.
- Golden em `src/__tests__/fixtures/placeholders/`, capturado **antes** das mudanças e idêntico depois delas. Para atualizar após diferença revisada: `npx vitest run src/__tests__/renderer/placeholders-golden.test.ts -u`.
- Testes de segurança em `placeholders-seguranca.test.ts`. `tabelas-balistica-layout.test.ts` passou a usar `MarcacaoTabela`.
- Referência no B-602 com 30 peças (jsdom, mediana):

  | Operação | Montagens do mapa antes → depois | Tempo antes → depois |
  |---|---|---|
  | Prévia | 5 → 4 | cerca de 3,4 s → 1,8 s |
  | Exportação | 4 → 4 | cerca de 2,4 s → 1,8 s |

  O tempo "depois" é medido com `MEDIR_PLACEHOLDERS=1` no teste golden. As montagens foram contadas por um espião temporário em `lerUsuarioSessao`.
- Validação: `type-check`, `lint` e `npm test` (2140 passam, 1 pulado) sem falhas. **Não validado no Electron.**

**2026-12-05: Fase 0 e releitura do perito**
- `seedSistema` não apaga mais categorias; os handlers gravam o texto como digitado e validam a chave com `validarChavePersonalizada`.
- Perito: o resolvedor aceita valores fixos (`fixos`), aplicados na mesma passada. `resolverDadosPerito` foi removido. Cabeçalho e fechamento padrão saíram idênticos aos anteriores numa comparação temporária.
- Testes: `placeholders-gravacao.integration.test.ts` (novo) e caso do perito em `apresentacao-laudo.test.ts`.
- Validação: `type-check`, `lint` e `npm test` (2150 passam, 1 pulado) sem falhas; golden inalterado. **Não validado no Electron.**

**2026-12-05: validação no app pelo usuário**
- Chave inválida (`Minha Chave`) recusada com a mensagem esperada.
- `minha_chave` criado com `A < B <b>teste</b>`; a tela de edição mostra o valor intacto.
- Prévia e PDF (literal, cabeçalho, fechamento, numeração) e abertura/saída sem editar nos três laudos: sem erros.
- B-601 sem peças: não testado no app. Uma verificação temporária confirmou o aviso nas duas tabelas de material.

**2026-12-05: commits e envio**
- Em `feature/registro-placeholders`, a pedido do usuário: testes da preparação, Fase 1, Fase 0, releitura do perito e este plano, em commits separados.
- Branch enviada para `origin`, sem PR. Ela inclui os commits da retenção que não estavam no remoto.

### Pontos em aberto
- Categoria de sistema nova (nova natureza) exige migration que chame `garantirCategoriasAncora`; registrar em `nova_natureza_exame.md` na Fase 5.
- A v53 renomeia personalizado com chave canônica; referências salvas a essa chave passam a seguir o valor do sistema, que pode ficar pendente em chaves condicionais (numeração, exame).
- Descrição editada pelo usuário em linha de sistema sem valor é descartada pela v53.
- `cat-lacres` continua como âncora, mesmo sem placeholders de sistema.
- A cópia do banco migrado para a v53 não abre em versões anteriores do app (inclusive a retenção, v52).
- Faltam testes de regressão das correções de divergência (ambiente GDL, margens, sessão da prévia de templates e perito); incluir antes do PR.
- `perito_especialidade` não tem origem: a tabela `users` não tem o campo, então sai sempre vazio. Falta decidir entre criar o campo (migration) ou retirar o placeholder.
- O fallback da autoridade do GDL continua só no B-602.
- Faltam testes de regressão da ordem do solicitante e da contagem de armas no menu; incluir antes do PR.
- As specs ainda citam `exportacao-placeholders.ts` como local da resolução (`exportar_laudo.md`, `b601.md`, `padrao_elaboracao.md`) e `numero-extenso.ts` sem o novo caminho; atualizar na Fase 5.
- Fora do plano, na mesma branch (2026-12-05): `Nº BO` e `Nº IP` viraram seletor das origens do GDL (`exam-fields/numero-origem-select.tsx`), com preenchimento manual; sem origens, continuam campo de texto. Vale para B-601 e B-602. Falta teste de regressão e spec antes do PR.
- Ajuste pedido após teste no app (2026-12-05): o aviso de mais de um número de BO/IP deixou de aparecer em verde no formulário (continua na consulta GDL); erros de Dados da Investigação ficaram curtos, em uma linha, com borda vermelha e rótulos alinhados ao topo. Seletor e visual validados pelo usuário no app.
- Fora do plano, na mesma branch (2026-12-05): a importação do GDL passou a escolher o número de BO/IP quando há mais de um (data mais recente, comparada só quando todos têm data; sem isso, o tipo `BO`; IP sem data continua manual). Falta teste de regressão e atualizar a seção 3.2.2 de `spec/02 rep/b602/integracao_b602_apiGDL.md` antes do PR.
- Falta teste de regressão permanente para a colisão de chave de sistema na restauração; incluir antes do PR.
- A saúde completa ainda não passa: a auditoria de produção aponta 3 vulnerabilidades altas (`tar`, via `sqlite3`) e, ao falhar, deixa `pack`, `smoke:imagens` e o diff sem rodar.
- `fluxo_desenvolvimento.md` (seção "Saúde e código morto") e o painel de saúde ainda dizem que alertas altos ou críticos bloqueiam, sem distinguir a auditoria completa. Atualizar a spec e incluir teste do caso em `executar.test.mjs` antes do PR; o painel se regenera na próxima execução aprovada.
- Aceito sem validação no app (2026-12-05): o bloco do B-601 sem peças. Na prévia do editor, `b601_tabela_material_*` sem peças agora aparece como bloco, não mais como `<p>` literal.
- Valores já gravados sem `<`, `>` ou cortados em 1000 caracteres não são recuperáveis.
- `feature/retencao-instaladores-release` não foi enviada: a local segue 3 commits à frente do remoto.
- A retenção não tem a correção dos testes e continua com as 3 falhas.
- A branch do plano contém os commits da retenção; um PR dela para o `main` os inclui enquanto a retenção não for integrada.

## Contexto
Este trabalho nasceu de dois problemas recentes: a página Placeholders mostrava categorias vazias, e o órgão solicitante era resolvido com o valor errado. Os dois vêm da mesma raiz: não existe uma fonte única de placeholders.

### Manutenção
- Há 9 listas de chaves que divergem entre si:
  - `placeholders-comuns.catalogo.ts`, `b601-placeholders.catalogo.ts` e `i801.catalogo.ts`;
  - duas listas B-602 escritas à mão, `exam-fields/placeholders.ts` e `placeholder.service.ts`, que diferem em 6 chaves;
  - `PLACEHOLDERS_SISTEMA_CHAVES`, `CAMPOS_REP_PADRAO` (`indice-placeholders.ts`), `EXAM_MENU_REGISTRY`/`B602_MENU_STRUCTURE`, `FIELD_PLACEHOLDER` (`REPsPage`) e as listas montadas em `LaudosPage`/`TemplatesPage`.
- Consequências concretas:
  - Há chaves no menu que nunca são resolvidas (`b602_cartucho_N_*`, `b602_estojo_N_*` e outras).
  - Há chaves resolvidas que não estão em catálogo nenhum (veículo, `b602_tabela_*`).
  - Há chaves marcadas como "fixas" que nada resolve (`numero_bo`, `lacre_entrada`).
- **[novo]** A sintaxe da referência `{{...}}` é reimplementada em cerca de 17 arquivos, no main e no renderer, com gramáticas diferentes:

  | Onde | Padrão |
  |---|---|
  | `utils.ts` | `[^{}]+` |
  | `ia-contexto.ts` | `\s*([^{}]+?)\s*` (aceita espaços) |
  | `laudo-bkp.service.ts` | `\s*([\w.-]+)\s*` (aceita hífen) |
  | `exportacao-placeholders.ts` | `.+` |

  Uma mesma referência pode ser resolvida por um consumidor e ignorada por outro.
- **[novo]** O fallback do órgão do GDL está sendo replicado por natureza. O I-801 acabou de ganhar sua cópia (`exportacao-placeholders.ts:511`, alteração local), enquanto o B-602 continua sem.
- O banco recebe uma cópia dos placeholders de sistema, feita por `seedSistema()` cada vez que a página abre. Essa cópia diverge do código.

### Segurança
Confirmado em `exportacao-placeholders.ts:670-712`.
- Valores de texto (campos da REP, perito, solicitante, personalizados) entram no HTML exportado sem escape, via `createContextualFragment` e `String.replace`.
- `$&` ou `$1` dentro de um valor é expandido pelo `replace`.
- A segunda varredura (`Object.entries(mapping)` sobre o HTML já resolvido) reprocessa os valores inseridos. Por isso `{{numero_rep}}` dentro de um campo da REP é resolvido.
- As tabelas B-602 e I-801 em `tabelas-placeholder.ts` não escapam o conteúdo.
- Na prévia do editor, o formato é adivinhado pelo conteúdo: um texto com `<table` vira HTML.
- `insertPlaceholder` coloca a chave num atributo sem escape.
- Os handlers aceitam qualquer chave e permitem renomear chaves de sistema.

### Desempenho
- Uma exportação monta o mapa de 3 a 5 vezes (a prévia mais 3 vezes em `pdf-header.ts`); a prévia do editor chega a 5.
- Cada resolução faz 3 parses de HTML e um `RegExp` por chave sobre o documento inteiro (centenas de chaves com armas B-602).
- `placeholderChaveEhValida` recria um regex por chave indexada a cada correspondência.

### Perda de dados já hoje
- Abrir a página Placeholders executa `migrateSistema()` e `seedSistema()` (`PlaceholdersPage.tsx:91`). O seed apaga a categoria do usuário cujo rótulo coincide com o de uma categoria de sistema (`placeholder.service.ts:165-180`).
  - **[alterado]** Nas categorias comuns, os placeholders da categoria apagada são movidos para a categoria de sistema. Nas categorias de exame, nada é realocado: os placeholders ficam sem categoria. Nos dois casos, as subcategorias do usuário se soltam (`parent_id` com `ON DELETE SET NULL`).
- A tabela `placeholders` não registra a origem da linha (`database/index.ts:417`). O handler de criação também não bloqueia chaves de sistema, então pode existir um personalizado com chave de sistema.

### Texto alterado antes de chegar ao laudo
- `placeholder.handlers.ts:41-61` passa chave, valor e descrição por `sanitizeInput`, que remove `<`, `>`, `javascript:` e `data:` e corta em 1000 caracteres. `A < B` é gravado como `A  B`.
- **[novo]** Como a chave nunca foi validada contra um padrão, podem existir personalizados com maiúsculas, hífen ou acento. Esses precisam continuar resolvendo.
- O contexto da IA passa valores pelo conversor HTML→texto (`ia-contexto.ts:31`), com o mesmo problema de interpretar texto como HTML.

### Menu e resolvedor B-602 leem coleções diferentes
- Com contexto B-602, `serialize` apaga `armas`, `cartuchos` e `estojos` e grava `pecas` (`b602.service.ts:143-148`). `getGroupCount` (`b602.service.ts:276`) ainda conta pelas listas antigas, então o menu mostra zero itens enquanto a tabela do PDF sai preenchida.
- `b602_solicitante_nome` é atribuído direto de `b602.solicitante_nome` (`exportacao-placeholders.ts:397`), sem o fallback do órgão do GDL.

### Chaves antigas ainda são necessárias para leitura
- `rep_prazo` e `perito.especialidade` são as únicas chaves para esses dois valores (`exportacao-placeholders.ts:208,249`).
- `apresentacao_json` grava por laudo um retrato das chaves do perito com os aliases (`perito.nome`, `perito.cargo`...). Os laudos salvos dependem deles.
- O pacote de laudo aceita chaves `[\w.-]+` (`laudo-bkp.service.ts:99`), e a restauração grava direto no banco (`laudo-bkp.service.ts:226`). A colisão é checada só contra personalizados locais, não contra chaves de sistema.
- A prévia de templates tem substituição própria (`TemplatesPage.tsx:1290`).
- `apresentacao-laudo.service.ts` (main) e `lib/apresentacao-laudo.ts` (renderer) montam o mesmo bloco do perito. O do main grava `perito.especialidade` sempre vazio.

### Tokens que não são placeholders [novo]
- `{{pagina}}` e `{{totalPaginas}}` (`pdf-header.ts:44-45`) são resolvidos pelo Chromium, não pelo mapa.
- `{{ALIGN:...}}` é diretiva de layout.
- Hoje passam intactos porque a varredura só substitui chaves presentes no mapa. Uma passada única com função substituta precisa preservar esse comportamento.

### O processo main também consome placeholders [novo]
`pdf-layout.ts`, `pdf-prontidao.service.ts`, `secao-builder.service.ts`, `b601-secoes.service.ts`, `importacao/transformacao.ts`, `laudo-bkp.service.ts` e `apresentacao-laudo.service.ts` leem ou geram referências. Um registro só no renderer deixaria o main com suas próprias regras.

### A montagem do mapa é quase pura [novo]
`buildPlaceholderMapping` usa DOM em um ponto só, o ajuste de layout das tabelas balísticas (`exportacao-placeholders.ts:346-351`). Ele também lê a sessão via `lerUsuarioSessao` e importa utilitários do renderer (`perito-tratamento`, `campos-reservados`). Se a sessão entrar no contexto e o ajuste de layout passar para a aplicação, a montagem pode ir para `shared/`.

### O que já está bom e será mantido
- Já existe um único resolvedor (`buildPlaceholderMapping`/`resolverPlaceholdersExportacao`); `aplicarPlaceholders` é só um invólucro.
- O mapa com `{valor, preenchido, formato}` e a regra de spec "editor, IA, prévia e exportação consomem o mesmo mapa".
- A âncora `data-placeholder` e o campo reservado `XXX`.

## Estado da branch [novo]
> Situação anterior à implementação. Ver "Registro de progresso".

O working tree de `feature/retencao-instaladores-release` já contém trabalho deste plano, misturado com as alterações de atualização/rede:
- migration v52 (reagrupa solicitante e local), com `CURRENT_SCHEMA_VERSION = 52`;
- categorias `cat-solicitante` e `cat-local` em `placeholders-comuns.catalogo.ts`;
- `placeholderService.listarTodos()` sem o limite de `findAll`;
- fallback do órgão do GDL no I-801.

Antes de começar:
- separar esses arquivos numa branch própria do trabalho de placeholders;
- não publicar a v52 junto da release. A Fase 4 a absorve na v53.

## Decisões
- Placeholders de sistema vivem **só no código**; o banco guarda apenas os personalizados. As linhas de categoria de sistema continuam no banco como âncoras de FK (Fase 4).
- Executar todas as fases, em ordem.
- Compatibilidade de **leitura** é mantida: laudos, cabeçalhos, apresentações e backups antigos continuam resolvendo. Compatibilidade de **escrita** não: nada novo é criado com o formato antigo. Esforço extra (conversores, migração de conteúdo salvo) só se houver base, templates personalizados ou backup que precise sobreviver.
- **[novo]** Duas gramáticas, ambas definidas em `referencia.ts`:
  - **leitura**, ampla: `{{` + espaços opcionais + `[\w.-]+` + espaços opcionais + `}}`, que é o que IA e backup já aceitam;
  - **criação**, estrita: `^[a-z0-9_]+$`, para chaves novas de personalizados.
- **[novo]** Busca de chaves sem diferenciar maiúsculas: a chave é normalizada (trim e minúsculas) antes da consulta ao registro e aos personalizados. Isso substitui o cadastro de variantes em MAIÚSCULAS como aliases e mantém o efeito atual da flag `gi`.
- **[novo]** Referência não encontrada:
  - âncora `data-placeholder` com chave desconhecida ou vazia vira `XXX`, que sinaliza pendência (comportamento atual);
  - `{{chave}}` solto no texto com chave desconhecida fica literal (comportamento atual);
  - tokens declarados com `origem: 'pdf'` (`pagina`, `totalPaginas`) passam intactos para o Chromium;
  - `{{ALIGN:...}}` está fora da gramática e não é tocado.

## Arquitetura alvo [alterado]
```
src/shared/placeholders/            (puro: sem React, DOM, Electron ou Node)
  tipos.ts        DefinicaoPlaceholder { chave, descricao, categoriaId, formato, origem, exame?, indexado?, aliases? }
                  origem: 'sistema' | 'pdf'; formato: 'texto' | 'html' | 'html-inline'
                  ResolvedorNatureza { codigo, definicoes, resolver(contexto) }
  referencia.ts   gramática única: PADRAO_LEITURA, PADRAO_CRIACAO, normalizarChave,
                  extrairReferencias(texto), substituirReferencias(texto, fn)
  registro.ts     compõe catálogos e naturezas; índices de chaves, aliases e bases `_N_` montados uma vez
                  obterDefinicao, resolverAlias, ehChaveSistema, definicoesPorExame,
                  CATEGORIAS_SISTEMA, validarChavePersonalizada
  naturezas.ts    lista de ResolvedorNatureza (B-601, B-602, I-801)
  escape.ts       escaparHtml / escaparAtributo (reaproveitar o de campo-reservado.ts)
  resolvedor.ts   montarMapa(contexto): núcleo (REP, solicitante com GDL, perito, datas) + natureza
  resolvedores/   b601.ts, b602.ts, i801.ts
  perito.ts       bloco do perito usado por main e renderer
src/shared/catalogos/
  placeholders-comuns.catalogo.ts (existe)   b601-placeholders.catalogo.ts (existe)
  i801.catalogo.ts (existe)                  b602-placeholders.catalogo.ts (novo)
src/renderer/lib/placeholders/
  aplicacao.ts    substitui as âncoras no DOM: texto como nó de texto, HTML só com formato declarado,
                  ajuste de layout das tabelas balísticas
  sessao.ts       criarSessaoPlaceholders(contexto) -> { mapa, aplicarEmHtml(html), valorComoTexto(chave) }
```
- `aliases`: chaves antigas que resolvem para a definição canônica. Não aparecem no menu, não podem ser criadas como personalizado e não são oferecidas na inserção.
- **[novo]** `referencia.ts` é o único lugar autorizado a conter regex de `{{...}}`. Um teste falha se aparecer outro fora de uma lista explícita de exceções.
- **[novo]** `criarSessaoPlaceholders` é a porta única de consumo no renderer. IA, prévias, exportação e `pdf-header` recebem a sessão, em vez de montar o mapa ou decidir sozinhos entre texto e HTML. O main usa `montarMapa`, `referencia.ts` e `registro.ts` direto.
- **[novo]** `resolvedor.ts` e `resolvedores/` ficam em `shared/` se a Fase 3a confirmar que a montagem dispensa DOM. Se aparecer dependência que não valha extrair, eles ficam em `renderer/lib/placeholders/` e o main usa só gramática, registro e `perito.ts`. A decisão é registrada na spec.
- **[novo]** Natureza registrada por contrato tipado, não só por checklist. Um teste cruza `naturezas.ts` com o registro de `components/rep/exam-fields/index.ts`: toda natureza com formulário tem resolvedor, definições e fixture.

## Regra de conteúdo (vale para todas as fases)
- Valor de formato `texto` é texto do cadastro à saída: `A < B`, `$&` e `<b>teste</b>` chegam literais em editor, IA, prévia, PDF e DOCX.
- Só `html`/`html-inline` declarados no registro entram como marcação. Nada é adivinhado pelo conteúdo.
- Substituição em uma passada sobre as âncoras e os nós de texto originais, via `substituirReferencias`. O resultado nunca é varrido de novo, então `{{numero_rep}}` dentro de um campo da REP fica literal.
- Exceção explícita: o valor de um **personalizado** é um modelo e pode referenciar outras chaves (o backup já depende disso). Resolver em profundidade limitada, com detecção de ciclo; um ciclo vira o campo `XXX`.
- Tabelas distinguem célula de texto (escapada) de marcação interna (campos `XXX` do B-601), sem escapar duas vezes.
- **[novo]** Personalização por ocorrência (`data-placeholder-personalizado-html`) continua sendo HTML do usuário e segue o caminho atual de `normalizarHtmlCampo`.

## Fases

### Fase 0: Parar a perda de dados (pequena)
- Remover a exclusão por rótulo do `seedSistema` (categorias comuns e de exame). Conflito de rótulo passa a coexistir.
- Gravar o valor de personalizados sem `sanitizeInput`. Descrição mantém só o limite de tamanho.
- **[alterado]** Chave nova validada pela gramática de criação (`^[a-z0-9_]+$`), não "limpa". No update, a chave existente fora do padrão pode ser mantida, mas não renomeada para outra fora do padrão.
- Recusar chave de sistema no create e no update.

### Fase 1: Registro de definições e segurança [alterado]
O registro de dados vem antes da segurança, para que o escape já leia `formato`. Isso elimina a lista provisória de chaves HTML da revisão 2. Consumidores só migram na Fase 2.
- **[novo]** Antes de qualquer mudança de saída, capturar a referência:
  - HTML exportado (golden) de um laudo por natureza, mais um B-602 com muitas peças;
  - número de montagens do mapa e tempo de prévia e exportação nesse B-602.
  O golden é atualizado ao fim de cada fase, só com diferenças revisadas.
- Criar `tipos.ts`, `referencia.ts`, `escape.ts`, `registro.ts` e `b602-placeholders.catalogo.ts`. Cada definição declara `formato`, `origem` e, quando houver, `aliases`.
- Aplicação em uma passada com `substituirReferencias` (corrige `$&`, a revarredura e o custo de um regex por chave). Tokens `origem: 'pdf'` e chaves desconhecidas soltas ficam literais.
- `tabelas-placeholder.ts`: escapar células de texto; manter a marcação interna do B-601 como marcação.
- `ia-contexto.ts`: valor `texto` não passa pelo conversor HTML.
- `insertPlaceholder` (`TinyMceEditor.tsx:1388`): escapar o atributo.
- Handlers: validar que a categoria existe.
- Testes:
  - `<script>`, `<img onerror>`, `$&`, `A < B` e `{{numero_rep}}` dentro de campo da REP saem literais;
  - `{{pagina}}` e `{{totalPaginas}}` chegam intactos ao cabeçalho;
  - `{{ chave }}` com espaços resolve igual na exportação e na IA.

### Fase 2: Consumidores derivam do registro
- Consumidores derivam do registro: `placeholder.service.ts`, `PlaceholdersPage`, `exam-fields/placeholders.ts`, `indice-placeholders.ts`, `PlaceholderContextMenu`, `REPsPage`, listas de `LaudosPage`/`TemplatesPage`/`CabecalhoPage`, `placeholderChaveEhValida`.
- **[novo]** Os cerca de 17 pontos com regex própria de `{{...}}`, no main e no renderer, passam a usar `referencia.ts`. O teste de guarda entra nesta fase, com as exceções listadas.
- A prévia de templates usa o resolvedor com um contexto de exemplo, em vez da substituição própria.
- Remover listas duplicadas e chaves mortas.
- Aliases legados (`rep_*`, `rep.*`, `perito.*`, `RENOMEACOES`) viram `aliases` no registro. **[alterado]** Variantes em MAIÚSCULAS deixam de ser aliases e passam a ser cobertas por `normalizarChave`.
- Antes de converter, dar a `rep_prazo` e a `perito.especialidade` uma chave canônica. Converter as ocorrências nos templates integrados e cabeçalhos padrão para a chave canônica, mantendo o alias para conteúdo salvo.
- Restauração de pacote (`laudo-bkp.service.ts`): personalizado cuja chave colide com chave ou alias de sistema é renomeado para `_importado_`, como já ocorre com colisão local, e as referências são remapeadas. A extração de referências usa `referencia.ts`.
- Teste de consistência: toda chave do menu existe no registro; não há chave nem alias duplicado; nenhum alias coincide com chave canônica.
- ~~Corrigir os testes de menu de placeholders que já falham.~~ Feito na preparação.

### Fase 3a: Extração sem mudança de comportamento [novo]
Critério de aceite: golden idêntico ao do fim da Fase 2.
- Definir `ResolvedorNatureza` e `naturezas.ts`. Extrair o núcleo e os resolvedores B-601, B-602 e I-801.
- Tornar a montagem pura:
  - sessão e perito entram no contexto;
  - o ajuste de layout das tabelas vai para `aplicacao.ts`;
  - decidir e registrar se resolvedor e resolvedores ficam em `shared/`.
- Teste cruzado entre `naturezas.ts` e o registro de `exam-fields`.
- `criarSessaoPlaceholders`: montar o mapa uma vez por operação. Repassar a sessão a `pdf-header.ts`/`buildPdfHeaderConfig` e às prévias (`LaudosPage`, `GoogleDrivePage`).
- Regras de identidade explícitas, codificando o comportamento atual:
  - cabeçalho e fechamento usam o perito gravado no laudo; o corpo usa o perito da sessão;
  - contadores de página ficam com o Chromium;
  - margens e ambiente GDL entram no contexto da operação.
  Divergência encontrada vira item da Fase 3b, não ajuste silencioso.
- Medir de novo, contra a referência da Fase 1. Aceite: uma montagem por operação. Ganho em ms é registrado, não prometido.

### Fase 3b: Correções intencionais [novo]
Cada correção corresponde a uma diferença esperada e revisada no golden.
- Órgão do GDL no núcleo, valendo para todas as naturezas, inclusive `b602_solicitante_nome`. Remover os fallbacks por natureza, incluindo o recém-adicionado no I-801.
- Menu e resolvedor B-602 usam a mesma projeção: `getGroupCount` e a geração das chaves `_N_` passam a usar `projetarB602ParaLaudo()`.
- Corrigir `jsonPath` B-602 inválidos e `local` exibido como "[object Object]".
- Bloco do perito unificado em `shared/placeholders/perito.ts`, usado por main e renderer, corrigindo `perito.especialidade` vazio no main.
- `apresentacao-placeholders.ts` passa a ler o formato da definição.

### Fase 4: Persistência
- Categorias de sistema continuam no banco como âncoras de FK, com IDs fixos definidos no código (`cat-rep`, `cat-perito`, `cat-solicitante`, `cat-local`...). São criadas e atualizadas pela migration, nunca pela abertura da página. Rótulo, cor e ícone vêm do código.
- Migration v53 (alcança o banco de desenvolvimento que já passou pela v52 não publicada; o conteúdo da v52 é absorvido):
  - remove a linha de placeholder só quando a chave está no registro **e** a categoria é de sistema **e** o valor é vazio ou igual ao valor semeado;
  - caso ambíguo (chave de sistema com valor do usuário ou em categoria do usuário) é renomeado para `<chave>_personalizado`, movido para Personalizados e registrado em log;
  - **[novo]** personalizados que colidem após `normalizarChave` (`Foo` e `foo`) recebem sufixo e são registrados em log; os que ficam fora da gramática de leitura (acento, espaço) só são registrados em log, sem renomear, porque o conteúdo salvo pode referenciá-los;
  - não apaga categorias de sistema; apaga só categorias de sistema obsoletas sem filhos nem placeholders.
- `PlaceholdersPage` e `categoria:findArvore` mesclam definições do registro com personalizados do banco. A abertura da página é só leitura.
- Remover `seedSistema`/`migrateSistema` (canais IPC e preload) e o seed duplicado em `database/index.ts` (v15/v16).
- **[alterado]** Sem limite de paginação em `categoria:findAll` (hoje herda o `limit = 100` de `BaseService.findAll`). `placeholder:findAll` já usa `listarTodos` na alteração local.
- Testes do service e dos handlers, incluindo a migration com caso ambíguo e colisão por maiúsculas.
- ~~Corrigir o snapshot `-v51.db` que já falha.~~ Feito na preparação.

### Fase 5: Specs e documentação
- Nova `spec/05 placeholder/registro_central.md`, cobrindo:
  - registro, formatos e regra de conteúdo;
  - escape e aliases de leitura;
  - **[novo]** gramáticas de leitura e criação, normalização de chave e tokens reservados;
  - **[novo]** `ResolvedorNatureza`, sessão de placeholders e local do resolvedor (`shared/` ou renderer);
  - regras de identidade do perito e persistência (categorias âncora).
- Atualizar `ciclo_placeholder.md`, `exportar_laudo.md`, `menu_contexto.md` e `categoria_placeholder.md` (este é um plano marcado como estado atual).
- Marcar `placeholder-pdf-bug.md`/`novo_layout.md` como históricos ou remover os trechos obsoletos.
- `nova_natureza_exame.md`: registrar o `ResolvedorNatureza` em `naturezas.ts`, o catálogo e a fixture de resolução. O teste cruzado garante o restante.
- `AGENTS.md`: incluir "placeholders → `src/shared/placeholders/registro.ts` e `referencia.ts`" na tabela de módulos centrais.
- Registrar no manifesto via `/spec`.

## Verificação (a cada fase)
- `npm run type-check`, `npm run lint`, `npm test`.
- **[alterado]** Golden HTML capturado na Fase 1 e atualizado ao fim de cada fase só com diferenças revisadas. Na Fase 3a, a diferença deve ser zero.
- Teste de resolução por fixture: uma REP de exemplo por natureza, com zero, uma e duas peças diferentes. Cada família de chaves tem valor esperado ou está numa lista explícita de "vazio permitido".
- **[novo]** Testes de guarda: nenhum regex de `{{...}}` fora de `referencia.ts`; toda natureza do formulário tem resolvedor.
- Casos de aceite:
  - REP B-602 com duas peças diferentes: inserir a segunda pelo menu e conferir o valor no laudo;
  - órgão solicitante na chave comum, na específica e na tabela, nas três naturezas;
  - laudo antigo com `{{perito.nome}}`, `{{rep_prazo}}` e `{{NUMERO_REP}}` abre resolvido, sem `XXX`;
  - **[novo]** cabeçalho com `{{pagina}}`/`{{totalPaginas}}` numera as páginas no PDF;
  - **[novo]** personalizado antigo com chave fora do padrão de criação continua resolvendo;
  - pacote do Drive com personalizado usado só no cabeçalho, e com personalizado de chave de sistema;
  - personalização por ocorrência, tabela editada e campo ausente preservados.
- No app (`npm run dev`):
  - página Placeholders completa, sem gravar nada ao abrir;
  - menu de contexto;
  - abrir e fechar laudo B-602, B-601 e I-801 sem editar (sem falsa pendência);
  - prévia e PDF com cabeçalho resolvido;
  - `<b>teste</b>` literal no PDF.

## Commits
- Um commit por fase, somente quando o usuário pedir. Fase 0 pode ir junto da Fase 1. **[alterado]** 3a e 3b em commits separados, para que a revisão da extração não se misture com mudança de comportamento.
- **[alterado]** O trabalho do plano é feito em `feature/registro-placeholders`. O que já existia foi commitado na retenção (ver "Registro de progresso").
