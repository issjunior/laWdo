# Segurança Electron e fronteiras locais

## Escopo e fontes de verdade

Esta spec descreve as barreiras entre renderer, preload e main, além da recuperação local após falhas de interface. As fontes canônicas são:

- `src/main/security/index.ts` para permissões, headers e novas janelas;
- `src/main/security/permissoes.ts` para a regra do microfone;
- `src/main/security/navegacao.ts` e `src/main/index.ts` para políticas de URL e navegação da janela principal;
- `src/main/security/autenticacao.ts` e o handler `login` em `src/main/ipc/index.ts` para validação das credenciais;
- `src/preload/index.ts` e `src/preload/types.ts` para a superfície IPC exposta;
- `src/renderer/lib/usuario-sessao.ts` para a fronteira do `sessionStorage`;
- `src/renderer/components/ErrorBoundary.tsx` para recuperação de falhas fatais do renderer.

## Invariantes da janela Electron

| Frente | Comportamento atual |
|---|---|
| Isolamento | `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`. |
| Novas janelas | Sempre negadas no Electron. URLs `https:`, `http:` e `mailto:` válidas podem ser encaminhadas ao navegador externo; qualquer outro protocolo é bloqueado e registrado. |
| Navegação principal | Em produção, somente o mesmo arquivo local pode permanecer no frame principal. Em desenvolvimento, somente a mesma origem do servidor configurado é aceita. |
| Permissões | Consultas e solicitações são negadas por padrão; a única exceção é o microfone (ver **Permissão do microfone**). |
| Site isolation | Nenhum switch desabilita isolamento de site ou `CrossOriginOpenerPolicy`. |

O handler global `web-contents-created` protege também conteúdos criados depois da janela principal. A janela principal adiciona uma barreira própria em `will-navigate`, porque abrir externamente uma URL e permitir que o conteúdo atual navegue são decisões diferentes.

## Permissão do microfone

Os dois handlers da sessão (verificação e pedido) usam `permitirMicrofone`. A permissão `media` só é concedida quando a captura é exclusivamente de áudio, parte do quadro principal, a URL do quadro é a da própria aplicação (mesmo arquivo local em produção; mesma origem em desenvolvimento) e a janela tem sessão autenticada. Vale para a janela principal e o painel de IA destacado. Câmera, demais permissões e qualquer pedido sem regra configurada são negados.

O header `Permissions-Policy` libera `microphone=(self)` e mantém geolocalização, câmera e pagamento bloqueados. No macOS, `electron-builder.yml` declara `NSMicrophoneUsageDescription`.

## Integridade do pacote

`electron-builder.yml` ativa Electron Fuses no artefato empacotado: `runAsNode`, `enableNodeOptionsEnvironmentVariable` e `enableNodeCliInspectArguments` ficam desativados; o aplicativo carrega somente do ASAR e valida a integridade do ASAR incorporado. Essas opções pertencem ao pacote de distribuição, não mudam o processo de desenvolvimento. Alterações exigem `pack` e smoke do executável no Windows, além da validação normal das fronteiras Electron.

## CSP e headers

Headers de segurança são aplicados somente ao `mainFrame` do laWdo. Subframes do visualizador PDF interno e blobs de PDF preservam seus headers, evitando quebrar o preview.

A CSP aceita scripts somente de `'self'` e `blob:`, sem `'unsafe-eval'`. Ainda permite `'unsafe-inline'` em estilos, por compatibilidade com o TinyMCE; removê-lo exige validação específica do editor e do preview, não apenas alteração textual da política.

## Superfície IPC

O preload expõe somente wrappers específicos incluídos em `ALLOWED_CHANNELS`. Não existe canal genérico para executar SQL: `execute-query`, `window.ipcAPI.executeQuery` e sua validação heurística foram removidos. Consultas ao banco devem permanecer encapsuladas em handlers e serviços de domínio tipados.

Ao adicionar um canal, atualizar em conjunto handler, allowlist, `IpcAPI`, validação de entrada e consumidor. Dados de IPC são fronteira insegura e não devem ser convertidos por cast direto.

O fechamento normal usa wrappers específicos e valida que proteção, confirmação e cancelamento venham do `webContents` principal; confirmar exige solicitação pendente. Logout passa pelo controle de alterações do editor/wizard, tenta revogar a autorização do Google Drive e então limpa a sessão mesmo quando a revogação remota falha. Os limites estão em `spec/04 layout/janelas_desktop.md` e `spec/03 laudo/laudo_ciclo_vida.md`.

### Croqui

Os canais `croqui:*`, `croqui-laudo:*` e `croqui-modelo:*` exigem sessão autenticada e validam o documento no main por `interpretarCroqui`. Caminhos de arquivo são escolhidos em diálogos do main e nunca chegam do renderer. O endereço do mapa é montado no main a partir do provedor (lista fechada) e das coordenadas, sempre HTTPS, e aberto no navegador externo.

