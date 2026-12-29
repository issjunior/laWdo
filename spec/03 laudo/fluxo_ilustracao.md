# Ilustrações no laudo

## Estado e responsabilidades

O HTML do laudo é a fonte das figuras inseridas. O Painel de Ilustrações combina imagens persistidas em `imagens_laudo` (arquivo local, metadados, legenda, origem e sequência) e imagens novas em estágio na memória do main, separadas por laudo. `imagem-laudo.service.ts` valida IDs e conteúdo, calcula hash e expõe imagens como data URI; o renderer não recebe caminho local.

| Estado | Fonte canônica | Consumidor principal |
|---|---|---|
| figura inserida | HTML (`figure.laudo-figure`) | editor, preview e exportação |
| imagem disponível | registro/arquivo persistido ou estágio em memória | `IlustracoesPanel` |
| imagem nova ainda não inserida | estágio em memória do main, com miniatura | painel integrado e destacado |
| imagem arquivada | `disponivel_painel = 0` | fora do painel; backup depende do uso no HTML salvo ou de vínculo de origem |

## Figuras geradas pelo croqui

A figura de um croqui entra como imagem comum do laudo (estágio, legenda, edição local e conclusão). `croqui_figuras` associa cada imagem à revisão do rascunho que a gerou. `figurasDeCroquiSubstituidas`, em `imagem-laudo.service.ts`, impede que versões anteriores de um croqui voltem ao painel: com o croqui fora do texto, só a mais recente fica visível. O fluxo completo está em [Croqui de acidentes de trânsito](../16%20ferramentas/croqui_transito.md).

## Edição local por ocorrência

O painel, a barra da figura e **Substituir figura** abrem `EditorFiguraDialog` para a imagem escolhida. A janela mostra a foto ao lado dos controles, ou acima deles em largura menor, e reúne quatro ferramentas:

| Ferramenta | Controles |
|---|---|
| **Ajustar imagem** | recorte com 8 alças, grade de terços, proporções Livre, Original, 3:2, 4:3 e 1:1 e tamanho em pixels; giros de 90°, **Endireitar** de −45° a +45° e campo de ângulo; espelhamento |
| **Luz e cor** | brilho, contraste, sombras, realces, saturação e nitidez, com slider, campo numérico e botão de zerar; tons de cinza e inversão de cores |
| **Marcações** | seta, círculo, retângulo e marcador numerado, com cor e espessura ou tamanho |
| **Texto** | textos com cor e tamanho |

- O giro mantém o recorte sobre a mesma parte da foto. As áreas vazias da rotação livre ficam brancas, e **Remover cantos brancos** recorta a maior área sem elas. **Remover recorte** volta à imagem inteira.
- O espelhamento age sobre o que está visível, em qualquer giro, e conserva a área recortada.
- O próximo marcador recebe o maior número mais um. Excluir um marcador não renumera os demais, que podem estar citados no texto do laudo.
- Recorte, marcações e textos aceitam arraste e setas do teclado; Shift aumenta o passo.
- Desfazer e refazer, **Ver original** e zoom de até 400% ficam sobre a foto. **Restaurar imagem** limpa todos os ajustes e usa a base local, sem novo download do GDL.
- Clique fora não fecha a janela, e sair com alterações pede confirmação. Falha ao aplicar mantém a janela aberta com os ajustes, para nova tentativa.

O resultado é uma nova ocorrência/derivação local: `imagem_origem_id` aponta para a base preservada durante a elaboração e `ajustes_json` registra os ajustes. A v40 adiciona essas colunas. O serviço valida ID, vínculo ao mesmo laudo, data URI e JSON antes de persistir; a base não pode ser excluída enquanto houver derivação. Duas figuras que usam a mesma foto podem ter ajustes independentes. A reconciliação do painel considera IDs de ocorrência, e o backup completo parte dos IDs utilizados no HTML salvo e inclui cada cadeia de `imagem_origem_id` enquanto o laudo não foi concluído. Na conclusão, os vínculos e os atributos `data-image-original-id` são removidos; uma reabertura edita a versão tratada. Apenas existir em `imagens_laudo` ou estar arquivada não garante inclusão. O filtro atua somente no snapshot, conforme `spec/14 backup/backup_usuario.md`. O teste `imagem-editada.integration.test.ts` cobre persistência/restauração local; `editor-figura.test.ts` e `editor-figura.component.test.tsx` cobrem geometria e interação da janela.

## Painel e legenda assistida

Upload e captura GDL entram no estágio em memória; a inserção prepara o arquivo persistido e a prévia do editor. O painel permite inserir, excluir, reordenar, ampliar e substituir figuras. Em cada item, o botão de geração de legenda fica entre Ampliar e Substituir, pois atua sobre aquela figura. A edição da legenda é enviada com debounce; quando a fila retorna um valor persistido diferente, o campo local é sincronizado para não conservar valor obsoleto.

