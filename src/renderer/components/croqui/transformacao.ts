/** Geometria de conjuntos de objetos: caixa envolvente, transformação em grupo e ajuste à folha. */
import {
  FOLHAS_CROQUI, LIMITE_LARGURA_LATERAL, LIMITE_LARGURA_VEGETACAO,
} from '@shared/croqui/documento';
import type {
  BracoCroqui, DocumentoCroqui, ExtremidadeCota, FundoCroqui, ObjetoCroqui, OrientacaoCroqui, PerfilViaCroqui, PontoCroqui,
} from '@shared/types/croqui.types';
import { estiloResolvido } from './estilo';
import { ehElemento, posicaoExtremidade, posicaoTexto } from './geometria';
import { quadroDaLegenda } from './legenda';
import { desenharVia, vegetacaoDaVia } from './pista';
import { desenharIntersecao, vegetacaoDaIntersecao } from './rotatoria';
import { larguraTexto } from './texto';
import { amostrarEixo } from './vestigios';
import { ehPintura, moverPintura, normalizarAngulo, sincronizarVinculos } from './vinculos';

export interface Retangulo {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** Transformação afim: x' = a·x + c·y + e; y' = b·x + d·y + f. */
export interface Matriz {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const aplicarMatriz = (m: Matriz, p: PontoCroqui): PontoCroqui => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });

export const translacao = (dx: number, dy: number): Matriz => ({ a: 1, b: 0, c: 0, d: 1, e: dx, f: dy });

/** Escala uniforme que leva o ponto `de` até `para`. */
export const escalaEntre = (fator: number, de: PontoCroqui, para: PontoCroqui): Matriz => (
  { a: fator, b: 0, c: 0, d: fator, e: para.x - de.x * fator, f: para.y - de.y * fator }
);

/** Matriz do retângulo auxiliar da seleção, que nasceu em `origem` sem giro nem escala. */
export function matrizDoProxy(
  origem: PontoCroqui, atual: { x: number; y: number; rotacao: number; escalaX: number; escalaY: number },
): Matriz {
  const radianos = atual.rotacao * Math.PI / 180;
  const a = Math.cos(radianos) * atual.escalaX;
  const b = Math.sin(radianos) * atual.escalaX;
  const c = -Math.sin(radianos) * atual.escalaY;
  const d = Math.cos(radianos) * atual.escalaY;
  return { a, b, c, d, e: atual.x - a * origem.x - c * origem.y, f: atual.y - b * origem.x - d * origem.y };
}

function caixaDosPontos(pontos: PontoCroqui[]): Retangulo | null {
  if (!pontos.length) return null;
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of pontos) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { x: minX, y: minY, largura: maxX - minX, altura: maxY - minY };
}

const cantos = ({ x, y, largura, altura }: Retangulo): PontoCroqui[] => [
  { x, y }, { x: x + largura, y }, { x: x + largura, y: y + altura }, { x, y: y + altura },
];

export function unirRetangulos(...retangulos: (Retangulo | null | undefined)[]): Retangulo | null {
  return caixaDosPontos(retangulos.flatMap(item => item ? cantos(item) : []));
}

export function intersecao(a: Retangulo, b: Retangulo): Retangulo | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const largura = Math.min(a.x + a.largura, b.x + b.largura) - x;
  const altura = Math.min(a.y + a.altura, b.y + b.altura) - y;
  return largura > 0 && altura > 0 ? { x, y, largura, altura } : null;
}

export const contem = (fora: Retangulo, dentro: Retangulo) => dentro.x >= fora.x && dentro.y >= fora.y
  && dentro.x + dentro.largura <= fora.x + fora.largura && dentro.y + dentro.altura <= fora.y + fora.altura;

/** Cantos de um retângulo centrado no ponto e girado. */
function girado(centro: PontoCroqui, rotacao: number, comprimento: number, largura: number): PontoCroqui[] {
  const radianos = rotacao * Math.PI / 180;
  const [cos, sen] = [Math.cos(radianos), Math.sin(radianos)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
    x: centro.x + i * comprimento / 2 * cos - j * largura / 2 * sen,
    y: centro.y + i * comprimento / 2 * sen + j * largura / 2 * cos,
  }));
}

const comFolga = (pontos: PontoCroqui[], folga: number) => pontos.flatMap(p => girado(p, 0, folga * 2, folga * 2));

