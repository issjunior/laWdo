# Campos específicos por tipo de exame

## Finalidade e fontes de verdade

O mecanismo permite variar o formulário de REP sem levar detalhes de cada exame para o service genérico do main. A configuração ativa fica em `src/renderer/components/rep/exam-fields/index.ts`.

| Responsabilidade | Fonte atual |
|---|---|
| seções disponíveis | `SECTION_REGISTRY` |
| seções exibidas por exame | `EXAM_FIELD_MAP` |
| serialização por exame | `EXAM_SERVICE_REGISTRY` |
| menu de placeholders | `EXAM_MENU_REGISTRY` |
| contrato textual do formulário | `REPFormData` |
| contexto de coleções externas ao formulário | `ContextoSerializacaoCamposEspecificos` |
| coleção estruturada de peças B-602 / I-801 | `PecaB602[]` / `DadosI801.pecas` mantidos por `REPsPage` |

`SECTION_REGISTRY` é catálogo, não a lista de funcionalidades ativas. Uma seção só aparece no formulário e no stepper quando seu id também está em `EXAM_FIELD_MAP`.

## Mapeamento ativo

| Código | Seções renderizadas | Persistência específica |
|---|---|---|
| `LOC` | `local_fato`, `acionamento` | colunas nativas de `reps` |
| `I-801` | `numeracao` (coleção de peças) | `i801.pecas[]` por `i801Service`, fora de `REPFormData` |
| `B-602` | `dados_investigacao`, `pecas_b602` | JSON canônico por `b602Service`, com peças e metadados recebidos por contexto |
| `B-601` | `dados_investigacao_b601`, `pecas_b601` | JSON de versão 1 por `b601Service`, com estado estruturado recebido por contexto |

As seções `material_enc`, `cartuchos`, `estojos` e `armas` permanecem registradas e legíveis por compatibilidade, mas não são editadas pelo fluxo ativo do B-602.

## Critério para escolher onde um dado deve viver

| Natureza do dado | Local preferido no estado atual | Motivo |
|---|---|---|
| campo comum à REP, consultado pelo main | coluna nativa de `reps` | consulta, ordenação e ciclo de vida independem do tipo de exame |
| campo escalar específico de um exame | `REPFormData` + service do exame | integra-se ao formulário e ao JSON sem alterar o banco |
| coleção indexada simples e limitada | chaves dinâmicas em `REPFormData` | compatibilidade com `react-hook-form` e placeholders existentes |
| coleção heterogênea com objetos e metadados | estado tipado separado, passado no contexto de serialização | `REPFormData` aceita somente strings |
| contrato puro usado em mais de uma camada | `src/shared/` | evita dependência entre renderer e main |

Não mover um dado para `shared/` apenas para facilitar import. Ele deve ser puro, estável e realmente compartilhado.

## Contrato das seções

`ExamSection` define identidade, rótulo, ícone, componente e a regra de completude. `ExamSectionProps` fornece o formulário, controle de placeholders e, quando necessário, peças B-602, callback de alteração, campos importados do GDL e `investigacaoGdl`, com as origens de BO e IP devolvidas pelo GDL para a REP. Essa prop é usada por Dados da Investigação de B-601 e B-602.

## Menu de placeholders do exame

`MenuSection[]`, registrado em `EXAM_MENU_REGISTRY`, descreve o menu de contexto do exame. Além de `id`, `label` e `items`, cada seção aceita:

- `icone`: ícone Lucide exibido no submenu;
- `direta`: quando `true`, os itens aparecem no nível do exame, após um separador, sem submenu;

