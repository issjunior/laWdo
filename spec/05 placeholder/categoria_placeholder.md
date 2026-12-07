# Categorias de placeholders

## Tipos de categoria

`categorias_placeholders` guarda categorias do sistema e do usuário (`parent_id` permite subcategorias).

- **Sistema:** IDs fixos de `CATEGORIAS_ANCORA`, em `src/shared/catalogos/placeholders-comuns.catalogo.ts`. São criadas por migration e existem como âncoras de chave estrangeira. `categoria-placeholder.service.ts` apresenta chave, rótulo, descrição, cor, ícone e ordem a partir do código, e recusa editar ou excluir.
- **Fixa do usuário:** `cat-personalizados` pode ser ajustada, não excluída; só é criada se faltar.
- **Usuário:** criadas, editadas, movidas e excluídas livremente.

Rótulo e chave são únicos. Quando uma categoria do usuário ocupa o rótulo ou a chave de uma do sistema, `garantirCategoriasAncora()` renomeia a do usuário (`Rótulo (personalizada)`, `chave_personalizada`), mantendo placeholders e subcategorias.

## Página Placeholders

`PlaceholdersPage.tsx` mostra a árvore (`SortableCategoryTree`) e a tabela dos placeholders. Carrega `placeholder:findAll` e `categoria:findArvore`, sem gravar nada na abertura. Placeholders de sistema são somente leitura. A categoria `Lacres` não tem placeholders de sistema e exibe um aviso: os lacres pertencem a cada item e, quando a natureza os oferece, ficam na categoria do exame. `ManageCategoriesModal` cria e gerencia categorias; mover na árvore altera `parent_id`, exceto em categorias do sistema.

## Contratos do main

- Canais: `categoria:findArvore`, `findAll`, `create`, `update`, `delete`. `findAll` não tem limite de paginação.
- Chave, rótulo, descrição e ícone são gravados como digitados (o escape é da saída), limitados a 1000 caracteres; chave e rótulo perdem os espaços das pontas.
- `create` e `update` recusam valor que não seja texto e chave ou rótulo vazios.
- Cor fora da paleta permitida vira `slate`.
- A exclusão é transacional: solta as subcategorias para a raiz, move os placeholders para `cat-sem-categoria` e remove a categoria.

Definições, persistência dos placeholders e migração estão em [Registro central](registro_central.md).
