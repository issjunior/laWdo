import { z } from 'zod';
import type { DocumentoCroqui, OrientacaoCroqui, PerfilViaCroqui, TipoElementoCroqui } from '../types/croqui.types.js';

export const VERSAO_CROQUI = 1;
export const LIMITE_OBJETOS_CROQUI = 2_000;
export const LIMITE_TEXTO_CROQUI = 80;
export const LIMITE_FAIXAS_POR_LADO = 6;
export const LIMITE_SECOES_CROQUI = 50;
export const LIMITE_PONTOS_AREA = 200;
export const LIMITE_LARGURA_LATERAL = 400;

/** Valores usados em objetos novos e nos projetos salvos antes de cada campo existir. */
export const PERFIL_VIA_PADRAO: PerfilViaCroqui = {
  superficie: 'asfalto',
  acostamentoEsquerda: 0,
  acostamentoDireita: 0,
  canteiro: 0,
  meioFioEsquerda: false,
  meioFioDireita: false,
  pintura: { eixo: 'seccionada', divisorias: 'seccionada', bordas: true },
};

/** Uma unidade do documento equivale a 0,1 mm na figura impressa. Os pixels correspondem a 300 ppp. */
export const FOLHAS_CROQUI: Record<OrientacaoCroqui, {
  largura: number; altura: number; larguraCm: number; alturaCm: number; larguraPx: number; alturaPx: number;
}> = {
  paisagem: { largura: 1600, altura: 1200, larguraCm: 16, alturaCm: 12, larguraPx: 1890, alturaPx: 1417 },
  retrato: { largura: 1600, altura: 2200, larguraCm: 16, alturaCm: 22, larguraPx: 1890, alturaPx: 2598 },
};

export const ANCORAS_CROQUI: Record<TipoElementoCroqui, readonly string[]> = {
  automovel: ['centro', 'roda-dianteira-esquerda', 'roda-dianteira-direita', 'roda-traseira-esquerda', 'roda-traseira-direita'],
  poste: ['centro'],
};

const id = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const coordenada = z.number().min(-100_000).max(100_000);
const dimensao = z.number().min(1).max(10_000);
const texto = z.string().max(LIMITE_TEXTO_CROQUI);
const ponto = z.object({ x: coordenada, y: coordenada });
const faixas = z.number().int().min(0).max(LIMITE_FAIXAS_POR_LADO);

const lateral = z.number().min(0).max(LIMITE_LARGURA_LATERAL);

const perfil = {
  superficie: z.enum(['asfalto', 'terra']).default(PERFIL_VIA_PADRAO.superficie),
  acostamentoEsquerda: lateral.default(0),
  acostamentoDireita: lateral.default(0),
  canteiro: lateral.default(0),
  meioFioEsquerda: z.boolean().default(false),
  meioFioDireita: z.boolean().default(false),
  pintura: z.object({
    eixo: z.enum(['seccionada', 'continua', 'dupla', 'nenhuma']),
    divisorias: z.enum(['seccionada', 'continua', 'nenhuma']),
    bordas: z.boolean(),
  }).default(() => ({ ...PERFIL_VIA_PADRAO.pintura })),
};

const configuracaoFaixas = { faixasEsquerda: faixas, faixasDireita: faixas, larguraFaixa: dimensao };
const temFaixa = (item: { faixasEsquerda: number; faixasDireita: number }) => item.faixasEsquerda + item.faixasDireita > 0;
const posicaoEixo = z.number().min(0).max(1);

const via = z.object({
  id,
  tipo: z.literal('via'),
  eixo: z.object({ inicio: ponto, meio: ponto, fim: ponto }),
  secoes: z.array(z.object({ posicao: posicaoEixo, fim: posicaoEixo.default(0), ...configuracaoFaixas }).refine(temFaixa))
    .min(1).max(LIMITE_SECOES_CROQUI)
    // Cada transição tem extensão própria e não invade a anterior.
    .refine(secoes => secoes.every((secao, indice) => indice === 0
      ? secao.posicao === 0 && secao.fim === 0
      : secao.posicao >= secoes[indice - 1].fim && secao.fim > secao.posicao)),
  ...perfil,
});

const cruzamento = z.object({
  id,
  tipo: z.literal('cruzamento'),
  x: coordenada,
  y: coordenada,
  bracos: z.array(z.object({
    angulo: z.number().min(-360).max(360),
    comprimento: dimensao,
    ...configuracaoFaixas,
    ...perfil,
  }).refine(temFaixa)).min(3).max(4),
});

const area = z.object({
  id,
  tipo: z.literal('area'),
  superficie: z.enum(['asfalto', 'terra', 'calcada', 'vegetacao']),
  pontos: z.array(ponto).min(3).max(LIMITE_PONTOS_AREA),
});

const elemento = z.object({
  id,
  tipo: z.enum(['automovel', 'poste']),
  x: coordenada,
  y: coordenada,
  rotacao: z.number().min(-360).max(360),
  comprimento: dimensao,
  largura: dimensao,
  cor: z.string().regex(/^#[0-9a-f]{6}$/i),
  rotulo: texto,
});

const extremidade = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('livre'), x: coordenada, y: coordenada }),
  z.object({ tipo: z.literal('ancora'), objetoId: id, ancora: z.string().max(40) }),
]);

const cota = z.object({ id, tipo: z.literal('cota'), inicio: extremidade, fim: extremidade, texto });

const esquemaDocumento: z.ZodType<DocumentoCroqui> = z.object({
  formato: z.literal('lawdo-croqui'),
  versao: z.literal(VERSAO_CROQUI),
  id,
  enquadramento: z.enum(['paisagem', 'retrato']),
  objetos: z.array(z.union([via, cruzamento, area, elemento, cota])).max(LIMITE_OBJETOS_CROQUI),
}).superRefine((documento, contexto) => {
  const porId = new Map(documento.objetos.map(objeto => [objeto.id, objeto]));
  if (porId.size !== documento.objetos.length) contexto.addIssue({ code: 'custom', message: 'Identificadores repetidos.' });
  for (const objeto of documento.objetos) {
    if (objeto.tipo !== 'cota') continue;
    for (const ponta of [objeto.inicio, objeto.fim]) {
      if (ponta.tipo !== 'ancora') continue;
      const alvo = porId.get(ponta.objetoId);
      if (!alvo || (alvo.tipo !== 'automovel' && alvo.tipo !== 'poste') || !ANCORAS_CROQUI[alvo.tipo].includes(ponta.ancora)) {
        contexto.addIssue({ code: 'custom', message: 'Cota vinculada a um ponto inexistente.' });
      }
    }
  }
});

export type LeituraCroqui = { ok: true; documento: DocumentoCroqui } | { ok: false; erro: string };

export function interpretarCroqui(valor: unknown): LeituraCroqui {
  const cabecalho = z.object({ formato: z.literal('lawdo-croqui'), versao: z.number().int() }).safeParse(valor);
  if (!cabecalho.success) return { ok: false, erro: 'O arquivo não é um projeto de croqui do laWdo.' };
  if (cabecalho.data.versao > VERSAO_CROQUI) {
    return { ok: false, erro: 'Este croqui foi criado por uma versão mais recente do laWdo. Atualize o aplicativo para abri-lo.' };
  }
  const resultado = esquemaDocumento.safeParse(valor);
  return resultado.success
    ? { ok: true, documento: resultado.data }
    : { ok: false, erro: 'O projeto de croqui está incompleto ou contém dados inválidos.' };
}
