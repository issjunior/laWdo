# Página Laudos: prevenção de erros, desempenho e modularização

A página Laudos ([LaudosPage.tsx](../../src/renderer/pages/LaudosPage.tsx), 4.400 linhas) reúne a lista e o editor. Este plano corrige falhas encontradas na inspeção, protege as imagens na exclusão, reduz trabalho desnecessário durante a digitação e extrai só o que facilita a manutenção. A entrega 1 está implementada; as demais dependem de autorização.

**Andamento**

- [x] Página inspecionada e plano escrito
- [x] Plano revisado: ordem por entregas, integridade em primeiro lugar e itens 1.6, 1.7, 1.9, 2.4 e 3.1 corrigidos
- [x] Entrega 1: integridade (1.11, 1.7 no main e 1.12)
- [ ] Entrega 1: validar no Electron (item 8 da [validação](#validação))
- [x] Entrega 1: testes de regressão e `/spec`, com escopo aprovado pelo usuário
- [ ] Entrega 2: correções isoladas
- [ ] Entrega 3: PDF e saída
- [ ] Entrega 4: lista
- [ ] Entrega 5: editor
- [ ] Entrega 6: Ilustrações
- [ ] Demais entregas: testes de regressão e `/spec`, com escopo aprovado pelo usuário

**Base da inspeção**

| Tema | Situação |
|---|---|
| Código de referência | Commit `ce9b529`. As linhas citadas valem para ele; localizar pelo nome do símbolo se o arquivo tiver mudado |
| Falhas do grupo 1 | Confirmadas por leitura do código, não reproduzidas no Electron |
| Abertura antes dos placeholders (1.6) | Possível pela leitura do código; reproduzir antes de corrigir |
| Retorno à primeira página (2.4) | Reproduzido em memória com o `@tanstack/react-table` 9.2.4 instalado, fora do `DataTable` |
| Decodificação do PDF (2.3) | Medida em Node, fora do aplicativo |
| Demais ganhos do grupo 2 | Não medidos |
| Estado inicial | 30 testes de quatro arquivos ligados à página passaram; ESLint sem avisos no arquivo |

## Entrega 1: situação

| Tema | Situação |
|---|---|
| Implementação | Senha em [confirmacao-senha.service.ts](../../src/main/services/confirmacao-senha.service.ts), usada por `laudo:delete`, `rep:delete` e pelos canais de usuário; arquivos em `removerArquivosDosLaudos`, chamado depois da transação |
| Comandos | `npm test`, `type-check` e `lint` passaram |
| Critérios de aceite | Cobertos por teste: falha no banco e na pasta, senha ausente, errada e correta, espera, sessão ausente, mudança de status durante a exclusão, status repetido e diálogo **Excluir REP** |
| Testes ajustados | `espera-senha` (a senha vai em `laudo.delete`) e `rep-b602-persistencia` (`deletarPorRepId` devolve ids) |
| `test:regressao-laudo` | Corrigido: rodava a suíte inteira e testes do renderer sem DOM. Roda só os 36 arquivos da lista, cada um no seu ambiente |
| Testes de regressão | [exclusao-laudo-rep.integration](../../src/__tests__/main/exclusao-laudo-rep.integration.test.ts) no main; pedido de senha em `reps-mensagens` e `laudos-exclusao` |
| Specs | [Segurança Electron](../15%20seguranca/seguranca_electron.md) e [ciclo de vida do laudo](../03%20laudo/laudo_ciclo_vida.md) |
| Falta | Validação no Electron |

## Regras de execução

- O número do item indica o objetivo (1 prevenção de erros, 2 desempenho, 3 modularização), não a ordem. A ordem é a das [entregas](#ordem-das-entregas).
- Cada entrega é validada separadamente. Dentro dela, um item por vez, na sequência da tabela.
- **Antes de cada item do grupo 1**, reproduzir a falha no Electron quando for viável. Se não ocorrer como descrito, registrar aqui e reavaliar o item em vez de corrigir às cegas.
- Não alterar o ciclo de vida do editor, a sessão nem a ordem de inicialização. Consultar [Falsa pendência](../problemas%20diversos/aviso_salvar_sem_edicao.md) antes dos itens 1.3, 1.5, 1.6, 1.9, 2.1 e 2.2 e de todo o grupo 3.
- Mudança de comportamento e extração não vão juntas. Nos itens 3.1 e 3.4, a parte A muda o comportamento dentro da página e é validada; só então a parte B move o código. O item 3.6 é remoção, sem extração.
- Mensagens seguem o padrão de [Mensagens, avisos e erros](../04%20layout/componentes_ui_base.md#mensagens-avisos-e-erros).
- Logs sem conteúdo do laudo, dados da REP, caminhos ou segredos.
- Dados recebidos por IPC são validados antes do uso, como já faz `carregarLaudos` (966).
- Testes novos e specs ficam para antes do PR, com uma exceção pedida pelo usuário: os [testes de caracterização](#testes-antes-de-extrair) dos itens 3.1 e 3.2 são criados antes da extração. Teste existente que falhar é investigado, não ajustado para passar.
- Commit e PR somente a pedido do usuário.

**Relação com os outros planos:** o da [conclusão](conclusao_laudos.md) também altera `handleUpdateStatus`, a montagem da saída e os editores por seção. Não executar os dois ao mesmo tempo. Se a conclusão vier antes, refazer o levantamento das linhas dos itens 1.7, 3.1 e 3.5.

## Ordem das entregas

A integridade vem primeiro, conforme a prioridade dos [atributos de qualidade](../../PRD.md#51-atributos-de-qualidade). As demais entregas agrupam os itens que alteram o mesmo trecho, para não revalidar várias vezes `handlePreview`, `handleListaPreview` e `handleExportar`.

| Entrega | Itens, em ordem |
|---|---|
| 1. Integridade | 1.11, 1.7 (parte do main), 1.12 |
| 2. Correções isoladas | 1.2, 1.4, 1.10 |
| 3. PDF e saída | 1.1, 1.8, 2.3, 3.1 A, caracterização da saída, 3.1 B, 3.4 A, 3.4 B |
| 4. Lista | 1.7 (parte da interface), 2.4, 3.3 |
| 5. Editor | medição inicial, 1.5, 1.6, 1.9, 2.1, 2.2, medição final, caracterização do Documento único, 3.2, 3.5 |
| 6. Ilustrações | 1.3, 3.6 |

As entregas 1, 2 e 6 não dependem das outras. Na entrega 4, 3.3 depende de 1.7 e 2.4. Na entrega 5, 1.6 depende de 1.5.

## Grupo 1: prevenção de erros

| Item | Falha | Impacto |
|---|---|---|
| 1.1 | "Tentar novamente" do PDF usa dados antigos | A falha se repete mesmo depois de corrigida |
| 1.2 | Alerta do PDF passa do editor para a lista e vice-versa | Botão sem efeito ou sobre outro laudo |
| 1.3 | Sair pelo menu lateral não encerra a sessão de imagens nem a janela de Ilustrações | Janela presa ao laudo anterior |
| 1.4 | Aviso "Exportando laudo..." fica preso | Parece que a exportação continua |
| 1.5 | Laudo abre sem os dados da REP e sem avisar | Placeholders sem valor, sem explicação |
| 1.6 | Falhas de placeholders e do LibreOffice são silenciosas, e o laudo pode abrir antes dos placeholders | Menu vazio, "Verificando" permanente ou placeholder personalizado sem valor |
| 1.7 | Concluir, entregar, reabrir e excluir aceitam clique duplo, e o main aceita repetir o status | Erro após o sucesso ou data regravada |
| 1.8 | Falha inesperada do PDF perde a causa | Diagnóstico impossível |
| 1.9 | Apagar a última figura no modo Por seções não desloca os índices | A seção errada aparece aberta |
| 1.10 | Coluna "Envolvido" sempre mostra "-" | Coluna sem função |
| 1.11 | Excluir laudo ou REP apaga as imagens antes de o banco confirmar | Laudo sem as imagens se a gravação falhar |
| 1.12 | Só a interface exige senha para excluir laudo concluído ou entregue, e excluir a REP não exige | A proteção pode ser contornada por outra chamada IPC ou pela exclusão da REP |

### 1.1 Nova tentativa do PDF com dados atuais

**Problema.** `erroPdf` (408) guarda `repetir`, uma função da renderização que falhou. Ela conserva `editando.apresentacao_json`, `editorMode` e `secoes` daquele momento. Quando o usuário corrige o cabeçalho em `ApresentacaoLaudoDialog` (`onSalvo`, 3979) e tenta de novo, vai a apresentação antiga.

**Passos**

1. Declarar o tipo e trocar o estado:

   ```ts
   type AcaoPdf =
     | { tipo: 'previa-editor' }
     | { tipo: 'exportar-pdf' }
     | { tipo: 'previa-lista'; laudo: LaudoItem };

   const [erroPdf, setErroPdf] = useState<{ mensagem: string; acao: AcaoPdf } | null>(null);
   ```

2. `mostrarFalhaPdf` (414) recebe `acao: AcaoPdf` no lugar de `repetir`.
3. Atualizar as seis chamadas: 2320 e 2323 (`previa-editor`), 2379 e 2383 (`previa-lista`), 2483 e 2527 (`exportar-pdf`).
4. Criar `repetirAcaoPdf`, função comum do componente, sem `useCallback`, declarada depois dos três handlers. Ela lê `erroPdf.acao` e chama `handlePreview()`, `handleListaPreview(acao.laudo)` ou `handleExportar('pdf')`.
5. Usar `repetirAcaoPdf` nos dois alertas (3605 e 4167).

**Cuidados.** Desabilitar o botão enquanto `carregandoPreview`, `exportando` ou `listaPreviewLoading` for verdadeiro.

**Aceite.** Com cabeçalho inválido no laudo, a prévia falha; após corrigir pelo diálogo, **Tentar novamente** gera o PDF sem reabrir o laudo. O mesmo vale depois de trocar o modo do editor.

### 1.2 Alerta do PDF restrito à tela em que ocorreu

**Problema.** `handleEditar` (2658) e `finalizarVolta` (2946) limpam `error`, mas não `erroPdf`.

**Passos.** Chamar `setErroPdf(null)` nos dois pontos, junto de `setError(null)`.

**Aceite.** Falha na prévia da lista some ao abrir um laudo; falha no editor some ao voltar.

### 1.3 Encerramento ao sair por qualquer caminho

**Problema.** `ilustracoes.encerrarSessao` (2914) e `closePanel` (2931) só são chamados em `finalizarVolta`, isto é, pelo botão Voltar. Pelo menu lateral, a página é desmontada sem eles. A janela destacada continua aberta e, em outro laudo, `ilustracoes:open-panel` ([ilustracoes.handlers.ts](../../src/main/ipc/handlers/ilustracoes.handlers.ts)) apenas a foca. Como ela é do laudo anterior, suas operações são recusadas com "A sessão do laudo foi encerrada.".

**Passos**

1. Criar um efeito que dependa só do id, no modelo da limpeza de [useAssistenteIaLaudo.ts](../../src/renderer/features/ia/useAssistenteIaLaudo.ts) (1293):

   ```ts
   const laudoAbertoId = editando?.id;
   useEffect(() => {
     if (!laudoAbertoId) return;
     return () => {
       window.ipcAPI.ilustracoes.closePanel();
       void window.ipcAPI.ilustracoes.encerrarSessao(laudoAbertoId).then(resultado => {
         if (!resultado.success) toast.error(resultado.error || 'Não foi possível limpar as imagens temporárias.');
       }).catch((erro: unknown) => {
         window.ipcAPI.logWarning('laudo', `Falha ao encerrar a sessão de imagens: ${obterMensagemErro(erro, 'erro inesperado')}`);
       });
     };
   }, [laudoAbertoId]);
   ```

2. Retirar de `finalizarVolta` as duas chamadas equivalentes e incluir `setPanelPoppedOut(false)`.
3. Como segunda proteção, em `ilustracoes:open-panel`: validar sessão e `laudoId` antes de olhar a janela existente e guardar o laudo dela. Mesmo laudo: focar, como hoje. Laudo diferente: fechar a janela e criar outra.

**Cuidados**

- `closePanel` sem janela aberta não tem efeito.
- No passo 3, o evento `closed` da janela antiga zera `panelWindow` e envia `ilustracoes:panel-closed`. Só fazer isso se ela ainda for a janela atual; caso contrário, a referência da nova se perde e a página a considera fechada.
- Reabrir o mesmo laudo com `handleEditar(editando, true)` não muda o id e não deve disparar a limpeza.
- Em desenvolvimento, o StrictMode monta duas vezes, mas `editando` ainda é nulo.
- Ao escolher **Salvar** na confirmação de saída, o salvamento precisa terminar antes da desmontagem. Conferir com imagem recém-inserida.
- Alguns testes simulam `ipcAPI` sem `ilustracoes`. Completar a simulação; não usar `?.` no código para acomodar o teste.

**Aceite.** Com a janela destacada, sair pelo menu lateral a fecha; ao abrir outro laudo e destacar de novo, inserir e remover figura funciona. Imagem salva antes da saída continua no laudo.

### 1.4 Aviso de exportação encerrado quando a REP falha

**Problema.** Em `handleExportar`, `toast.loading` é criado em 2414. Se a REP não carrega (2417), a função retorna sem encerrar o aviso.

**Passos.** Antes do retorno, manter `setError` e chamar `toast.error('Erro ao carregar dados da REP para exportação', { id: toastId })`.

**Aceite.** Com `rep.findById` falhando, o aviso vira erro e nenhum "Exportando..." permanece, em PDF, DOCX e ODT.

### 1.5 Aviso quando os dados da REP não carregam

**Problema.** Em `handleEditar`, o `catch` de 2640 zera o mapa de placeholders e os campos do exame sem informar.

**Passos**

1. Criar `const [falhaDadosRep, setFalhaDadosRep] = useState(false)`.
2. No `catch`, manter o comportamento atual e marcar uma variável local `repIndisponivel`. Aplicar `setFalhaDadosRep(repIndisponivel)` junto de `setEditando`, para que uma abertura cancelada não altere a tela.
3. `recarregarDadosRep` (2575) passa a receber a mensagem de falha e a devolver `Promise<boolean>`. A mensagem atual, "A REP foi atualizada, mas...", continua sendo o padrão de `onDadosRepAtualizados`. No sucesso, limpar `falhaDadosRep`.
4. No editor, abaixo dos alertas existentes, exibir `Alert variant="atencao"`: "Os dados da REP não foram carregados. Os campos preenchidos automaticamente podem aparecer sem valor." Botão **Tentar novamente**, com indicador durante a consulta e mensagem própria se falhar de novo.
5. Limpar o estado em `finalizarVolta`.
6. Em `montarMapaDaRep` (2536), registrar com `logWarning` a falha ao buscar o solicitante, hoje ignorada.

**Cuidados.** A nova tentativa não reabre o laudo nem altera seções; o rascunho em edição é preservado. Verificar se atualizar o mapa redesenha os placeholders dos editores já abertos, como ocorre após atualizar a REP.

**Aceite.** Com a REP indisponível, o laudo abre com o alerta; ao restabelecer, **Tentar novamente** preenche os valores, o alerta some e não surge alteração pendente.

### 1.6 Falhas na carga inicial

**Problema**

- `carregarPlaceholders` (955) ignora `success: false` e não trata exceção. `verificarLibreOffice` (989) não tem `catch`, e a interface permanece em "Verificando LibreOffice".
- O laudo pode ser aberto antes de os placeholders chegarem. O efeito de `abrirLaudoId` (2662), usado pelo Google Drive, espera só a lista de laudos. Nesse caso, `handleEditar` monta o mapa e converte os textos com a lista vazia, e os personalizados ficam sem valor.

**Passos**

1. LibreOffice: em caso de exceção, `setLibreOfficeDisponivel(false)` e `logWarning`.
2. Placeholders: buscar categorias e placeholders com `Promise.allSettled`. `Promise.all` não serve: a rejeição de uma consulta descartaria o resultado da outra. Validar cada resposta, aplicar a que teve êxito, registrar a falha com `logWarning` e marcar `falhaPlaceholders`.
3. `carregarPlaceholders` passa a devolver a lista obtida ou `null` e, em `finally`, marca `cargaPlaceholdersConcluida`, com êxito ou falha.
4. O efeito de `abrirLaudoId` e o botão de abrir o editor aguardam `cargaPlaceholdersConcluida`.
5. Exibir `Alert variant="atencao"` no editor e na lista: "Os placeholders não foram carregados. A inserção pelo menu e os documentos gerados podem ficar incompletos." Botão **Tentar novamente**, com indicador durante a consulta.
6. No editor, recarregar a lista não basta: `mapaPlaceholdersResolvidos` só é montado em `handleEditar` e `recarregarDadosRep`. `montarMapaDaRep` (2536) passa a receber a lista por parâmetro, com `placeholders` como padrão. Depois do êxito, a nova tentativa chama `recarregarDadosRep` com a lista recém-obtida, porque o estado da renderização atual ainda é o antigo.

**Cuidados**

- `placeholders` alimenta também a prévia e a exportação. O aviso não bloqueia essas ações.
- Textos de placeholder ainda não convertidos só são convertidos na abertura. Se a carga falhou antes de abrir, eles permanecem como texto até reabrir o laudo; não converter com o editor aberto.
- Depende do item 1.5, que altera `recarregarDadosRep`.

**Aceite.** Cada falha simulada produz seu estado próprio, e não há promise rejeitada sem tratamento no console. Com uma das duas consultas rejeitada, a outra é aplicada. Com o laudo aberto, **Tentar novamente** mostra o valor de um placeholder personalizado, sem gerar alteração pendente. Abrir pelo Google Drive com a consulta de placeholders atrasada mostra os personalizados.

### 1.7 Uma operação por laudo de cada vez

**Problema.** `handleUpdateStatus` (3242) verifica pendências antes de gravar, e o botão continua ativo. Duas chamadas simultâneas geram "O status do laudo foi alterado. Consulte novamente."; uma segunda chamada posterior, com o mesmo status, regrava a data de conclusão ou entrega e repete a auditoria. **Excluir Laudo** (4326) tem o mesmo risco. A trava da interface não basta: quem grava a data é o main.

**Parte do main (entrega 1)**

Em `laudo:updateStatus` ([laudo.handlers.ts](../../src/main/ipc/handlers/laudo.handlers.ts), 307), logo após ler `statusAnterior`:

```ts
if (novoStatus === statusAnterior) return { success: true, data: laudoAntes };
```

Nada é gravado, descartado, enfileirado ou auditado. A conferência de `vigente.status` dentro da transação permanece, para as chamadas simultâneas.

**Parte da interface (entrega 4)**

1. Criar `laudoEmOperacaoRef` (trava imediata) e `laudoEmOperacaoId` (estado para a interface).
2. Criar `executarOperacaoLaudo(laudoId, operacao)`: retorna se houver operação em curso; liga a trava e o estado; executa; libera em `finally`.
3. Envolver os pontos de entrada: `handleUpdateStatus`, `confirmarAtualizacaoStatus` e o botão **Excluir Laudo**. Não envolver `atualizarStatus`, chamado por dentro, para não travar a si mesmo.
4. No caminho com senha, `handleConfirmarExclusao` já tem `verificandoSenhaExclusao`, ligado durante toda a operação. Incluir a verificação da trava no início e manter `handleExcluir` sem ela.
5. Na linha da tabela, desabilitar editar/reabrir, mudar status e excluir quando `laudoEmOperacaoId !== null`, com `Loader2` no botão de status da linha em curso.
6. No diálogo de exclusão, desabilitar **Excluir Laudo** e **Cancelar** e impedir o fechamento durante a operação.
7. Incluir `aria-label` no botão de status (3408): `${statusBtn.label} laudo da REP ${laudo.rep_numero}` ("Concluir laudo da REP...").
8. Acrescentar `laudoEmOperacaoId` às dependências de `laudoColumns`.

**Cuidados.** Abrir o diálogo de pendências encerra a operação; a confirmação inicia outra. Aguardar `carregarLaudos()` dentro da operação, para que a linha só volte a aceitar clique com o status novo.

**Aceite.** Clique duplo em cada ação produz uma única chamada IPC e nenhuma mensagem de erro. Após falha, os botões voltam a funcionar. No main, repetir o status devolve sucesso e mantém `data_conclusao`, `data_entrega` e a quantidade de registros de auditoria.

### 1.8 Registro da causa das falhas de PDF

**Problema.** Nos `catch` de `handlePreview` (2322), `handleListaPreview` (2382) e `handleExportar` (2524), exceções que não são `ErroCabecalhoPdf` nem `ErroPreparacaoImagemPdf` viram `FALHA_PDF`. A mensagem original se perde, inclusive a de `conferirTabelasEditores(true)` (831), que orienta o usuário.

**Passos**

1. Criar uma função local `tratarExcecaoPdf(erro, acao, operacao)`, usada nos três pontos. Para erro previsto, manter o fluxo atual.
2. Para erro inesperado, chamar `window.ipcAPI.logError('laudo', ...)` com a operação e o nome do erro. Só incluir a mensagem depois de confirmar que ela não pode conter HTML nem dados do laudo.
3. Para a falha de conferência de tabelas, lançar um erro próprio e exibir sua mensagem pelo terceiro parâmetro de `mostrarFalhaPdf`.

**Aceite.** Uma exceção provocada na montagem aparece no log com a operação, sem conteúdo pericial; a falha de tabelas mostra a orientação original.

### 1.9 Estado das seções após remover ILUSTRAÇÕES

**Problema.** `secoesColapsadas` (356) e `secoesMontadas` (357) são indexados por posição, e cada inclusão ou remoção de seção exige deslocá-los. `garantirSecaoIlustracoes` (1095), a exclusão (1643) e seu Desfazer (1672) fazem isso. O `onChange` do modo Por seções (3842) e o Desfazer dele (3848) não fazem, e o salvamento também não quando descarta ILUSTRAÇÕES vazia (3037).

**Passos**

1. Indexar os dois estados pela identidade da seção, com `chaveSecao` ([identidade-secao.ts](../../src/renderer/lib/identidade-secao.ts)), já usada como chave do `Collapsible` (3791): `Record<string, boolean>` e `Set<string>`. Assim, a causa deixa de existir e nenhum ponto precisa deslocar índices.
2. Converter todos os usos: 778, 949, 1057, 1095, 1270, 1617, 1643, 1672, 2786, 3738, 3796, 3799 e 3831. A chave é calculada sobre a mesma lista a que o índice pertence; em `garantirSecaoIlustracoes`, sobre a lista já com a seção nova.
3. Retirar os cálculos de deslocamento de 1095, 1643 e 1672. Ao remover a seção, manter a entrada dela, para que Desfazer recupere o estado.
4. Atualizar também `secoesAtuaisRef.current` na remoção e no Desfazer do `onChange`, como fazem os outros pontos.
5. No Desfazer do `onChange`, não restaurar se a sessão ou o laudo mudou, nem se ILUSTRAÇÕES já foi recriada. Usar a mesma verificação e mensagem de 1650. Hoje, o aviso pode ser clicado depois de abrir outro laudo.

**Cuidados**

- Os editores continuam com `secao-${idx}` como id e chave. Ao remover uma seção intermediária, as seguintes mudam de id e remontam. Conferir que nenhuma perde o texto digitado nos últimos 400 ms, lendo os editores antes da remoção, como faz o Desfazer em 1655.
- Seção sem `id` usa uma chave formada por nível, seção superior, título e repetição. Os títulos não são editáveis neste modo e o salvamento não cria `id`, portanto a chave é estável. Conferir com um laudo legado, sem `id`.

**Aceite.** Com ILUSTRAÇÕES entre outras seções abertas, apagar a última figura mantém abertas as mesmas seções, com o texto intacto; Desfazer restaura seção, posição e estado. O mesmo vale ao salvar com ILUSTRAÇÕES vazia e em laudo legado.

### 1.10 Remoção da coluna "Envolvido"

**Problema.** `reps.nome_envolvido` foi removida na migration v23, e `findAllComRep` não devolve o campo.

**Passos.** Remover a coluna (3335), a entrada em `initialColumnVisibility` (4189) e o campo de `LaudoResumoLista` ([laudo.types.ts](../../src/shared/types/laudo.types.ts), 18). Não alterar a migration.

**Aceite.** A opção não aparece no seletor de colunas; `type-check` passa; não resta uso de `nome_envolvido` fora da migration.

### 1.11 Exclusão sem perda de imagens

**Problema.** Em [laudo.service.ts](../../src/main/services/laudo.service.ts), as imagens são apagadas antes de o banco confirmar a exclusão:

- `deletar` (376) remove a pasta do laudo e só depois executa os dois `DELETE`, sem transação. O status da REP é gravado em seguida pelo handler, também fora de transação.
- `deletarPorRepId` (359) roda dentro da transação de `rep:delete` ([rep.handlers.ts](../../src/main/ipc/handlers/rep.handlers.ts), 234). Se a transação falhar, o banco volta atrás, mas os arquivos não.

Nos dois casos, uma falha no banco deixa o laudo sem as imagens, sem recuperação.

**Passos**

1. Criar no serviço `removerArquivosDosLaudos(laudoIds: string[]): Promise<void>`, que apaga a pasta de cada laudo. A falha em uma pasta é registrada no log com o id do laudo, sem caminho, e não interrompe as demais nem a exclusão.
2. `deletar` e `deletarPorRepId` passam a cuidar só do banco. `deletarPorRepId` devolve os ids dos laudos excluídos.
3. Em `laudo:delete` (269), envolver em uma única `withTransaction` a exclusão do laudo e `repService.updateStatus(rep_id, 'Pendente')`. Se a REP não for atualizada, lançar erro, como em `laudo:updateStatus`.
4. Nos dois handlers, chamar `removerArquivosDosLaudos` somente depois da confirmação da transação, na mesma ordem em que `laudo:updateStatus` usa `descartarArquivosConcluidos`. A conversa da IA e a auditoria continuam depois.

**Cuidados**

- `withTransaction` reaproveita a transação em curso; não abrir outra conexão nem fazer operação de arquivo dentro dela.
- Uma pasta que não pôde ser apagada fica sem laudo correspondente. É preferível a perder imagens, e o registro no log permite localizar o caso.
- `rep-b602-persistencia.integration.test.ts` simula `deletarPorRepId` sem retorno. Completar a simulação, sem tornar o código tolerante a `undefined`.

**Aceite.** Com o `DELETE` ou a atualização da REP falhando, laudo, status da REP e arquivos permanecem, nas duas exclusões. Com a remoção da pasta falhando, a exclusão é concluída e a falha aparece no log. Sem falha, nada resta no banco nem na pasta.

### 1.12 Senha conferida no main

**Problema.** Antes da entrega 1, a senha para excluir laudo concluído ou entregue era conferida pela interface em uma chamada separada, `verifyPassword` (3194). `laudo:delete` não sabia se ela ocorrera e excluía de qualquer forma. `rep:delete` removia o laudo vinculado, mesmo concluído ou entregue, sem pedir senha.

**Decisão do usuário.** Exigir a senha também em `rep:delete` quando houver laudo concluído ou entregue.

**Reabrir** (3385) não muda neste item: continua sem senha, por ser reversível e auditado, embora permita excluir depois o laudo reaberto.

**Passos**

1. Mover `verificarSenhaDaConta` ([user.handlers.ts](../../src/main/ipc/handlers/user.handlers.ts), 17) para um serviço do main, usado pelos handlers de usuário, de laudo e de REP. O limite de tentativas continua único, em `tentativasSenhaService`.
2. `laudo:delete` recebe `senha` opcional, validada como texto. Se o status gravado for "Concluído" ou "Entregue", exigir a senha e conferi-la antes de qualquer alteração. A decisão usa o status do banco, não o informado pela interface.
3. Na recusa, devolver `success: false` com `senhaRecusada: true`, `error` e `esperaMs`, para a interface distinguir a senha errada das demais falhas.
4. Aplicar a mesma regra em `rep:delete` ([rep.handlers.ts](../../src/main/ipc/handlers/rep.handlers.ts), 234): identificar o usuário com `authSessaoService.exigir`, consultar o laudo vinculado e, se estiver concluído ou entregue, exigir a senha. A auditoria da exclusão passa a registrar esse usuário, hoje vazio.
5. Nos dois canais, conferir a senha antes da transação e reler o status dentro dela. Se o laudo passou a exigir senha nesse intervalo, recusar.
6. Atualizar preload e tipos dos dois canais. Em `handleConfirmarExclusao` (3181), enviar a senha em `laudo.delete` no lugar da chamada a `verifyPassword` e manter `iniciarEsperaSenha`.
7. No diálogo **Excluir REP** ([REPsPage.tsx](../../src/renderer/pages/REPsPage.tsx), 2016), exibir o campo de senha quando a REP estiver "Concluído" e tiver laudo vinculado ou quando o main devolver `senhaRecusada`. Usar `useEsperaSenha`, explicar que o laudo vinculado está concluído e desabilitar os botões durante a operação. Limpar a senha ao fechar.

**Cuidados**

- A senha não pode aparecer em log, auditoria nem diagnóstico de IPC. Hoje o diagnóstico registra só o tamanho dos parâmetros; conferir que continua assim. Uma senha errada conta uma única tentativa.
- O teste `espera-senha` simula `verifyPassword`; ajustar a simulação ao novo contrato, mantendo o que ele verifica. `conversa-ia-ciclo.integration` exclui uma REP pelo handler e pode precisar de sessão iniciada.
- Este item altera a página REPs e o canal dela, além de Laudos.

**Aceite.** Chamar `laudo:delete` ou `rep:delete` sem senha, ou com senha errada, quando houver laudo concluído ou entregue, não altera banco nem arquivos; com a senha correta, exclui. REP sem laudo e laudo em andamento continuam sem exigir senha. A exclusão da REP aparece na auditoria com o usuário. A espera entre tentativas vale como hoje.

## Grupo 2: desempenho

### Medição

Usar o [teste de carga do editor](../13%20diagnostico/testes_carga_editor.md), que repete a mesma massa e compara execuções. Vale para os itens 2.1 e 2.2.

1. **Antes de alterar o código**, executar os dois cenários e guardar cada `resultado.json`:

   ```powershell
   npm run test:carga -- --cenario digitacao
   ```

   ```powershell
   npm run test:carga -- --cenario figuras
   ```

2. Identificar as operações de maior p95. Se a sincronização feita a cada pausa de 400 ms (serializar, dividir e normalizar o documento) pesar mais que a renderização da página, registrar aqui e discutir um item próprio antes de seguir com 2.1.
3. Definir a meta com o usuário a partir desses números. O p95 de 100 ms citado na spec é referência observacional, não meta.
4. Depois de cada item, repetir o cenário com `--comparar` e o caminho do `resultado.json` anterior. Mesma máquina, sem `--trace` e sem outra sessão de diagnóstico aberta.
5. O teste fecha o painel de Ilustrações. Para 2.2 com o painel aberto, usar `npm run dev:diagnostico` com um laudo de ao menos 20 figuras.

Sem ganho mensurável, manter apenas o que também simplifica o código.

| Cenário | Medida | Antes | Meta | Depois |
|---|---|---|---|---|
| Digitação, Documento único | p95 da entrada ao quadro | a medir | a definir | |
| Digitação, Por seções | p95 da entrada ao quadro | a medir | a definir | |
| Figuras | p95 da entrada ao quadro e tarefas longas | a medir | a definir | |

### 2.1 Digitar sem renderizar a página a cada tecla

**Problema.** `onAlteracaoPendente` (3706 e 3841) chama `registrarAlteracao` a cada evento de entrada, e `setRevisaoAlteracoes` força a renderização da página inteira. O incremento é redundante: [sincronizacao-editor-laudo.ts](../../src/renderer/lib/sincronizacao-editor-laudo.ts) sempre emite `onChange` após marcar a pendência, e o `onChange` já registra a alteração.

**Passos**

1. Em [useGerenciadorAlteracoesLaudo.ts](../../src/renderer/hooks/useGerenciadorAlteracoesLaudo.ts), extrair o corpo de `registrarAlteracao`, menos o incremento, para `marcarPendente(origem)`. `registrarAlteracao` passa a chamá-la e a incrementar a revisão sob a mesma condição de sessão ativa.
2. Devolver `marcarPendente` no hook.
3. Nos dois editores, usar `onAlteracaoPendente={() => marcarPendente('usuario')}`.

**Cuidados**

- Pendência, proteção de fechamento e botão Salvar continuam reagindo na primeira tecla.
- O efeito de comparação (910) sai cedo enquanto há sincronização pendente e é reativado pelo incremento feito no `onChange`. Digitar e desfazer dentro de 400 ms deve voltar a "salvo".
- Não alterar `agruparAlteracoesEditorLaudo` nem o intervalo de 400 ms.

**Aceite.** Durante a digitação contínua, a página renderiza na primeira tecla e na sincronização, não a cada caractere. Conferir com um contador temporário de renderizações em desenvolvimento, retirado antes da entrega; o teste do hook, antes do PR, conta as renderizações de chamadas seguidas a `marcarPendente`. Os testes de `layout-editor-laudo`, `inicializacao-saida-laudo` e `sincronizacao-editor-laudo` passam sem alteração.

### 2.2 Observador de figuras só com o painel visível

**Problema.** O efeito de 994 observa todas as figuras mesmo com o painel fechado e é refeito a cada mudança de `secoes` ou `singleEditorHtml`. Só `IlustracoesPanel` usa a figura ativa.

**Passos**

1. Calcular `painelIlustracoesVisivel = panelPoppedOut || (iluminacoesPanelOpen && !panelCollapsed)`. O estado se chama mesmo `iluminacoesPanelOpen`, embora sua função seja `setIlustracoesPanelOpen`.
2. Mover a declaração de `revisaoFiguras` (1100) para antes do efeito.
3. Trocar as dependências por `syncEnabled`, `editando?.id`, `editorMode`, `painelIlustracoesVisivel` e `revisaoFiguras`.
4. Listar os editores por `secoesAtuaisRef.current`.
5. Zerar a figura ativa somente quando `syncEnabled` for falso ou não houver laudo. Com o painel oculto, só não observar.

**Cuidados**

- A seleção feita por clique (`registrarEditorIa`, 802, e `solicitarAcaoFiguraNoPainel`, 2198) não pode ser apagada ao abrir o painel.
- `revisaoFiguras` precisa mudar quando um editor é montado ou uma figura é inserida, removida ou substituída. `observarFigurasEditor` (1128) já cobre a montagem e a estrutura. Se um caso escapar, incrementar a revisão nele, sem voltar a depender do HTML.
- O aviso de `exhaustive-deps` é avaliado caso a caso; as refs não entram.

**Aceite.** Com o painel aberto, rolar o texto destaca a figura visível nos dois modos, inclusive depois de inserir, excluir e abrir outra seção. Com o painel fechado, nenhum observador é criado.

### 2.3 Decodificação do PDF sem array intermediário

**Problema.** Laudos (2307 e 2369), REPs (1237) e Templates (1192) passam por um array comum de números; Cabeçalho (102) usa `Uint8Array.from` com função por caractere. Em Node, com PDF simulado de 40 MB: 2.253 ms e 872 MB de heap no formato de Laudos, contra 151 ms e 40 MB com escrita direta.

**Passos**

1. Criar `src/renderer/lib/url-pdf.ts` com a função já existente em `GoogleDrivePage.tsx` (31):

   ```ts
   export function criarUrlPdf(base64: string): string {
     const texto = atob(base64);
     const bytes = new Uint8Array(texto.length);
     for (let indice = 0; indice < texto.length; indice += 1) bytes[indice] = texto.charCodeAt(indice);
     return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
   }
   ```

2. Usá-la nas cinco páginas e remover a cópia de Google Drive.

**Cuidados.** Preservar em cada página a revogação da URL anterior.

**Aceite.** A prévia abre e baixa nas cinco telas; `atob(` permanece somente em `url-pdf.ts`.

### 2.4 Tabela preservada ao recarregar

**Problema.** Dois motivos fazem a tabela perder a posição a cada mudança de status:

- `carregarLaudos` (966) liga `loading`, e a página troca a tabela por "Carregando...". Ordenação, página e linhas fixadas se perdem na desmontagem.
- Mesmo sem desmontar, o TanStack Table volta à primeira página sempre que os dados mudam (`autoResetPageIndex`, ligado por padrão), e o [DataTable](../../src/renderer/components/data-table/data-table.tsx) não expõe a opção. Só desligá-la também não serve: em teste, reduzir a lista deixou a tabela em uma página sem linhas.

**Passos**

1. Exibir "Carregando..." apenas quando `loading && laudos.length === 0`.
2. Criar no `DataTable` a propriedade opcional `preservarPagina`. Quando ligada:
   - passar `autoResetPageIndex: false` à tabela;
   - se a página atual passar da última, ir para a última existente;
   - voltar à primeira página ao mudar a ordenação, como ocorre hoje.
3. Na página, passar ao `DataTable` (4180) `preservarPagina`, `obterIdLinha` com referência estável (`laudo => laudo.id`) e `chaveReinicioPagina` formada por `tabFiltro` e `filtroDashboard.toString()`. Sem `obterIdLinha`, a linha fixada segue a posição, não o laudo. Com a chave, trocar de aba ou de filtro volta à primeira página.
4. Durante a recarga, aplicar `aria-busy` ao contêiner da tabela.

**Cuidados**

- Sem `preservarPagina`, o comportamento das demais tabelas não muda.
- O efeito de `abrirLaudoId` (2662) depende de `loading`; não mudar quando ele é ligado e desligado.

**Limite conhecido e decisão pendente do usuário.** Abrir um laudo e voltar ainda desmonta a lista, porque o editor é um retorno separado da página (3492). A propriedade `chavePreferencias`, já usada em Minhas REPs, conservaria ordenação, colunas e linhas fixadas nesse caminho e entre sessões, mas não a página. É mudança de comportamento: incluir somente se o usuário aprovar.

**Aceite.** Com ordenação por REP, segunda página e uma linha fixada, concluir um laudo mantém os três estados e atualiza a linha. Excluir o último item da última página leva à página anterior. Trocar de aba volta à primeira. `data-table.component.test.tsx` passa sem alteração.

## Grupo 3: modularização

Validar a cada item. Meta: retirar duplicação e tornar testáveis as funções que decidem o conteúdo salvo e exportado. O número de linhas não é critério.

### Testes antes de extrair

Os itens 3.1 e 3.2 exigem HTML idêntico antes e depois. O usuário aprovou antecipar, só para eles, os testes que fixam o resultado atual:

- As funções ainda não são exportadas. Testar **pela página**, com `TinyMceEditor` e `ipcAPI` simulados, para que o mesmo teste valha antes e depois da extração.
- **Saída (3.1):** capturar os parâmetros enviados ao main na prévia do editor, na prévia da lista e na exportação em PDF, DOCX e ODT.
- **Documento único (3.2):** capturar o `initialValue` recebido pelo editor e o conteúdo enviado ao salvar.
- Usar laudos fictícios com subseções, título oculto, seção sem numeração, tabela, figura, placeholder personalizado e ILUSTRAÇÕES.
- Criar o teste imediatamente antes da extração: em 3.1, depois da parte A; em 3.2, com o código ainda na página. Ele precisa passar antes e depois de mover as funções.

### 3.1 Montagem da saída: `src/renderer/lib/saida-laudo.ts`

**Motivo.** `handlePreview` (2244), `handleListaPreview` (2346) e `handleExportar` (2416) repetem a mesma montagem e já divergem: a prévia do editor ignora falhas que as outras registram.

**Parte A: comportamento, ainda dentro da página**

1. Na exportação, ler os editores **antes** de buscar a REP, como já faz a prévia, para que o documento corresponda ao momento do clique. Informar essa mudança na entrega.
2. Na prévia do editor, registrar com `logWarning` as falhas de solicitante e tipo de exame, hoje ignoradas, usando `montarSessaoPlaceholdersDaRep` como as outras duas.
3. `montarSessaoPlaceholdersDaRep` (265) chama `getMargens` por dentro e não devolve o valor. Passar a receber `margens` por parâmetro e ler `getMargens` uma vez por operação, inclusive em `handleUpdateStatus`.

**Parte B: extração**

1. Mover `montarSessaoPlaceholdersDaRep` para o módulo. `handleUpdateStatus` passa a importá-la.
2. Criar `montarSaidaLaudo`:

   ```ts
   interface EntradaSaidaLaudo {
     laudoId: string;
     repData: Parameters<typeof montarSessaoPlaceholdersDaRep>[0];
     apresentacaoJson: LaudoConteudo['apresentacao_json'];
     placeholders: Placeholder[];
     corpoHtml: string;
     estrito: boolean;
     operacao: string;
   }

   interface SaidaLaudo {
     html: string;
     cabecalhoPaginasHtml: string | undefined;
     margens: Awaited<ReturnType<typeof getMargens>>;
   }
   ```

3. Dentro dela, manter a ordem: margens, sessão, `buildPdfHeaderConfig`, resolução só do corpo, cabeçalho + corpo + fechamento, `renumerarTabelasHtml` e `resolverImagensImpressaoLaudo`. Cabeçalho e fechamento chegam resolvidos e **não** passam de novo pelos placeholders.
4. Os três handlers ficam com a obtenção do corpo, o IPC, as mensagens e os estados.

**Diferenças a preservar**

| Origem | Corpo | `estrito` |
|---|---|---|
| Prévia do editor | `ocultarTitulosSecoesNaSaida(montarHtmlEstruturalAtual(secoesAtuais))` | `true` |
| Prévia da lista | `reindexarFiguras(ocultarTitulosSecoesNaSaida(reindexarHtmlEstrutural(conteudo)))` | `true` |
| Exportação | Igual à prévia do editor | `true` em PDF, `false` em DOCX e ODT |

- [GoogleDrivePage.tsx](../../src/renderer/pages/GoogleDrivePage.tsx) tem montagem com contexto próprio e fica fora.

**Aceite.** Os testes de caracterização da saída passam sem alteração depois da parte B: HTML idêntico na prévia do editor, na prévia da lista e nos três formatos.

### 3.2 Documento único: `src/renderer/lib/documento-unico-laudo.ts`

**Motivo.** `buildSingleHtmlFromSecoes` (627) e `parseSingleHtmlToSecoesSemCache` (695) definem o que é salvo, são puras e não têm teste direto.

**Passos.** Mover as duas como funções exportadas `montarDocumentoUnico(secoes)` e `dividirDocumentoUnico(html, secoesBase)`, sem alterar o corpo. O cache `cacheSecoesEditorUnicoRef` (694), sua medição e sua limpeza por sessão (926) continuam na página.

**Cuidados.** O HTML gerado precisa ser idêntico, inclusive espaços, atributos e estilos: qualquer diferença pode criar falsa pendência. A versão de [TemplatesPage.tsx](../../src/renderer/pages/TemplatesPage.tsx) (690) tem outro contrato e não é unificada.

**Aceite.** Os testes de caracterização do Documento único passam sem alteração. Ida e volta preserva id, pai, nível, título, conteúdo, numeração e títulos ocultos; abrir e sair sem editar não gera aviso.

### 3.3 Lista: `src/renderer/components/laudo/lista/`

| Componente | O que recebe | O que passa a conter |
|---|---|---|
| `DialogoExclusaoLaudo.tsx` | laudo ou `null`, `aoFechar`, `aoExcluir` | JSX (4256), estados de senha (442), `handleConfirmarExclusao` e `handleExcluir` |
| `DialogoPendenciasConclusao.tsx` | pendência ou `null`, `aoCancelar`, `aoConfirmar` | JSX (4197), com `PendenciasCroqui` ainda em `React.lazy` |
| `colunas-laudos.tsx` | estados de operação e ações da linha | definição das colunas (3287) |

- A página continua dona de `laudos`, `atualizarStatus`, da trava do item 1.7 e da navegação.
- Ao fechar a exclusão, senha e erros são descartados. O limite de tentativas é controlado pelo main, mas a contagem exibida vive em `useEsperaSenha`: manter o componente montado com o diálogo fechado, para que fechar e abrir não a apague.
- As ações da linha são passadas em um único objeto tipado, criado com `useMemo`.

**Aceite.** `laudos-exclusao`, `laudos-conclusao` e `espera-senha` passam sem mudança nas asserções.

### 3.4 Prévia: `src/renderer/components/laudo/DialogoPreviaPdf.tsx`

**Motivo.** Os diálogos de 4065 e 4343 são iguais.

**Parte A: comportamento, ainda dentro da página**

1. Remover o ramo "Gerando PDF...", inalcançável: o diálogo só abre depois que o PDF fica pronto.
2. Unificar os estados das duas prévias em um só, `{ url, nomeArquivo, numeroRep } | null`, e revogar a URL em um efeito na troca, no fechamento e na desmontagem. Retirar as revogações manuais.

**Parte B: extração**

Criar o componente com `url`, `nomeArquivo`, `numeroRep`, `aberto` e `aoFechar`. Ele contém o `iframe`, a mensagem de falha e **Baixar PDF** (`baixarPdfVisualizado`, 2390).

**Cuidados.** Se a página for desmontada durante a geração, não criar a URL. Sob StrictMode, a limpeza do efeito não pode revogar uma URL ainda em uso: validar em desenvolvimento e no build.

**Aceite.** Abrir, baixar, fechar e gerar de novo funciona nas duas origens, sem URL retida.

### 3.5 Propriedades comuns dos editores

**Motivo.** Os usos de `TinyMceEditor` em 3699 e 3834 repetem cerca de 25 propriedades. Uma correção feita só em um dos modos passa despercebida.

**Passos.** Montar `propriedadesComunsEditor` na página, tipado com `Pick` das props do componente, e espalhá-lo nos dois usos. Ficam em cada uso: `key`, `editorId`, `initialValue`, `onChange`, `height`, `placeholder`, `onFalhaInicializacao` e `onEditorInit`.

**Cuidados.** Não criar um componente intermediário: isso mudaria montagem e chaves. Conferir a lista propriedade por propriedade; diferença encontrada é preservada e informada.

**Aceite.** Os dois modos recebem as mesmas propriedades de antes; trocar de modo não remonta editor além do que já ocorre.

### 3.6 Ações sem emissor na janela de Ilustrações

**Motivo.** `IlustracoesPanelWindow.tsx` envia diretamente só `ready`, `popIn`, `reorder`, `syncToggle`, `scrollToFigure`, `previewPairHeight` e `cancelPairHeight`; o restante vai em `solicitarOperacao`, que confere laudo e sessão. Em `onPanelAction` (2014) restam casos diretos sem essa conferência.

**Passos**

1. Confirmar que não há outro emissor em `src/` e consultar [DEAD_CODE_EXCEPTIONS](../problemas%20diversos/erros_eslint_typescript_testes_codigomorto/DEAD_CODE_EXCEPTIONS.md).
2. Remover do `switch` externo: `insertImage`, `deleteImage`, `updateLegenda`, `refreshHtml`, `insertAll`, `commitPairHeight`, `setPairVisualMode`, `replaceImage`, `editImage` e `generateCaption`.
3. Não remover os mesmos nomes dentro de `solicitarOperacao` nem alterar `ehAcaoPainelFiguras`, em [painel.ts](../../src/shared/figura/painel.ts), que os usa para validar os parâmetros.

**Aceite.** Na janela destacada, cada operação listada continua funcionando por `solicitarOperacao`; `figura-painel.test.ts` passa.

### O que não extrair agora

- Operações de figuras (`panelCallbacksRef`, 1349 a 1987), salvamento (`handleSalvar`, 3018) e abertura (`handleEditar`, 2592).
- Dependem do ciclo de vida do editor e de várias refs da página. Movê-las deslocaria a complexidade sem reduzi-la, com risco de falsa pendência ou perda de texto. Reavaliar se um deles precisar mudar por outro motivo.
- **Separação entre lista e editor.** Hoje são dois retornos do mesmo componente (3492 e 4124), que compartilham todos os estados. Separá-los seria o maior ganho de modularidade e eliminaria, pela própria estrutura, falhas como a do item 1.2. Porém, mexe na sessão e no ciclo de vida do editor, que o [AGENTS.md](../../AGENTS.md#modularização) manda preservar ao extrair. Reavaliar depois da entrega 5, com os testes prontos, em plano próprio. Até lá, a página continua grande: este plano reduz duplicação, não resolve essa concentração.

## Validação

**Por item:** `npm run type-check` e `npm run lint`, mais os testes diretamente ligados.

| Itens | Testes existentes em `src/__tests__/` |
|---|---|
| 1.7 (main), 1.11, 1.12 | `main/status-rep-laudo.integration`, `main/rep-b602-persistencia.integration`, `main/conversa-ia-ciclo.integration`, `main/tentativas-senha.handlers`, `main/tentativas-senha.service` |
| 1.7 (interface), 1.10, 1.12, 2.4, 3.3 | `renderer/laudos-conclusao`, `renderer/laudos-exclusao`, `renderer/espera-senha`, `renderer/reps-mensagens`, `renderer/data-table` |
| 1.3 | `main/ilustracoes-painel.handlers`, `renderer/laudos-conclusao`, `renderer/laudos-exclusao` |
| 1.5, 1.6, 1.9, 2.1, 2.2, 3.2, 3.5 | `renderer/layout-editor-laudo`, `renderer/inicializacao-saida-laudo`, `renderer/sincronizacao-editor-laudo`, `renderer/conteudo-comparavel-laudo`, `renderer/projeteis-laudo` |
| 3.6 | `shared/figura-painel` |

**Por entrega:** `npm test` e `npm run test:regressao-laudo`, além de `npm run knip` nas entregas com itens do grupo 3. Podem rodar ao mesmo tempo; para dividir a suíte, usar `npx vitest run --shard=1/2` e `--shard=2/2`, limitando `--maxWorkers` à capacidade da máquina.

**No Electron, com `npm run dev:diagnostico`:**

1. **Sem edição:** abrir e sair, nos dois modos: nenhum aviso de alteração pendente.
2. **Edição:** digitar, desfazer, salvar, sair e reabrir; digitar e desfazer rapidamente.
3. **Saída:** pelo botão Voltar e pelo menu lateral, com e sem alterações, salvando e descartando, com imagem recém-inserida.
4. **Ilustrações:** painel acoplado e janela destacada; inserir, substituir, legendar, reordenar e excluir; sair e destacar em outro laudo.
5. **Modo Por seções:** apagar a última figura com outras seções abertas; Desfazer.
6. **PDF:** falhar por cabeçalho inválido, corrigir e tentar novamente; falhar na lista e abrir um laudo.
7. **Lista:** clique duplo em cada ação; mudar status com a tabela ordenada, paginada e com linha fixada; excluir o último item da última página.
8. **Exclusão:** laudo em andamento e concluído, com senha certa e errada; excluir REP sem laudo, com laudo em andamento e com laudo concluído. Em todos, conferir a pasta de imagens. As falhas de banco e de arquivo são simuladas em teste, não no banco do usuário.
9. **Falhas:** REP, placeholders e LibreOffice indisponíveis, com nova tentativa; abrir laudo pelo Google Drive.
10. **Saídas da entrega 3:** comparar PDF, DOCX e ODT de um laudo B-601, um B-602 e um I-801, antes e depois.

**Antes do PR, com aprovação do usuário**

- Testes de regressão: 1.1, 1.3, 1.5, 1.6, 1.7 (main e interface), 1.9, 1.11, 1.12, `preservarPagina` e `marcarPendente`. Os de saída e de Documento único já existirão, pela caracterização.
- Atualização, via `/spec`, de [ciclo de vida do laudo](../03%20laudo/laudo_ciclo_vida.md), [visualizar PDF](../03%20laudo/visualizar_pdf.md), [exportar laudo](../03%20laudo/exportar_laudo.md), [fluxo de ilustração](../03%20laudo/fluxo_ilustracao.md) e [padrão de elaboração](../03%20laudo/padrao/padrao_elaboracao.md), conforme o que tiver mudado.

## Fora do escopo

Encontrados na inspeção; dependem de decisão própria.

| Tema | Situação | Risco |
|---|---|---|
| Segurança | Nenhum dos sete canais de [rep.handlers.ts](../../src/main/ipc/handlers/rep.handlers.ts) confere a sessão. O item 1.12 resolve só `rep:delete`; `rep:updateStatus` continua auditado sem usuário | Operação sem autor identificado |
| Interface | A busca de REPs ainda sugere "envolvido ou BO" | Campos removidos na migration v23 |

## Critérios de conclusão

1. Nenhuma falha prevista neste plano fica sem mensagem, e toda nova tentativa usa os dados atuais.
2. Sair do laudo por qualquer caminho encerra a sessão de imagens e fecha a janela de Ilustrações.
3. Cada ação da lista gera uma única operação, mesmo com clique duplo, e repetir um status não altera datas.
4. Falha ao excluir laudo ou REP não deixa laudo sem as imagens.
5. Digitar não renderiza a página a cada tecla, a meta definida na medição é atingida, e abrir e sair sem editar não gera aviso.
6. O documento salvo e o exportado são os mesmos antes e depois da modularização, comprovado pelos testes de caracterização.
7. Excluir laudo concluído ou entregue, diretamente ou pela REP, exige a senha conferida no main.
8. A decisão pendente do item 2.4 foi tomada pelo usuário e registrada aqui.
