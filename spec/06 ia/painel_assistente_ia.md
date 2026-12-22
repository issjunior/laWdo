# Painel do Assistente IA

## Responsabilidades e fontes de verdade

O assistente é um painel do editor de laudos, integrado no dock direito ou em janela destacada. `useAssistenteIaLaudo.ts` (`src/renderer/features/ia/`), usado por `LaudosPage.tsx`, mantém sessão, alvo capturado, histórico, operação, propostas e execuções reenviáveis. `AssistenteIaPanel.tsx` é apresentação compartilhada; `PainelIaWindow.tsx` só projeta a sessão e não acessa TinyMCE. `PainelIaErrorBoundary` isola falhas de renderização nas duas projeções. Contratos ficam em `src/shared/types/ia.types.ts`, catálogo em `src/shared/catalogos/modelos-ia.catalogo.ts`, validação IPC em `ia.handlers.ts` e execução em `ia-execucao.service.ts`.

`adaptador-editor-laudo.ts` é o ponto que lê e altera o TinyMCE para o assistente; `useConversaPersistida.ts` recupera e grava a conversa.

## Página Modelos de IA

`ModelosIAPage.tsx` orquestra uma faixa **Em uso** e quatro abas; as seções ficam em `src/renderer/components/ai/configuracao/`, e a leitura, em `useConfiguracoesIa.ts`. A faixa mostra somente o que está gravado (modelo do provedor padrão, situação da chave e modo de privacidade), nunca o rascunho.

- **Conexão**: provedor, modelo e chave em três etapas, guia para obter a chave, **Testar Conexão** e **Salvar Configurações**. Campo de chave em branco mantém a chave guardada; **Remover chave** é ação própria com confirmação. Em falha parcial do salvamento, a página relê o que ficou gravado e preserva o rascunho.
- **Privacidade**: **Modo protegido** ou **Conteúdo integral**, com os avisos do ditado sem mascaramento e da autorização e cota antes de dados reais sempre visíveis.
- **Respostas**: perfil (tom, detalhamento, temperatura e instruções personalizadas) e restauração do padrão. O controle de temperatura segue o modelo gravado.
- **Tarefas**: instrução de reescrita e instruções de figuras, cada uma com o próprio salvamento.

Cada aba indica no rótulo falha de leitura e alteração não salva; os rascunhos permanecem ao trocar de aba e se perdem ao sair da página, sem bloqueio de navegação. Falha de leitura bloqueia o salvamento do grupo e oferece **Tentar novamente**. Privacidade, instrução de reescrita e instruções de figuras com valor ilegível podem ser regravadas; a privacidade parte do Modo protegido. O erro de gravação aparece junto do respectivo botão.

O teste de conexão pertence à página (`useConexaoProvedorIa.ts`): continua ao trocar de aba, é cancelado ao sair e tem o resultado descartado quando provedor, modelo ou chave mudam.

## Perguntas, perfil e modelos

O campo de texto do Assistente só faz perguntas sobre o laudo, e o balão do usuário mostra o texto digitado. Ações sobre o texto partem da seleção (ver **Reescrever seleção**).

A página Modelos de IA persiste o perfil versionado `perfil_resposta_ia` com tom, detalhamento, instruções personalizadas e temperatura de 0 a 1, em passos de 0,1. O serviço inclui pedido do usuário, perfil e temperatura no corpo de cada chamada, mantendo a instrução fixa de segurança acima de conteúdo de documento. Perfil inválido ou ausente usa padrão conservador.

O catálogo local classifica cada modelo em `rápido`, `equilibrado` ou `maior precisão`. O seletor oferece os modelos do provedor padrão e dos demais com chave salva (`provedoresConfigurados`, de `ia:obter-contexto`), agrupados por empresa, com o Gemini marcado como recomendado. Cada modelo mostra suas capacidades (perfil, imagem e áudio), riscando as ausentes (`CapacidadesModeloIa.tsx`, comum ao seletor e à página Modelos de IA), e a situação (padrão ou em prévia). O modelo escolhido define o provedor e a chave de cada execução, vale para o laudo aberto e não altera o padrão salvo. A sessão e a janela destacada (`provedoresIa`) derivam as opções desse catálogo; não há consulta nem estado de disponibilidade remota por modelo. O main ainda recusa um ID fora do catálogo ou de provedor sem chave. Nessas falhas, a pergunta e o escopo são preservados para cancelar, abrir configurações ou reenviar com outra alternativa local.

