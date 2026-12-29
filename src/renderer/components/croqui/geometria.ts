import { ancorasDoTipo } from '@shared/croqui/documento';
import { ELEMENTOS_CROQUI, ehTipoElemento } from '@shared/croqui/catalogo';
import type {
  CirculoCroqui, CotaCroqui, EixoCroqui, ElementoCroqui, ExtremidadeCota, ObjetoCroqui, PontoCroqui, SetaCroqui, TipoElementoCroqui,
} from '@shared/types/croqui.types';

/** Posição dos eixos de rodas em relação ao centro, como fração do comprimento. */
export const RECUOS_RODAS: Partial<Record<TipoElementoCroqui, { dianteira: number; traseira: number }>> = {
  automovel: { dianteira: 0.32, traseira: 0.32 },
  caminhonete: { dianteira: 0.32, traseira: 0.32 },
  van: { dianteira: 0.33, traseira: 0.3 },
  motocicleta: { dianteira: 0.38, traseira: 0.38 },
  bicicleta: { dianteira: 0.36, traseira: 0.36 },
  patinete: { dianteira: 0.4, traseira: 0.4 },
  onibus: { dianteira: 0.34, traseira: 0.28 },
  caminhao: { dianteira: 0.38, traseira: 0.3 },
  carreta: { dianteira: 0.43, traseira: 0.36 },
  viatura: { dianteira: 0.32, traseira: 0.32 },
  ambulancia: { dianteira: 0.33, traseira: 0.3 },
};

export const ehElemento = (objeto: ObjetoCroqui): objeto is ElementoCroqui => ehTipoElemento(objeto.tipo);

export const centroide = (pontos: PontoCroqui[]): PontoCroqui => ({
  x: pontos.reduce((soma, p) => soma + p.x, 0) / (pontos.length || 1),
  y: pontos.reduce((soma, p) => soma + p.y, 0) / (pontos.length || 1),
});

function localDaAncora(elemento: ElementoCroqui, ancora: string): { comprimento: number; largura: number } {
  if (ancora === 'base') return { comprimento: 0, largura: 0.5 };
  const recuos = RECUOS_RODAS[elemento.tipo];
  if (!recuos || !ancora.startsWith('roda-')) return { comprimento: 0, largura: 0 };
  const comprimento = ancora.includes('dianteira') ? recuos.dianteira : -recuos.traseira;
  const largura = ancora.endsWith('esquerda') ? -0.5 : ancora.endsWith('direita') ? 0.5 : 0;
  return { comprimento, largura: larguraTombado(elemento, ancora) ?? largura };
}

/**
 * Na vista lateral as rodas ficam todas do mesmo lado; as que tocam o chão, um pouco mais para fora,
 * para continuarem distinguíveis das que estão no ar.
 */
function larguraTombado(elemento: ElementoCroqui, ancora: string): number | null {
  if (!elemento.vista || elemento.vista === 'cima') return null;
  const lado = elemento.vista === 'tombado-direita' ? -1 : 1;
  if (!ancora.endsWith('esquerda') && !ancora.endsWith('direita')) return lado * 0.3;
  return lado * (ancora.endsWith(lado < 0 ? 'direita' : 'esquerda') ? 0.36 : 0.24);
}

/** Ponto do vínculo `ancora` em um objeto que o aceita. */
export function posicaoAncora(objeto: ObjetoCroqui, ancora: string): PontoCroqui {
  if (ehElemento(objeto)) {
    const local = localDaAncora(objeto, ancora);
    const x = local.comprimento * objeto.comprimento;
    const y = local.largura * objeto.largura;
    const radianos = objeto.rotacao * Math.PI / 180;
    return {
      x: objeto.x + x * Math.cos(radianos) - y * Math.sin(radianos),
      y: objeto.y + x * Math.sin(radianos) + y * Math.cos(radianos),
    };
  }
  if (objeto.tipo === 'frenagem') return ancora === 'inicio' ? objeto.eixo.inicio : ancora === 'fim' ? objeto.eixo.fim : objeto.eixo.meio;
  if (objeto.tipo === 'sulcagem' || objeto.tipo === 'trajetoria') return ancora === 'fim' ? objeto.pontos[objeto.pontos.length - 1] : objeto.pontos[0];
  if (objeto.tipo === 'detritos') return centroide(objeto.fragmentos);
  return { x: 0, y: 0 };
}

export function posicaoExtremidade(extremidade: ExtremidadeCota, objetos: ObjetoCroqui[]): PontoCroqui {
  if (extremidade.tipo === 'livre') return { x: extremidade.x, y: extremidade.y };
  const alvo = objetos.find(objeto => objeto.id === extremidade.objetoId);
  return alvo ? posicaoAncora(alvo, extremidade.ancora) : { x: 0, y: 0 };
}

export function listarAncoras(objetos: ObjetoCroqui[]) {
  return objetos.flatMap(objeto => ancorasDoTipo(objeto.tipo)
    .map(ancora => ({ objetoId: objeto.id, ancora, ...posicaoAncora(objeto, ancora) })));
}

