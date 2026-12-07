# Ciclo atual de placeholders

## Fonte canônica e resolução

Chaves, formatos, valores e persistência são definidos no [Registro central](registro_central.md).

O HTML salvo usa a chave canônica em `data-placeholder`, por exemplo `{{b602_arma_1_marca}}`. A resolução de valores na edição, IA e exportação parte da REP. Para B-602, a única adaptação dos dados persistidos é `projetarB602ParaLaudo()`, que prioriza `b602.pecas` e aceita arrays legados apenas na leitura.

`construirMapaPlaceholdersResolvidos()` descreve cada chave com valor, `preenchido` e formato `texto`/`html`/`html-inline`. O resumo de lacres de saída B-602 usa `html-inline` para combinar valores da REP com campos `XXX` reservados sem serializar a apresentação. O mapa evita que cada consumidor implemente seu próprio critério de ausência ou HTML estrutural.

## Visualização no editor

Ao abrir um laudo, a visualização padrão é `Dados da REP`; o usuário pode alternar para `Placeholders`. A troca é somente de apresentação, vale para editores único e por seção e não é persistida nem deve criar alteração de conteúdo ou entrada de undo.

No modo de dados, placeholder textual preenchido exibe o valor mantendo a âncora não editável. Valor ausente exibe `XXX` destacado. Para valor HTML, a âncora canônica é ocultada e a prévia é inserida como elemento irmão identificado por `data-placeholder-preview`; tabelas não são inseridas dentro do `span` da chave. No formato `html-inline`, a âncora recebe somente o fragmento resolvido; isso preserva campos reservados dentro de uma frase, como os lacres de saída B-602. No modo de chaves, a prévia é removida e a âncora volta a mostrar a chave.

Duplo clique em uma âncora azul ou em `XXX` âmbar elegível pela política de edição abre **Personalizar texto neste laudo**. O TinyMCE compacto aceita texto multilinha e formatação inline limitada, herdando a tipografia da ocorrência ao abrir. O recuo é um rascunho separado, aplicado ao parágrafo original junto com a personalização na mesma transação; cancelar não altera nenhum dos dois. O contrato está em `spec/05 placeholder/campo_reservado_xxx.md`. A personalização pertence somente à ocorrência e fica em `data-placeholder-personalizado-html` (HTML normalizado e codificado), com destaque violeta; a chave `data-placeholder` é preservada quando existe. A digitação não altera `initialValue` do modal. Salvar, reabrir, trocar o modo de visualização e atualizar a REP local mantêm o valor manual. Apenas uma ocorrência vinculada oferece **Restaurar valor da REP**, que pede confirmação, revalida a ocorrência, remove o atributo local e reaplica o valor do mapa já carregado, sem nova consulta ao GDL. `XXX` autoral sem chave permanece texto livre personalizado.

Os placeholders de concordância do perito vêm do registro central e valem também em templates personalizados. O resolvedor deriva suas formas do perfil validado na sessão; alterar o perfil afeta novas resoluções, não a prosa livre nem personalizações locais. Categorias e placeholders de sistema são somente leitura.

## Índice de placeholders

O menu do controle `Placeholders` da barra do editor também abre **Índice de placeholders**. Ao abrir, ele deriva as chaves únicas do conteúdo atual dos editores, inclusive alterações ainda não salvas, e combina cada chave com o campo da REP, o valor efetivamente resolvido e a ação de cópia `{{chave}}`. O campo vem do catálogo de campos específicos ou do mapa de campos comuns; a descrição cadastrada é fallback e chaves sem metadado são identificadas sem interromper a listagem.

Para valores HTML estruturais, o índice mostra a tabela em prévia e permite ampliá-la. Tabela personalizada vinculada no próprio laudo tem precedência sobre a tabela resolvida da REP, igual à exportação. A extração mantém o texto e o alinhamento horizontal de cada célula (`left`, `center`, `right` ou `justify`), procurando `style.text-align` ou `align` na célula e em seus ancestrais; a prévia compacta e a ampliada aplicam o mesmo alinhamento.

A extração usa `DOMParser`, ignora scripts, estilos e prévias transitórias e deduplica pela primeira ocorrência da chave. Se o HTML não puder ser analisado, procura chaves textuais como fallback; uma falha de valor ou tabela não impede os demais itens. O índice é estado derivado do renderer, não altera o HTML, a REP nem o GDL.

## Tabelas editáveis no laudo

