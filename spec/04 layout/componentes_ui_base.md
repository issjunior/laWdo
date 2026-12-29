# Componentes base de UI

## Escopo e regra de uso

Na área de edição de Laudos, consulte também o [Padrão de elaboração](../03%20laudo/padrao/padrao_elaboracao.md), que reúne os contratos de conteúdo, ferramentas e preservação da sessão.

`src/renderer/components/ui/` concentra wrappers compartilhados do design system local. Eles encapsulam primitivas Radix, shadcn e bibliotecas de layout, padronizam classes com `cn`/`cva` e evitam importações diretas quando já existe equivalente local. Estilos são compostos com Tailwind e tokens de `globals.css`; não há CSS avulso por componente.

## Grupos atuais

- Ações e status: `button.tsx`, `badge.tsx`.
- Mensagens: `alert.tsx`, `alerta-andamento.tsx`, `mensagem-curta.tsx`, `falha-area.tsx` e `alert-dialog.tsx` (ver [Mensagens, avisos e erros](#mensagens-avisos-e-erros)).
- Containers e dados: `card.tsx`, `table.tsx`.
- Entrada: `select.tsx`, `textarea.tsx`, `radio-group.tsx` (sobre Radix) e `opcao-cartao.tsx`, cartão inteiro como item de um `RadioGroup`, sem botões dentro.
- Ajuda contextual: `ajuda-tooltip.tsx`, botão com nome acessível que abre um tooltip.
- Sobreposições e menus: `dialog.tsx`, `sheet.tsx`, `dropdown-menu.tsx`, `context-menu.tsx`.
- Conversa: `message-scroller.tsx`, histórico que preserva a posição de leitura, sobre `@shadcn/react`.
- Identidade: `marca-dagua.tsx`, logo ao fundo do conteúdo (Dashboard e Assistente IA).
- Navegação: `sidebar.tsx`.
- Layout redimensionável: `resizable.tsx`, wrapper de `react-resizable-panels`.

`sheet.tsx` permanece disponível para fluxos em sobreposição, mas o Assistente IA do editor não usa Sheet, portal, overlay ou posicionamento fixo. O dock atual é composto por `PainelLateralRedimensionavel.tsx` sobre `resizable.tsx`, reserva espaço real e mantém o editor montado.

## Mensagens, avisos e erros

| Tipo | Quando usar | Componente |
|---|---|---|
| Informação | Situação normal, sem ação necessária | `Alert` padrão, neutro |
| Sucesso | Resultado positivo que precisa permanecer na tela | `Alert variant="sucesso"`, verde |
| Aviso | O usuário precisa agir ou conferir algo antes de prosseguir, ou só parte da operação deu certo | `Alert variant="atencao"`, amarelo |
| Erro | A operação falhou, ou a ação é irreversível | `Alert variant="destructive"`, vermelho |
| Andamento | Leitura ou teste em curso | `AlertaAndamento` ou, com cancelamento próprio, `Alert variant="andamento"`, azul |
| Texto curto | Uma linha junto ao campo ou item a que se refere | `MensagemCurta`, sem caixa, na cor da categoria |
| Falha de área | A falha ocupa o lugar do conteúdo | `FalhaArea`, ícone vermelho e texto centralizados |
| Confirmação rápida | Resultado de uma ação, sem leitura demorada | `toast` do `sonner` (`success`, `error`, `warning`, `info`) |
| Decisão | Não é possível continuar sem resposta | `AlertDialog` |

- A cor e o ícone vêm da variante. Não escreva classes de cor nem inclua ícone em um `Alert` com variante; `className` fica para espaçamento e disposição. Somente a informação aceita ícone próprio, opcional.
- Nenhuma mensagem prende a tela por tempo indefinido. `AlertaAndamento` exige `aoTentarNovamente` e, após `LIMITE_ANDAMENTO_MS` (15 segundos), vira aviso amarelo com **Tentar novamente**; a resposta atrasada da tentativa anterior deve ser descartada por quem carrega. `FalhaArea` exige `acao`, com nova tentativa ou outra saída. Diálogo que acompanha uma operação oferece cancelamento; a exceção é a instalação de atualização.
- `MensagemCurta` usa tons próprios para texto pequeno, com `!` no tema escuro para vencer `.dark p` de `globals.css`. Não use `text-destructive` para mensagem.
- O texto diz o que houve e como prosseguir, sem termo técnico. Quando houver solução na interface, o alerta traz o botão que leva a ela.
- `toast` desaparece: o que o usuário precisa ler com calma ou resolver depois fica também em um `Alert` na tela.
- Informação, aviso e erro usam `role="alert"`, padrão do `Alert`; sucesso e andamento usam `role="status"`. Informação que muda sozinha recebe `role="status"` explícito. `MensagemCurta` não tem papel próprio: informe-o quando o texto surgir por ação do usuário.
- Selos de status, contadores e destaques de campo não são mensagens e seguem o próprio componente.

No GDL, credenciais, certificado, listagem desativada e falha da lista são avisos. Acesso fora da rede institucional é informação.

`src/__tests__/components/ui/mensagens.test.tsx` cobre papel, cor e ícone das variantes, a saída da falha de área e o limite do andamento.

### Posição da mensagem

A mensagem aparece junto da ação que a gerou, sem cobrir o botão usado nem empurrá-lo para fora da vista.

- **Página com botões no fim:** `Alert` na mesma linha dos botões, à esquerda deles. Vale para Cabeçalho e fechamento, Perfil e formulário da REP.
- **Botões dentro de um card:** o `Alert` fica no mesmo card, abaixo dos botões, sem deslocá-los. Vale para Margens.
- **Janela aberta:** a falha aparece dentro dela, e a janela continua aberta. Ao reabrir, a mensagem anterior não reaparece. Vale para excluir REP ou laudo e criar laudo.
- **Ação em linha de lista:** `toast.error` além do `Alert` no topo da lista, que pode estar fora da vista.
- **Campo obrigatório vazio:** o foco vai ao primeiro campo pendente, com `MensagemCurta` abaixo dele, como em Novo Template.
- **Botão no início de um card:** o `Alert` abre o conteúdo do card, como ao habilitar a Homologação na página API GDL.
- **`toast`:** aparece no canto inferior direito e cobre botões nessa posição. Não o use para o resultado de um botão no fim da página.

Em Margens e Cabeçalho, a confirmação some quando o conteúdo é editado. Falha de carregamento da página fica separada da falha ao salvar.

Cobrem a posição, em `src/__tests__/renderer/`: `margens-page`, `templates-validacao`, `reps-mensagens`, `perfil-page`, `gdl-config-page` e `laudos-exclusao` (`.component.test.tsx`); e `src/__tests__/pages/cabecalho-page.test.tsx`.

## Painéis, rolagem e sidebar

O layout do laudo mantém um trilho direito permanente e mostra um único dock integrado por vez. IA usa largura de 360 a 640 px e Ilustrações de 320 a 720 px. `use-largura-painel-persistida.ts` normaliza e persiste a largura em pixels somente após interação; aberto/recolhido não é persistido.

O trilho também oferece **Identificação de projéteis** quando a página fornece `onAbrirProjeteis`, somente para laudos da família B. O botão tem ícone, tooltip e nome acessível e abre um modal independente dos docks, sem substituir o editor ou mudar o painel ativo. A consulta persiste em memória durante a sessão do mesmo laudo. A geometria específica abaixo da barra de título e o ciclo desse modal pertencem à feature, descrita em [Identificação de projéteis](../16%20ferramentas/identificacao_projeteis.md); o wrapper global `dialog.tsx` conserva seu posicionamento padrão.

Para exames de trânsito habilitados e laudo em andamento, o trilho oferece **Croqui de acidente**, que abre um modal próprio. O menu **Ferramentas** reúne **Projéteis** e **Croqui**, ambos marcados como beta.

O conteúdo do laudo usa a rolagem da página. Cada dock e o trilho ficam `sticky` no topo do conteúdo, mas a altura do painel é recalculada pelo espaço realmente visível abaixo da sua posição, em vez de usar uma altura fixa da viewport. Cabeçalhos, controles e avisos ficam fora da rolagem; somente coleções internas, como a fila de ilustrações e as mensagens da IA, rolam com `overscroll` contido. Isso impede que a expansão do editor limite a viewport do dock, sem criar uma segunda rolagem para o documento.

O editor nunca recebe menos de 560 px. Quando um dock aberto não cabe junto ao editor e ao trilho, `PainelLateralRedimensionavel` calcula `560 + largura mínima do painel + 56` e pede ao controlador que o recolha via `ResizeObserver`. Esse recolhimento é uma proteção responsiva local: não altera a largura persistida, não desmonta o editor e o dock pode ser aberto novamente quando houver espaço.

A sidebar esquerda suporta recolhimento temporário enquanto o dock está expandido. Esse estado não altera o cookie da preferência normal; uma expansão manual prevalece durante a abertura atual e uma nova abertura do dock pode aplicar novamente o recolhimento temporário.

## Decisão de extensão

Features devem reutilizar wrappers existentes para botões, diálogos, menus, selects, sidebar e painéis redimensionáveis. Uma abstração nova só se justifica quando reduz duplicação real ou estabiliza um comportamento compartilhado; diferenças exclusivas de uma feature permanecem no componente da própria feature. Alterações no dock devem preservar, em conjunto, limites, persistência por interação, montagem estável do editor, rolagem externa do documento e recolhimento sob largura insuficiente.

Testes de layout cobrem limites, persistência de largura, trilho, montagem estável do editor e interação temporária com a sidebar; `painel-lateral-redimensionavel.component.test.tsx` cobre a estrutura sticky e o limiar mínimo.

## Controle de colunas da tabela compartilhada

`src/renderer/components/data-table/data-table.tsx` mantém filtro e controle de colunas no cabeçalho por padrão. Com `destinoControleColunas`, envia o controle por portal ao elemento fornecido pela página, preservando o estado da mesma tabela; quando a busca está oculta, não monta uma barra vazia. O Dashboard do GDL usa esse posicionamento para manter o controle de colunas ao lado de Atualizar.

## Preferências e rolagem das tabelas

Com `chavePreferencias`, a DataTable persiste ordenação e visibilidade em `localStorage`, no formato `{ ordenacao, visibilidade }`. A leitura inicial valida JSON com Zod, limita a ordenação à quantidade de colunas e descarta IDs inexistentes e tentativas de ocultar colunas com `enableHiding: false`. Se todas as entradas de uma ordenação salva não vazia forem desconhecidas, usa `defaultSorting`. Storage inválido ou indisponível mantém padrões; falha de gravação não impede a sessão. A leitura ocorre na montagem: mudar a chave não recarrega preferências automaticamente. Sem chave, o estado fica apenas em memória.

`densidade="compacta"` reduz altura/espaçamento; `preencherAltura` distribui o espaço restante em flex, mantém controles e paginação fora da rolagem e fixa o cabeçalho. `fixarPrimeiraColuna` mantém a primeira coluna física visível na rolagem horizontal e impõe largura mínima; com pinning habilitado, essa primeira coluna é a de pinning. `Table.containerClassName` dimensiona o contêiner rolável. A cadeia de layout em `App.tsx` usa `min-w-0` para permitir encolhimento; a paginação aceita quebra de linha.

O menu oferece Ocultar somente quando `column.getCanHide()` permite. O Dashboard GDL usa `dashboard_gdl_disposicao`, designação decrescente como ordem inicial e Nº REP não ocultável. A preferência é local à instalação, sem chave por usuário. Testes de tabela/cabeçalho e `gdl-minhas-reps-dashboard.test.tsx` verificam operações e recuperação da disposição.

## Classes dinâmicas e controles compactos

As combinações montadas em execução por categorias, peças e placeholders são declaradas por `@source inline` em `src/renderer/styles/globals.css`. A cobertura atual inclui fundos 100/500 e dark 900/30, textos 600/700 e dark 300/400 e bordas 200 nas famílias de cores declaradas. `tailwind.config.js` não mantém safelist. Ao acrescentar uma combinação dinâmica, atualizar a declaração CSS correspondente; não presumir geração de toda tonalidade ou variante.

`DataTableColumnHeader` aceita `quebrarTitulo` para quebra do rótulo alinhada à esquerda; o padrão continua em uma linha. O slider compartilhado encaminha aria-label e aria-labelledby ao Thumb, mantendo identificação acessível em controles como Proximidade na ferramenta de projéteis. A prop opcional `centrado` serve a faixas com zero no meio, como brilho e contraste: marca o centro da trilha no lugar do preenchimento a partir da esquerda.

## Primeiro acesso, versões e navegação

`FirstUserSetupForm.tsx` usa card de até `max-w-3xl`, cabeçalho com logo e título Primeiro acesso, e seções Dados de cadastro e Senha de acesso com campos responsivos. A orientação de restauração permanece: criar a conta local e entrar no laWdo. Persistência do último usuário e login automático estão em `spec/15 seguranca/seguranca_electron.md`.

O diálogo do Header dá destaque à versão atual, disponível e que será instalada, com algarismos tabulares; o fluxo de instalação continua descrito em `spec/12 atualizacao/fluxo_atualizacao.md`. Na sidebar, a identificação Beta pertence ao item Projéteis, sem classificar todo o grupo Ferramentas como beta.

## Indicador da conexão GDL

`Header.tsx` monta `IndicadorConexaoGdl.tsx` antes do seletor de tema. O botão GDL tem largura fixa, nome acessível, foco visível e no-drag da barra de título. Header, Dashboard e API GDL consomem o único `ConexaoGdlProvider` da sessão autenticada. Não duplicar regra visual: `apresentarConexaoGdl()`, em `src/shared/gdl/conexao.ts`, define mensagem, orientação e aparência.

Cinza indica ausência de evidência; azul confirma somente alcance de rede; verde exige recuperação autenticada concluída. Âmbar sinaliza cadastro/rejeição ou falha de dados, e vermelho indica indisponibilidade de rede/timeout conforme a precedência compartilhada. Não há expiração visual automática em 120 segundos, e validação antiga de credenciais não torna o ícone verde sozinha.

O popover apresenta resumo, orientação e último teste de rede com horário/duração; explica que o teste não valida credenciais nem recuperação de dados. **Testar Conexão** fica desabilitado durante a checagem. **Configurar GDL** fecha o popover e navega para `/gdl-config`. Só Homologação mostra badge Ambiente de testes. Usa wrappers locais, Tailwind e temas claro/escuro, sem bloquear consultas nem emitir alertas automáticos. Ciclo, contrato e guardas ficam em [API GDL](../08%20gdl/api_gdl.md#estado-compartilhado-da-conexão).

Com certificado de Produção pendente, `ConexaoGdlProvider` monta `CertificadoGdlDialog.tsx`, um `AlertDialog` que abre sozinho em qualquer página, uma vez por certificado a cada sessão. Mostra emissor, validade e impressão digital do certificado novo e do conhecido, com as ações **Confirmar e reconectar** e **Agora não**, que recebe o foco inicial. Erro na confirmação aparece no próprio diálogo, que permanece aberto. Depois de adiado, **Conferir certificado** o reabre pelo popover e pelo alerta da lista de REPs. As regras estão em [API GDL](../08%20gdl/api_gdl.md#certificado-do-servidor-de-produção).

`conexao-gdl.test.tsx` cobre painel, ações e monitor compartilhado; `certificado-gdl.test.tsx` cobre o aviso do certificado; `header-atualizacao.component.test.tsx` mantém o header sob provider e API simulada.

## Largura das páginas

O layout geral aplica margem interna de 24 px e limita o conteúdo a 1600 px (`App.tsx`). O padrão das páginas é o contêiner `container mx-auto space-y-6 p-4 md:p-6`, inclusive em Modelos de IA e Imagens, com título `text-2xl md:text-3xl font-bold`: até 1399 px de janela ocupa a área disponível e, a partir de 1400 px, trava em 1400 px. Backup, Logs e Proxy da rede não usam o contêiner e seguem o limite do layout.

## Preferências visuais de imagens

O menu de configurações inclui **Imagens**, rota /imagens. A página tem um cartão para cada preferência (figura do laudo/PDF, prévia do editor e qualidade enviada para IA), com selo de alcance, ajuda em tooltip, opções em `OpcaoCartao` da maior resolução para a menor, selo **Padrão**, avisos, botão de salvar e mensagem próprios. Cada cartão lê, falha, oferece **Tentar novamente** e salva por si (`components/imagens/BlocoPreferenciaImagem.tsx` e `usePreferenciaImagem.ts`). Falha de leitura bloqueia o respectivo salvamento; valor salvo inválido mostra aviso e pode ser regravado a partir do padrão. **Alteração não salva** aparece junto do botão. Abaixo de 1280 px as opções ficam em duas colunas.

Ao lado das opções, `ComparacaoTamanhos.tsx` desenha em SVG os limites sobrepostos, com destaque da seleção; abaixo de 1024 px fica sob as opções. Original na IA usa contorno tracejado de tamanho variável. O desenho não estima qualidade ou MB. O controle de qualidade não aparece em Modelos de IA. Formatos, valores e consumidores estão em spec/03 laudo/fluxo_ilustracao.md e spec/06 ia/painel_assistente_ia.md.

O indicador GDL segue o resumo compartilhado descrito acima; somente o ambiente de testes tem badge próprio, sem executar operação de negócio.

## Paginação fixa e seletores do documento

`DataTable` aceita `tamanhoPaginaFixo`, inicializa a paginação com esse tamanho e oculta Itens/pág; sem a prop conserva o seletor habitual. `chaveReinicioPagina` leva à primeira página quando o valor externo muda. O Dashboard GDL usa essas props para 20 itens e busca por número, sem alterar o contrato das outras tabelas.

Os seletores das tabelas de laudo usam `SeletorTabelaLaudo` como combobox pesquisável externo ao iframe, com entrada sobre a âncora, lista navegável por setas, Enter e Esc. A apresentação atual é comum a opções de coleta, projétil e estojo; a aplicação e validação ficam nas regras do campo. Fonte, persistência e compatibilidade estão em [B-601](../03%20laudo/b601.md#contrato-dos-quadros-versionados).
