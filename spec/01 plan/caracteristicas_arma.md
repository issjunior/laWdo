# Características da arma (B-602): identificação automática e descrições salvas

O item "b) Características da arma" nasce só com "Caracteristicas da arma XXX ..." e é digitado inteiro em cada laudo. Ele passará a oferecer textos prontos e editáveis por tipo de arma, e a lista crescerá com as descrições que o perito salvar no próprio laudo. A Etapa 1 está implementada e testada; falta validá-la no aplicativo. A Etapa 2 depende de autorização.

Vem antes do [plano da conclusão](conclusao_laudos.md). Ordem recomendada: características da arma, lacres, conclusão. A Etapa 1 deste plano evita perda de texto e também é necessária para a conclusão.

**Andamento**

- [x] Ideia avaliada e decisões registradas
- [x] Etapa 1: preservar o que o perito escreveu na arma
- [ ] Etapa 1: validar no Electron
- [ ] Etapa 2: item a, item b e descrições salvas

**Decisões do usuário**

| Tema | Decisão |
|---|---|
| Itens a e b | Continuam separados: "Trata-se de..." no item a, tópicos no item b |
| Início | Um texto-base por tipo; a lista cresce ao salvar descrições no próprio laudo |
| Arma já conhecida | A descrição é sugerida e entra com um clique, nunca sozinha |
| Depois de inserido | Texto livre, para registrar as peculiaridades |
| Planos | Separado do plano da conclusão |

## Como o perito usa

1. O item a já vem escrito com os dados da REP.
2. Na barra do item b, há **Usar "Taurus PT92 AFS-D"**, se a arma já tiver descrição salva, e **Escolher descrição**.
3. A lista abre no tipo da arma (Pistolas), com busca e prévia. Ordem: mesma marca e modelo, mesma marca, demais do tipo, texto-base.
4. O texto entra editável. O perito preenche os `XXX` e acrescenta ou apaga tópicos.
5. **Salvar descrição** guarda os tópicos para as próximas armas.

Marca e modelo não são obrigatórios. Armas sem marca aparente são salvas por um nome, como "Dois canos justapostos, basculantes".

O botão **Usar** só aparece quando marca **e** modelo identificam a arma. Vazio, "Não Aparente", "Outro", "(Fabricante Desconhecido)" e "(Arma Artesanal)" não contam como iguais: duas espingardas diferentes sem marca receberiam a mesma sugestão. Nesses casos, o perito escolhe na lista.

## Regras

1. **Descrição salva só tem o que é do modelo.** Identificação e conservação vêm da REP e não são salvas.
2. **Medidas não são reaproveitadas** (premissa da avaliação, a confirmar pelo usuário). Cada arma é medida, e um cano serrado passaria despercebido com o valor do modelo. Ao salvar, número com mm, cm, g ou kg vira `XXX`, inclusive o valor por extenso que o acompanha. Quantidade de raias e capacidade permanecem.
3. **Inserir é copiar.** Alterar ou excluir uma descrição salva não muda nenhum laudo.
4. Dado ausente aparece como `XXX`. O texto não afirma mais do que a REP informa.
5. O resultado do exame (eficiente, ineficiente) não faz parte da descrição.

## Item a, a partir da REP

> Trata-se de um revólver da marca Taurus, sem modelo aparente, calibre nominal .32 S&W, de fabricação nacional, com número de série 123456.

| Dado da REP | Texto |
|---|---|
| Marca ou modelo "Não Aparente" | "sem marca aparente", "sem modelo aparente" ou "sem marca e modelo aparentes" |
| Marca, modelo ou calibre vazio | `XXX` |
| Fabricação | "brasileira" vira "nacional"; vazia ou "Não Aparente" não é citada |
| Número de série, sem status | "com número de série 123" |
| Legível | "com número de série 123, legível" |
| Ilegível | "com número de série ilegível" |
| Não Aparente | "sem número de série aparente" |
| Suprimido intencionalmente | "com numeração suprimida intencionalmente" |
| Revelado | "com número de série 123, revelado" |
| Número e status vazios | "com número de série `XXX`" |

O local da numeração não existe na REP; é acrescentado por duplo clique.

## Item b, textos-base

Escritos a partir dos exemplos do usuário. **Cada texto precisa da conferência técnica dele antes de publicar.** Todos terminam com o tópico da conservação.