/** Posição automática do texto de uma anotação, antes do afastamento escolhido pelo perito. */
export function baseDoTexto(anotacao: CotaCroqui | SetaCroqui | CirculoCroqui, objetos: ObjetoCroqui[]): PontoCroqui {
  if (anotacao.tipo === 'circulo') {
    const centro = posicaoExtremidade(anotacao.centro, objetos);
    return { x: centro.x, y: centro.y - anotacao.raio - 28 };
  }
  const inicio = posicaoExtremidade(anotacao.inicio, objetos);
  const fim = posicaoExtremidade(anotacao.fim, objetos);
  return { x: (inicio.x + fim.x) / 2, y: (inicio.y + fim.y) / 2 - (anotacao.tipo === 'seta' ? 32 : 0) };
}

export function posicaoTexto(anotacao: CotaCroqui | SetaCroqui | CirculoCroqui, objetos: ObjetoCroqui[]): PontoCroqui {
  const base = baseDoTexto(anotacao, objetos);
  return { x: base.x + (anotacao.deslocamentoTexto?.x ?? 0), y: base.y + (anotacao.deslocamentoTexto?.y ?? 0) };
}

/** Meia altura da caixa do elemento girado. */
function meiaAltura(elemento: ElementoCroqui): number {
  const radianos = elemento.rotacao * Math.PI / 180;
  return (Math.abs(Math.sin(radianos)) * elemento.comprimento + Math.abs(Math.cos(radianos)) * elemento.largura) / 2;
}

/** Ponto em que o identificador do objeto é escrito; `null` quando o tipo não tem identificador. */
export function posicaoRotulo(objeto: ObjetoCroqui, objetos: ObjetoCroqui[]): PontoCroqui | null {
  if (ehElemento(objeto)) {
    if (!ELEMENTOS_CROQUI[objeto.tipo].rotuloAbaixo) return { x: objeto.x, y: objeto.y };
    // O texto sai para o lado oposto ao das cotas presas, sem encobri-las.
    const presa = (ponta: ExtremidadeCota) => ponta.tipo === 'ancora' && ponta.objetoId === objeto.id;
    let inclinacao = 0;
    for (const outro of objetos) {
      if (outro.tipo !== 'cota' && outro.tipo !== 'seta') continue;
      for (const [ponta, oposta] of [[outro.inicio, outro.fim], [outro.fim, outro.inicio]]) {
        if (presa(ponta)) inclinacao += Math.sign(posicaoExtremidade(oposta, objetos).y - objeto.y);
      }
    }
    const afastamento = meiaAltura(objeto) + 24;
    return { x: objeto.x, y: objeto.y + (inclinacao > 0 ? -afastamento : afastamento) };
  }
  if (objeto.tipo === 'frenagem') return { x: objeto.eixo.meio.x, y: objeto.eixo.meio.y - objeto.largura / 2 - 28 };
  if (objeto.tipo === 'trajetoria') return { x: objeto.pontos[0].x, y: objeto.pontos[0].y - 34 };
  if (objeto.tipo === 'sulcagem') {
    const meio = objeto.pontos[Math.floor((objeto.pontos.length - 1) / 2)];
    const seguinte = objeto.pontos[Math.floor((objeto.pontos.length - 1) / 2) + 1];
    return { x: (meio.x + seguinte.x) / 2, y: (meio.y + seguinte.y) / 2 - objeto.espessura - 28 };
  }
  if (objeto.tipo === 'detritos') {
    return { x: centroide(objeto.fragmentos).x, y: Math.min(...objeto.fragmentos.map(f => f.y - f.tamanho / 2)) - 28 };
  }
  return null;
}

/** Move uma alça de curva; mover uma extremidade leva o ponto central junto, preservando a curvatura. */
export function moverPontoEixo(eixo: EixoCroqui, chave: keyof EixoCroqui, ponto: PontoCroqui): EixoCroqui {
  const meio = chave === 'meio' ? ponto
    : { x: eixo.meio.x + (ponto.x - eixo[chave].x) / 2, y: eixo.meio.y + (ponto.y - eixo[chave].y) / 2 };
  return { ...eixo, [chave]: ponto, meio };
}

/** Extremidade presa à âncora mais próxima dentro da tolerância; caso contrário, ponto livre. */
export function extremidadeEm(ponto: PontoCroqui, objetos: ObjetoCroqui[], tolerancia: number): ExtremidadeCota {
  let melhor: ExtremidadeCota = { tipo: 'livre', x: ponto.x, y: ponto.y };
  let distancia = tolerancia;
  for (const ancora of listarAncoras(objetos)) {
    const atual = Math.hypot(ancora.x - ponto.x, ancora.y - ponto.y);
    if (atual <= distancia) {
      distancia = atual;
      melhor = { tipo: 'ancora', objetoId: ancora.objetoId, ancora: ancora.ancora };
    }
  }
  return melhor;
}