Esse botão envia `operationId`, `laudoId`, `imagemId`, `modo: 'legenda'` e, quando escolhido, o modelo. O main valida vínculo, MIME, tamanho, privacidade e visão antes de carregar a imagem. A instrução e o limite de palavras são os de Modelos de IA (padrão: 15), e a legenda volta em uma única linha, sem prefixo.

A legenda gerada é aplicada à ocorrência quando o documento não mudou e não houve digitação durante a geração, com **Desfazer** no aviso por 15 segundos, que faz a mesma conferência. A aplicação não salva o laudo. Caso contrário, ou se o limite de palavras for excedido, a sugestão fica junto ao botão, editável, com **Aplicar**, **Copiar** e **Tentar novamente**. Operação em andamento oferece **Aguardar** ou **Cancelar operação**; modelo sem visão oferece um compatível do mesmo provedor. `useGeracaoLegendaIa.ts` e `AvisoGeracaoLegenda.tsx` são compartilhados com o seletor de figura, onde o texto apenas preenche a legenda antes da confirmação.

**Descrever com IA**, ausente em dummy, abre o Assistente com a figura indicada (ver [Assistente IA](../06%20ia/painel_assistente_ia.md)). Com a privacidade protegida, a legenda e a descrição ficam desabilitadas. `ilustracoes-panel-legenda-ia.component.test.tsx` cobre esses fluxos.

Substituição conserva operação única de undo: atualiza `src`, `data-image-id`, legenda, nota de tratamento e disponibilidade da fila. Atualização do HTML e arquivamento persistido continuam independentes; falha de arquivamento pode exigir correção posterior.

## Dock, janela e GDL

IA e Ilustrações ocupam docks direitos mutuamente exclusivos. O dock de Ilustrações varia de 320 a 720 px e persiste a largura integrada. O trilho e painel ficam sticky durante a rolagem do documento, com altura ajustada ao espaço visível da viewport; a lista de imagens mantém rolagem própria com `overscroll` contido. Ao abrir ou redimensionar quando não há espaço para editor (mínimo de 560 px), painel e trilho, o controlador recolhe o dock sem perder a largura salva ou desmontar o editor. As regras compartilhadas de layout ficam em `spec/04 layout/componentes_ui_base.md`.

A janela destacada reutiliza o painel e persiste somente dimensões, limitadas a 90% da área útil; pode coexistir com a janela de IA. O fluxo GDL recebe laudoId; o main resolve a REP e abre uma sessão temporária com ZIP para listagem, miniaturas e captura, sem baixar o ZIP novamente a cada seleção. Miniaturas não são o arquivo final. O cache de hashes e a exclusão visual de duplicatas ficam em spec/08 gdl/api_gdl.md. Mudanças em contratos exigem alinhar serviço, handler, `ALLOWED_CHANNELS`, preload, tipos, dock e janela.

O painel destacado não executa diretamente operações sobre imagens ou HTML. Ao carregar, envia `ready` e recebe um snapshot validado de `EstadoPainelFiguras`, com `sessaoId`, figuras do editor, devolvidas e protegidas. Toda operação que altera o documento usa `solicitarOperacao` com UUID, `laudoId`, sessão e operação permitida (entre elas `generateCaption`, `applyCaption`, `cancelAi` e `describeFigure`); a página revalida laudo e sessão antes de delegar ao mesmo controlador do painel integrado e devolve `ResultadoOperacaoPainelFiguras` no próximo snapshot. O painel só resolve a Promise cujo `solicitacaoId` corresponde, falha após 60 segundos (300 na geração de legenda, que pode incluir a reformulação) e rejeita pendências ao fechar. O main retransmite estado exclusivamente da janela principal para a destacada e ações exclusivamente no sentido inverso, depois de validar remetente e payload. Resultado inválido, janela destruída, sessão trocada ou mensagem obsoleta não altera documento nem estado local.

## Inserção, remoção e identidade

**Inserir figura** na toolbar captura a instância do editor e um bookmark da seleção. Abre o seletor no dock de Ilustrações, recolhe IA e reintegra o painel caso estivesse destacado. O seletor permite escolher imagem disponível, carregar arquivo local, ajustar imagem e legenda ou abrir a captura GDL. Confirmar cria uma derivação com novo ID e `imagem_origem_id`, mesmo sem recorte, preservando a base para outras ocorrências.

Antes de inserir, a página revalida instância, seção e bookmark; no editor único, o alvo precisa permanecer dentro do conteúdo de uma seção. Posição inválida não insere em outro local: o painel tenta excluir a derivação recém-criada e orienta selecionar novamente. Persistência, inserção no DOM e arquivamento são sequenciais; falha de compensação ou arquivamento não constitui rollback transacional. Após sucesso, a derivação é arquivada na fila e o HTML continua pendente até salvar o laudo.

O **+** do painel e **Inserir todas** têm outro destino explícito: o final de ILUSTRAÇÕES, criando a seção quando necessário. A fila visível exclui IDs presentes no editor; inserir todas prepara prévias sequencialmente, admite sucesso parcial e retorna os IDs efetivamente inseridos para atualizar a fila, com confirmação acima de 30. Miniaturas são carregadas em lotes de 30. Edição/substituição usa o índice da ocorrência para distinguir duas figuras da mesma imagem; o ID de arquivo isolado não identifica uma ocorrência ambígua.

