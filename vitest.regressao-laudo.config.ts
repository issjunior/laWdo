import { defineConfig } from 'vitest/config';
import configuracao from './vitest.config.ts';

/** Arquivos da regressão por projeto do Vitest: cada um roda no ambiente definido em `vitest.config.ts`. */
const REGRESSAO: Record<string, string[]> = {
  node: [
    'src/__tests__/main/{imagem-laudo-previa.integration,conclusao-imagens-laudo.integration,status-rep-laudo.integration,config-backup-regressao.integration,ia-execucao.service,atalho-linux.service,atalho-macos.service,empacotamento-deb}.test.ts',
    'src/__tests__/main/{laudo-bkp-arquivo.service,laudo-bkp.handlers,laudo-bkp.integration,laudo-estrutura.migration}.test.ts',
  ],
  'dom-main': ['src/__tests__/shared/b601-coleta.test.ts'],
  renderer: [
    'src/__tests__/renderer/{conteudo-interativo,conteudo-protegido,preparacao-conteudo-editor,template-fotos-b601,b601-coleta,conteudo-comparavel-laudo,tabelas-apresentacao,apresentacao-placeholders,exportacao-placeholders,exportacao-placeholders-b602,imagens-impressao-laudo}.test.ts',
    'src/__tests__/renderer/{inicializacao-saida-laudo,tiny-mce-editor-inicializacao,modelos-ia-configuracao,templates-concorrencia,laudos-exclusao}.component.test.tsx',
    'src/__tests__/renderer/{contexto-campo-laudo,b601-campos-projetil,b601-tabelas-padronizadas,campos-reservados,sincronizacao-editor-laudo}.test.ts',
    'src/__tests__/renderer/{importar-bkp-laudo,projeteis-laudo}.component.test.tsx',
  ],
};

export default defineConfig({
  ...configuracao,
  test: {
    ...configuracao.test,
    projects: configuracao.test?.projects?.flatMap(projeto => {
      if (typeof projeto !== 'object' || !('test' in projeto)) return [];
      const include = REGRESSAO[String(projeto.test?.name)];
      return include ? [{ ...projeto, test: { ...projeto.test, include } }] : [];
    }),
  },
});
