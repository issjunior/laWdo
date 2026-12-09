## Resumo

<!-- O que muda e por quê, em poucas linhas. -->

## Validações

- [ ] `npm run type-check`
- [ ] `npm run lint`
- [ ] `npm test` (obrigatório se envolver banco ou IPC)
- [ ] `npm run pack` e smoke no Windows (Electron, módulos nativos ou empacotamento)
- [ ] Somente `spec/**`: registro pelo `/spec`, releitura e `git diff --check`

## Testes de regressão

- [ ] Comportamentos críticos novos ou alterados cobertos
- [ ] Não se aplica. Justificativa:

## Specs

- [ ] Auditoria `/spec` executada, com specs aprovadas e registradas
- [ ] Não se aplica. Justificativa:

## Notas de release

<!-- Texto para o usuário final; alimenta as notas automáticas do release. Remova o que não se aplica. -->

Alterações:
-

Correções:
-

<!-- Sem mudança visível ao usuário: apague os itens acima e escreva "Sem impacto para o usuário". -->

## Pontos de atenção

<!-- Marque somente o que se aplica; remova o restante. -->

- [ ] Canal IPC criado ou alterado: handler, `ALLOWED_CHANNELS`, `IpcAPI` e chamada tipada atualizados juntos
- [ ] Schema do banco alterado: migration em `applyMigrations()` e `CURRENT_SCHEMA_VERSION` incrementado
- [ ] Integração GDL tocada: nenhuma mutação fora da exceção da listagem "Minhas REPs"
- [ ] Inicialização, imagens, placeholders, controles ou salvamento do laudo: abertura e saída sem editar validadas no Electron
- [ ] Release ou atualização: `11 github actions` e `12 atualizacao` revisados em conjunto
- [ ] Nenhum segredo, token, chave ou dado pericial real no diff, nos logs ou nesta descrição