Excluir uma imagem ainda usada pelo painel abre uma remoção guiada. A confirmação informa quantas ocorrências serão retiradas e que o laudo será salvo com as demais alterações pendentes. Durante o fluxo os editores ficam somente leitura. O controlador cria um checkpoint das seções, remove todas as ocorrências reais da imagem e salva uma única vez. Falha antes de confirmar a persistência restaura o checkpoint; depois de o main confirmar a gravação, alterações que já estavam pendentes continuam preservadas sem reintroduzir o HTML anterior. A imagem permanece disponível no painel durante a sessão para recuperação e continua protegida pelo histórico. `executarExclusaoGuiadaImagem()` (`features/figuras/exclusao-guiada-imagem.ts`) remove uma ocorrência por vez e exige que a contagem diminua; a página fornece ocorrências, remoção, salvamento e checkpoint. A operação `deleteFile` devolve `ResultadoExclusaoArquivoImagem` (`{ preservarNoPainel }`), validado por `ehResultadoExclusaoArquivoImagem()` também no retorno da janela destacada; com `preservarNoPainel` o painel não retira a imagem da fila. Dummy pede confirmação simples, usa a remoção de ocorrência do documento e não tenta excluir arquivo. ILUSTRAÇÕES desaparece apenas quando vazia e sem subseções: texto, tabela ou outra mídia impedem a remoção. No editor único a remoção participa do undo; no modo por seções a exclusão da seção pode oferecer **Desfazer** no toast.

Remover uma ocorrência do documento e excluir o arquivo são ações distintas. Ocorrências carregam `data-figure-id`, portanto duas figuras do mesmo `data-image-id` são localizadas pelo par imagem/ocorrência. O botão de remoção de uma figura em uso passa pelo fluxo guiado compartilhado da página de Laudos, independentemente da natureza do exame; não exclui diretamente o registro nem os bytes. Arquivos usados pelo HTML persistido, preservados pelo histórico da sessão ou marcados como base de uma derivação ficam protegidos contra exclusão permanente. Em `excluirImagemLaudo()`, a conferência da referência persistida, a verificação de derivações e a exclusão do registro ocorrem na mesma transação, na fila única do SQLite compartilhada com o salvamento; os bytes só são removidos depois do commit e quando não restar referência. Figuras removidas retornam à fila somente quando a remoção foi confirmada pelo controlador do documento.

`features/figuras/protecao-estrutura.ts` é o ponto central das regras de teclado que preservam a figura. Ele é registrado uma vez no `setup` do `TinyMceEditor` e vale para todos os editores, em qualquer natureza de exame e nos dois modos de edição. As regras evitam que o contenteditable divida ou mescle `figure` e `figcaption`, o que deixaria figura sem `<img>` ou legenda solta:
- imagem selecionada + Delete/Backspace remove a ocorrência inteira, pelo fluxo da página quando houver callback e, sem callback, por `removerOcorrenciaFigura`;
- Enter dentro da figura cria um parágrafo depois dela ou da tabela do par;
- Backspace no início da legenda, Delete no fim dela ou com o cursor fora da legenda dentro da figura não fazem nada;
- no bloco vizinho à figura ou ao par, uma linha vazia é removida e um bloco com texto não é mesclado;
- uma seleção que cruza a borda da figura é bloqueada com aviso, enquanto a edição restrita ao texto da legenda continua livre;
- na nota de tratamento, ou com o cursor ao lado dela, digitar, apagar, colar e recortar são bloqueados; digitar e apagar mostram um único aviso, que indica **Editar imagem**.

Novas proteções estruturais de figura entram nesse módulo.

`figura-html.ts` produz o markup compartilhado. A varredura TinyMCE ignora clones de resize e imagens já envolvidas, evitando duplicação. Mudanças de conteúdo e undo/redo sincronizam a numeração física entre editores montados; a montagem do HTML final também reindexa a sequência.

## Renumeração e restauração explícita de legendas

`figuras.ts` altera apenas o prefixo numérico de legendas existentes, preservando a marcação inline da descrição e sincronizando o `alt`. Renumerar não recria `figcaption` ausente ou vazio. A recuperação é acionada explicitamente por **Atualizar Figuras e Legendas**; reordenar a fila usa somente atualização normal.

A recuperação procura primeiro a descrição do `alt`, sem o prefixo Figura/Fig. Na ausência dela, consulta a legenda persistida somente para imagem não dummy cujo ID apareça uma única vez no documento. Consultas elegíveis usam `Promise.all`, sem limite próprio de concorrência. Depois de aguardar, a página relê o DOM e a contagem dos IDs; troca de laudo ou modo interrompe a aplicação, e legendas já preenchidas são preservadas. Sem descrição recuperável, cria apenas **Figura NN**, sem inventar texto. Editores montados usam transação de undo por editor; seções desmontadas são atualizadas no estado.

