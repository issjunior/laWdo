import { ajustarSecoesTemplate, marcador } from '../ajustar-secoes.js';
import { laudoPadraoB602V12 } from './laudo-padrao-b602.v12.js';

export const laudoPadraoB602V13 = ajustarSecoesTemplate(laudoPadraoB602V12, 13, {
  'material-apresentado': [
    ['Foi encaminhado a esta', 'Foram encaminhados a esta'],
    [marcador('b602_tabela_material_enc'), marcador('b602_tabela_material_oficio')],
  ],
  'das-armas': [
    ['Caracteristicas da arma', 'Características da arma'],
    ['>xxx</span>/2026', '>XXX</span>/2026'],
  ],
});
