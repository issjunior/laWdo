# Groq como provedor de IA

## Papel e configuração

Groq é um provedor OpenAI-compatível e o fallback quando `provedor_ia` está ausente ou diferente de `gemini`. A aba **Conexão** de Modelos de IA (`useConexaoProvedorIa.ts`) persiste provedor, chave e modelo; a chave é recuperada somente no main. O catálogo compartilhado `src/shared/catalogos/modelos-ia.catalogo.ts` define modelos, visão, MIME, limite de imagem e orçamento de contexto. Modelo salvo incompatível recai no padrão do próprio Groq, sem fallback para Gemini.

A página também persiste `perfil_resposta_ia`: tom, detalhamento, instruções personalizadas e temperatura de 0 a 1, em passos de 0,1. Perfil ausente, legado ou inválido recebe o padrão, cuja temperatura é 0,2.

## Execução e invariantes

`IaExecucaoService` fotografa provedor, modelo, perfil e privacidade antes de planejar e usa essa fotografia durante todos os lotes. Para cada chamada textual, envia a instrução fixa de segurança, a ação, o pedido do usuário, o perfil e `temperature`; o pedido não é confundido com instruções encontradas no documento. A resposta continua sendo JSON validado localmente, com uma tentativa compatível sem `response_format` quando necessária.

A descrição multimodal requer modelo Groq com visão. A instrução e o limite de palavras da legenda e da descrição vêm de `instrucoes_figuras_ia` (padrão: 15 e 100 palavras); a legenda volta em uma linha, sem prefixo. O renderer envia somente IDs, e o main valida vínculo, MIME e tamanho antes de ler a imagem persistida.

A consulta com figuras também exige modelo com visão. Vai num único pedido, sem lotes, com `content` em partes (`text` e `image_url`), sob `limiteImagensPorRequisicao` e `limiteBytesRequisicao` do catálogo. HTTP 413, ou 400 que informe excesso de tamanho, vira `REQUISICAO_GRANDE`, sem nova tentativa. O fluxo está em `spec/06 ia/painel_assistente_ia.md`.

Timeout, retries, cancelamento, checkpoints e privacidade são compartilhados com Gemini e descritos em `spec/06 ia/painel_assistente_ia.md`. Chaves, prompts, respostas, documentos e imagens não entram em logs.