| Texto-base | Tópicos |
|---|---|
| Pistola | Confeccionada em `XXX`, com punho em `XXX`; cano com `XXX` raias `XXX`; dimensões: comprimento, altura e largura; massa de `XXX` g; acompanhada de `XXX` carregador(es), com capacidade para [capacidade da REP] munições |
| Revólver | Cabo revestido por placas de `XXX`; tambor [reversível para a esquerda, da REP], com giro no sentido `XXX` e capacidade para `XXX` cartuchos; percussão `XXX` e disparo em ação `XXX`; cano com `XXX` mm, com `XXX` raias `XXX`; dimensões: comprimento e altura |
| Espingarda de cano basculante | Sistema de disparo `XXX`; chave de basculação na região `XXX`; `XXX` cano(s) basculante(s) de alma lisa, com carregamento do tipo retrocarga; cano(s) com `XXX` mm; coronha em `XXX`; dimensões: comprimento e altura |
| Arma de pressão | Confeccionada em `XXX`, na cor `XXX`; engatilhamento por `XXX`, com propulsão por `XXX`; dimensões: comprimento e altura; extremidade do cano `XXX` |
| Demais tipos | Só dimensões, até o perito salvar a primeira descrição |

- **Conservação:** "Encontra-se em [regular] estado de conservação e apresenta sinais de uso". O estado vem da REP (Bom, Regular, Ruim); vazio, `XXX`.
- Antes de escolher uma descrição, o item b tem um tópico `XXX` e o da conservação. Assim, continua contando como pendência.

## Salvar descrição

Uma janela mostra os tópicos do item b, cada um com uma caixa de seleção.

- O perito desmarca o que é só daquela arma, como bandoleira, rachadura ou quantidade de carregadores.
- As medidas já aparecem como `XXX`.
- Tópico que contém o número de série da REP vem desmarcado, com aviso.
- O tópico da conservação não aparece na lista. É reconhecido pelo placeholder `b602_arma_N_conservacao`. Se o perito o reescreveu como texto livre, o tópico que cita "conservação" aparece desmarcado, com aviso.
- O nome vem sugerido com marca e modelo. Se já existir para o tipo, oferece **Atualizar** ou **Salvar como nova**.

Renomear e excluir ficam na própria lista. Para corrigir um texto salvo: inserir, ajustar e atualizar. Não há página nem item de menu novo.

## Etapa 1: preservar o que o perito escreveu

**Problema, reproduzido em teste:** salvar a REP ou atualizá-la pelo GDL refazia a seção DAS ARMAS a partir do modelo. Só os itens c e d eram devolvidos. Os textos dos itens a e b e as fotos voltavam ao modelo, e, ao remover uma arma, os itens c e d das seguintes sumiam.

**Implementado** em [b602-secoes.service.ts](../../src/main/services/b602-secoes.service.ts), chamado por [laudo.service.ts](../../src/main/services/laudo.service.ts):

- Cada arma que continua na REP mantém título, textos e fotos. A arma nova usa o modelo; a retirada da REP sai do laudo inteira.
- A posição é atualizada no título, nas condições, no vínculo de restauração, nos dados da REP e nas molduras de foto.
- Citação a outra arma continua apontando para ela. Se essa arma sair da REP, vira `XXX`.
- Texto antes e depois das armas, blocos excluídos e título apagado são respeitados.
- Item c ou d que ainda não existia no laudo é incluído quando a REP passa a permiti-lo.
- Arma sem chave estável, de laudos antigos, é associada pela posição, só se a quantidade não mudou. Se mudou, vale o comportamento anterior: a seção é refeita.

Vale para laudos existentes e não depende de modelo novo. Testes em [preservacao-armas-b602.integration.test.ts](../../src/__tests__/main/preservacao-armas-b602.integration.test.ts).

## Etapa 2: implementação

**Dados e textos (`src/shared/`)**

- Nome de cada tipo de arma, com gênero e singular, em `catalogos/b602-nomes-armas.catalogo.ts`. O plano da conclusão reutiliza e amplia.
- Textos-base em `catalogos/b602-descricoes-base.catalogo.ts`.
- `projetarArma` ([b602-pecas-projecao.ts](../../src/shared/utils/b602-pecas-projecao.ts)) passa a informar tipo por código, status do número de série, fabricação e tambor.
- Placeholders novos: `b602_arma_N_identificacao`, `b602_arma_N_nome`, `b602_arma_N_tambor` e `b602_arma_N_conservacao`. Os existentes não mudam, pois laudos salvos os utilizam.
- Tratamento ao salvar em função pura e testável, nesta ordem:
  1. Converter em texto simples os `XXX` e placeholders já preenchidos pelo perito, cujo valor fica em `data-placeholder-personalizado-html` ([campos-reservados.ts](../../src/renderer/lib/campos-reservados.ts)).
  2. Procurar medidas e número de série no texto completo de cada tópico, pois em "217 mm" o número pode estar no campo e a unidade fora dele.
  3. Recriar os `XXX` e trocar o índice da arma por `N`. Ao inserir, `N` vira a posição da arma.

**Modelo**

