import { obterDefinicao } from '@shared/placeholders/registro';

interface PlaceholderPersonalizado {
  chave: string;
  descricao?: string | null;
}

interface ValorResolvido {
  valor?: string;
}

function obterLetraArma(indice: number, valores: Record<string, ValorResolvido>): string {
  const letra = valores[`b602_arma_${indice}_letra`]?.valor?.trim();
  return letra || String.fromCharCode(65 + indice - 1);
}

export function descreverPlaceholderPendente(
  chave: string,
  placeholdersPersonalizados: PlaceholderPersonalizado[],
  valores: Record<string, ValorResolvido>,
): string {
  const definicao = obterDefinicao(chave);
  const personalizado = placeholdersPersonalizados.find(placeholder => placeholder.chave === chave);
  const rotulo = (definicao?.exame ? definicao.rotulo : undefined) || personalizado?.descricao || chave;
  const rotuloSemSufixoExame = rotulo.replace(/\s*\([A-Z]-?\d+\)$/u, '');
  const arma = chave.match(/^b602_arma_(\d+)_/);
  const peca = chave.match(/^b601_peca_(\d+)_/);
  const contexto = arma ? ` — Arma ${obterLetraArma(Number(arma[1]), valores)}` : peca ? ` — Item ${peca[1]}` : '';

  return `Campo pendente na REP: ${rotuloSemSufixoExame}${contexto}`;
}
