import { ehAnotacao, extremidadesDe, PERFIL_VIA_PADRAO, VERSAO_CROQUI } from '@shared/croqui/documento';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type {
  AnotacaoCroqui, AreaCroqui, BalaoCroqui, CirculoCroqui, SetaCroqui, TextoCroqui, TrajetoriaCroqui, BracoCroqui, CotaCroqui, CruzamentoCroqui, DetritosCroqui, DocumentoCroqui, ElementoCroqui, ExtremidadeCota,
  FormaPinturaCroqui, FrenagemCroqui, LinhaPinturaCroqui, ObjetoCroqui, PerfilViaCroqui, PinturaCroqui, PontoCroqui, SulcagemCroqui,
  TipoElementoCroqui, ViaCroqui,
} from '@shared/types/croqui.types';
import { ehElemento, posicaoExtremidade } from './geometria';
import { sortearFragmentos } from './vestigios';
import { projetarNaPista, sincronizarPintura, sincronizarVinculos, vinculoDaLinha, vinculoDaMarcacao } from './vinculos';

export const CORES_VEICULO = [
  { valor: '#2563eb', nome: 'Azul', classe: 'bg-blue-600' },
  { valor: '#dc2626', nome: 'Vermelho', classe: 'bg-red-600' },
  { valor: '#f8fafc', nome: 'Branco', classe: 'bg-slate-50' },
  { valor: '#374151', nome: 'Preto', classe: 'bg-gray-700' },
  { valor: '#9ca3af', nome: 'Prata', classe: 'bg-gray-400' },
  { valor: '#facc15', nome: 'Amarelo', classe: 'bg-yellow-400' },
  { valor: '#16a34a', nome: 'Verde', classe: 'bg-green-600' },
  { valor: '#f97316', nome: 'Laranja', classe: 'bg-orange-500' },
];

export function criarDocumento(): DocumentoCroqui {
  return { formato: 'lawdo-croqui', versao: VERSAO_CROQUI, id: crypto.randomUUID(), enquadramento: 'paisagem', objetos: [] };
}

const novoPerfil = (): PerfilViaCroqui => ({ ...PERFIL_VIA_PADRAO, pintura: { ...PERFIL_VIA_PADRAO.pintura } });
const FAIXAS_PADRAO = { faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140 };

export function criarCruzamento({ x, y }: PontoCroqui, bracos: 3 | 4): CruzamentoCroqui {
  const braco = (angulo: number): BracoCroqui => ({ angulo, comprimento: 600, ...FAIXAS_PADRAO, ...novoPerfil() });
  // Os dois primeiros braços são a via principal.
  return { id: crypto.randomUUID(), tipo: 'cruzamento', x, y, bracos: (bracos === 3 ? [180, 0, 90] : [180, 0, 90, -90]).map(braco) };
}

export function criarArea(pontos: PontoCroqui[]): AreaCroqui {
  return { id: crypto.randomUUID(), tipo: 'area', superficie: 'calcada', pontos };
}

export function criarVia({ x, y }: PontoCroqui): ViaCroqui {
  return {
    id: crypto.randomUUID(),
    tipo: 'via',
    eixo: { inicio: { x: x - 600, y }, meio: { x, y }, fim: { x: x + 600, y } },
    secoes: [{ posicao: 0, fim: 0, ...FAIXAS_PADRAO }],
    ...novoPerfil(),
  };
}

/** Menor identificador livre com o prefixo, considerando todos os objetos. */
function proximoRotulo(documento: DocumentoCroqui, prefixo: string): string {
  const usados = new Set(documento.objetos.flatMap(objeto => 'rotulo' in objeto ? [objeto.rotulo] : []));
  let numero = 1;
  while (usados.has(`${prefixo}${numero}`)) numero += 1;
  return `${prefixo}${numero}`;
}

export function criarElemento(tipo: TipoElementoCroqui, ponto: PontoCroqui, documento: DocumentoCroqui): ElementoCroqui {
  const { comprimento, largura, cor, prefixo, valor } = ELEMENTOS_CROQUI[tipo];
  return {
    id: crypto.randomUUID(), tipo, x: ponto.x, y: ponto.y, rotacao: 0, comprimento, largura, cor,
    rotulo: prefixo ? proximoRotulo(documento, prefixo) : '',
    ...(valor === undefined ? {} : { valor }),
  };
}

export function criarFrenagem({ x, y }: PontoCroqui, documento: DocumentoCroqui): FrenagemCroqui {
  return {
    id: crypto.randomUUID(), tipo: 'frenagem', largura: 18, rotulo: proximoRotulo(documento, 'F'),
    eixo: { inicio: { x: x - 200, y }, meio: { x, y }, fim: { x: x + 200, y } },
  };
}

