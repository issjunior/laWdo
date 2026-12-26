# Conclusão dos laudos: concordância, lacres, tabela e seletores de resultado

A conclusão dos laudos passará a acompanhar a quantidade, as peças, os resultados e os lacres de cada REP, em texto editável e igual em qualquer template. O plano ainda não foi implementado e depende de autorização.

Os itens a e b de cada arma e a preservação do texto do perito ao atualizar a REP estão no plano das [características da arma](caracteristicas_arma.md), que deve vir antes. Ordem recomendada: características da arma, lacres, conclusão.

**Andamento**

- [x] Plano avaliado e decisões registradas
- [ ] Etapa 1: lacres
- [ ] Etapa 2: conclusão e seletores

**Decisões do usuário**

| Tema | Decisão |
|---|---|
| Redação | Dois parágrafos: resultado e destinação |
| Seções | CONCLUSÃO e CONSIDERAÇÕES FINAIS separadas nas três naturezas; os dois modelos B-601 ganham CONCLUSÃO |
| Eficiência | Seletor no próprio termo; parte da REP/GDL e pode ser alterado |
| "NÃO TESTADO" | A frase aparece pronta, em cor própria, e conta como pendência até o perito confirmar |
| Cartuchos | Começam como "eficientes", com um seletor por linha da REP e a mesma cor e pendência |
| Itens c e d de cada arma | Sincronizados com a conclusão |
| I-801 | Seletor com frases prontas, incluindo remarcação e revelação; o inconclusivo indica o motivo, escolhido em lista; destinação só quando houver lacre de saída |
| Correções nos modelos e no código | As oito encontradas na avaliação foram aprovadas; a 1 e a 2 ficam no plano das características da arma |
| Dado ausente | `XXX`, com a formatação já existente |
| Frases automáticas | Sem edição geral, pois variam por gênero, quantidade, resultado e lacre; ajuste pontual por duplo clique |

## Situação atual

- **B-602** afirma sempre que "arma e munições recebidas (intactas) encontravam-se eficientes", mesmo sem arma ou com arma ineficiente. O item "c) Funcionamento e Eficiência" também é fixo em "eficiente" e cita munições "encaminhadas para o exame" mesmo sem cartuchos na REP. O item "d) Coleta de Padrões Balísticos" afirma a coleta para toda arma.
- **B-601** (dois modelos) não tem CONCLUSÃO. **I-801** tem texto fixo e "xxx".
- O resumo de lacres repete o mesmo lacre por peça, conta linhas em vez de quantidade e, no B-602, ignora peças que não sejam arma ou estojo.
- Quando o GDL não informa o Funcionamento de uma arma B-602, a importação grava "NÃO TESTADO" ([gdl-b602-normalizador.service.ts](../../src/main/services/gdl-b602-normalizador.service.ts)). As REPs salvas não distinguem esse valor de um teste realmente não realizado.

## Regras