`ResultadoAtualizacaoFiguras` contém `restauradas`, `semDescricao`, `falhasConsulta` e `erro` opcional. Falhas individuais de consulta permitem resultado parcial e aviso. O painel integrado aguarda a Promise; o destacado envia `refreshHtml(true)` e aguarda `resultadoAtualizacao` na sincronização por até 15 segundos. Fechamento da janela rejeita a espera. O protocolo mantém uma espera local e não tem ID de correlação; timeout encerra a espera, não cancela o trabalho no editor.

`figuras-ocorrencia.test.ts`, `ilustracoes-secoes.test.ts`, `seletor-figura-dialog.component.test.tsx` e `layout-editor-laudo.component.test.tsx` cobrem helpers e fluxos simulados; janela destacada e redimensionamento real exigem verificação visual. `exclusao-guiada-imagem.test.ts` cobre remoção de todas as ocorrências com salvamento único e restauração apenas antes da persistência; `protecao-estrutura-figuras.test.ts` cobre as regras de teclado com DOM simulado; `ilustracoes-panel-rolagem.component.test.tsx` cobre a confirmação guiada e a remoção de dummy; `figura-painel.test.ts` cobre o contrato `preservarNoPainel`; `imagem-laudo-reconciliacao.test.ts` e `compactacao-figuras-laudo.test.ts` cobrem a disputa entre exclusão e salvamento na fila transacional. O comportamento real do contenteditable do Chromium ainda exige conferência manual no Electron.

## Acesso pelo documento e seleção de fotos

Clicar na imagem de uma figura real abre o dock integrado de Ilustrações, recolhe IA e reintegra o painel destacado, sem substituir a figura. Clicar na imagem de uma figura dummy mantém o pedido específico de substituição. Esses callbacks são fornecidos pelos dois modos de edição do laudo; outros consumidores do TinyMCE não ganham esse comportamento automaticamente.

No seletor em modo **substituir**, **Buscar REP** fica junto de **Carregar arquivo local**, mesmo quando já há imagens na fila. Ao carregar a Lista de Fotos da REP, `GdlImagensRepModal` pré-seleciona os arquivos com `provavelImagem` e sem `status`. A seleção pode ser revista antes da captura; não representa download/persistência automática e não inclui itens com status impeditivo.

`gdl-imagens-rep-modal.component.test.tsx` e `seletor-figura-dialog.component.test.tsx` cobrem seleção inicial e acesso à busca com fila preenchida. `ilustracoes-panel-rolagem.component.test.tsx` e `painel-lateral-redimensionavel.component.test.tsx` verificam a estrutura de rolagem e o trilho com acesso aos atalhos; interação real entre iframe, dock e janela destacada exige smoke manual.

## Barra de ações sobre a figura

Nos dois modos de edição do laudo, passar o mouse sobre uma figura mostra uma barra no topo da imagem. `TinyMceEditor` só a registra quando recebe `controlesFigura`, fornecido por `LaudosPage`; templates e cabeçalhos não a exibem.

| Ação | Foto real | Exemplo | Execução |
|---|---|---|---|
| **Ampliar** | sim | não | `VisualizadorFiguras`, sem abrir o painel |
| **Gerar legenda com IA** | sim | não | painel, na ocorrência escolhida |
| **Descrever com IA** | sim | não | Assistente IA |
| **Substituir figura** / **Selecionar foto** | sim | sim | seletor do painel |
| **Editar imagem** | sim | não | `EditorFiguraDialog`, pelo painel |
| **Reorganizar figuras** | em tabela elegível | em tabela elegível | menu da própria barra |
| **Remover** | sim | sim | retira somente a ocorrência, após confirmação |

`registrarBarraFigura()` (`features/figuras/barra-figura.ts`) acompanha o ponteiro no iframe, e `BarraFiguraLaudo.tsx` desenha a barra em portal na página. Nada é inserido no HTML do laudo: mostrar ou ocultar a barra não gera pendência nem nível de desfazer. Ela permanece com o ponteiro sobre si ou com o menu aberto e se oculta ao sair, clicar no documento, digitar, rolar, redimensionar, desfazer/refazer ou alternar a tela cheia. Não aparece em somente leitura nem sobre imagem em processamento.

As ações que dependem do painel chegam a `IlustracoesPanel` como um único pedido `PedidoFiguraPainel` (`acao`, `imagemId`, `ocorrenciaId`), abrem o dock integrado e, como **Descrever com IA**, encerram a tela cheia antes. Com a privacidade protegida, somente as duas ações de IA ficam desabilitadas.

`VisualizadorFiguras.tsx` é a ampliação com lupa compartilhada pela barra e pelo painel. Só visualiza: carrega a imagem armazenada ou em estágio, mais detalhada que a prévia do editor, e, se a carga falhar, avisa e mantém a prévia.

## Organização da tabela de figuras

**Reorganizar figuras** vale para qualquer natureza de exame e monta a tabela com, no máximo, duas figuras por linha. Cada linha organizada tem um destes formatos:

