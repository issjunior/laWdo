# Conclusão dos laudos: concordância, lacres, tabela e seletor de eficiência

A conclusão dos modelos integrados passará a acompanhar a quantidade, as peças e os lacres de cada REP, em texto editável. O plano ainda não foi implementado e depende de autorização.

**Decisões do usuário**

| Tema | Decisão |
|---|---|
| Redação | Dois parágrafos: resultado e destinação |
| Seções | CONCLUSÃO e CONSIDERAÇÕES FINAIS separadas; os dois modelos B-601 ganham CONCLUSÃO |
| Eficiência | Seletor no próprio termo; parte da REP/GDL e pode ser alterado |
| "NÃO TESTADO" | Começa como não testada |
| Item c de cada arma | Sincronizado com a conclusão |
| I-801 | Trecho de lacre só quando houver lacre de saída |
| Dado ausente | `XXX`, com a formatação já existente |

## Situação atual

- **B-602** afirma sempre que "arma e munições recebidas (intactas) encontravam-se eficientes", mesmo sem arma ou com arma ineficiente. O item "c) Funcionamento e Eficiência" também é fixo em "eficiente".
- **B-601** (dois modelos) não tem CONCLUSÃO. **I-801** tem texto fixo e "xxx".
- O resumo de lacres repete o mesmo lacre por peça, conta linhas em vez de quantidade e, no B-602, ignora peças que não sejam arma ou estojo.

## Regras

