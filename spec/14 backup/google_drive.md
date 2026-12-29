# Cópias de laudos no Google Drive

## Escopo e fontes de verdade

Esta spec cobre as cópias remotas cifradas de laudos no Google Drive. Elas usam o pacote de um laudo e não substituem o backup local `.lawdo-backup`: modalidades, senha e restauração do arquivo local permanecem em [Backup do usuário](backup_usuario.md).

| Responsabilidade | Fonte |
| --- | --- |
| Página, confirmação de envio, prévia e restauração | `src/renderer/pages/GoogleDrivePage.tsx` e `src/renderer/components/google-drive/EnviarCopiaGoogleDriveDialog.tsx` |
| Contratos do renderer | `src/shared/types/google-drive.types.ts`, `src/preload/index.ts` e `src/renderer/index.tsx` |
| Autorização IPC, cache temporário e restauração | `src/main/ipc/handlers/google-drive.handlers.ts` |
| OAuth, Drive, fila e consistência remota | `src/main/services/google-drive.service.ts` |
| Credencial empacotada e pacote cifrado | `src/main/services/google-drive-oauth.service.ts` e `src/main/services/google-drive-pacote.service.ts` |
| Formato do conteúdo e importação do laudo | `src/main/services/laudo-bkp.service.ts` |

A conta é vinculada ao usuário autenticado da janela; o handler sempre exige a sessão antes de executar. A integração aceita apenas conta institucional `@policiacientifica.pr.gov.br`, depende de `safeStorage` e de uma credencial OAuth distribuída com a instalação. A ausência de qualquer um desses requisitos bloqueia a conexão em vez de degradar para armazenamento de token em texto.

### Credencial OAuth e ambientes

O ID do cliente OAuth é um identificador definido no código. O segredo correspondente não é versionado: em releases, o job protegido fornece `LAWDO_GOOGLE_CLIENT_SECRET` ao script `npm run preparar:oauth-google-drive`; em desenvolvimento, `npm run dev` e `npm run dev:diagnostico` procuram essa variável somente na sessão local ou o arquivo ignorado `build/google-drive-oauth.local`. O script valida o formato, gera `build/google-drive-oauth.dat` com o segredo ofuscado e a aplicação lê esse arquivo em `build/` durante o desenvolvimento.

No empacotamento, `scripts/google-drive/empacotar-com-credencial-oauth.mjs` prepara a cópia antes de chamar o `electron-builder`, e `electron-builder.yml` a inclui como `extraResources` em `resources/config/google-drive-oauth.dat`, fora do `app.asar`. O arquivo temporário é removido após a execução, inclusive em falhas. Se a credencial local não estiver disponível no desenvolvimento, o aplicativo abre sem conexão ao Drive; na instalação, a ausência ou invalidez do recurso bloqueia a conexão. A ofuscação não deve ser tratada como criptografia forte nem como garantia de segredo contra quem possui o instalador. Valores de segredos, tokens e conteúdo dos arquivos locais nunca pertencem a esta spec.

## Conexão, estado e persistência

A conexão abre uma autorização OAuth local e solicita identidade, `drive.file` e `drive.appdata`. Tokens, e-mail, preferência de envio automático, fila, revisões conhecidas, verificações e resumo em cache são chaves por usuário na configuração local. Tokens são gravados como segredo via `safeStorage`; para o Drive, a integração bloqueia backends Linux `basic_text` ou `unknown`. Respostas JSON dessa configuração são validadas antes do uso. A identidade persistida inclui o `sub` do Google como identificador estável. As chaves `google_drive_*` não são expostas ao IPC genérico de configuração. Desconectar pede revogação remota do refresh token (ou access token como fallback), mas sempre limpa credenciais, identidade, cache e pacotes temporários locais; a interface informa quando a revogação remota não pôde ser confirmada.

Toda chamada ao Google (token, revogação, Drive e chaves públicas JWKS da validação do `id_token`) usa `fetchGoogle()`, que delega a `session.defaultSession.fetch`: a pilha de rede do Chromium respeita o proxy e os certificados confiáveis do sistema, o que o `fetch` do Node não faz. No upload retomável, cada bloco é lido do pacote para a memória por `lerBlocoArquivo()` e enviado sem `Content-Length` manual; se o arquivo mudar durante o envio, falha com "O pacote foi alterado durante o envio.". `classificarErroRede()` converte falhas de transporte em códigos `rede_<codigo>` (ou `rede_tempo_limite`, `rede_indisponivel`); uma falha de autenticação no proxy vira `proxy_autenticacao`, e sua mensagem orienta a informar as credenciais em Configurações > Proxy da rede (ver [Proxy da rede](../15%20seguranca/rede_proxy.md)). Nas demais falhas, a mensagem pede verificar conexão, proxy ou certificado e traz o código, enquanto o detalhe técnico vai ao log sem tokens.

