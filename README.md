# laWdo

**Da requisição ao laudo pronto, em um só lugar.**

O laWdo é um aplicativo desktop para peritos criminais gerirem REPs (Requisições de Exame Pericial) e elaborarem laudos. Os dados ficam no computador do perito, o trabalho continua sem internet e a IA só é usada quando o perito decide. Foi projetado para uso individual por instalação, embora permita cadastrar mais de um usuário.

[Acesso ao GDL](#pré-requisito-para-integrar-com-o-gdl) · [Enviar sugestão](#sugestões-e-contato)

## Download e releases

- **[Baixar a versão mais recente](https://issjunior.github.io/laWdo/)**
- [Releases no GitHub](https://github.com/issjunior/laWdo/releases), com as notas e os arquivos das versões publicadas

| Sistema | Formato |
| --- | --- |
| Windows (64 bits) | Instalador `.exe` |
| Linux | `.AppImage` ou `.deb` |
| macOS (experimental) | `.dmg` |

## Pré-requisito para integrar com o GDL

> [!IMPORTANT]
> **A integração com o GDL exige acesso à API do GDL, que você precisa solicitar antes.**
> Abra um chamado para a **DTEC** pela **intranet institucional** pedindo o acesso.

Depois que o acesso for liberado:

1. Conecte o computador à rede institucional.
2. No laWdo, abra a página **API GDL**.
3. Informe login, senha e CPF, e salve.

Sem esse acesso, a integração com o GDL não funciona. Os demais recursos do laWdo podem ser usados normalmente.

## Funcionalidades

### REPs e organização

- Cadastro de REPs, solicitantes e tipos de exame, com campos específicos por natureza.
- Painel com REPs pendentes, em andamento e concluídas, além de indicadores de produtividade.
- Linha do tempo de cada REP e do respectivo laudo.

### Elaboração de laudos

- Editor de texto completo, em documento único ou por seções, a partir de templates.
- Modo assistido, ou wizard (beta): o perito responde perguntas e o laudo é montado com trechos previamente cadastrados.
- Placeholders que preenchem automaticamente os dados do caso no texto.
- Painel de ilustrações, com legendas e numeração automática de figuras.
- Edição de imagem nas figuras: recorte, giro, luz e cor, marcações e textos, com nota de tratamento abaixo da legenda.
- Cabeçalho institucional e margens configuráveis.
- Exportação em PDF, DOCX e ODT (o ODT requer o LibreOffice instalado).

### Assistente de IA (opcional)

Usa Groq ou Google Gemini, com chave de acesso informada pelo usuário.

- Revisão gramatical, linguagem técnica, clareza, resumo, expansão e reescrita de trechos.
- Perguntas sobre o laudo, respondidas com as evidências encontradas no texto.
- Descrição de imagens e ditado por voz (o ditado requer um modelo Gemini).
- As alterações de texto são comparadas antes de aplicar, e o laudo não é salvo automaticamente.

Ao usar a IA, o conteúdo necessário é enviado ao provedor escolhido. É possível mascarar dados antes do envio, mas a voz do ditado é enviada sem mascaramento.

### Integração com o GDL

Funciona na rede institucional, como consulta, para preencher a REP (B-601, B-602, I-801 e balística), revisar peças e importar imagens. Requer [acesso à API do GDL](#pré-requisito-para-integrar-com-o-gdl).

> A listagem “Minhas REPs” vem desativada. A consulta detalhada de uma REP pode mudar o status dela para “Laudo em Execução” no GDL, e o laWdo pede confirmação antes.

### Ferramentas periciais

- **Identificação de projéteis** (beta) por medidas, com catálogo de referência e cadastros locais.
- **Croqui de acidentes de trânsito** (beta), sem escala, com exportação em PNG e PDF A4, inserção no laudo e modelos reutilizáveis.

### Dados e segurança

- Banco de dados local e acesso com usuário e senha.
- Backup cifrado por senha e transporte de um laudo entre computadores.
- Cópias cifradas de laudos no Google Drive institucional (opcional).
- Registro de auditoria das principais ações.
- Atualizações assinadas e verificadas, com backup antes da instalação quando necessário.
- Suporte a proxy corporativo.

IA, Google Drive e atualizações precisam de internet.

## Tecnologias

| Camada | Tecnologias |
| --- | --- |
| Aplicação desktop | Electron |
| Linguagem e build | TypeScript, Vite |
| Interface | React, Tailwind CSS, shadcn/ui |
| Editor e desenho | TinyMCE, Konva |
| Banco de dados | SQLite |
| Validação | Zod, React Hook Form |
| Documentos | Impressão do Electron (PDF), docx (DOCX), LibreOffice (ODT) |
| Testes e qualidade | Vitest, ESLint |

## Sugestões e contato

Ideias, dúvidas e relatos de problemas são bem-vindos:

- **E-mail:** [izaias.santos@policiacientifica.pr.gov.br](mailto:izaias.santos@policiacientifica.pr.gov.br?subject=Sugest%C3%A3o%20laWdo)
- **GitHub:** [abrir uma sugestão ou relatar um problema](https://github.com/issjunior/laWdo/issues/new)

> As issues do GitHub são públicas. Não inclua dados de casos, números de REP, nomes de envolvidos ou imagens periciais.

**Falha de segurança?** Não abra issue: siga a [política de segurança](SECURITY.md).
