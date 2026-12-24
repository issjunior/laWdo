# Continuidade do acesso ao GDL e proteção de senhas

O laWdo passará a reconhecer o servidor do GDL e a limitar tentativas de senha com espera crescente, sem criar situações em que o perito perca o acesso. As etapas ainda não foram implementadas e cada uma depende de autorização.

**Decisões do usuário.** Se o certificado do GDL mudar, pausar e pedir confirmação antes de enviar credenciais. No laWdo, nunca bloquear a conta: a partir do terceiro erro seguido, aplicar uma espera que aumenta a cada novo erro. Os tempos da tabela e as etapas opcionais são propostas.

## Objetivo e regras

**Dois assuntos distintos:** a conta do **GDL**, controlada pela instituição, e a conta local do **laWdo**, controlada por este aplicativo.

Manter o acesso ao GDL mesmo sem possuir o certificado da instituição, sem enviar login e senha a um servidor desconhecido.

1. Nenhuma proteção nova pode bloquear o acesso de forma definitiva: toda pausa tem saída na própria tela, sem depender de nova versão.
2. A impressão digital não fica fixa no código. Uma renovação legítima derrubaria todas as instalações.
3. O GDL continua [somente leitura](../../.github/regras_seguranca.md#gdl-somente-leitura-com-exceção-temporária-da-listagem), e REPs, laudos e a última lista salva continuam disponíveis durante a pausa.
4. A memorização e a tela de confirmação são entregues **na mesma versão**. Uma sem a outra causaria perda de acesso.

## Situação atual

- `obterSessaoRedeGdl()` em [gdl.service.ts](../../src/main/services/gdl.service.ts) aceita o erro de autoridade não confiável (`-202`) somente no host de Produção. Os demais erros são recusados.
- API, fotos, listagem web e detalhes passam por essa função: há um único ponto a alterar.
- O log já registra emissor e impressão digital a cada aceite. Não há comparação com o acesso anterior.

## Comportamento proposto para o certificado

| Situação em Produção | Ação |
|---|---|
| Certificado confiável para o Windows | Aceitar. Se a TI instalar a autoridade institucional, tudo passa a funcionar sem exceção |
| Não confiável, primeiro acesso | Aceitar e memorizar neste computador |
| Não confiável, igual ao memorizado | Aceitar |
| Igual ao memorizado, mas vencido | Aceitar com aviso: a identidade é a mesma (a validar na Etapa 0) |
| Não confiável e diferente do memorizado | Pausar antes de enviar credenciais e pedir confirmação |
| Revogado ou emitido para outro nome | Recusar com mensagem própria |
| Registro local ausente | Tratar como primeiro acesso |
| Registro local corrompido | Pedir confirmação |

**Limite conhecido:** o primeiro acesso confia no servidor encontrado. Para reduzir o risco, a página API GDL mostrará a impressão digital, para conferência com a TI.

## Etapa 0 — Levantamento, com VPN

Nada é alterado no aplicativo. A leitura depende de um computador com acesso à rede institucional, diretamente ou pela VPN autorizada.

1. **Sem VPN:** procurar nos logs locais "Certificado não confiável aceito" e verificar se a impressão digital já mudou alguma vez.
2. **Com VPN:** executar `scripts/gdl/verificar-certificado.mjs`, a ser criado nesta etapa e testado antes contra um servidor local. Ele só abre a conexão segura e lê o certificado: não envia login, não chama a API e não abre REP.
3. Repetir na rede da instituição, se possível, para saber se VPN e rede interna apresentam o mesmo certificado.
4. Executar também para Homologação (`iishml01.pr.gov.br`).
5. Perguntar à TI: a impressão digital confere? Quando o certificado vence? Podem fornecer a autoridade institucional? O GDL bloqueia a conta após quantas senhas erradas?

**Dados a recolher:** emissor, validade, nomes cobertos, cadeia enviada, impressão digital e código de erro. Não enviar senha, CPF, tokens nem dados de REP. Os resultados ficam fora do repositório.

**Decide:** se há mais de um certificado em uso (mais de um servidor), a memória precisa guardar uma lista de confirmados, não um só.

## Etapa 1 — Memorizar e comparar

- Criar `src/main/services/gdl-certificado.service.ts` com a decisão da tabela como função pura e o registro em `userData/gdl/`, validado por Zod e gravado por arquivo temporário e renomeação. Guardar host, impressão digital, emissor, validade e data de confirmação.
- `obterSessaoRedeGdl()` passa a consultar esse serviço e a registrar no log só o primeiro aceite e as mudanças.
- Acrescentar o código de falha `certificado` a `codigosFalhaListaRepsGdl` ([gdl-minhas-reps.types.ts](../../src/shared/types/gdl-minhas-reps.types.ts)) e a `classificarFalhaListaRepsGdl()`, para não aparecer como "confira a VPN" nem como senha errada.
- **Risco técnico:** o Electron guarda em cache o resultado da verificação. Após confirmar, é preciso encerrar as conexões e renovar a verificação das sessões GDL, inclusive as web. Provar isso no Electron real antes de seguir.

## Etapa 2 — Confirmar na tela

- Na página API GDL e no alerta de falha: "O certificado do GDL mudou. Suas credenciais não foram enviadas." Mostrar emissor, validade e impressão digital, anterior e atual.
- Ações: **Confirmar e reconectar** e **Agora não**. A orientação é conferir com a TI ou com um colega na rede.
- Canais IPC novos exigem sessão local. A confirmação envia a impressão exibida, e o main só aceita se ela ainda for a pendente.
- Reutilizar `ConexaoGdlService` e `ConexaoGdlProvider` para o estado. O agendador suspende as tentativas até a confirmação, sem repetir avisos.
- A confirmação entra na auditoria local, sem credenciais.

## Etapa 3 — Limite de tentativas de senha no laWdo

Independente das etapas do GDL; pode ser feita antes. **A conta do laWdo nunca é bloqueada:** há somente uma espera, que termina sozinha.

| Erros seguidos | Espera proposta |
|---|---|
| 1 e 2 | nenhuma |
| 3 | 30 segundos |
| 4 | 1 minuto |
| 5 | 2 minutos |
| 6 | 5 minutos |
| 7 ou mais | 15 minutos (máximo) |

- **Hoje:** só `user:verifyPassword` e `backup:criar` têm limite, com contadores separados e espera fixa de 30 segundos.
- Criar `src/main/services/tentativas-senha.service.ts` e usá-lo nos três pontos: `login` ([ipc/index.ts](../../src/main/ipc/index.ts)), `user:verifyPassword` ([user.handlers.ts](../../src/main/ipc/handlers/user.handlers.ts)) e `backup:criar` ([backup.handlers.ts](../../src/main/ipc/handlers/backup.handlers.ts)). O contador é único, para que errar em uma tela conte nas outras.
- A senha correta zera o contador. Tentar durante a espera não verifica a senha, não conta como erro e não aumenta o tempo.
- Guardar o contador em `userData`, para que fechar e abrir o aplicativo não o zere. Mudança no relógio do computador nunca pode gerar espera acima do máximo.
- Contar as tentativas uma de cada vez, para que pedidos simultâneos não escapem do limite.
- A tela mostra a contagem regressiva e desabilita o botão. A mensagem não revela se o usuário existe. O controle fica no main, não só na tela.
- **Limite conhecido:** protege contra tentativas pelo aplicativo. Quem copiar o arquivo do banco pode testar senhas fora dele; nesse caso a defesa é o bcrypt e uma senha forte.

## Etapas opcionais — a decidir

| Etapa | Risco de perder o acesso | Proposta |
|---|---|---|
| A. Backup em outro computador | Login e CPF restaurados não podem ser lidos | Uma lista única de segredos para os dois backups, com leitura dos backups antigos |
| B. Credencial ilegível | Um valor inválido é enviado como senha e o GDL recusa. Se a instituição limitar tentativas, a conta do perito **no GDL** pode ser bloqueada por ela | Não enviar; pedir que o usuário informe de novo e não repetir sozinho após uma recusa |
| C. Endereço do GDL | Uma configuração importada pode apontar para outro servidor | Aceitar só HTTPS e hosts oficiais. Se o endereço oficial mudar, confirmar na tela |
| D. Mudança na API ou na página web | A listagem ou a consulta para de ser interpretada | Manter API e web independentes, como hoje, e indicar qual parte falhou |

Recomendação: A e B logo após a Etapa 2, por terem baixo esforço e causa já confirmada no código.

## Plano de contingência

| Sintoma | O que fazer |
|---|---|
| "O certificado mudou" | Conferir com a TI ou um colega e confirmar na tela |
| GDL não acessível | Verificar rede ou VPN; trabalhar com os dados locais |
| GDL recusou a senha | Testar no site do GDL antes de repetir. Não sabemos se a instituição bloqueia a conta do GDL após vários erros; perguntar à TI |
| Senha do laWdo errada três vezes | Aguardar a contagem na tela; a conta não é bloqueada |
| Página ou API mudou de formato | Usar a parte que funciona e preencher a REP manualmente; enviar a referência do erro |
| Falha causada pela nova versão | Reinstalar a versão anterior; o registro do certificado é ignorado por ela |

## Validação

- **Automática, sem rede institucional:** cada linha da tabela de certificado, registro corrompido, confirmação obsoleta, canal sem sessão e agendador suspenso. Para senhas: cada degrau da espera, reinício do aplicativo, contador comum às três telas, pedidos simultâneos, relógio alterado e zeragem após acerto. Atualizar o teste atual de `-202` em [gdl.service.test.ts](../../src/__tests__/main/gdl.service.test.ts).
- **Electron real com servidor local:** dois certificados de teste no mesmo host simulado e credenciais fictícias. Provar que o segundo servidor **não recebe** `Authorization` nem formulário de login antes da confirmação, e que o acesso volta logo depois, sem reiniciar o aplicativo.
- **Com VPN, pelo perito:** atualizar por cima da versão atual, testar a conexão, consultar uma REP que você já acompanha e reabrir o aplicativo. Fazer antes backup do laWdo. Não abrir REPs só para teste, pois detalhes podem ter efeito no status.
- **Comandos:** `npm run type-check`, `npm run lint` e `npm test`.
- **Antes do PR:** testes de regressão e atualização, via `/spec`, de [API GDL](../08%20gdl/api_gdl.md) e [Segurança Electron](../15%20seguranca/seguranca_electron.md), com sua aprovação.

## Critérios de conclusão

1. Quem já acessa o GDL continua acessando após atualizar, sem nenhuma ação.
2. Uma troca de certificado nunca envia credenciais antes da confirmação.
3. Após confirmar, o acesso volta sem reiniciar nem reinstalar.
4. Errar a senha do laWdo gera espera de no máximo 15 minutos e nunca bloqueia a conta.
