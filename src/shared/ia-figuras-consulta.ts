/**
 * Regras das figuras enviadas com uma pergunta. Renderer e processo principal usam as mesmas:
 * divergir faria a interface prometer um envio que o principal recusa.
 */
import type { ModeloIaCatalogo } from './catalogos/modelos-ia.catalogo.js';
import type { QualidadeImagemIa } from './types/ia.types.js';

/** Folga do teto do provedor para instruções, texto, memória e formatação do pedido. */
export const MARGEM_REQUISICAO_FIGURAS_IA = 0.1;

export const ROTULOS_QUALIDADE_IMAGEM_IA: Record<QualidadeImagemIa, string> = {
  original: 'Original',
  alta: 'Alta',
  equilibrada: 'Equilibrada',
  economica: 'Econômica',
  muito_economica: 'Muito econômica',
};

// Estimativas folgadas, já em base64: só decidem o estado inicial. O tamanho real é conferido no envio.
const BYTES_ESTIMADOS_POR_IMAGEM: Record<QualidadeImagemIa, number> = {
  original: 1_600_000,
  alta: 700_000,
  equilibrada: 200_000,
  economica: 90_000,
  muito_economica: 55_000,
};

/** Várias imagens originais pesam demais: propõe a Econômica sem alterar a preferência salva. */
export function qualidadeEfetivaFiguras(salva: QualidadeImagemIa, imagens: number, manterOriginal: boolean): QualidadeImagemIa {
  return salva === 'original' && imagens > 1 && !manterOriginal ? 'economica' : salva;
}

export function limiteBytesPedidoFiguras(modelo: ModeloIaCatalogo): number {
  return Math.floor(modelo.limiteBytesRequisicao * (1 - MARGEM_REQUISICAO_FIGURAS_IA));
}

export function figurasCabemNaRequisicao(modelo: ModeloIaCatalogo, imagens: number, qualidade: QualidadeImagemIa): boolean {
  return imagens <= modelo.limiteImagensPorRequisicao
    && imagens * BYTES_ESTIMADOS_POR_IMAGEM[qualidade] <= limiteBytesPedidoFiguras(modelo);
}

/** A consulta só é dividida pelo tamanho; a forma da pergunta não interfere. */
export function consultaIaExigeDivisao(
  textosBlocos: string[],
  pergunta: string,
  memoria: Array<{ pergunta: string; resposta: string }>,
  orcamento: number,
): boolean {
  const tamanhoMemoria = memoria.reduce((total, item) => total + item.pergunta.length + item.resposta.length, 0);
  const tamanho = textosBlocos.reduce((total, texto) => total + texto.length, tamanhoMemoria + pergunta.length);
  return textosBlocos.length > 1 && tamanho > Math.floor(orcamento * 0.55);
}

/** Números em ordem, com os trechos seguidos resumidos: "1–3, 7". */
export function formatarNumerosFiguras(numeros: number[]): string {
  const ordenados = [...numeros].sort((a, b) => a - b);
  const trechos: string[] = [];
  for (let inicio = 0, fim = 0; inicio < ordenados.length; inicio = fim + 1) {
    fim = inicio;
    while (ordenados[fim + 1] === ordenados[fim] + 1) fim += 1;
    if (fim - inicio < 2) {
      trechos.push(...ordenados.slice(inicio, fim + 1).map(String));
    } else {
      trechos.push(`${ordenados[inicio]}–${ordenados[fim]}`);
    }
  }
  return trechos.join(', ');
}

export function perguntaTrataDeImagens(pergunta: string): boolean {
  return /(figura|imagem|imagens|foto|ilustra|vis[ií]ve[il]|aparece|enquadramento)/i.test(pergunta);
}