Uma prévia HTML com tabela recebe `data-placeholder-preview-tabela="true"`, identificação **Dados da REP** e apresentação transitória azul suave. Na página Laudos, as células elegíveis são editáveis diretamente; não há Editar/Concluir. Cabeçalhos e células fixas continuam protegidos, e somente leitura bloqueia edição. Tabelas comuns do usuário não recebem esse tratamento.

`edicao-direta-laudo.ts` captura a assinatura da prévia depois de `LaudoPreparado`. Quando há mudança efetiva, `personalizarTabelaPlaceholder()` transforma a prévia em cópia local com `data-placeholder-tabela-personalizada="true"` e identidade persistente compartilhada com a âncora em `data-placeholder-tabela-personalizada-id`. Texto, exclusão e vínculo integram o mesmo undo. Preparação de controles ou troca de visualização sem edição não materializam a cópia. Fora da edição direta, o fluxo Editar/Concluir continua disponível.

**Restaurar dados da REP** só fica disponível na cópia personalizada: pede confirmação, remove a cópia e reaplica a resolução da REP local. A cópia pertence ao laudo, sem alterar REP/GDL. No modo de chaves fica oculta e a âncora reaparece; no modo de dados ocorre o inverso. Excluir a prévia inteira pela edição direta remove também sua âncora, impedindo reaparecimento ao reabrir.

Salvar conserva conteúdo e vínculo local, removendo `contenteditable`, controles e `data-placeholder-preview-id`, inclusive resíduos legados em tabelas já personalizadas. Exportação e contexto de IA usam a cópia local sem a âncora duplicada. As guardas de concorrência e a diferença entre preparação e edição ficam em [Editor](../03%20laudo/editor_texto.md) e [Padrão de elaboração](../03%20laudo/padrao/padrao_elaboracao.md).

## Exclusão e numeração de tabelas

O botão **Excluir** da prévia ou cópia personalizada pede confirmação e exclui, em uma transação de undo, somente a tabela selecionada e sua âncora vinculada; outras ocorrências da mesma chave permanecem. A ação é local ao laudo, sem alterar REP ou GDL. Undo permite recuperar durante a sessão, mas não há recuperação garantida após fechar e reabrir.

`numeracao-tabelas.ts` percorre tabelas efetivas na ordem física do laudo, inclusive entre seções, e corrige apenas o número de títulos iniciados por `TABELA N` em `<caption>` ou na primeira célula. Tabelas sem esse título e referências fora de tabelas não entram na sequência. A rotina preserva o restante do texto e a marcação inline; repetida sem mudança estrutural, não altera o DOM.

A conferência visual ocorre após exclusão, inserção, personalização, restauração, troca de modo e mutações estruturais de tabelas, sem substituir todo o HTML do editor nem executar a cada tecla. Uma prévia transitória recebe apenas a correção visível; títulos de tabelas manuais e personalizadas são sincronizados no estado canônico. Antes de gerar arquivos, a página confere novamente o conteúdo atual dos editores; o HTML final resolvido é renumerado uma segunda vez para que os títulos fixos do B-602 não reapareçam.

## Normalização e fronteiras

Antes de salvar, `removerFormatacaoPlaceholders()` remove prévias, controles transitórios e atributos de apresentação, restaura o texto da âncora a partir de `data-placeholder` e preserva o marcador persistido de supressão de bloco. Portanto, valores reais e HTML de prévia nunca devem substituir o contrato salvo. A personalização manual conserva a chave da ocorrência quando existe e seu atributo local codificado; a limpeza remove somente apresentação transitória.

A exportação também remove resíduos transitórios e resolve novamente a partir da REP apenas as ocorrências sem personalização local. Dados externos desconhecidos, inclusive campos GDL sem placeholder definido, permanecem preservados na peça, mas não viram HTML arbitrário.

## Verificação

Testes de utilitários, placeholders pendentes e exportação B-602 cobrem normalização, chaves indexadas, valores ausentes, prévias HTML e resolução de tabelas. `campos-reservados.test.ts` cobre a conversão local de `XXX` e o desligamento de placeholder pendente; `indice-placeholders.test.ts` cobre chaves únicas, valor pendente, precedência da tabela personalizada e preservação de alinhamento por célula; `exportacao-placeholders.test.ts` cobre o valor padrão personalizado no mapa de resolução. `numeracao-tabelas.test.ts` cobre títulos em caption e primeira célula, formatação inline, idempotência, prévias sem escrita sobre a âncora e exclusão de uma ocorrência.

