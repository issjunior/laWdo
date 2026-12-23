---
name: spec
description: Audita e atualiza a documentação de estado atual em spec/ do laWdo a partir do código alterado (diff atual + último commit por padrão). Use quando o usuário pedir /spec, revisar/atualizar specs, documentar o estado atual ou conferir quais specs uma mudança afeta.
argument-hint: "[diff | ultimo-commit | total | <subdiretorio de spec/>]"
---

# /spec — documentação de estado atual do laWdo

`spec/` documenta como o sistema funciona **agora**: não é changelog nem histórico. Conteúdo mínimo e enxuto, suficiente para uma IA entender o funcionamento atual e embasar manutenção. Prefira editar o spec que já cobre a funcionalidade; crie arquivo novo só quando nada existente couber.

Referências: `spec/09 automacao-spec/fluxo_spec.md` (contrato do fluxo) e `spec/09 automacao-spec/manifesto.json` (cobertura specs ↔ globs de código).

## 1. Auditoria

Escolha o modo pelo argumento:

| Argumento | Comando |
|---|---|
| (vazio) | `npm run spec:auditar -- --modelo "<modelo>"` (diff atual + último commit) |
| `diff` | `... --modo diff` |
| `ultimo-commit` | `... --modo ultimo-commit` |
| `total` | `... --modo total` |
| nome de subdiretório (ex.: `03 laudo`) | `... --modo focado --alvo "03 laudo"` |

Passe em `--modelo` o nome curto do modelo real desta sessão (ex.: `Claude Opus 5.5`). O script grava `.codex/spec/ultima-auditoria.json` e `.codex/spec/ultimo-relatorio.md`.

O mapeamento por globs é só ponto de partida. Depois dele:

1. Leia o diff real dos arquivos de código da base (`git diff HEAD -- <arquivos>`, arquivos não rastreados por inteiro e `git show HEAD -- <arquivos>` quando o modo inclui o último commit).
2. Leia os specs candidatos e procure (Grep em `spec/`) também símbolos, nomes de arquivo, rótulos de UI e mensagens alterados: specs fora do mapeamento podem citar o que mudou.
3. Confira se o spec já foi atualizado no próprio diff; não duplique.
4. Classifique cada spec: precisa de atualização (o texto atual ficou falso, incompleto em algo relevante ou cita símbolo/arquivo que não existe mais) ou sem alteração necessária.

## 2. Relatório e aprovação

Informe o modelo real com `--modelo`. Sem ele, o script usa `CLAUDE_MODEL_NAME` ou `CODEX_MODEL_NAME` e, na falta deles, `gpt-5`; confira o campo antes de apresentar. Apresente neste formato:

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

Se nada precisar mudar, diga em uma linha.

### Documentos de raiz

`README.md`, `PRD.md`, `AGENTS.md`, `SECURITY.md` e `.github/regras_seguranca.md` ficam fora da auditoria e do registro, mas a skill avalia se a mudança tornou falsa alguma afirmação deles. Inclua a seção "Documentos de raiz (recomendação)" somente quando houver algo relevante:

- `README.md` e `PRD.md`: funcionalidade ou integração visível ao usuário que surgiu ou saiu, mudança de stack ou de formato de exportação, ou item tratado como evolução futura que passou a existir. Refatorações, correções e ajustes internos não contam. No PRD, a seção de evolução futura é decisão do usuário.
- `AGENTS.md` e `.github/regras_seguranca.md`: comando, módulo central, documento vinculado ou subdiretório de spec citado que mudou ou deixou de existir. Por serem regras, apenas aponte a divergência e sugira o texto; nunca reescreva regra por iniciativa própria.

Esses documentos não passam pelo registrador: com aprovação explícita do usuário, edite-os diretamente. **Pare e espere a aprovação do usuário** antes de escrever (`AGENTS.md`: a IA sugere, o usuário decide). Se o pedido do usuário já autorizou explicitamente a atualização, prossiga.

## 3. Registro

Escreva somente sob `spec/`, sempre pelo registrador:

1. Para cada spec aprovado, monte o conteúdo final completo do arquivo (edite a partir do texto atual; descreva comportamento implementado, nunca planos ou histórico do tipo "antes/agora/foi alterado").
2. Gere `.codex/spec/plano-registrar.json` com a ferramenta Write:
   ```json
   {
     "headAuditado": "<headAuditado de .codex/spec/ultima-auditoria.json>",
     "instrucoes": [
       { "acao": "atualizar", "arquivo": "spec/03 laudo/arquivo.md", "conteudo": "# ...conteúdo completo..." }
     ]
   }
   ```
   Para specs grandes, prefira gerar o JSON com um script Node em `tmp/` que leia o Markdown final de um arquivo temporário em `tmp/` e serialize com `JSON.stringify`, evitando escapar à mão.
3. Rode `npm run spec:registrar`. HEAD divergente significa nova auditoria antes de registrar; não contorne removendo `headAuditado`.
4. Se um spec novo for criado ou a cobertura mudar, atualize também `spec/09 automacao-spec/manifesto.json` (entrada em `specs` com `arquivo`, `tipo: "estado_atual"`, `descricao`, `globsCodigo`) pelo mesmo plano.

## 4. Validação

Quando todos os arquivos alterados (inclusive não rastreados) estão sob `spec/**`, **não** rode `type-check`, `lint`, `test`, `test:coverage` nem `build`. Valide com:

- releitura das seções alteradas;
- `git diff --check -- spec/`;
- conferência de títulos, cercas Markdown, links relativos/caminhos citados (os arquivos existem?) e consistência entre specs relacionadas.

Havendo arquivos alterados fora de `spec/**`, a exceção não vale para eles: siga as validações de `spec/17 processo desenvolvimento/fluxo_desenvolvimento.md` para esse escopo, mas a skill em si não altera código.

Não faça commit; informe o que foi registrado e o que ficou pendente.
