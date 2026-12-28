# Integração atual com a API GDL

## Limite e fluxos

A integração usa o GDL como fonte de consulta. Há consulta/importação individual de REP, atualização local de REP existente, fotos para ilustrações e listagem de “Minhas REPs”. O renderer recebe contratos normalizados, incluindo o identificador GDL necessário à listagem, sem JSON bruto, credenciais, URLs de download ou caminhos locais; `gdl.service.ts` controla HTTP, credenciais e normalização. O laWdo não envia alterações locais ao GDL. A atualização da listagem, manual ou automática, consulta somente a grade web `MinhasReps.aspx` e sua paginação. Não abre `REP/Default.aspx?rep_id=...` para cada REP nem aciona o caminho de detalhamento associado ao possível efeito indireto de status. Leitura individual de detalhes é um fluxo separado, não uma etapa da coleta da lista.

## Preferência da listagem de REPs

A página API GDL controla a preferência por instalação, inicialmente desativada. Ativar e desativar usam o botão da preferência, sem confirmação adicional; salvar credenciais válidas na página API GDL também ativa a listagem. Quando desligada, ambos bloqueiam atualização remota; o Dashboard oculta a tabela e orienta ativar a listagem, enquanto o modal REPs → Listar REPs conserva a política de snapshot anterior com menos de 30 minutos. Com a opção ativada, o cache mantém a validade de dez minutos para atualização, e a coleta percorre apenas as páginas da grade web. O processo principal bloqueia o canal de atualização quando a preferência está desligada; desligá-la durante uma consulta impede novas páginas e a publicação do resultado parcial, mantendo o snapshot anterior. Requisições já enviadas podem terminar. A preferência continua controlando a consulta remota da grade, embora a listagem atual não abra detalhes individuais.

```text
REPsPage ou LaudosPage → diálogo de revisão → preload → gdl.handlers
  → atualizacao-rep-gdl.service → consulta GDL e adaptador B-601 ou B-602
  → comparação seletiva → transação local de REP, laudo e seções derivadas
```

## Atualização local de REP existente

O fluxo exige número `número/ano` e exame B-601 ou B-602. `gdl:preparar-atualizacao-rep` gera prévia de diferenças; `gdl:aplicar-atualizacao-rep` aceita apenas o identificador efêmero, IDs emitidos pela prévia e a confirmação de reabertura. Valores vazios do GDL não são aplicáveis e o main não aceita valores arbitrários do renderer.

A prévia fica somente em memória por dez minutos e captura `updated_at` da REP e do laudo. Expiração ou alteração concorrente exige nova consulta. A seleção começa marcada e pode ser reduzida pelo usuário.

Peças são correlacionadas por `codPecaGdl`, identificador interno que não é exibido nem constitui sozinho uma diferença. `idLocal`, origem e marcador de alteração local também não participam da comparação. Cada peça alterada mostra tipo, identificação, quantidade de alterações e detalhes recolhíveis por campo, comparando explicitamente o valor local anterior ao valor atual do GDL. Peça existente preserva `idLocal`; peça nova é adicionada e peça local ausente da resposta não é removida.

A escrita ocorre em transação local: atualiza REP, reabre REP e laudo concluído ou entregue quando houver confirmação e reconcilia seções condicionais. Antes de reabrir um laudo concluído ou entregue, a conversa do Assistente IA é removida; se a remoção falhar, a atualização não ocorre. A auditoria registra atualização e transição aplicável. Após sucesso, a operação efêmera é descartada, o diálogo fecha e a tela recarrega. O diálogo mostra a orientação genérica de conexão/VPN para qualquer erro de consulta/aplicação, inclusive erros locais; o detalhe técnico é enviado ao logWarning e não exibido. Oferece nova tentativa explícita, sem retry automático.

## Atualização por bloco condicional

```text
Restaurar dados da REP (bloco) → preload → gdl.handlers
  → atualizacao-rep-gdl.service + atualizacao-bloco-gdl.service → gravação parcial da REP
```