export function criarSulcagem(pontos: PontoCroqui[], documento: DocumentoCroqui): SulcagemCroqui {
  return { id: crypto.randomUUID(), tipo: 'sulcagem', pontos, espessura: 10, rotulo: proximoRotulo(documento, 'S') };
}

/** Um fragmento isolado ou um conjunto espalhado em torno do ponto. */
export function criarDetritos(ponto: PontoCroqui, documento: DocumentoCroqui, quantidade: number): DetritosCroqui {
  const fragmentos = quantidade === 1
    ? [{ x: ponto.x, y: ponto.y, tamanho: 30, rotacao: 0 }]
    : sortearFragmentos(ponto, quantidade, 18, 110);
  return { id: crypto.randomUUID(), tipo: 'detritos', fragmentos, rotulo: proximoRotulo(documento, 'D') };
}

const MEDIDAS_PINTURA: Record<FormaPinturaCroqui, { comprimento: number; largura: number }> = {
  'faixa-pedestres': { comprimento: 200, largura: 280 },
  retencao: { comprimento: 24, largura: 140 },
  seta: { comprimento: 220, largura: 70 },
};

/** Nasce vinculada quando inserida sobre uma pista. */
export function criarPintura(forma: FormaPinturaCroqui, { x, y }: PontoCroqui, objetos: ObjetoCroqui[]): PinturaCroqui {
  let vinculo = vinculoDaMarcacao({ x, y }, objetos);
  // Sobre a linha central, vai para a primeira faixa à direita; no miolo do cruzamento fica onde foi inserida.
  if (projetarNaPista({ x, y }, objetos) && vinculo && forma !== 'faixa-pedestres' && Math.abs(vinculo.deslocamento) < 20) {
    vinculo = { ...vinculo, deslocamento: 70 };
  }
  return sincronizarPintura(
    { id: crypto.randomUUID(), tipo: 'pintura', forma, direcao: 'frente', x, y, rotacao: 0, ...MEDIDAS_PINTURA[forma], vinculo },
    objetos,
  );
}

export function criarLinha(estilo: LinhaPinturaCroqui['estilo'], { x, y }: PontoCroqui, objetos: ObjetoCroqui[]): LinhaPinturaCroqui {
  const linha: LinhaPinturaCroqui = {
    id: crypto.randomUUID(), tipo: 'linha', estilo, cor: estilo === 'dupla' ? 'amarela' : 'branca', espessura: 7,
    pontos: [{ x: x - 300, y }, { x: x + 300, y }], vinculo: null,
  };
  return sincronizarPintura({ ...linha, vinculo: vinculoDaLinha(linha, objetos) }, objetos);
}

export function criarCota(inicio: ExtremidadeCota, fim: ExtremidadeCota): CotaCroqui {
  return { id: crypto.randomUUID(), tipo: 'cota', inicio, fim, texto: '' };
}

export function criarSeta(inicio: ExtremidadeCota, fim: ExtremidadeCota): SetaCroqui {
  return { id: crypto.randomUUID(), tipo: 'seta', inicio, fim, texto: '' };
}

export function criarBalao(alvo: ExtremidadeCota, { x, y }: PontoCroqui): BalaoCroqui {
  return { id: crypto.randomUUID(), tipo: 'balao', alvo, x, y, texto: '' };
}

export function criarCirculo(centro: ExtremidadeCota, raio: number): CirculoCroqui {
  return { id: crypto.randomUUID(), tipo: 'circulo', centro, raio: Math.min(10_000, Math.max(10, raio)), tracejado: true, texto: '' };
}

export function criarTexto({ x, y }: PontoCroqui): TextoCroqui {
  return { id: crypto.randomUUID(), tipo: 'texto', x, y, rotacao: 0, tamanho: 36, texto: 'Texto' };
}

export function criarTrajetoria(pontos: PontoCroqui[], documento: DocumentoCroqui): TrajetoriaCroqui {
  return { id: crypto.randomUUID(), tipo: 'trajetoria', pontos, cor: CORES_VEICULO[0].valor, rotulo: proximoRotulo(documento, 'T') };
}

const CAMADAS: Partial<Record<ObjetoCroqui['tipo'], number>> = {
  area: 0, via: 1, cruzamento: 1, pintura: 2, linha: 2, frenagem: 3, sulcagem: 3, detritos: 3, trajetoria: 3,
  texto: 5, cota: 5, seta: 5, balao: 5, circulo: 5,
};
const camada = (objeto: ObjetoCroqui) => CAMADAS[objeto.tipo] ?? 4;