| Formato | Estrutura | Tamanho |
|---|---|---|
| par | duas células | metade da largura para cada figura |
| **Largura média** | célula com `colspan=2` e linha com `data-figura-linha="metade"` | o mesmo de uma figura do par, centralizada |
| **Largura máxima** | célula com `colspan=2` e linha com `data-figura-linha="inteira"` | toda a largura disponível |

`obterAcoesReorganizacao()` (`features/figuras/documento.ts`) é a única fonte das opções do menu:
- par: **Uma figura por linha**, **Usar só uma figura** (somente quando há exemplo, que é retirado) e **Adicionar figura abaixo**;
- figura única: **Largura média**, **Largura máxima**, **Juntar com a de cima**, **Juntar com a de baixo** (quando a linha vizinha também tem figura única), **Adicionar figura ao lado** e **Adicionar figura abaixo**.

A figura adicionada é um exemplo e conta como pendência na conclusão até ser preenchida ou removida. A opção não aparece em figura solta, em tabela que não tenha duas colunas ou tenha células mescladas na vertical, em linha com texto ou outro conteúdo junto da figura, em prévia de placeholder que não seja tabela, nem com imagem da tabela em processamento.

`reorganizarFiguras()` move os próprios nós, preservando identidade, ordem, legendas e título da tabela. `reorganizarFigurasNoEditor()` a executa em um único passo de desfazer, renumera as legendas e, em tabela vinda de placeholder, personaliza antes a tabela. A página a executa na mesma fila das demais operações de figura.

As linhas marcadas usam o quadro dos pares: altura percentual em `data-altura-par-figuras` e ajuste em `data-ajuste-visual-par`, controlados pelo painel por linha. A altura vai de 67% a 150% da largura da figura; em largura máxima, começa em 67% e é limitada a 125%, para caber na folha. `normalizarParesFiguras()` é idempotente. Uma figura única sem `data-figura-linha`, como a que sobra ao remover a outra do par, só é centralizada e conserva o tamanho natural até o perito escolher uma largura; abrir um laudo não acrescenta o marcador. Remover a figura única dimensionada retira a linha; se era a última, a tabela sem título também sai, e a que tem título permanece com a célula livre.

`reorganizar-figuras.test.ts` cobre ações, retornos, sequências variadas, remoção e o repasse à exportação; `barra-figura.component.test.tsx` cobre ações por tipo de figura, saída da tela cheia e ausência de alteração no HTML ao passar o mouse. A posição da barra e a passagem do ponteiro entre iframe e página exigem conferência no Electron.

## Estágio, persistência e limpeza

imagem-laudo.service.ts mantém bytes originais e miniatura de até 300 px no maior lado em memória, com limite global de 256 MiB para o estágio. Listar/obter/descartar estágio não grava em SQLite. Os canais ilustracoes:estagiar-imagem, listar-estagio, obter-imagem-estagio e descartar-estagio sustentam esse fluxo; preparar-insercao promove a imagem ao armazenamento e gera a prévia. Se falhar a geração depois da promoção, tenta excluir a imagem persistida; o estágio só é retirado após sucesso. O renderer usa resumos/miniaturas e solicita a imagem completa para ampliar ou editar.

O armazenamento por bytes conserva as fotos GDL originais durante a elaboração. A antiga redução para JPEG de 1600 px/qualidade 82 serve somente para reconhecer hashes legados no fluxo GDL. A saída para PDF usa o perfil `perfil_figura_laudo`: Máxima economia (1024 px/JPEG 62, padrão), Compacto (1280/70), Equilibrado (1600/78) ou Nítido (2048/85). O maior lado nunca é ampliado; transparência exige PNG e a conversão só prevalece quando diminui os bytes. Na transição para Concluído, o main compacta as figuras referenciadas pelo HTML salvo, mantém esses registros, elimina os demais registros do laudo e rompe os vínculos de origem; os arquivos antigos sem referências são removidos após a transação. A reabertura usa as figuras tratadas; originais GDL podem ser consultados novamente pelo fluxo Buscar REP. Uma limitação atual é que atualizarLegenda/atualizarOrdem escrevem somente em SQLite: para imagem ainda apenas estagiada, a edição visível no renderer não atualiza os metadados guardados no estágio. Não presumir persistência dessas alterações antes da promoção.

A migration v48 adiciona imagens_laudo.temporaria_sessao INTEGER NOT NULL DEFAULT 0. Novos registros entram com 1; os antigos permanecem 0. O marcador torna o registro elegível para limpeza, sem substituir a conferência do HTML salvo. ilustracoes:encerrar-sessao descarta o estágio e remove somente imagens marcadas sem referência no conteúdo persistido nem em sua cadeia de imagem_origem_id. A mesma limpeza roda na inicialização; erro é registrado sem impedir a abertura do aplicativo. Exclusões de registros são transacionais por laudo; arquivos são removidos depois e somente sem referências restantes. Não remove indiscriminadamente a fila legada nem trata HTML ainda não salvo como preservação. Fechar sem salvar pode remover fotos novas e derivações que só existiam no rascunho.

