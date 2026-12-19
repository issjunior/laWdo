# Plano técnico do assistente de IA do laWdo

O perito poderá gerar legendas e descrições de figuras, fazer perguntas sobre o laudo e reescrever trechos sem sair do editor. A interface mostrará o que será enviado e onde cada resultado poderá ser aplicado. A decisão sobre o conteúdo do laudo continuará com o perito.

Este documento orienta a implementação futura. A análise do código tomou como base a revisão `f76ef2dd`, por leitura estática: os defeitos da seção 2 ainda precisam ser reproduzidos no aplicativo. As informações sobre provedores foram consultadas em 18/12/2026 e devem ser conferidas novamente no início da etapa 0. Nenhum ensaio com provedores ou dados periciais fundamenta estimativas de qualidade ou desempenho.

## Progresso

Situação em 19/12/2026, na branch `feature/assistente-ia-painel`. A seção 2 continua descrevendo a revisão `f76ef2dd`, anterior à implementação.

| Etapa | Situação |
| --- | --- |
| 0 | Implementada no commit `ee519902`. **Aceite incompleto.** |
| 1 | Implementada no commit `cefe5f6f`. Aceite conferido com IA simulada. |
| 2 | Implementada no commit `1f8e5f26`. Aceite conferido com IA simulada. |
| 3 | Implementada no commit `aaeeee36`. Aceite conferido com IA simulada. |
| 4 | Implementada no commit `81b3bb53`, com os ajustes de uso do painel descritos abaixo. Aceite conferido com IA simulada. |
| 5 | Implementada nesta branch. **Aceite incompleto.** |
| 6 | Implementada nesta branch. Aceite conferido com IA simulada. |

Antes do PR para a `main`, faltam a auditoria `/spec` das specs afetadas pelas etapas já implementadas e os testes de regressão dos comportamentos novos da etapa 4.

### Etapa 6

**Implementado**

- As figuras das seções consultadas são inventariadas em ordem, com o número do laudo inteiro, inclusive as de tabelas, pares, seções recolhidas e sem legenda. Molduras de exemplo, fotos ainda não inseridas e prévias de placeholder ficam de fora.
- O processo principal prepara as imagens antes de qualquer chamada: confere privacidade, visão do modelo, vínculo com o laudo e quantidade, reduz pela qualidade efetiva com o mesmo cache da descrição de figura e envia uma vez cada foto repetida, com os rótulos de todas as ocorrências. O pedido é uma única chamada.
- Cada figura enviada é uma evidência própria. **Ver no laudo** a localiza, e a resposta avisa se a foto ou a legenda mudou; a renumeração sozinha não conta.
- Uma recusa por tamanho não é repetida. Falha transitória e limite de uso oferecem **Tentar novamente**; arquivo ilegível identifica as figuras e oferece também o envio sem elas. O reenvio não duplica a pergunta.

**Mudanças visíveis na interface**

- Acima do campo de pergunta, **Incluir figuras** mostra quantas vão e em que qualidade, com **Escolher**, as que ficam de fora e o motivo quando não podem seguir. Começa ligado quando todas cabem no modelo; senão, desligado, com sugestão quando a pergunta fala de imagens.
- Com a qualidade **Original** e várias figuras, o envio usa **Econômica**, com aviso e **Manter Original**. A preferência salva não muda.
- Modelo sem visão é informado antes do envio, com o atalho para o modelo com visão do mesmo provedor. No Modo protegido não há esse atalho.
- Toda resposta sobre um contexto com figuras diz quantas foram enviadas ou que foi respondida só com texto e legendas.

**Mudança no contrato.** O estado da janela destacada envia `figurasPergunta`; há os comandos `definir_figuras` e `definir_qualidade_figuras`, e `reenviar_mensagem` aceita `semIlegiveis`. `ia:consultar` recebe `figuras` e, na falha de leitura, devolve `figurasIlegiveis`. A conversa gravada passa a incluir o resumo do envio e a imagem de cada evidência de figura, sem fotos, e o remapeamento da importação os acompanha.

**Verificado**

- `type-check`, `lint` e `npm test` sem falhas.
- Testes de regressão no repositório: recusa no Modo protegido, mudança de privacidade durante a preparação, corpo sem bytes de imagem, leitura e deduplicação das fotos, recusa por tamanho, cancelamento, inventário e numeração, evidência desatualizada, conversa gravada e importada, contratos da janela destacada, reenvio e controles do painel. Foram estendidas as suítes existentes de execução, contratos, conversa gravada, controlador do assistente e transferência da conversa; a dos handlers do painel passou a simular o novo serviço.
- No aplicativo, com o provedor simulado na camada de rede, nas quatro combinações de editor e painel, com 40 figuras sintéticas (foto repetida, retrato, recorte, par, sem legenda e seção recolhida): uma chamada em ordem com 39 imagens, início desligado e escolha com limite 3, modelo sem visão, recusa por tamanho, falha transitória, cancelamento, arquivo ilegível, mudança de privacidade antes do envio, Modo protegido, edição durante a espera, navegação até a figura, leitura sem pendência e preferência de qualidade preservada. O roteiro foi temporário e não está no repositório.

**Não conferido**

- Provedor real e limites reais de imagens e tamanho; o catálogo segue provisório.
- No aplicativo: limite de uso (429) com prazo, troca de laudo durante a espera, mudança de privacidade durante a preparação das imagens e tema escuro.
- Corretor, sugestões, dicionário e precedência do menu, que esta etapa não altera.
- Comparação de desempenho com a referência da etapa 0, que não existe.

**Limites conhecidos**

- Quando o texto do contexto precisa ser dividido em partes, as figuras ficam desligadas; elas não acompanham a consolidação.
- A estimativa de tamanho decide apenas o início; o limite em bytes é conferido no envio, e **Escolher** trava somente pela quantidade.
- A indicação de Modo protegido e de qualidade é lida ao abrir o painel ou o laudo; o envio relê as duas.
- A escolha de figuras vale para o contexto e o modelo atuais e não é gravada. O reenvio não é oferecido depois de fechar o laudo.

### Etapa 5

Substitui o que os registros anteriores dizem sobre a conversa se perder ao fechar o laudo.

**Implementado**

- A conversa de laudo em andamento é gravada em `userData/conversas-ia/<laudoId>.json`, pelos canais `ia:carregar-conversa` e `ia:gravar-conversa`, com sessão exigida, formato validado, limite de 10 MB, troca por arquivo temporário e uma escrita por vez por laudo. O arquivo não leva fotos, miniaturas, HTML nem proposta aplicável.
- Concluir, excluir o laudo ou a REP apaga a conversa. Na reabertura, inclusive pela atualização do GDL, a remoção é confirmada antes; se falhar, o laudo não reabre. A inicialização remove arquivos órfãos e temporários, e um arquivo ilegível é separado, com aviso.
- O backup completo leva as conversas dos laudos em andamento e, na restauração, troca a pasta junto com o banco e as imagens, com reversão. O envio manual ao Google Drive de laudo em andamento leva a conversa, com seções e imagens remapeadas na importação. O `.bkp` individual e a cópia pré-atualização não levam.

**Mudanças visíveis na interface**

- O rodapé informa que a conversa fica salva neste computador até a conclusão do laudo.
- Uma falha ao salvar aparece no painel e na janela destacada, com **Tentar novamente**, sem nova chamada de IA.
- A exportação do `.bkp`, a importação sobre laudo existente e o envio ao Google Drive informam o que acontece com a conversa.

**Mudança no contrato da janela destacada.** O estado envia `falhaConversa`, e há o comando `repetir_conversa`.

**Verificado**

- `type-check`, `lint`, `npm test` e smoke E2E sem falhas. Dois testes existentes tiveram a preparação ajustada (coluna `status` no banco mínimo e simulação do novo serviço).
- Testes de regressão em `src/__tests__/`: serviço (`main/conversa-ia.service.integration.test.ts`), ciclo de vida (`main/conversa-ia-ciclo.integration.test.ts`), backup completo com dois laudos em andamento e um concluído, falha simulada e reversão (`main/backup-completo-conversas.integration.test.ts`), gravação na interface (`renderer/conversa-persistida.test.tsx`) e casos acrescentados às suítes de IPC, contrato e janela destacada, atualização pelo GDL, `.bkp` e Google Drive. Cinco regras quebradas de propósito (filtro do backup, remoção na reabertura, `.bkp` sem conversa, geração e gravação antes da carga) fizeram os testes falhar.
- No aplicativo, com a IA simulada: conversa recuperada ao reabrir o laudo e o aplicativo, falha real de gravação e nova tentativa sem duplicar mensagens, limpeza, conclusão e reabertura; recuperação, evidência, inserção e janela destacada também em **Por seções**. Os roteiros foram temporários. Os `ERR_BLOCKED_BY_CLIENT` no console vêm do bloqueio de rede do perfil isolado.

