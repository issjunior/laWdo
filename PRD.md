# PRD - Product Requirements Document: laWdo

## 1. Visão Geral do Produto

O **laWdo** é uma aplicação desktop nativa em **Electron** para Peritos Criminais da Polícia Científica. Opera com dados locais, prioriza continuidade de trabalho sem rede e reúne gestão de Requisições de Exame Pericial (REP), elaboração de laudos e assistência por Inteligência Artificial.

## 2. Objetivos Estratégicos

- **Edição Avançada:** Oferecer um editor Rich Text (TinyMCE) modular e segmentado por seções.
- **Gestão de Mídias:** Otimizar o manuseio de imagens locais, garantindo organização e numeração automática de figuras.
- **Automação Inteligente:** Integrar modelos de linguagem (LLMs) para revisão de texto e descrição técnica de evidências fotográficas.
- **Portabilidade de Dados:** Manter a base de dados em SQLite e imagens apartadas, com backup local cifrado, transporte individual de laudos e cópias cifradas de laudos no Google Drive.
- **Evolução Segura:** Distribuir versões assinadas e verificáveis, com atualização guiada, preservação das alterações pendentes e backup prévio quando necessário.

## 3. Público-Alvo

- Peritos Criminais.

## 4. Requisitos Funcionais (FR)

### FR1: Gestão de Acesso e Perfil

- **Fluxo de Primeiro Acesso:** Configuração inicial de dados do perito (Nome, Matrícula, Lotação).
- **Autenticação Local:** Login com usuário e senha criptografada.
- **Perfil do Usuário:** Gerenciamento de dados institucionais e configuração de pastas de exportação.

### FR2: Cadastros Estruturais

- **Solicitantes:** Cadastro de Delegacias, Varas e outros órgãos requisitantes com formulários reutilizáveis (quick-create inline nos formulários de REP).
- **Tipos de Exame:** Definição de categorias de perícia (Ex: Homicídio, Trânsito) com formulários reutilizáveis (quick-create inline nos formulários de REP).
- **Templates de Laudo:** Criação de modelos reutilizáveis com seções pré-definidas (Preâmbulo, Histórico, Exames, Conclusão).

### FR3: Gestão de REPs (Requisição de Exame Pericial)

- **Registro de REP:** Captura de dados de acionamento, envolvidos, lacres de entrada/saída, localização com inputs personalizados a depender do tipo de exame (campos dinâmicos por categoria de exame, reutilização de formulários de Solicitante e Tipo Exame via quick-create dialogs).
- **Consulta GDL:** Consulta somente leitura à GDL, na rede institucional, para preencher dados da REP com normalização por natureza de exame (B-601, B-602, I-801 e balística), revisar peças e importar imagens selecionadas sem persistir miniaturas temporárias como evidência final.
- **Minhas REPs:** Listagem opcional das REPs do perito na GDL, desativada por padrão. Ao ativá-la, a consulta de detalhes pode marcar REPs como “Laudo em Execução”, exceção temporária até haver endpoint de listagem sem esse efeito.
- **Indicadores:** Dashboard com indicadores de REPs pendentes, em andamento e concluídas e outros indicadores de produtividade.
- **Timeline Dual-Track:** Linha do tempo de trilha dupla (REP azul + Laudo violeta) com eixo cronológico compartilhado, conexões direcionais entre eventos, trilha fantasma para períodos sem laudo e acesso via ícone em tabelas de REPs, Laudos e aba dedicada na página de Logs.
- **Ciclo de Vida:** Rastreamento completo do ciclo de vida da REP (Pendente → Em Andamento → Concluído) e Laudo (Em andamento → Concluído → Entregue) com ícones visuais de status nas tabelas.

### FR4: Editor de Laudos (O Coração do Sistema)

- **Estrutura Modular:** Edição do laudo em documento único (padrão) ou por seções independentes baseadas no template.
- **Rich Text Editor:** Suporte a formatação avançada, tabelas e listas via TinyMCE.
- **Área de Trabalho:** Trilho permanente à direita com docks redimensionáveis e mutuamente exclusivos para Assistente IA e Ilustrações, sem sobrepor ou desmontar o editor. O conteúdo do laudo acompanha a rolagem da página; docks permanecem visíveis e se recolhem quando a largura não preserva o editor.
- **Ferramentas Auxiliares:** Identificação de projéteis por medidas, com catálogo distribuído e cadastros locais, disponível pelo menu lateral e, nos laudos da família B, em modal no trilho do editor, sem alterar o laudo. Croqui ilustrativo, sem escala, de acidentes de trânsito, com vias, veículos, vestígios, cotas digitadas pelo perito e imagem de fundo opcional; no menu lateral salva projeto editável e exporta PNG e PDF A4, e nos laudos A410, A411, A460, A470 e A480 em andamento insere ou atualiza a figura no texto, com biblioteca pessoal de modelos.

