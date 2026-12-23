# Nova natureza de exame

Procedimento único para criar ou estender uma natureza de exame, do GDL ao PDF. Define **o que fazer e em que ordem**; o funcionamento de cada parte está nas specs indicadas. Regras gerais em [AGENTS.md](../../../AGENTS.md) e [regras de segurança](../../../.github/regras_seguranca.md).

## Princípios

- Mesmo padrão de formulário, comportamento, tema e importação para naturezas atuais e futuras.
- Estender a implementação compartilhada quando o comportamento for comum; regra exclusiva do exame fica no domínio dele.
- O GDL é somente leitura.
- Referências por código (`B-601`, `B-602`, `I-801`) devem partir da implementação mais próxima da nova natureza.

## 1. Domínio e contratos

- Catálogo de tipos de peça, campos, opções e aliases do GDL em `src/shared/catalogos/<natureza>.catalogo.ts`, consumido por editor, modais e normalizador sem duplicação.
- Código e descrição da natureza em `naturezas-exame-gdl.catalogo.ts`.
- Tipos usados por mais de uma camada em `src/shared/types/`.
- Onde cada dado deve viver: [Campos por tipo de exame](../../02%20rep/criar_input_personalizados_exame.md).

## 2. Formulário da REP

1. criar o componente com `ExamSectionProps`;
2. adicionar defaults e validação ao contrato do formulário;
3. registrar a seção em `SECTION_REGISTRY`;
4. ativá-la no `EXAM_FIELD_MAP`;
5. definir `requiredFields` ou `isComplete`;
6. alinhar o bloqueio final de salvamento em `REPsPage`;
7. registrar serialização e desserialização;
8. definir contexto tipado quando houver estado que não cabe em `REPFormData`;
9. conferir preload, IPC e consumidores do JSON;
10. adicionar placeholders somente quando existir consumidor atual, conforme a seção 4.

Padrões visuais e de preenchimento: [Formulários](../../02%20rep/forms_padrao.md) e [Componentes reutilizáveis](../../02%20rep/forms_reutilizaveis.md).

## 3. Importação do GDL

- Normalizador em `src/main/services/gdl-<natureza>-normalizador.service.ts`, validando a resposta como fronteira insegura.
- Registrar a importação em `gdl-adaptadores.service.ts`.
- Atualização de REP existente: registrar em `gdl-atualizacao-adaptadores.service.ts`, se a natureza a suportar.
- Só preencher campo confirmado cujo valor passe pela conversão; o restante é preservado como dado adicional para revisão do usuário.
- Campos adicionais compartilhados em `src/shared/gdl/<natureza>-campos-adicionais.ts`.
- Contrato e limites: [API GDL](../../08%20gdl/api_gdl.md).

## 4. Laudo, template e saída

- Template embarcado em `src/main/templates/integrados/<natureza>/`, registrado em `catalogo.ts`; versão publicada é imutável. Ver [Templates integrados](../templates_integrados.md).
- Reutilizar figuras, tabelas e regras de impressão compartilhadas.

### Placeholders

Contrato em [Registro central](../../05%20placeholder/registro_central.md).

1. catálogo em `src/shared/catalogos/<natureza>-placeholders.catalogo.ts`, incluído em `shared/placeholders/registro.ts`;
2. `ResolvedorNatureza` em `shared/placeholders/resolvedores/`, registrado em `naturezas.ts`; regra comum a mais de uma natureza fica no núcleo;
3. categoria em `CATEGORIAS_PLACEHOLDERS_EXAME` e migration que chame `garantirCategoriasAncora()`;
4. fixture da natureza em `src/__tests__/fixtures/placeholders/reps.ts` e golden revisado.
- Seguir o [Padrão de elaboração](padrao_elaboracao.md) e as decisões abaixo.

### Menu de contexto

Declarar a `MenuSection[]` em `EXAM_MENU_REGISTRY` seguindo o [padrão do menu de exame](../menu_contexto.md#padrão-do-menu-de-exame):

1. seções por assunto, com ícone e sem cor, reunindo tabela, totais e textos do mesmo material;
2. itens em grupo `plano`, rotulados com número e tipo (registrar o prefixo em `listarItensGrupo()`);
3. placeholders de lacre de entrada e de saída por item, ocultando o de saída onde a regra do exame não o prevê;
4. resumo dos lacres de saída, se houver, como seção `direta`.

### Decisões do editor

1. Identificar se o recurso é conteúdo derivado da REP, personalização local, controle transitório ou ferramenta de consulta. Consultar o contrato existente antes de criar outra implementação.
2. Para conteúdo protegido atendido pela superfície comum, estender capacidades no adaptador e alinhar seleção e proteção na política; conservar confirmação, preparação e limpeza compartilhadas.
3. Conferir juntos montagem, edição, undo/redo, comparação, salvamento/reabertura, busca, prévia e exportação. Novos atributos semânticos precisam sobreviver à limpeza; novos controles visuais precisam ser removidos por ela.
4. Para ferramentas, definir o vínculo com a sessão, o alvo de aplicação e os efeitos em foco e atalhos. Reutilização não justifica expor recurso em exame incompatível.

## 5. Tema e apresentação

Usar os wrappers de `components/ui/`, Tailwind e os tokens de `globals.css`, conferindo os temas claro e escuro. Não criar identidade visual por exame. O tema não altera o documento impresso.

## 6. Fechamento antes do PR

- Testes mínimos: normalizador GDL e adaptador (respostas simuladas), serialização e restauração com JSON legado ou inválido, resolução e golden de placeholders e template integrado.
- Conferência visual no Electron e no PDF.
- `/spec`: atualizar a spec do domínio e esta referência quando o procedimento mudar. Justificar exceções ao padrão.
