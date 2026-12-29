import { z } from 'zod';
import type {
  AnotacaoCroqui, DocumentoCroqui, ExtremidadeCota, ObjetoCroqui, OrientacaoCroqui, PerfilViaCroqui,
} from '../types/croqui.types.js';
import { ANCORAS_POR_TIPO, ELEMENTOS_CROQUI, ehTipoElemento, TIPOS_ELEMENTO, TIPOS_VERSAO_1 } from './catalogo.js';

/** Versão mais recente aceita; cada projeto é gravado com a menor versão que o descreve. */
export const VERSAO_CROQUI = 2;
export const LIMITE_OBJETOS_CROQUI = 2_000;
export const LIMITE_TEXTO_CROQUI = 80;
export const LIMITE_FAIXAS_POR_LADO = 6;
export const LIMITE_FAIXAS_ROTATORIA = 4;
export const LIMITE_SECOES_CROQUI = 50;
export const LIMITE_PONTOS_AREA = 200;
export const LIMITE_LARGURA_LATERAL = 400;
export const LIMITE_LARGURA_VEGETACAO = 1_000;
export const LIMITE_FRAGMENTOS = 300;
export const LIMITE_PONTOS_TRACADO = 200;
/** Tamanho máximo, em caracteres base64, de uma imagem incorporada. */
export const LIMITE_RECURSO_CROQUI = 12_000_000;

/** Valores usados em objetos novos e nos projetos salvos antes de cada campo existir. */
export const PERFIL_VIA_PADRAO: PerfilViaCroqui = {
  superficie: 'asfalto',
  acostamentoEsquerda: 0,
  acostamentoDireita: 0,
  canteiro: 0,
  meioFioEsquerda: false,
  meioFioDireita: false,
  vegetacaoEsquerda: 0,
  vegetacaoDireita: 0,
  pintura: { eixo: 'seccionada', divisorias: 'seccionada', bordas: true },
};

/** Uma unidade do documento equivale a 0,1 mm na figura impressa. Os pixels correspondem a 300 ppp. */
export const FOLHAS_CROQUI: Record<OrientacaoCroqui, {
  largura: number; altura: number; larguraCm: number; alturaCm: number; larguraPx: number; alturaPx: number;
}> = {
  paisagem: { largura: 1600, altura: 1200, larguraCm: 16, alturaCm: 12, larguraPx: 1890, alturaPx: 1417 },
  retrato: { largura: 1600, altura: 2200, larguraCm: 16, alturaCm: 22, larguraPx: 1890, alturaPx: 2598 },
};

/** Pontos em que cotas, setas e balões podem se prender; vazio quando o objeto não aceita vínculo. */
export function ancorasDoTipo(tipo: ObjetoCroqui['tipo']): readonly string[] {
  return ehTipoElemento(tipo) ? ELEMENTOS_CROQUI[tipo].ancoras : ANCORAS_POR_TIPO[tipo] ?? [];
}

export const ehAnotacao = (objeto: ObjetoCroqui): objeto is AnotacaoCroqui =>
  objeto.tipo === 'cota' || objeto.tipo === 'seta' || objeto.tipo === 'balao' || objeto.tipo === 'circulo';

/** Pontos de uma anotação que podem estar presos a outro objeto. */
export function extremidadesDe(objeto: ObjetoCroqui): ExtremidadeCota[] {
  if (objeto.tipo === 'cota' || objeto.tipo === 'seta') return [objeto.inicio, objeto.fim];
  if (objeto.tipo === 'balao') return [objeto.alvo];
  return objeto.tipo === 'circulo' ? [objeto.centro] : [];
}

const id = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const coordenada = z.number().min(-100_000).max(100_000);
const dimensao = z.number().min(1).max(10_000);
const texto = z.string().max(LIMITE_TEXTO_CROQUI);
const ponto = z.object({ x: coordenada, y: coordenada });
const faixas = z.number().int().min(0).max(LIMITE_FAIXAS_POR_LADO);

const lateral = z.number().min(0).max(LIMITE_LARGURA_LATERAL);
const vegetacao = z.number().min(0).max(LIMITE_LARGURA_VEGETACAO);
/** Campos presentes em todos os objetos. */
const base = { id, bloqueado: z.boolean().optional() };
const cor = z.string().regex(/^#[0-9a-f]{6}$/i);

const perfil = {
  superficie: z.enum(['asfalto', 'terra']).default(PERFIL_VIA_PADRAO.superficie),
  acostamentoEsquerda: lateral.default(0),
  acostamentoDireita: lateral.default(0),
  canteiro: lateral.default(0),
  meioFioEsquerda: z.boolean().default(false),
  meioFioDireita: z.boolean().default(false),
  vegetacaoEsquerda: vegetacao.default(0),
  vegetacaoDireita: vegetacao.default(0),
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
  ...base,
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
  ...base,
  tipo: z.literal('cruzamento'),
  x: coordenada,
  y: coordenada,
  bracos: z.array(z.object({
    angulo: z.number().min(-360).max(360),
    comprimento: dimensao,
    ...configuracaoFaixas,
    ...perfil,
  }).refine(temFaixa)).min(3).max(4),
  rotatoria: z.object({ raioIlha: dimensao, faixas: z.number().int().min(1).max(LIMITE_FAIXAS_ROTATORIA), larguraFaixa: dimensao }).optional(),
});