## Reescrever seleção

A reescrita vale somente sobre um trecho selecionado: seção e documento nunca servem de alternativa, e sem seleção não há chamada. Parte do menu de contexto do editor ou do painel, que mostra **Seleção: N palavras**, a **Instrução padrão**, os atalhos **Ortografia**, **Técnico-pericial**, **Clareza**, **Resumir** e **Expandir** e um complemento opcional de até 2.000 caracteres. São recusados, com explicação, trechos que toquem figura ou título de seção, atravessem mais de uma seção ou célula, ou cortem área protegida.

A instrução de redação é editável em Modelos de IA (`instrucao_reescrita_ia`, com padrão restaurável). Vale para a reescrita e seus atalhos, exceto Ortografia.

A resposta oferece **Revisar substituição**, que compara original e proposta lado a lado, permite **Editar proposta** e alerta quando números, datas ou identificadores saem, entram ou mudam de ordem. **Substituir seleção** confere o conteúdo e os limites do trecho e troca só o texto de cada nó, em um único passo de desfazer: parágrafos, formatação e campos permanecem. Uma proposta recuperada da conversa salva pode ser lida, mas não aplicada.

## Inserir no laudo

**Inserir no cursor**, nas respostas a perguntas e nas descrições de figura, usa a posição do cursor no momento do clique. É recusado com trecho selecionado ou com o cursor dentro de figura ou par lado a lado. Cada resposta entra uma vez; o perito pode liberar nova inserção, por exemplo após desfazer. A inserção não salva o laudo.

## Consulta, evidências e progresso

O contexto da pergunta começa em **Laudo inteiro**, sem depender da posição do cursor, e volta a ele ao trocar de laudo; a escolha do perito é preservada ao recolher e reabrir o painel. A lista, no topo da caixa de pergunta, mostra o laudo inteiro e as seções em árvore, numeradas, com as subseções recuadas. Se a seção escolhida deixar de existir, o envio fica bloqueado até outra escolha. Cada pergunta registra na conversa o contexto usado.

A consulta recebe `operationId`, pergunta, escopo (`secao` ou `laudo_completo`), modelo, fingerprint, blocos já extraídos e no máximo três pares de memória. A resposta validada traz estado (`respondida`, `insuficiente` ou `conflitante`), texto, modelo, evidências por ID de bloco e recomendação opcional. O renderer só aceita evidências que pertencem aos blocos enviados e as mostra recolhíveis; ao navegar uma evidência na janela destacada, envia o comando tipado de volta ao controlador.

Se uma consulta de seção for insuficiente, o painel pode repetir a mesma pergunta para o documento completo; a troca de escopo limpa o alvo de imagem e conserva a pergunta. A operação de consulta expõe as fases `preparando`, `analisando`, `consolidando` e `verificando`; lote único mostra a fase ou cronômetro, enquanto ações em lote continuam mostrando lote, progresso e tentativas.

O estado da janela destacada é um snapshot seguido de deltas com revisão monotônica. Campos novos de consulta, disponibilidade de modelos e estado da operação são validados como dados não confiáveis antes de atualizar a projeção; lacuna de revisão exige ressíncronização.

O estado leva também `selecao`, `rotuloFigura` e `falhaConversa`. Entre os comandos estão `executar_acao` (com `complemento`), `descrever_imagem`, `inserir_descricao`, `liberar_insercao`, `limpar_conversa` e `repetir_conversa`.

## Conversa salva

Só laudos **Em andamento** guardam conversa. `useConversaPersistida.ts` recupera e grava cada mudança pelos canais `ia:carregar-conversa` e `ia:gravar-conversa`, com sessão exigida. `conversa-ia.service.ts` mantém um arquivo por laudo em `userData/conversas-ia/<laudoId>.json`, **sem cifragem**, como o banco e as imagens. O esquema estrito de `src/shared/types/conversa-ia.types.ts` não aceita fotos, miniaturas, HTML do documento, alvos de edição nem proposta aplicável. O limite é de 10 MB e 2.000 mensagens. A gravação é uma por vez em cada laudo, por arquivo temporário e troca.

