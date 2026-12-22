# laWdo

Aplicação desktop para gestão de REPs e elaboração de laudos periciais. O laWdo é projetado para uso individual por instalação, embora permita cadastrar mais de um usuário. Mantém os dados sob controle local, organiza o fluxo técnico e usa IA somente quando o perito decide.

## Destaques

- REPs, solicitantes, tipos de exame, templates, peças e placeholders em um único ambiente.
- Editor de laudos com TinyMCE, seções, figuras, legendas, histórico e exportação em PDF, DOCX e ODT; ODT requer LibreOffice instalado.
- Integração opcional com o GDL para consultar REPs, peças B-602 e imagens selecionadas. A listagem de REPs fica desativada por padrão; ao ativá-la, a consulta de detalhes pode marcar REPs como “Laudo em Execução” no GDL. É uma exceção temporária restrita à listagem ativada, enquanto não houver endpoint de listagem sem esse efeito.
- Assistente com Groq e Gemini, consulta fundamentada por evidências, ditado por voz com os modelos Gemini e aplicação revisável, sem salvamento automático.
- Identificação de projéteis por medidas, com catálogo de referência e cadastros locais.
- Croqui sem escala de acidentes de trânsito (beta), com exportação em PNG e PDF A4, inserção da figura no laudo e modelos reutilizáveis.
- SQLite local, backups cifrados, cópias opcionais de laudos no Google Drive institucional, auditoria, atualização segura e operação offline-first.

## Download

Obtenha a versão mais recente em [issjunior.github.io/laWdo](https://issjunior.github.io/laWdo/). As notas e versões publicadas também estão disponíveis nas [releases do GitHub](https://github.com/issjunior/laWdo/releases).

## Stack

Electron · React · TypeScript · Vite · Tailwind CSS · shadcn/ui · SQLite · TinyMCE · Vitest
