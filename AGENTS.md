# laWdo

Aplicação Electron desktop para elaboração de laudos periciais.

---

## Documentos vinculados

Este arquivo traz as regras gerais. Leia o documento vinculado **antes** de executar a tarefa correspondente.

| Quando | Documento |
|---|---|
| main, preload, IPC, rede, credenciais, banco ou GDL | [regras de segurança](.github/regras_seguranca.md) |
| validar, testar, commitar, abrir PR, tratar dependências ou usar graphify | [Fluxo de desenvolvimento](spec/17%20processo%20desenvolvimento/fluxo_desenvolvimento.md) |
| criar ou alterar uma natureza de exame | [Nova natureza de exame](spec/03%20laudo/padrao/nova_natureza_exame.md) |
| alterar a área de edição de Laudos | [Padrão de elaboração](spec/03%20laudo/padrao/padrao_elaboracao.md) |
| diagnosticar falhas ou desempenho com o app em execução | [Diagnóstico assistido](spec/13%20diagnostico/diagnostico_assistido.md) |
| revisar código ou propor melhorias | [Atributos de qualidade](PRD.md#51-atributos-de-qualidade) |

---

## Comandos essenciais

Requer Node.js e npm nas versões de `engines` em `package.json`.

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Desenvolvimento local (`npm run build` + `electron .`) |
| `npm run dev:diagnostico` | Desenvolvimento com diagnóstico assistido |
| `npm run build` | Build completo (prebuild → main/preload/renderer → postbuild) |
| `npm run type-check` | TypeScript (main/preload e renderer) |
| `npm run lint` / `lint:fix` | ESLint |
| `npm test` / `test:watch` / `test:coverage` | Vitest (gate progressivo em `vitest.config.ts`) |
| `npm run saude:completa` | Varredura serial completa |
| `npm run pack` / `dist` | Empacotamento com electron-builder |
| `npm run knip` / `dead-code:check` | Auditoria observacional de código morto |
| `npm run spec:auditar` / `spec:registrar` | Auditoria e registro de specs (`/spec`) |
| `/graphify` | Consulta ao knowledge graph local (`graphify-out/`) |
| `npm run graphify:configurar` | Configura o Graphify em cada computador (pacote, skill oficial, hooks e grafo local) |

Após alterar código, execute `npm run type-check` e `npm run lint`; se envolver banco ou IPC, também `npm test`. Alterações somente em `spec/**` têm validação própria, descrita no fluxo de desenvolvimento.

---

## Testes e specs: obrigatórios antes do PR

- **Durante a implementação**, não crie testes nem atualize specs a cada ajuste: o comportamento ainda muda e geraria retrabalho. Executar testes existentes é livre; se falharem, registre o resultado e a causa provável.
- **Antes de abrir PR para o `main`**, com o comportamento estável, são obrigatórios:
  1. testes de regressão dos comportamentos novos ou alterados que sejam críticos;
  2. auditoria `/spec`, com as specs aprovadas e registradas.
- Proponha o escopo dos testes e as specs afetadas e aguarde a aprovação do usuário.
- PR sem teste ou sem spec somente com justificativa explícita na descrição.
- O usuário pode pedir testes ou specs antes disso.
- Organize testes por feature ou domínio; não mova os existentes apenas para adequá-los.

## Alerta de melhorias

Ao perceber uma oportunidade evidente fora do escopo (segurança, desempenho, duplicação, código morto, divergência de padrão), informe o desenvolvedor ao final, com o risco ou benefício em uma linha. Não implemente sem aprovação.

## Autorizações

- Commits e pull requests somente quando o usuário pedir explicitamente. Pedido de implementação ou correção não autoriza.
- Em dúvida material que o contexto e o código não resolvem, pergunte.

---

## Convenções de código

- **Idioma**: código, nomes, comentários e mensagens em **português**.
- **Nomenclatura**: camelCase para funções/variáveis, PascalCase para componentes React, kebab-case para serviços/handlers (`user.service.ts`, `laudo.handlers.ts`).
- **Aliases**: no renderer, `@` → `src/renderer/` e `@shared` → `src/shared/`. `@main` e `@preload` servem só a tipagem e testes; não os use no renderer.
- **Estilo**: minimalista. Comente apenas o que ajude a manutenção futura. Sem emojis.
- **CSS da interface**: somente Tailwind + variáveis de `src/renderer/styles/globals.css`. Sem CSS novo nem estilos inline na interface. O HTML persistível do laudo é exceção: conserva a formatação nativa do documento.
- **Mensagens**: informações, avisos, erros e confirmações seguem o padrão de [Mensagens, avisos e erros](spec/04%20layout/componentes_ui_base.md#mensagens-avisos-e-erros); a cor vem da variante de `Alert`, nunca de classes escritas à mão.
- **Vendor** (TinyMCE em `src/renderer/public/tinymce/`) fica fora do lint.

## Prevenção de erros recorrentes

- Evite `any`; declare o tipo ou use `unknown` com narrowing. Não troque `any` por cast artificial.
- Em `catch`: `error instanceof Error ? error.message : 'Erro inesperado'`.
- Dados externos (IPC, JSON, storage, API, SQL) são validados antes do uso — ver [regras de segurança](.github/regras_seguranca.md#fronteiras-inseguras).
- Não corrija `react-hooks/exhaustive-deps` mecanicamente: avalie stale closures, loops e recarregamentos. Estabilize funções usadas em hooks.
- Ícones Lucide dinâmicos: `Record<string, LucideIcon>` com fallback explícito.
- Código novo não aumenta a contagem de warnings.
- Ao alterar inicialização, imagens, placeholders, controles ou salvamento do laudo, consulte [Falsa pendência](spec/problemas%20diversos/aviso_salvar_sem_edicao.md), rode os testes de regressão e valide no Electron a abertura e saída sem editar.

### Resiliência

- Falhas previsíveis têm mensagem clara, com o que houve e como prosseguir.
- Preserve o trabalho do usuário e ofereça nova tentativa quando for seguro.
- Não apresente fallback como sucesso nem oculte falhas reais.

---

## Arquitetura

```
src/
├── main/         # Processo principal: database/, services/, ipc/handlers/, security/, utils/
├── preload/      # Ponte de segurança (contextBridge)
├── renderer/     # Interface React
└── shared/       # Tipos, contratos e metadados puros compartilhados
```

Fluxo IPC: `Renderer → window.ipcAPI(canal, payload) → Preload → Handler → Service → Database`. Regras de IPC e Electron em [regras de segurança](.github/regras_seguranca.md#electron-e-ipc).

- **Services CRUD** estendem `BaseService<T>` (`src/main/services/base.service.ts`).
- **Renderer**: React 19 + React Router (`HashRouter` obrigatório, pois o Electron carrega via `file://`) + Tailwind + shadcn/ui (New York, base Zinc, Lucide). Páginas com `React.lazy`. Dark mode por classe.
- **Validação**: Zod + react-hook-form; schemas do renderer em `src/renderer/lib/validators/`.
- **IA**: Groq e Google Gemini por endpoints compatíveis com OpenAI.

Componentes ficam em `src/renderer/components/<feature>/`; genéricos reutilizáveis em `components/ui/`.

## Modularização

- Cada feature tem responsabilidade única, com services, handlers, componentes e páginas nomeados de forma consistente. Nem toda feature precisa de todas as camadas.
- Entre features do mesmo processo, importe apenas: composição feita por páginas, contratos de `src/shared/` e componentes de `components/ui/`. Não importe hooks ou utilitários internos de outra feature nem crie acoplamento circular.
- Em `shared/`, só contratos e metadados puros usados por mais de uma camada ou feature, sem React, DOM, Electron ou Node.
- Páginas grandes atuam como orquestradoras. Em Laudos, preserve o ciclo de vida e a sessão do editor ao extrair.

### Módulos centrais de controle

Centralize uma preocupação transversal quando ela aparecer em duas ou mais features **e** a centralização trouxer ganho concreto de segurança (ponto único de validação), desempenho (cache, deduplicação) ou manutenção (fonte única de verdade). Reutilize os existentes antes de criar outro, por exemplo:

| Preocupação | Ponto central |
|---|---|
| rede externa e proxy | `src/main/utils/rede-externa.ts`, `proxy-rede.service.ts` |
| estado da conexão GDL | `gdl-conexao.service.ts` |
| importação GDL por exame | `gdl-adaptadores.service.ts`, `gdl-atualizacao-adaptadores.service.ts` |
| campos por exame | registros em `components/rep/exam-fields/index.ts` |
| domínios e catálogos | `src/shared/catalogos/` |
| placeholders | `src/shared/placeholders/registro.ts` e `referencia.ts` |

Não crie abstração ou arquivo apenas por simetria.

## Naturezas de exame

Naturezas atuais e futuras seguem o mesmo padrão de formulário, comportamento, tema e importação GDL, definido em [Nova natureza de exame](spec/03%20laudo/padrao/nova_natureza_exame.md). Estenda a implementação compartilhada; divergências precisam ser justificadas pelo exame, ficar no domínio dele e ser documentadas via `/spec`.

---

## Segurança

Detalhes em [regras de segurança](.github/regras_seguranca.md). Invariantes que valem sempre:

- Nunca desabilitar `contextIsolation`, `sandbox` ou habilitar `nodeIntegration`.
- O GDL é **somente leitura**; a única exceção é a listagem de “Minhas REPs” ativada pelo usuário. Nenhuma outra mutação é permitida.
- Nunca solicitar, registrar ou versionar segredos, tokens ou chaves.

---

## Banco de dados

SQLite (`sqlite3`), arquivo `laudopericial.db` em `app.getPath('userData')`. SQL bruto, sem ORM.

Toda mudança de schema exige migration em `src/main/database/index.ts`: bloco `if (fromVersion < XX)` em `applyMigrations()`, incremento de `CURRENT_SCHEMA_VERSION` e inclusão no fluxo de `checkAndApplyMigrations()`. Sem o bloco, bancos existentes ficam sem a alteração.

## Gotchas

- Schema Zod com `.passthrough()` exige index signature na interface (`[key: string]: string`). Ex.: `REPFormData`.
- `scripts/fix-imports.mjs` adiciona no postbuild as extensões `.js` exigidas por `module: NodeNext`.
- Não remova candidatos a código morto sem confirmar consumidores e consultar [DEAD_CODE_EXCEPTIONS](spec/problemas%20diversos/erros_eslint_typescript_testes_codigomorto/DEAD_CODE_EXCEPTIONS.md).
- Ferramentas permanentes ficam em `scripts/`; `tmp/` é descartável e ignorado pelo Git e ESLint.

## Consulta de documentação

- Bibliotecas, SDKs e CLIs: use o MCP Context7; se indisponível, outra fonte confiável.
- Relações entre arquivos e funções: `graphify query "<pergunta>"`, quando o grafo existir. É auxiliar e pode estar desatualizado; confirme no código.

---

## Especificações (spec/)

`spec/` documenta o **estado atual** do sistema, não histórico. A cobertura de cada spec está em `spec/09 automacao-spec/manifesto.json`. Use a skill `/spec`: a IA sugere, o usuário decide.

| Subdiretório | Cobre |
|---|---|
| `01 planejamento/` | Planejamento e infraestrutura geral |
| `02 rep/` | REP, formulários e campos por exame |
| `03 laudo/` | Laudo, editor, templates, exportação; padrões em `padrao/` |
| `04 layout/` | Temas, layout e componentes base |
| `05 placeholder/` | Placeholders e categorias |
| `06 ia/` | Integrações com IA |
| `07 logs/` | Logs e auditoria |
| `08 gdl/` | API GDL |
| `09 automacao-spec/` | Skill `/spec`, scripts e manifesto |
| `10 dashboard/` | Dashboard operacional |
| `11 github actions/` | CI, Dependabot e releases |
| `12 atualizacao/` | Consumo de atualizações, backup e instalação |
| `13 diagnostico/` | Diagnóstico assistido e testes de carga |
| `14 backup/` | Backup do usuário e Google Drive |
| `15 seguranca/` | Segurança Electron, autenticação e sessão |
| `16 ferramentas/` | Ferramentas auxiliares do laudo |
| `17 processo desenvolvimento/` | Validações, testes, Git, PRs e ferramentas de apoio |
| `problemas diversos/` | Problemas e casos de borda |

`11 github actions` e `12 atualizacao` formam uma única cadeia de confiança: mudanças em manifesto de release, serialização, assinatura, chave, canais, plataformas, arquiteturas, formatos, nomes, hashes, URLs ou `requerBackupCompletoImagens` exigem revisar os dois.

Requisitos de produto: `PRD.md`.