PKCE S256 usa loopback exclusivo em `127.0.0.1`, porta aleatória, `Host` esperado e resposta sem cache; o callback aceita apenas `GET` com `state` válido acompanhado de `code` ou `error`. Requisições inválidas recebem a página de falha sem encerrar a espera. A renovação começa cerca de 90 segundos antes da expiração e é deduplicada por usuário. `invalid_grant` limpa a conexão local e exige reconexão.

### Tentativa de conexão, cancelamento e retorno no navegador

A URL de autorização envia `hd` com o domínio institucional apenas como indicação ao seletor de contas do Google; a exigência efetiva continua sendo a validação do `id_token`.

| Situação | Comportamento atual |
| --- | --- |
| Sem resposta do Google em 60 segundos | encerra o servidor local com `tempo_limite_autorizacao`; a mensagem indica a possibilidade de conta não institucional |
| Callback com `error` | `autorizacao_recusada`, com orientação para usar a conta institucional |
| Novo pedido de conexão | cancela a tentativa anterior do usuário e inicia outra; não reaproveita a promessa em andamento |
| `google-drive:cancelar-conexao` | invalida a versão da tentativa e encerra a espera com `conexao_cancelada`; sem tentativa em andamento, não faz nada |

O limite de 60 segundos cobre somente a espera pelo callback. Depois dele, o cancelamento tem efeito apenas nas verificações de versão anteriores à gravação da conexão e não aborta requisições já enviadas. Antes do callback, o cancelamento ou o reinício impedem a abertura do navegador: a tentativa anterior é invalidada sem intervalo assíncrono antes do registro da nova, a versão é conferida antes de criar o servidor local e o servidor que começar a escutar já cancelado é fechado.

A aba do navegador fica sem resposta até a conexão terminar (troca do código, validação da identidade e preparação da pasta). Só então mostra "Conexão concluída" ou a falha. A mensagem de `ErroGoogleDrive` é escapada antes de entrar no HTML; outros erros usam texto genérico. A página orienta fechar a aba e não tem botão de fechamento.

Enquanto houver tentativa, `estadoRapido` inclui `conexaoPendente.iniciadaEm`. Esse estado vive somente em memória no main. A página mostra a espera e o botão "Cancelar", mantém "Conectar" disponível para reiniciar e ignora a resposta de uma tentativa substituída ou cancelada. Ao ser remontada com uma tentativa pendente, consulta `estadoRapido` a cada 2 segundos e recarrega quando ela termina, sem reapresentar o erro da tentativa.

A raiz visível é `Meu Drive/laWdo`; a chave de recuperação do pacote permanece na área privada do aplicativo do Drive. Antes de permitir cópias, o serviço verifica essa chave. Cópias existentes sem chave impedem novos envios: criar outra chave não recuperaria o conteúdo já publicado. A página pode mostrar uma lista de até cinco minutos em cache quando a atualização remota falha, sinalizando que ela está desatualizada; ações de conteúdo continuam conferindo o Drive.

## Criação, cifragem e substituição

O envio gera primeiro o pacote local de um único laudo, incluindo apresentação e figuras, calcula seu SHA-256 e então cifra o resultado em AES-256-GCM. O arquivo remoto começa com `LAWDO-DRIVE-1`, IV de 12 bytes e tag de 16 bytes; o tamanho máximo é 20 GiB. O pacote é organizado por ano, mês e REP, e recebe metadados com identificador do laudo, REP, número formatado da REP (`lawdoNumeroChave`), hash e versão. A cópia de um laudo é localizada pelo identificador do laudo, pelo número formatado ou pelo número da REP; assim, o envio de outro computador para a mesma REP é tratado como a mesma cópia.

O envio manual pode incluir laudo em andamento; o automático aceita apenas concluído ou entregue. Os dois exigem data de referência válida. Se a cópia remota tiver o mesmo hash e a versão do arquivo no Drive for a registrada localmente (`versoes_copias`), não há novo upload; versão diferente indica substituição ou edição fora do laWdo e provoca reenvio. Cópia sem versão registrada é aceita e tem a versão registrada. Havendo cópia diferente, o envio manual exige confirmação explícita e o automático substitui sem recusar, qualquer que seja a instalação de origem. A nova cópia é baixada, decifrada e lida localmente antes de qualquer remoção. Em seguida o serviço lista de novo as cópias da REP, mantém a criada por último (empate pelo menor identificador, igual em todas as instalações) e envia as demais para a Lixeira do Drive, o que converge para uma só cópia mesmo com envios simultâneos de computadores distintos. Falha ao enviar uma sobra para a Lixeira apenas gera aviso no log; a limpeza se repete no próximo envio.

O envio manual de laudo **Em andamento** leva a conversa salva do Assistente IA no pacote; o envio automático e o de laudos concluídos ou entregues não levam. O diálogo de envio avisa que versões anteriores do laWdo não abrem uma cópia com conversa. O contrato da conversa está em [Assistente IA](../06%20ia/painel_assistente_ia.md).

A cópia de laudo em andamento também leva os rascunhos de croqui; versões do laWdo sem o croqui não abrem um pacote que os contenha, e o diálogo de envio não avisa sobre eles.

