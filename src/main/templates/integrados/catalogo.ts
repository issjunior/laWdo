import { laudoPadraoB602V13 } from './b602/laudo-padrao-b602.v13.js';
import { laudoPadraoB601V5 } from './b601/laudo-padrao-b601.v5.js';
import { laudoPadraoB601LocalNecropsiaV6 } from './b601/laudo-padrao-b601-local-necropsia.v6.js';
import { laudoPadraoI801V3 } from './i801/laudo-padrao-i801.v3.js';
import type { DefinicaoTemplateIntegrado } from './tipos.js';

export const catalogoTemplatesIntegrados: readonly DefinicaoTemplateIntegrado[] = [laudoPadraoB602V13, laudoPadraoB601V5, laudoPadraoB601LocalNecropsiaV6, laudoPadraoI801V3];
