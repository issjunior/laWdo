import { ajustarSecoesTemplate, marcador } from '../ajustar-secoes.js';
import { laudoPadraoB601V4 } from './laudo-padrao-b601.v4.js';

const tabelaEmCodigo = (chave: string): string => `<pre dir="ltr" style="text-align: center;"><code>${marcador(chave)}</code></pre>`;
const tabelaCentralizada = (chave: string): string => `<p style="text-align: center;">${marcador(chave)}</p>`;

export const laudoPadraoB601V5 = {
  ...ajustarSecoesTemplate(laudoPadraoB601V4, 5, {
    objetivo: [[tabelaEmCodigo('b601_tabela_dados_investigacao'), tabelaCentralizada('b601_tabela_dados_investigacao')]],
    // No parágrafo a tabela usa a fonte do laudo, e a coluna do ofício nasce pendente.
    'material-apresentado': [[tabelaEmCodigo('b601_tabela_material_enc'), tabelaCentralizada('b601_tabela_material_oficio')]],
    encerramento: [
      ['pelo Perito que', `${marcador('perito_pelo')} ${marcador('perito_titulo')} que`],
      ['tem o Perito a fazer', `tem ${marcador('perito_artigo')} ${marcador('perito_titulo')} a fazer`],
    ],
  }),
  descricao: 'Laudo de Constatação de Vestígios Balísticos.',
};