### FR5: Gestão de Ilustrações

- **Inserção de Imagens:** Upload de fotos locais para o diretório do laudo.
- **Edição de Imagem:** Recorte, giro, espelhamento, luz e cor, marcações e textos em cada figura, com a foto original preservada durante a elaboração e nota opcional de tratamento abaixo da legenda.
- **Placeholders de Imagem:** Inserção de figuras dummy (SVG placeholder) substituíveis por imagens reais via clique direto no editor ou via painel de ilustrações.
- **Legendas Automáticas:** Sistema de numeração sequencial (Figura 1:, Figura 2:) com legendas.
- **Seção de Ilustrações:** Geração automática de uma seção Ilustração se caso o usuario optar pelo uso de inserçao automática de figuras no laudo.
- **Painel de Ilustrações:** Modo híbrido em dock/pop-out, com largura integrada e dimensões da janela persistidas, sincronização via IPC e coexistência com a janela destacada do Assistente IA.

### FR6: Sistema de Placeholders

- **Substituição Dinâmica:** Uso de tags como `{{numero_rep}}` e `{{perito_nome}}` no texto.
- **Placeholders Customizados:** Interface com layout 2-painéis (árvore hierárquica de categorias + DataTable de placeholders) com suporte a subcategorias aninhadas (parent_id), ordenação drag-and-drop, cores e ícones por categoria.
- **Resolução para IA:** No envio integral, os valores atuais dos placeholders são apresentados à IA em contexto textual somente para leitura, sem alterar o HTML nem expor seus marcadores; no modo protegido, esse contexto não é enviado.

### FR7: Assistente IA

- **Provedores Múltiplos:** Suporte a Groq e Google Gemini, com catálogo compartilhado de modelos, capacidades de visão, limites e orçamento de contexto. O provedor e o modelo padrão e as chaves independentes são configurados na página Modelos de IA; no painel, o modelo pode ser trocado entre os provedores com chave salva.
- **Painel Único:** Assistente disponível como dock direito redimensionável ou janela destacada reencaixável, com o mesmo contexto, histórico, progresso, confirmação e operação ativa.
- **Consultas Fundamentadas:** Perguntas sobre seção ou documento completo retornam evidências navegáveis, estado de suficiência ou conflito e recomendação; consultas insuficientes podem escalar para o documento completo preservando a pergunta.
- **Seleção Resiliente de Modelo:** Modelos são agrupados por perfil de velocidade/precisão e têm disponibilidade explícita. Indisponibilidade, chave ausente ou incompatibilidade preservam pergunta e escopo para escolha segura de alternativa.
- **Transformações Controladas:** Revisão gramatical, linguagem técnico-pericial, clareza, resumo, expansão e reescrita livre somente sobre o trecho selecionado. Respostas e descrições podem ser inseridas na posição do cursor no momento do clique.
- **Conversa por Laudo:** A conversa de um laudo em andamento é salva no computador, sem cifragem, até a conclusão, e acompanha o backup completo e as cópias cifradas previstas em FR8.
- **Aplicação Segura:** Cada proposta permanece ligada ao alvo e ao fingerprint de origem, passa por comparação lado a lado e só altera fragmentos textuais. A estrutura HTML, figuras, formatação e tokens protegidos são revalidados, e a aplicação usa uma única operação de undo sem salvar automaticamente.
- **Laudos Grandes:** Planejamento determinístico e processamento sequencial em lotes, com confirmação prévia, progresso, cancelamento, retomada temporária após falha e entrega atômica sem alteração parcial do documento.
- **Descrição de Imagens:** O renderer envia apenas os IDs do laudo e da imagem persistida. O main valida pertencimento, formato, tamanho e suporte do modelo. A descrição pode ser copiada ou inserida no laudo por escolha do perito; a legenda gerada é aplicada à figura quando o documento não mudou, com opção de desfazer.
- **Preferências e Privacidade:** Perfil local de tom, detalhamento e instruções personalizadas. A preferência `Enviar conteúdo integralmente` decide entre envio de texto/imagem ou mascaramento; a voz do ditado é sempre enviada sem mascaramento. Chaves permanecem protegidas no main e conteúdo pericial não entra em logs.
- **Segurança da Sessão:** IPC tipado e validado, operação vinculada ao renderer proprietário, revisão monotônica entre editor e janela e URL destacada contendo somente o identificador da sessão.

