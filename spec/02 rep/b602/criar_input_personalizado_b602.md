# B-602 no formulário de REP

## Estado canônico

O B-602 usa o mesmo formulário para criação manual e dados importados do GDL. Durante a edição, `REPsPage` mantém `PecaB602[]`; a escrita canônica é `campos_especificos.b602.pecas`. A leitura continua aceitando arrays legados, mas o fluxo ativo não os recria.

| Dado | Fonte durante a edição | Escrita canônica |
|---|---|---|
| dados de investigação | `REPFormData` | escalares de `b602` |
| peças | `PecaB602[]` | `b602.pecas` |
| órgão/unidade | `b602_solicitante_nome` | `b602.solicitante_nome` |
| metadados da consulta | `MetadadosIntegracaoGdl` | `integracaoGdl` |

`PecaB602` separa identidade local, origem manual/GDL, `codPecaGdl`, alteração local, tipo, campos comuns, personalizados e `extrasGdl`. Campos externos inesperados permanecem em `extrasGdl`; não devem virar campos de domínio sem confirmação explícita. Os metadados também podem registrar `origemSolicitacaoSelecionada` com `tipo`, `numero`, `dataDocumento?` e `iniciais?`; é histórico local da escolha feita na revisão, não uma escrita no GDL.

## Catálogo e formulário

`src/shared/catalogos/b602-gdl.catalogo.ts` é a fonte de verdade dos 19 tipos, aliases, campos, obrigatoriedade e opções. `PEÇA TESTE` (`771`) é excluída deliberadamente: não é oferecida nem importada.

Os campos comuns incluem identificação, quantidade, medida, descrição da quantidade, exame in loco, datas, lacres, código do vestígio, consumo/liberação e observação. `Nº Análises` é descartado por decisão funcional. Datas entram no formulário como `AAAA-MM-DD`; o normalizador aceita formatos brasileiros e ISO.

O editor dinâmico usa `texto`, `select`, `checkbox` exclusivo e `combobox`. `Marca da Arma` conserva fallback para texto livre. Para REVÓLVER, tanto `Marca da Arma` quanto `Tipo Acabamento` têm mapeamento GDL confirmado. A completude exige tipo reconhecido, quantidade positiva e todos os personalizados obrigatórios preenchidos.

## Importação e persistência

O main valida o JSON externo com Zod e `converterRepB602()` resolve o tipo por label/alias normalizado. Somente campos marcados como confirmados no catálogo vão a `personalizados`; os demais permanecem em `extrasGdl`. Selects e checkboxes aceitam código ou label e são convertidos ao código canônico; o combobox conserva o label.

`prepareForApi()` passa peças e metadados ao contexto de serialização; `b602Service` grava o formato canônico. Na leitura, peças passam por validação estrutural mínima e metadados por schema Zod. O nome legado `origensCandidatasSolicitacao` é aceito apenas na leitura e normalizado para `origensDisponiveis`.

Na revisão da consulta, BO, IP e Ofício são origens preferenciais. Caso o GDL forneça origens, mas nenhuma seja preferencial, a pessoa usuária deve selecionar uma candidata antes de aplicar. A revisão também permite optar pelos envolvidos, mas só os índices de 0 a 9 são preenchíveis automaticamente; os demais continuam visíveis e exigem preenchimento manual se necessários.

`mesclarPecasB602DoGdl()` usa `codPecaGdl` para preservar `idLocal`. Mesclar conserva valores locais não vazios e alterações locais; Substituir atualiza correspondências e pode remover peças GDL desmarcadas, sem remover peças manuais. Nenhuma dessas operações escreve no GDL.

## Integração com o laudo

`b602.pecas` é a origem persistida. Para consumidores legados do laudo, `projetarB602ParaLaudo()` produz visão determinística de armas, cartuchos, estojos e material encaminhado, com fallback de leitura dos arrays antigos. Preview, exportação, tabelas, placeholders e seções repetíveis devem consumir essa projeção, sem conversões independentes.

A projeção informa em `ditoNoOficioDigitado` a origem de `dito_oficio`. Nas peças, o campo recebe a identificação da peça, que não é o texto do ofício, e `b602_tabela_material_oficio` deixa a coluna pendente. Nos registros antigos preenchidos à mão (`material_enc`), o texto digitado é usado entre aspas; vazio, também fica pendente.

## Evidência, testes e limites

Os 19 tipos disponíveis têm round-trip confirmado por normalização, handlers IPC, SQLite e reabertura. A suíte também verifica o catálogo, a exclusão de `771`, a completude manual de cada tipo, a reconciliação, o editor, os modais e a serialização.

A rede GDL real e a validação em produção não são automatizadas. Fixtures são anonimizados; credenciais e dados sensíveis não entram em fixtures ou logs.

## Reaproveitamento com B-601

O formulário de peças e os dados de investigação usam os componentes compartilhados pecas-balistica.tsx e dados-investigacao.tsx. Tipos e opções comuns ficam em pecas-balistica.types.ts e balistica-opcoes.catalogo.ts; a coleção de marcas usa marcas-armas.catalogo.ts com vinculação por exame. O catálogo B-602 preserva os códigos, aliases, opções e regras próprios; o reaproveitamento não altera o contrato persistido b602.pecas nem instala o catálogo de 48 tipos do B-601 no B-602.

## Metadados e textos derivados de estojos

`DadosSolicitacaoGdl` admite `cidade?: string`, persistida nos metadados de integração e validada na reidratação. Ela identifica a cidade do órgão solicitante e não substitui `b602.local.cidade` nem cria campo obrigatório no formulário. Valores legados sem a propriedade continuam válidos. Extração e consumidores são descritos em `spec/08 gdl/api_gdl.md`.

O menu e o registro de placeholders oferecem `b602_total_estojos_extenso`, `b602_estojos_descricao` e `b602_estojos_conclusao` como valores calculados. Eles vêm das quantidades da projeção de estojos e do catálogo textual compartilhado, sem duplicar dados em `b602.pecas` ou acrescentar inputs técnicos. O template integrado B-602 v10 os consome; modelos e laudos anteriores não são reescritos pela troca do catálogo. Concordância, ausência e exportação ficam em `spec/03 laudo/exportar_laudo.md`.