**Não conferido**

- Restauração do backup completo pela interface.
- Restauração de uma cópia com conversa pelo Google Drive simulado, de ponta a ponta.
- Abertura do `.bkp` exportado na versão anterior.
- Provedor real e comparação de desempenho com a referência da etapa 0.

**Limites conhecidos**

- A conversa é gravada sem cifragem no perfil do usuário, como o banco e as imagens.
- Uma proposta de reescrita recuperada pode ser lida e copiada, mas não aplicada.
- Versões anteriores do laWdo não abrem uma cópia do Google Drive que contenha conversa.
- Se a troca da conversa local falhar depois de uma importação, a antiga permanece, com referências que deixaram de valer, até a conclusão do laudo ou **Limpar conversa**.

### Ajustes de uso após a etapa 4

Pedidos depois de usar o painel; alteram parte das seções 1.2 e 4.2 e das etapas 2 e 4.

- O botão de recolher saiu do Assistente e de Ilustrações, pois fazia o mesmo que fechar. O recolhimento automático em janela estreita continua.
- **Inserir no cursor** insere na hora, sem diálogo, uma vez por resposta. O botão passa a “Inserida no laudo”, e **libere a inserção** permite repetir. Com trecho selecionado, a inserção é recusada. **Revisar substituição** continua com comparação.
- Os modelos têm um nome único, no padrão empresa/modelo/capacidade.
- O campo vazio sugere uma pergunta, aceita com Tab ou →. A sugestão vem da última resposta da IA ou de uma lista local por seção.
- Saudações e mensagens soltas recebem uma orientação fixa do aplicativo, sem evidências, inserção ou memória.
- Compositor em bloco único, seletor de modelo por perfil, evidências recolhidas, andamento dentro da conversa e botão **Parar**. A digitação fica livre enquanto a IA responde.

**Mudança no contrato da janela destacada.** `descricaoInserida` passou a `inseridaEm`, `liberar_descricao` a `liberar_insercao`, e as mensagens levam `proximaPergunta`.

**Verificado.** `type-check`, `lint`, `npm test` e roteiro no Electron com IA simulada. O roteiro foi temporário e não está no repositório.

**Não conferido.** Provedor real (reconhecimento de mensagens soltas e qualidade das sugestões) e, no aplicativo, a inserção com o cursor dentro de figura.

### Etapa 4

**Implementado**

- Conversa única por laudo, em ordem cronológica, com o contexto de cada pergunta e resposta. O seletor é hierárquico (**Exames › Do veículo**, **Laudo inteiro**); a seção inclui as subseções. Na primeira abertura vale a seção do cursor; sem ela, o envio exige a escolha. Com o painel já aberto ao entrar no laudo, vale a primeira posição do cursor no texto; depois a escolha é preservada.
- Memória de até três interações pertinentes ao destino, no mesmo nível de privacidade: a seção usa as dela e as das subseções; o laudo inteiro usa a conversa toda. Editar o texto não apaga a memória e marca como desatualizadas as evidências cujo trecho mudou.
- Instruções de consulta, lote e consolidação atendem consulta factual, coerência, revisão crítica e sugestão de redação. A divisão em lotes depende só do tamanho, e cada lote recebe a memória.
- Resposta sem evidência válida é tratada como insuficiente. **Perguntar ao laudo inteiro** muda o contexto antes de formar o pedido.
- Histórico, campo e ações por mensagem são componentes separados: digitar não refaz a conversa. A janela destacada recebe só as mensagens alteradas e pede o estado completo se houver lacuna.

**Prova do Message Scroller.** `npx shadcn add message-scroller` não oferece o item para o estilo `new-york`. O componente `components/ui/message-scroller.tsx` foi adaptado à mão da variante `new-york-v4`, sobre `@shadcn/react` 0.3.1 (única dependência nova); nenhum arquivo existente de `components/ui` foi sobrescrito. O JavaScript do renderer passou de 10.464.780 para cerca de 10.490.700 bytes (comprimido, de 2.416.309 para 2.423.039).

**Mudanças visíveis na interface**

- O contexto e o modelo passaram do cabeçalho para junto do campo; a linha “Modelo Ativo” saiu e **Limpar conversa** foi para o cabeçalho.
- O rodapé informa que a conversa se perde ao fechar o laudo e, quando houver, quantas perguntas anteriores serão consideradas.
- O histórico é a única área que rola; ler uma mensagem antiga não é interrompido pela resposta, e **Ir à última mensagem** volta ao fim.

**Mudança no contrato da janela destacada.** O estado envia `rascunho` e `memoriaConsiderada`; os deltas levam `mensagens` com `alteradas` e `removidas`; há o comando `atualizar_rascunho`. `escopoSelecionado` faltava na lista de campos dos deltas, e todo delta que o trazia era descartado.

**Verificado**

- `type-check`, `lint`, `npm test` e smoke E2E sem falhas. Nos testes existentes, o da memória por impressão digital do contexto foi removido com a função, e outros foram ajustados à escolha do contexto antes do envio e à nova rolagem; nenhum teste novo foi criado.
- No aplicativo, com a IA simulada no processo principal, nas quatro combinações de editor e painel: exemplo da seção 1.5 com edição entre as perguntas, texto não salvo, ordem e origem do contexto, memória por seção, pergunta com seleção, ampliação pela resposta insuficiente, alternância de visualização, conversa longa com evidências expandidas e posição preservada, rascunho ao destacar, reintegrar e redimensionar (este só no painel integrado), cursor parado, envio único, temas claro e escuro, resposta tardia após troca de laudo e saída sem editar. Em documento único e painel integrado: envio pelo teclado, foco na evidência quando a resposta chega, documento grande dividido em nove lotes, reescrita da seleção com substituição, **Copiar**, **Ver no laudo**, **Inserir no cursor** e **Limpar conversa**. O roteiro foi temporário e não está no repositório.

**Não conferido**

- Provedor real: qualidade das respostas, separação entre constatação, interpretação e sugestão e recusa de conhecimento externo, garantidas apenas pelas instruções.
- No aplicativo: modo protegido, leitor de tela, redimensionamento da janela destacada, **Cancelar**, **Reenviar**, ações de figura e a retomada após limite do provedor nesta interface.

**Limites conhecidos**

- A conversa fica em memória até a etapa 5. Carregar mensagens antigas ainda não existe, e a preservação de posição ao carregá-las não foi provada.
- Um identificador de evidência inexistente ou repetido continua recusando a resposta, após uma nova tentativa.
- Se o envio for recusado antes da chamada (por exemplo, contexto sem texto), a pergunta digitada não volta ao campo.
- O inventário das ocorrências de figura fica para a etapa 6.

### Etapa 3

**Implementado**

- **Reescrever seleção** no menu de contexto do editor e no Assistente, somente sobre um trecho selecionado. Sem seleção, nenhuma chamada é feita. Figura, título de seção, mais de uma célula ou seção e campo protegido cortado ao meio são recusados com explicação.
- A instrução de redação é editável em Modelos de IA, com restauração do padrão, fica em `instrucao_reescrita_ia`, entra no backup de configurações e não se aplica a Ortografia, perguntas nem figuras.
- A comparação mostra original e proposta lado a lado, com destaques, **Editar proposta** e alerta local quando números, medidas, datas, identificadores ou campos saem, entram ou mudam de ordem.
- A aplicação confere de novo o conteúdo e os limites do trecho e troca somente o texto de cada nó: parágrafos, formatação e campos ficam como estão, e os espaços das bordas são preservados mesmo quando a IA os apara. Inserir o HTML da proposta partia parágrafos em seleções que atravessavam mais de um.

**Mudanças visíveis na interface**

- A aba **Escrever** e o seletor de tamanho saíram. O campo de texto do Assistente só pergunta.
- Ortografia, Técnico-pericial, Clareza, Resumir e Expandir são atalhos de **Reescrever seleção**, com complemento opcional para o pedido.
- O Assistente mostra “Seleção: N palavras”.

**Mudança no contrato da janela destacada.** O estado envia `selecao`; `executar_acao` aceita `complemento` e `enviar_pedido_livre` leva só a mensagem.

**Verificado**

