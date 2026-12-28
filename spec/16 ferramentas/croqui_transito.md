# Croqui de acidentes de trânsito

## Escopo e fontes de verdade

Desenho ilustrativo, sem escala, de locais de acidente, com Konva/react-konva. O mesmo editor (`src/renderer/components/croqui/EditorCroqui.tsx`) atende dois usos:

| Uso | Entrada | Destino do trabalho |
|---|---|---|
| Ferramenta avulsa (marcada como beta) | menu **Ferramentas > Croqui**, rota `/croqui`, `FerramentaCroqui.tsx` | arquivo `.lawcroqui` escolhido pelo perito |
| Croquis do laudo | botão **Croqui de acidente** no trilho direito, `CroquiLaudoDialog.tsx` | rascunhos no banco e figuras no texto |

| Responsabilidade | Fonte |
|---|---|
| Contrato e validação do documento | `src/shared/croqui/documento.ts`, `src/shared/types/croqui.types.ts` |
| Elementos posicionados e exames habilitados | `src/shared/croqui/catalogo.ts` |
| Vias, cruzamentos, vínculos, vestígios, legenda e fundo | `src/renderer/components/croqui/` |
| Histórico de desfazer e refazer, comum à edição de figuras | `src/renderer/lib/historico.ts` |
| Transformação em grupo, ajuste à folha e gestos | `transformacao.ts`, `SelecaoGrupo.tsx`, `useGestosCena.ts` (mesma pasta) |
| Recorte da figura | `exportacao.ts` (mesma pasta) |
| Arquivo, PNG, PDF e captura de tela | `croqui.service.ts`, `croqui-captura.service.ts`, `croqui.handlers.ts` |
| Rascunhos do laudo | `croqui-laudo.service.ts`, `croqui-laudo.handlers.ts`, `useCroquiLaudo.ts` |
| Biblioteca de modelos | `croqui-modelo.service.ts`, `croqui-modelo.handlers.ts` |

O botão do trilho só aparece em laudo **Em andamento**, já carregado, de exame A410, A411, A460, A470 ou A480 (`permiteCroqui`, sobre o código normalizado).

## Documento

O projeto é um JSON `lawdo-croqui` versão 1. `interpretarCroqui()` é a fronteira única para arquivo, IPC, banco, modelo e BKP: recusa formato alheio, versão posterior e conteúdo inválido, descarta propriedades desconhecidas e completa campos ausentes em projetos da mesma versão. Os limites são constantes do mesmo arquivo (objetos, textos, faixas, transições, pontos, fragmentos e tamanho do fundo).

O enquadramento define a folha: paisagem 16 × 12 cm (1890 × 1417 px) ou retrato 16 × 22 cm (1890 × 2598 px), a 300 ppp. As unidades do desenho equivalem a 0,1 mm na figura; não há medição automática, e o texto de uma medição é digitado pelo perito.

Objetos: vias (eixo curvo, perfil de faixas e transições), cruzamentos em T e de quatro braços, superfícies, veículos, pessoas e animais, elementos urbanos e placas, vestígios (frenagem, sulcagem, fragmentos, detritos, manchas de óleo e de sangue, ponto de impacto), sinalização horizontal (presa ou não à via) e anotações (medição, linha, balão, circunferência, texto, trajetória), além de legenda. No contrato, a medição é o tipo `cota` e a linha é o tipo `seta`. A inserção respeita as camadas superfícies, vias, vestígios, elementos e anotações; manchas, buraco e lombada ficam na camada dos vestígios, sob os veículos. Uma anotação pode se prender a um ponto de um objeto e o acompanha; ao excluir o objeto com a anotação fora da seleção, o perito escolhe manter o ponto livre ou remover a anotação. A legenda lista os objetos identificados, com ordem, descrição e ocultação editáveis.

Nos menus da barra, os itens que são figuras aparecem em grade, com o desenho de cada um (`Miniatura.tsx`).

### Vistas e posições do veículo

- **Vista** (`vista`): de cima, tombado à direita ou tombado à esquerda. O tombado é desenhado de perfil, a largura passa a ser a altura do perfil e os pontos das rodas acompanham o desenho, mantendo os nomes.
- **Posições** (`posicao` e `grupo`): **Anterior**, **Impacto** e **Repouso** criam cópias ligadas do veículo. Código e cor valem para todas, a legenda mostra o veículo uma vez, as posições anterior e de impacto ficam transparentes e o desenho leva o momento, como "V1 (impacto)".

### Linha e Medições

**Linha** é um botão próprio e nasce cheia, sem pontas. **Medições** oferece modelos prontos (setas nas duas pontas, em um lado, traços, tracejada, sem pontas). Os dois usam o mesmo estilo opcional (`estilo`): traço, ponta de cada extremidade, espessura e cor; sem ele, a aparência é a padrão do tipo (`estiloResolvido`).

