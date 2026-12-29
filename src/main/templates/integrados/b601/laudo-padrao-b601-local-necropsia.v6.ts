import { ajustarSecoesTemplate, marcador } from '../ajustar-secoes.js';
import { laudoPadraoB601LocalNecropsiaV5 } from './laudo-padrao-b601-local-necropsia.v5.js';

export const laudoPadraoB601LocalNecropsiaV6 = ajustarSecoesTemplate(laudoPadraoB601LocalNecropsiaV5, 6, {
  encerramento: [
    ['pelo Perito que', `${marcador('perito_pelo')} ${marcador('perito_titulo')} que`],
    ['tem o Perito a fazer', `tem ${marcador('perito_artigo')} ${marcador('perito_titulo')} a fazer`],
  ],
});
