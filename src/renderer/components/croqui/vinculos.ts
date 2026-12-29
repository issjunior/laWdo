import type {
  CruzamentoCroqui, DocumentoCroqui, LinhaPinturaCroqui, ObjetoCroqui, PinturaCroqui, PontoCroqui, ViaCroqui, VinculoViaCroqui,
} from '@shared/types/croqui.types';
import { meioCanteiro, pontoDoBraco, raioDoAnel } from './cruzamento';
import { estadoDaVia, pontoDoEixo, posicaoNoEixo } from './pista';

export type PinturaDeVia = PinturaCroqui | LinhaPinturaCroqui;

export const ehPintura = (objeto: ObjetoCroqui): objeto is PinturaDeVia => objeto.tipo === 'pintura' || objeto.tipo === 'linha';

const AMOSTRAS_LINHA = 24;
/** Folga além da pista para que um elemento solto perto dela ainda seja considerado sobre a via. */
const FOLGA_VINCULO = 60;
const MIOLO_CRUZAMENTO = 40;

export const normalizarAngulo = (angulo: number) => ((angulo % 360) + 540) % 360 - 180;

type Alvo = ViaCroqui | { cruzamento: CruzamentoCroqui; indice: number };

/** Situação da pista na posição `t`: ponto a `d` do eixo, sentido e larguras pavimentadas de cada lado. */
function quadro(alvo: Alvo, t: number, d: number) {
  if ('tipo' in alvo) {
    const amostra = pontoDoEixo(alvo.eixo, t);
    const estado = estadoDaVia(alvo, t);
    return {
      x: amostra.x + amostra.nx * d,
      y: amostra.y + amostra.ny * d,
      angulo: Math.atan2(-amostra.nx, amostra.ny) * 180 / Math.PI,
      esquerda: estado.meioCanteiro + estado.larguraEsquerda,
      direita: estado.meioCanteiro + estado.larguraDireita,
      canteiro: estado.meioCanteiro,
    };
  }
  const braco = alvo.cruzamento.bracos[alvo.indice];
  const canteiro = meioCanteiro(braco);
  return {
    ...pontoDoBraco(alvo.cruzamento, braco, t * braco.comprimento, d),
    angulo: braco.angulo,
    esquerda: canteiro + braco.faixasEsquerda * braco.larguraFaixa,
    direita: canteiro + braco.faixasDireita * braco.larguraFaixa,
    canteiro,
  };
}

function alvoDoVinculo(vinculo: VinculoViaCroqui, objetos: ObjetoCroqui[]): Alvo | null {
  const objeto = objetos.find(item => item.id === vinculo.objetoId);
  if (vinculo.braco === null) return objeto?.tipo === 'via' ? objeto : null;
  return objeto?.tipo === 'cruzamento' && objeto.bracos[vinculo.braco] ? { cruzamento: objeto, indice: vinculo.braco } : null;
}

/** Na rotatória, a pintura fica no trecho do braço que está fora do anel, mesmo que ele cresça. */
function foraDoAnel(alvo: Alvo, posicao: number, meiaExtensao: number) {
  if ('tipo' in alvo) return posicao;
  const raio = raioDoAnel(alvo.cruzamento);
  return raio ? Math.min(1, Math.max(posicao, (raio + meiaExtensao) / alvo.cruzamento.bracos[alvo.indice].comprimento)) : posicao;
}

