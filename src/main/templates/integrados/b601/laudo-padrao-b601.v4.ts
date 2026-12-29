import type { DefinicaoTemplateIntegrado } from '../tipos.js';
import { laudoPadraoB601V3 } from './laudo-padrao-b601.v3.js';

const TITULO_E_CODIGO = /^<p\b[^>]*>(?:(?!<\/p>)[\s\S])*LAUDO DE PERÍCIA CRIMINAL(?:(?!<\/p>)[\s\S])*<\/p>\s*<p\b[^>]*>(?:(?!<\/p>)[\s\S])*Código: B-601(?:(?!<\/p>)[\s\S])*<\/p>\s*/;

// O título e o código vêm do cabeçalho configurado; no preâmbulo eles sairiam duplicados.
export const laudoPadraoB601V4: DefinicaoTemplateIntegrado = {
  ...laudoPadraoB601V3,
  versao: 4,
  secoes: laudoPadraoB601V3.secoes.map(secao => {
    if (secao.chave !== 'preambulo') return { ...secao };
    if (!TITULO_E_CODIGO.test(secao.conteudo)) throw new Error('Título e código não encontrados no preâmbulo do template B-601');
    return { ...secao, conteudo: secao.conteudo.replace(TITULO_E_CODIGO, '') };
  }),
};