- `type-check`, `lint`, `npm test` e smoke E2E sem falhas.
- Testes de regressão cobrem substituição no editor, bloqueios de seleção, pedido sem seleção (painel encaixado e destacado), comparação de dados, alerta após editar e instrução de redação.
- No aplicativo, com a IA simulada no processo principal, nas quatro combinações de editor e painel: substituição no meio do parágrafo, com desfazer e refazer no editor integrado. Em documento único também: clique triplo, seleção atravessando parágrafos (e no modo por seções), formatação no trecho, campo protegido inteiro dentro da seleção, célula de tabela, duplo clique, alerta nos dois modos de privacidade (no protegido, após editar), cancelamento, trecho alterado durante a geração, menu com a IA não configurada e saída sem editar. O roteiro foi temporário e não está no repositório.

**Não conferido**

- Provedor real: qualidade da reescrita.
- No aplicativo: corretor com suas sugestões, figuras e várias células na seleção e salvamento da instrução em Modelos de IA.

**Limites conhecidos**

- Sem a aba Escrever, texto novo só nasce de uma pergunta, que até a etapa 4 responde apenas fatos.
- A comparação abre pelo botão **Revisar substituição** da resposta, não sozinha.
- No modo protegido, número colado à unidade (“10cm”) não é mascarado; a comparação local ainda acusa a mudança.

### Etapa 2

**Implementado**

- Modelos de IA traz o cartão “Legenda e descrição de figuras”, com instrução e limite de palavras por ação e restauração do padrão. A preferência fica em `instrucoes_figuras_ia` e entra no backup de configurações.
- O processo principal separa as regras fixas da instrução editável e impõe o limite numérico. O excesso é reformulado uma única vez, sem reenviar a imagem. Se persistir, nada é truncado nem aplicado.
- A legenda é aplicada à ocorrência escolhida somente se o documento não mudou e não houve digitação durante a geração. O **Desfazer** faz a mesma conferência antes de voltar e funciona com a seção recolhida. Quando não aplica, a sugestão fica editável para aplicar, copiar ou gerar de novo.
- Operação em andamento e modelo sem visão são explicados junto ao botão, com aguardar ou cancelar e com a oferta de um modelo compatível do mesmo provedor. O modelo aceito vale para as figuras da sessão, sem trocar o das respostas de texto.
- A descrição pode ser copiada, editada, inserida no cursor ou em parágrafo abaixo da figura (depois da tabela, no par lado a lado).
- Cada descrição entra uma vez: depois de inserida, os dois destinos ficam bloqueados até o perito liberar (por exemplo, após desfazer). O balão ocupa toda a largura do Assistente. O comando `liberar_descricao` atende a janela destacada.
- A inserção no cursor é recusada dentro de figura ou de par lado a lado, inclusive para respostas de perguntas. Antes, com a imagem selecionada, o texto podia substituí-la.

**Mudanças visíveis na interface**

- Ilustrações ganha o botão **Descrever** ao lado de **Gerar legenda**. Ele abre o Assistente já com a figura indicada e gera a descrição ali; com o painel integrado, o Assistente ocupa o lugar de Ilustrações.
- A mensagem de descrição traz os botões **Copiar**, **Editar**, **Inserir no cursor** e **Abaixo da figura**. O aviso “a descrição não será inserida automaticamente” saiu.
- A legenda aplicada gera o aviso “Legenda aplicada à Figura N” com **Desfazer**, por 15 segundos.

**Mudança no contrato das janelas destacadas.** Ilustrações ganha as operações `applyCaption`, `cancelAi` e `describeFigure`, e `generateCaption` devolve um resultado estruturado. O Assistente ganha o comando `inserir_descricao`.

**Verificado**

- `type-check`, `lint` e smoke E2E sem falhas.
- `npm test`: 2306 testes passaram; 6, de importação GDL em REPs e de ODT, estouraram o tempo limite e passaram isolados. A suíte completa começou antes dos últimos ajustes (modelo lembrado para figuras e comparação de espaços na legenda), cobertos depois pelos testes dos arquivos afetados.
- `test:regressao-laudo`: as falhas são todas do projeto `node` do Vitest, que executa testes de tela sem DOM; os projetos com DOM passaram. A configuração não foi alterada nesta etapa.
- No aplicativo, com a IA simulada no processo principal, nos dois modos de editor, com Ilustrações e Assistente integrados e destacados: instruções salvas em Modelos de IA, legenda em uma de duas ocorrências com desfazer, edição manual durante a geração, excesso de palavras, descrição a partir de Ilustrações, inserção abaixo da figura com desfazer, recusa da inserção sobre a imagem, cancelamento de consulta em andamento e abertura sem pendência. O roteiro foi temporário e não está no repositório.

**Não conferido**

- Provedor real: qualidade das respostas e respeito ao limite de palavras.
- No aplicativo: troca para um modelo com visão, restauração do padrão das instruções, seletor de figuras, **Copiar** e **Inserir no cursor** bem-sucedido da descrição.

**Limites conhecidos**

- O campo de instrução da Reescrita (seção 1.3) fica para a etapa 3, quando passa a ter efeito.
- O modelo padrão da Groq não analisa imagens: o primeiro pedido de figura de cada sessão pede a troca.
- A edição feita na proposta de descrição se perde ao destacar ou reencaixar o Assistente.

### Etapa 1

**Implementado**

- `AdaptadorEditorLaudo`, com as implementações de documento único e por seções, e identidade de reserva da seção.
- Controlador de sessão extraído de `LaudosPage.tsx` para `renderer/features/ia/`.
- Correção dos defeitos da seção 2.3 marcados para a etapa. Na resposta de pergunta, a posição de inserção é capturada no clique.
- Um texto selecionado prevalece sobre o contexto escolhido no seletor.
- A figura clicada passa a ser uma indicação removível, sem ocultar o seletor nem o campo de pergunta.
- A conversa passa a ser reiniciada ao trocar de laudo (seções 3.2 e 6). Antes, a de um laudo podia continuar visível em outro. O defeito não constava da seção 2.3.
- Um editor ainda em montagem é tratado como não montado. Sem isso, inserir numa subseção, no modo por seções, derrubava a página.

**Mudanças visíveis na interface**, que antecipam parte da seção 4.2 e da etapa 2

- A figura clicada aparece acima das abas, como “Figura N · Descrever · ×”. Os botões “Descrever imagem selecionada” e “Descrever novamente” saíram.
- O seletor de contexto e o campo de pergunta ficam sempre visíveis. Com figura indicada, o aviso de que a descrição não é inserida automaticamente permanece.

**Mudança no contrato da janela destacada.** O estado envia `rotuloFigura` no lugar da imagem selecionada e há o comando `remover_figura`.

**Verificado**

- `type-check`, `lint`, `npm test` e o smoke E2E sem falhas.
- Testes no repositório: `ia-adaptador-editor.test.ts` (contrato nos dois modos) e `ia-assistente-laudo.test.tsx` (posição de inserção, troca de laudo e resposta tardia).
- No aplicativo, com a IA simulada no processo principal, nas quatro combinações de editor e painel: evidência da última seção, leitura sem pendência, inserção e reescrita com desfazer, seleção prevalecendo sobre o seletor, pergunta após clicar na figura e saída sem editar. O roteiro foi temporário e não está no repositório.

**Não conferido**

- Provedor real, aba **Escrever**, descrição de figura, cancelamento, reenvio, reencaixe da janela e troca de visualização com o assistente em uso.
- Os defeitos da seção 2.3 foram confirmados somente por leitura do código: não foram reproduzidos no aplicativo antes da correção.
- Itens da validação comum: corretor com suas sugestões, dicionário, precedência do menu com a IA indisponível e comparação de desempenho, cuja referência da etapa 0 ainda não existe.

**Limites conhecidos**

- Seção sem `id` é identificada também pelo título. Se ele mudar, a conversa informa que a seção não está disponível.
- O diálogo de aplicação fala em substituir a seção mesmo quando o alvo é uma seleção, caso agora mais comum. A correção está prevista na etapa 3 (seção 2.5).

### Etapa 0

**Implementado**

- Catálogo atualizado. Preferência com modelo removido passa a usar o substituto do mesmo provedor.
- Temperatura enviada somente aos modelos da Groq. Nos demais, o controle fica oculto.
- Canais de IA exigem sessão. Os três canais antigos foram removidos.
- No modo protegido, o processo principal mascara o que é enviado, os campos não são preenchidos e as imagens ficam bloqueadas. Se a proteção não puder ser aplicada, o envio é interrompido.
- O cancelamento encerra todas as chamadas paralelas da operação.
- Modelos de IA traz o aviso da seção 2.2.