## Prévia adaptativa e saída

ImagensPage.tsx, em /imagens no menu de configurações, separa **Figura do laudo e PDF**, **Prévia no editor** e **Envio para IA**. Cada grupo lê e salva a própria preferência; as opções são cartões ordenados da maior resolução para a menor, ao lado de uma comparação do grupo com desenhos SVG sobrepostos do maior limite ao menor e destaque da escolha. Em largura estreita, a comparação fica abaixo das opções. A ilustração é demonstrativa, não mede qualidade nem MB; Original da IA aparece como contorno tracejado de tamanho variável. `perfil_figura_laudo` é texto validado com padrão Máxima economia. `perfil_previa_editor` permanece texto validado: economico (480–640 px, padrão), equilibrado (640–960 px) ou nitido (960–1280 px), medidos no maior lado. Preferências válidas já salvas continuam prevalecendo, sem sobrescrita automática. prepararImagemEditorLaudo() usa o maior tamanho CSS vezes a densidade limitada a 1–4, contido no intervalo do perfil, sem ampliar a imagem original. PNG/GIF produzem prévia PNG; demais formatos, JPEG de qualidade 80. A IA oferece também Muito econômica (384 px/JPEG 60), independente dos outros grupos. Miniaturas, prévias e arquivos de impressão têm finalidades distintas.

Inserção e substituição gravam data-imagem-previa="true" no figure. Redimensionamento solicita nova prévia segundo as dimensões exibidas. Ao salvar, compactarFigurasParaEditor() substitui data URIs grandes de figuras reais identificadas por uma prévia de até 960 px somente se menor; usa cache por ID na operação. Ignora dummy e figuras já marcadas; se não obtiver recurso local mantém o HTML recebido. Compactação não transforma a prévia no original.

Para PDF/DOCX/ODT, resolverImagensImpressaoLaudo() busca cada ID marcado em ilustracoes:obter-imagem-impressao, remove o marcador da cópia de saída e exige recurso válido do mesmo laudo. O main confere SHA-256 do arquivo e prepara a resolução proporcional de impressão. Não modifica HTML salvo nem substitui o arquivo local. Testes existentes: imagem-laudo-previa.integration.test.ts, imagem-laudo-limpeza.integration.test.ts, compactacao-figuras-laudo.test.ts e imagens-impressao-laudo.test.ts; colagem, arraste, resize e janela destacada ainda exigem smoke visual.

## Limites de compactação e falhas na conclusão

tratarFigura() só escolhe a conversão quando os bytes codificados são menores que a entrada. Os limites dos perfis são alvos: o fallback aos bytes de origem pode conservar dimensões superiores ao limite. A decisão de PNG usa o canal alfa do bitmap tratado, não apenas a extensão. obterImagemImpressaoLaudo() aplica o perfil a uma cópia e depois respeita a largura de impressão de 1–3000 px; obter PDF não regrava a imagem armazenada.

A conclusão usa o HTML persistido, valida as figuras selecionadas e prepara arquivos antes de atualizar registros. Os IDs usados permanecem com imagem_origem_id/ajustes_json nulos e disponivel_painel/temporaria_sessao zerados. A transação do handler reúne essas alterações, conteúdo e status de laudo/REP. Arquivos novos podem permanecer órfãos no rollback; exclusão dos antigos ocorre após commit e falhas são registradas sem invalidar a conclusão. Não há restauração automática dos bytes descartados ao reabrir; nova exportação ou conclusão pode tratar novamente os bytes disponíveis. imagem-laudo-previa.integration.test.ts cobre prévia, limite de impressão e retenção na conclusão com recursos simulados, sem substituir inspeção da qualidade real.

## Imagens no BKP individual

A exportação do BKP percorre as referências `data-image-id` do HTML salvo, ignorando subárvores dummy, e inclui cada figura usada e sua cadeia de `imagem_origem_id`. O caminho real deve permanecer sob `userData/imagens/laudos`; arquivo ausente, fora dessa raiz, com tamanho divergente, hash divergente ou ciclo na cadeia impede a criação. Imagens disponíveis no painel sem uso ou vínculo de origem não entram.

Na importação, cada imagem e vínculo de origem recebe novo ID, os bytes são copiados para uma pasta exclusiva do laudo e o hash é conferido antes da transação. O HTML, as seções e as peças têm as referências remapeadas. Ao substituir um laudo, os registros anteriores são removidos na transação; os arquivos antigos só são apagados depois do commit quando não restar referência. Falha antes do commit remove a nova pasta, enquanto falha na limpeza posterior é registrada e não desfaz a importação.

## Processamento isolado e cache de derivados

`processador-imagens.service.ts` centraliza a transformação de JPEG/PNG/GIF/WebP em um utilityProcess iniciado sob demanda após app.ready, com sharp 0.35.5. O main mantém autorização, arquivos, banco e estágio; o auxiliar recebe bytes e parâmetros tipados/validados, sem canais genéricos ou acesso ao banco. O primeiro quadro de imagens animadas é usado. Sharp aplica orientação EXIF e limita entradas a 100 megapixels e 50 MiB.

