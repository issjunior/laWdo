/**
 * Comparação local entre o trecho original e a proposta de reescrita: destaques palavra a palavra
 * e conferência dos dados que a IA não pode mudar sem aviso. Não depende do modo de privacidade.
 */
import { FONTE_REFERENCIA } from '@shared/placeholders/referencia';

export interface TrechoComparado {
  tipo: 'igual' | 'removido' | 'acrescentado';
  texto: string;
}

export interface DiferencaDadosIa {
  removidos: string[];
  acrescentados: string[];
  /** Os mesmos dados aparecem em outra ordem, o que pode trocar a que cada um se refere. */
  reordenados: boolean;
}

const UNIDADES = 'km/h|m/s|kgf|mm²|mm³|cm²|cm³|m²|m³|mm|cm|km|kg|mg|ml|mL|m|g|L|l|h|min|s|%|°C|°|V|A|W|J|Hz'
  + '|metros?|centímetros?|milímetros?|quilômetros?|gramas?|quilogramas?|quilos?|miligramas?|litros?|mililitros?'
  + '|graus?|segundos?|minutos?|horas?|dias?|meses|mês|anos?|polegadas?|joules?|volts?';
const UNIDADE_A_SEGUIR = new RegExp(`^\\s*(?:${UNIDADES})(?![\\p{L}\\d])`, 'u');
const POR_EXTENSO = 'zero|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze'
  + '|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa'
  + '|cem|cento|duzent[oa]s|trezent[oa]s|quatrocent[oa]s|quinhent[oa]s|seiscent[oa]s|setecent[oa]s|oitocent[oa]s|novecent[oa]s|mil|milhão|milhões';
const MESES = 'janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';