/** Superfícies, vias, vestígios, elementos e anotações, nesta ordem; na mesma camada, o novo fica no topo. */
export function adicionarObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  const acima = documento.objetos.findIndex(item => camada(item) > camada(objeto));
  const posicao = acima < 0 ? documento.objetos.length : acima;
  return sincronizarVinculos({ ...documento, objetos: [...documento.objetos.slice(0, posicao), objeto, ...documento.objetos.slice(posicao)] });
}

export function substituirObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  return sincronizarVinculos({ ...documento, objetos: documento.objetos.map(item => item.id === objeto.id ? objeto : item) });
}

export function duplicarObjeto(documento: DocumentoCroqui, objeto: Exclude<ObjetoCroqui, AnotacaoCroqui>): ObjetoCroqui {
  const copia = { ...deslocarObjeto(structuredClone(objeto), 60, 60), id: crypto.randomUUID() };
  // A cópia nasce solta, para não se sobrepor à original na mesma via.
  if ('vinculo' in copia) copia.vinculo = null;
  const prefixo = ehElemento(copia) ? ELEMENTOS_CROQUI[copia.tipo].prefixo
    : copia.tipo === 'frenagem' ? 'F' : copia.tipo === 'sulcagem' ? 'S' : copia.tipo === 'detritos' ? 'D' : copia.tipo === 'trajetoria' ? 'T' : undefined;
  return prefixo && 'rotulo' in copia && copia.rotulo ? { ...copia, rotulo: proximoRotulo(documento, prefixo) } : copia;
}

export function deslocarObjeto<T extends Exclude<ObjetoCroqui, AnotacaoCroqui>>(objeto: T, dx: number, dy: number): T {
  const mover = <P extends PontoCroqui>(p: P): P => ({ ...p, x: p.x + dx, y: p.y + dy });
  if (objeto.tipo === 'via' || objeto.tipo === 'frenagem') {
    const { inicio, meio, fim } = objeto.eixo;
    return { ...objeto, eixo: { inicio: mover(inicio), meio: mover(meio), fim: mover(fim) } };
  }
  if (objeto.tipo === 'area' || objeto.tipo === 'sulcagem' || objeto.tipo === 'linha' || objeto.tipo === 'trajetoria') return { ...objeto, pontos: objeto.pontos.map(mover) };
  if (objeto.tipo === 'detritos') return { ...objeto, fragmentos: objeto.fragmentos.map(mover) };
  return { ...objeto, x: objeto.x + dx, y: objeto.y + dy };
}

export function anotacoesVinculadas(documento: DocumentoCroqui, objetoId: string): AnotacaoCroqui[] {
  return documento.objetos.filter((objeto): objeto is AnotacaoCroqui => ehAnotacao(objeto)
    && extremidadesDe(objeto).some(ponta => ponta.tipo === 'ancora' && ponta.objetoId === objetoId));
}

/** Com `manterAnotacoes`, as pontas presas ao objeto removido viram pontos livres na mesma posição. */
export function removerObjeto(documento: DocumentoCroqui, objetoId: string, manterAnotacoes: boolean): DocumentoCroqui {
  const afetadas = new Set(anotacoesVinculadas(documento, objetoId).map(anotacao => anotacao.id));
  const soltar = (ponta: ExtremidadeCota): ExtremidadeCota => ponta.tipo === 'ancora' && ponta.objetoId === objetoId
    ? { tipo: 'livre', ...posicaoExtremidade(ponta, documento.objetos) }
    : ponta;
  const liberar = (objeto: ObjetoCroqui): ObjetoCroqui => {
    if (!afetadas.has(objeto.id)) return objeto;
    if (objeto.tipo === 'cota' || objeto.tipo === 'seta') return { ...objeto, inicio: soltar(objeto.inicio), fim: soltar(objeto.fim) };
    if (objeto.tipo === 'circulo') return { ...objeto, centro: soltar(objeto.centro) };
    if (objeto.tipo !== 'balao') return objeto;
    // O balão que lia o identificador do objeto conserva o texto.
    const alvo = documento.objetos.find(item => item.id === objetoId);
    return { ...objeto, texto: objeto.texto || (alvo && 'rotulo' in alvo ? alvo.rotulo : ''), alvo: soltar(objeto.alvo) };
  };
  const { legenda } = documento;
  return sincronizarVinculos({
    ...documento,
    objetos: documento.objetos
      .filter(objeto => objeto.id !== objetoId && (manterAnotacoes || !afetadas.has(objeto.id)))
      .map(liberar),
    ...(legenda ? { legenda: { ...legenda, itens: legenda.itens.filter(item => item.objetoId !== objetoId) } } : {}),
  });
}
