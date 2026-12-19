/**
 * Figuras do contexto de uma pergunta: inventário a partir do HTML do laudo (sem tocar no editor)
 * e decisão do que segue com o pedido.
 */
import type { ModeloIaCatalogo } from '@shared/catalogos/modelos-ia.catalogo';
import { PREFIXO_LEGENDA_FIGURA } from '@shared/figura/html';
import { figurasCabemNaRequisicao, qualidadeEfetivaFiguras } from '@shared/ia-figuras-consulta';
import type { BlocoContextoIa, FigurasPerguntaIa, QualidadeImagemIa } from '@shared/types/ia.types';

export const SEM_LEGENDA = 'Sem legenda';

// Figura sem identificador próprio: a chave segue a numeração e não serve para acompanhar mudanças.
const PREFIXO_SEM_IDENTIDADE = 'sem-id-';

export type FiguraInventariada = FigurasPerguntaIa['itens'][number] & {
  /** Chave da seção em que a figura está. */
  secaoChave: string;
};

/** Escolha do perito. Vale para o contexto e o modelo em que foi feita. */
export interface PreferenciaFiguras {
  escopo: string;
  modelo: string | null;
  incluir: boolean | null;
  chaves: string[] | null;
  manterOriginal: boolean;
}

// Trechos suprimidos e prévias repetidas não fazem parte do laudo visível.
const SELETOR_FORA_DO_LAUDO = '[data-cond-suprimido="true"], [data-placeholder-preview="true"]';

/**
 * Todas as seções entram na numeração, para "Figura 3" ser a mesma da legenda; só as consultadas
 * entram na lista. Molduras de exemplo do template contam no número, mas não são fotos.
 */
export function inventariarFiguras(
  secoes: Array<{ chave: string; indice: number; conteudo: string }>,
  consultadas: ReadonlySet<string>,
  resolverTexto: (html: string) => string,
): FiguraInventariada[] {
  const figuras: FiguraInventariada[] = [];
  const vistas = new Set<string>();
  let numero = 0;
  for (const secao of [...secoes].sort((a, b) => a.indice - b.indice)) {
    if (!secao.conteudo.includes('laudo-figure')) continue;
    const documento = new DOMParser().parseFromString(secao.conteudo, 'text/html');
    for (const figura of documento.querySelectorAll('.laudo-figure')) {
      numero += 1;
      const imagemId = figura.getAttribute('data-image-id');
      if (!consultadas.has(secao.chave) || !imagemId || figura.getAttribute('data-dummy') === 'true'
        || figura.closest(SELETOR_FORA_DO_LAUDO)) continue;
      const ocorrencia = figura.getAttribute('data-figure-id');
      const chave = ocorrencia && !vistas.has(ocorrencia) ? ocorrencia : `${PREFIXO_SEM_IDENTIDADE}${numero}`;
      vistas.add(chave);
      const legenda = resolverTexto(figura.querySelector('figcaption')?.innerHTML ?? '')
        .replace(PREFIXO_LEGENDA_FIGURA, '').trim();
      figuras.push({ chave, numero, legenda, imagemId, secaoChave: secao.chave });
    }
  }
  return figuras;
}

/** Identifica o que foi visto numa figura: trocar a foto ou a legenda muda a assinatura. */
export function assinaturaFigura(chave: string, imagemId: string, legenda: string): string {
  const ocorrencia = chave.startsWith(PREFIXO_SEM_IDENTIDADE) ? '' : chave;
  return `figura:${ocorrencia}|${imagemId}|${legenda || SEM_LEGENDA}`;
}

export function blocoDaFigura(
  figura: FiguraInventariada,
  secao: { id: string; titulo: string },
  ordem: number,
): BlocoContextoIa {
  return {
    id: `figura-${figura.numero}`,
    tipo: 'figura',
    ordem,
    secaoId: secao.id,
    secaoTitulo: secao.titulo,
    titulo: `Figura ${figura.numero}`,
    texto: figura.legenda || SEM_LEGENDA,
    ancora: figura.chave,
    imagemId: figura.imagemId,
  };
}

const imagensDistintas = (figuras: Array<{ imagemId: string }>): number => (
  new Set(figuras.map(figura => figura.imagemId)).size
);

interface EntradaAvaliacao {
  figuras: FiguraInventariada[];
  modelo: ModeloIaCatalogo;
  modeloCompativel: ModeloIaCatalogo | null;
  protegido: boolean;
  contextoExigeDivisao: boolean;
  qualidadeSalva: QualidadeImagemIa;
  /** `null` quando não há escolha para este contexto e modelo. */
  preferencia: PreferenciaFiguras | null;
}

export function avaliarFiguras(entrada: EntradaAvaliacao): FigurasPerguntaIa | null {
  const { figuras, modelo, preferencia, qualidadeSalva } = entrada;
  if (!figuras.length) return null;
  const motivo = entrada.protegido ? 'protegido' as const
    : !modelo.suportaVisao ? 'sem_visao' as const
      : entrada.contextoExigeDivisao ? 'contexto_grande' as const
        : null;
  const manterOriginal = Boolean(preferencia?.manterOriginal);
  const total = imagensDistintas(figuras);
  const cabemTodas = motivo === null
    && figurasCabemNaRequisicao(modelo, total, qualidadeEfetivaFiguras(qualidadeSalva, total, manterOriginal));
  const incluir = motivo === null && (preferencia?.incluir ?? cabemTodas);
  const escolhidas = preferencia?.chaves ? new Set(preferencia.chaves) : null;
  const incluidas = !incluir ? []
    : escolhidas ? figuras.filter(figura => escolhidas.has(figura.chave))
      : cabemTodas ? figuras : [];
  const compativel = motivo === 'sem_visao' ? entrada.modeloCompativel : null;
  return {
    itens: figuras.map(({ chave, numero, legenda, imagemId }) => ({ chave, numero, legenda, imagemId })),
    incluir,
    incluidas: incluidas.map(figura => figura.chave),
    limite: modelo.limiteImagensPorRequisicao,
    cabemTodas,
    motivo,
    qualidade: qualidadeEfetivaFiguras(qualidadeSalva, incluidas.length ? imagensDistintas(incluidas) : total, manterOriginal),
    qualidadeSalva,
    modeloCompativel: compativel ? { id: compativel.id, rotulo: compativel.rotulo } : null,
  };
}