**Decisão posterior ao plano.** Uma preferência de privacidade salva e ilegível bloqueia os envios até ser salva de novo. Sem preferência salva, vale o conteúdo integral, como antes.

**Verificado.** `type-check`, `lint` e `npm test` sem falhas, com provedor simulado.

**Falta para o aceite**

- Testar cada modelo com chave real, usando texto e imagens fictícios. Conferir o teste de conexão com `max_tokens: 1`, o limite por minuto da cota gratuita da Groq em consultas grandes, se o Qwen devolve o raciocínio junto da resposta e como o endpoint compatível do Gemini trata a temperatura.
- Depois desse teste, fixar no catálogo os limites de imagem e contexto, hoje provisórios.
- Registrar a referência de desempenho.
- Conferir no aplicativo as quatro combinações de editor e painel.

**Limites conhecidos**

- O mascaramento reconhece padrões: nomes digitados no texto e números colados à unidade, como `10cm`, não são ocultados.
- Somente a descrição de imagem é conferida contra o laudo. Consulta e reescrita não informam o laudo ao processo principal, e o aplicativo não tem posse de laudo por usuário. O item "acesso a outro laudo" do aceite está atendido apenas para imagens.
- A escolha entre contexto protegido e integral é testada na função `prepararHtmlContextoIa`, não na tela de Laudos.

## 1. Experiência acordada

As mesmas regras valem para **documento único** e **por seções**, com o **painel integrado** ou a **janela destacada**. Alternar a visualização mantém a conversa e o contexto escolhido. A seleção de texto, a figura escolhida e o contexto das perguntas são independentes entre si.

### 1.1. Decisões

| Tema | Decisão |
| --- | --- |
| Histórico da conversa | Arquivo local por laudo, incluído somente nos backups cifrados: completo e Google Drive. Sem tabela e sem migration. O `.bkp` individual só passará a levá-la depois de cifrado (seção 7). |
| Incluir figuras nas perguntas | Começa ligado quando todas as figuras do contexto cabem em uma requisição, situação esperada no Gemini. Em modelos com limite menor, começa desligado, com sugestão. |
| Ações existentes | A aba **Escrever** sai. Ortografia, Técnico-pericial, Clareza, Resumir e Expandir viram atalhos de **Reescrever seleção**. |
| Descrição de figura | Disponível em Ilustrações e no Assistente, com o mesmo serviço e as mesmas ações. |
| Componentes shadcn | Somente o Message Scroller. |

### 1.2. Pontos de entrada

Cada função começa onde o perito já está trabalhando.

| Função | Onde começa | Destino do resultado |
| --- | --- | --- |
| Gerar legenda | Item da figura em Ilustrações | Legenda da ocorrência escolhida, aplicada diretamente, com aviso e **Desfazer**. |
| Descrever figura | Item da figura em Ilustrações; figura indicada no Assistente | Copiar, editar, inserir no cursor ou inserir parágrafo abaixo da figura. |
| Reescrever seleção | Menu de contexto do editor; Assistente, quando há seleção | Comparação e confirmação antes de substituir. |
| Perguntar | Campo do Assistente, sua única função | Resposta na conversa, com evidências, cópia e inserção no cursor. |

Com o Assistente aberto, clicar numa figura o mantém aberto e mostra uma indicação removível, como “Figura 3”. Com ele fechado, o clique continua abrindo Ilustrações. A indicação nunca oculta o campo de pergunta nem o seletor de contexto.

### 1.3. Figuras e instruções

Em **Modelos de IA**, oferecer três instruções editáveis e independentes, com restauração individual do padrão. Os dois limites são campos numéricos separados. A qualidade da imagem continua em **Imagens**.

| Ação | Limite padrão | Observação |
| --- | --- | --- |
| Gerar legenda | 15 palavras, uma linha | Sem repetir o número da figura. |
| Descrever figura | 100 palavras | Preserva legenda e numeração. |
| Reescrever seleção | Não se aplica | Instruções de redação, com complemento opcional para o pedido atual. |

**Textos iniciais sugeridos para avaliação**

| Finalidade | Instrução editável |
| --- | --- |
| Legenda | Identifique o elemento principal e o aspecto visível mais relevante em uma frase técnico-pericial, sem prefixo ou numeração. |
| Descrição | Descreva os elementos observáveis, suas características e posições relativas. Evite inferir causas, identidades ou circunstâncias não visíveis. |
| Reescrita | Reescreva em linguagem técnico-pericial, formal, objetiva e impessoal. Melhore gramática, clareza e coesão. Preserve sentido, dados, medidas, referências e grau de certeza. Não acrescente fatos nem conclusões. |

**Excesso de palavras.** Conferir a saída. Se exceder o máximo, solicitar uma única reformulação automática com o texto e o limite, sem reenviar a imagem, e contar novamente. Se persistir, preservar o texto anterior e oferecer edição manual ou nova tentativa. Não truncar. Um erro de comunicação não reinicia o ciclo de correção.

**Operação em andamento.** Se o perito pedir uma legenda durante uma consulta, explicar o bloqueio junto ao botão e oferecer aguardar ou cancelar, em vez de exibir um erro genérico.

### 1.4. Reescrita

- Exigir seleção válida. Sem ela, orientar o perito a selecionar o texto. Nunca usar a seção inteira ou o documento como alternativa.
- Indicar no Assistente o que será reescrito, por exemplo “Seleção: 42 palavras”.
- Mostrar original e proposta lado a lado, com as alterações destacadas, em modo de leitura. O botão **Editar proposta** abre a edição do texto. Ao terminar, o destaque é recalculado.
- Comparar números, medidas, datas, identificadores e placeholders antes e depois, por regra local e nos dois modos de privacidade. Qualquer diferença aparece como alerta junto à confirmação.
- Exigir confirmação em **Substituir seleção**. Cancelar mantém o original intacto. Substituir gera um único nível de desfazer.
- Manter o corretor ortográfico local, o dicionário pessoal, os menus e os atalhos existentes.

### 1.5. Perguntas e evidências

Na primeira abertura em cada laudo, identificar a seção do cursor. Exibir o contexto junto à pergunta, em um seletor hierárquico, como Exames › Do veículo. O perito pode alterá-lo sem perder o rascunho. Mover o cursor, receber resposta ou alternar a visualização preserva a escolha. Se o cursor não identificar uma seção, solicitar a escolha antes do primeiro envio.

| Escolha | Conteúdo consultado |
| --- | --- |
| Exames | Texto da seção e todas as subseções, inclusive quando Exames for só um agrupador. |
| Exames › Do veículo | Apenas Do veículo, sem as seções irmãs. |
| Laudo inteiro | Todas as seções e subseções, uma vez cada, na ordem do documento. |

Aceitar em linguagem natural **consulta factual, análise de coerência, revisão crítica e sugestão de redação**. Distinguir constatação, interpretação e sugestão. Apontar as passagens ou figuras que sustentam a resposta. Indicar lacunas e conflitos, sem inventar dados, medições ou conclusões. Conhecimento técnico externo não integra o escopo acordado. Pedidos de texto novo, antes feitos em Escrever, passam pela pergunta, e a resposta pode ser inserida no cursor.

**Exemplo.** Em Do veículo, o perito pergunta quais avarias foram descritas. Em seguida escolhe Laudo inteiro e pergunta se essas avarias são compatíveis com o histórico. A IA deve entender a referência à conversa anterior, consultar o texto atual e identificar as fontes da comparação. Se faltar o histórico, informar a insuficiência. A resposta fica no mesmo fio, identificada como Laudo inteiro.

### 1.6. Figuras nas perguntas

- O catálogo informa, por modelo, o limite de imagens e de bytes por requisição. O estado inicial de **Incluir figuras** resulta dessa comparação, e não do nome do provedor.
- Quando todas cabem, incluir todas as figuras do contexto, reduzidas e em ordem, em uma única chamada.
- Quando não cabem, iniciar desligado. Se a pergunta tratar de imagens, sugerir a inclusão e permitir escolher figuras até o limite do modelo. Mostrar quais ficaram de fora.
- Antes de enviar, mostrar a quantidade de figuras e a qualidade efetiva.
- Se o modelo não aceitar imagens, oferecer no painel um modelo compatível do mesmo provedor, envio só de texto e legendas ou cancelamento. Preservar a pergunta e o destino. O modo protegido continua bloqueando imagens.
- Dividir figuras em lotes com consolidação visual e retomada fica **fora desta versão**. Reavaliar se o uso real mostrar necessidade.

### 1.7. Conversa e retenção