const pares = (coordenadas: number[]): PontoCroqui[] => Array.from(
  { length: coordenadas.length / 2 }, (_, i) => ({ x: coordenadas[i * 2], y: coordenadas[i * 2 + 1] }),
);

const textoCentrado = (centro: PontoCroqui, texto: string, tamanho = 36) => (
  texto ? girado(centro, 0, larguraTexto(texto, tamanho, true) + 8, tamanho + 8) : []
);

/** Pontos que delimitam o que o objeto ocupa no desenho, sem o identificador. */
function contorno(objeto: ObjetoCroqui, objetos: ObjetoCroqui[]): PontoCroqui[] {
  if (ehElemento(objeto) || objeto.tipo === 'pintura') return girado(objeto, objeto.rotacao, objeto.comprimento, objeto.largura);
  switch (objeto.tipo) {
    case 'via':
    case 'cruzamento': {
      const desenho = objeto.tipo === 'via' ? desenharVia(objeto) : desenharIntersecao(objeto);
      const mata = objeto.tipo === 'via' ? vegetacaoDaVia(objeto) : vegetacaoDaIntersecao(objeto);
      return [...desenho.preenchimentos, ...desenho.linhas].map(item => item.pontos).concat(mata).flatMap(pares);
    }
    case 'area': return objeto.pontos;
    case 'linha': return comFolga(objeto.pontos, objeto.espessura * (objeto.estilo === 'dupla' ? 1.5 : 0.5));
    case 'frenagem': return comFolga(pares(amostrarEixo(objeto.eixo)), objeto.largura / 2);
    case 'sulcagem': return comFolga(objeto.pontos, objeto.espessura + 3);
    case 'trajetoria': return comFolga(objeto.pontos, 14);
    case 'detritos': return objeto.fragmentos.flatMap(f => girado(f, 0, f.tamanho, f.tamanho));
    case 'texto': {
      const linhas = objeto.texto.split('\n');
      const largura = Math.max(40, ...linhas.map(linha => larguraTexto(linha, objeto.tamanho) + 8));
      return girado(objeto, objeto.rotacao, largura, linhas.length * objeto.tamanho * 1.2);
    }
    case 'balao': {
      const largura = Math.max(64, larguraTexto(objeto.texto, 34, true) + 32);
      return [...comFolga([posicaoExtremidade(objeto.alvo, objetos)], 8), ...girado(objeto, 0, largura, 60)];
    }
    case 'circulo': {
      const centro = posicaoExtremidade(objeto.centro, objetos);
      return [...girado(centro, 0, objeto.raio * 2, objeto.raio * 2), ...textoCentrado(posicaoTexto(objeto, objetos), objeto.texto)];
    }
    case 'cota':
    case 'seta': {
      const pontas = [posicaoExtremidade(objeto.inicio, objetos), posicaoExtremidade(objeto.fim, objetos)];
      const folga = 10 + estiloResolvido(objeto.tipo, objeto.estilo).espessura * 2;
      return [...comFolga(pontas, folga), ...textoCentrado(posicaoTexto(objeto, objetos), objeto.texto)];
    }
  }
}

/** Caixa calculada pela geometria; o desenho do identificador não entra. */
export function limitesDosObjetos(objetos: ObjetoCroqui[], documento: DocumentoCroqui): Retangulo | null {
  return caixaDosPontos(objetos.flatMap(objeto => contorno(objeto, documento.objetos)));
}

const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));
/** Limites do contrato; um valor fora deles faria o projeto ser recusado ao salvar. */
const dimensao = (valor: number) => limitar(valor, 1, 10_000);
const coordenada = (valor: number) => limitar(valor, -100_000, 100_000);