/** Recalcula a geometria gravada da pintura vinculada; sem a via, o elemento fica onde estava. */
export function sincronizarPintura<T extends PinturaDeVia>(objeto: T, objetos: ObjetoCroqui[]): T {
  const { vinculo } = objeto;
  if (!vinculo) return objeto;
  const alvo = alvoDoVinculo(vinculo, objetos);
  if (!alvo) return { ...objeto, vinculo: null };

  if (objeto.tipo === 'linha') {
    const [de, ate] = [foraDoAnel(alvo, vinculo.posicao, 0), foraDoAnel(alvo, vinculo.fim, 0)];
    const pontos = Array.from({ length: AMOSTRAS_LINHA + 1 }, (_, i) => {
      const { x, y } = quadro(alvo, de + (ate - de) * i / AMOSTRAS_LINHA, vinculo.deslocamento);
      return { x, y };
    });
    return { ...objeto, pontos };
  }

  const posicao = foraDoAnel(alvo, vinculo.posicao, objeto.comprimento / 2);
  const base = quadro(alvo, posicao, 0);
  let centro = vinculo.deslocamento;
  let largura = objeto.largura;
  if (objeto.forma === 'faixa-pedestres') {
    centro = (base.direita - base.esquerda) / 2;
    largura = base.direita + base.esquerda;
  } else if (objeto.forma === 'retencao') {
    // Ocupa as faixas do lado em que foi posta; sem faixas desse lado, a pista toda.
    let [de, ate] = vinculo.deslocamento >= 0 ? [base.canteiro, base.direita] : [-base.esquerda, -base.canteiro];
    if (ate - de <= 0) [de, ate] = [-base.esquerda, base.direita];
    centro = (de + ate) / 2;
    largura = ate - de;
  }
  const { x, y, angulo } = quadro(alvo, posicao, centro);
  // A seta aponta o sentido da faixa em que está.
  const rotacao = normalizarAngulo(objeto.forma === 'seta' && vinculo.deslocamento < 0 ? angulo + 180 : angulo);
  return { ...objeto, x, y, rotacao, largura: Math.max(1, largura) };
}

export function sincronizarVinculos(documento: DocumentoCroqui): DocumentoCroqui {
  if (!documento.objetos.some(objeto => ehPintura(objeto) && objeto.vinculo)) return documento;
  return { ...documento, objetos: documento.objetos.map(objeto => ehPintura(objeto) ? sincronizarPintura(objeto, documento.objetos) : objeto) };
}

/** Via ou braço sob o ponto, com a posição correspondente; `null` quando não há pista por perto. */
export function projetarNaPista(
  ponto: PontoCroqui, objetos: ObjetoCroqui[], preferido?: VinculoViaCroqui | null, incluirMiolo = false,
): VinculoViaCroqui | null {
  let melhor: VinculoViaCroqui | null = null;
  let distancia = Infinity;
  const avaliar = (objetoId: string, braco: number | null, alvo: Alvo, posicao: number) => {
    const eixo = quadro(alvo, posicao, 0);
    const radianos = eixo.angulo * Math.PI / 180;
    const d = -(ponto.x - eixo.x) * Math.sin(radianos) + (ponto.y - eixo.y) * Math.cos(radianos);
    const ao = (ponto.x - eixo.x) * Math.cos(radianos) + (ponto.y - eixo.y) * Math.sin(radianos);
    if (Math.abs(ao) > FOLGA_VINCULO || d > eixo.direita + FOLGA_VINCULO || -d > eixo.esquerda + FOLGA_VINCULO) return;
    // Onde as pistas se sobrepõem, a que já estava vinculada leva vantagem.
    const peso = Math.abs(d) + Math.abs(ao) - (preferido?.objetoId === objetoId && preferido.braco === braco ? 40 : 0);
    if (peso < distancia) {
      distancia = peso;
      melhor = { objetoId, braco, posicao, fim: posicao, deslocamento: d };
    }
  };
  for (const objeto of objetos) {
    if (objeto.tipo === 'via') avaliar(objeto.id, null, objeto, posicaoNoEixo(objeto.eixo, ponto));
    if (objeto.tipo !== 'cruzamento') continue;
    objeto.bracos.forEach((braco, indice) => {
      const radianos = braco.angulo * Math.PI / 180;
      const s = (ponto.x - objeto.x) * Math.cos(radianos) + (ponto.y - objeto.y) * Math.sin(radianos);
      const raio = raioDoAnel(objeto);
      // No anel, a pintura não pertence a braço algum.
      if (raio && s < raio) return;
      // No miolo do cruzamento não há como saber de qual braço se trata.
      if (!incluirMiolo && s < MIOLO_CRUZAMENTO && !(preferido?.objetoId === objeto.id && preferido.braco === indice)) return;
      avaliar(objeto.id, indice, { cruzamento: objeto, indice }, Math.max(0, Math.min(1, s / braco.comprimento)));
    });
  }
  return melhor;
}

