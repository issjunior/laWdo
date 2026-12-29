import { ajustarSecoesTemplate, marcador } from '../ajustar-secoes.js';
import { laudoPadraoI801V2 } from './laudo-padrao-i801.v2.js';

const peritoTitulo = `${marcador('perito_artigo')} ${marcador('perito_titulo')}`;

export const laudoPadraoI801V3 = ajustarSecoesTemplate(laudoPadraoI801V2, 3, {
  preambulo: [
    [`${marcador('data_extenso_recebimento_rep')} ,`, `${marcador('data_extenso_recebimento_rep')},`],
    [`${marcador('perito_nome')} para exame no ve&iacute;culo adiante descrito, recebidos nesta`,
      `${marcador('perito_nome')}, para proceder ao exame do ve&iacute;culo adiante descrito, recebido nesta`],
    [`${marcador('data_recebimento_rep')} ,`, `${marcador('data_recebimento_rep')},`],
    [`${marcador('data_solicitacao_rep')} ,`, `${marcador('data_solicitacao_rep')},`],
    ['o Perito procedeu', `${peritoTitulo} procedeu`],
  ],
  exame: [
    ['identificadoras da motocicleta', 'identificadoras do ve&iacute;culo'],
    ['constatou se', 'constatou-se'],
    ['>xxx<', '>XXX<'],
  ],
  conclusao: [['>xxx<', '>XXX<']],
  encerramento: [['<p>São estas', '<p style="text-indent: 35.43pt;">São estas']],
});