O envio automático enfileira a conclusão quando ativado e processa uma fila por usuário, sem concorrência entre processamentos da mesma conta. Falhas transitórias permanecem pendentes e são reagendadas; conteúdo com imagem externa e falta de cota ficam em `aguardando_correcao`, sem repetição automática até correção ou nova condição. Cópia movida para fora da hierarquia do laWdo ou com pastas alteradas (`pasta_copia_invalida`) também fica em `aguardando_correcao` (`motivoEspera: 'pasta'`), sem reagendamento; a mensagem orienta devolver o arquivo a `laWdo/ano/mês/REP` ou enviá-lo para a Lixeira, e o item é tentado de novo no próximo envio ou retomada da fila. Falhas registram etapa, código e tentativa para diagnóstico.

## Consulta, verificação, prévia e restauração

A listagem aceita somente arquivos marcados como backup sob a raiz do laWdo. Verificar baixa, decifra e lê o pacote, transmite progresso por evento IPC e pode ser cancelado apenas pela mesma janela e usuário que iniciou a operação. O resultado registra a revisão verificada.

Prévia e restauração reutilizam um cache de pacote associado à janela e ao usuário, válido por cinco minutos. Antes de visualizar, restaurar ou mover à lixeira, o main confere que a cópia ainda pertence à raiz e que sua revisão não mudou. A prévia entrega HTML e contexto; a restauração primeiro calcula conflitos, devolve uma operação temporária e só importa depois de confirmação explícita. A confirmação requer a mesma janela, usuário, operação não expirada e revisão inalterada, e delega a importação ao fluxo de `laudo-bkp`. Fechar a janela, desconectar, expirar ou encerrar o app descarta cache, operações e downloads temporários.

A preparação da visualização pode ser cancelada em **Cancelar visualização**: o diálogo fecha e o resultado atrasado é descartado na página, sem interromper o trabalho já iniciado no main. O resumo da restauração distingue **Restauração concluída** (verde), **Restauração parcial** e **Restauração interrompida** (amarelo; a segunda, quando o usuário cancela) e **Restauração não concluída** (vermelho), com a lista de falhas.

A prévia da restauração informa se há conversa local, que será descartada, e o estado da conversa da cópia. Uma conversa ilegível gera aviso e o laudo é restaurado sem ela. A importação troca a conversa local pela da cópia, com seções e imagens remapeadas; se a cópia não traz conversa, a local apenas sai.

Excluir não apaga a chave privada nem arquivos compartilhados: envia para a Lixeira apenas a pasta exclusiva da cópia, após conferir a revisão. O cache local correspondente é descartado.

Cada linha da lista tem a ação "Abrir no Drive", que abre no navegador a pasta exclusiva da cópia (`https://drive.google.com/drive/u/0/folders/<id>`) pelo canal `google-drive:abrir-pasta-copia`. O handler exige `copiaId` e `revisao` como texto. O main confere que a cópia é backup da raiz do laWdo e que a revisão não mudou desde a última consulta (`revisao_alterada`), e confirma a hierarquia exclusiva: pasta da REP, mês e ano pertencem ao laWdo e o ano é filho direto da raiz. Hierarquia inválida devolve `pasta_copia_invalida` sem abrir nada; falha ao abrir o navegador devolve `abrir_navegador`. O botão fica desabilitado enquanto outra leitura está em curso, mostra indicador enquanto abre e exibe erros em toast.

## Contratos e alterações coordenadas

Os canais `google-drive:*` são wrappers específicos do preload; cada resposta segue `RespostaGoogleDrive` e devolve diagnóstico de etapa/código em falha. Adicionar uma ação exige manter alinhados handler, lista permitida, wrapper, `ApiGoogleDrive`, declaração de `window.ipcAPI`, página e testes. Mudanças no formato do pacote ou na importação exigem revisar esta spec junto de `laudo-bkp.service.ts` e da documentação de backup local.

A cobertura atual está em `src/__tests__/main/google-drive.service.test.ts`, `src/__tests__/main/google-drive.handlers.test.ts` e nos testes de página, diálogo e indicadores do Drive em `src/__tests__/renderer/`. O serviço e o handler cobrem a abertura da pasta da cópia (URL aberta, revisão alterada, cópia fora da raiz, hierarquia inválida e parâmetros inválidos), e a página cobre a ação "Abrir no Drive", o cancelamento da visualização e a restauração parcial ou interrompida; ela usa respostas simuladas e não acessa contas nem arquivos reais do Drive. O teste do serviço cobre reconhecimento da cópia de outro computador pelo número da REP, convergência para uma cópia, reenvio por versão alterada e fila com pasta inválida, além de cancelamento, pedidos seguidos, tempo limite, recusa pelo Google, `conexaoPendente` e a página de retorno, usando um callback HTTP real em loopback; o da página cobre cancelamento, resposta substituída e acompanhamento da tentativa pendente.
