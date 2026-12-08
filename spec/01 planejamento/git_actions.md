# Plano: corrigir a release e otimizar GitHub Actions (release, promoção, smoke E2E, CI)

## Contexto

- **Falha atual (v0.1.28, run 47922091045):** o job `Build macOS x64` nunca recebeu runner ("job was not acquired by Runner… capacity constraints macOS arm64") e foi cancelado após ~15 min; `agregar-release` exige todos os builds, então a release inteira falhou. A reexecução (run 47936725338) está novamente presa na fila do macOS arm64. Os dois jobs macOS usam `macos-latest` (arm64), dobrando a demanda pelo runner escasso.
- **Risco latente na CI:** `ci.yml` agrupa concorrência por `github.ref` com `cancel-in-progress: true`. O push do bump de versão na `main` e a CI despachada pela release caem no mesmo grupo `ci-CI-refs/heads/main` e podem se cancelar; qualquer merge na `main` durante a release também cancela a CI que a release está observando.
- **Duplicações:** a suíte vitest roda 2x na release (CI despachada + `cobertura-release`); o smoke E2E existe copiado em `e2e-smoke.yml` e `release.yml`; 10 `npm ci` e 7 builds; cadeia sequencial validar(espera CI ~4,5 min) → cobertura (5,5 min) → builds (4 min) → macOS (fila).
- **Atualização N → N+1:** o produtor (`scripts/release/*.mjs`) e o consumidor (`src/main/services/atualizacao.service.ts`) têm validadores independentes; o teste do app faz mock de `crypto.verify`; nenhum teste prova que o feed gerado é aceito pelo app. Qualquer campo novo/alterado no manifesto muda os bytes assinados e trava para sempre as instalações existentes. Bug real: no Linux o app escolhe o primeiro artefato (AppImage) mesmo em instalação `.deb`, e a instalação falha (`INSTALADOR_FALHOU`).
- **Notas:** campo de uma linha com `\n` é propenso a erro.

Decisões do usuário: todas as plataformas continuam **bloqueantes, com retry** quando o runner não for obtido; **gate de contrato** para N→N+1 (sem E2E de instalação real); notas por **link de Gist** no formulário **ou** o campo de texto atual (escolha do usuário), com o **Gist apagado após a release**. Sem assinatura Windows. Repositório é público (minutos de Actions gratuitos, inclusive macOS).

## Progresso (07/12/2026)

Branch `feature/registro-placeholders`. Alterações **sem commit**; nenhuma delas executada no GitHub.

| Item | Situação |
|---|---|
| Fase 1 (itens 1–5): job macOS único, retry, timeouts, CI reutilizável, concorrência | Implementado; não exercitado no GitHub |
| Fase 2 (itens 6–10): jobs paralelos, cobertura na CI, smoke reutilizável, higiene, ajuste do smoke | Implementado; smoke ajustado passou localmente |
| Fase 3 (itens 11–13): contrato puro, correção do `.deb`, testes de contrato | Implementado e testado localmente |
| Fase 4 (itens 14–16): notas por Gist ou campo, exclusão do Gist | Implementado; funções testadas, fluxo real não executado |
| Testes dos gates | Criados |
| Specs | Não atualizadas |

**Validado localmente:** `type-check`, `lint`, `test:coverage` (2215 passaram, 1 ignorado; mínimos atendidos), `test:release`, build, smoke E2E, testes de atualização simulando Linux, sintaxe YAML/shell e dependências entre jobs.

### Desvios em relação ao plano

- `ci.yml` recebe também `ref_cobertura`, para manter na retomada a validação no commit da tag e a cobertura no `GITHUB_SHA`.
- `actions/checkout` da CI passou de v7.0.1 para v6.0.2, a versão dos demais workflows.
- Artefato de diagnóstico do smoke renomeado para `diagnostico-smoke-e2e-<versão>`: o nome antigo casava com `release-<versão>-*` e quebraria o manifesto em uma reexecução.
- Uploads de artefatos usam `overwrite: true`, para permitir reexecução.
- `obter-notas.mjs` recusa seções além de "Alterações" e "Correções" (a promoção já recusaria) e lê o Gist anonimamente se o `gh api` falhar.
- A branch temporária do bump é removida ao fim de `preparar`, sem esperar a CI.
- Download do manifesto na promoção unificado em `scripts/release/baixar-manifesto.sh`.
- `atualizacao.service.test.ts` ajustado para a seleção por formato no Linux.

