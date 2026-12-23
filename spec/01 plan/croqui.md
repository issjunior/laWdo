# Croqui de acidentes de trânsito no laWdo

O perito poderá montar um croqui ilustrativo sem escala, informar as medidas levantadas no local e produzir uma figura legível em A4, na impressão e no PDF. O editor será modular para permitir outros tipos de croqui no futuro.

## Escopo definido

- **Fase 1 — Ferramentas.** Criar sem laudo, salvar o projeto editável no computador, reabrir e exportar PNG para inserir como figura ou PDF A4 independente para impressão.
- **Fase 2 — Laudo.** Oferecer o editor para REPs A410, A470, A460, A411 e A480. Permitir reeditar até a conclusão do laudo e conservar nele apenas a imagem após concluir.
- **Vias e superfícies.** Ajustar faixas e curvas. Representar asfalto, terra, calçada e vegetação.
- **Figuras prontas.** Disponibilizar veículos, vítimas, detritos e sinalização horizontal e vertical.
- **Vestígios.** Desenhar marcas de frenagem e sulcagem com trajetos próprios.
- **Anotações.** Identificar objetos com balões, setas, circunferências e linhas de cota vinculadas. O perito digita a medida.
- **Fundos.** Trabalhar sem fundo, com imagem local ou com vários provedores online, priorizando serviços gratuitos. Os mapas servem apenas como fundo para desenho manual. A importação automática de vias fica fora do escopo.
- **Fundo opcional na exportação.** A cada exportação, o perito escolhe se inclui a imagem de fundo, quando a fonte permitir. Exportar sem fundo preserva a referência no projeto editável e mantém vias, superfícies, figuras e cotas nas mesmas posições.

## Vias avançadas com implementação gradual

**Decisão.** Prever desde o início que a quantidade e a largura das faixas podem variar ao longo da via. A entrega será gradual.

| Etapa | O que o perito consegue representar |
| --- | --- |
| 1 | Retas e curvas com quantidade uniforme de faixas por trecho. |
| 2 | Modelos paramétricos, superfícies e mudança local de duas faixas para uma ou de uma para duas. |
| Evolução posterior | Transições mais complexas e faixas de conversão. |

**Proposta de modelagem.** Guardar um eixo e seções ordenadas ao longo dele. Uma via uniforme começa com uma seção. Para passar de duas faixas a uma, o perito escolhe o lado e arrasta duas alças para marcar o início e o fim da transição. A faixa que termina perde largura gradualmente até zero. No sentido inverso, a faixa nova cresce até a largura configurada. O projeto da etapa 1 deve abrir sem exigir que o perito redesenhe a via.

### Interação proposta

O perito arrasta uma alça entre as extremidades para curvar a via e usa controles de cada lado para acrescentar ou retirar faixas. O editor recalcula bordas e pintura em conjunto. Veículos e vestígios livres permanecem onde o perito os colocou.