- B-602 v14, derivada da v13. Item a usa `b602_arma_1_identificacao`; o título usa `b602_arma_1_nome`. Resolve a correção 1 do plano da conclusão; o acento da correção 2 já saiu na v13.
- Item b em um bloco `data-bloco-pericial="caracteristicas"`, com tópicos em lista e sem `<div>` interno.
- Condição própria `b602_arma_N_caracteristicas_v1`, registrada em `normalizarCondicaoPorArma` e `avaliarCondicaoBloco` ([secao-builder.service.ts](../../src/main/services/secao-builder.service.ts)) e ativa para toda arma. Não usar `exibeBlocosPericiais`: é falso em REPs antigas, e o item b sumiria delas.
- As letras dos itens não mudam.
- O bloco entra na lista de blocos por arma do editor, para uso em clones, modelos próprios e laudos existentes.

**Persistência**

- Tabela `descricoes_armas`: `id`, `tipo_codigo`, `nome`, `marca`, `modelo`, `conteudo` e datas. Migration 56, no padrão de `projeteis_personalizados`.
- Incluir a tabela no backup de configuração (`TABELAS`, em [config-backup.service.ts](../../src/main/services/config-backup.service.ts)). Backup antigo, sem a tabela, continua restaurável.
- `descricao-arma.service.ts` estende `BaseService`; canais `descricao-arma:listar`, `salvar`, `renomear` e `excluir`, com sessão exigida e payload validado.
- Conteúdo aceito: listas, negrito, itálico, campos `XXX` e placeholders de arma. O restante é recusado no main.

**Editor (`src/renderer/`)**

- Botões na barra de controles que o bloco já tem ([conteudo-interativo.ts](../../src/renderer/lib/conteudo-interativo.ts)), só no bloco de características.
- Janelas em `components/laudo/descricao-arma/`, com componentes de `components/ui/`.
- Inserir substitui os tópicos e mantém o da conservação, em uma única operação de desfazer. Pede confirmação se o perito já escreveu algo e cancela se o conteúdo mudou enquanto a janela estava aberta.
- **Restaurar dados da REP** neste bloco passa a pedir confirmação quando houver texto do perito. Hoje, com a consulta ao GDL bem-sucedida, a restauração descarta tudo sem perguntar ([adaptadores-conteudo-laudo.ts](../../src/renderer/lib/adaptadores-conteudo-laudo.ts)).
- A comparação de marca e modelo ignora maiúsculas, acentos, espaços e hífens: "PT 92" equivale a "PT92".
- Ocultar em modo somente leitura e no modo de chaves.

## Efeitos a conhecer

- Os itens a e b novos valem para laudos novos. Nos existentes, o bloco pode ser inserido pelo editor.
- O item a é alterado por duplo clique, não por digitação direta.
- **Restaurar dados da REP** no item b volta ao início e descarta a descrição, após a confirmação.

## Fora do escopo

Outras naturezas, catálogo pronto de modelos comerciais, regras condicionais, fotos na descrição salva e criação de descrição por IA.

## Validação

1. `npm run type-check`, `npm run lint` e `npm test`.
2. **Etapa 1, no Electron:** duas armas com texto nos itens a e b e fotos; salvar a REP; atualizar pelo GDL; remover a primeira arma; reordenar. Nada pode se perder nem trocar de arma.
3. **Item a:** arma com marca e modelo; com marca e sem modelo; sem marca e modelo; de pressão; cada status do número de série; dados vazios.
4. **Item b:** inserir pelo clique e pela lista; editar; desfazer; restaurar, inclusive após reordenar armas; salvar e reabrir; exportar PDF, DOCX e ODT com listas de dois níveis; REP antiga, sem `pecas`; duas armas sem marca, sem o botão Usar.
5. **Salvar descrição:** com medidas digitadas direto e por duplo clique no `XXX`, massa por extenso, número de série e bandoleira; conferir que nada da arma anterior aparece na seguinte.
6. **Independência:** alterar e excluir uma descrição e conferir que os laudos não mudam.
7. **Backup:** exportar e restaurar com descrições; restaurar um backup antigo.
8. **Abrir e sair sem editar:** nenhum aviso de alteração pendente.

**Antes do PR, com aprovação do usuário:** testes de regressão da preservação da arma, da identificação, do tratamento ao salvar, da migration e do backup; `/spec` de templates integrados, bloco condicional, registro central e ciclo do placeholder.

## Critérios de conclusão

1. Atualizar a REP nunca apaga nem troca o que o perito escreveu em uma arma que permanece nela.
2. Nenhuma medida, número de série ou estado de conservação passa de uma arma para outra.
3. Na segunda arma do mesmo modelo, a descrição entra com um clique.
4. O perito consegue usar o recurso sem cadastrar nada antes.
