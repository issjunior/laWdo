# Proxy da rede

## Escopo e fontes de verdade

Esta spec cobre a autenticação em proxy corporativo para o acesso externo do aplicativo: atualização, IA e Google Drive. O transporte fica em `src/main/utils/rede-externa.ts`, o estado e as credenciais em `src/main/services/proxy-rede.service.ts`, e a tela em `src/renderer/pages/ProxyRedePage.tsx`. Contratos compartilhados ficam em `src/shared/types/rede.types.ts`.

| Responsabilidade | Fonte |
| --- | --- |
| Acesso externo pela pilha do Chromium, repetição após 407 e bloqueio de HTTP | `src/main/utils/rede-externa.ts` |
| Credenciais, estado do desafio e avisos ao renderer | `src/main/services/proxy-rede.service.ts` |
| Aviso persistente com ação para configurar | `src/renderer/components/rede/AvisoProxyRede.tsx` |
| Formulário de credenciais e confirmação de remoção | `src/renderer/components/rede/CredenciaisProxyForm.tsx` |
| Botão de atalho para a tela do proxy | `src/renderer/components/rede/BotaoConfigurarProxy.tsx` |
| Página `/proxy-rede` | `src/renderer/pages/ProxyRedePage.tsx` |

As requisições de IA e de atualização passam por `buscarRedeExterna()`, que aceita somente HTTPS e usa a partição de sessão `rede-externa`, sem cache. Os consumidores são `ia.handlers.ts`, `ia-execucao.service.ts` e `atualizacao.service.ts`. O Google Drive não usa essa partição: suas chamadas passam por `fetchGoogle()` e pelo mesmo tratamento de desafio via `buscarComDesafioProxy()`, e a falha de autenticação é classificada como `proxy_autenticacao` (ver [Cópias no Google Drive](../14%20backup/google_drive.md)).

## Transporte e repetição após 407

A sessão bloqueia qualquer redirecionamento para `http://` antes do envio. Uma resposta 407 é repetida uma única vez com as credenciais salvas, pelo mesmo `session.fetch`, reenviando o corpo repetível. Corpos em stream não são repetidos e geram erro.

As repetições passam por uma fila única. Requisições simultâneas que recebem 407 não disparam várias tentativas com a mesma senha. Quando o proxy recusa as credenciais, o estado `credenciaisRecusadas` fica ativo e novas tentativas falham sem consultar o proxy, até o estado ser reiniciado.

Falhas de autenticação viram `ErroAutenticacaoProxy` com um de dois motivos:

| Motivo | Quando ocorre |
| --- | --- |
| `sem_credenciais` | o proxy exige autenticação e não há credenciais salvas |
| `credenciais_recusadas` | o proxy respondeu 407 para as credenciais salvas, ou o estado de recusa já está ativo |

## Credenciais

Usuário e senha são guardados como `configuracao` com tipo `senha`, o que os criptografa com o mesmo mecanismo das demais credenciais locais. As chaves são `proxy_usuario` e `proxy_senha`. Credenciais só são consideradas presentes quando ambos os valores existem.

Salvar ou remover credenciais reinicia o estado do desafio e o throttle de avisos, para que a próxima falha seja informada imediatamente. Também descarta a autenticação mantida pelo Chromium: `esquecerAutenticacaoProxy()` limpa o cache de autenticação e fecha as conexões das sessões que passaram por `buscarComDesafioProxy()`, para que credenciais removidas ou trocadas não continuem valendo até o aplicativo fechar. Falha nesse descarte é registrada em log e não impede a operação.

Depois da resposta ao formulário, `rede.handlers.ts` pede em segundo plano a reverificação de atualizações (ver [Fluxo de atualização](../12%20atualizacao/fluxo_atualizacao.md)).

## Aviso ao usuário

Quando uma falha de autenticação ocorre, o processo principal envia `rede:proxy-autenticacao-necessaria` a todas as janelas abertas, com o motivo e os dados do desafio (esquema, host e porta). Para cada motivo, o envio é limitado a um aviso a cada 60 segundos.

`AvisoProxyRede`, montado uma vez no aplicativo, exibe um toast persistente com identificador `proxy-autenticacao` e a ação "Configurar proxy", que abre `/proxy-rede`. Ao estar na própria tela do proxy, o aviso não aparece, e o toast pendente é descartado ao abrir essa tela. A mensagem muda conforme o motivo: "O proxy da rede exige usuário e senha" ou "O proxy recusou as credenciais salvas".

## Tela de configuração

`CredenciaisProxyForm` consulta `rede:estado-proxy` ao carregar. O estado informa se há credenciais, se foram recusadas e o último desafio recebido (esquema, host e porta). A senha nunca volta ao renderer.

- O usuário é aparado e aceita até 256 caracteres; a senha tem de 1 a 1024 caracteres.
- Salvar substitui o par inteiro e limpa o campo de senha após sucesso.
- Remover exige confirmação explícita e deixa as credenciais ausentes.
- Enquanto houver credenciais, a tela informa que a senha informada substitui a atual.

`BotaoConfigurarProxy` aparece no painel de atualização, no painel do assistente de IA e no resultado do teste de conexão de IA, na aba **Conexão** de Modelos de IA (`SecaoConexaoIa.tsx`), e leva à mesma tela.

## Invariantes

- Nenhum acesso externo usa HTTP; redirecionamentos para HTTP são bloqueados antes do envio.
- A senha do proxy não é exibida, registrada em log nem enviada ao renderer.
- Uma única repetição por requisição 407; credenciais recusadas não são reenviadas em loop.
- O aviso é limitado por motivo e reiniciado quando as credenciais mudam.

## Testes

- `src/__tests__/main/rede-externa.test.ts` cobre a repetição após 407, a fila, o bloqueio de HTTP e os motivos de falha.
- `src/__tests__/main/proxy-rede.service.test.ts` cobre credenciais, estado combinado, envio do aviso, throttle por motivo e reinício ao salvar ou remover.
- `src/__tests__/renderer/aviso-proxy-rede.component.test.tsx` cobre a assinatura do aviso, as mensagens, a ação para a tela do proxy e o descarte ao abri-la.
- `src/__tests__/renderer/credenciais-proxy-form.component.test.tsx` cobre estados, validação, salvamento, erros, visibilidade da senha e confirmação de remoção.
