# Fluxo de desenvolvimento

Complementa o [AGENTS.md](../../AGENTS.md), que define quando testes e specs são obrigatórios e a autorização para commits e PRs.

## Validações por escopo

| Mudança | Executar |
|---|---|
| qualquer código | `npm run type-check` e `npm run lint` |
| banco ou IPC | também `npm test` |
| testes, cobertura, dependências, exports públicos ou limpeza estrutural | considerar `npm run test:coverage` e `npm run knip -- --no-exit-code` |
| Electron, módulos nativos ou empacotamento | também `npm run pack` e smoke no Windows quando aplicável |

**Somente `spec/**`:** quando todos os arquivos alterados, inclusive não rastreados, estiverem sob `spec/**`, não execute `type-check`, `lint`, testes, cobertura ou build. Valide com o registro pela automação, releitura das seções, `git diff --check` e conferência de títulos, cercas, caminhos e consistência. Qualquer arquivo fora de `spec/**` encerra a exceção.

## Antes do PR para a main

1. Comportamento estável e validações do escopo aprovadas.
2. Testes de regressão dos comportamentos críticos novos ou alterados.
3. `/spec` com as specs aprovadas e registradas.
4. Checks obrigatórios do PR aprovados antes da integração.

A ausência de teste ou spec é justificada na descrição do PR.

## Saúde e código morto

`npm run saude:completa` substitui o encadeamento manual: executa as fases em série, para na primeira falha bloqueante e grava `resumo.json`, `resumo.md` e um log por fase em `tmp/saude/<timestamp>/`. `--instalacao-limpa` inclui `npm ci`; `--sem-pacote` omite pacote e smoke. Concluída sem `--sem-pacote`, atualiza o [painel de saúde](../problemas%20diversos/erros_eslint_typescript_testes_codigomorto/00_saude_do_sistema.md). Knip, ts-prune e a auditoria completa de dependências são observacionais, inclusive com alertas altos ou críticos, que exigem análise; falhas de execução, relatório inválido e vulnerabilidades na auditoria de produção bloqueiam.

Periodicamente, triar com `npm run knip -- --no-exit-code --reporter json` e `npm run dead-code:check`. Nunca remover candidato sem confirmar consumidores e consultar [DEAD_CODE_EXCEPTIONS](../problemas%20diversos/erros_eslint_typescript_testes_codigomorto/DEAD_CODE_EXCEPTIONS.md). Nova exceção registra motivo e data.

## Commits, branches e PRs

- Commits em português com snake_case: `add_*`, `ajuste_*`, `correcao_*`, `update_*`. Cada commit coeso, sem alterações alheias.
- Publicação em branch de trabalho, preferindo PR para a branch-base.
- Uma branch principal por feature, reutilizada para ajustes, correções de CI e retomadas, mesmo após um PR integrado. Segunda branch só para correção urgente com risco de perda catastrófica de dados ou regressão massiva, justificada no PR.
- Menor número de PRs compatível com revisão segura. Outro PR apenas com benefício claro de segurança, reversão, revisão ou entrega independente, justificado na descrição.
- Título e descrição de PR em português do Brasil.
- A seção `Notas de release` da descrição, em linguagem de usuário, alimenta as [notas automáticas do release](../11%20github%20actions/workflows_github_actions.md#origem-das-notas). Sem mudança visível, escrever `Sem impacto para o usuário`; sem a seção preenchida, o título do PR é publicado.
- Atualizar branch publicada por merge; rebase apenas em histórico local não publicado. Não reescrever histórico compartilhado. Force-push exige autorização explícita e `--force-with-lease`, nunca `--force`.

### Integração

Sem estratégia definida, preferir merge commit (`--no-ff`).

| Estratégia | Quando |
|---|---|
| merge commit | preservar commits e a fronteira da branch ou PR |
| squash | commits intermediários ruidosos ou sem valor isolado; manter referência ao PR |
| rebase and merge | commits coesos e histórico linear mais claro |
| fast-forward | branch simples, sem prejuízo à rastreabilidade |

## Dependências e PRs automáticos

O Dependabot emite somente alertas, sem agenda de atualização de versões; as atualizações de `npm` e `github-actions` são manuais. Política: [Workflows](../11%20github%20actions/workflows_github_actions.md#alertas-do-dependabot). Versões instaladas e baseline de Node: `package.json`, `package-lock.json`, `.nvmrc` e CI.

Ao revisar PRs, especialmente automáticos:

- diferenciar dependências da aplicação (`package.json`, lockfile) de workflows de CI;
- resumir a intenção real pelo diff, não pelo título;
- tratar major de `github-actions` como mudança de infraestrutura de CI;
- validar `type-check`, `lint`, `test` e, quando aplicável, `test:coverage` antes de misturar PR automático com feature.

`htmlparser2`, `domutils` e `dom-serializer` definem o formato gravado nos laudos. O `overrides` de `package.json` fixa as versões dos dois últimos sob a chave `htmlparser2@<versão>`, que precisa acompanhar a versão instalada do `htmlparser2`; o `dom-serializer` 3.2.0 altera a gravação dos acentos. Se `src/__tests__/main/gravacao-html-laudo.test.ts` falhar após uma atualização, avalie os laudos já salvos antes de mudar o valor esperado.

## Graphify

Knowledge graph local para consultar relações entre arquivos e funções. O pacote é `graphifyy` (PyPI); o comando é `graphify`.

### Configurar em cada computador

Com Python 3.11.5 a 3.14 instalado, rodar na raiz, uma vez após clonar o repositório:

```powershell
npm run graphify:configurar
```

O comando pode ser repetido. Ele:

1. instala o pacote na versão fixada em `scripts/graphify/configurar.mjs`;
2. instala a skill oficial em `~/.claude/skills/graphify` e registra o gatilho `/graphify` no `~/.claude/CLAUDE.md` do usuário (`graphify install`), valendo para todos os projetos;
3. remove a skill antiga de `.claude/skills/graphify` do projeto, se existir;
4. instala os hooks do Graphify (`post-commit`, `post-checkout`, `post-merge` e `post-rewrite`) e remove o merge driver, já que `graph.json` não é versionado;
5. acrescenta a reaplicação deste script ao `post-merge` e ao `post-rewrite`;
6. gera o grafo local.

Os hooks ficam em `.git/hooks`, que o Git não sincroniza.

- Atualização do grafo: após commit, troca de branch e `git pull` (merge ou rebase), em segundo plano, com log em `~/.cache/graphify-rebuild.log`.
- Atualização do Graphify e da skill: alterar `VERSAO` no script, testar e fazer o commit. Nos outros computadores, o `git pull` que trouxer a mudança reaplica o script em segundo plano, com log em `~/.cache/graphify-configurar.log`. Um `graphify hook uninstall` não remove esse bloco.
- Atualizar `graphifyy` à mão deixa o computador fora da versão do projeto; o script volta à versão fixada.
- Gerar ou atualizar o grafo manualmente: `graphify update .` na raiz. É local, sem modelo externo, e respeita o `.gitignore`.
- A skill oficial pode extrair documentos e imagens, o que envia conteúdo a um modelo externo; não usar sobre dados periciais ou segredos. Ela e o CLI também sugerem o Graphify Cloud, um serviço hospedado: não enviar o repositório.
- `graphify-out/` é local e ignorado pelo Git. A auditoria `/spec` avisa quando o commit do grafo diverge do `HEAD`.
- Não ativar `graphify claude install`: cria instruções fora do AGENTS.md e hooks sobre as buscas.