### Mata

Vias e braços de cruzamento aceitam mata à esquerda e à direita (`vegetacaoEsquerda`, `vegetacaoDireita`, zero por padrão). Ela é desenhada em um passo único abaixo de todas as superfícies e vias, com textura fixa de copas, a mesma da superfície **Vegetação**.

## Edição

**Seleção.** Arrastar sobre espaço vazio (ou sobre objeto travado) seleciona o que fica inteiro dentro da área; com Shift a área começa em qualquer lugar e o clique acrescenta ou retira. A caixa de cada objeto é calculada pela geometria, não pelo desenho na tela.

**Grupo.** Com dois ou mais objetos, ou uma área de detritos, uma caixa única move, gira e redimensiona o conjunto (`transformarObjetos`). Pontas presas acompanham o objeto. A pintura vinculada segue a via quando as duas estão na seleção, com o afastamento do eixo na mesma escala; sem a via, desliza pela própria pista. A escala é limitada ao que o contrato aceita. Nos detritos, os cantos ampliam o conjunto e as laterais espalham a área sem deformar os fragmentos; duplo clique ou **Ajustar fragmentos** move um fragmento por vez.

**Travar** (`bloqueado`) impede mover, editar e excluir; o objeto continua selecionável por clique, para destravar, e fica fora da área de seleção e do Ctrl+A. **Frente** e **Trás** mudam a ordem dentro da mesma camada.

**Copiar, colar e duplicar.** As cópias recebem identidade e identificadores novos; os vínculos entre objetos copiados são refeitos e os que apontam para fora ficam soltos. Os objetos ficam na memória do aplicativo: a área de transferência do sistema leva só uma marca, que distingue a cópia de uma imagem colada como fundo, e por isso a colagem de objetos vale apenas na mesma execução.

O histórico guarda até 100 operações, registra cada gesto ou ação de grupo como uma e agrupa a digitação em um mesmo campo e as setas seguidas. Atalhos: Ctrl+S, Ctrl+Z, Ctrl+Y, Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+D, setas (1 mm, ou 5 mm com Shift), Delete, Esc e Enter (conclui superfície, sulcagem ou trajetória); na ferramenta avulsa, Ctrl+Shift+S grava uma cópia em outro arquivo.

## Folha

Trocar o enquadramento centraliza o que estava visível (objetos, fundo e legenda) e reduz se não couber. **Ajustar desenho à folha** amplia ou reduz o desenho até ocupar a folha; a legenda não muda de tamanho. O botão **Ajustar à folha** da barra altera só a vista.

A folha não é arrastada: fica centralizada enquanto couber na área e, ampliada, não se afasta das bordas (`prenderFolha`, em `CenaCroqui.tsx`). A roda do mouse aproxima em torno do ponteiro e **Aproximar** e **Afastar**, em torno do centro, entre 8% e 400%; para ver outra região ampliada, o perito afasta e aproxima sobre ela. Redimensionar a área ou trocar o enquadramento reajusta a vista, e o botão do meio não faz nada.

## Painel sem seleção

Traz o enquadramento em dois cartões (`OpcaoCartao`), **Ajustar desenho à folha**, a legenda com a chave que a exibe e, havendo imagem de fundo, os campos dela. Os gestos do editor e as orientações de legenda e fundo ficam em dicas (`AjudaTooltip`).

## Imagem de fundo

Há no máximo uma, vinda de arquivo PNG/JPEG (assinatura conferida, até 30 MB), colagem, ou captura de região da tela. **Abrir mapa no navegador** só abre Google Maps ou OpenStreetMap no navegador padrão, nas coordenadas informadas; o laWdo não baixa mapas, e nenhum dado da REP é enviado. A imagem é recodificada em JPEG (maior lado até 3000 px), o que descarta os metadados do arquivo, e só entra após confirmação, com origem, data da consulta e crédito.

A captura (`desktopCapturer`, no main) ocorre por ação do perito: minimiza a janela, fotografa as telas e a restaura. As imagens completas existem apenas no diálogo de recorte; só a região confirmada passa a fazer parte do projeto. Falha ou permissão negada orienta a usar a captura do sistema.

Ao gerar PNG, PDF ou figura de um croqui com fundo, o perito escolhe se o fundo entra; o crédito acompanha o fundo.

## Arquivos e exportação

A ferramenta avulsa oferece Novo, Abrir, Salvar, Exportar PNG e PDF A4. O renderer nunca informa caminhos: o main mostra o diálogo e associa o destino à janela e ao ID do documento, de modo que **Salvar** regrava o mesmo arquivo. Projetos têm limite de 16 MB. A gravação usa arquivo temporário na mesma pasta e só então substitui o destino. O PDF leva a folha inteira, em A4 com margens de 2 cm (3 cm à esquerda).