A fila admite uma tarefa ativa e até 30 pendentes, com limite adicional de 256 MiB de entradas retidas. Prévia/figura tem prioridade sobre miniaturas. Pedidos idênticos compartilham transformação; cada consumidor conserva seu contexto. Timeout de 30 segundos interrompe o auxiliar; erro de processo ou resposta inválida rejeita a tarefa, sem repeti-la automaticamente. Nova solicitação pode iniciar outro auxiliar. Encerramento da sessão/webContents invalida o contexto e cancela pedidos; o processo termina com o aplicativo.

BMP de 24/32 bits sem compressão usa leitura limitada do bitmap e nativeImage no main, na mesma fila. Outros BMPs são recusados com orientação para conversão. Esse caminho de compatibilidade e o cálculo de hash JPEG legado GDL continuam síncronos; não presumir que todo custo de imagens foi isolado.

O cache usa hash dos bytes de origem, finalidade, dimensões, qualidade e versão do processador. Memória: LRU de 64 MiB; disco: 256 MiB e até 1.000 entradas, com gravação atômica e checksum. Cache corrompido/indisponível é ausência e não impede usar a origem. Derivados não são dados canônicos. O painel evita pedidos repetidos de lotes em andamento e ignora respostas de outra geração/laudo. Miniaturas e prévias continuam transitórias e não devem gerar pendência, mudar undo ou integrar HTML persistido por si mesmas.

Antes de concluir, `prepararConclusaoImagensLaudo` valida hashes e transforma as figuras fora da transação. `concluirImagensLaudo` revalida conteúdo, conjunto e metadados; mudança durante a preparação interrompe a conclusão. Arquivos são escritos atomicamente, registros/status mudam na transação e falha tenta limpar apenas derivados sem referência. A limpeza de originais continua posterior ao commit. Impressão reutiliza derivados por perfil/largura, sem alterar os originais durante a elaboração.

Regressões: `sqlite-concorrencia.integration`, `sqlite-recuperacao`, `processador-imagens-{fila,cache,real,servico}`, conclusão de figuras e painel de ilustrações. O smoke manual reproduzível `npm run smoke:imagens` valida o auxiliar real, BMP, transparência, cancelamento, recuperação e gera PNG/PDF em perfil isolado. Não substitui diagnóstico assistido ponta a ponta.

## Reabertura dos ajustes e textos sobre a figura

`obterImagemLaudoPorId()` devolve `ajustesFigura` somente após parse defensivo e validação compartilhada em `imagem-laudo.types.ts`. Ao reeditar, `IlustracoesPanel` parte da ocorrência atual; só recarrega a imagem-base e os ajustes anteriores quando ambos estão disponíveis e válidos. Sem base recuperável, edita os bytes atuais já tratados, evitando restaurar uma imagem errada ou perder o resultado anterior. A conclusão continua rompendo a cadeia e descartando ajustes, conforme o contrato de retenção.

### Módulos da edição

| Responsabilidade | Local |
|---|---|
| Contrato, limites e validação de `AjustesFigura`, usados pelo main e pelo renderer | `src/shared/types/imagem-laudo.types.ts` |
| Luz e cor, geometria, anotações e renderização, sem React | `src/renderer/features/figuras/edicao/` |
| Ajustes, histórico, prévia e geração do resultado | `edicao/useEdicaoFigura.ts` |
| Histórico genérico, comum ao croqui, limitado a 100 passos e só com parâmetros | `src/renderer/lib/historico.ts` |
| Prévia e painel de cada ferramenta | `src/renderer/components/laudo/editor-figura/` |

A ordem de renderização é foto, luz e cor, giro e espelhamento, recorte, marcações e textos. A luz e cor vem antes do giro para que inverter as cores não escureça os cantos brancos; números e textos vêm depois e ficam legíveis em qualquer giro ou espelhamento.

Marcações guardam pontos em percentual da foto original: 1 no marcador, 2 na seta e 4 nas formas. Textos usam a mesma referência, com `referencia: 'imagem'`, e por isso podem ficar fora do recorte. Um texto sem esse campo tem posição relativa ao resultado, entre 0 e 100, e é convertido para a foto ao abrir, sem mudar de lugar. O limite é de 40 marcações, com números de 0 a 999, e 20 textos de até 500 caracteres, todos com ID único. A validação também exige valores inteiros de −100 a 100 em luz e cor (0 a 100 na nitidez), corte positivo dentro da área e ângulo finito. Campos neutros são omitidos do JSON.

A prévia tem até 1280 px, ou 2560 px com zoom, e só refaz a luz e cor quando ela muda; mover o recorte não redesenha a foto. **Aplicar ajustes** processa a resolução disponível em faixas, devolvendo o controle à interface entre elas, e codifica com `canvas.toBlob`. A nitidez lê uma margem em volta de cada faixa para não deixar emendas. Marcações e textos são incorporados aos pixels e não criam elementos no HTML do laudo.