const area = z.object({
  ...base,
  tipo: z.literal('area'),
  superficie: z.enum(['asfalto', 'terra', 'calcada', 'vegetacao']),
  pontos: z.array(ponto).min(3).max(LIMITE_PONTOS_AREA),
});

const vinculo = z.object({
  objetoId: id,
  braco: z.number().int().min(0).max(3).nullable(),
  posicao: z.number().min(0).max(1),
  fim: z.number().min(0).max(1),
  deslocamento: coordenada,
}).nullable();

const pintura = z.object({
  ...base,
  tipo: z.literal('pintura'),
  forma: z.enum(['faixa-pedestres', 'retencao', 'seta']),
  direcao: z.enum(['frente', 'esquerda', 'direita', 'frente-esquerda', 'frente-direita']),
  x: coordenada,
  y: coordenada,
  rotacao: z.number().min(-360).max(360),
  comprimento: dimensao,
  largura: dimensao,
  vinculo,
});

const linha = z.object({
  ...base,
  tipo: z.literal('linha'),
  estilo: z.enum(['continua', 'seccionada', 'dupla']),
  cor: z.enum(['branca', 'amarela']),
  pontos: z.array(ponto).min(2).max(LIMITE_PONTOS_TRACADO),
  espessura: dimensao,
  vinculo,
});

const elemento = z.object({
  ...base,
  tipo: z.enum(TIPOS_ELEMENTO),
  x: coordenada,
  y: coordenada,
  rotacao: z.number().min(-360).max(360),
  comprimento: dimensao,
  largura: dimensao,
  cor,
  rotulo: texto,
  valor: z.string().max(8).optional(),
  vista: z.enum(['cima', 'tombado-direita', 'tombado-esquerda']).optional(),
  posicao: z.enum(['anterior', 'impacto', 'repouso']).optional(),
  grupo: id.optional(),
});

const eixo = z.object({ inicio: ponto, meio: ponto, fim: ponto });

const frenagem = z.object({ ...base, tipo: z.literal('frenagem'), eixo, largura: dimensao, rotulo: texto });

const sulcagem = z.object({
  ...base,
  tipo: z.literal('sulcagem'),
  pontos: z.array(ponto).min(2).max(LIMITE_PONTOS_TRACADO),
  espessura: dimensao,
  rotulo: texto,
});

const detritos = z.object({
  ...base,
  tipo: z.literal('detritos'),
  fragmentos: z.array(z.object({ x: coordenada, y: coordenada, tamanho: dimensao, rotacao: z.number().min(-360).max(360) }))
    .min(1).max(LIMITE_FRAGMENTOS),
  rotulo: texto,
});

const extremidade = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('livre'), x: coordenada, y: coordenada }),
  z.object({ tipo: z.literal('ancora'), objetoId: id, ancora: z.string().max(40) }),
]);

const deslocamentoTexto = ponto.optional();

const ponta = z.enum(['nenhuma', 'seta', 'bola', 'traco']);
const estilo = z.object({
  traco: z.enum(['cheio', 'tracejado', 'pontilhado', 'traco-ponto']).optional(),
  inicio: ponta.optional(),
  fim: ponta.optional(),
  espessura: z.number().min(1).max(30).optional(),
  cor: cor.optional(),
}).optional();

const cota = z.object({ ...base, tipo: z.literal('cota'), inicio: extremidade, fim: extremidade, texto, deslocamentoTexto, estilo });
const seta = z.object({ ...base, tipo: z.literal('seta'), inicio: extremidade, fim: extremidade, texto, deslocamentoTexto, estilo });
const balao = z.object({ ...base, tipo: z.literal('balao'), alvo: extremidade, x: coordenada, y: coordenada, texto });
const circulo = z.object({
  ...base, tipo: z.literal('circulo'), centro: extremidade, raio: dimensao, tracejado: z.boolean(), texto, deslocamentoTexto,
});
const textoLivre = z.object({
  ...base, tipo: z.literal('texto'), x: coordenada, y: coordenada, rotacao: z.number().min(-360).max(360), tamanho: z.number().min(10).max(200), texto,
});
const trajetoria = z.object({
  ...base,
  tipo: z.literal('trajetoria'),
  pontos: z.array(ponto).min(2).max(LIMITE_PONTOS_TRACADO),
  cor,
  rotulo: texto,
});