1. **Comportamento comum em um módulo, prosa no código de cada natureza.** Agrupar lacres, concordar gênero e número, montar a tabela, redigir a destinação e controlar os seletores é igual nas três naturezas. Cada natureza fornece só as peças normalizadas e a prosa do resultado. Os modelos apenas inserem os placeholders, por isso o texto é o mesmo em qualquer template.
2. A escolha do seletor vale para o laudo. Não altera a REP nem o GDL, que continua [somente leitura](../../.github/regras_seguranca.md#gdl-somente-leitura-com-exceção-temporária-da-listagem).
3. **Sugestão não é resultado.** O GDL informa funcionamento só das armas; para cartucho há apenas marca e calibre. Cartuchos e armas "NÃO TESTADO" recebem um texto sugerido, que fica "a confirmar" até a escolha do perito.
4. Dado ausente nunca é omitido nem presumido: aparece como `XXX`.
5. Os itens c, d e a conclusão usam sempre o mesmo resultado para a mesma arma.

## Textos

`[ ]` indica o seletor.

### B-602, CONCLUSÃO

> Concluídos os exames descritos neste laudo, constatou-se que a pistola (Arma “A”) encontrava-se [eficiente] e que o revólver (Arma “B”) encontrava-se [ineficiente] para a realização de disparos. Os três cartuchos encontravam-se [eficientes] para a realização de disparos. Os dois estojos, percutidos e deflagrados, encontravam-se ineficientes ao fim a que se destinam.

- Não testada: "a pistola (Arma “A”) [não foi submetida a teste de eficiência]". "Para a realização de disparos" fica na última arma testada.
- Só outros materiais (ex.: carregador): "o material recebido é constituído por um carregador, com as características descritas neste laudo".
- **Cartuchos com o mesmo resultado** formam uma só frase. Com resultados diferentes, a frase identifica cada linha por marca e calibre:

> Os três cartuchos da marca CBC, calibre 9mm Luger, encontravam-se [eficientes] para a realização de disparos, e os dois cartuchos da marca Magtech, calibre .38 SPL, [não foram submetidos a teste de eficiência].

- Se marca e calibre não bastarem para distinguir as linhas, citar o item da tabela de cartuchos. Resultado misto dentro da mesma linha continua manual.

### B-602, item c de cada arma

| Resultado | Texto |
|---|---|
| Eficiente | O atual |
| Ineficiente | "...Não se observou o funcionamento normal de seus componentes. Nestas condições, verificou-se estar a arma [ineficiente] para a realização de tiros." |
| Não testada | "A arma [não foi submetida ao teste de tiro], razão pela qual não se atestou a sua eficiência." |
| Ausente | "...Nestas condições, verificou-se estar a arma [XXX] para a realização de tiros." |

O início muda conforme a REP: com cartuchos, "usando as munições de correspondente calibre encaminhadas para o exame"; sem cartuchos, "usando munições de calibre correspondente".

### B-602, item d de cada arma

| Resultado | Texto |
|---|---|
| Eficiente | O atual, com "Relatório de Coleta de Padrão nº `XXX`", sem o ano fixo "/2026" |
| Ineficiente | "Não foram coletados padrões balísticos, em razão da ineficiência da arma para a realização de tiros." |
| Não testada | "Não foram coletados padrões balísticos, uma vez que a arma não foi submetida ao teste de tiro." |
| Ausente | `XXX` |

O número do relatório é um campo próprio dentro da frase, preenchido diretamente. Digitar o número não personaliza o texto nem interrompe a sincronização.

### B-601, CONCLUSÃO

> Concluídos os exames descritos neste laudo, constatou-se que o material recebido é constituído por três projéteis e dois estojos, com as características e os calibres nominais, quando constatados, descritos na seção DO EXAME.

- O calibre é definido pelo perito no quadro do DO EXAME, e o dos projéteis é "provável". A conclusão aponta para o quadro e não repete o valor.
- Havendo arma ou cartucho, acrescenta a frase de eficiência com o seletor, citando "Item N".

### CONSIDERAÇÕES FINAIS, nas três naturezas

> O material examinado foi devidamente identificado, embalado e lacrado com {resumo}, conforme requerido pelos artigos 158-A a 158-F do Código de Processo Penal (Lei nº 13.964/2019), e encaminhado para a Central de Custódia da Polícia Científica do Paraná.

| Situação | {resumo} |
|---|---|
| Única peça da REP | o lacre nº L001 |
| Um lacre, havendo outras peças na REP | o lacre nº L001, referente à Arma “A” |
| Um lacre, várias peças | o lacre nº L001, referente à Arma “A” e aos dois estojos |
| Dois lacres | os lacres nº L001, referente à Arma “A”, e nº L002, referente aos dois estojos |
| Três ou mais lacres | os lacres nº L001, referente à Arma “A”; nº L002, referente à Arma “B”; e nº L003, referente aos dois estojos |
| Lacre ausente | os lacres nº L001, referente à Arma “A”, e nº `XXX`, referente aos dois estojos |

A referência só é omitida quando a peça é a única da REP. Com pistola e cartuchos, citar apenas o lacre daria a entender que os cartuchos também retornaram.

### I-801, CONCLUSÃO

> Realizado o exame das numerações identificadoras do automóvel de placa ABC1D23, bem como das superfícies que lhes servem de suporte, [resultado].

| Opção do seletor | Frase |
|---|---|
| Sem vestígios de adulteração | não foram observados vestígios de adulteração |
| Adulteração | foram observados vestígios de adulteração na [numeração do chassi] |
| Remarcação | foram observados vestígios de remarcação na [numeração do chassi] |
| Supressão | constatou-se a supressão da [numeração do chassi] |
| Supressão com revelação | constatou-se a supressão da [numeração do chassi], sendo revelada, após tratamento, a sequência 9BW000 |
| Supressão sem revelação | constatou-se a supressão da [numeração do chassi], não sendo possível revelar a sequência original |
| Inconclusivo | não foi possível concluir sobre a integridade das numerações, em razão de [corrosão da superfície de gravação] |
| Sem escolha | `XXX` |

- Um seletor de resultado por veículo ou peça, sempre iniciado em `XXX`, pois a REP não traz esse dado.
- **Numeração afetada:** segundo seletor, que aparece só quando a frase precisa dele: chassi, motor ou ambas, com a concordância ("nas numerações do chassi e do motor"; "sendo reveladas [...] as sequências"). Começa em `XXX`. No tipo motor, é preenchida sozinha.
- **Sequência revelada:** a do chassi vem do campo Chassi Revelado da REP. A do motor não existe na REP e é digitada no próprio laudo. Sem o dado, `XXX`.
- **Motivo do inconclusivo:** seletor iniciado em `XXX`, com texto livre para outros casos:

| Opção | Texto |
|---|---|
| Corrosão | corrosão da superfície de gravação |
| Impossibilidade de acesso | impossibilidade de acesso ao local da gravação |
| Danos na superfície | danos na superfície de gravação |
| Outro | texto digitado pelo perito |

- Chassi e motor do mesmo veículo com resultados diferentes: ajustar a frase por duplo clique.
- **Vários veículos com o mesmo resultado** formam uma só frase no plural. Com resultados diferentes:

> Realizado o exame das numerações identificadoras dos veículos, bem como das superfícies que lhes servem de suporte: no automóvel de placa ABC1D23, [não foram observados vestígios de adulteração]; na motocicleta de chassi 9C2ABC, [constatou-se a supressão da numeração do motor, não sendo possível revelar a sequência original].

- **Identificação:** placa. Se o tipo não tiver esse campo no catálogo (motocicleta, motor, bicicleta), usar chassi, número de série ou "Item N", nessa ordem.

### Tabela de lacres

Opcional, inserida pelo botão direito nas três naturezas.

| Item | Descrição | Qtd | Lacre de entrada | Lacre de saída |
|---|---|---|---|---|
| 1 | Pistola (Arma “A”) | 01 | E100 | L001 |
| 2 | Estojos | 02 | E100 | L001 |
| 3 | Cartuchos | 03 | E101 | - |

Uma linha por peça, repetindo o lacre compartilhado. Fica sempre disponível, não só com lacres diferentes. O título nasce como "TABELA 1 – LACRES", pois a numeração automática só reconhece títulos com dígito.

## Sugestão a confirmar

| Estado | Cor no editor |
|---|---|
| Dado da REP | Azul, existente |
| Texto alterado pelo perito | Violeta, existente |
| Dado ausente, `XXX` | Âmbar, existente |
| **Sugestão a confirmar** | **Rosa** (`#be185d` no tema claro, `#f9a8d4` no escuro), com sublinhado tracejado e a dica "Confirme o resultado" |

- **Vale para** cartuchos e armas "NÃO TESTADO". "Eficiente" e "Ineficiente" vindos da REP não pedem confirmação.
- **Confirmar:** escolher qualquer opção, inclusive a já sugerida. Hoje o seletor ignora a escolha igual ao valor atual; por isso, a sugestão é um valor interno distinto da opção confirmada.
- **Mudança na REP:** a escolha guarda o valor que a REP tinha. Se ele mudar depois, a escolha é mantida e volta a "a confirmar".
- **Texto personalizado:** se o perito alterou a frase e o resultado mudar depois, o texto é mantido e fica rosa, no lugar do violeta, até escolher "Manter este texto" ou "Restaurar valor da REP".
- **Ao abrir o laudo**, o estado é calculado sem gravar nada, para não criar [falsa pendência](../problemas%20diversos/aviso_salvar_sem_edicao.md).
- **Ao concluir**, o aviso separa "campos pendentes" de "resultados a confirmar". Continua sendo possível concluir mesmo assim.
- **Na exportação**, sai só o texto, sem cor nem marcação.

## Dado ausente: `XXX`

Reutilizar o campo reservado existente, sem marcação nem estilo novos: `criarCampoReservado(chaveRep)` e `formatarNumeroLacre()` em [valores.ts](../../src/shared/placeholders/valores.ts). Com a chave da REP, o campo já traz o destaque e o aviso de qual dado falta.

| Dado ausente ou inválido | Resultado |
|---|---|
| Lacre de saída ou de entrada | nº `XXX` no texto e `XXX` na tabela, um por peça, sem agrupar pendentes |
| Quantidade vazia, zero ou inválida | "`XXX` cartuchos", com concordância no plural |
| Tipo da peça | `XXX` no lugar do nome, mantendo "Arma “A”" ou "Item N" |
| Funcionamento vazio, não reconhecido ou inexistente no cadastro (choque, pressão, pistolete) | Seletor em `XXX`, na conclusão e nos itens c e d |
| Número do Relatório de Coleta de Padrão | nº `XXX`, preenchido no próprio laudo |
| Tipo do veículo | "`XXX` de placa ABC1D23" |
| Placa vazia, em tipo que tem o campo | "automóvel de placa `XXX`" |
| Resultado, numeração afetada ou motivo no I-801 | Seletor em `XXX` |
| Sequência revelada no I-801 | `XXX`; a do chassi vem da REP e a do motor é digitada no laudo |
| Nenhuma peça para montar o texto | O placeholder inteiro vira `XXX`, como já ocorre hoje |
| Escolha gravada ilegível | Volta ao dado da REP; sem ele, `XXX` |

- **Não é ausência:** "NÃO TESTADO" e cartuchos seguem a seção anterior. Na tabela, o lacre de saída do cartucho é "-", pois ele não retorna.
- **I-801:** sem nenhum lacre de saída, a seção CONSIDERAÇÕES FINAIS não é criada. Havendo ao menos um, os itens sem lacre aparecem com `XXX`.
- **Seletor pendente:** usa o estilo existente `seletor-tabela-pendente`. Na exportação sai o campo reservado, sem o controle.
- Preencher o dado na REP ou escolher no seletor elimina o `XXX`.

**Contagem ao concluir.** `identificarPendenciasConclusaoLaudo` lê o conteúdo salvo, em que o placeholder guarda só a chave. Por isso, um `XXX` vindo de placeholder não entra no aviso. Em `handleUpdateStatus` ([LaudosPage.tsx](../../src/renderer/pages/LaudosPage.tsx)), resolver os placeholders com `criarSessaoPlaceholders` antes de contar.

- Contar as sugestões a confirmar **antes** da limpeza da exportação. Ela remove a marca, e a contagem no resultado final daria sempre zero.
- O aviso passa a incluir campos pendentes de **qualquer** seção, também em laudos existentes.

## Implementação

### 1. Módulo compartilhado: `src/shared/conclusao/`

- `pecas.ts`: item normalizado (chave, referência, código, quantidade, unidade, lacres, resultado) e mapa por código com singular, plural e gênero, incluindo os tipos do I-801. Para as armas, reutiliza e amplia `b602-nomes-armas.catalogo.ts`, criado no plano das características da arma. Tipo informado mas fora do mapa vira "item/itens"; medida não unitária ou decimal mantém número e unidade.
- `lacres.ts`: agrupamento por lacre, resumo, parágrafo de destinação e linhas da tabela. Tem junção própria, com vírgula ou ponto e vírgula, pois `juntarComE` ficaria ambíguo com as referências.
- `resultado.ts`: opções por natureza, valor inicial, estado (confirmado, a confirmar ou pendente) e frases concordadas. Lê `funcionamento` (57, 56, 100).
- [numero-extenso.ts](../../src/shared/utils/numero-extenso.ts): parâmetro opcional de gênero (uma, duas, duzentas); o padrão continua masculino.
- Reutilizar `buildNumberedTable`, `MarcacaoTabela`, `projetarB602ParaLaudo` e `projetarB601ParaLaudo`. `projetarCartucho` passa a informar a identidade da peça, como já ocorre com as armas.

### 2. Placeholders

| Conteúdo | B-602 | B-601 | I-801 |
|---|---|---|---|
| Resultado | `b602_conclusao_resultado` | `b601_conclusao_resultado` | `i801_conclusao_resultado` |
| Destinação | `b602_destinacao_material` | `b601_destinacao_material` | `i801_destinacao_material` |
| Tabela | `b602_tabela_lacres` | `b601_tabela_lacres` | `i801_tabela_lacres` |
| Resumo de lacres | `b602_resumo_lacres_saida` (existente) | `b601_resumo_lacres_saida` (existente) | `i801_resumo_lacres_saida` |
| Itens c e d | `b602_arma_N_texto_eficiencia` e `b602_arma_N_texto_coleta` | - | - |

- Os resumos existentes mantêm a chave e passam a usar o módulo.
- Alterar os catálogos, o [registro](../../src/shared/placeholders/registro.ts) e os três resolvedores. Estender ao I-801 o ajuste de largura de `ajustarLayoutTabelas`.

### 3. Modelos

- Novas versões em `src/main/templates/integrados/`, sem alterar as publicadas: B-602 v14 (a v13 é a das características da arma), B-601 v4, B-601 Local com Necropsia v6 e I-801 v3. Atualizar `catalogo.ts`.
- **Um único bloco condicional por seção**, com a variação dentro dos placeholders. Blocos separados para singular e plural não voltariam depois de removidos na sincronização.
- **I-801 ganha CONSIDERAÇÕES FINAIS.** Como seção própria, ela é criada pela sincronização quando o lacre é preenchido depois do laudo. O comportamento foi conferido na montagem de seções, com a condição equivalente do B-602; falta validar no aplicativo.
- Sem `<div>` dentro do bloco. Não usar as condições de cartuchos ou estojos na CONCLUSÃO, pois a seção passaria a ser refeita a partir da REP e perderia edições.
- Os itens c e d do B-602 passam a usar `b602_arma_1_texto_eficiencia` e `b602_arma_1_texto_coleta`. Não editar `TEXTOS_ESTOJOS_B602`, do qual versões publicadas dependem.
- **Itens c e d na arma certa:** depende da [Etapa 1 das características da arma](caracteristicas_arma.md#etapa-1-preservar-o-que-o-perito-escreveu), que preserva a arma inteira e atualiza sua posição. A escolha do seletor acompanha a arma. Sem essa etapa, reordenar as armas mostraria o resultado de outra.

### 4. Condições dos blocos

- Em [secao-builder.service.ts](../../src/main/services/secao-builder.service.ts), criar `b602_conclusao_toggle`, `b601_conclusao_toggle` e `i801_conclusao_toggle` (há peça) e `i801_lacres_saida_toggle` (há lacre de saída preenchido).
- `b602_lacres_saida_toggle` mantém a regra atual (arma ou estojo) e acrescenta as demais peças cujo tipo admite lacre, **mesmo com o campo vazio**: nesse caso o bloco nasce com `XXX`.
- **Seção que perde a condição:** hoje `_reconciliarComBase` leva o título vazio para o fim do laudo. Remover o título quando o bloco sair e não restar texto do perito. Assim a seção também volta se o dado reaparecer.
- REPs antigas, sem `pecas`, continuam lidas pelas coleções `armas`, `estojos` e `cartuchos`, pois `listarItensLacreB602` não traz lacre de saída nesse formato.
- Registrar em `EXAM_TOGGLES` e `RESUMOS_FIXOS_BLOCO_CONDICIONAL`.

### 5. Seletor: `src/renderer/lib/seletor-resultado.ts`

- Reutiliza `prepararApresentacaoSeletorTabela` ([seletores-tabela-laudo.ts](../../src/renderer/lib/seletores-tabela-laudo.ts)) e segue o ciclo de `b601-campos-projetil.ts`.
- **Um seletor por** arma, linha de cartuchos e veículo ou peça do I-801.

| Seletor | Opções |
|---|---|
| Arma | Eficiente, Ineficiente, Não testada |
| Cartuchos | Eficientes, Ineficientes, Não testados, Aplicar a todas as linhas |
| I-801 | Resultado, numeração afetada e motivo, conforme as tabelas de textos |

- **Usar dado da REP**, em armas e cartuchos, descarta a escolha.
- **Cor:** classe `seletor-tabela-confirmar`, em `globals.css`. O prefixo `seletor-tabela` é necessário, pois só essas regras são copiadas para o editor.
- **Gravação:** atributo `data-resultado-escolhas` no placeholder, com a escolha, o valor da REP no momento e os complementos (número do relatório, numeração afetada, motivo e sequência), por peça (`chaveOrigem`, não a posição). Só é gravado quando o perito escolhe ou preenche.
- **Número do relatório, motivo "Outro" e sequência revelada do motor:** texto livre, no modelo do `data-valor-livre` já existente.
- **Frase refeita, não trocada:** mudar a opção altera a frase inteira. O valor do placeholder leva os itens em um atributo `data-*` e `resultado.ts` remonta a frase. A mesma função atende editor, exportação e contexto da IA; a exportação remove o atributo.
- **Sincronização:** a escolha é copiada para todos os placeholders de resultado do laudo. No documento único, na mesma operação de desfazer. No modo por seções, `LaudosPage.tsx` atualiza também as seções não abertas e reconcilia após desfazer ou refazer.
- **Restaurar dados da REP** no bloco limpa a escolha das peças daquele bloco em todos os lugares.
- Texto personalizado por duplo clique prevalece e deixa de acompanhar o seletor até "Restaurar valor da REP". O diálogo lê uma cópia sem os controles, e o duplo clique no próprio seletor é ignorado.
- Aparece só em Laudos; fica oculto em leitura e no modo de chaves.

### 6. Botão direito

- Seção **Conclusão** nas três naturezas, em Laudos e Templates, com resultado, destinação, tabela de lacres e resumo dos lacres. O resumo sai da posição atual no B-602 e no B-601.
- Os textos dos itens c e d ficam no grupo da arma, no menu do B-602.
- É por esse menu que modelos personalizados, clones e laudos existentes recebem o texto padronizado.

### 7. Etapas de entrega

1. **Lacres:** módulo comum, resumo, tabela, menu desses itens, contagem de `XXX` e correções 6 a 8.
2. **Conclusão:** resultado, destinação, itens c e d, seletores, cor, condições, correções 3 a 5 e novas versões dos modelos, publicadas uma única vez.

A segunda etapa concentra o risco, por causa dos seletores sincronizados. Separá-la permite usar os lacres antes.

## Efeitos a conhecer

- A nova prosa vale para **laudos novos**. Laudos existentes seguem ligados à versão do modelo em que nasceram; cópias e modelos personalizados também não mudam sozinhos.
- Ao inserir a nova conclusão em um laudo B-602 existente, em um clone ou em um modelo próprio, trocar também os itens c e d. Os textos antigos continuam fixos e podem contradizê-la.
- Resultado e destinação passam a ser editados por duplo clique, e não por digitação direta no parágrafo.
- O resumo de lacres corrigido **aparece também em laudos existentes** que usam a chave. A forma continua cabendo após "lacrado com". Exportar de novo um laudo concluído ou entregue pode gerar texto diferente do que já foi enviado.
- "Consumida = Sim" em peças que não sejam cartucho não altera o texto.

## Correções nos modelos e no código

Encontradas na avaliação e aprovadas para o plano.

| Nº | Onde | Problema | Correção |
|---|---|---|---|
| 1 | B-602, item a e título da arma | "Trata-se de PISTOLA(S) marca..." | Movida para as [características da arma](caracteristicas_arma.md) |
| 2 | B-602, item b | "Caracteristicas" sem acento | Movida para as [características da arma](caracteristicas_arma.md) |
| 3 | B-602, MATERIAL APRESENTADO | "Foi encaminhado... os seguintes materiais" | "Foram encaminhados", na v14 |
| 4 | I-801, DO EXAME | "da motocicleta" fixo; "constatou se" | Tipo da REP com artigo e "constatou-se", na v3 |
| 5 | I-801, PREÂMBULO | "o Perito" fixo; "veículo adiante descrito, recebidos" | Placeholders de tratamento e "recebido", na v3 |
| 6 | I-801, tabela de itens | "TABELA – ITENS EXAMINADOS" nunca é numerada | "TABELA 1 – ITENS EXAMINADOS" |
| 7 | [pendencias-conclusao-laudo.ts](../../src/renderer/lib/pendencias-conclusao-laudo.ts) | Conta o PREÂMBULO, que não tem número, e desloca em um a seção indicada no aviso | Usar `calcularNumeracaoSecoes` |
| 8 | Referências a `01 planejamento/`, pasta que não existe mais | `AGENTS.md` e `manifesto.json` a citam como spec, e a auditoria sugere criar documentos nela; `workflows_github_actions.md` aponta para um plano já removido | No `AGENTS.md`, descrever `01 plan/` como planos de implementação e progresso, fora das specs. Retirar o grupo do manifesto e a citação ao plano removido |

- As correções 3 a 5 valem para laudos novos.
- A correção 6 alcança também laudos existentes que usam a tabela.

## Validação

1. **Comandos:** `npm run type-check`, `npm run lint` e `npm test`. Testes que fixam versões e textos devem mudar; conferir cada diferença antes de atualizar.
2. **B-602 no Electron:** uma pistola sem cartuchos; duas pistolas em uma linha; pistola e estojos no mesmo lacre; lacres diferentes; arma ineficiente, não testada e sem o campo; só cartuchos; cartuchos com resultados diferentes; só carregador.
3. **B-601 (dois modelos) e I-801:** projéteis e estojos; com arma; um e vários veículos, com resultados iguais e diferentes, com e sem lacre; motocicleta, que não tem placa no catálogo; cada resultado, numeração afetada e motivo, com e sem Chassi Revelado.
4. **`XXX`:** cada linha da tabela de dado ausente, no editor, na tabela e na exportação. Conferir destaque, aviso e contagem ao concluir, e que tudo some ao preencher.
5. **A confirmar:** importar do GDL sem Funcionamento; confirmar a própria sugestão; mudar a REP depois da escolha; mudar o resultado com texto personalizado e usar "Manter este texto"; conferir a cor nos dois temas, a contagem no aviso e a ausência da marca na exportação.
6. **Seletor:** trocar na conclusão e nos itens c e d, nos dois modos do editor; preencher o número do relatório; desfazer e refazer; salvar e reabrir; restaurar; exportar sem sobrar controle no documento.
7. **Sincronização:** duas armas com resultados diferentes, remover a primeira, reordenar e conferir que a escolha do seletor continua na arma certa; atualizar pelo GDL e manter a escolha; preencher e apagar o lacre do I-801 com o laudo já criado; abrir REP antiga sem perder o bloco de lacres.
8. **Outros templates:** inserir conclusão, destinação e tabela pelo menu em um modelo clonado e em um laudo existente.
9. **Abrir e sair sem editar:** nenhum aviso de alteração pendente.
10. **Tabelas de lacres e de itens do I-801:** numeração, largura e exportação.
11. **Correções:** reler os textos no PDF, com perito e perita; conferir que o número da seção no aviso é o do laudo e que a auditoria de specs não sugere mais a pasta antiga.

**Antes do PR, com aprovação do usuário:**

- Testes de regressão do módulo de conclusão, do `XXX`, do estado a confirmar, do seletor, das condições dos blocos, da escolha do seletor por arma e do menu. A preservação do texto da arma é testada no plano das características da arma.
- Atualização, via `/spec`, de [modelos integrados](../03%20laudo/templates_integrados.md), [bloco condicional](../03%20laudo/bloco_condicional.md), [menu de contexto](../03%20laudo/menu_contexto.md), [B-601](../03%20laudo/b601.md), [padrão de elaboração](../03%20laudo/padrao/padrao_elaboracao.md), [nova natureza de exame](../03%20laudo/padrao/nova_natureza_exame.md), [ciclo do placeholder](../05%20placeholder/ciclo_placeholder.md) e [registro central](../05%20placeholder/registro_central.md).

## Critérios de conclusão

1. Nenhum resultado diferente do registrado na REP ou escolhido pelo perito aparece sem a marca "a confirmar".
2. A conclusão e os itens c e d nunca se contradizem, salvo texto personalizado pelo perito, que fica marcado quando o resultado muda.
3. Todo dado ausente nesses textos aparece como `XXX`, e todo `XXX` ou sugestão a confirmar entra no aviso ao concluir o laudo.
4. Cada lacre preenchido é citado uma única vez no texto, com todas as suas peças.
5. O mesmo placeholder gera o mesmo texto em modelo integrado, clonado ou personalizado.