/** Intervalo do fator de escala em que todos os campos dos objetos continuam válidos. */
export function escalaPermitida(documento: DocumentoCroqui, ids: ReadonlySet<string>): { minima: number; maxima: number } {
  let minima = 0.05;
  let maxima = 20;
  const considerar = (valor: number, menor: number, maior: number) => {
    if (valor <= 0) return;
    maxima = Math.min(maxima, maior / valor);
    if (menor > 0) minima = Math.max(minima, menor / valor);
  };
  const medida = (valor: number) => considerar(valor, 1, 10_000);
  const perfil = (item: PerfilViaCroqui) => {
    [item.acostamentoEsquerda, item.acostamentoDireita, item.canteiro].forEach(valor => considerar(valor, 0, LIMITE_LARGURA_LATERAL));
    [item.vegetacaoEsquerda, item.vegetacaoDireita].forEach(valor => considerar(valor, 0, LIMITE_LARGURA_VEGETACAO));
  };
  for (const objeto of documento.objetos) {
    if (!ids.has(objeto.id)) continue;
    if (ehElemento(objeto) || objeto.tipo === 'pintura') [objeto.comprimento, objeto.largura].forEach(medida);
    else if (objeto.tipo === 'via') {
      objeto.secoes.forEach(secao => medida(secao.larguraFaixa));
      perfil(objeto);
    } else if (objeto.tipo === 'cruzamento') {
      objeto.bracos.forEach(braco => { [braco.comprimento, braco.larguraFaixa].forEach(medida); perfil(braco); });
      if (objeto.rotatoria) [objeto.rotatoria.raioIlha, objeto.rotatoria.larguraFaixa].forEach(medida);
    } else if (objeto.tipo === 'linha' || objeto.tipo === 'sulcagem') medida(objeto.espessura);
    else if (objeto.tipo === 'frenagem') medida(objeto.largura);
    else if (objeto.tipo === 'detritos') objeto.fragmentos.forEach(f => medida(f.tamanho));
    else if (objeto.tipo === 'texto') considerar(objeto.tamanho, 10, 200);
    else if (objeto.tipo === 'circulo') medida(objeto.raio);
  }
  return { minima: Math.min(1, minima), maxima: Math.max(1, maxima) };
}

/**
 * Move, gira e escala os objetos informados. Pontas presas acompanham o objeto; a pintura vinculada
 * segue a via quando ela também se transforma e, caso contrário, desliza pela própria via.
 */