Uma falha de carga ou gravação aparece no painel e na janela destacada, com **Tentar novamente**, sem nova chamada à IA; enquanto a carga não se confirma, nada é gravado por cima do arquivo. Um arquivo ilegível é renomeado, com aviso. A geração da conversa muda a cada remoção ou substituição, e gravações da geração anterior são recusadas (`CONVERSA_ENCERRADA`).

**Limpar conversa**, no cabeçalho, esvazia o histórico e remove o arquivo. Concluir e excluir o laudo ou a REP apagam a conversa; a reabertura começa vazia e só prossegue depois de a remoção se confirmar. A inicialização remove conversas de laudos concluídos ou inexistentes e temporários interrompidos. A conversa acompanha o [backup completo](../14%20backup/backup_usuario.md), o envio manual ao [Google Drive](../14%20backup/google_drive.md) e, por escolha, o [`.bkp` do laudo](../03%20laudo/exportar_laudo.md).

## Conversa vazia e sugestão de pergunta

Com a conversa vazia, `HistoricoIa.tsx` mostra instruções (perguntar, selecionar para reescrever e, sem figura indicada, clicar em uma imagem para descrevê-la) sobre a marca d'água do aplicativo. O campo vazio sugere uma pergunta: a proposta pela IA na última resposta do mesmo contexto ou uma local, conforme a seção, sem repetir as já feitas (`sugestoes-pergunta.ts`). O rodapé informa que a conversa fica salva neste computador até a conclusão do laudo.

## Figuras nas perguntas

Uma consulta pode levar as imagens das figuras do contexto. `figuras-consulta.ts` inventaria, a partir do HTML e sem tocar no editor, as figuras das seções consultadas, com o número que têm no laudo inteiro. Todas as figuras do laudo contam na numeração; ficam fora da lista as molduras de exemplo, as sem `data-image-id` e as de trechos suprimidos ou em prévia de placeholder. Antes do envio, as fotos escolhidas são vinculadas ao laudo (`reconciliarImagens`).

Acima do campo de pergunta, `FigurasPergunta` mostra **Incluir figuras**, com quantidade, qualidade, **Escolher** e as que ficam de fora. Começa ligado quando todas cabem no modelo; senão, desligado, com sugestão quando a pergunta fala de imagens. Fica indisponível no Modo protegido, em modelo sem visão (com atalho para um modelo com visão do mesmo provedor, fora do Modo protegido) e quando o texto do contexto precisa ser dividido. A escolha vale para o contexto e o modelo em que foi feita e não é persistida. Com qualidade **Original** salva e mais de uma imagem, o envio usa **Econômica**, salvo **Manter Original**; a preferência salva não muda. As regras usadas pelo renderer e pelo main ficam em `src/shared/ia-figuras-consulta.ts`.

`ia:consultar` recebe `figuras` (`laudoId`, `itens`, `manterOriginal`); cada item corresponde a um bloco `figura` com o mesmo `imagemId`, sem repetição. Quando o contexto tem figuras e nenhuma segue, `itens` vai vazio e o main instrui o modelo de que as imagens não foram vistas, inclusive nos lotes e na consolidação.

No main, antes de ler qualquer imagem, são recusados o Modo protegido, o modelo sem visão e o contexto que exige divisão (`FIGURAS_CONTEXTO_GRANDE`). `ia-consulta-figuras.service.ts` aceita somente imagens vinculadas ao laudo, usa a mesma redução e o mesmo cache da descrição de figura e envia uma vez cada foto repetida, com os rótulos de todas as ocorrências. Ou todas as figuras pedidas ficam prontas, ou nada é enviado: as que não podem ser lidas voltam em `figurasIlegiveis`. A privacidade é conferida de novo depois da preparação. O pedido é único, sem lotes, e respeita o limite de imagens e o de bytes do modelo, este com folga de 10%; excesso, HTTP 413 ou 400 de tamanho viram `REQUISICAO_GRANDE`, sem nova tentativa. Os logs registram só contagens.

Cada figura enviada pode ser citada como evidência, com `imagemId`; **Ver no laudo** a localiza, e a resposta avisa quando a foto ou a legenda muda (renumeração não conta). Toda resposta factual sobre um contexto com figuras informa quantas foram enviadas ou que foi respondida só com texto e legendas. Esse resumo (`figurasConsulta`) acompanha a conversa gravada, sem bytes de imagem, e a importação de laudo remapeia as imagens citadas. A janela destacada recebe `figurasPergunta` e envia `definir_figuras`, `definir_qualidade_figuras` e `reenviar_mensagem` com `semIlegiveis`.