Para diagnosticar gargalo da TABELA 2, o procedimento manual fica na aba **Logs > Desempenho**: iniciar a captura detalhada antes de abrir ou reaplicar o laudo, reproduzir uma unica insercao e exportar o CSV ao terminar. A operacao incremental registra somente contadores estruturais; `tabelaB602=true` identifica a tabela de material encaminhado e `fallback=true` informa que foi necessario reaplicar a visualizacao completa. A telemetria detalhada nao e ativada automaticamente pelo laudo nem pela captura assistida de diagnostico.

## Reaplicação após salvar

Depois que o salvamento do laudo conclui, `LaudosPage` compara o conteúdo atual com o enviado. Somente se não houver edição concorrente repõe o HTML canônico nos editores montados, reaplica a visualização escolhida e confere a numeração das tabelas sem registrar uma alteração no undo. Havendo diferença, preserva o DOM mais recente e mantém a pendência; a referência salva passa a ser o conteúdo efetivamente persistido. Isso vale para editor único e por seções. Se a reaplicação visual falhar, o salvamento permanece concluído: a página registra aviso e informa que a atualização visual falhou, preservando o conteúdo original. `apresentacao-placeholders.test.ts` cobre a restauração; conteúdo persistido e prévia continuam contratos distintos.

## B-601: projeção e descrições próprias

O B-601 usa projetarB601ParaLaudo() sobre o JSON local validado, com chaves b601_peca_N_*, tabelas de investigação/material e b601_resumo_lacres_saida. Este último é HTML inline e cita cada item uma vez, com XXX quando não há lacre. O menu usa a quantidade de peças, sem reutilizar os índices de armas do B-602. As descrições conjuntas de projéteis e estojos são HTML persistido do laudo, não prévias transitórias de placeholder: suas edições são preservadas até recriação confirmada. O contrato de agrupamentos, condições e figuras está em spec/03 laudo/b601.md.

## Consumidores de busca e tabelas balísticas

`criarCopiaVisualizacaoPlaceholders()` prepara uma cópia desconectada do HTML de seções sem editor montado, removendo prévias antigas e reaplicando o modo visual atual pelo mesmo processador de âncoras. A busca do laudo usa essa cópia como fallback para encontrar valores, chaves ou personalizações conforme a apresentação escolhida, sem gravá-la. Editores montados continuam sendo lidos diretamente. Navegação, cancelamento e limites ficam em `spec/03 laudo/editor_texto.md`.

O mapa B-602 oferece os lacres por item (`b602_peca_N_lacre_entrada` e `b602_peca_N_lacre_saida`, este ausente para cartucho) e três chaves calculadas para estojos: total por extenso, descrição e conclusão com concordância singular/plural. Tabelas B-601/B-602 carregam `data-tabela-laudo="balistica"`; a apresentação preserva palavras e ajusta larguras, e a saída pode dividir colunas em partes. Esse tratamento não transforma as prévias em fonte persistida: âncoras e personalizações continuam obedecendo às regras acima. Fontes de cálculo, adaptação de largura e segunda medição no PDF estão em `spec/03 laudo/exportar_laudo.md`.

## I-801: coleção de peças e placeholders do laudo

A REP persiste as peças em `campos_especificos.i801.pecas[]`. `shared/placeholders/resolvedores/i801.ts` projeta cada item para placeholders indexados `i801_item_N_*` e produz `i801_tabela_pecas` como HTML calculado para a coleção completa. Os campos indexados cobrem tipo, identificação, quantidade, medida, data de entrada, lacres de entrada e de saída e os valores condicionais usados pelo modelo: placa, chassi aparente/revelado, marca, modelo, número de série, cor, ano de fabricação e resultado PSA. Os itens adicionais permanecem acessíveis pela tabela, mesmo quando o template usa somente placeholders indexados do primeiro item.

Os dados vêm da REP local. Campos recebidos do GDL que ainda não têm mapeamento confirmado ficam em `extrasGdl`, são apresentados para revisão e não são resolvidos como valores do laudo automaticamente. Placeholders legados de numeração continuam sendo lidos para REPs antigas; a escrita atual da coleção ocorre em `i801.pecas`. A lista de chaves e as regras de autoria do modelo estão em `spec/03 laudo/templates_integrados.md`.
