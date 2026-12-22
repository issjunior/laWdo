# Menu de contexto e inserções do editor

## Escopo

`PlaceholderContextMenu.tsx` organiza a inserção de placeholders no TinyMCE. Ele recebe categorias e placeholders, a estrutura do tipo de exame atual e, na edição de laudo, os campos específicos da REP usados para dimensionar grupos repetíveis. O mesmo menu é usado nas páginas de laudos e templates. Categorias e placeholders comuns vêm do catálogo compartilhado, mesmo que a lista recebida não os traga.

Categorias gerais permanecem disponíveis em todos os exames. Categorias cujo id começa com `cat-exam-` são filtradas: somente a correspondente a `categoriaExameId` aparece. `EXAM_MENU_REGISTRY`, em `src/renderer/components/rep/exam-fields/index.ts`, relaciona o código do exame à sua estrutura de menu; B-601, B-602 e I-801 têm estrutura própria.

## Padrão do menu de exame

Vale para todas as naturezas:

- **Seções por assunto**, cada uma com ícone e sem cor própria. Tabela completa, totais e textos calculados ficam na seção do material a que se referem.
- **Itens repetíveis** (`plano: true`) aparecem direto na seção, abaixo dos campos agregados, sem nível intermediário. O rótulo traz o número e, quando conhecido, o tipo (`Item 1 · Pistola`).
- **Lacres** de entrada e de saída pertencem ao item. O item que não tem lacre de saída não oferece o campo.
- **Resumo dos lacres de saída**, quando a natureza o tem, é item direto do menu do exame (`direta: true`), após um separador.
- **Entradas com placeholder** mostram a descrição em destaque e a chave abaixo, menor; sem descrição, só a chave. Os submenus se alargam até o texto, com limite, e quebram a linha em vez de cortar.
- Categorias comuns são ordenadas pela descrição; no menu do exame vale a ordem da estrutura.

| Exame | Seções | Itens |
|---|---|---|
| B-601 | Dados da investigação, Material encaminhado, Resumo dos lacres de saída | `Peça N`, com os campos da peça, inclusive os dois lacres |
| B-602 | Dados da Investigação, Material Encaminhado, Cartuchos, Estojos, Armas, Resumo dos lacres de saída | `Item N` em Material Encaminhado, só com os lacres; `Arma N` em Armas, com os dados da arma |
| I-801 | Itens examinados | `Item N`, com os campos do item, inclusive os dois lacres |

No B-602, `listarItensLacreB602()` é a fonte dos itens do menu e do resolvedor, na ordem das linhas da tabela de material encaminhado. Cartucho não tem lacre de saída, pois é descartado após o exame; o mesmo vale para REPs antigas sem `b602.pecas`. As armas são contadas por `projetarB602ParaLaudo()`. O resumo de saída do B-602 cita armas e estojos.

Chaves concretas, como `{{b602_peca_2_lacre_saida}}`, não são cadastradas individualmente: valem pela definição base com `_N_` do [registro central](../05%20placeholder/registro_central.md). A chave guarda a posição, não a peça: excluir ou reordenar peças muda o item citado.

Na página de laudos, `LaudosPage.tsx` carrega e normaliza `campos_especificos` da REP vinculada, deriva `categoriaExameId` de `tipo_exame_codigo` e passa a estrutura e os dados ao menu. Em templates não existe REP concreta: B-601 e I-801 oferecem o item 1, e o B-602 não lista itens nem armas.

## Blocos condicionais

`EXAM_TOGGLES` fornece os blocos disponíveis para o tipo de exame. O TinyMCE registra `condbloco` quando recebe esse contexto e insere um wrapper `.cond-bloco[data-cond-bloco]` com título quando aplicável. Para B-602, funcionamento/eficiência e coleta de padrões por arma são acrescentados em tempo de execução.

Cada bloco recebe `data-cond-badge`, `data-cond-resumo` e `data-cond-instancia`. O resumo `Mostra quando: ...` permanece como metadado interno usado para identificar a condição em ações e diagnósticos; ele não é renderizado no cartão e não é copiado para o atributo `title`. Durante a normalização, o editor recalcula badge e resumo, remove qualquer `title` legado e garante uma identidade persistente única.

Os controles transitórios dos blocos pertencem ao editor, não ao menu de placeholders; na página Laudos a edição é direta, sem Editar/Concluir. O comportamento de proteção, edição, exclusão persistida e limpeza para saída está documentado em `spec/03 laudo/bloco_condicional.md` e `spec/03 laudo/editor_texto.md`.

## Tabelas resolvidas

Placeholders cujo valor é uma tabela HTML continuam sendo inseridos como âncoras de placeholder. No modo de dados, o editor cria a prévia fora do `span` canônico. Somente prévias de tabela recebem a apresentação comum de Dados da REP e as ações de restauração/exclusão conforme elegibilidade; tabelas comuns inseridas pelo usuário não são afetadas. O ciclo persistente está documentado em `spec/05 placeholder/ciclo_placeholder.md`.