`gdl:preparar-bloco-condicional` exige sessão local, origem de até 1024 caracteres e REP `número/ano` do laudo; quando a abertura de detalhes exige confirmação, devolve a consulta pendente e é chamado novamente com ela. `gdl:aplicar-bloco-condicional` recebe somente o identificador efêmero e revalida remetente, usuário, identidade GDL e validade. A gravação recusa REP alterada desde a consulta e laudo concluído ou entregue, atualiza apenas a REP e registra auditoria. Nada é enviado ao GDL. O comportamento no editor está em [Blocos condicionais](../03%20laudo/bloco_condicional.md#origem-determinística-e-restauração).

## Fronteiras e verificação

A API e a página web do GDL são fronteiras não confiáveis e imutáveis pelo aplicativo. 401/403, 404 e respostas inesperadas têm mensagens específicas. `atualizacao-rep-gdl.service.test.ts` cobre comparação seletiva, correlação de peças e encaminhamento do estado anterior ao laudo; `atualizar-rep-gdl-dialog.component.test.tsx` cobre a apresentação local/GDL e o fechamento após sucesso. Rede real, autenticação web e HTML de produção dependem de homologação controlada.

## Ambiente efetivo e configuração

Produção é o ambiente padrão. Homologação só pode ser selecionada quando a preferência local `gdl_homologacao_habilitada` é `true`; `resolverAmbienteGdl()` aplica a mesma regra no renderer e no main, inclusive para consulta individual, listagem, teste de conexão e validação de credenciais. Valor ausente, desconhecido ou homologação desabilitada resolve para Produção. A página API GDL oculta Homologação até sua habilitação e, ao desabilitá-la, seleciona Produção. Credenciais são separadas por ambiente; o carregamento da UI descarta resposta atrasada de um ambiente já trocado. Salvar credenciais, selecionar ambiente e limpar o estado de validação são etapas sequenciais, sem transação única.

`gdl_homologacao_habilitada` pertence às chaves do backup de Configuração; a preferência `gdl_listagem_reps_habilitada` não pertence a essa lista. O backup Completo inclui ambas pelo banco. A preferência de listagem continua desligada por padrão mesmo quando o ambiente é Produção.

### Endereço do servidor

Os endereços de Produção (`www.gdl.sesp.parana`) e Homologação (`iishml01.pr.gov.br`) são fixos em `ENDERECO_API_GDL`, em `gdl.service.ts`, e valem para API, fotos, login web, validação e teste de rede. Nenhuma configuração os altera: valores `gdl_url_*` existentes no banco são ignorados. Mudança do endereço oficial exige nova versão do aplicativo. `gdl.service.test.ts` cobre os dois ambientes.

## Certificado do servidor de Produção

O certificado de `www.gdl.sesp.parana` é emitido por uma autoridade interna que o Electron não reconhece (`-202`). `gdl-certificado.service.ts` decide cada verificação das sessões de API, fotos e web; os demais endereços, inclusive Homologação, seguem o resultado do sistema. O `-202` encobre nome divergente e vencimento, por isso o serviço confere o nome e a validade no próprio certificado.

| Certificado apresentado em Produção | Decisão |
|---|---|
| Autoridade reconhecida pelo sistema | aceitar |
| Primeiro acesso, com o nome correto | aceitar e memorizar |
| Igual a um memorizado, inclusive vencido | aceitar; se vencido, registrar aviso |
| Diferente dos memorizados ou registro local ilegível | pausar e pedir confirmação |
| Emitido para outro nome, revogado ou recusado por outro motivo | recusar, sem oferecer confirmação |

`userData/gdl/certificados.json` guarda os certificados aceitos no primeiro acesso ou confirmados pelo usuário. Se a gravação falhar, o registro vale em memória até o fechamento. O registro não entra em backup.

Durante a pausa a conexão é recusada antes do envio de qualquer requisição, portanto sem login, senha ou formulário. O certificado pendente fica em memória e viaja no snapshot da conexão como `certificadoPendente`, com emissor, validade e impressão digital do novo e do último conhecido, somente quando o ambiente é Produção. O agendador da lista fica suspenso. Se o servidor voltar ao certificado anterior sem resposta do usuário, o aviso permanece até a resposta ou o reinício.

`gdl:confirmar-certificado` exige sessão local e recebe a impressão digital exibida; o main só aceita se ela ainda for a pendente, registra a decisão na auditoria e notifica a mudança de contexto. O Electron conserva a recusa na sessão de rede mesmo após encerrar as conexões; por isso, confirmar cria sessões novas para a API e para as fotos e descarta as sessões web.

`node scripts/gdl/verificar-certificado.mjs` lê os certificados apresentados por Produção e Homologação para conferência com a TI. Abre somente a conexão segura, sem credenciais nem chamadas à API, e ignora o proxy do sistema.

## Estado compartilhado da conexão

A fonte canônica é `ConexaoGdlService`, em `gdl-conexao.service.ts`, configurado por `gdl.service.ts`. O estado fica em memória; a validação persistida por ambiente em `userData/gdl/validacao-sessao.json` pode inicializar a informação de credenciais, mas não comprova recuperação atual de dados. `src/shared/gdl/conexao.ts` define schema e `apresentarConexaoGdl()`, compartilhado pelo header, Dashboard e página API GDL.

O snapshot inclui ambiente, revisão de contexto, `versaoEstado` monotônica, rede, credenciais, web, datas e andamento, além de `ultimoTesteRede` (resultado, data e duração) e `acessoAutenticado` (origem API/web, sucesso/rejeitada/falha, data, último sucesso e rejeição pendente) e, quando houver, `certificadoPendente`. Identidade de credenciais e autorização permanecem no main.

Os canais de leitura/checagem exigem sessão local e reconferem o usuário. O evento `gdl:estado-conexao-alterado` agora transporta cópia do snapshot; o preload valida antes de notificar, e o provider do renderer valida novamente. Payload inválido não substitui o último estado aceito. `ConexaoGdlProvider`, montado sob a sessão autenticada, mantém um único monitor; `useConexaoGdl` apenas consome o contexto. Header e página de configuração não criam ciclos concorrentes.

### Checagem leve e apresentação

A checagem continua exclusivamente `GET /unidadesMedida`, sem Authorization, timeout de cinco segundos e `no-store`, sem consultar REP ou autenticar. 2xx e 4xx, exceto 408, comprovam alcance; redirecionamentos são bloqueados e transporte/timeout/5xx indicam indisponibilidade. Um 401 desse teste não rejeita credenciais.

Com documento visível e janela em foco, o provider agenda a próxima checagem para 60 segundos após a evidência mais recente de rede/operação autenticada ou última tentativa. Blur/ocultação suspendem o temporizador; foco recalcula o prazo. Leituras locais e cache não renovam evidência. Pedidos simultâneos compartilham Promise. Desmontagem remove listeners/timers; requisição enviada pode terminar. Não há regra visual de expiração automática aos 120 segundos.

| Evidência | Resumo derivado |
|---|---|
| Certificado de Produção pendente | O certificado do GDL mudou, em atenção |
| Credenciais ilegíveis neste computador | Informe seu acesso ao GDL novamente, em atenção |
| Credenciais ausentes | Configurar acesso |
| Rejeição atual ou pendente | Conferir credenciais |
| Última recuperação falhou | Falha de dados; rede/timeout ficam indisponíveis e outros motivos em atenção |
| Rede indisponível | Não foi possível conectar |
| Recuperação autenticada concluída e confirmada | Acesso confirmado, verde |
| Apenas rede acessível | Conexão disponível, azul |
| Sem evidência | Testar conexão |

Testar rede não apaga falha de recuperação nem rejeição. Queda de rede pode retirar a confirmação anterior; checagem positiva isolada não recria sucesso autenticado. A interface separa horário/duração do teste de rede da mensagem de recuperação. A orientação institucional aparece só quando a falha classificada permite, sem detectar VPN instalada ou afirmar seu estado.

### Operação completa, falhas parciais e concorrência

`executarOperacao()` usa contexto assíncrono para agregar a consulta autenticada completa, sem publicar sucesso intermediário só porque uma requisição interna respondeu. O resultado pode vir de exceção, envelope de falha, natureza ausente ou erro recuperável registrado durante a consulta; a importação pode ser preservada e ainda assim o monitor informar falha complementar. Cache sem rede, listagem desativada, cancelamento e contexto trocado não produzem falsa confirmação nem falha de acesso. Web e API alimentam o acesso confirmado, mantendo seus estados específicos separados.

O 401 individual continua sujeito à confirmação pela REP de validação antes de rejeitar credenciais; 403 não equivale automaticamente a senha inválida. Revisão/identidade descartam resposta de configuração antiga; sequências impedem sobrescrita por observação anterior. O renderer também descarta `revisao` ou `versaoEstado` inferior e resposta de pedido obsoleto. Salvar/excluir credenciais ou trocar ambiente reinicia o contexto; preferência da listagem é independente.

Mudanças de estado são registradas em nível info, deduplicadas por operação/resultado e sem credenciais ou conteúdo pericial. Os testes `gdl-conexao*.test.ts`, `preload/gdl-conexao.test.ts` e `renderer/conexao-gdl.test.tsx` cobrem agregação, snapshot, compartilhamento, concorrência e foco com respostas simuladas; não comprovam acesso ou efeitos do GDL real. `gdl-certificado.service.test.ts`, `gdl-certificado-integracao.test.ts` e `renderer/certificado-gdl.test.tsx` cobrem as decisões, a retomada em sessão nova e o aviso; o cache de recusa do Electron não é reproduzido pelo Vitest.

## Construção do snapshot de “Minhas REPs”

`gdl-minhas-reps-cache.service.ts` associa o arquivo em `userData/gdl` ao usuário local e ao hash da identidade efetiva do GDL, que inclui ambiente e credenciais. JSON persistido é validado por Zod antes de uso. Consultas da mesma chave compartilham uma promessa; consultas de chaves diferentes entram numa fila global para não trocar a sessão/paginação web durante outra coleta. Sem `forcar`, um snapshot com menos de dez minutos evita rede quando a listagem está habilitada. Com a listagem desligada, Dashboard e modal exibem apenas snapshot com menos de 30 minutos e não iniciam atualização.

A coleta percorre no máximo 500 páginas e verifica número da página, identidade da listagem e repetição de páginas. Paginação inconsistente, estrutura inválida ou limite excedido impedem a publicação e conservam o snapshot anterior. A gravação usa arquivo temporário e renomeação; falha de cache não transforma coleta parcial em lista válida. Desabilitar a preferência incrementa uma versão em memória e impede novas páginas e a publicação do novo snapshot; requisições já enviadas podem terminar.

`gdl-minhas-reps.service.ts` extrai da grade número/ano, identificador GDL do link (sem abri-lo), natureza exibida, status, data/hora de designação, quantidade de fotos e indicador de ofício reiterando. `naturezaExameComCodigo` nasce nula no parser; o catálogo e observações já persistidas podem complementar a apresentação local, sem abertura de detalhes durante a listagem. Esse caminho não usa a consulta JSON individual `/rep/obter`; autentica na interface web, aplica o filtro da grade e percorre sua paginação.

## Falhas de listagem e interface

O handler `gdl:atualizar-minhas-reps-cache` exige sessão e preferência ativa, classifica a falha por etapa/código, registra no log uma referência UUID e devolve ao renderer apenas detalhes limitados e sanitizados. Os códigos distinguem desativação, credenciais ausentes (`credenciais`) ou ilegíveis (`credenciais_ilegiveis`), autenticação, rede, timeout, limite do GDL, servidor, sessão, mudança de estrutura, detalhes incompletos, lista inconsistente, cache local, certificado recusado (`certificado`) e certificado aguardando confirmação (`certificado_alterado`); erro desconhecido vira mensagem genérica. O renderer valida esse envelope com Zod antes de mostrar mensagem por categoria e nova tentativa explícita. **Detalhes** expande uma orientação ao usuário, como conferir credenciais; não apresenta o texto técnico retornado nem a referência UUID. A referência permanece no envelope e nos logs para correlação. Snapshot anterior válido continua visível após falha. O Dashboard e o modal sinalizam a preferência desativada e oferecem acesso à página API GDL; abrir uma REP do snapshot ainda inicia a consulta individual permitida.

`gdl-listagem-preferencia.service.test.ts`, `gdl-minhas-reps-cache.service.test.ts`, `gdl-minhas-reps-erro.service.test.ts`, `gdl-config-page.component.test.tsx`, `gdl-minhas-reps-dashboard.test.tsx` e `gdl-minhas-reps-modal.test.tsx` cobrem guardas, cache, classificação e apresentação com respostas simuladas. Os testes usam respostas simuladas e não comprovam efeitos do servidor real. A leitura individual de detalhes, quando solicitada em seu fluxo próprio, permanece sujeita às regras de verificação controlada; não integra a atualização da listagem.

## Atualização seletiva por natureza de exame

A consulta/importação individual possui adaptadores ativos para B-601, B-602 e I-801 em `gdl-adaptadores.service.ts`. Cada natureza mantém normalizador e catálogo próprios; dados fora do contrato confirmado são preservados em `extrasGdl`, sem serem descartados ou enviados de volta ao GDL. A atualização seletiva de uma REP já salva (`gdl:preparar-atualizacao-rep`/`gdl:aplicar-atualizacao-rep`) usa adaptadores específicos registrados em `gdl-atualizacao-adaptadores.service.ts`, com mecânica comum de consulta, comparação, seleção, concorrência, transação, reabertura e reconciliação do laudo.

B-601 e B-602 permitem atualizar campos gerais, campos específicos, envolvidos e peças por `codPecaGdl`, preservando valores locais não selecionados e peças locais que não tenham sido selecionadas. O B-601 mantém os dados sob `b601`, preserva campos não reconhecidos em `extrasGdl` e não transforma automaticamente uma resposta sem peças em confirmação de `semPecas`; essa confirmação continua manual. Não confundir capacidade de importação com aplicação automática: a atualização exige revisão e seleção explícitas no diálogo. Cadastro, obrigatoriedades, validação e preservação do JSON B-601 ficam em `spec/02 rep/b601.md`.

No I-801, o catálogo por tipo de peça é a fonte única dos campos próprios: cada definição declara identificador local, rótulo, chave e aliases esperados do GDL e se o mapeamento foi confirmado. O normalizador só preenche `personalizados` quando essa confirmação está ativa e a conversão do valor é válida. Enquanto não houver contrato comprovado para uma chave, ela permanece em `extrasGdl`, gera aviso de revisão quando reconhecida como candidata e aparece nos modais e no editor da peça. Essa regra mantém a importação segura diante de payloads novos e permite promover um campo a preenchimento automático sem alterar os consumidores do formulário.

## Atualização automática e falhas web

`GdlMinhasRepsDashboard` lê preferência/cache ao montar e, se habilitado, solicita atualização sem forçar; o main evita rede para snapshot com menos de dez minutos. O renderer agenda a próxima atualização forçada pelo vencimento do snapshot, limitada a dez minutos a partir da resposta. Após falha, preserva a lista e espera dez minutos antes de repetir. A guarda em referência impede consultas sobrepostas; o temporizador é removido na desmontagem ou quando a preferência local fica desativada. Resposta de falha `desativada` também desliga esse estado. Retorno de foco apenas relê cache local, sem rede. A expiração visual de 30 minutos continua aplicada com a listagem desligada. O modal de seleção não adota esse agendamento automático.

`gdl-pagina.service.ts` preserva etapa, causa e status HTTP da falha de autenticação web. Após falhar, bloqueia novas tentativas dessa sessão por 30 segundos; respostas durante o bloqueio conservam a causa anterior e informam segundos restantes, sem presumir senha incorreta. Sucesso limpa falha e bloqueio. A recusa do login suspende a repetição automática conforme [Credenciais ilegíveis ou recusadas](#credenciais-ilegíveis-ou-recusadas). A classificação percorre até oito causas sem ciclos e distingue transporte, timeout, HTTP, autenticação, estrutura e falha local.

`FalhaListaRepsGdl` aceita etapa e código de sistema de listas fechadas, HTTP entre 100–599 e bloqueio temporário com prazo inteiro de 1–60 segundos, além de código, detalhes e referência. A UI exibe a contagem regressiva e, ao chegar a zero, aciona uma única nova tentativa automática por referência de falha; o botão de tentativa manual continua disponível. `certificado_alterado` e login recusado nunca recebem prazo de nova tentativa; o primeiro troca o botão por **Conferir certificado**. O bloqueio efetivo pertence ao main. Listas e normalizadores do diagnóstico devem permanecer alinhados conforme `spec/13 diagnostico/diagnostico_assistido.md`.

## Repositório local e aviso de reiteração

`gdl-repositorio.service.ts` mantém `userData/gdl/reps-<hash>.json`, versão 1, separado por usuário local e identidade efetiva GDL. Reúne grade/listagem e observações da API/detalhes por REP; Zod valida leitura/escrita, e a fila por arquivo serializa alterações com temporário e rename. Arquivo ausente permite começar vazio. Leitura tolerante pode devolver vazio diante de corrupção; escrita e leitura de avisos exigem validação e preservam o arquivo inválido. Registros crescem com as REPs observadas, sem expiração/pruning próprio; a lista usa IDs do último snapshot, mas avisos percorrem todos os registros.

`src/shared/gdl/reiteracao.ts` define `AvisoReiteracaoGdl` com número, ano, booleano, fonte e instante da consulta. A grade HTML reconhece imagens com alt/title normalizado exatamente como OFICIO REITERANDO na célula do número. O booleano HTML, inclusive falso, prevalece sobre a API. Sem valor HTML conhecido, uma origem da API desse tipo registra evidência positiva em `reiteracaoApiEm`; consultas posteriores sem essa origem não apagam a evidência. Grade sem o campo conserva o último booleano conhecido. A precedência não depende apenas da data mais recente. O aviso representa evidência local, sem validade temporal própria nem nova consulta ao GDL.

Na consulta individual, `gdl:consultar-rep` verifica número/ano retornados e sessão/identidade antes e depois do registro local; falha de persistência gera log e não impede consulta válida. A obtenção de avisos usa `gdl:obter-avisos-reiteracao`, autenticado e com reconferência de contexto. O preload expõe `obterAvisosReiteracao` e assinatura removível `onAvisosAlterados`. Após gravar o repositório, o main emite `gdl:avisos-alterados` às janelas; salvar configuração `gdl_*` emite o mesmo evento com reinício do estado.

`AvisosReiteracaoProvider` fica na área autenticada de `App.tsx`, remontado pela identidade do usuário local. Busca somente avisos locais na montagem, foco e evento, valida resposta com Zod e descarta respostas atrasadas por revisão/desmontagem. Evento com reinício limpa avisos antes da busca. Falha ou resposta inválida preserva o último estado aceito, salvo limpeza explícita. O conjunto é indexado por número/ano normalizados; o arquivo separa identidades GDL.

`ReiterandoBadge` mostra REITERANDO com tooltip no Dashboard, seleção de REP GDL, listas/formulários de REP e laudo, prévias PDF e wizard. É indicação visual externa ao conteúdo exportado. O Dashboard usa o booleano do snapshot quando presente e recorre ao contexto quando ausente. Alterações exigem coordenação entre parser, repositório, contrato, handlers, preload, provider e consumidores. Testes existentes cobrem parsing da grade e apresentação no Dashboard; eventos/contexto e precedência persistida não têm cobertura dedicada ponta a ponta.

## Cidade do órgão solicitante

`gdl-balistica-normalizador.service.ts` extrai o órgão solicitante e `DadosSolicitacaoGdl.cidade?` para os adaptadores B-601/B-602. Vale o órgão da origem usada como solicitação; se ela não informar órgão, o da primeira origem e, por último, o da raiz. A cidade vem sempre da mesma fonte do órgão. Cada `ReferenciaOrigemGdl` guarda `orgao?` e `cidade?` próprios: ao escolher outra origem na revisão da consulta, quando ela informa órgão, `GdlConsultaModal` atualiza o nome do solicitante e os metadados com o órgão e a cidade dessa origem. Sem órgão ou cidade reconhecida, omite o campo. Não combina órgão de uma fonte com cidade de outra e não deriva esse valor do local de ocorrência.

O metadado acompanha `integracaoGdl.dadosSolicitacao` e o schema de reidratação aceita a string opcional, preservando compatibilidade com REPs antigas. A resolução dos quadros de investigação mostra **órgão / cidade** com escape HTML, sem alterar o nome do solicitante persistido. Não há nova consulta remota ao pré-visualizar/exportar. `gdl-b601-normalizador.service.test.ts`, `gdl-b602-normalizador.service.test.ts`, `integracao-gdl-b602.utils.test.ts` e `rep-b602-persistencia.integration.test.ts` protegem extração, contrato e persistência com dados simulados.

## Referências de coleta no mesmo caso

`gdl:consultar-reps-mesmo-caso` recebe somente `laudoId` e exige sessão local. O main resolve a REP vinculada, confirma seu número/ano pela identificação GDL e usa `repsInvestigacaoPolicial/listarReps` por `POST` como consulta de leitura, com CPF configurado de 11 dígitos, autenticação e timeout de 15 segundos por página. Primeiro confirma um único caso contendo a REP; depois lista somente referências com natureza válida `Mxxx` (local) ou `Txxx` (necropsia/médico-legal), preservando o código completo e a categoria. Códigos de outras famílias ou malformados são ignorados. A consulta não abre detalhes de cada resultado nem altera seu status; não é o fluxo de atualização seletiva nem a listagem Minhas REPs.

gdl-reps-mesmo-caso.service.ts percorre páginas de dez registros, até cem por consulta, valida total estável, páginas não repetidas, completude e número das referências. Casos ambíguos, número inválido ou naturezas divergentes para a mesma referência abortam; a deduplicação usa número/ano. O contrato Zod shared/gdl/reps-mesmo-caso.ts contém ambiente, identificação da REP, caso, data e referências. Main e renderer validam o retorno.

Chamadas do mesmo webContents, usuário, identidade GDL e laudo compartilham Promise no handler. Antes da escrita local, revalida sessão, configuração e vínculo. repService.salvarReferenciasMesmoCaso grava integracaoGdl.repsMesmoCaso preservando o JSON restante, com compare-and-swap e até três tentativas; edição concorrente persistente pede nova consulta. O snapshot não tem TTL próprio: seu uso confere identificação e ambiente, e nova sessão de edição pode renová-lo. Erro não apaga o snapshot anterior. A consulta independe da preferência Minhas REPs e não cria operações de escrita no GDL.

gdl-reps-mesmo-caso.service.test.ts, gdl-reps-mesmo-caso.handlers.test.ts e base-rep.service.test.ts cobrem paginação, identidade e gravação concorrente com respostas simuladas. A aplicação das sugestões e as escolhas manuais estão em spec/03 laudo/b601.md.

## Fotos, duplicatas e cache local

Abrir sessão de fotos baixa a Lista de Fotos como ZIP temporário e calcula SHA-256 durante o streaming. O download usa uma sessão de rede própria, que segue redirecionamentos somente entre as origens HTTPS oficiais do GDL. Qualquer outro destino é barrado antes do envio, pois a requisição leva credenciais e CPF; a falha tem mensagem própria e não marca a rede como indisponível. A sessão serve listagem, miniaturas e captura do mesmo arquivo. Na abertura, o handler reúne hashes de todos os registros persistidos do laudo; se essa leitura falhar, prossegue com aviso de verificação incompleta. Fotos reconhecidas por hash já presente são retiradas da lista retornada e contabilizadas em fotosJaIncluidas. A seleção inicial inclui imagens prováveis sem status impeditivo; ausência de seleção ou lista composta só por fotos já incluídas tem apresentação própria no modal.

gdl-fotos-cache.service.ts persiste somente pares de ID de seleção/hash em userData/gdl/cache-fotos. A chave combina ambiente, número/ano, hash do ZIP e versão de processamento original-local-v1. Leitura rejeita entrada acima de 1 MiB e filtra hashes inválidos; cache inválido vira vazio. Salva por temporário/renomeação e retém vinte arquivos mais recentes; falha de cache não impede captura. Cache não contém fotos e não elimina novo download do ZIP. Verificação de duplicatas percorre fotos sequencialmente, usa SHA-256 dos bytes originais e compara também a antiga otimização JPEG de 1600 px/qualidade 82 para compatibilidade. Publica progresso a cada cinco e cede ao event loop por foto; custo acompanha o ZIP e as imagens ainda não reconhecidas.

Falha individual na verificação conserva a foto elegível e retorna aviso. A captura mantém validação das entradas ZIP, detecção de MIME, deduplicação do lote e resultado parcial com imagens, duplicadas e falhas. O handler compara hashes da fila persistida e estagia as novas imagens em memória, sem gravar fotos apenas selecionadas. Esse caminho passa registrarCache=false: selecionar/capturar não deve marcar estágio como imagem já incluída persistida. Inserir no editor promove bytes originais ao arquivo local e gera prévia separada; fechamento descarta estágio e limpa temporárias sem referência salva. O ciclo completo e seus limites estão em spec/03 laudo/fluxo_ilustracao.md.

gdl.service.test.ts e gdl-imagens-rep-modal.component.test.tsx cobrem cache, duplicatas, seleção e resultados simulados; disponibilidade ou efeitos do servidor real não são inferidos desses testes. O cache de fotos não compartilha identidade, validade ou finalidade com o snapshot de Minhas REPs.

## Limites da leitura e preparação de fotos

O ZIP baixado é lido assincronamente por intervalos verificados contra o tamanho do arquivo antes de alocar buffers. O índice tem deslocamento/tamanho e número de entradas limitados; cabeçalhos locais e tamanhos comprimidos também são conferidos. A extração aceita somente métodos suportados e não criptografados; inflateRaw assíncrono limita a saída ao tamanho declarado, até 50 MiB, e confere o tamanho final. Conteúdo fora desses limites falha por foto quando o índice ainda permite listar as outras entradas.

A verificação reutiliza os bytes extraídos entre hash original e hash legado; o hash legado calculado também é guardado em cache, evitando nova conversão quando não há correspondência. Esse cache permanece pequeno e distinto do cache de derivados. Miniaturas passam pelo processador isolado descrito em `spec/03 laudo/fluxo_ilustracao.md`. Os handlers associam tarefas ao remetente/laudo; fechar a sessão ou destruir o remetente invalida trabalhos pendentes. A captura continua parcial e originais não são recodificados no armazenamento. Nenhum endpoint ou efeito de escrita foi adicionado ao GDL.

## Cadastro e exclusão de credenciais por ambiente

O cartão **Conexão** da página API GDL abre com um aviso fixo de que a integração depende de acesso liberado à API, a ser pedido à DTEC por chamado na intranet institucional. A página exige login, senha e CPF com 11 dígitos e verificadores válidos para salvar. Cadastro legado sem CPF válido continua legível e recebe orientação de complemento; a listagem segue sua preferência existente. Gravação das credenciais, ambiente, limpeza da validação e ativação da listagem são sequenciais, sem transação única: falha na última etapa informa que as credenciais foram salvas e que a listagem deve ser ativada manualmente.

Ao abrir o ambiente, a página lê o cadastro por `gdl:obter-estado-credenciais` (`window.ipcAPI.gdl.obterEstadoCredenciais`): exige sessão local e ambiente `producao` ou `homologacao`, chama `ConfiguracaoService.obterEstadoCredenciaisGdl()` e devolve login, CPF e os indicadores `configuradas`, `cpfValido`, `protegida` e `ilegiveis`; a senha nunca chega ao renderer. Os campos recebem login e CPF salvos (CPF formatado) sem sobrescrever o que o usuário já digitou, e respostas de carregamento ou ambiente antigos são descartadas. Se a leitura falhar, a página avisa que não foi possível ler as credenciais salvas e pede para informá-las novamente e salvar. As leituras de preferências, credenciais e estado de validação seguem o [padrão de andamento](../04%20layout/componentes_ui_base.md#mensagens-avisos-e-erros): após 15 segundos oferecem nova tentativa, e a resposta de uma leitura substituída é ignorada. `gdl-conexao.handlers.test.ts` e `gdl-config-page.component.test.tsx` cobrem o canal e o carregamento.

### Credenciais ilegíveis ou recusadas

`src/main/utils/segredo-cifrado.ts` reconhece um valor que continua cifrado após a leitura, por ter sido gravado em outro computador ou perfil. Login ou senha nessa condição descarta os dois; CPF ilegível conta apenas como ausente. O valor não é exibido nem enviado: API, lista e detalhes falham antes de qualquer requisição, com `credenciais_ilegiveis`, e o estado compartilhado passa a `ilegiveis`. As telas pedem login, senha e CPF novamente.

O login web é considerado recusado quando o GDL responde ao envio das credenciais com HTTP 401 ou 403, ou devolve a página de autenticação. Para as credenciais ilegíveis ou recusadas na sessão da lista, `credenciaisGdlExigemUsuario()` suspende o agendador do main e a falha não traz contagem regressiva, para que repetições automáticas não provoquem um bloqueio da conta na instituição. A coleta volta com novas credenciais ou uma atualização manual concluída. A recusa fica em memória: reabrir o aplicativo permite uma nova tentativa automática. Indisponibilidade do servidor conserva a repetição normal.

`segredo-cifrado.test.ts`, `gdl-credenciais-integracao.test.ts` e `gdl-falha-lista-alert.component.test.tsx` cobrem o reconhecimento, a ausência de requisições, o envio único após recusa e o aviso, com respostas simuladas.

**Excluir credenciais** pede confirmação e usa `gdl:excluir-credenciais` com sessão local e ambiente validado. `ConfiguracaoService.excluirCredenciaisGdl()` remove login, senha e CPF do ambiente selecionado em um único DELETE, notifica contexto/avisos e o handler limpa sua validação. Não exclui a configuração do outro ambiente, dados de REP/laudos ou a preferência de listagem. Respostas antigas são invalidadas na UI; falha conserva os campos para nova tentativa. `configuracao-safe-storage.service.test.ts` e `gdl-config-page.component.test.tsx` cobrem exclusão e sucesso parcial.

O Dashboard só apresenta snapshot quando a preferência está ativa e não há credenciais ausentes, ilegíveis ou rejeitadas; nas duas primeiras, Atualizar fica desabilitado. O botão Atualizar força coleta; montagem e retorno de foco apenas leem o cache. O agendador do main continua responsável pela atualização automática. Ocultar o card não desmonta seu componente. Busca, paginação e recolhimento estão em [Dashboard](../10%20dashboard/dashboard_operacional.md). A importação balística não emite mais o aviso genérico de data de entrada/solicitação ausente; a ausência continua sendo dado não fornecido, sem inventar data.
