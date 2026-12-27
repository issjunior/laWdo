import { parsearSecoesEstruturais } from '@/lib/estrutura-laudo';
import { calcularNumeracaoSecoes } from '@shared/utils/numeracao-secoes';

interface PendenciaSecaoConclusaoLaudo {
  titulo: string;
  camposReservados: number;
  figurasDummy: number;
}

export interface PendenciasConclusaoLaudo {
  camposReservados: number;
  figurasDummy: number;
  secoes: PendenciaSecaoConclusaoLaudo[];
}

function contarOcorrenciasXxx(texto: string): number {
  return texto.match(/XXX/gi)?.length ?? 0;
}

function identificarPendenciasNoConteudo(html: string): Omit<PendenciaSecaoConclusaoLaudo, 'titulo'> {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  documento.querySelectorAll('[data-cond-suprimido="true"]').forEach(bloco => bloco.remove());
  const camposReservados = Array.from(documento.querySelectorAll<HTMLElement>('[data-reservado="true"]'))
    .filter(campo => campo.textContent?.trim().toUpperCase() === 'XXX')
    .length;
  const arvore = documento.createTreeWalker(documento.body, NodeFilter.SHOW_TEXT);
  let camposLegados = 0;

  while (arvore.nextNode()) {
    const texto = arvore.currentNode as Text;
    const elementoPai = texto.parentElement;
    if (!elementoPai || elementoPai.closest('[data-reservado="true"]')) continue;
    if (elementoPai.closest('script, style, template')) continue;
    camposLegados += contarOcorrenciasXxx(texto.textContent ?? '');
  }

  return {
    camposReservados: camposReservados + camposLegados,
    figurasDummy: documento.querySelectorAll('.laudo-figure[data-dummy="true"]').length,
  };
}

/** Recebe o laudo com os placeholders resolvidos: no conteúdo salvo, uma tabela da REP é só a chave, sem os `XXX`. */
export function identificarPendenciasConclusaoLaudo(html: string): PendenciasConclusaoLaudo {
  if (!html) return { camposReservados: 0, figurasDummy: 0, secoes: [] };

  const estrutura = parsearSecoesEstruturais(html);
  const numeracoes = calcularNumeracaoSecoes(estrutura);
  const secoes = estrutura
    .map((secao, indice) => ({
      titulo: [numeracoes[indice], secao.titulo].filter(Boolean).join(' '),
      ...identificarPendenciasNoConteudo(secao.conteudo),
    }))
    .filter(secao => secao.camposReservados > 0 || secao.figurasDummy > 0);

  return secoes.reduce<PendenciasConclusaoLaudo>((acumulado, secao) => ({
    camposReservados: acumulado.camposReservados + secao.camposReservados,
    figurasDummy: acumulado.figurasDummy + secao.figurasDummy,
    secoes: [...acumulado.secoes, secao],
  }), { camposReservados: 0, figurasDummy: 0, secoes: [] });
}

export function possuiPendenciasConclusaoLaudo(pendencias: PendenciasConclusaoLaudo): boolean {
  return pendencias.camposReservados > 0 || pendencias.figurasDummy > 0;
}
