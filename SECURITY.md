# Segurança do laWdo

Complementa o [AGENTS.md](AGENTS.md). Leitura obrigatória antes de alterar main, preload, IPC, rede, credenciais, banco ou integração GDL. O comportamento implementado está em [Segurança Electron](spec/15%20seguranca/seguranca_electron.md) e [API GDL](spec/08%20gdl/api_gdl.md).

## Relato de vulnerabilidade

Comunique de forma privada ao mantenedor do repositório. Não abra issue ou PR público com detalhes exploráveis e não inclua credenciais, tokens ou dados periciais reais.

## Electron e IPC

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` — **nunca desabilitar**.
- **Nunca** importar módulos do main no renderer (`electron`, `sqlite3`). Nunca expor módulos Node/Electron ao renderer; apenas wrappers específicos via preload/`contextBridge` (`window.ipcAPI`).
- Canais no formato `entidade:acao` (`user:findAll`, `backup:criar`).

Para criar ou alterar um canal, atualize em conjunto:

1. handler em `src/main/ipc/handlers/`;
2. `ALLOWED_CHANNELS` em `src/preload/index.ts`;
3. `IpcAPI` e tipos de entrada/saída em `src/preload/types.ts`;
4. chamada tipada no renderer.

Não introduza `ipcAPI: any`.

## Fronteiras inseguras

Todo dado de fora do fluxo tipado: respostas de IPC, `JSON.parse`, `sessionStorage`/`localStorage`, APIs externas, APIs dinâmicas de bibliotecas (TinyMCE, Lucide) e linhas de SQL bruto.

Nesses pontos, valide, normalize ou faça narrowing a partir de `unknown` antes de alimentar estado tipado ou acessar propriedades. Não use `any` nem cast direto para forçar o tipo.

## Segredos e dados sensíveis

- Chaves de IA (Groq, Gemini) são configuradas na UI e armazenadas localmente com `safeStorage` quando disponível, com fallback controlado. Não usar `.env` nem hardcodar chaves.
- Não versionar, imprimir ou registrar credenciais, tokens ou chaves.
- Logs e mensagens de interface trazem detalhes úteis ao diagnóstico, sem segredos nem dados periciais.
- Artefatos de diagnóstico podem conter conteúdo pericial: permanecem locais e temporários.

### Credencial OAuth do Google Drive no desenvolvimento

`npm run dev` e `npm run dev:diagnostico` procuram o segredo somente no arquivo ignorado `build/google-drive-oauth.local` ou na variável `LAWDO_GOOGLE_CLIENT_SECRET`, gerando `build/google-drive-oauth.dat`. Sem credencial, o laWdo abre sem conexão ao Drive e o terminal aponta `scripts/google-drive/README.md`. `npm run dist` exige a credencial; `npm run pack` gera somente um pacote de verificação sem ela.

Diante do aviso de que a integração precisa ser configurada, explique essa configuração local e encaminhe ao responsável autorizado. **Nunca** solicite, aceite, registre, imprima ou sugira colar o segredo OAuth, tokens, códigos de autorização, estados PKCE ou chaves de recuperação em conversas, código, issue, commit ou pull request. A autorização da conta institucional é feita depois, no navegador.

## GDL: somente leitura, com exceção temporária da listagem

O laWdo usa o GDL como fonte de consulta para preencher o laudo. A integração não é bidirecional e não administra o ciclo de vida da REP.

**Única exceção, temporária:** a listagem de “Minhas REPs”, quando ativada expressamente na página API GDL. O fluxo abre detalhes e pode marcar REPs como “Laudo em Execução”. A preferência é local à instalação, começa desativada e bloqueia a atualização também no processo principal quando desligada. Não se estende à consulta/importação individual nem autoriza novas alterações de status. Quando houver endpoint de listagem comprovadamente sem esse efeito, revisar a consulta automática de detalhes e remover a exceção.

- Nunca criar, editar, sobrescrever ou excluir REP, peça, foto, anexo ou qualquer registro no GDL.
- Nunca adicionar operação que altere situação, etapa ou status da REP (concluir, reabrir, cancelar, devolver, liberar, movimentar).
- Nunca adicionar service, handler IPC, método de preload, botão, automação de navegador ou chamada de API que produza mutação no GDL.
- Permitido somente: autenticação necessária à leitura, teste de conectividade, consultas e download de informações ou fotos.
- Avaliar o efeito real do endpoint, não o verbo HTTP: um `GET` com efeito de escrita também é proibido.
- Dados importados podem ser editados localmente, mas nenhuma alteração local é enviada ao GDL.
- Em testes, usar respostas simuladas, sem rede institucional, VPN ou REPs reais. Em validações manuais, observar os efeitos; se uma operação fora da exceção tiver comportamento incerto, interrompa e confirme antes de executar.

### Rede institucional

O GDL exige a rede da Polícia Científica do Paraná, diretamente ou por VPN autorizada. Falhas reconhecidas de alcance antes de haver resposta HTTP são condição esperada (`condicaoEsperada: acesso_rede_institucional`), com registro informativo e sem alerta automático de erro. Não detectar instalações de VPN nem afirmar que ela está desligada. Erros HTTP, TLS, autenticação, configuração, formato e persistência continuam sendo falhas reais.