## Release v0.1.28 (publicada com os workflows anteriores)

As mudanças deste plano **não** participaram: a release saiu da `main` (`77d4681`), por reexecução manual.

### Sucesso

- [Preparar release 47936725338](https://github.com/issjunior/laWdo/actions/runs/47936725338): concluída na 3ª tentativa, com "Re-run failed jobs".
- [Promover release 47953900504](https://github.com/issjunior/laWdo/actions/runs/47953900504): os quatro jobs passaram; v0.1.28 publicada como "Latest" em 08/12/2026 00:28 UTC.
- Cinco instaladores publicados (Windows, AppImage, `.deb`, DMG x64 e arm64), com hashes iguais aos do manifesto.
- Feed conferido após a promoção: os quatro índices (`stable` Windows e Linux; `experimental` macOS x64 e arm64) estão em 0.1.28, com assinatura válida e downloads respondendo HTTP 200.

### Falhas encontradas e não tratadas

| Falha | Situação |
|---|---|
| Runner macOS não obtido: `Build macOS x64` (run 47922091045) e `Build macOS arm64` (run 47936725338, 2ª tentativa) | Contornada por reexecução. A correção (job único e retry) só vale após o merge |
| Linux `.deb`: o app instalado escolhe o AppImage (o índice lista AppImage antes do `.deb`) e a atualização falha | Presente também na 0.1.28. Esses usuários precisam instalar manualmente o `.deb` até receberem uma versão com a correção. Não reproduzida em máquina real |
| DMG macOS x64 possivelmente sem o binário x64 do `sharp` | Suspeita não verificada; sem correção |

**Teste manual no Windows (08/12/2026, pelo usuário):** o app 0.1.27 instalado encontrou, baixou e instalou a 0.1.28, sem erros observados.

**Não verificado:** instaladores e atualização no Linux e no macOS.

## Não resolvido

### Pendências

- [ ] `actionlint` (verificação 2): o download do binário foi bloqueado pelo modo de permissão automático.
- [ ] Criar o secret `GIST_TOKEN` (permissão de conta "Gists: write") no environment `release`. Sem ele, o Gist precisa ser apagado manualmente.
- [ ] Atualizar specs via `/spec` (seção "Specs" deste plano).
- [ ] Commit e PR; a `main` já tem o bump 0.1.28, ausente nesta branch.
- [ ] Verificação 3: CI do PR e `Smoke E2E Electron` manual.
- [ ] Verificação 4: `Preparar release` com Gist de teste e simulação do retry.
- [ ] Verificação 5: promoção e atualização no Windows conferidas na v0.1.28 (workflows anteriores). Falta repetir a promoção com os novos workflows e testar o Linux `.deb`.

### Limitações e riscos a confirmar

- Cancelar de propósito uma release em que só restem jobs na fila dispara o retry. Para abortar, desativar antes o workflow `Retentar release`.
- A segunda reexecução automática pode não disparar: o GitHub não cria execuções para a maioria dos eventos gerados pelo `GITHUB_TOKEN`. Inferência a confirmar no primeiro caso real; alternativa: "Re-run failed jobs".
- `timeout-minutes` não conta o tempo de fila, e um job que estoura o tempo depois de iniciar não é retentado automaticamente (a reexecução é manual).
- Leitura do Gist com o token do Actions e exclusão com `GIST_TOKEN` ainda não foram testadas.
- Fora do escopo, não testado: o DMG macOS x64 provavelmente sai sem o binário x64 do `sharp`, pois o `npm ci` roda em runner arm64. Já ocorria antes; conferir em um Mac Intel.

## Fase 1 — Corrigir a falha e a fragilidade da release

1. **Um único job macOS** em `release.yml`: `npx electron-builder --mac --x64 --arm64 --publish never` em um job `build-macos`. Dois uploads preservam o contrato de pastas usado por `gerar-manifesto.mjs`: `release-<v>-macos-arm64` (`dist/*-arm64.dmg`) e `release-<v>-macos-x64` (`dist/*.dmg` + `!dist/*-arm64.dmg`). Metade da demanda pelo runner escasso. Ajustar o `if` de `agregar-release`.
2. **Retry automático para "runner não obtido"** — novo `.github/workflows/retentar-release.yml`:
   - `on: workflow_run` de `Preparar release`, `types: [completed]`, `if: conclusion == 'failure' || 'cancelled'` e `run_attempt < 3`; `permissions: actions: write`.
   - `scripts/release/classificar-falha-release.mjs` (função pura exportada + CLI): lê `gh run view --json jobs` e devolve `retentar` somente quando todos os jobs falhos/cancelados não executaram nenhum passo (assinatura do "not acquired"); falha real de código **não** é retentada.
   - Executa `gh run rerun <id> --failed` (mesmo run, mesmo commit e mesmas saídas; a tag só nasce em `agregar-release`, então é seguro). Resumo do job diz o que foi retentado.
   - Fallback manual documentado: botão "Re-run failed jobs".
3. **`timeout-minutes` em todos os jobs** (builds 30, agregação 15, validar 20, etc.) para que travas virem falha retentável em vez de esperas longas.
4. **CI chamada como workflow reutilizável** em vez de `gh workflow run` + busca por SHA + `gh run watch`:
   - `ci.yml` ganha `workflow_call` com input `ref` (checkout do commit imutável).
   - `release.yml` substitui os passos "Executar/Aguardar CI do commit imutável" por um job `ci: uses: ./.github/workflows/ci.yml` com `with: ref: needs.preparar.outputs.commit`.
   - Remove `actions: write`/`checks: read` do job inicial e elimina o problema do SHA/registro.
5. **Concorrência da CI:** `group: ci-${{ github.event_name }}-${{ github.event.pull_request.number || github.ref }}` e `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` (só PR cancela revisão antiga; push na main e chamadas da release nunca são canceladas). Em `workflow_call` a concorrência fica a cargo do grupo `release-producao`.

## Fase 2 — Otimizar release, smoke, CI e promoção

6. **Reestruturar `release.yml` em paralelo** (publicação continua protegida por `agregar-release`, que exige todos os gates):
   ```
   preparar (validação + versão + bump + notas)
     ├─ ci (reutilizável: validar Windows + cobertura Ubuntu)
     ├─ smoke-e2e (reutilizável)
     ├─ build-windows / build-linux / build-macos
     └─> agregar-release  (needs: todos; só roda se todos ok/ignorados)
   ```
   Tempo esperado: de ~18 min + fila para ~8–10 min + fila.
7. **Cobertura dentro da CI** (`ci.yml` passa a ter dois jobs paralelos: `validar` Windows atual e `cobertura` Ubuntu `npm run test:coverage`). Remove o job `cobertura-release` e passa a pegar queda de cobertura já no PR (hoje só aparece na release). Em `modo=retomar`, o job `ci` recebe `ref` = `GITHUB_SHA` para cobertura, como hoje (`commit_validacao`).
8. **Smoke E2E reutilizável:** `e2e-smoke.yml` ganha `workflow_call` com input `ref` e nome do artefato de diagnóstico; `release.yml` chama-o em vez da cópia.
9. **Higiene dos workflows:**
   - `ci.yml`: fixar `actions/checkout` e `actions/setup-node` por SHA, na mesma versão dos demais (Dependabot passa a atualizar todos juntos).
   - Remover `cache: npm` do job sem `npm ci`; remover `npm ci` do primeiro job de `promover-release.yml` se os scripts usados só importam `node:` (confirmar ao implementar).
   - Extrair o one-liner `node -e "import { lerVersaoProjeto }…"` (3 cópias) para `scripts/release/conferir-versao.mjs --esperada <v>`.
   - Unificar o trecho "baixar manifesto: Pages → artefato → asset" duplicado em `promover-release.yml` numa função shell única no próprio passo (ou script), sem mudar a ordem.
10. **Smoke E2E (mudança local não commitada em `scripts/e2e/executar-smoke.mjs`)**: manter a nova checagem de falsa pendência, trocando o `isVisible()` imediato por uma janela curta de estabilidade (ex.: aguardar ~1,5 s e confirmar que o diálogo segue ausente) e atualizar a mensagem final.

## Fase 3 — Gate de contrato da atualização N → N+1

11. **Contrato puro e testável:** extrair de `atualizacao.service.ts` para `src/main/services/atualizacao-contrato.ts` (sem Electron) `normalizarManifesto`, `serializarCanonico`, `verificarAssinatura`, `compararVersoes` e uma nova `selecionarArtefato(manifesto, { plataforma, arquitetura, appImage })`. O service passa a importar daí (sem mudar comportamento além do item 12).
12. **Correção do `.deb`:** `selecionarArtefato` exige `canal === 'stable'` (como já fazem as linhas 463/605) e, no Linux, escolhe `AppImage` quando `process.env.APPIMAGE` existe e `deb` (abertura manual) caso contrário; Windows → `nsis`.
13. **Testes de contrato** (`src/__tests__/main/atualizacao-contrato.test.ts`, projeto node do vitest), com par de chaves Ed25519 de teste gerado no próprio teste:
    - ponta a ponta: pastas `release-<v>-<plat>-<arch>` falsas → `gerar-manifesto.mjs` (execFile, chave de teste) → `gerar-feed.mjs --chave-publica` → índice `stable/<plat>-<arch>.json(.sig)` → `normalizarManifesto` + `verificarAssinatura` **reais** aceitam; versão N+1 é oferecida a quem está em N; N e inferior ficam ociosos.
    - **formato v1 congelado:** fixture `src/__tests__/fixtures/atualizacao/indice-v1.json` com o conjunto exato de campos/valores permitidos hoje; o teste falha se o produtor emitir campo, formato, canal, plataforma ou arquitetura que o consumidor atual não conhece (é isso que protege a versão instalada N de rejeitar a N+1).
    - chave pública de `src/shared/atualizacao/chave-publica-release.ts` igual a `chavePublicaReleasePadrao` de `scripts/release/manifesto.mjs`.
    - URL base do feed (`https://issjunior.github.io/laWdo/stable`) e caminho `stable/<plat>-<arch>.json` coincidem entre produtor e consumidor.
    - seleção: Linux com AppImage+deb (com e sem `APPIMAGE`), macOS só `experimental` → indisponível, Windows `nsis`.
    - `atualizacao.service.test.ts` continua com seu mock; os testes reais de assinatura ficam no novo arquivo.

## Fase 4 — Notas por Gist ou campo de texto

14. `release.yml` inputs: `notas_atualizacao` passa a `required: false`; novo `url_notas_gist` (opcional), com descrição "Link do Gist com as notas em markdown (alternativa ao campo de texto; o Gist é apagado após a release)".
15. `scripts/release/obter-notas.mjs` (funções puras exportadas + CLI), chamado no job `preparar`:
    - exige **exatamente uma** fonte (campo ou Gist);
    - Gist: aceita só `https://gist.github.com/<dono>/<id>` com `<dono>` = `GITHUB_REPOSITORY_OWNER`; lê via `gh api gists/<id>`; exige um único arquivo `.md`, até 20 KB;
    - campo de texto: mesma normalização atual (`normalizarTextoNotas`);
    - grava `notas.md` + `gist-id`; aplica as validações atuais (tamanho mínimo, placeholders) e a prévia no resumo, absorvendo a lógica de notas de `validar-solicitacao.mjs`.
    - `notas.md` vira artefato `notas-release-<versao>`; `agregar-release` o baixa e exporta `NOTAS_ATUALIZACAO` a partir do arquivo para `gerar-manifesto.mjs`/`gerar-notas-release.mjs` (sem mudar esses scripts). Reexecuções de jobs falhos não dependem mais do Gist.
16. **Apagar o Gist** no último passo de `agregar-release` (após o rascunho criado): `gh api -X DELETE gists/<id>` com o secret `GIST_TOKEN` do environment `release` (token fine-grained criado por você, permissão de conta "Gists: write"; o `GITHUB_TOKEN` não consegue apagar gists). Sem o secret ou em erro: aviso no resumo pedindo exclusão manual, sem falhar a release.

## Testes dos gates (node --test em `scripts/release/*.test.mjs`)

- `classificar-falha-release.test.mjs`: runner não obtido → retentar; falha em passo → não; mistura → não; limite de tentativas.
- `obter-notas.test.mjs`: nenhuma/duas fontes, dono divergente, URL inválida, vários arquivos, tamanho, conversão do campo de texto, placeholders.
- `validar-solicitacao.test.mjs`: branch, modo, plataformas, `CONFIRMO` (exportar a função principal).
- `gerar-manifesto.test.mjs`: pastas → plataforma/arquitetura, macOS x64 e arm64 do job único, canal, URL codificada, tamanho/hash, `requerBackupCompletoImagens`.
- `conferir-versao.test.mjs` (simples).
- Vitest: `atualizacao-contrato.test.ts` (Fase 3).
- Nenhum teste existente removido.

## Specs (antes do PR, via `/spec`)

`spec/11 github actions/workflows_github_actions.md` (jobs paralelos, CI reutilizável, retry, macOS único, notas por Gist, concorrência, cobertura no PR), `spec/12 atualizacao/fluxo_atualizacao.md` (contrato congelado, seleção deb/AppImage) e `spec/09 automacao-spec/manifesto.json` (incluir `recuperacao-atualizacao.service.ts`, `gerar-manifesto.mjs`, `comparar-versoes.mjs`, `atualizacao-contrato.ts`, `retentar-release.yml`; corrigir glob de `backup_pre_atualizacao.md`).

## Arquivos críticos

- `.github/workflows/release.yml`, `ci.yml`, `e2e-smoke.yml`, `promover-release.yml`, novo `retentar-release.yml`
- `scripts/release/`: novos `classificar-falha-release.mjs`, `obter-notas.mjs`, `conferir-versao.mjs` (+ testes); `validar-solicitacao.mjs` ajustado
- `src/main/services/atualizacao.service.ts`, novo `src/main/services/atualizacao-contrato.ts`, novo teste e fixture
- `scripts/e2e/executar-smoke.mjs` (ajuste da mudança local)

## Verificação

1. Local: `npm run type-check`, `npm run lint`, `npm test`, `npm run test:release`, `npm run test:coverage`.
2. YAML: `actionlint` local (via `npx`/binário temporário em `tmp/`) em todos os workflows.
3. GitHub, em branch de PR: CI do PR (dois jobs paralelos); `Smoke E2E Electron` manual.
4. Após merge na `main`: `Preparar release` com Gist de teste → conferir job único macOS, artefatos `macos-x64`/`macos-arm64`, manifesto com notas do Gist, Gist apagado, rascunho criado. Simular retry cancelando manualmente um build antes de iniciar (ou observar fila) e confirmar que `retentar-release.yml` reexecuta só os jobs falhos e não retenta falha de código.
5. `Promover release` → feed implantado e verificado; app instalado na versão anterior encontra a nova (Windows) e, no Linux `.deb`, abre o pacote manual em vez de falhar.

## Sugestões fora do escopo (explicação para leigo)

- **Plano de troca da chave de assinatura:** hoje há uma única chave embutida no app; se ela vazar ou for perdida, nenhuma instalação consegue receber atualização. Vale preparar já o app para aceitar uma segunda chave reserva.
- **Margem da cobertura:** a cobertura de funções está em 61,8% para um mínimo de 60%; poucas mudanças sem teste já reprovam a release. Bom reforçar testes antes de virar bloqueio.
- **Endereço do feed fixo:** se o repositório for renomeado ou o Pages mudar de endereço, todos os apps instalados ficam sem atualização. Não mexer nisso sem uma versão-ponte.
- **`actionlint` na CI:** um verificador que acha erros de digitação nos workflows antes de rodar uma release de verdade; custo baixo, evita releases falhas por YAML.
- **Promoção lenta com o tempo:** a promoção baixa um manifesto por release publicada (até 100); com o tempo fica lenta. Dá para limitar às releases que ainda importam para o feed.