/** No miolo o braço é arbitrário, mas a marcação precisa nascer vinculada para o arrasto levá-la ao braço escolhido. */
export function vinculoDaMarcacao(ponto: PontoCroqui, objetos: ObjetoCroqui[]): VinculoViaCroqui | null {
  return projetarNaPista(ponto, objetos) ?? projetarNaPista(ponto, objetos, null, true);
}

/** Vínculo de uma linha livre: as duas pontas precisam cair na mesma via. */
export function vinculoDaLinha(linha: LinhaPinturaCroqui, objetos: ObjetoCroqui[]): VinculoViaCroqui | null {
  const inicio = projetarNaPista(linha.pontos[0], objetos);
  if (!inicio) return null;
  const fim = projetarNaPista(linha.pontos[linha.pontos.length - 1], objetos, inicio);
  if (!fim || fim.objetoId !== inicio.objetoId || fim.braco !== inicio.braco || Math.abs(fim.posicao - inicio.posicao) < 0.01) return null;
  return { ...inicio, fim: fim.posicao, deslocamento: (inicio.deslocamento + fim.deslocamento) / 2 };
}

/** Arrasta a pintura; a vinculada continua presa à pista sob o novo lugar e se solta quando não há nenhuma. */
export function moverPintura<T extends PinturaDeVia>(objeto: T, dx: number, dy: number, objetos: ObjetoCroqui[]): T {
  const deslocado: PinturaDeVia = objeto.tipo === 'linha'
    ? { ...objeto, pontos: objeto.pontos.map(p => ({ x: p.x + dx, y: p.y + dy })) }
    : { ...(objeto as PinturaCroqui), x: (objeto as PinturaCroqui).x + dx, y: (objeto as PinturaCroqui).y + dy };
  const { vinculo } = objeto;
  if (!vinculo) return deslocado as T;
  const referencia = deslocado.tipo === 'linha' ? deslocado.pontos[Math.floor(deslocado.pontos.length / 2)] : deslocado;
  const novo = projetarNaPista(referencia, objetos, vinculo);
  if (!novo) return { ...deslocado, vinculo: null } as T;
  if (deslocado.tipo === 'pintura') return sincronizarPintura({ ...deslocado, vinculo: novo }, objetos) as T;
  const extensao = vinculo.fim - vinculo.posicao;
  // A extensão é negativa quando a linha corre contra o eixo; as duas pontas ficam entre 0 e 1.
  const posicao = Math.max(0, -extensao, Math.min(1, 1 - extensao, novo.posicao - extensao / 2));
  return sincronizarPintura({ ...deslocado, vinculo: { ...novo, posicao, fim: posicao + extensao } }, objetos) as T;
}

/** Comprimento aproximado, em unidades do documento, do eixo que o vínculo percorre. */
export function extensaoDoAlvo(vinculo: VinculoViaCroqui, objetos: ObjetoCroqui[]): number {
  const alvo = alvoDoVinculo(vinculo, objetos);
  if (!alvo) return 0;
  if (!('tipo' in alvo)) return alvo.cruzamento.bracos[alvo.indice].comprimento;
  let total = 0;
  let anterior = pontoDoEixo(alvo.eixo, 0);
  for (let i = 1; i <= 32; i += 1) {
    const atual = pontoDoEixo(alvo.eixo, i / 32);
    total += Math.hypot(atual.x - anterior.x, atual.y - anterior.y);
    anterior = atual;
  }
  return total;
}