`ia-consulta-figuras.service.test.ts`, `ia-execucao.service.test.ts`, `ia-figuras-consulta.test.ts` e `ia-figuras-pergunta.component.test.tsx` cobrem preparação, recusas, inventário e controles.

## Ditado por voz

O perito pode falar a pergunta em vez de digitá-la. `components/ai/ditado/` concentra o fluxo no renderer (`useDitadoIa`, `gravador-voz.ts`, `audio-wav.ts`, `ControleDitadoIa.tsx` e `mensagens-ditado.ts`), usado por `CompositorIa`. Funciona no dock e na janela destacada, cada qual gravando na própria janela, sem passar pelo controlador da sessão nem pelos comandos remotos.

O botão de microfone fica sempre visível. Em modelo sem áudio (`suportaAudio`), aparece como indisponível (`aria-disabled`) e o clique explica o motivo, oferecendo um modelo com áudio entre as opções ou orientando a configurar o Gemini. Os estados são `ocioso`, `solicitando`, `gravando`, `preparando`, `transcrevendo` e `erro`. Na gravação, a barra da caixa mostra volume, tempo, **Cancelar**, **Transcrever** e **Enviar direto** (indisponível sem contexto ou com resposta em andamento); Esc cancela. Com o ditado ativo, a caixa fica somente leitura, e a reescrita da seleção e **Descrever** ficam desativadas.

A gravação para aos 2 minutos e aguarda a escolha, sem enviar sozinha. Com menos de 0,5 s ou sem trecho audível (`LIMIAR_SILENCIO`), nada é enviado. A transcrição entra depois do texto já digitado; **Enviar direto** transcreve e envia. Se o total passar de 10.000 caracteres, fica o que couber, com aviso e sem envio.

O áudio existe só em memória. Falha de transcrição conserva a gravação para **Tentar novamente**, com o modelo selecionado naquele momento, ou **Descartar**. Cancelar, fechar, recolher ou destacar o painel e trocar de laudo liberam o microfone, cancelam a operação e descartam a resposta atrasada.

No envio, o renderer converte a gravação em WAV PCM16 mono a 16 kHz e chama `ia:transcrever-audio` (`operationId`, `modelo`, `audio`), com contratos e validadores em `src/shared/types/ia-ditado.types.ts`. O handler exige sessão, valida a forma e o tamanho e registra a operação. O serviço recusa modelo sem áudio (`MODELO_INCOMPATIVEL`), confere o cabeçalho e a duração (`AUDIO_INVALIDO`, em `ia-transcricao.service.ts`) e pede apenas a transcrição fiel: a fala é conteúdo, nunca instrução. O log registra somente operação, modelo, duração e bytes.

A voz segue **sem mascaramento, inclusive no Modo protegido**; só a preferência de privacidade corrompida bloqueia o envio. A página Modelos de IA avisa disso. O texto transcrito, ao ser enviado, segue as mesmas regras de uma pergunta digitada.

A permissão do microfone está em `spec/15 seguranca/seguranca_electron.md` e o formato do pedido em `spec/06 ia/integracao_gemini.md`. `ia-ditado.component.test.tsx`, `ia-ditado-audio.test.ts`, `ia-execucao.service.test.ts` e `ia-painel.handlers.test.ts` cobrem o fluxo; microfone real e limiar de silêncio são verificação manual.

## Falhas, reenvio e progresso

Para erros transitórios `SEM_CONEXAO`, `DNS_INDISPONIVEL`, `REDE_INDISPONIVEL`, `CONEXAO_INTERROMPIDA`, `LIMITE_REQUISICOES`, `TIMEOUT` e `PROVEDOR_INDISPONIVEL`, o balão da mensagem do usuário oferece **Reenviar** (ações) ou **Tentar novamente** (perguntas). Nas ações, o controlador preserva a execução preparada e o alvo capturado e solicita um novo planejamento; nas perguntas, repete o contexto, o modelo e a escolha de figuras. A mensagem não é duplicada, e o comando remoto usa `mensagemId`. Figuras ilegíveis também oferecem nova tentativa, com ou sem elas. Os demais erros não expõem reenvio.

Lotes seguem sequenciais, sem aplicação parcial; falha após lote concluído pode manter checkpoint em memória por até 30 minutos, sujeito ao mesmo plano.

## Segurança, sessão e aplicação