const legenda = z.object({
  visivel: z.boolean(),
  x: coordenada,
  y: coordenada,
  itens: z.array(z.object({ objetoId: id, descricao: texto.optional(), oculto: z.boolean().optional() })).max(LIMITE_OBJETOS_CROQUI),
});

const recurso = z.object({
  id,
  mime: z.enum(['image/jpeg', 'image/png']),
  dados: z.string().min(1).max(LIMITE_RECURSO_CROQUI).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  largura: z.number().int().min(1).max(12_000),
  altura: z.number().int().min(1).max(12_000),
});

const fundo = z.object({
  recursoId: id,
  x: coordenada,
  y: coordenada,
  largura: dimensao.max(100_000),
  altura: dimensao.max(100_000),
  rotacao: z.number().min(-360).max(360),
  opacidade: z.number().min(0.05).max(1),
  bloqueado: z.boolean(),
  visivel: z.boolean(),
  fonte: z.enum(['google', 'osm', 'outra']),
  consultadoEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  credito: z.string().max(160),
});

const esquemaDocumento: z.ZodType<DocumentoCroqui> = z.object({
  formato: z.literal('lawdo-croqui'),
  versao: z.union([z.literal(1), z.literal(2)]),
  id,
  enquadramento: z.enum(['paisagem', 'retrato']),
  objetos: z.array(z.union([via, cruzamento, area, elemento, frenagem, sulcagem, detritos, pintura, linha, textoLivre, trajetoria, cota, seta, balao, circulo]))
    .max(LIMITE_OBJETOS_CROQUI),
  legenda: legenda.optional(),
  recursos: z.array(recurso).max(2).optional(),
  fundo: fundo.optional(),
}).superRefine((documento, contexto) => {
  if (documento.fundo && !documento.recursos?.some(item => item.id === documento.fundo?.recursoId)) {
    contexto.addIssue({ code: 'custom', message: 'A imagem de fundo não está no projeto.' });
  }
  const porId = new Map(documento.objetos.map(objeto => [objeto.id, objeto]));
  if (porId.size !== documento.objetos.length) contexto.addIssue({ code: 'custom', message: 'Identificadores repetidos.' });
  for (const objeto of documento.objetos) {
    if ((objeto.tipo === 'pintura' || objeto.tipo === 'linha') && objeto.vinculo) {
      const alvo = porId.get(objeto.vinculo.objetoId);
      const braco = objeto.vinculo.braco;
      const existe = braco === null ? alvo?.tipo === 'via' : alvo?.tipo === 'cruzamento' && braco < alvo.bracos.length;
      if (!existe) contexto.addIssue({ code: 'custom', message: 'Pintura vinculada a uma via inexistente.' });
    }
    for (const ponta of extremidadesDe(objeto)) {
      if (ponta.tipo !== 'ancora') continue;
      const alvo = porId.get(ponta.objetoId);
      if (!alvo || !ancorasDoTipo(alvo.tipo).includes(ponta.ancora)) {
        contexto.addIssue({ code: 'custom', message: 'Anotação vinculada a um ponto inexistente.' });
      }
    }
  }
});

/** Versões anteriores do laWdo recusam a 2 pedindo atualização, em vez de perder o que não conhecem. */
function versaoNecessaria(documento: DocumentoCroqui): DocumentoCroqui['versao'] {
  return documento.objetos.some(objeto => (objeto.tipo === 'cruzamento' && objeto.rotatoria)
    || (ehTipoElemento(objeto.tipo) && !TIPOS_VERSAO_1.has(objeto.tipo))
    || extremidadesDe(objeto).some(ponta => ponta.tipo === 'ancora' && ponta.ancora === 'base')) ? 2 : 1;
}

export type LeituraCroqui = { ok: true; documento: DocumentoCroqui } | { ok: false; erro: string };

export function interpretarCroqui(valor: unknown): LeituraCroqui {
  const cabecalho = z.object({ formato: z.literal('lawdo-croqui'), versao: z.number().int() }).safeParse(valor);
  if (!cabecalho.success) return { ok: false, erro: 'O arquivo não é um projeto de croqui do laWdo.' };
  if (cabecalho.data.versao > VERSAO_CROQUI) {
    return { ok: false, erro: 'Este croqui foi criado por uma versão mais recente do laWdo. Atualize o aplicativo para abri-lo.' };
  }
  const resultado = esquemaDocumento.safeParse(valor);
  return resultado.success
    ? { ok: true, documento: { ...resultado.data, versao: versaoNecessaria(resultado.data) } }
    : { ok: false, erro: 'O projeto de croqui está incompleto ou contém dados inválidos.' };
}