export function transformarObjetos(documento: DocumentoCroqui, ids: ReadonlySet<string>, matriz: Matriz): DocumentoCroqui {
  const escalaX = Math.hypot(matriz.a, matriz.b);
  const escalaY = Math.hypot(matriz.c, matriz.d);
  // Escala desigual só ocorre ao esticar detritos, cujos fragmentos não se deformam.
  const fator = Math.abs(escalaX - escalaY) < 1e-3 ? escalaX : 1;
  const giro = Math.atan2(matriz.b, matriz.a) * 180 / Math.PI;
  const ponto = <P extends PontoCroqui>(p: P): P => {
    const novo = aplicarMatriz(matriz, p);
    return { ...p, x: coordenada(novo.x), y: coordenada(novo.y) };
  };
  const vetor = (v: PontoCroqui) => ({ x: coordenada(matriz.a * v.x + matriz.c * v.y), y: coordenada(matriz.b * v.x + matriz.d * v.y) });
  const extremidade = (e: ExtremidadeCota): ExtremidadeCota => e.tipo === 'livre' ? ponto(e) : e;
  const rotacao = (atual: number) => Math.abs(giro) < 1e-9 ? atual : normalizarAngulo(atual + giro);
  const lateral = (valor: number, maximo: number) => limitar(valor * fator, 0, maximo);
  const perfil = <P extends PerfilViaCroqui>(item: P): P => ({
    ...item,
    acostamentoEsquerda: lateral(item.acostamentoEsquerda, LIMITE_LARGURA_LATERAL),
    acostamentoDireita: lateral(item.acostamentoDireita, LIMITE_LARGURA_LATERAL),
    canteiro: lateral(item.canteiro, LIMITE_LARGURA_LATERAL),
    vegetacaoEsquerda: lateral(item.vegetacaoEsquerda, LIMITE_LARGURA_VEGETACAO),
    vegetacaoDireita: lateral(item.vegetacaoDireita, LIMITE_LARGURA_VEGETACAO),
  });
  const braco = (item: BracoCroqui): BracoCroqui => ({
    ...perfil(item),
    angulo: rotacao(item.angulo),
    comprimento: dimensao(item.comprimento * fator),
    larguraFaixa: dimensao(item.larguraFaixa * fator),
  });

  const transformar = (objeto: ObjetoCroqui): ObjetoCroqui => {
    if (ehPintura(objeto) && objeto.vinculo) {
      if (!ids.has(objeto.vinculo.objetoId)) {
        const centro = objeto.tipo === 'linha' ? objeto.pontos[Math.floor(objeto.pontos.length / 2)] : objeto;
        const destino = aplicarMatriz(matriz, centro);
        return moverPintura(objeto, destino.x - centro.x, destino.y - centro.y, documento.objetos);
      }
      const vinculo = { ...objeto.vinculo, deslocamento: coordenada(objeto.vinculo.deslocamento * fator) };
      return objeto.tipo === 'linha'
        ? { ...objeto, vinculo, pontos: objeto.pontos.map(ponto), espessura: dimensao(objeto.espessura * fator) }
        : { ...ponto(objeto), vinculo, comprimento: dimensao(objeto.comprimento * fator), largura: dimensao(objeto.largura * fator) };
    }
    if (ehElemento(objeto) || objeto.tipo === 'pintura') {
      return {
        ...ponto(objeto), rotacao: rotacao(objeto.rotacao),
        comprimento: dimensao(objeto.comprimento * fator), largura: dimensao(objeto.largura * fator),
      };
    }
    switch (objeto.tipo) {
      case 'via': return {
        ...perfil(objeto),
        eixo: { inicio: ponto(objeto.eixo.inicio), meio: ponto(objeto.eixo.meio), fim: ponto(objeto.eixo.fim) },
        secoes: objeto.secoes.map(secao => ({ ...secao, larguraFaixa: dimensao(secao.larguraFaixa * fator) })),
      };
      case 'cruzamento': return {
        ...ponto(objeto), bracos: objeto.bracos.map(braco),
        ...(objeto.rotatoria ? {
          rotatoria: { ...objeto.rotatoria, raioIlha: dimensao(objeto.rotatoria.raioIlha * fator), larguraFaixa: dimensao(objeto.rotatoria.larguraFaixa * fator) },
        } : {}),
      };
      case 'area': return { ...objeto, pontos: objeto.pontos.map(ponto) };
      case 'trajetoria': return { ...objeto, pontos: objeto.pontos.map(ponto) };
      case 'linha':
      case 'sulcagem': return { ...objeto, pontos: objeto.pontos.map(ponto), espessura: dimensao(objeto.espessura * fator) };
      case 'frenagem': return {
        ...objeto, largura: dimensao(objeto.largura * fator),
        eixo: { inicio: ponto(objeto.eixo.inicio), meio: ponto(objeto.eixo.meio), fim: ponto(objeto.eixo.fim) },
      };
      case 'detritos': return {
        ...objeto,
        fragmentos: objeto.fragmentos.map(f => ({ ...ponto(f), tamanho: dimensao(f.tamanho * fator), rotacao: rotacao(f.rotacao) })),
      };
      case 'texto': return { ...ponto(objeto), rotacao: rotacao(objeto.rotacao), tamanho: limitar(objeto.tamanho * fator, 10, 200) };
      case 'balao': return { ...ponto(objeto), alvo: extremidade(objeto.alvo) };
      case 'circulo': return {
        ...objeto, centro: extremidade(objeto.centro), raio: dimensao(objeto.raio * fator),
        ...(objeto.deslocamentoTexto ? { deslocamentoTexto: vetor(objeto.deslocamentoTexto) } : {}),
      };
      case 'cota':
      case 'seta': return {
        ...objeto, inicio: extremidade(objeto.inicio), fim: extremidade(objeto.fim),
        ...(objeto.deslocamentoTexto ? { deslocamentoTexto: vetor(objeto.deslocamentoTexto) } : {}),
      };
    }
  };

  return sincronizarVinculos({ ...documento, objetos: documento.objetos.map(objeto => ids.has(objeto.id) ? transformar(objeto) : objeto) });
}