1. **Regras comuns em um módulo, prosa em cada modelo.** Agrupar lacres, concordar gênero e número e montar a tabela é igual nas três naturezas; o resultado técnico não é.
2. A escolha do seletor vale para o laudo. Não altera a REP nem o GDL, que continua [somente leitura](../../.github/regras_seguranca.md#gdl-somente-leitura-com-exceção-temporária-da-listagem).
3. O GDL informa funcionamento **só das armas**. Para cartucho há apenas marca e calibre; por isso ele começa como "eficiente" e o perito confirma.
4. Dado ausente nunca é omitido nem presumido: aparece como `XXX`.

## Textos

`[ ]` indica o seletor.

**B-602, CONCLUSÃO**

> Concluídos os exames descritos neste laudo, constatou-se que a pistola (Arma "A") encontrava-se [eficiente] e que o revólver (Arma "B") encontrava-se [ineficiente] para a realização de disparos. Os três cartuchos encontravam-se [eficientes] para a realização de disparos. Os dois estojos, percutidos e deflagrados, encontravam-se ineficientes ao fim a que se destinam.

- Não testada: "a pistola (Arma "A") [não foi submetida a teste de eficiência]". "Para a realização de disparos" fica na última arma testada.
- Só outros materiais (ex.: carregador): "o material recebido é constituído por um carregador, com as características descritas neste laudo".

**B-602, item c de cada arma**

| Resultado | Texto |
|---|---|
| Eficiente | O atual |
| Ineficiente | "...encaminhadas para o exame. Não se observou o funcionamento normal de seus componentes. Nestas condições, verificou-se estar a arma [ineficiente] para a realização de tiros." |
| Não testada | "A arma [não foi submetida ao teste de tiro], razão pela qual não se atestou a sua eficiência." |
| Ausente | "...encaminhadas para o exame. Nestas condições, verificou-se estar a arma [XXX] para a realização de tiros." |

**B-601, CONCLUSÃO**

> Concluídos os exames descritos neste laudo, constatou-se que o material recebido é constituído por três projéteis e dois estojos, com as características descritas na seção DO EXAME.

Havendo arma ou cartucho, acrescenta a frase de eficiência com o seletor, citando "Item N".

**B-602 e B-601, CONSIDERAÇÕES FINAIS**

> O material examinado foi devidamente identificado, embalado e lacrado com {resumo}, conforme requerido pelos artigos 158-A a 158-F do Código de Processo Penal (Lei nº 13.964/2019), e encaminhado para a Central de Custódia da Polícia Científica do Paraná.

| Situação | {resumo} |
|---|---|
| Um lacre, uma peça | o lacre nº L001 |
| Um lacre, várias peças | o lacre nº L001, referente à Arma "A" e aos dois estojos |
| Lacres diferentes | os lacres nº L001, referente à Arma "A", e nº L002, referente aos dois estojos |
| Lacre ausente | os lacres nº L001, referente à Arma "A", e nº `XXX`, referente aos dois estojos |

**I-801, CONCLUSÃO**

> Procedido o exame das numerações identificadoras do automóvel de placa ABC1D23, bem como das superfícies que lhes servem de suporte, foram observados XXX.

Usa plural para vários veículos. O resultado continua `XXX`. A destinação é um segundo bloco, criado só se houver lacre de saída.

**Tabela de lacres** (botão direito, nas três naturezas)

| Descrição | Qtd | Lacre de entrada | Lacre de saída |
|---|---|---|---|
| Pistola (Arma "A") | 01 | E100 | L001 |
| Estojos | 02 | E100 | L001 |
| Cartuchos | 03 | E101 | - |

Uma linha por peça, repetindo o lacre compartilhado, com numeração automática `TABELA N`. Fica sempre disponível, não só com lacres diferentes.

## Dado ausente: `XXX`

Reutilizar o campo reservado existente, sem marcação nem estilo novos: `criarCampoReservado(chaveRep)` e `formatarNumeroLacre()` em [valores.ts](../../src/shared/placeholders/valores.ts). Com a chave da REP, o campo já traz o destaque e o aviso de qual dado falta.

| Dado ausente ou inválido | Resultado |
|---|---|
| Lacre de saída ou de entrada | nº `XXX` no texto e `XXX` na tabela, um por peça, sem agrupar pendentes |
| Quantidade vazia, zero ou inválida | "`XXX` cartuchos", com concordância no plural |
| Tipo da peça | `XXX` no lugar do nome, mantendo "Arma "A"" ou "Item N" |
| Funcionamento vazio, não reconhecido ou inexistente no cadastro (choque, pressão, pistolete) | Seletor em `XXX`, na conclusão e no item c |
| Tipo ou placa do veículo | "`XXX` de placa `XXX`" |
| Nenhuma peça para montar o texto | O placeholder inteiro vira `XXX`, como já ocorre hoje |
| Escolha gravada ilegível | Volta ao dado da REP; sem ele, `XXX` |

- **Não é ausência:** "NÃO TESTADO" tem frase própria, cartucho começa como "eficiente" e, na tabela, o lacre de saída do cartucho é "-", pois ele não retorna.
- **I-801:** sem nenhum lacre de saída, o bloco não é criado. Havendo ao menos um, os itens sem lacre aparecem com `XXX`.
- **Seletor pendente:** usa o estilo existente `seletor-tabela-pendente`. Na exportação sai o campo reservado, sem o controle.
- Preencher o dado na REP ou escolher no seletor elimina o `XXX`.
- **Lacuna atual na contagem ao concluir:** `identificarPendenciasConclusaoLaudo` lê o conteúdo salvo, em que o placeholder guarda só a chave. Por isso, um `XXX` vindo de placeholder não entra no aviso de pendências. Resolver os placeholders com `criarSessaoPlaceholders` antes de contar, em `handleUpdateStatus` ([LaudosPage.tsx](../../src/renderer/pages/LaudosPage.tsx)). O aviso passa a incluir campos pendentes de **qualquer** seção, também em laudos existentes; continua sendo possível concluir mesmo assim.

## Implementação

### 1. Módulo compartilhado: `src/shared/conclusao/`

- `pecas.ts`: item normalizado (chave, referência, código, quantidade, unidade, lacres, resultado) e mapa por código com singular, plural e gênero. Tipo informado mas fora do mapa vira "item/itens"; medida não unitária ou decimal mantém número e unidade.
- `lacres.ts`: agrupamento por lacre, resumo e linhas da tabela.
- `eficiencia.ts`: opções, valor inicial a partir de `funcionamento` (57, 56, 100) e frases concordadas.
- [numero-extenso.ts](../../src/shared/utils/numero-extenso.ts): parâmetro opcional de gênero (uma, duas, duzentas); o padrão continua masculino.
- Reutilizar `juntarComE`, `buildNumberedTable`, `MarcacaoTabela`, `projetarB602ParaLaudo` e `projetarB601ParaLaudo`.

### 2. Placeholders

- Novos em linha: `b602_conclusao_resultado`, `b602_arma_N_texto_eficiencia`, `b601_conclusao_resultado`, `i801_conclusao_veiculos`, `i801_resumo_lacres_saida` e `i801_destinacao_material`.
- Novos em tabela: `b601_tabela_lacres`, `b602_tabela_lacres` e `i801_tabela_lacres`.
- `b601_resumo_lacres_saida` e `b602_resumo_lacres_saida` mantêm a chave e passam a usar o módulo.
- Alterar os catálogos, o [registro](../../src/shared/placeholders/registro.ts) e os três resolvedores. Estender ao I-801 o ajuste de largura de `ajustarLayoutTabelas`.

### 3. Modelos

- Novas versões em `src/main/templates/integrados/`, sem alterar as publicadas: B-602 v13, B-601 v4, B-601 Local com Necropsia v6 e I-801 v3. Atualizar `catalogo.ts`.
- **Um único bloco condicional por seção**, com a variação dentro dos placeholders. Blocos separados para singular e plural não voltariam depois de removidos na sincronização. A exceção é a destinação do I-801.
- Sem `<div>` dentro do bloco. Não usar as condições de cartuchos ou estojos na CONCLUSÃO, pois a seção passaria a ser refeita a partir da REP e perderia edições.
- O item c do B-602 passa a usar `b602_arma_1_texto_eficiencia`. Não editar `TEXTOS_ESTOJOS_B602`, do qual versões publicadas dependem.
- **Item c na arma certa:** `_preservarBlocosPericiaisB602` ([laudo.service.ts](../../src/main/services/laudo.service.ts)) devolve o bloco antigo como estava. Ao preservar, ajustar as referências `b602_arma_<n>_` e `data-cond-bloco` à posição atual da arma, mantendo a escolha e o texto do perito. Sem isso, remover ou reordenar armas mostraria a eficiência de outra.

### 4. Condições dos blocos

- Em [secao-builder.service.ts](../../src/main/services/secao-builder.service.ts), criar `b602_conclusao_toggle`, `b601_conclusao_toggle` e `i801_conclusao_toggle` (há peça) e `i801_lacres_saida_toggle` (há lacre de saída preenchido).
- `b602_lacres_saida_toggle` mantém a regra atual (arma ou estojo) e acrescenta as demais peças cujo tipo admite lacre, **mesmo com o campo vazio**: nesse caso o bloco nasce com `XXX`.
- REPs antigas, sem `pecas`, continuam lidas pelas coleções `armas`, `estojos` e `cartuchos`, pois `listarItensLacreB602` não traz lacre de saída nesse formato.
- Registrar em `EXAM_TOGGLES` e `RESUMOS_FIXOS_BLOCO_CONDICIONAL`.

### 5. Seletor: `src/renderer/lib/seletor-eficiencia.ts`

- Reutiliza `prepararApresentacaoSeletorTabela` ([seletores-tabela-laudo.ts](../../src/renderer/lib/seletores-tabela-laudo.ts)) e segue o ciclo de `b601-campos-projetil.ts`.
- **Opções:** Eficiente, Ineficiente, Não testada (só armas) e Usar dado da REP, que descarta a escolha. Um seletor por arma e um para o conjunto de cartuchos.
- **Gravação:** atributo `data-eficiencia-escolhas` no placeholder, com a escolha por peça (`chaveOrigem`, não a posição). Só é gravado quando o perito escolhe, para não criar [falsa pendência](../problemas%20diversos/aviso_salvar_sem_edicao.md) ao abrir.
- **Frase refeita, não trocada:** mudar a opção altera a frase inteira. O valor do placeholder leva os itens em um atributo `data-*` e `eficiencia.ts` remonta a frase. A mesma função atende editor, exportação e contexto da IA; a exportação remove o atributo.
- **Sincronização:** a escolha é copiada para todos os placeholders de eficiência do laudo. No documento único, na mesma operação de desfazer. No modo por seções, `LaudosPage.tsx` atualiza também as seções não abertas e reconcilia após desfazer ou refazer.
- **Restaurar dados da REP** no bloco limpa a escolha das peças daquele bloco nos dois lugares.
- Texto personalizado por duplo clique prevalece e deixa de acompanhar o seletor até "Restaurar valor da REP". O diálogo lê uma cópia sem os controles, e o duplo clique no próprio seletor é ignorado.
- Aparece só em Laudos; fica oculto em leitura e no modo de chaves.

### 6. Botão direito

- "Tabela de lacres" ao lado do resumo nos menus do B-602 e do B-601. No I-801, seção nova com tabela, resumo e destinação.
- Se o lacre do I-801 for preenchido **depois** de criado o laudo, o perito insere a destinação por esse menu, pois a sincronização não recria blocos.

## Efeitos a conhecer

- A nova prosa vale para **laudos novos**. Laudos existentes seguem ligados à versão do modelo em que nasceram; cópias e modelos personalizados também não mudam.
- O resumo de lacres corrigido **aparece também em laudos existentes** que usam a chave. A forma continua cabendo após "lacrado com".
- "Consumida = Sim" em peças que não sejam cartucho não altera o texto.

## Validação

1. **Comandos:** `npm run type-check`, `npm run lint` e `npm test`. Testes que fixam versões e textos devem mudar; conferir cada diferença antes de atualizar.
2. **B-602 no Electron:** uma pistola; duas pistolas em uma linha; pistola e estojos no mesmo lacre; lacres diferentes; arma ineficiente, não testada e sem o campo; só cartuchos; só carregador.
3. **B-601 (dois modelos) e I-801:** projéteis e estojos; com arma; um e vários veículos, com e sem lacre.
4. **`XXX`:** cada linha da tabela de dado ausente, no editor, na tabela e na exportação. Conferir destaque, aviso e contagem ao concluir, e que tudo some ao preencher.
5. **Seletor:** trocar na conclusão e no item c, nos dois modos do editor; desfazer e refazer; salvar e reabrir; restaurar; exportar sem sobrar controle no documento.
6. **Sincronização:** duas armas com resultados diferentes, remover a primeira e conferir os dois textos; atualizar pelo GDL e manter a escolha; abrir REP antiga sem perder o bloco de lacres.
7. **Abrir e sair sem editar:** nenhum aviso de alteração pendente.
8. **Tabela:** numeração, largura e exportação.

**Antes do PR, com aprovação do usuário:**

- Testes de regressão do módulo de conclusão, do `XXX`, do seletor, das condições dos blocos e do menu.
- Atualização, via `/spec`, de [modelos integrados](../03%20laudo/templates_integrados.md), [bloco condicional](../03%20laudo/bloco_condicional.md), [menu de contexto](../03%20laudo/menu_contexto.md), [B-601](../03%20laudo/b601.md), [padrão de elaboração](../03%20laudo/padrao/padrao_elaboracao.md), [ciclo do placeholder](../05%20placeholder/ciclo_placeholder.md) e [registro central](../05%20placeholder/registro_central.md).

## Critérios de conclusão

1. Nenhuma conclusão afirma eficiência de **arma** diferente da registrada na REP ou escolhida pelo perito. Cartucho começa como "eficiente", por não haver esse dado na REP.
2. A conclusão e o item c nunca se contradizem, salvo texto personalizado pelo perito.
3. Todo dado ausente nesses textos aparece como `XXX` e entra no aviso ao concluir o laudo.
4. Cada lacre preenchido é citado uma única vez no texto, com todas as suas peças.