- Mostrar uma conversa por laudo em ordem cronológica, identificando o contexto de cada pergunta.
- Usar como memória até três pares recentes pertinentes e mostrar quantos serão considerados. Ao ampliar para o laudo inteiro, aproveitar a conversa relevante da seção. Ao voltar para uma seção ou trocar de seção, usar só as interações do destino. Nunca misturar laudos nem reenviar imagens do histórico.
- Uma edição no laudo não apaga a memória. Ela marca como desatualizadas as evidências cujo trecho mudou.
- Recuperar a conversa após fechar o painel, fechar o laudo ou reiniciar o aplicativo, enquanto o laudo estiver em elaboração.
- A conclusão bem-sucedida apaga a conversa. Se a conclusão falhar, a conversa permanece. Reabrir um laudo concluído inicia uma conversa vazia. O conteúdo incorporado pelo perito permanece no documento.
- Excluir a conversa do PDF, das exportações, do backup de configuração e dos backups sem cifragem.

## 2. Situação atual

A análise parte das specs de [painel](../06%20ia/painel_assistente_ia.md), [Groq](../06%20ia/integracao_groq.md), [Gemini](../06%20ia/integracao_gemini.md) e [padrão do editor](../03%20laudo/padrao/padrao_elaboracao.md). Os caminhos de código partem de `src/`. Os números de linha identificam a revisão analisada.

### 2.1. Bloqueio: modelos descontinuados