/** A imagem gira em torno do próprio canto superior esquerdo. */
function caixaDoFundo(fundo: FundoCroqui): Retangulo | null {
  const radianos = fundo.rotacao * Math.PI / 180;
  const [cos, sen] = [Math.cos(radianos), Math.sin(radianos)];
  return caixaDosPontos([[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => ({
    x: fundo.x + i * fundo.largura * cos - j * fundo.altura * sen,
    y: fundo.y + i * fundo.largura * sen + j * fundo.altura * cos,
  })));
}

/** Aplica a mesma escala e deslocamento a todos os objetos e à imagem de fundo. */
function reposicionar(documento: DocumentoCroqui, fator: number, de: PontoCroqui, para: PontoCroqui): DocumentoCroqui {
  const matriz = escalaEntre(fator, de, para);
  const resultado = transformarObjetos(documento, new Set(documento.objetos.map(objeto => objeto.id)), matriz);
  const { fundo } = documento;
  if (!fundo) return resultado;
  const canto = aplicarMatriz(matriz, fundo);
  return {
    ...resultado,
    fundo: {
      ...fundo, x: coordenada(canto.x), y: coordenada(canto.y),
      largura: limitar(fundo.largura * fator, 1, 100_000), altura: limitar(fundo.altura * fator, 1, 100_000),
    },
  };
}

/** Mantém o quadro da legenda, de tamanho fixo, dentro da folha. */
function conterLegenda(documento: DocumentoCroqui, posicao?: PontoCroqui): DocumentoCroqui {
  const { legenda, enquadramento } = documento;
  if (!legenda) return documento;
  const folha = FOLHAS_CROQUI[enquadramento];
  const quadro = quadroDaLegenda(documento);
  const { x, y } = posicao ?? legenda;
  return {
    ...documento,
    legenda: {
      ...legenda,
      x: limitar(x, 0, Math.max(0, folha.largura - (quadro?.largura ?? 0))),
      y: limitar(y, 0, Math.max(0, folha.altura - (quadro?.altura ?? 0))),
    },
  };
}

const centroDe = ({ x, y, largura, altura }: Retangulo): PontoCroqui => ({ x: x + largura / 2, y: y + altura / 2 });
const retanguloDaFolha = (orientacao: OrientacaoCroqui): Retangulo => (
  { x: 0, y: 0, largura: FOLHAS_CROQUI[orientacao].largura, altura: FOLHAS_CROQUI[orientacao].altura }
);

function caixaDaCena(documento: DocumentoCroqui): Retangulo | null {
  return unirRetangulos(limitesDosObjetos(documento.objetos, documento), documento.fundo && caixaDoFundo(documento.fundo));
}

/** O que estava visível é centralizado na nova folha e reduzido se não couber. */
export function trocarEnquadramento(documento: DocumentoCroqui, enquadramento: OrientacaoCroqui): DocumentoCroqui {
  if (documento.enquadramento === enquadramento) return documento;
  const antiga = retanguloDaFolha(documento.enquadramento);
  const nova = retanguloDaFolha(enquadramento);
  const { legenda } = documento;
  const quadro = legenda?.visivel ? quadroDaLegenda(documento) : null;
  const caixaLegenda = legenda && quadro ? { x: legenda.x, y: legenda.y, largura: quadro.largura, altura: quadro.altura } : null;
  const cena = unirRetangulos(caixaDaCena(documento), caixaLegenda);
  const visivel = cena && intersecao(cena, antiga);
  if (!visivel) return conterLegenda({ ...documento, enquadramento });
  const { minima } = escalaPermitida(documento, new Set(documento.objetos.map(objeto => objeto.id)));
  const fator = Math.max(minima, Math.min(1, nova.largura / visivel.largura, nova.altura / visivel.altura));
  const [de, para] = [centroDe(visivel), centroDe(nova)];
  const posicaoLegenda = legenda && aplicarMatriz(escalaEntre(fator, de, para), legenda);
  return conterLegenda({ ...reposicionar(documento, fator, de, para), enquadramento }, posicaoLegenda);
}

const MARGEM_AJUSTE = 40;

/** Amplia ou reduz o desenho até ocupar a folha; a legenda não muda de tamanho. */
export function ajustarDesenho(documento: DocumentoCroqui): DocumentoCroqui {
  const cena = caixaDaCena(documento);
  if (!cena || !cena.largura || !cena.altura) return documento;
  const folha = retanguloDaFolha(documento.enquadramento);
  const { minima, maxima } = escalaPermitida(documento, new Set(documento.objetos.map(objeto => objeto.id)));
  const fator = limitar(Math.min((folha.largura - MARGEM_AJUSTE * 2) / cena.largura, (folha.altura - MARGEM_AJUSTE * 2) / cena.altura), minima, maxima);
  const [de, para] = [centroDe(cena), centroDe(folha)];
  // Já ajustado: nada a registrar no histórico.
  if (Math.abs(fator - 1) < 1e-3 && Math.hypot(para.x - de.x, para.y - de.y) < 0.5) return documento;
  return conterLegenda(reposicionar(documento, fator, de, para));
}