A captura de tela usa `desktopCapturer` no main, por ação explícita na ferramenta, e devolve as imagens ao editor para recorte, sem gravá-las; ela não concede permissão nova ao renderer, e as regras de permissão da sessão não mudam. O PDF é gerado de um HTML com CSP `default-src 'none'` e apenas a imagem embutida. Detalhes em [Croqui de acidentes de trânsito](../16%20ferramentas/croqui_transito.md).

## Autenticação

O login é normalizado com `trim`; a senha não é sanitizada nem aparada. Espaços e caracteres especiais fazem parte do segredo e são encaminhados exatamente ao comparador de hash. A fronteira valida tipo, presença e limites de tamanho antes da autenticação.

Logs de autenticação podem conter o login sanitizado e o identificador do usuário, mas nunca a senha. Mensagens de falha devolvidas ao renderer não distinguem usuário inexistente de senha incorreta.

## Sessão do renderer

`lawdo_auth_user` é a única chave canônica do usuário autenticado no `sessionStorage`. O parser recebe `unknown`, exige `id`, `username`, nome e e-mail textuais, valida campos opcionais e mantém somente propriedades conhecidas. `name` e `nome` são normalizados para o mesmo valor por compatibilidade.

`forma_tratamento` aceita somente `masculino` ou `feminino`; sessão antiga sem esse campo recebe `masculino`. A migration v41 cria a coluna em `users` com esse padrão. Cadastro e atualização do perfil validam a enumeração no renderer e no handler IPC; login inclui o valor no objeto de sessão. O campo é uma preferência local de redação e não altera a autorização da sessão.

JSON malformado, arrays, valores primitivos ou objetos incompatíveis resultam em `null`; quando lidos do storage, o valor inválido é removido. Componentes devem usar `lerUsuarioSessao` e `salvarUsuarioSessao`, sem repetir `JSON.parse` ou assertions locais.

## Recuperação de falhas do renderer

O `ErrorBoundary` tenta `restartApp` e aguarda a Promise. Se a API estiver ausente ou rejeitar, recarrega a janela. A navegação de recuperação usa `#/`, compatível com o roteador em hash (`createHashRouter` em `App.tsx`).

A limpeza de estado remove somente chaves conhecidas de sessão e preferências de UI. Não usa `localStorage.clear()` nem `sessionStorage.clear()`, para não apagar dados que não participam da falha.

## Verificação

Os comportamentos são protegidos por:

- `src/__tests__/main/autenticacao-security.test.ts`;
- `src/__tests__/main/navegacao-security.test.ts`;
- `src/__tests__/main/security-pdf-preview.test.ts`;
- `src/__tests__/main/permissao-microfone-security.test.ts`;
- `src/__tests__/renderer/usuario-sessao.test.ts`;
- `src/__tests__/renderer/error-boundary.component.test.tsx`.

Mudanças nessas fronteiras exigem `type-check`, lint e testes. Alterações de Electron, preload ou empacotamento também exigem build, `pack`, smoke de schema e smoke do executável no Windows.

## Primeiro cadastro e usuário lembrado

Depois de `user.create` retornar sucesso, `AuthPage.tsx` grava somente o nome de usuário em `localStorage.lastUsername`, antes de tentar o login automático. `LoginForm.tsx` lê essa chave para preencher o campo no próximo acesso; a senha não é persistida por esse mecanismo. A chave é preferência da instalação, separada de `sessionStorage.lawdo_auth_user` e sem valor de autenticação.

Se o login automático responder sem sucesso ou sem usuário, a tela passa ao login normal com aviso de cadastro concluído. A gravação de lastUsername e o login ficam no mesmo try: exceção de storage ou IPC pode produzir mensagem de falha mesmo após a conta ter sido criada; não há rollback do cadastro. A alteração visual do primeiro acesso está em `spec/04 layout/componentes_ui_base.md`.

## Isolamento de SQLite e processamento de imagens

`src/main/database/sqlite.ts` mantém fila única de operações e contexto assíncrono de transação. Consultas externas aguardam commit/rollback; consultas do callback usam a mesma transação. Transação aninhada e fechamento dentro de transação são recusados. Contextos já encerrados não podem continuar acessando a conexão. Abertura e PRAGMAs são aguardados antes de publicar o singleton; erro de preparação fecha o handle parcial. Rollback que falha mantém o erro original e bloqueia o banco até reiniciar, em vez de aceitar operações em estado incerto.

O auxiliar de imagens usa mensagens específicas, valida bytes/parâmetros/respostas e não expõe acesso Node ao renderer. Isolamento, sandbox e contextIsolation das janelas permanecem habilitados. Queda, resposta inválida, cancelamento e timeout têm tratamento explícito. O bootstrap aceita o smoke de imagens apenas com perfil de dados isolado indicado; esse modo manual não abre o fluxo normal nem consulta GDL.
