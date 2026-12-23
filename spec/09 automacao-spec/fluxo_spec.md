# Fluxo atual de `/spec`

## Comandos do `package.json`

O estado atual exposto em `package.json` e:

| Comando | Implementacao |
|---|---|
| `npm run spec` | `node scripts/spec/index.mjs` |
| `npm run spec:auditar` | `node scripts/spec/auditar.mjs` |
| `npm run spec:registrar` | `node scripts/spec/registrar.mjs` |

O fluxo continua apoiado em:

- `.claude/skills/spec/SKILL.md`
- `scripts/spec/auditar.mjs`
- `scripts/spec/registrar.mjs`
- `scripts/spec/lib.mjs`
- `spec/09 automacao-spec/manifesto.json`

## Auditoria

`executarAuditoria()` em `lib.mjs`:

1. carrega o manifesto
2. resolve a base de arquivos pelo modo escolhido
3. filtra ruido (`.codex/`, `dist/`, `build/`, `node_modules/`, `graphify-out/`, specs existentes etc.)
4. cruza os arquivos com os globs dos specs de `estado_atual`
5. produz:
   - `specsQuePrecisam`
   - `specsSemMudanca`
   - `sugestoesNovoSpec`
   - `avisos`

Modos atuais:

- `diff`
- `ultimo-commit`
- `recente`
- `total`
- `focado`

`recente` continua sendo o modo padrao da skill.

## Artefatos operacionais

Gerados em `.codex/spec/`:

- `ultima-auditoria.json`
- `ultimo-relatorio.md`
- `plano-registrar.json`

O relatorio markdown ja sai no formato `/spec` exigido pelo projeto.

## Formato do relatorio

O modelo real e informado com `--modelo` ou `CODEX_MODEL_NAME`; sem ambos o script usa `gpt-5`, portanto o campo deve ser conferido antes da apresentacao.

```
## /spec — Relatório

**Modo:** <padrão (diff + último commit) | diff atual | último commit | auditoria total | focado: <subdir>>
**Modelo IA:** <modelo real>
**Base:** <arquivos analisados>

### Specs que precisam de atualização
- `spec/...` — o que mudou no código e o que o texto deve passar a dizer

### Specs sem alterações necessárias
...

### Sugestão de novo spec
...

### Documentos de raiz (recomendação)
- `PRD.md` — afirmação que ficou falsa e o que deveria passar a dizer
```

Quando nada precisar mudar, o relatorio cabe em uma linha. A escrita aguarda a aprovacao do usuario, salvo quando o pedido ja a autorizou.

## Versionamento

A skill (`.claude/skills/spec/`), os scripts (`scripts/spec/`), esta spec e o manifesto sao versionados. O `.gitignore` mantem locais o restante de `.claude/` e os artefatos operacionais em `.codex/`.

## Validacao proporcional

Quando todos os arquivos alterados e rastreados estao sob `spec/**`, o fluxo nao executa `type-check`, `lint`, testes, cobertura ou build, pois esses comandos nao validam Markdown. A validacao fica limitada ao registro oficial, releitura, `git diff --check` e conferencia de titulos, cercas, caminhos e consistencia entre specs. A presenca de qualquer arquivo alterado fora de `spec/**` encerra essa excecao.

## Registro

`executarRegistro()` em `lib.mjs`:

1. le o plano JSON
2. valida se `instrucoes` existe e nao esta vazia
3. compara `headAuditado` com o `HEAD` atual
4. rejeita qualquer caminho fora de `spec/`
5. escreve apenas arquivos cujo conteudo mudou

Saidas contabilizadas:

- `criados`
- `atualizados`
- `inalterados`

## Comportamento relevante do registro

Pontos praticos do estado atual:

- o campo `acao` do plano nao controla a escrita; o registro deriva `criado` vs `atualizado` comparando o filesystem
- se o conteudo final for identico ao arquivo atual, o item entra como `inalterado`
- todo conteudo e normalizado para terminar com quebra de linha

## Papel da skill

A skill continua com a responsabilidade de conversa:

1. rodar `spec:auditar`
2. apresentar o relatorio
3. esperar aprovacao humana
4. montar `plano-registrar.json`
5. rodar `spec:registrar`

Ela nao deve escrever markdown temporario fora de `spec/`, nem pular a verificacao de `HEAD`.

## Documentos de raiz

`README.md`, `PRD.md`, `AGENTS.md`, `SECURITY.md` e `.github/regras_seguranca.md` ficam fora da auditoria por globs e do registro, que continua recusando caminhos fora de `spec/`. A skill avalia se a mudanca tornou falsa alguma afirmacao deles e, somente quando houver algo relevante, acrescenta ao relatorio a secao opcional "Documentos de raiz (recomendação)":

- `README.md` e `PRD.md`: funcionalidade ou integracao visivel ao usuario que surgiu ou saiu, mudanca de stack ou de formato de exportacao, ou item tratado como evolucao futura que passou a existir. Refatoracoes, correcoes e ajustes internos nao contam; a secao de evolucao futura do PRD e decisao do usuario.
- `AGENTS.md` e `.github/regras_seguranca.md`: comando, modulo central, documento vinculado ou subdiretorio de spec citado que mudou ou deixou de existir. Por serem regras, a skill aponta a divergencia e sugere o texto, sem reescreve-las por iniciativa propria.

Com aprovacao explicita do usuario, esses documentos sao editados diretamente, fora do registrador.