## Preenchimento das tabelas B-601

Na página Laudos, TinyMceEditor registra menu-preenchimento-b601.ts quando existe laudoId. O contexto do clique no iframe é consumido por PlaceholderContextMenu.tsx, que substitui o menu de placeholders somente nos campos compatíveis dos quadros descritivos de projéteis e estojos. Cabeçalhos, identificadores, origem/procedência vinculada à REP, fotografias e demais locais conservam o menu anterior. Templates e cabeçalhos não recebem esse preenchimento.

| Ação | Atalho no editor |
|---|---|
| Marcar como Prejudicado | Ctrl + Shift + P |
| Marcar como Ausente | Ctrl + Shift + A |

O menu tem título Preencher célula(s), contagem das células selecionadas e opções curtas Prejudicado/Ausente, com ícones e atalhos alinhados em etiquetas de teclado. As duas opções ficam desabilitadas e o menu informa indisponibilidade quando a seleção não permite o preenchimento. A apresentação usa os componentes locais e tokens do tema.

Os atalhos também aparecem no grupo Tabelas B601 de AtalhosLaudoDialog, aberto pelo menu flutuante de Laudos. Atuam no editor em foco, no modo único ou por seções, e ficam suspensos enquanto há diálogo ou confirmação na página.

O clique aplica à célula apontada; se ela pertence à seleção múltipla de células, aplica à seleção inteira. Pelo teclado, um clique simples identifica a célula para os atalhos mesmo quando o conteúdo protegido não recebe o cursor do TinyMCE; selecionar o texto não é necessário. Sem referência de clique, usa a célula do foco/cursor e sua seleção. Essa referência fica apenas em memória por editor e é descartada ao clicar fora, navegar por teclado, trocar o modo ou recarregar/desfazer/refazer o conteúdo; alvos removidos não são reutilizados. Os rótulos do menu indicam quando há várias células. Uma célula incompatível ou sem permissão desabilita a operação inteira. A execução revalida presença, identidade do campo, valor capturado, modo e permissões, sem redirecionar a outro alvo se o contexto ficar obsoleto.

A operação aceita apenas Prejudicado ou Ausente, substitui os valores locais em uma transação de undo e não gera alteração quando todos já contêm o valor solicitado. Campos manuais usam preencherCampoReservado; seletores com texto livre seguem seu evento de alteração, preservando identidade e controles. A elegibilidade e as exceções de proteção seguem [B-601](b601.md). O foco retorna somente ao fechar o menu, inclusive no cancelamento, com editor.focus({ scrollToSelection: false }); o atalho restaura o foco após aplicar. Abertura/fechamento não preenchem campos nem representam salvamento.

## Extensão para outros exames

Um novo tipo de exame deve declarar sua `MenuSection[]` conforme o [padrão do menu de exame](#padrão-do-menu-de-exame), registrá-la em `EXAM_MENU_REGISTRY` e declarar no catálogo as definições que o registro central deve conhecer. A lógica dinâmica deve permanecer nos metadados do exame e nos helpers da própria feature, sem acoplar o menu a formatos brutos do processo principal.

A inserção só altera o HTML local do editor. Ela não cria nem modifica dados na REP ou no GDL.

## Inserção de figuras em laudos

A toolbar do laudo oferece **Inserir figura** na seleção capturada, usando o seletor do Painel de Ilustrações. Esse comando não é a inserção do painel ao final da seção ILUSTRAÇÕES. Instância e bookmark são revalidados antes de escrever; se o alvo deixou de existir, a operação falha sem escolher outro destino. O fluxo está em `spec/03 laudo/fluxo_ilustracao.md`.

## Reescrever seleção

Na edição de laudo, com trecho selecionado, o menu oferece **Reescrever seleção** e captura o trecho no clique direito. O item acompanha as sugestões do corretor quando há contexto de correção e não aparece no preenchimento das tabelas B-601. As regras estão em [Assistente IA](../06%20ia/painel_assistente_ia.md).

## Precedência do corretor ortográfico

`PlaceholderContextMenu` consulta `obterContextoCorrecao(editorId)` na abertura. Um contexto válido substitui o conteúdo do menu por sugestões e **Adicionar ao dicionário** (mais **Reescrever seleção**, quando há trecho selecionado); sem correção válida, usa o preenchimento B-601 quando reconhecido e, nos demais locais, os placeholders. `ItensMenuCorretor` invalida ações se o estado do corretor mudar e mantém feedback quando o texto não pode mais ser substituído. O foco de correção tem precedência sobre o de preenchimento ao fechar.

O editor compacto de personalização usa `MenuCorretorEditor`, com ID próprio e coordenadas convertidas do iframe para a página. Sem contexto de correção não abre esse menu. Configuração, guardas e limites estão em [Editor](editor_texto.md#corretor-ortográfico-local). O corretor não expande a elegibilidade do preenchimento Prejudicado/Ausente nem autoriza substituir âncoras de placeholder.
