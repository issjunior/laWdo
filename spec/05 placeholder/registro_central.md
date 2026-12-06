# Registro central de placeholders

Fonte única de chaves, formatos e valores para editor, menu, índice, IA, prévias, PDF, DOCX/ODT, backup e processo main. Os placeholders de sistema existem só no código; o banco guarda os personalizados.

## Módulos

| Módulo | Responsabilidade |
|---|---|
| `src/shared/catalogos/` (`placeholders-comuns`, `b601-placeholders`, `b602-placeholders`, `i801`) | Dados das chaves e categorias |
| `src/shared/placeholders/registro.ts` | Composição das definições, aliases, consulta e validação de chave |
| `src/shared/placeholders/referencia.ts` | Gramática única de `{{...}}` |
| `src/shared/placeholders/resolvedor.ts` | `montarValores()` (núcleo e naturezas) e `resolverValores()` (personalizados, formato, preenchimento) |
| `src/shared/placeholders/naturezas.ts` e `resolvedores/` | Um `ResolvedorNatureza` por exame (B-601, B-602, I-801) |
| `src/shared/placeholders/` (`tabelas`, `pendente`, `perito`, `escape`, `valores`, `tipos`) | Tabelas, rótulo de pendência, bloco do perito, escape e contratos |
| `src/renderer/lib/placeholders/aplicacao.ts` | Substituição no DOM e ajuste de largura das tabelas balísticas |
| `src/renderer/lib/placeholders/sessao.ts` | Sessão de uma operação |
| `src/renderer/lib/exportacao-placeholders.ts` | Perito da sessão, limpeza da superfície do editor e montagem do HTML de saída |

A pasta `shared/placeholders/` é pura: sem React, DOM, Electron ou Node. A montagem recebe tudo no `ContextoPlaceholders` e não lê sessão nem banco.

## Definições

`DefinicaoPlaceholder` declara `chave`, `descricao`, `rotulo`, `categoriaId`, `formato` (`texto`, `html`, `html-inline`), `origem` (`sistema` ou `pdf`), `exame`, `indexado` (chave base com `_N_`) e `aliases`.

- `aliases` são chaves antigas aceitas na leitura; não aparecem no menu nem podem ser criadas.
- `origem: 'pdf'` (`pagina`, `totalPaginas`) é resolvida pelo Chromium.
- `perito_especialidade` é reconhecida e reservada, mas não é listada: o cadastro de usuário não tem esse campo.

## Gramáticas

- **Leitura:** `{{` + conteúdo sem chaves + `}}`, com espaços aparados. É ampla para que personalizados antigos com acento ou espaço continuem resolvendo.
- **Criação:** `^[a-z0-9_]+$`, para chaves novas ou renomeadas. A chave existente fora do padrão pode ser mantida.
- A busca tenta a chave exata e depois ignora maiúsculas, aliases e índice numérico (`_2_` casa com `_N_`).
- Referência solta desconhecida fica literal. Âncora `data-placeholder` sem valor vira `XXX`.
- `{{ALIGN:...}}` é diretiva de layout do cabeçalho do PDF, não placeholder.

`placeholders-consistencia.test.ts` falha se surgir outra expressão regular de `{{...}}` fora de `referencia.ts`.

## Regra de conteúdo

- Valor `texto` é texto do cadastro à saída: `A < B`, `$&` e `<b>x</b>` chegam literais.
- Só formato `html`/`html-inline` declarado para valor produzido pelo sistema entra como marcação. Valor vindo do cadastro é sempre texto.
- A substituição faz uma passada sobre âncoras e nós de texto originais; o inserido não é varrido de novo. Atributos HTML não são substituídos.
- O valor de um personalizado é um modelo e pode referenciar outras chaves, até 5 níveis; ciclo vira `XXX`.
- Tabelas escapam células em texto; marcação interna usa `MarcacaoTabela`.
- A personalização por ocorrência é HTML do usuário e tem as próprias referências resolvidas.

## Núcleo e naturezas

O núcleo monta REP, solicitante, perito, datas e numeração. Quando há `campos_especificos`:

- **Órgão solicitante:** solicitante da REP, depois o informado no exame, depois o órgão importado do GDL. Vale para a chave comum, a específica e a tabela.
- **Autoridade solicitante:** a da REP; sem ela, a importada do GDL, em todas as naturezas.
- Dado do GDL que não seja texto é ignorado.

Os resolvedores rodam na ordem de `RESOLVEDORES_NATUREZA` e acrescentam no mesmo objeto, preservando o que já montaram se um falhar. Cada um age só sobre o próprio domínio; `LOC` usa apenas o núcleo. O B-602 usa `projetarB602ParaLaudo()`, também usada pela contagem de armas do menu. Um teste cruza `naturezas.ts` com o registro de `exam-fields`.

## Sessão e consumidores

`criarSessaoPlaceholders(contexto)` monta o mapa uma vez e expõe `mapa`, `aplicarEmHtml(html, fixos?)` e `comValores(substituicoes)`. Prévia e exportação de laudo, prévia da cópia do Google Drive e prévia de template usam a mesma sessão no cabeçalho, corpo e fechamento. O contexto da operação inclui largura útil (margens) e ambiente GDL; o ambiente define se as REPs do mesmo caso são aproveitadas no B-601.

A prévia de template resolve só o que tem valor; o restante continua visível como `{{chave}}`. O processo main usa `referencia.ts`, `registro.ts` e `perito.ts` diretamente.

## Identidade do perito

`montarBlocoPerito()` gera as chaves do perito para o mapa e para o retrato gravado em `apresentacao_json.perito`.

- Corpo: perito da sessão.
- Cabeçalho e fechamento de laudo: perito gravado no laudo. Dado ausente no retrato fica `XXX`, sem ser completado pelo usuário atual.
- Personalizado que referencia o perito segue a mesma origem do trecho.
- Retratos antigos com `perito.nome` e semelhantes são lidos por alias.

## Persistência

- `categorias_placeholders` conserva as categorias de sistema como âncoras de chave estrangeira, com IDs fixos de `CATEGORIAS_ANCORA`. Rótulo, cor e ícone vêm do código; não podem ser editadas nem excluídas. `cat-personalizados` é do usuário, mas não pode ser excluída.
- `placeholder:findAll` devolve os personalizados do banco e as definições de sistema (ID `sistema:<chave>`), sem limite de paginação. Abrir a página não grava nada.
- Create e update validam a chave e a categoria; valor é gravado como digitado e a descrição é limitada a 1000 caracteres.
- A migration v53 e a restauração do backup de configuração rodam `normalizarPersistenciaPlaceholders()`: removem cópias vazias de sistema, renomeiam os casos ambíguos para `<chave>_personalizado` e as colisões de maiúsculas com sufixo.
- A restauração de pacote de laudo renomeia personalizado com chave de sistema para `<chave>_importado_<id>` e remapeia as referências; linha de sistema sem valor é descartada.
- Categoria de sistema nova exige migration que chame `garantirCategoriasAncora()`.

## Verificação

`placeholders-golden.test.ts` (HTML exportado por natureza), `placeholders-resolucao.test.ts` (GDL e perito), `placeholders-previas.component.test.tsx`, `placeholders-seguranca.test.ts`, `placeholders-consistencia.test.ts`, `placeholders-gravacao.integration.test.ts` e `placeholders-banco-antigo.integration.test.ts` (fixture com o schema v14). Diferença revisada no golden: `npx vitest run src/__tests__/renderer/placeholders-golden.test.ts -u`.
