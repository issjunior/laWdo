import { RESOLVEDOR_B601 } from './resolvedores/b601.js'
import { RESOLVEDOR_B602 } from './resolvedores/b602.js'
import { RESOLVEDOR_I801 } from './resolvedores/i801.js'
import type { ResolvedorNatureza } from './tipos.js'

/** A ordem é a da montagem: cada resolvedor enxerga o que os anteriores escreveram. */
export const RESOLVEDORES_NATUREZA: readonly ResolvedorNatureza[] = [RESOLVEDOR_B601, RESOLVEDOR_B602, RESOLVEDOR_I801]