### FR8: Exportação e Auditoria

- **Múltiplos Formatos:** Geração de PDF, DOCX (Word) e ODT (LibreOffice).
- **Configuração de PDF:** Personalização de cabeçalho institucional (texto, imagem, alinhamento) e margens da página via páginas dedicadas (CabecalhoPage, MargensPage).
- **Log de Auditoria:** Registro de login, exclusões, backup/restauração e transições de status de REPs e Laudos com snapshot antes/depois na tabela `logs_auditoria`. Logs de sistema em JSON estruturado com filtro por módulo e viewer com abas Sistema/Auditoria.
- **Backup/Restauração:** Arquivo `.lawdo-backup` cifrado por senha, nas modalidades Completo (banco e imagens utilizadas) e Configuração (estruturas de trabalho, preferências e perfil), com prévia e restauração autenticadas. Login, e-mail e senha local não são transportados; chaves de IA e credenciais GDL viajam cifradas no arquivo.
- **Transporte de Laudo:** Exportação e importação individual de um laudo em arquivo `.bkp` cifrado por senha própria, com sua REP, estrutura incorporada, imagens necessárias e, em laudo em andamento, a conversa do Assistente IA quando incluída, com prévia e confirmação.
- **Cópias no Google Drive:** Cópias cifradas de laudos em conta institucional, com envio manual ou automático na conclusão, uma cópia por REP entre computadores, prévia, restauração e acesso à pasta no Drive.

### FR9: Wizard de Peças e Laudo Assistido

- **Modo Wizard:** Alternativa ao modo Template para criação de laudos. O perito responde perguntas em cascata (árvore de decisão) e o sistema monta o laudo automaticamente com peças de texto pré-cadastradas inseridas nas seções corretas.
- **Editor de Wizard:** Interface visual para montagem da árvore de etapas (perguntas + opções em cascata) com vínculo de peças via dialog de busca ou criação inline. Suporte a tipos de input: select, radio, checkbox, text e image.
- **Banco de Peças:** Cadastro de trechos HTML reutilizáveis entre wizards, organizados por categorias hierárquicas (CategoriasPecasPage) com busca, tags e edição inline.
- **Regras de Composição:** Motor de matching condicional que determina quais peças aparecem em quais seções do laudo conforme as respostas do perito.
- **WizardLaudoPage:** Página dedicada com stepper de perguntas, preview em tempo real do laudo (peças agrupadas por seção), seleção/desmarcação de peças individuais e salvamento de progresso para continuação posterior.
- **Retroatividade:** Respostas salvas permitem que o perito altere opções e o sistema reaplique automaticamente as peças corretas.

### FR10: Configuração de Impressão

- **Cabeçalho PDF:** Personalização de cabeçalho institucional com texto, upload de imagem (brasão/logo) e alinhamento configurável.
- **Margens:** Ajuste de margens superior, inferior, esquerda e direita da página para conformidade com normas institucionais.

### FR11: Atualização Segura

- **Descoberta e Verificação:** Consultar apenas o feed oficial de versões, validar manifesto, assinatura, integridade, canal, plataforma e arquitetura antes de aceitar um pacote.
- **Instalação Assistida:** Alertar sobre alterações pendentes, encerrar a aplicação de forma segura e exigir backup do banco e, quando indicado pelo release, das imagens antes da instalação.
- **Recuperação:** Manter o backup disponível quando download, verificação ou instalação falharem; nunca substituir dados locais silenciosamente.

## 5. Requisitos Não Funcionais (NFR)

### 5.1 Atributos de qualidade

Orientam revisões e propostas de melhoria. Estão em ordem de prioridade: em caso de conflito, prevalece o que vem antes. Descrevem o que se exige do sistema; o modo de cumprir fica nos documentos indicados.