A proposta combina a [alça de curva do Easy Street Draw](https://ww2.trancite.com/pdf/userguide_esd.pdf#page=52) com a [edição de faixas externas do FARO Zone 2D](https://knowledge.faro.com/Software/FARO_Zone/FARO_Zone/Release_Notes_for_FARO_Zone_2D).

## Mapas pelo navegador padrão

**Fluxo proposto para a fase 1.** Aproveitar a sessão que já estiver ativa no perfil padrão do navegador. O laWdo não precisa acessar cookies, senhas ou o histórico.

1. O perito informa latitude e longitude e escolhe Google Maps ou OpenStreetMap. Antes de abrir, mostrar o destino e avisar que as coordenadas poderão constar no histórico do navegador e da conta. Enviar somente a localização confirmada, sem identificadores da REP.
2. O navegador abre o ponto. O perito ajusta o enquadramento e volta ao laWdo. Ao acionar **Capturar região**, a janela do editor sai da frente para que o perito selecione o trecho visível, preservando os créditos e evitando dados pessoais da conta.
3. O recorte retorna à prévia. Também é possível usar **Win + Shift + S** e colar com **Ctrl + V** ou abrir um arquivo local. Validar tipo, tamanho e dimensões. Permitir conferir a imagem, registrar fonte e data da consulta e confirmar a substituição do fundo.
4. O perito posiciona, redimensiona e trava o fundo antes de desenhar. A colagem só atua com foco no croqui. Cancelar, receber conteúdo inválido ou falhar ao abrir o navegador preserva o trabalho anterior.

**Privacidade da captura integrada.** Iniciar apenas por ação explícita. Limitar a operação a uma seleção, sem monitoramento contínuo. Descartar dados temporários da tela após o recorte ou cancelamento. Somente o recorte confirmado entra no projeto. Restaurar o foco do editor mesmo em caso de erro. Se a captura estiver indisponível, explicar como colar ou abrir um arquivo.

**Integração proposta.** Seguir o [exemplo do NotebookLM](../../src/main/ipc/handlers/notebooklm.handlers.ts) para abrir o navegador. O canal tipado `croqui:abrirMapa` exige sessão, valida provedor e intervalos de coordenadas e monta o endereço HTTPS no processo principal. Recusar URLs arbitrárias e omitir coordenadas dos logs. Manter o editor utilizável offline.

### Condições por fonte

- [Google Maps por link](https://developers.google.com/maps/documentation/urls/get-started) dispensa chave. As [diretrizes do Google](https://about.google/brand-resource-center/products-and-services/geo-guidelines/) admitem capturas para adicionar gráficos e rótulos em outro programa, com créditos visíveis e sem alterações substanciais. Verificar o uso pretendido no laudo e distinguir anotação de reprodução da malha viária. A sessão autenticada não amplia a licença.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) oferece cartografia com atribuição. Na reprodução impressa, prever o crédito aos contribuidores e o endereço de licença conforme as orientações da fonte.
- Uma futura integração direta pela [Google Maps Platform](https://cloud.google.com/maps-platform/terms) exigiria análise própria das restrições de armazenamento e criação de derivados. O fluxo pelo navegador independe dessa API.

## Catálogo inicial com expansão gradual

A primeira entrega cobre todos os grupos abaixo. Novas variações serão incorporadas gradualmente. Nos veículos, o perito poderá ajustar cor, orientação, tamanho e identificação.

| Grupo | Elementos da primeira entrega |
| --- | --- |
| Vias | Trecho reto ou curvo, entroncamento em T e cruzamento de quatro braços |
| Veículos em vista superior | Automóvel, caminhonete, motocicleta, bicicleta, ônibus, caminhão e carreta |
| Pessoas | Pedestre e vítima em posição de repouso |
| Vestígios | Detritos isolados ou dispersos, marcas de frenagem e sulcagem |
| Superfícies | Asfalto, terra, calçada e vegetação |
| Sinalização horizontal | Linhas contínuas, seccionadas e duplas, faixa de pedestres, retenção e setas de direção |
| Sinalização vertical | Parada obrigatória, preferência, velocidade máxima editável e sentido proibido |
| Outros elementos | Semáforo, poste, árvore, muro, meio-fio e defensa |
| Referências e anotações | Norte, legenda, identificação de veículos e posições, trajetória, ponto de impacto, balões, setas, circunferências e cotas vinculadas |

## Saída para A4

**Decisão.** Disponibilizar PNG e PDF A4 desde a fase 1. Ambos respeitam a escolha de incluir ou omitir o fundo. Exportar não substitui o salvamento do projeto editável.

**Verificação proposta.** Exportar a mesma cena nos dois formatos, com e sem fundo. Conferir em uma folha A4 se as cotas, a legenda e os créditos aplicáveis aparecem sem cortes. Avaliar o reúso do [serviço de preparação do PDF](../../src/main/services/pdf-prontidao.service.ts) para aguardar fontes e imagens antes da impressão, sem exigir uma REP.

**Proposta.** Oferecer dois enquadramentos para a figura. Usar 16 × 12 cm em paisagem como padrão para deixar espaço para texto e legenda. Oferecer 16 × 22 cm em retrato para trechos longos. Gerar o PNG com resolução equivalente a 300 ppp nessas dimensões e conferir a largura útil quando as margens do laudo mudarem.

O [perfil padrão de figuras](../../src/shared/types/imagem-laudo.types.ts) limita o lado maior a 1024 pixels e usa qualidade JPEG 62. Verificar cotas, linhas tracejadas e créditos no PDF do laudo concluído, inclusive com fundo. O PNG original pode conter detalhes que se perdem na redução.

## Vários croquis independentes por laudo

**Decisão.** O perito pode criar, duplicar, editar e inserir vários croquis no mesmo laudo. Por exemplo, pode duplicar a visão geral de um cruzamento para detalhar as marcas de frenagem. Alterar a via, as cotas ou o fundo do detalhe preserva a visão geral.

Cada cópia recebe identidade própria, independente do identificador da imagem renderizada. Ao aplicar uma edição, atualizar a figura correspondente na mesma posição, mantendo a legenda. Ao concluir, conservar no laudo apenas as imagens finais. Arquivos editáveis salvos separadamente pelo perito permanecem intactos.

### Persistência e restauração propostas

| Operação | Resultado esperado |
| --- | --- |
| Duplicar | Copiar a cena com novo identificador de croqui. Resolver todas as âncoras dentro da cópia. Começar um histórico de edição próprio, sem vínculo com a figura original. |
| Inserir ou atualizar | Reusar a inserção no cursor ou a substituição da [página de laudos](../../src/renderer/pages/LaudosPage.tsx). Revalidar laudo, sessão, editor e alvo depois de cada espera assíncrona. Se o alvo mudou, manter o rascunho e pedir nova seleção. |
| Salvar | Gravar automaticamente a revisão do rascunho, separada da revisão aplicada à figura. Associar a revisão aplicada à imagem correspondente no HTML salvo. Preservar a associação anterior até confirmar a gravação. Proteger rascunhos e operações de desfazer da limpeza de imagens sem referência. |
| Restaurar | O [importador de BKP](../../src/main/services/laudo-bkp.service.ts) recria os IDs das imagens. Remapear os vínculos no mesmo processo, inclusive após ajustes que geram uma imagem derivada. Aceitar backups antigos sem croquis. |
| Concluir | Preservar a última revisão aplicada a cada figura. Se houver pendências, permitir confirmar o descarte em conjunto. Remover as cenas internas somente após conclusão bem-sucedida. Reabrir o laudo mantém apenas as figuras. |

**Teste de aceitação.** Criar A e duplicar como B. Mover um veículo de B, salvar, fechar, restaurar o BKP e alterar uma cota de A. Verificar que cada figura mantém posição, legenda e conteúdo próprios. Simular falha na conclusão e conferir que ambas continuam editáveis. Repetir com êxito e conferir que apenas as figuras permanecem.

## Organização técnica proposta

### Motor de desenho

| Alternativa | Integração e manutenção | Tamanho, licença e riscos |
| --- | --- | --- |
| SVG nativo | React 19 pode representar cada objeto como elemento vetorial. Facilita a inspeção de curvas e texto. Exige implementar alças, seleção múltipla e conversão para PNG. | Sem pacote gráfico adicional. Medir o custo de muitos elementos no DOM, especialmente detritos. Restringir a geração a formas internas. |
| Canvas 2D nativo | Uma superfície de desenho controlada pelo editor. Exige implementar a identificação do objeto sob o ponteiro, as transformações e o redesenho seletivo. | Sem pacote adicional. Maior volume de lógica gráfica própria para manter e testar. |
| Konva com react-konva | Objetos, camadas, eventos e transformações prontos para integração com React. A geometria viária, as âncoras e as medidas continuam no domínio do croqui. | Bibliotecas MIT. Acrescentam dependências e exigem conferir as versões de React e React DOM. Carregar sob demanda e importar apenas as formas necessárias. |

**Recomendação para a etapa 1.** Avaliar [Konva](https://github.com/konvajs/konva) com a [integração React](https://github.com/konvajs/react-konva) pelo ganho em seleção e manipulação. Conferir as [dependências declaradas](https://github.com/konvajs/react-konva/blob/master/package.json) contra o lockfile antes de instalar. Usar um documento próprio para permitir trocar o motor sem converter projetos. Considerar SVG nativo se o custo de integração superar o ganho.

**Verificação antes de ampliar o catálogo.** No Electron empacotado, medir o acréscimo em bytes no pacote inicial e no módulo sob demanda, tempo de abertura, memória e fluidez ao arrastar uma curva com cotas e centenas de fragmentos. Comparar a mesma cena e máquina. Nenhum tamanho ou desempenho foi medido no planejamento. Validar todos os recursos com a CSP vigente, sem dependência de CDN. Separar fundo, cena e controles de seleção para evitar redesenhar o fundo a cada movimento e excluir controles das exportações.

### Arquivos e responsabilidades

| Responsabilidade | Arquivos e limites |
| --- | --- |
| Entrada | Registrar a página sob demanda em `src/renderer/App.tsx` e `lib/menu-config.ts`. Criar `pages/CroquiPage.tsx` e `components/croqui/FerramentaCroqui.tsx` seguindo a separação da [página de Projéteis](../../src/renderer/pages/ProjeteisPage.tsx). |
| Editor | Em `src/renderer/components/croqui/`, separar ferramentas de seleção, histórico, geometria das vias, catálogo de trânsito, vínculos, fundo e exportação. O núcleo trabalha com cenas e objetos, sem depender dos códigos de exame. |
| Contrato | Em `src/shared/types/croqui.types.ts`, definir o documento versionado e os contratos de IPC. Manter elementos de interface, APIs do sistema e objetos do motor gráfico fora do documento. |
| Arquivos e impressão | Criar `src/main/ipc/handlers/croqui.handlers.ts` e `src/main/services/croqui.service.ts`. Registrar os canais e atualizar `src/preload/index.ts` e `src/preload/types.ts`. Usar sessão autenticada, diálogos nativos e validação em cada fronteira. Fase 1 sem alteração de banco. |
| Laudo | Na fase 2, compor a ferramenta em modal pelo trilho de `PainelLateralRedimensionavel.tsx`. Normalizar o código da REP. Isolar a coordenação em um hook da página. Preservar o editor montado e devolver o foco ao fechar. |
| Banco | Na fase 2, propor tabela por croqui com laudo, revisão, cena e referência à imagem. Manter os ajustes fotográficos separados. Em [database/index.ts](../../src/main/database/index.ts), incrementar a versão vigente, incluir a migração em `applyMigrations` e integrá-la a `checkAndApplyMigrations`. Cobrir BKP do laudo e backup completo do usuário. |

### Documento e comandos

**Arquivo de projeto.** Proposta de arquivo único com versão, identificador, enquadramento, camadas ordenadas, objetos com IDs locais, parâmetros geométricos, estilos e recursos incorporados quando autorizados. Guardar cada imagem uma vez e referenciá-la por ID. Não guardar credenciais, histórico de comandos nem URLs executáveis. Validar tamanho, dimensões, números finitos, tipos, IDs e vínculos antes de trocar a cena. Rejeitar versões futuras com orientação clara. Gravar em arquivo temporário e substituir o destino somente após sucesso.

**Cota vinculada.** Uma extremidade pode apontar para a roda de V1 e a outra para um poste. Ao mover V1, a linha acompanha a roda e conserva o texto digitado, por exemplo “3,20 m”. Ao remover o veículo, oferecer manter o ponto livre ou remover a cota junto. Desfazer restaura o vínculo.

**Histórico e atalhos.** Um arraste completo gera uma operação. Usar Ctrl+Z e Ctrl+Y para desfazer e refazer, Ctrl+S para salvar no contexto ativo e Esc para cancelar a interação. Respeitar campos de texto e impedir que o laudo receba os mesmos comandos. Integrar a proteção de saída ao [contexto de alterações pendentes](../../src/renderer/contexts/AlteracoesPendentesContext.tsx). Falha ou cancelamento ao salvar mantém o trabalho aberto.

## Etapas de desenvolvimento

### Andamento (22/12/2026)

| Etapa | Situação |
| --- | --- |
| 1 | Implementada em **Ferramentas → Croqui** e registrada na branch `feature/croqui`. Aguarda a decisão sobre o motor. |
| 2 | Implementada e registrada na branch `feature/croqui`. Falta a conferência do perito. |
| 3 a 8 | Implementadas, verificadas no aplicativo não empacotado e testadas pelo desenvolvedor como primeira entrega. |

O código está no GitHub, na branch `feature/croqui`. Não há PR aberto para o `main`. Os testes de regressão, as specs e a revisão de segurança estão concluídos; ver [Verificação antes do PR](#verificação-antes-do-pr-22122026). O `npm run pack` não foi concluído por falta de espaço em disco.

**Entregue na etapa 1:** via reta ou curva com faixas por lado, automóvel, poste, cota vinculada, desfazer e refazer, projeto `.lawcroqui`, exportação em PNG e PDF A4 e aviso de alterações não salvas. O código está em `src/renderer/components/croqui/`, `src/shared/croqui/`, `src/shared/types/croqui.types.ts`, `croqui.service.ts` e `croqui.handlers.ts`.

**Pendente para encerrar a etapa 1:**

- [ ] Imprimir o PDF em A4 e conferir a legibilidade.
- [ ] Salvar, reabrir e exportar no executável com os diálogos reais.
- [ ] Decidir pela adoção do Konva.

**Pendente antes do PR:**

- [x] Testes de regressão: validação do documento, vínculos das cotas e da sinalização, histórico, geometria, gravação do arquivo, salvamento automático, BKP com croquis, conclusão e biblioteca de modelos.
- [x] [Spec](../16%20ferramentas/croqui_transito.md) em `spec/16 ferramentas/`, revisão de segurança Electron e cobertura no manifesto.

**Entregue na etapa 2:** cruzamentos em T e de quatro braços com ângulo, comprimento, faixas, largura, acostamento, canteiro, meio-fio, piso e pintura por braço; mudanças de faixa na via com alças de início e fim; e superfícies desenhadas por cantos (asfalto, terra, calçada e vegetação). O sentido é definido pela quantidade de faixas de cada lado; as setas de direção ficam para a etapa 4. O projeto continua na versão 1, e os salvos na etapa 1 abrem sem ajustes.

Verificado no Windows, no aplicativo não empacotado, com perfil isolado e diálogos simulados: os cenários de cruzamento e de afunilamento, desfazer e refazer, cancelamento com Esc, salvar, reabrir e exportar em PNG e PDF. Falta conferir a figura impressa em A4.

Os testes de regressão das transições de faixa, da junção dos braços e das superfícies estão concluídos.

**Limitação confirmada:** em curva cujo raio é menor que a meia largura da pista, as linhas internas de borda se cruzam e aparecem sobre o pavimento, inclusive em uma via de duas faixas com acostamento. A geometria continua finita e o arquivo abre normalmente; o desenho não foi alterado.

**Entregue nas etapas 3 a 5:** catálogo de veículos, pessoas, ponto de impacto, frenagem (simples ou em par), sulcagem, fragmentos e áreas de detritos; sinalização horizontal que pode ser vinculada à via (no miolo de um cruzamento, faixa de pedestres, retenção e seta nascem vinculadas e seguem para o braço ao serem arrastadas; linhas nascem soltas), placas, semáforo e objetos urbanos; balão, seta, circunferência, texto, trajetória, norte e legenda editável. Verificado em cenários isolados: vestígios independentes, pintura vinculada acompanhando a via, anotações presas seguindo o veículo, legenda persistida e PNG idêntico após reabrir.

**Entregue na etapa 6:** fundo por arquivo, por captura de tela com recorte ou por colagem; abertura do mapa no navegador padrão; ajuste de posição, tamanho, rotação, opacidade e trava; e escolha, a cada figura, de incluir ou não o fundo. A imagem fica incorporada ao projeto (`recursos`), sem metadados. Verificado com captura, navegador e diálogos simulados. **Não verificado:** captura real em vários monitores e escalas, abertura real do navegador e colagem pela área de transferência do Windows.

**Entregue na etapa 7:** botão **Croqui** na barra lateral do laudo para A410, A411, A460, A470 e A480 em elaboração; vários croquis por laudo (criar, duplicar, renomear e excluir); rascunho automático; **Inserir no laudo** e **Atualizar figura**, preservando posição e legenda.

- Banco: migration 54, com `croquis_laudo` (cena e revisão) e `croqui_figuras` (imagem gerada e revisão que ela representa). A situação de cada croqui é deduzida das imagens presentes no texto, inclusive as derivadas por recorte ou anotação; por isso desfazer no editor não exige ajuste no banco.
- Imagens: o painel não recebe versões antigas de um croqui. Com o croqui fora do texto, fica disponível só a mais recente.
- BKP do laudo: cada croqui é uma entrada `croquis/<id>.json`, com as imagens remapeadas na importação. Pacotes sem croquis preservam os rascunhos locais de um laudo em elaboração.
- Código: `croqui-laudo.service.ts`, `croqui-laudo.handlers.ts`, `EditorCroqui.tsx` (comum à ferramenta avulsa), `CroquiLaudoDialog.tsx` e `hooks/useCroquiLaudo.ts`.

Verificado em perfil isolado: croqui B duplicado de A, alterado e recuperado após encerrar o aplicativo; atualização só da figura de B; desfazer antes e depois de salvar; figura recortada com aviso antes de substituir; falha simulada ao gravar o rascunho com nova tentativa; BKP exportado e restaurado; modos documento único e por seções; e saída do laudo sem editar, sem falsa pendência.

**Não verificado na etapa 7:** executável empacotado, importação do BKP em outro computador e restauração pelo Google Drive.

**Entregue na etapa 8:** na conclusão ou entrega, o aviso de revisões passa a contar os croquis fora do laudo e os com alterações não aplicadas, com **Voltar à edição**, **Salvar como modelo** e a confirmação do descarte. Biblioteca pessoal de modelos em **Ferramentas → Croqui** e no editor do laudo, com prévia, miniatura, exportação e importação em `.lawmodelo`.

- Banco: migration 55, com `croqui_modelos` (um nome por usuário).
- Conclusão: os croquis do laudo são descartados na mesma transação que muda o status. Se ela falhar, rascunhos e figuras permanecem. Sem conseguir listar os croquis, a conclusão é bloqueada.
- BKP: importar um laudo concluído ou entregue não recria croquis. A biblioteca entra no backup do usuário e não entra no BKP do laudo.
- Código: `croqui-modelo.service.ts`, `croqui-modelo.handlers.ts`, `ModelosCroquiDialog.tsx`, `SalvarModeloDialog.tsx` e `PendenciasCroqui.tsx`.

Verificado em perfil isolado, com diálogos simulados: conclusão cancelada, falha simulada no banco, conclusão e reabertura; falha ao salvar modelo com nova tentativa; nome repetido; arquivo inválido; uso do modelo com a cota acompanhando o veículo; duas cópias independentes; importação em outro perfil sem o arquivo de origem; backup completo criado e restaurado; uso do modelo em outro laudo, com o laudo concluído e o modelo intactos; e atualização de um banco rebaixado para a versão 53.

**Atenção na publicação:** backups completos criados antes desta atualização não podem ser restaurados depois dela, porque o [serviço de backup](../../src/main/services/backup.service.ts) exige o mesmo schema. A regra já existia e vale para qualquer migration; convém gerar um backup novo após atualizar. Além disso, o `.bkp` ou a cópia no Drive de um laudo em andamento com croquis não abre em versões anteriores do laWdo.

**Não verificado na etapa 8:** executável empacotado e diálogos reais de arquivo.

### Verificação antes do PR (22/12/2026)

- **Testes:** `croqui-documento`, `croqui/geometria`, `croqui/edicao`, `croqui/laudo`, `croqui-arquivo` e `croqui-laudo.integration`. Diálogos, captura e editor de laudos são simulados; o banco é SQLite real.
- **Correção encontrada pelos testes:** arrastar até a ponta da via uma linha vinculada desenhada contra o sentido do eixo gerava posição inválida, e o croqui não podia mais ser salvo. Corrigido em `vinculos.ts`.
- **Segurança Electron:** os canais do croqui exigem sessão, o renderer não informa caminhos, o endereço do mapa é montado no main, a captura só ocorre por ação do perito e o PDF usa CSP restrita. Nenhuma permissão nova no renderer. Os canais de arquivo do projeto e da exportação não reconferem a sessão depois do diálogo do sistema, como fazem os de modelos.
- **Specs:** nova `croqui_transito.md` e revisão de ilustrações, ciclo de vida do laudo, padrão de elaboração, componentes de layout, backup do usuário, segurança Electron, projéteis e manifesto.

**Depende do perito:** imprimir o PDF em A4, decidir pelo Konva, liberar espaço em disco para o `npm run pack` e conferir no executável os diálogos reais, a captura em vários monitores e a colagem. Também não foram verificados a abertura real do navegador, o BKP em outro computador e a restauração pelo Google Drive.

### Etapa 1 — Núcleo funcional em Ferramentas

**Recomendação técnica — avaliar primeiro Konva com `react-konva`.** Usar a biblioteca para desenhar, selecionar e transformar objetos. Manter a geometria das vias, os vínculos das cotas e o formato do projeto em código próprio do laWdo. Assim, trocar o motor gráfico preserva os projetos já salvos.

Antes da entrega pública da fase 1, avaliar um acidente em uma curva com um automóvel e um poste. O objetivo é verificar se o desenho responde bem aos ajustes, se os vínculos sobrevivem à reabertura e se a figura fica legível no papel.

| Ação do perito | Critério de aceite |
| --- | --- |
| Usar zoom, deslocar a vista e retornar ao enquadramento A4 | A navegação preserva a posição dos objetos e o recorte de exportação. |
| Selecionar, mover, girar, redimensionar, duplicar e excluir um automóvel ou poste | A cópia é independente. Desfazer e refazer restauram o estado esperado. |
| Desenhar uma via de duas faixas, curvá-la e acrescentar uma faixa | Bordas e pintura acompanham a curva. Desfazer e refazer recuperam cada configuração. |
| Posicionar e girar V1, ligar uma roda ao poste e digitar “3,20 m” | A linha acompanha a roda ao mover ou girar V1. O valor digitado permanece igual. |
| Salvar, fechar e reabrir o projeto local | A cena continua editável. Mover V1 novamente confirma que a cota mantém o vínculo. |
| Exportar PNG e PDF A4 sem fundo | A curva, o veículo e a medida aparecem inteiros e legíveis nos dois arquivos, sem alças de edição. |

**Decisão ao final da etapa 1.** Registrar os resultados das [verificações do motor de desenho](#motor-de-desenho) e justificar a escolha antes de ampliar o editor. Confirmar a adoção de Konva se a integração com React 19 e a CSP vigente funcionar no Electron empacotado, a manipulação permanecer fluida e as exportações preservarem a legibilidade. Se houver limitações relevantes, comparar SVG nativo no mesmo cenário antes de decidir.

O catálogo completo e os fundos entram depois da etapa 1, ainda na fase 1.

#### Resultados das verificações (22/12/2026)

Verificados no Windows, com perfil isolado. A tabela traz as medições no executável de `npm run pack`.

| Verificação | Resultado |
| --- | --- |
| Pacote inicial do renderer | JavaScript principal +1,4 kB; CSS +0,5 kB. |
| Módulo sob demanda | 320 kB (100 kB gzip), com o editor e o Konva. |
| Primeira abertura do editor | 119 a 168 ms em duas execuções. |
| Memória | +49 a +59 MB com 305 objetos (soma do conjunto de trabalho dos processos). |
| Arraste da curva com uma cota e 305 objetos | Quadros com mediana de 17,4 a 17,7 ms, percentil 95 de 18,4 ms e máximo de 19 ms. |
| CSP vigente | Sem erros no console; a figura é gerada pelo canvas. |

Os fragmentos ainda não existem no catálogo: a carga usou postes.

No aplicativo **não empacotado**, com os diálogos de arquivo simulados, foram verificados salvar, reabrir, cancelamento e falha de gravação, e a exportação: PNG de 1890 × 1417 e 1890 × 2598 px e PDF A4 de uma página nos dois enquadramentos. O PNG não muda com o zoom ou o deslocamento da vista. Falta repetir esse fluxo no executável com os diálogos reais.

**Recomendação:** manter Konva com `react-konva`, sem comparar SVG nativo. A decisão depende de o perito conferir a legibilidade em uma impressão A4.

### Etapa 2 — Vias, cruzamentos, superfícies e transições de faixa

Reaproveitar o trecho editável da etapa 1 em modelos de entroncamento em T e cruzamento de quatro braços. Permitir ajustar ângulo, sentido, largura, faixas por braço, acostamento, canteiro, meio-fio e pintura. Delimitar áreas de asfalto, terra, calçada e vegetação. Os cruzamentos usam modelos prontos nesta etapa.

**Cruzamento.** Montar um T oblíquo entre uma estrada de terra e uma via asfaltada. Alargar apenas o acesso lateral. Conferir que a junção se ajusta, que a pintura do acesso termina no encontro e que os objetos livres mantêm a posição.

**Afunilamento e alargamento.** Na mesma via, passar de duas faixas para uma e depois voltar a duas. Conferir que a divisória desaparece no trecho de faixa única e reaparece na abertura. Mover uma transição deve preservar a outra. Verificar o resultado ao desfazer, refazer, salvar, reabrir e exportar.

### Etapa 3 — Veículos, pessoas e ferramentas especializadas para vestígios

Completar os veículos e as pessoas do catálogo inicial. Permitir posicionar, orientar e identificar cada pessoa e marcar o ponto de impacto. As medidas digitadas pelo perito permanecem independentes das dimensões desenhadas.

| Ferramenta | Comportamento |
| --- | --- |
| Frenagem | Traçar uma marca simples ou gerar um par paralelo com afastamento ajustável. Editar a largura, a curvatura e as extremidades de cada marca individualmente. |
| Sulcagem | Desenhar um traçado irregular e ajustar seus pontos e espessura. |
| Detritos | Inserir fragmentos isolados ou distribuí-los em uma área com quantidade, tamanho e dispersão configuráveis. Permitir reposicionar cada fragmento. |

**Critério de aceite.** Representar uma colisão entre automóvel e motocicleta após um afunilamento. Encurtar apenas uma marca do par, ajustar um ponto da sulcagem e mover um fragmento. Reposicionar a motocicleta sem deslocar os vestígios. Conferir que as posições e os ajustes individuais se mantêm ao reabrir e exportar, sem gerar outra distribuição de detritos.

### Etapa 4 — Sinalização e objetos urbanos

Completar a sinalização e os objetos urbanos do catálogo inicial. O perito pode vincular ou desvincular cada elemento de sinalização horizontal. A pintura vinculada acompanha a geometria da via. Placas, semáforos e objetos urbanos permanecem independentes da via.

**Critério de aceite.** Inserir uma faixa de pedestres vinculada, uma linha de retenção livre e uma placa de parada. Ao alargar o acesso, apenas a faixa acompanha a largura da pista. Desvincular a faixa sem deslocá-la ou redimensioná-la. Salvar, reabrir e alterar a largura da pista novamente. Os três elementos devem manter a posição e as dimensões.

### Etapa 5 — Anotações, cotas e legenda automática personalizável

Ampliar a cota da etapa 1 com balões, setas, circunferências, texto livre, trajetórias e indicação do norte. Permitir vincular a ponta de uma seta a um objeto e ajustar o texto separadamente para evitar sobreposições.

**Legenda do croqui.** O sistema sugere identificadores e gera a legenda. O perito pode alterar códigos, descrições, ordem e visibilidade de cada item. Ocultar uma entrada na legenda mantém o objeto no desenho. A legenda interna é independente da legenda da figura no laudo.

**Critério de aceite.** Ligar a motocicleta V2 a um poste com uma cota de 3,20 m. Mover a motocicleta e conferir que a seta e a cota acompanham o veículo sem alterar a medida. Renomear V2 para M1 e verificar a atualização no balão e na legenda. Reordenar as entradas, ocultar uma delas, salvar e reabrir. Conferir no PNG e no PDF a identificação, as descrições personalizadas, a ordem e a visibilidade escolhidas.

### Etapa 6 — Fundos, mapas, captura integrada e colagem manual

Integrar o fluxo de [mapas pelo navegador padrão](#mapas-pelo-navegador-padrão) à importação de imagens locais. Permitir ajustar posição, tamanho, rotação, opacidade e bloqueio do fundo. Separar a visibilidade durante a edição da escolha de incluir a imagem na exportação.

**Critério de aceite.** Importar uma fotografia aérea autorizada, alinhá-la à via e travá-la. Conferir que cancelar a captura preserva a foto. Testar o recorte em monitores com escalas diferentes e comparar a região selecionada à prévia. Colar outra imagem e confirmar a troca. Reabrir o projeto offline e exportar com e sem o fundo, mantendo as mesmas posições, cotas e legenda.

### Etapa 7 — Rascunho automático e atualização manual da figura

Na fase 2, salvar automaticamente cada [croqui vinculado ao laudo](#vários-croquis-independentes-por-laudo). Com o croqui em foco, Ctrl+S antecipa a gravação do rascunho. Apenas **Inserir** ou **Atualizar figura** altera o conteúdo do laudo. Esta regra não muda o salvamento em arquivo da ferramenta independente.

**Critério de aceite.** Editar a cópia B, fechar e reabrir o aplicativo. Recuperar a edição sem alterar A nem a figura já inserida de B. Indicar que há alterações por aplicar. Atualizar B e conferir que apenas essa figura muda, preservando legenda e posição. Se o salvamento falhar, manter a edição aberta, avisar e oferecer nova tentativa.

### Etapa 8 — Conclusão do laudo e modelos reutilizáveis

**Decisão.** Aguardar as gravações em andamento. Se houver croquis nunca inseridos ou alterações ainda não aplicadas, informar a quantidade de cada tipo e oferecer **Voltar à edição**, **Salvar como modelo** e **Concluir e descartar pendências**. Uma única confirmação permite prosseguir. A conclusão preserva as figuras já inseridas, sem aplicar edições nem inserir rascunhos automaticamente.

**Salvar como modelo.** Antes de concluir, permitir ao perito escolher um croqui e salvar uma cópia reutilizável, independente do laudo e da REP. Abrir o modelo cria um novo croqui. Salvar um modelo não confirma o descarte das pendências. Se a gravação falhar, preservar o rascunho e oferecer nova tentativa.

**Modelo completo.** Preservar o croqui editável inteiro, inclusive camadas ocultas, fundo autorizado, veículos, pessoas, vestígios, cotas, anotações, legenda e vínculos entre objetos. Exportar a figura sem fundo não remove a imagem do modelo.

**Proteção proposta.** Mostrar uma prévia da revisão que será salva quando o rascunho difere da figura inserida. Ao reutilizar, lembrar que textos, medidas e imagens podem conter dados do caso anterior.

**Critério de aceite.** Testar um laudo com uma figura alterada e um croqui nunca inserido. Cancelar a conclusão ou simular falha e verificar que os dois rascunhos continuam recuperáveis. Após confirmar e concluir com êxito, conferir que permanece a figura anterior. Abrir o modelo em outro laudo e mover um veículo. A cota deve acompanhar o veículo na cópia, preservando o modelo e a figura do laudo concluído.

### Biblioteca interna e arquivos externos

**Decisão.** Disponibilizar os modelos completos em **Ferramentas** e no editor vinculado ao laudo. O perito pode guardar um modelo na biblioteca interna, exportá-lo para um arquivo e importá-lo em outro computador. O modelo permanece disponível após a conclusão do laudo de origem.

**Organização proposta.** Na etapa 8, guardar os modelos por usuário, com nome, miniatura e data de alteração. Usar o formato versionado do projeto tanto na biblioteca como no arquivo portátil. Validar a importação antes de gravar. Em caso de nome repetido, sugerir uma cópia, preservando o existente. A biblioteca não depende do caminho do arquivo importado.

**Backup.** O [serviço de backup](../../src/main/services/backup.service.ts) filtra imagens conforme as referências dos laudos. Manter os recursos da biblioteca independentes dessa limpeza e incluí-los no backup do usuário. O BKP de um laudo não deve levar a biblioteca inteira. Testar a restauração com um modelo cujo laudo original já foi concluído e sem acesso ao arquivo externo.

**Critério de aceite.** Exportar um modelo com foto autorizada, cotas e legendas. Importar em outro perfil de teste, remover o acesso ao arquivo de origem e criar dois croquis. Alterar um deles, reabrir o outro e conferir que tanto o modelo como a segunda cópia permanecem intactos.

## Validação e documentação previstas

As etapas 1 a 6 entregam a ferramenta independente. As etapas 7 e 8 dependem do arquivo versionado, da exportação e dos vínculos já validados. Antes de integrar com o laudo, conferir um croqui da etapa 1 no editor completo e uma impressão A4 com cotas, legenda e fundo.

- **Geometria e edição.** Cobrir curvas fechadas, transições consecutivas, desvinculação, duplicação, desfazer e refazer. Verificar que deslocar a vista não modifica o projeto.
- **Arquivos e IPC.** Exercitar versões incompatíveis, arquivo truncado, dimensões excessivas, referências inválidas, falta de espaço e cancelamento. Preservar a última gravação válida. Testar captura em escalas diferentes sem dados periciais reais.
- **Laudo e recuperação.** Testar troca de sessão durante a inserção, falha de gravação automática, restauração, conclusão e reabertura. No Electron, abrir e sair sem editar e verificar que não aparece falsa pendência.
- **Fluxo do repositório.** Durante a implementação, executar type-check e lint e, para banco ou IPC, a suíte de testes. Quando o comportamento estabilizar, apresentar para aprovação os testes de regressão e as specs antes do PR.
- **Specs previstas.** Propor uma spec própria em `spec/16 ferramentas/` e revisar [ilustrações](../03%20laudo/fluxo_ilustracao.md), [backup do usuário](../14%20backup/backup_usuario.md), [segurança Electron](../15%20seguranca/seguranca_electron.md) e cobertura no manifesto de specs.