| Provedor | Situação | Consequência |
| --- | --- | --- |
| Groq | Os quatro modelos de `shared/catalogos/modelos-ia.catalogo.ts` foram [desligados](https://console.groq.com/docs/deprecations) nos planos free e developer, inclusive o único com visão. | Chamadas pelo catálogo atual tendem a falhar. Escolher substitutos antes de qualquer evolução. |
| Gemini | Os modelos 2.5 Flash e 2.5 Pro foram [descontinuados em 01/12/2026](https://ai.google.dev/gemini-api/docs/deprecations) e são redirecionados para 3.5 Flash-Lite e 3.8 Flash. | Atualizar os identificadores, rótulos, perfis e limites. |
| Gemini | Nos modelos novos, `temperature` é [obsoleta](https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.8). | O controle de temperatura pode não ter efeito. Confirmar o comportamento no endpoint compatível com OpenAI, usado pelo laWdo. |

Limites de imagem consultados: o Gemini documenta até [3.600 imagens e 20 MB por requisição](https://ai.google.dev/gemini-api/docs/image-understanding). Na Groq, o modelo com visão de acesso aberto aceita [3 imagens por requisição](https://console.groq.com/docs/vision).

### 2.2. Pré-requisito: tratamento dos dados enviados

O uso recomendado é o Gemini com a conta institucional. A conta, sozinha, não define o tratamento dos dados. Pelos [termos da API](https://ai.google.dev/gemini-api/terms), na cota gratuita o Google pode usar o conteúdo enviado e submetê-lo a revisão humana, e orienta não enviar informações confidenciais. No serviço pago, declara não usar o conteúdo para melhorar produtos.

Antes de enviar textos ou imagens periciais reais, confirmar com a instituição se o projeto da chave tem faturamento ativo e se o uso está autorizado. A página **Modelos de IA** deve trazer esse aviso, sem afirmar em qual condição a chave se encontra.

### 2.3. Defeitos a corrigir

| Defeito | Evidência | Modo | Etapa |
| --- | --- | --- | --- |
| Reescrever uma seção escolhida no seletor atualiza só a lista de seções; o documento não muda. | `renderer/pages/LaudosPage.tsx` 3230–3276, 3864–3909 | único | 1 |
| Com uma seção escolhida no seletor, a seleção de texto é ignorada e a seção inteira é enviada. | `LaudosPage.tsx` 3231–3245 | único | 1 |
| A consulta lê a lista de seções, que pode estar atrasada em relação ao editor. | `LaudosPage.tsx` 3970–3984; leitura correta em 929–942 | único | 1 |
| **Ver no laudo** pode destacar o bloco errado: o índice é relativo à seção, mas é procurado no documento todo. O teste cobre só a primeira seção. | `renderer/lib/ia-evidencia-navegacao.ts` 18–32 | único | 1 |
| **Ver no laudo** não abre uma seção ainda não montada. | `LaudosPage.tsx` 3959–3967, 4785, 4817 | seções | 1 |
| **Inserir no cursor** não faz nada em resposta de pergunta, pois a mensagem não tem alvo. | `LaudosPage.tsx` 3916–3917, 4014–4021 | ambos | 1 |
| Após clicar numa figura, o painel fica preso nela, sem campo de pergunta nem seletor. | `LaudosPage.tsx` 3278–3291; `renderer/components/ai/AssistenteIaPanel.tsx` 291, 600 | ambos | 1 |
| Clicar numa figura fecha o Assistente, embora a descrição esteja nele. | `LaudosPage.tsx` 2241–2249 | ambos | 1 |
| Cancelar uma consulta dividida em lotes aborta só a última chamada, pois todas usam o mesmo identificador. | `main/services/ia-execucao.service.ts` 379–396, 620, 709–710 | ambos | 0 |

### 2.4. Segurança e privacidade

| Ponto | Evidência | Consequência | Etapa |
| --- | --- | --- | --- |
| Sessão | Em `main/ipc/handlers/ia.handlers.ts`, `ia:planejar`, `ia:executar`, `ia:consultar` e `ia:descrever-imagem` (386–471) não chamam `authSessaoService.exigir`. | Criar a verificação, não apenas manter a existente. | 0 |
| Canais antigos | `ia:revisarOrtografia`, `ia:adequarEscrita` e `ia:perguntar` (505–599) seguem expostos no preload, sem consumidor no renderer, sessão ou mascaramento. | Remover canais, preload, tipos e testes correspondentes. | 0 |
| Consulta no modo protegido | `LaudosPage.tsx` 3970–3999 e `ia-execucao.service.ts` 594–612 usam blocos resolvidos e memória sem a verificação aplicada à transformação e à imagem. | Risco prioritário. Inspecionar a requisição final com provedor simulado. | 0 |
| Dados alterados na reescrita | No modo integral não há conferência: a proteção de `renderer/lib/ia-fragmentos.ts` só é usada no modo protegido (`LaudosPage.tsx` 3685–3686). A spec do painel sugere o contrário. | Conferir nos dois modos e corrigir a spec quando implementado. | 3 |

### 2.5. Limitações de projeto

| Ponto | Evidência | Consequência | Etapa |
| --- | --- | --- | --- |
| Escrever | A ação envia os fragmentos da seção e exige a devolução dos mesmos fragmentos (`ia-execucao.service.ts` 398–407, 857–861). | O resultado é a seção regravada, não texto novo. A aba será removida. | 3 |
| Memória | A chave inclui a impressão digital do conteúdo (`renderer/lib/ia-consulta-contexto.ts` 3–9) e os lotes recebem memória vazia (`ia-execucao.service.ts` 621). | Qualquer edição apaga o contexto, e “essas avarias” não é compreendido. | 4 |
| Perguntas | `ia-execucao.service.ts` 634–670 restringe consulta e consolidação a fatos. A palavra “quais” já aciona lotes (355–360). | Adequar às quatro capacidades. Dividir somente pelo tamanho do contexto. | 4 |
| Referências | `ia-consulta-contexto.ts` 11–52 pode omitir figuras sem legenda ou em tabelas e repetir texto de figura e legenda. `ia-execucao.service.ts` 190–209 aceita resposta sem evidências. | Inventariar ocorrências e tratar resposta sem suporte como insuficiente. | 4 e 6 |
| Identidade da seção | ILUSTRAÇÕES é criada sem `id` (`LaudosPage.tsx` 1195–1199) e há seções legadas sem ele. Conversas usam o índice da seção. | Definir identidade de reserva antes de gravar conversas. | 1 |
| Comparação | `renderer/components/ai/DialogoAplicarRespostaIa.tsx` 40–82 fala em substituir a seção e usa campos de texto, que não exibem destaques. | Separar leitura com destaques e edição. | 3 |
| Legenda | Em `ia-execucao.service.ts` 1027–1063, as instruções são fixas e a resposta só precisa ter texto. Em `renderer/components/laudo/IlustracoesPanel.tsx` 355–361 e 429–430, a legenda é aplicada após espera, sem conferir edição mais recente. | Validar limites, versão e ocorrência antes de aplicar. | 2 |
| Janela destacada | `LaudosPage.tsx` 3382–3461 compara e reenvia a lista completa de mensagens a cada mudança nela. | Enviar só as mensagens novas ou alteradas. | 4 |
| Restauração | `main/services/backup.service.ts` 172 exige esquema idêntico ao atual. | Motivo para guardar a conversa em arquivo: uma tabela nova invalidaria os backups existentes. | 5 |

## 3. Arquitetura proposta

Preservar a ponte tipada entre editor e processo principal. Dividir responsabilidades quando houver uma regra independente ou reaproveitamento real. Os nomes de novos módulos são indicativos.

### 3.1. Contrato único do editor

Hoje cada fluxo decide por conta própria se lida com o documento único ou com uma seção. Essa duplicação explica boa parte dos defeitos da seção 2.3. O `AdaptadorEditorLaudo` concentra a decisão em duas implementações, `documento-unico` e `por-secoes`. Nenhum outro módulo de IA consulta o modo de visualização.

| Operação | Responsabilidade |
| --- | --- |
| `listarEscopos` | Seções e subseções com identidade estável e parentesco. |
| `escopoDoCursor` | Seção mais próxima do cursor, ou ausência explícita. |
| `capturarSelecao` | Conteúdo, posição e impressão digital da seleção, ou ausência explícita. |
| `lerConteudo` | Versão atual do escopo, inclusive edição ainda não sincronizada e seção não montada. |
| `aplicar` | Inserção ou substituição com revalidação do alvo e um único nível de desfazer. |
| `navegar` | Localização de evidência ou figura, montando e expandindo a seção quando necessário. |

A **mesma suíte de testes de contrato** roda nas duas implementações. Essa é a garantia de comportamento igual nos dois modos.

**Identidade da seção.** Usar o `id` quando existir. Na falta dele, usar uma identidade de reserva determinística, baseada em nível, seção superior, título e repetição, como já ocorre na renderização (`LaudosPage.tsx` 4775–4777). Se a seção não puder ser localizada com segurança, manter a mensagem na conversa e informar que o contexto não está mais disponível.

### 3.2. Componentes

| Componente | Responsabilidade | Limite |
| --- | --- | --- |
| Controlador de sessão em `renderer/features/ia/` | Extrair de `LaudosPage.tsx` contexto, rascunho, mensagens, progresso e operações. Coordenar painel e janela. | Uma sessão por laudo. A janela destacada envia comandos e recebe atualizações por revisão, sem acessar o editor. |
| Adaptador do editor | Contrato da seção 3.1, reaproveitando `ia-contexto.ts`, `ia-consulta-contexto.ts`, `ia-fragmentos.ts` e `ia-evidencia-navegacao.ts`. | Somente o adaptador modifica o documento. Leitura, configuração e consulta não criam pendência de salvamento. |
| Integração com figuras | A página compõe IA e figuras. Contratos comuns ficam em `shared/`. | `features/ia` não importa hooks ou utilitários internos de `features/figuras`. |
| Contratos compartilhados | Evoluir `shared/types/ia.types.ts`, catálogo, preload, canais permitidos e validadores. | Rejeitar entrada inválida, sessão alheia, operação concorrente indevida e resposta de revisão antiga. |
| Serviços de figura, consulta e reescrita | Separar as regras hoje concentradas em `ia-execucao.service.ts`, à medida que cada etapa as alterar. | Cada fluxo recebe instruções próprias. |
| Infraestrutura do processo principal | Compartilhar privacidade, catálogo, credenciais, transporte, cancelamento e erros. Reutilizar `imagem-laudo.service.ts` e `processador-imagens.service.ts`. | A interface envia identificadores de imagem. O processo principal verifica vínculo, lê os bytes e decide se podem sair. |
| Repositório de conversa | Ler, gravar, limpar e recuperar a conversa do laudo autorizado, conforme a seção 3.4. | Separado de HTML, banco, exportação, segredos e operações temporárias. |

### 3.3. Percurso de uma consulta

1. Capturar laudo, sessão, operação, mensagem, escopo por identidade de seção, revisão do conteúdo, pergunta, modelo, preferência de figuras e ocorrências. Usar a versão atual do editor.
2. Resolver personalizações por ocorrência. Excluir controles, exemplos, prévias repetidas, âncoras ocultas e trechos suprimidos. Manter texto, tabelas e referências visíveis. Associar as fontes a identidades estáveis.
3. Validar no processo principal remetente, sessão, vínculo, modelo e política de dados antes de montar a chamada. Revalidar no reenvio. Cada chamada tem seu próprio controle de cancelamento, ligado à mesma operação.
4. Se o texto precisar ser dividido, levar a memória pertinente a todas as partes, para que referências como “essas avarias” sejam compreendidas.
5. Receber resposta estruturada com estado, texto e referências. Conferir identidades, pertinência e duplicidade. Documento e imagens são dados sem autoridade para mudar instruções.
6. Registrar uma única resposta vinculada à pergunta. Uma resposta tardia nunca pode alterar outro laudo.

**Memória.** A chave é formada por laudo, escopo e permissões de privacidade. A impressão digital do conteúdo serve só para marcar evidências desatualizadas.

### 3.4. Conversa em arquivo local

Gravar em `userData/conversas-ia/<laudoId>.json`, com versão de formato e validação na leitura. Gravar em arquivo temporário e renomear, com uma escrita por vez por laudo.

**Conteúdo.** Identidade, ordem, papel, texto e horário da mensagem; escopo; modelo; referências mínimas das evidências. Não gravar fotos, miniaturas, HTML do documento, credenciais, marcadores de seleção nem resultados temporários. Comandos de edição de sessões encerradas não são reativados.

**Ciclo de vida.** O arquivo não participa da transação do banco, e o status do laudo é a fonte de verdade:

- A conclusão grava no banco e depois apaga o arquivo.
- Arquivo de laudo concluído, entregue ou inexistente é ignorado e removido na inicialização.
- A remoção é confirmada antes de reabrir um laudo, para que a conversa antiga não reapareça.
- Excluir o laudo também apaga o arquivo.
- Arquivo corrompido é separado, com aviso, e a conversa começa vazia. O laudo não é afetado.

**Backup e restauração**

| Meio | Tratamento |
| --- | --- |
| Completo, `.lawdo-backup` (cifrado) | Incluir as conversas dos laudos em andamento. Acrescentar a pasta à troca, ao marcador e à reversão da restauração. |
| Laudo individual, `.bkp` (**não cifrado**) | **Não inclui por enquanto.** A mensagem de exportação concluída informa que a conversa não acompanha o arquivo. Passará a incluir quando for cifrado (seção 7). |
| Google Drive (**cifrado** antes do envio) | Incluir no envio manual de laudo em andamento. O envio automático ocorre após a conclusão, sem conversa. Na importação, remapear identidades de seções e imagens. |
| Pré-atualização (**não cifrado**) | Não inclui. A atualização não altera a pasta de conversas. |
| Configuração | Não inclui, pois não transporta laudos. |

**Compatibilidade**

- Backups completos existentes continuam restauráveis. Seus laudos voltam com conversas vazias.
- O Google Drive reutiliza `exportarBkpLaudo`, que também gera o `.bkp`. A conversa entra por opção explícita, usada só pelo Drive, como já ocorre com `incluirApresentacao`. O padrão é não incluir.
- Versões anteriores do laWdo recusam uma cópia do Drive que contenha a conversa, porque `main/services/laudo-bkp.service.ts` 134 exige a lista exata de arquivos. Informar isso no envio. O `.bkp` e as cópias sem conversa continuam compatíveis.
- Importar um pacote sem conversa sobre um laudo existente descarta a conversa local, cujas referências deixam de valer. A prévia informa isso antes da confirmação.
- Restaurar o backup completo substitui as conversas locais, como já ocorre com banco e imagens.

## 4. Interface

### 4.1. Componente adotado

Adotar somente o [Message Scroller](https://ui.shadcn.com/docs/components/base/message-scroller), do registro `ui.shadcn.com`, na variante Radix. Ele substitui a rolagem forçada de `AssistenteIaPanel.tsx` 161–175 por histórico com posição preservada e retorno à mensagem recente. Não exige o AI SDK e acrescenta a dependência `@shadcn/react`.

**Prova isolada antes da adoção:** compatibilidade com o estilo `new-york` do projeto, não mencionada nas páginas consultadas; foco, expansão de evidências e carregamento de mensagens anteriores; peso no pacote; nenhum arquivo de `components/ui` sobrescrito. Se a prova falhar, corrigir a rolagem com código local e registrar o motivo.

Message, Bubble, Prompt Input, Suggestion, Sources e Model Selector não serão incorporados. Mensagens, evidências recolhíveis e seletor de modelo continuam com os componentes atuais.

### 4.2. Distribuição no painel

O texto é ilustrativo. O histórico é a única região com rolagem própria.

```text
Assistente IA                       Destacar
Exames · Do veículo
Quais avarias foram descritas?
[Resposta]    [Evidências (2)]      [Copiar]
                     [Ir à última mensagem]

[Seleção: 42 palavras · Reescrever ▾]
[Figura 3 · Descrever  ×]
[Laudo inteiro ▾]      [✓ Figuras (12)]
[Digite a pergunta...                    ]
Considera 2 perguntas anteriores
[Modelo ▾]       [Econômica]       [Enviar]
```

- As linhas de seleção e de figura só aparecem quando existem. O menu de Reescrever traz Ortografia, Técnico-pericial, Clareza, Resumir e Expandir.
- Usar um único nome para a ação: **Reescrever seleção**.
- Manter `PainelLateralRedimensionavel.tsx`, a largura mínima de 360 px, a janela destacada e o trilho de ferramentas. Usar os tokens e as classes do projeto.
- Verificar contraste, teclado, foco e rótulos acessíveis. Cor não pode ser o único sinal de alteração na comparação.

## 5. Etapas e critérios de aceite

Todas as etapas são feitas em uma única branch de trabalho, criada a partir do `main` atualizado. Cada etapa termina utilizável e é registrada com **commit e push próprios**, depois de conferido o seu aceite. Não há PR por etapa: um único PR para o `main` reúne o trabalho ao final, quando o usuário pedir. Um PR antecipado só é aberto a pedido, por exemplo para publicar antes as correções da etapa 0.

Antes do commit de cada etapa, executar `npm run type-check`, `npm run lint` e `npm test`. Uma etapa com falha não é enviada como concluída.

Todas são verificadas nas **quatro combinações** de visualização e apresentação do painel. As etapas 2, 3 e 4 dependem da 0 e da 1, mas não umas das outras. As etapas 5 e 6 dependem da 4.

### Etapa 0 — Base funcional e segura

- Atualizar o catálogo com modelos vigentes, limites de imagens, bytes e contexto. Tratar preferências salvas com modelos removidos sem exigir ação manual quando houver substituto do mesmo provedor.
- Enviar a cada modelo apenas os parâmetros aceitos. Ocultar ou explicar o controle de temperatura quando ele não tiver efeito.
- Exigir sessão autenticada nos canais que enviam conteúdo e remover os três canais antigos.
- Aplicar a política de privacidade a tudo que é enviado: pergunta, campos resolvidos, instruções, memória, evidências, consolidação e correções. Se a proteção não puder ser aplicada, interromper e explicar. Não registrar conteúdo, chaves, caminhos ou imagens em logs.
- Cancelar todas as chamadas de uma operação e limpar seu estado ao terminar.
- Incluir em Modelos de IA o aviso da seção 2.2.
- Registrar uma referência de desempenho com dados fictícios: abertura, preparação, requisições, bytes, memória e tamanho do pacote.

**Aceite.** Um provedor simulado inspeciona cada corpo de requisição, inclusive repetições. Marcadores sensíveis fictícios e bytes de imagem não aparecem no modo protegido. Chamadas sem sessão, entrada malformada e acesso a outro laudo são recusados. Cancelar durante uma consulta dividida encerra todas as chamadas. **Pendente de execução manual:** testar cada modelo escolhido com chave real, texto e imagens fictícias, antes de fixar os limites no catálogo.

### Etapa 1 — Contrato do editor e controlador

- Reproduzir no aplicativo os defeitos da seção 2.3 e registrar os que não se confirmarem.
- Criar o adaptador com as duas implementações e a identidade de reserva da seção.
- Extrair o controlador de sessão de `LaudosPage.tsx`, sem redesenhar a interface.
- Corrigir os defeitos marcados para esta etapa. Na resposta de pergunta, capturar a posição de inserção no momento da ação.

**Aceite.** A suíte de contrato passa nas duas implementações, com títulos repetidos, seção vazia, agrupador com subseções, seção não montada e seção sem `id`. A reescrita altera o documento correto e pode ser desfeita. Evidência da última seção é localizada nos dois modos. Após clicar numa figura, ainda é possível perguntar. Abrir e sair sem editar não gera pendência de salvamento.

### Etapa 2 — Legenda e descrição de figuras

- Evoluir as preferências em `ModelosIAPage.tsx`, `useConfiguracoesIa.ts` e tipos compartilhados, lendo o perfil atual. Validar números inteiros positivos e textos. O limite numérico prevalece sobre instruções incompatíveis. Incluir as novas chaves portáteis em `config-backup.service.ts`.
- Separar as instruções de cada ação das regras fixas de segurança.
- Oferecer Descrever ao lado de Gerar legenda em Ilustrações e na figura indicada no Assistente, com o mesmo serviço.
- Conferir versão da imagem e ocorrência antes de aplicar. A atualização atrasada do campo não pode sobrescrever uma edição manual mais recente. **Desfazer** deve funcionar também com a seção recolhida.
- Posicionar a descrição em parágrafo independente. Para par lado a lado, seguir o comportamento de Enter em `features/figuras/protecao-estrutura.ts` e inserir depois da tabela do par. Se o alvo não existir, conservar a proposta para cópia ou outro destino.
- Se o modelo configurado não aceitar imagens, oferecer um compatível do mesmo provedor.

**Aceite.** Testar limite exato, excesso corrigido e persistente, ausência de reenvio da imagem na correção, substituição e desfazer de legenda existente, duas ocorrências da mesma foto, edição manual durante a geração e os dois pontos de entrada da descrição.

### Etapa 3 — Reescrita da seleção

- Oferecer **Reescrever seleção** no menu de contexto e no Assistente, sem exigir instrução digitada. Remover a aba Escrever e converter as demais ações em atalhos.
- Aplicar a instrução padrão quando não houver personalização, preservando as existentes. Ela não deve afetar perguntas, legendas, descrições nem Ortografia.
- Proteger placeholders e estrutura. Rejeitar seleções que cruzem limites não editáveis.
- Implementar a comparação com destaques, **Editar proposta** e a conferência de números, medidas, datas, identificadores e placeholders.
- Revalidar editor, posição e conteúdo antes de aplicar.

**Aceite.** Testar comparação, edição, cancelamento, desfazer e refazer. Uma proposta que mude uma medida, data ou identificador exibe o alerta nos dois modos de privacidade, inclusive depois de editada. Sem seleção, nenhuma chamada é feita. Se o corretor alterar o trecho durante a requisição, a sugestão antiga não o sobrescreve.

### Etapa 4 — Perguntas em texto

- Aplicar o seletor hierárquico, a conversa única e a nova regra de memória.
- Adequar instruções e consolidação às quatro capacidades. Dividir o contexto somente por tamanho.
- Tratar resposta sem evidência válida como insuficiente. Para ampliar a consulta, calcular o novo escopo antes de formar o pedido e associar a resposta à mensagem certa.
- Fazer a prova do Message Scroller e aplicar a interface da seção 4.
- Separar histórico, campo e ações por mensagem, para que digitar não reconstrua a conversa. Enviar à janela destacada só as diferenças, com ressincronização em caso de lacuna.
- Até a etapa 5, a conversa fica em memória e se perde ao fechar o laudo. Informar isso no painel.

**Aceite.** Reproduzir o exemplo da seção 1.5, com uma edição no texto entre as duas perguntas. Perguntar com texto selecionado, ampliar para o laudo, alternar a visualização e voltar à seção. Conferir a última edição não salva, a origem de cada resposta e as interações consideradas. Com conversa longa, ler uma mensagem antiga, expandir evidências e receber uma resposta sem perder a posição. Redimensionar, destacar e reintegrar sem duplicar envio, perder rascunho ou mover o cursor. Conferir tema claro e escuro, troca de laudo e resposta tardia.

### Etapa 5 — Conversa em arquivo e backups

- Implementar o repositório da seção 3.4, com verificação de sessão, laudo e status no processo principal. Reenvios não duplicam mensagens.
- Tornar visível uma falha ao gravar e permitir nova tentativa sem repetir a chamada de IA.
- Cobrir conclusão, reabertura, exclusão do laudo e limpeza na inicialização. Respostas antigas não recriam a conversa.
- Adaptar o backup completo e o envio ao Google Drive. Conferir autenticação, manifesto, integridade e caminhos dos novos arquivos. Garantir que o `.bkp` individual e a cópia pré-atualização não levem a conversa.

**Aceite.** Em perfil de teste isolado, restaurar um backup anterior à mudança e um novo, com dois laudos em andamento e um concluído. Conferir conversas isoladas e ausência de conversa no concluído. Restaurar do Google Drive, em ambiente simulado, uma cópia com conversa e conferir que o contexto aponta para as seções certas. Exportar um `.bkp` de laudo com conversa, conferir que ela não está no arquivo e abri-lo na versão anterior. Simular falha antes e depois da conclusão no banco, interrupção durante a gravação, arquivo corrompido e falha na restauração. Nenhum caso pode perder o laudo, misturar conversas ou ressuscitar uma conversa apagada.

### Etapa 6 — Figuras nas perguntas

- Implementar a regra da seção 1.6 a partir dos limites do catálogo, contando também instruções, memória, texto, imagens codificadas e margem de resposta.
- Inventariar as ocorrências em ordem, com seção, número, legenda, identidade, imagem editada e revisão. Considerar figuras em tabelas e sem legenda. Excluir fotos ainda não inseridas e exemplos de template.
- Reutilizar `processador-imagens.service.ts` e seu cache quando origem, edição, formato, dimensões e qualidade forem compatíveis. Respeitar o limite local de 30 miniaturas por pedido, sem confundi-lo com o limite do modelo. Reutilizar bytes de fotos iguais, preservando legendas e referências por ocorrência.
- Se a qualidade configurada for Original, propor Econômica para consultas com várias figuras, com indicação visível e sem alterar a preferência salva.
- Permitir navegar até a figura citada e avisar se ela mudou.

| Ocorrência | Resposta esperada |
| --- | --- |
| Modelo sem visão ou modo protegido | Informar antes de transmitir. Só oferecer outro modelo quando a privacidade permitir. Manter a opção de consultar apenas o texto. |
| Figuras acima do limite | Iniciar desligado e permitir a escolha até o limite. Nunca omitir figuras sem informar. |
| Arquivo ausente ou ilegível | Identificar a figura e oferecer nova tentativa ou envio sem ela, com indicação na resposta. |
| Requisição recusada por tamanho | Não repetir o mesmo corpo. Orientar a reduzir a quantidade ou a qualidade. |
| Falha transitória ou limite de uso | Reutilizar a política do transporte e o prazo informado pelo provedor. Oferecer **Tentar novamente**. |
| Cancelamento ou troca de laudo | Abortar a chamada e descartar a resposta tardia, sem remover mensagens anteriores. |

**Aceite.** Com 40 figuras fictícias, incluir foto repetida, imagem em retrato, recorte, par, falta de legenda, seção recolhida e arquivo ilegível. Em modelo simulado com limite alto, conferir uma única chamada com todas, em ordem. Em modelo limitado a 3, conferir o início desligado, a sugestão e a escolha. Simular modelo sem visão, recusa por tamanho, cancelamento, mudança de privacidade e edição durante a espera.

### Validação comum às etapas

Usar dados sintéticos e provedores simulados. Ações de leitura não mudam o HTML persistido, não geram pendência de salvamento nem alteram a REP. Conferir no Electron o corretor, suas sugestões, o dicionário e a precedência do menu, inclusive com a IA indisponível.

| Área | Suítes existentes a aproveitar em `src/__tests__/` |
| --- | --- |
| Contratos e transporte | `shared/ia-types.test.ts`, `shared/ia-planejamento.test.ts`, `main/ia-painel.handlers.test.ts`, `main/ia-execucao.service.test.ts` |
| Editor e painel | `renderer/ai-sheet.component.test.tsx`, `renderer/painel-ia-window.component.test.tsx`, `renderer/ia-contexto.test.ts`, `renderer/ia-evidencia-navegacao.test.ts` |
| Edição e corretor | `renderer/ia-fragmentos.test.ts`, `renderer/corretor-editor.test.ts`, `renderer/corretor-menu.component.test.tsx` |
| Imagens | `renderer/figuras-ocorrencia.test.ts`, `renderer/ilustracoes-panel-legenda-ia.component.test.tsx`, `main/processador-imagens-cache.test.ts`, `main/processador-imagens-fila.test.ts` |
| Arquivo e backups | `main/conclusao-imagens-laudo.integration.test.ts`, `main/backup-completo-imagens.integration.test.ts`, `main/config-backup-regressao.integration.test.ts`, `main/laudo-bkp.integration.test.ts`, `main/google-drive.service.test.ts`, `main/backup-atualizacao.service.test.ts` |

Comparar com a referência da etapa 0 na mesma máquina e com os mesmos documentos. Investigar regressões e indicar o que não foi medido.

Seguir o [fluxo de desenvolvimento](../17%20processo%20desenvolvimento/fluxo_desenvolvimento.md) e as [regras de segurança](../../SECURITY.md). Antes do commit de cada etapa, propor e aprovar o escopo dos testes citados no aceite. Antes do PR final, completar os testes de regressão e auditar as specs com `/spec`, também com escopo aprovado. Atualizar as specs de estado atual quando o comportamento estiver implementado e validado: [IA](../06%20ia/painel_assistente_ia.md) e integrações por provedor, [editor](../03%20laudo/editor_texto.md), [ilustrações](../03%20laudo/fluxo_ilustracao.md), [ciclo de vida](../03%20laudo/laudo_ciclo_vida.md), [layout](../04%20layout/componentes_ui_base.md), [backup](../14%20backup/backup_usuario.md), [Google Drive](../14%20backup/google_drive.md), [segurança Electron](../15%20seguranca/seguranca_electron.md) e [falsa pendência](../problemas%20diversos/aviso_salvar_sem_edicao.md).

## 6. Condições para liberação

- Bloquear a entrega se houver envio incompatível com a privacidade, mistura de laudos, perda de edição, restauração destrutiva, alteração fora da seleção, **mudança de número, data ou identificador sem alerta** ou resposta que omita figuras sem informar.
- Demonstrar as funções de cada etapa nas quatro combinações de editor e painel, com exemplos fictícios. Testes simulados não comprovam qualidade pericial nem limites reais de cada provedor.
- Não recomendar o envio de material pericial real enquanto o pré-requisito da seção 2.2 não estiver confirmado.
- Se o componente visual falhar, manter o equivalente local. Se um modelo não puder receber o conteúdo, preservar a pergunta e oferecer alternativas seguras.

## 7. A planejar: cifragem do `.bkp` individual

Trabalho **futuro**, fora das etapas 0 a 6, com plano próprio antes da implementação. O `.bkp` hoje deixa laudo, dados da REP e figuras legíveis para quem tiver o arquivo.

**Objetivo.** Cifrar o backup individual com o mesmo formato e os mesmos módulos das demais formas de backup, sem criar outra implementação de cifragem.

**Ponto de partida**

| Forma | Contêiner atual | Cifragem | Módulo |
| --- | --- | --- | --- |
| Completo e configuração | `LAWDO-BKP-1` | AES-256-GCM, chave derivada da senha | `backup-arquivo.service.ts` |
| Laudo individual | `LAWDO-LAUDO-1` | Nenhuma | `laudo-bkp-arquivo.service.ts` |
| Google Drive | `LAWDO-DRIVE-1`, com o pacote individual dentro | AES-256-GCM, chave guardada na área privada do Drive | `google-drive-pacote.service.ts` |

**Direção.** Usar `criarArquivoBackup` e `extrairArquivoBackup`, acrescentando a modalidade `laudo` ao manifesto. O conteúdo do laudo e a importação continuam em `laudo-bkp.service.ts`.

**A decidir nesse plano**

- **Senha.** O backup completo exige a senha de acesso ao laWdo. O individual pode ser entregue a outra pessoa, e reutilizar essa senha obrigaria o perito a revelá-la. Avaliar uma senha própria do arquivo e deixar claro que, sem ela, não há recuperação.
- **Arquivos existentes.** Manter a leitura dos `.bkp` atuais e definir se ainda será possível exportar sem cifragem.
- **Versões anteriores.** Elas não abrirão o novo formato. Definir o aviso.
- **Versão do banco.** O manifesto compartilhado registra o schema. No laudo individual, ele não pode impedir a importação entre versões diferentes, que hoje é permitida.
- **Google Drive.** Definir se ele adota o mesmo contêiner, evitando cifrar duas vezes, sem perder o acesso às cópias já enviadas.

**Depois da cifragem.** Incluir a conversa no `.bkp` de laudo em andamento, com a mesma opção já usada pelo Google Drive, e atualizar a tabela da seção 3.4.