const PADROES: Array<{ expressao: RegExp; aceitaUnidade?: boolean; exigeDigito?: boolean }> = [
  { expressao: new RegExp(FONTE_REFERENCIA, 'gi') },
  { expressao: /(?:https?:\/\/|www\.)[^\s<>"']+/gi },
  // Placas com separador e siglas de registro, cujas letras também identificam.
  { expressao: /(?<![\p{L}\d])[A-Z]{3}[ -]?\d[A-Z0-9]\d{2}(?![\p{L}\d])/gu },
  { expressao: /(?<![\p{L}\d])(?:REP|RDO|BO|IML)(?![\p{L}\d])/gu },
  // Qualquer sequência com algarismo: número, data, processo, série ou medida colada à unidade.
  { expressao: /(?:(?<![\p{L}\d])[.,-])?[\p{L}\d]+(?:[.,:/\\'-][\p{L}\d]+)*/gu, aceitaUnidade: true, exigeDigito: true },
  { expressao: new RegExp(`(?<![\\p{L}\\d])(?:${POR_EXTENSO})(?![\\p{L}\\d])`, 'giu'), aceitaUnidade: true },
  { expressao: new RegExp(`(?<![\\p{L}\\d])(?:${MESES})(?![\\p{L}\\d])`, 'giu') },
];

/** Dados conferíveis do texto, na ordem em que aparecem. */
export function extrairDadosConferiveisIa(texto: string): string[] {
  const achados: Array<{ posicao: number; fim: number; dado: string }> = [];
  for (const { expressao, aceitaUnidade, exigeDigito } of PADROES) {
    for (const ocorrencia of texto.matchAll(expressao)) {
      let dado = ocorrencia[0];
      if (exigeDigito && !/\d/.test(dado)) continue;
      // O trecho já reconhecido por um padrão anterior (placa, referência, URL) conta uma vez só.
      if (achados.some(achado => ocorrencia.index >= achado.posicao && ocorrencia.index < achado.fim)) continue;
      if (aceitaUnidade) dado += UNIDADE_A_SEGUIR.exec(texto.slice(ocorrencia.index + dado.length))?.[0] ?? '';
      achados.push({ posicao: ocorrencia.index, fim: ocorrencia.index + dado.length, dado });
    }
  }
  return achados.sort((a, b) => a.posicao - b.posicao).map(achado => achado.dado.replace(/\s+/g, ' '));
}

/** "10 cm" e "10cm" são o mesmo dado; maiúscula de início de frase não muda uma palavra. */
const chaveDado = (dado: string): string => {
  const semEspacos = dado.replace(/\s+/g, '');
  return /\d/.test(semEspacos) ? semEspacos : semEspacos.toLocaleLowerCase('pt-BR');
};

function sobras(origem: string[], destino: string[]): string[] {
  const disponiveis = new Map<string, number>();
  destino.forEach(dado => disponiveis.set(chaveDado(dado), (disponiveis.get(chaveDado(dado)) ?? 0) + 1));
  return origem.filter(dado => {
    const restantes = disponiveis.get(chaveDado(dado)) ?? 0;
    if (restantes) disponiveis.set(chaveDado(dado), restantes - 1);
    return !restantes;
  });
}

export function compararDadosIa(original: string, proposto: string): DiferencaDadosIa {
  const antes = extrairDadosConferiveisIa(original);
  const depois = extrairDadosConferiveisIa(proposto);
  const removidos = sobras(antes, depois);
  const acrescentados = sobras(depois, antes);
  return {
    removidos,
    acrescentados,
    reordenados: !removidos.length && !acrescentados.length
      && antes.some((dado, indice) => chaveDado(dado) !== chaveDado(depois[indice])),
  };
}

const ELEMENTOS_BLOCO = 'p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, table, ul, ol, br';

/** Texto legível do trecho, com os blocos em linhas separadas. */
export function textoParaComparacaoIa(html: string): string {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  documento.querySelectorAll('script, style').forEach(elemento => elemento.remove());
  documento.querySelectorAll('td, th').forEach(celula => celula.append(' '));
  documento.querySelectorAll(ELEMENTOS_BLOCO).forEach(bloco => bloco.after('\n'));
  return (documento.body.textContent ?? '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
}

// Acima disso a matriz pesa na interface: o miolo inteiro é mostrado como trocado.
const LIMITE_CELULAS_COMPARACAO = 4_000_000;

export function compararPalavrasIa(original: string, proposto: string): TrechoComparado[] {
  const dividir = (texto: string) => texto.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];
  const antes = dividir(original);
  const depois = dividir(proposto);
  let inicio = 0;
  while (inicio < antes.length && inicio < depois.length && antes[inicio] === depois[inicio]) inicio += 1;
  let fim = 0;
  while (fim < antes.length - inicio && fim < depois.length - inicio && antes[antes.length - 1 - fim] === depois[depois.length - 1 - fim]) fim += 1;
  const a = antes.slice(inicio, antes.length - fim);
  const b = depois.slice(inicio, depois.length - fim);

  const trechos: TrechoComparado[] = [];
  const acrescentar = (tipo: TrechoComparado['tipo'], texto: string) => {
    const ultimo = trechos.at(-1);
    if (ultimo?.tipo === tipo) ultimo.texto += texto;
    else if (texto) trechos.push({ tipo, texto });
  };
  acrescentar('igual', antes.slice(0, inicio).join(''));

  if (a.length * b.length > LIMITE_CELULAS_COMPARACAO) {
    acrescentar('removido', a.join(''));
    acrescentar('acrescentado', b.join(''));
  } else {
    // Maior subsequência comum, preenchida de trás para frente para ler na ordem do texto.
    const largura = b.length + 1;
    const comuns = new Uint32Array((a.length + 1) * largura);
    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        comuns[i * largura + j] = a[i] === b[j]
          ? comuns[(i + 1) * largura + j + 1] + 1
          : Math.max(comuns[(i + 1) * largura + j], comuns[i * largura + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        acrescentar('igual', a[i]);
        i += 1;
        j += 1;
      } else if (i < a.length && (j >= b.length || comuns[(i + 1) * largura + j] >= comuns[i * largura + j + 1])) {
        acrescentar('removido', a[i]);
        i += 1;
      } else {
        acrescentar('acrescentado', b[j]);
        j += 1;
      }
    }
  }

  acrescentar('igual', antes.slice(antes.length - fim).join(''));
  return trechos;
}