`gerarFiguraEditada()` define o formato pela imagem-base: JPEG ou WebP geram JPEG de qualidade 0,92; PNG, GIF e BMP geram PNG, para conservar traços e letras de croquis e capturas. `nomeArquivoFiguraEditada()` dá ao arquivo a extensão correspondente. A operação persiste os ajustes junto à derivação para reedição durante a elaboração.

`figura-ajustes.test.ts` cobre a validação e os tratamentos informados; `figura-tom.test.ts`, os pixels de luz e cor e as faixas; `editor-figura.test.ts`, geometria, anotações, ordem de renderização e formato; `editor-figura.component.test.tsx`, a janela; `imagem-editada.integration.test.ts`, a persistência e a reabertura. Aparência, arraste e desempenho exigem conferência no Electron.

## Nota de tratamento abaixo da legenda

Figura com ajuste de luz ou cor recebe uma linha própria depois do `figcaption`, como `Tratamento da imagem: brilho, contraste e sombras.` A nota lista só o que foi aplicado, em ordem fixa e sem valores. Recorte, giro, espelhamento, marcações e textos não entram. A opção **Informar o tratamento abaixo da legenda** aparece no editor de imagem quando há tratamento e vem ligada; desligá-la retira a nota.

`features/figuras/nota-tratamento.ts` centraliza texto, leitura e gravação. A linha é um `div.nota-tratamento-figura` não editável, com os tratamentos em `data-tratamentos`; o seletor fica em `src/shared/figura/html.ts`. A descrição do perito não é alterada, e a figura que só tem número também recebe a nota.

- Reescrever, renumerar ou recriar a legenda e reorganizar figuras conservam a nota. Substituir a foto troca a nota pela da nova imagem ou a retira.
- `prepararImagemEditorLaudo()` devolve `tratamentos` a partir de `ajustes_json`: lista vazia significa nota desligada ou sem tratamento; ausência do campo significa que não há registro válido dos ajustes, e então vale o que a figura do documento informa.
- A conclusão conserva a nota no HTML, embora descarte `ajustes_json`. Ao reeditar uma figura sem esse registro, os tratamentos lidos da nota entram em `tratamentosAnteriores` e se somam aos novos.
- Uma nota no formato entre parênteses, escrita no fim da própria legenda, é reconhecida e passa para a linha própria quando a figura é editada ou a legenda é reescrita.

O bloqueio de edição está em `protecao-estrutura.ts`, e a saída em DOCX e ODT, em [Exportação](exportar_laudo.md#figuras-locais-e-proporção-no-docx). `nota-tratamento-figura.test.ts` cobre essas regras no DOM; `imagem-laudo-previa.integration.test.ts` e `conclusao-imagens-laudo.integration.test.ts` cobrem a leitura do registro e a permanência após concluir.

## Figuras isoladas e moldura legada

`centralizarFigurasSozinhas()` atua somente em linha de tabela com duas células sem mesclagem, uma única figura em uma célula e a outra vazia. Ambas podem ter apenas wrappers de apresentação sem conteúdo semântico adicional; texto, marcadores técnicos, outras mídias ou figuras impedem a transformação. Remove a célula vazia, usa colspan 2 e centraliza a figura. É aplicada na abertura, renumeração, remoção e cópia destinada à impressão. Não reorganiza arbitrariamente quadros com várias figuras.

`corrigirMolduraVaziaLocalNecropsia()` reconhece exclusivamente o dummy externo `dummy-b601-local-necropsia-material-apresentado-1` contendo uma única figura real interna com imagem e legenda. Troca o wrapper externo pela figura interna e renumera quando necessário; qualquer estrutura diferente é preservada. A preparação de abertura não grava automaticamente o banco. O catálogo Local com Necropsia v5 já distribui a estrutura corrigida; versões-fonte e clones não são migrados por sincronização. `figuras-ocorrencia.test.ts` cobre os limites dos reparos.

## Falhas tipadas de recursos de impressão

`ilustracoes:obter-imagem-impressao` devolve `falhaImagem.codigo` sem caminho, ID ou mensagem interna. Os códigos distinguem entrada, consulta, registro ausente, arquivo ausente, leitura, integridade e processamento; o renderer acrescenta comunicação e resposta inválida. `resolverImagensImpressaoLaudo()` converte essas falhas em `IMAGEM_INDISPONIVEL`, etapa recursos, com posição da figura real e motivo, interrompendo a saída. A página oferece nova tentativa e orientação específica; não usa silenciosamente a prévia reduzida como original. O preload e o diagnóstico aceitam somente códigos conhecidos.

Na reconciliação de disponibilidade do painel, a transação atualiza metadados; as verificações de existência dos arquivos usam `access()` assíncrono depois dela. O custo acompanha o número de registros, mas não mantém a transação aberta para I/O de arquivos. `imagem-laudo-reconciliacao.test.ts` cobre esse limite; essa sondagem não é a validação de hash usada para impressão.