Cada `MenuGroup` aceita `plano`: quando `true`, os itens repetíveis (peças, itens, armas) aparecem diretamente na seção, sem o nível intermediário com o rótulo do grupo. Regras de exibição e a estrutura de cada exame estão em [Menu de contexto](../03%20laudo/menu_contexto.md#padrão-do-menu-de-exame).

Invariantes:

- `isComplete` deve ser pura e barata, pois é recalculada durante alterações do formulário
- ids de seção devem permanecer estáveis; stepper e alvos `step-*` dependem deles
- campos usados em `requiredFields` precisam existir nos defaults e na validação da página
- estado externo precisa participar de renderização, completude, salvamento e restauração

## Dados dinâmicos e fronteiras

`REPFormData` possui assinatura `[key: string]: string` para chaves indexadas. Isso não elimina a necessidade de validação: IPC, JSON, storage e API continuam sendo fronteiras inseguras.

No B-602, cada envolvido ocupa `b602_envolvidos_qualificacao_N` e `b602_envolvidos_N`. A persistência combina as partes. Peças usam contrato próprio porque contêm números, booleanos, objetos dinâmicos e metadados de origem.

## Pipeline de persistência

`serializeCamposEspecificos(codigo, data, contexto?)` aplica defaults e delega ao service. Para B-602, `prepareForApi()` fornece `pecas` e `metadadosIntegracaoGdl` em `ContextoSerializacaoCamposEspecificos`; o próprio `b602Service.serialize()` remove os arrays legados e produz, numa única passagem, `b602.pecas` e o `integracaoGdl` opcional. Para I-801, a coleção `DadosI801` segue no contexto de serialização e `i801Service` grava `i801.pecas`, preservando as demais propriedades JSON e metadados locais da integração.

Sem contexto B-602, o service ainda consegue serializar o formato legado. Esse caminho é usado por verificações legadas da página e não representa a escrita canônica de criação/edição.

`deserializeCamposEspecificos()` protege o parse e retorna `{}` quando o conteúdo é ausente, inválido ou não possui service. Peças e metadados B-602 são restaurados por extratores próprios com validação na fronteira JSON. I-801 lê `campos_especificos.i801.pecas`; JSON malformado ou raiz que não seja objeto gera erro visível, e peças inválidas são filtradas durante a normalização.

## Inclusão ou alteração de exame

O procedimento está em [Nova natureza de exame](../03%20laudo/padrao/nova_natureza_exame.md#2-formulário-da-rep).

## Desempenho e resiliência

O stepper observa o formulário e recalcula completude a cada alteração. Evitar consultas, parses grandes ou mutações dentro de `isComplete`. Coleções maiores devem permanecer em estado próprio e usar atualizações imutáveis.

JSON inválido é tolerado na leitura, mas pode resultar em formulário vazio. Uma edição posterior pode substituir o conteúdo inválido pelo formato atual; mudanças de contrato precisam preservar leitura legada ou oferecer migração explícita.

## Matriz mínima de impacto

| Mudança | Verificar junto |
|---|---|
| nova seção | registry, map, stepper, pendências e renderização |
| novo campo textual | defaults, schema, service, placeholders e edição |
| nova coleção estruturada | tipo shared, contexto, editor, completude, persistência, restauração e merge |
| mudança no JSON | leitores legados, laudo, exportação, testes e compatibilidade |
| dado vindo do GDL | schema do main, normalizador, contrato shared, modal, aplicação e reabertura |

## Particularidades do B-601

O contexto b601 é obrigatório para serializar a coleção; não há fallback para arrays de B-602. Dados e propriedades da raiz são conservados, enquanto campos textuais do formulário atualizam os escalares de investigação. Leitura inválida impede sobrescrita e mantém erro visível na página. DadosInvestigacaoFields usa codigoExame para compartilhar a apresentação sem herdar a obrigatoriedade do B-602. O contrato e os limites estão em spec/02 rep/b601.md.

## Peças I-801 recebidas do GDL

I-801 tem seção dinâmica `numeracao`, rotulada “Numerações Identificadoras”, que edita uma coleção de peças e fica concluída quando há ao menos uma peça. `i801.catalogo.ts` centraliza os tipos de peça e seus campos próprios. Cada campo declara o id persistido no JSON local, rótulo do formulário, chave/aliases esperados do GDL e se a API foi confirmada para preenchê-lo. O editor, os modais de seleção e o normalizador usam esse mesmo catálogo; por isso, um novo campo ou alias não deve ser duplicado nessas camadas.

O estado local mantém `personalizados` e `extrasGdl` em cada peça. A importação só grava em `personalizados` campo marcado como confirmado cujo valor passa pela conversão do domínio. Campos candidatos ainda não certificados, valores incompatíveis e propriedades desconhecidas ficam em `extrasGdl` e são mostrados no componente `DadosAdicionaisPecaI801Gdl` para revisão pelo usuário antes do salvamento local. Essa preservação é compatível com o JSON já salvo: campos adicionais continuam sendo lidos e gravados sem migração.