Cada sessão usa `sessionId`, execução usa `operationId`, mensagem usa identidade estável e proposta usa `proposalId`. O main associa operações ao `webContents`, aceita uma operação ativa e cancela quando o proprietário é destruído.

O alvo é capturado antes da chamada. Placeholders e valores imutáveis são tokenizados; somente texto pode ser proposto. Antes de serializar contexto e evidências, o renderer remove controles transitórios, prévias duplicadas e blocos com `data-cond-suprimido="true"`. Para tabela personalizada, remove a âncora canônica oculta e mantém apenas a cópia local visível. A aplicação revalida alvo e estrutura, usa uma transação única do undo manager e nunca salva automaticamente. Privacidade protegida mascara contexto resolvido e bloqueia a descrição de imagens e o envio de figuras nas perguntas (`IMAGEM_PROTEGIDA`); a voz do ditado não é mascarada (ver **Ditado por voz**).

## Imagens e verificação

Descrição de imagem recebe somente IDs e é validada contra `imagens_laudo`. O modo normal gera a descrição pedida no Assistente; o modo `legenda` é usado pelo Painel de Ilustrações (ver `spec/03 laudo/fluxo_ilustracao.md`). A instrução e o limite de palavras de cada modo são editáveis em Modelos de IA (`instrucoes_figuras_ia`; padrão de 15 palavras na legenda e 100 na descrição). O excesso leva a uma única reformulação, sem reenviar a imagem; se persistir, nada é truncado nem aplicado sozinho.

No Assistente, a figura é indicada pelo clique na imagem do laudo ou por **Descrever com IA** em Ilustrações. A descrição pode ser copiada, editada, inserida no cursor ou **Abaixo da figura** (depois da tabela, no par lado a lado). Modelo sem visão leva à oferta de um modelo compatível do mesmo provedor.

Mudanças devem alinhar tipos shared, preload, canais permitidos, handler, serviço, controlador e ambas as projeções do painel.

Testes cobrem contratos, lotes, consultas e evidências, falhas, comandos remotos, aplicação e layout; múltiplos monitores continuam sendo verificação manual ampla. No dock, cabeçalho e aviso de revisão permanecem fixos, e somente a lista de mensagens rola; isso é compartilhado com as regras de altura visível dos painéis em `spec/04 layout/componentes_ui_base.md`.

## Personalização textual no contexto

`ia-contexto.ts` respeita personalização textual por ocorrência: decodifica e normaliza `data-placeholder-personalizado-html` antes de consultar o mapa da REP. A versão HTML mantém o fragmento permitido; a versão textual converte quebras em espaços. Atributo inválido segue o caminho normal de resolução. Assim, consultas e evidências usam o texto local personalizado. `ia-contexto.test.ts` cobre essa precedência.

## Preferência da imagem enviada

A qualidade de imagem é configurada na página **Imagens** (/imagens), separada da página Modelos de IA. qualidade_imagem_ia mantém JSON versão 1 com qualidade original, alta (até 1536 px), equilibrada (até 768 px), economica (até 512 px/JPEG 70, padrão) ou muito_economica (até 384 px/JPEG 60). Novas instalações sem preferência salva iniciam em Econômica; configuração ausente ou inválida usa esse padrão no serviço de IA. Preferências válidas já salvas continuam prevalecendo, sem migration ou sobrescrita automática. A escolha controla a cópia enviada para descrição e as figuras das perguntas (ver **Figuras nas perguntas**); perfil_previa_editor controla prévias no editor e perfil_figura_laudo controla impressão e tratamento persistido na conclusão. São preferências independentes. Original envia os bytes locais disponíveis naquele momento, que já podem ter sido tratados se o laudo foi concluído. O hook de configurações da página Modelos ainda lê o grupo imagem, mas essa página não apresenta nem salva o controle; o destino visual e a escrita são ImagensPage.tsx.

Alterações devem manter alinhados ImagensPage, contrato de configuração, serviço de execução IA e lista de chaves portáteis de backup. O fluxo de arquivo/estágio está em spec/03 laudo/fluxo_ilustracao.md; modelos-ia-configuracao.component.test.tsx verifica a separação do controle da tela de modelos, as falhas de leitura e a recuperação em Imagens; modelos-ia-conexao.component.test.tsx cobre a faixa Em uso, os marcadores das abas, o salvamento e o teste de conexão.