O PNG e a figura do laudo são recortados no que foi desenhado (`comporFigura`), com margem de cerca de 3 mm, sem passar da folha nem ficar mais estreitos que a proporção do retrato; com fundo, a área inclui a imagem e o crédito vai para o canto do recorte. Croqui vazio não gera PNG nem figura do laudo e mostra o motivo; o PDF sai com a folha em branco. O main aceita PNG até o tamanho da folha e exige o tamanho exato para o PDF. A miniatura de modelo usa a folha inteira.

Alterações não salvas participam da saída protegida (`useRegistrarAlteracoesPendentes`, chave `croqui`). Sem arquivo associado, o salvamento em lote que precede um reinício não abre o diálogo do sistema: recusa e pede que o croqui seja salvo antes.

## Croquis do laudo

Um laudo pode ter vários rascunhos (`croquis_laudo`, migration 54), que podem ser criados, renomeados, duplicados e excluídos. O rascunho é gravado 1,5 s após a última alteração, em fila, e cada gravação informa a revisão carregada: revisão divergente é recusada. O main só aceita criar, salvar, excluir ou vincular figura em laudo **Em andamento**. Falha mantém o conteúdo na tela com **Tentar novamente**; fechar sem conseguir gravar exige confirmar o descarte.

**Inserir no laudo** usa o cursor guardado na abertura, que precisa estar no conteúdo de uma seção; sem local válido, o perito é orientado a escolher e reabrir. A figura entra pelo fluxo comum de imagens (ver [Ilustrações no laudo](../03%20laudo/fluxo_ilustracao.md)), com a legenda `<nome> (ilustração sem escala)`, e é gravada quando o laudo é salvo. O vínculo entre imagem e revisão fica em `croqui_figuras`. **Atualizar figura** substitui as ocorrências no texto preservando posição, legenda e largura; a altura fixada à mão é liberada, para um recorte de outra proporção não distorcer a figura; figura editada no laudo (recorte, ajuste ou anotação) exige confirmação. A lista indica **No laudo**, **Alterações não aplicadas**, **Fora do laudo** ou **Não inserido**. Excluir o rascunho não remove a figura já inserida.

### Conclusão

Antes de concluir ou entregar, `avaliarPendenciasCroqui` compara os rascunhos com o conteúdo salvo e aponta os não inseridos e os alterados depois da inserção, com opção de guardar cada um como modelo ou voltar à edição. `laudo:updateStatus` apaga os rascunhos na mesma transação da mudança de status; reabrir o laudo não os recupera. As figuras inseridas permanecem.

## Modelos

A biblioteca (`croqui_modelos`, migration 55) é pessoal: todas as consultas filtram pelo usuário da sessão, conferida novamente após os diálogos do sistema. O modelo guarda o projeto inteiro, inclusive o que está oculto e o fundo, com nome único por usuário e miniatura; a tela avisa que pode conter dados do caso. **Usar** cria um documento com ID novo. Exportação e importação usam `.lawmodelo` (envelope `lawdo-modelo-croqui` versão 1); o arquivo importado passa pela mesma prévia antes de entrar na biblioteca.

## Cópias de segurança

- `.bkp` e cópias do Google Drive de laudo em andamento levam uma entrada `croquis/<id>.json` por rascunho. Na importação, pacote com croquis substitui os locais, com novos IDs e figuras remapeadas; pacote sem croquis os preserva; laudo concluído os descarta. Um rascunho danificado impede gerar o pacote do laudo. Versões do laWdo sem o croqui não abrem um pacote que leve rascunhos.
- Backup **Completo** inclui rascunhos e modelos pelo banco. Backup de **Configuração** não inclui nenhum dos dois.

## IPC e erros

Canais `croqui:*`, `croqui-laudo:*` e `croqui-modelo:*` exigem sessão autenticada. Erros previstos têm mensagem própria; os demais são resumidos sem caminhos, e os logs não registram conteúdo do croqui nem coordenadas.

## Verificação e limites

Testes: `src/__tests__/shared/croqui-documento.test.ts`, `src/__tests__/renderer/croqui/` (geometria, edição, conjunto, recorte e integração com o laudo, com editor simulado), `src/__tests__/main/croqui-arquivo.test.ts` e `croqui-laudo.integration.test.ts`.

Exigem conferência manual no Electron: desenho e interação no canvas, zoom com a folha fixa, copiar e colar com a área de transferência do sistema, impressão em A4, diálogos e captura de tela no executável empacotado.

Em curva cujo raio é menor que a meia largura da pista, as linhas internas de borda se cruzam e aparecem sobre o pavimento.
