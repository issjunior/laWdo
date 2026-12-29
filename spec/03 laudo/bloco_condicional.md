# Blocos condicionais do laudo

## Processamento e elegibilidade

`processarBlocosCondicionais(html, camposEspecificos, contexto?)`, em `secao-builder.service.ts`, avalia wrappers `data-cond-bloco`, remove o wrapper inteiro quando a condição está inativa e encerra ao estabilizar, com limite defensivo de 50 passagens. Em seções repetidas, ids com `N` usam o índice da arma. Toggles legados e os ids B-602 versionados de funcionamento/coleta consultam a arma projetada; estes últimos dependem de `exibeBlocosPericiais`. Headings `h3` residuais dentro de `data-bloco-pericial` são removidos para manter um único título estrutural por arma.

`filtrarSecoesAtivas()` usa `projetarB602ParaLaudo()` para decidir se uma seção derivada existe. Cartuchos, estojos e armas exigem a respectiva coleção projetada. `b602_lacres_saida_toggle` é ativo com ao menos uma arma ou estojo. Os wrappers `b602_cartuchos_toggle` e `b602_estojos_toggle` são contrato de processamento do template, não toggles manuais da REP.

## Exclusão no editor e reconciliação

Cada `.cond-bloco[data-cond-bloco]` recebe `data-cond-instancia`. Na página Laudos, o texto elegível é diretamente editável, inclusive em blocos aninhados, sem Editar/Concluir; outros consumidores mantêm a liberação local. A superfície oferece **Restaurar dados da REP** quando há `laudoId` e `data-cond-origem`, além de **Excluir**. conteudo-interativo.ts localiza e revalida o elemento da instância atual; controles e estado de edição são transitórios. A exclusão confirmada marca data-cond-suprimido="true" em uma transação de undo; preview, PDF, ODT, HTML exportado e contexto de IA omitem blocos suprimidos. A confirmação assíncrona aborta se o conteúdo mudar ou o alvo deixar de existir. A política comum está em spec/03 laudo/editor_texto.md.

A exclusão local não altera a REP nem o GDL. A recomposição não é uniforme: na seção `DAS ARMAS`, cada arma que continua na REP preserva todo o seu conteúdo, inclusive blocos periciais suprimidos, conforme [seções repetíveis por arma](../02%20rep/b602/criar_input_personalizado_arma_b602.md#sincronização-e-migração); já cartuchos e estojos pertencem ao conteúdo-base da seção derivada **DOS EXAMES**. Se essa seção for reconciliada com peças projetadas, esses wrappers são reconstituídos a partir do template, inclusive quando foram apagados no editor.

`LaudoService.sincronizarSecoesCondicionais()` sempre calcula a reconciliação estrutural contra o HTML persistido. `AtualizacaoRepGdlService.aplicar()` a chama também quando não há diferenças selecionadas: nesse caso não regrava a REP e registra uma reconciliação pura do laudo. O modal oferece **Reconciliar laudo** para uma REP atualizada; o renderer recarrega o laudo do banco e remonta o TinyMCE, evitando que o conteúdo persistido restaurado permaneça invisível na instância aberta.

## Verificação

`secao-builder.service.test.ts` cobre elegibilidade, projeções e reparo de estrutura derivada; `atualizacao-rep-gdl.service.test.ts` protege a reconciliação sem regravação da REP; `atualizar-rep-gdl-dialog.component.test.tsx` cobre o disparo com seleção vazia; `preservacao-armas-b602.integration.test.ts` cobre o conteúdo e os vínculos por arma após a sincronização. O smoke manual deve conferir edição direta, restauração de bloco vinculado, indisponibilidade da restauração legada e exclusão/reconciliação de cartuchos e estojos sem duplicação.

## Recuo sem desbloquear o conteúdo

O comando **Parágrafo** do editor principal permite ajustar `text-indent` de parágrafos elegíveis de um `.cond-bloco[data-cond-bloco]` selecionado, mesmo quando o próprio wrapper está `contenteditable="false"`. Essa exceção continua relevante nos consumidores com wrapper protegido: pertence à seleção de alvos do recuo, sem liberar o texto. Na página Laudos aplica-se também a política atual de edição direta. Outros ancestrais não editáveis, placeholders, campos reservados, figuras, legendas, controles e blocos suprimidos são excluídos. A alteração usa uma transação de undo e segue até os exportadores pelo estilo do parágrafo. `editor-formatacao.test.ts` cobre essa exceção e as proteções; os demais comandos mantêm seus próprios critérios de elegibilidade.

## Origem determinística e restauração

`vincularBlocosCondicionais()` atribui `data-cond-origem` como base64url do JSON `[secaoId, item, condicao, ocorrencia]`. O item vem da arma repetida ou peça B-601 ancestral; a ocorrência distingue condições repetidas na mesma seção/item. `buildHtml(..., true)` aplica o vínculo na criação e reconciliação de laudos, sem alterar a montagem genérica de templates. Na sincronização, o vínculo de um bloco de arma mantida é refeito com o índice atual da arma, para que a restauração continue disponível.

`laudo:obterBlocoCondicionalOriginal` exige sessão local e strings válidas. `LaudoService.obterBlocoCondicionalOriginal()` limita a origem a 1024 caracteres, relê laudo, REP e seções locais, valida o JSON e reconstrói o modelo com os dados atuais. Retorna somente uma correspondência exata; ausência ou ambiguidade falha. A recomposição usa o modelo local atual, não um snapshot histórico, e a REP local já atualizada pelo fluxo abaixo. `montarBlocoCondicional()` monta o mesmo bloco a partir de dados informados, sem persistir, e retorna `null` quando não há correspondência única.

**Restaurar dados da REP** no bloco condicional consulta o GDL antes de recompor:

1. `gdl:preparar-bloco-condicional` consulta a REP do laudo (B-601 ou B-602). Se o GDL exigir confirmação para abrir os detalhes, o editor pergunta; recusar cancela a ação.
2. `atualizacao-bloco-gdl.service.ts` decompõe a importação em mudanças isoladas (campos da REP, campos e novas peças com `codPecaGdl`, metadados GDL de execução, solicitação e investigação) e mantém somente as que alteram o HTML do bloco ou o valor de um placeholder contido nele. Valor vazio no GDL não apaga o local e peças locais não são removidas.
3. Com a consulta bem-sucedida, não há confirmação nem exibição das diferenças: `gdl:aplicar-bloco-condicional` grava na REP as mudanças mantidas e o bloco é recriado, sem reabrir o laudo. As personalizações do bloco são descartadas, mesmo quando o GDL não traz diferenças. O undo reverte o bloco, não a gravação na REP.
4. Se a consulta ou a preparação falhar (inclusive natureza divergente, exame sem adaptador ou bloco que deixaria de existir), o editor mostra o motivo e pergunta se deve restaurar com os dados salvos no laWdo, sem gravar na REP.

O editor aborta se o conteúdo mudar durante a consulta. Falha na gravação da REP não restaura o bloco. Após gravar, `recarregarDadosRep()` relê placeholders e campos específicos preservando o rascunho. O adaptador valida wrapper e origem retornados e conserva `data-cond-instancia` do alvo. A reconciliação não promove automaticamente blocos legados sem vínculo: `preservarBlocosCondicionaisLegados()` remove da nova montagem as origens que não existiam no bloco anterior, mantendo a restauração indisponível nesses casos. `secao-builder.service.test.ts` e `conteudo-protegido.test.ts` cobrem vínculo e restauração simulados. A consulta ao GDL, a seleção das mudanças e a gravação parcial na REP não têm teste dedicado.