1. **Segurança de credenciais:** Senhas, tokens e chaves são protegidos em todo o ciclo de uso.
   - *Critério:* a senha local é guardada somente como hash; tokens e chaves usam a proteção de credenciais do sistema operacional e, quando ela não está disponível, o usuário é avisado; nenhum segredo salvo volta ao renderer nem aparece em logs, mensagens ou no repositório.
   - *Detalhes:* [regras de segurança](.github/regras_seguranca.md#segredos-e-dados-sensíveis).
2. **Isolamento e validação:** O renderer não acessa Node, banco ou sistema de arquivos diretamente, e nenhum dado externo é considerado confiável.
   - *Critério:* `contextIsolation` e `sandbox` ativos e `nodeIntegration` desabilitado em todas as janelas; todo canal IPC consta da lista permitida e valida sua entrada; dados de JSON, armazenamento, API e SQL são validados antes do uso.
   - *Detalhes:* [Segurança Electron](spec/15%20seguranca/seguranca_electron.md).
3. **Integridade dos dados:** Banco, imagens e laudos não se perdem nem se corrompem em migração, restauração, atualização ou falha.
   - *Critério:* toda mudança de schema tem migration que preserva os dados existentes; operações com várias gravações dependentes são atômicas; backup e pacote de atualização são verificados antes de substituir dados ou versão.
   - *Detalhes:* [Backup do usuário](spec/14%20backup/backup_usuario.md) e [Fluxo de atualização](spec/12%20atualizacao/fluxo_atualizacao.md).
4. **Privacidade pericial:** O conteúdo do laudo só sai do computador por ação ou configuração do perito.
   - *Critério:* conteúdo pericial não entra em logs; o envio à IA respeita a preferência de privacidade; cópias externas são cifradas; a GDL é somente leitura, salvo a exceção de “Minhas REPs” descrita em FR3.
   - *Detalhes:* [Assistente IA](spec/06%20ia/painel_assistente_ia.md) e [API GDL](spec/08%20gdl/api_gdl.md).
5. **Resiliência:** Falhas previsíveis não custam o trabalho do perito.
   - *Critério:* a mensagem diz o que houve e como prosseguir; edições pendentes são preservadas; há nova tentativa quando for seguro; nenhuma falha é ocultada e nenhum fallback é apresentado como sucesso.
6. **Funcionamento offline:** O sistema é totalmente funcional sem internet, exceto pelas funções de IA, Google Drive e atualização; a consulta GDL depende da rede institucional.
   - *Critério:* sem rede, nenhuma tela local bloqueia ou aguarda resposta externa, e as funções dependentes informam a indisponibilidade.
7. **Desempenho:** A interface permanece responsiva com milhares de registros e laudos extensos.
   - *Critério:* listagens não carregam conteúdo de laudo ou imagem de que não precisam; buscas e filtros frequentes usam índices; processamento pesado não congela a interface. Metas de tempo serão definidas a partir de medições.
   - *Detalhes:* [Testes de carga do editor](spec/13%20diagnostico/testes_carga_editor.md).
8. **Modularidade:** Cada feature tem responsabilidade única e pode evoluir sem afetar as demais.
   - *Critério:* nenhuma feature importa hooks ou utilitários internos de outra; não há dependência circular; páginas atuam como orquestradoras; preocupações comuns a duas ou mais features ficam em ponto central quando houver ganho concreto.
   - *Detalhes:* [Modularização](AGENTS.md#modularização).
9. **Manutenibilidade:** O código pode ser alterado com segurança e baixo custo.
   - *Critério:* verificação de tipos e testes passam; código novo não usa `any` nem aumenta os warnings; comportamentos críticos têm teste de regressão; as specs refletem o estado atual.
   - *Detalhes:* [Fluxo de desenvolvimento](spec/17%20processo%20desenvolvimento/fluxo_desenvolvimento.md).
10. **Consistência:** Naturezas de exame e telas seguem os mesmos padrões de formulário, comportamento e tema.
    - *Critério:* nova natureza estende a implementação compartilhada, e toda divergência é justificada pelo exame e documentada.
    - *Detalhes:* [Nova natureza de exame](spec/03%20laudo/padrao/nova_natureza_exame.md).

### 5.2 Requisitos de plataforma e ambiente

- **Rede:** Acesso externo centralizado, com suporte a proxy corporativo autenticado.
- **Plataformas:** Windows como plataforma principal; Linux (AppImage e DEB) e macOS (DMG, experimental) conforme o release.
- **Interface Premium:** Design moderno utilizando Shadcn/ui com suporte a Dark Mode.
- **Atualização:** Releases devem ser verificáveis e compatíveis com a plataforma instalada; falhas de atualização não podem comprometer o banco ou as imagens locais.

## 6. Stack Tecnológica Atual

- **Runtime:** Electron (Desktop)
- **Bundler:** Vite
- **Linguagem:** TypeScript
- **Frontend:** React
- **Estilização:** Tailwind CSS + Shadcn/ui
- **Banco de Dados:** SQLite (com sqlite3)
- **Editor:** TinyMCE (com Bridge para React)
- **Exportação:** `webContents.printToPDF` do Electron (PDF), `docx` (Word) e `libreoffice-convert` (ODT, quando o LibreOffice está disponível)
- **IA:** Google Gemini e Groq por endpoints compatíveis com OpenAI
- **Gerenciamento de Estado:** React hooks + serviços no main process via IPC

## 7. Critérios de Aceite

- O laudo final gerado deve ser idêntico visualmente ao modelo oficial da instituição.
- A migração do banco de dados atual para a nova estrutura não deve resultar em perda de dados.

## 8. Status Atual de Implementação

- **Autenticação e Perfil:** Login local com senha criptografada, setup de primeiro acesso (Nome, Matrícula, Lotação), gerenciamento de perfil com avatar.
- **Cadastros Estruturais:** CRUD completo de Solicitantes, Tipos de Exame e Templates de Laudo com formulários reutilizáveis em quick-create dialogs na tela de REPs.
- **Placeholders:** Layout 2-painéis com árvore hierárquica de categorias (parent_id, drag-and-drop, cores e ícones) e DataTable de placeholders. Placeholders de sistema fixos no cabeçalho do laudo. Para IA, valores resolvidos são enviados apenas como contexto textual no modo integral, sem modificar o HTML de origem.
- **Editor de Laudos:** TinyMCE em documento único (padrão) ou por seção, com menu de contexto para inserção de placeholders. Upload de imagens locais com protocolo `laudo-img://` e numeração automática de figuras. Substituição de figuras dummy por imagens reais com atualização correta de `data-mce-src` via API do TinyMCE.
- **Consulta GDL:** Importação somente leitura com normalizadores B-601, B-602, I-801 e balística, e listagem opcional de Minhas REPs.
- **Identificação de Projéteis:** Ferramenta com catálogo distribuído e cadastros locais, acessível pelo menu e pelo trilho dos laudos da família B.
- **Croqui de Acidentes:** Editor de desenho sem escala no menu (marcado como beta) e no trilho dos laudos de trânsito, com rascunhos salvos automaticamente até a conclusão do laudo e modelos reutilizáveis.
- **Painel de Ilustrações:** Dock direito redimensionável e janela destacada, com dimensões persistidas, sincronização por IPC, reordenação, edição de legendas, substituição de figuras e rolagem da seleção restrita à lista interna.
- **Wizard de Peças:** Modo alternativo de criação de laudos via árvore de perguntas em cascata. Editor visual de wizard (WizardEditorPage), banco de peças com categorias hierárquicas (PecasPage, CategoriasPecasPage), motor de regras condicionais, WizardLaudoPage com stepper e preview em tempo real.
- **Assistente IA:** Painel único em dock ou janela destacada, com ações de transformação e inserção, seleção explícita de escopo, comparação editável apenas no texto, aplicação atômica com undo, lotes sequenciais, confirmação, cancelamento e retomada temporária. Ditado por voz da pergunta com os modelos Gemini, com revisão do texto ou envio direto. Groq e Gemini usam catálogo compartilhado; imagens persistidas são descritas por ID, e a descrição pode ser copiada ou inserida no laudo por escolha do perito; a legenda gerada é aplicada à figura quando o documento não mudou, com opção de desfazer. Perfil e privacidade são configurados na ModelosIAPage, e chaves nunca são expostas ao renderer.
- **Timeline Dual-Track:** Linha do tempo de trilha dupla (REP + Laudo) com eixo cronológico, conexões direcionais, trilha fantasma e acesso via tabelas de REPs/Laudos e aba dedicada nos Logs.
- **Logs e Auditoria:** Sistema modular com JSON estruturado, viewer com abas Sistema/Auditoria/Timeline, filtro por módulo, registro de transições de status com snapshot antes/depois, exclusão autenticada por senha.
- **Backup/Restauração:** Arquivo `.lawdo-backup` cifrado nas modalidades Completo e Configuração, transporte individual de laudos e cópias cifradas de laudos no Google Drive.
- **Rede:** Proxy corporativo autenticado para atualização, IA e Google Drive.
- **Configuração de Impressão:** Páginas de Cabeçalho PDF (texto, imagem brasão/logo, alinhamento) e Margens (superior, inferior, esquerda, direita).
- **Exportação:** PDF gerado pelo Electron, DOCX e ODT; a exportação ODT é habilitada somente quando o LibreOffice está disponível.
- **Dashboard:** Indicadores de REPs pendentes/em andamento/concluídas, produtividade e tabelas com colunas fixas (sticky) para referência.
- **Atualização Segura:** Feed oficial de releases com manifesto assinado, verificação de compatibilidade e integridade, fechamento seguro e backup pré-instalação conforme a política do pacote.
- **Evolução futura:** histórico de versões salvas do laudo para recuperação; agendamento de backup automático.
