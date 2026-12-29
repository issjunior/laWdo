import { ehAnotacao, extremidadesDe, LIMITE_OBJETOS_CROQUI, PERFIL_VIA_PADRAO } from '@shared/croqui/documento';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type {
  AnotacaoCroqui, AreaCroqui, BalaoCroqui, CirculoCroqui, SetaCroqui, TextoCroqui, TrajetoriaCroqui, BracoCroqui, CotaCroqui, CruzamentoCroqui, DetritosCroqui, DocumentoCroqui, ElementoCroqui, EstiloLinhaCroqui, ExtremidadeCota,
  FormaPinturaCroqui, FrenagemCroqui, LinhaPinturaCroqui, ObjetoCroqui, PerfilViaCroqui, PinturaCroqui, PontoCroqui, SulcagemCroqui,
  PosicaoVeiculoCroqui, TipoElementoCroqui, ViaCroqui,
} from '@shared/types/croqui.types';
import { ehElemento, posicaoExtremidade } from './geometria';
import { entradasLegenda, itensDaLegenda } from './legenda';
import { translacao, transformarObjetos } from './transformacao';
import { sortearFragmentos } from './vestigios';
import { representanteDoGrupo } from './veiculos';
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
  return { formato: 'lawdo-croqui', versao: 1, id: crypto.randomUUID(), enquadramento: 'paisagem', objetos: [] };
}

const novoPerfil = (): PerfilViaCroqui => ({ ...PERFIL_VIA_PADRAO, pintura: { ...PERFIL_VIA_PADRAO.pintura } });
const FAIXAS_PADRAO = { faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140 };

export function criarCruzamento({ x, y }: PontoCroqui, bracos: 3 | 4): CruzamentoCroqui {
  const braco = (angulo: number): BracoCroqui => ({ angulo, comprimento: 600, ...FAIXAS_PADRAO, ...novoPerfil() });
  // Os dois primeiros braços são a via principal.
  return { id: crypto.randomUUID(), tipo: 'cruzamento', x, y, bracos: (bracos === 3 ? [180, 0, 90] : [180, 0, 90, -90]).map(braco) };
}

/** Os acessos são braços de cruzamento que terminam no anel. */
export function criarRotatoria(ponto: PontoCroqui, acessos: 3 | 4): CruzamentoCroqui {
  const base = criarCruzamento(ponto, acessos);
  return { ...base, bracos: base.bracos.map(braco => ({ ...braco, comprimento: 700 })), rotatoria: { raioIlha: 160, faixas: 1, larguraFaixa: 160 } };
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

export function criarCota(inicio: ExtremidadeCota, fim: ExtremidadeCota, estilo?: EstiloLinhaCroqui): CotaCroqui {
  return { id: crypto.randomUUID(), tipo: 'cota', inicio, fim, texto: '', ...(estilo ? { estilo: { ...estilo } } : {}) };
}

export function criarSeta(inicio: ExtremidadeCota, fim: ExtremidadeCota, estilo?: EstiloLinhaCroqui): SetaCroqui {
  return { id: crypto.randomUUID(), tipo: 'seta', inicio, fim, texto: '', ...(estilo ? { estilo: { ...estilo } } : {}) };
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
  // Manchas e irregularidades do piso ficam sob os veículos.
  'mancha-oleo': 3, 'mancha-sangue': 3, buraco: 3, lombada: 3, 'boca-de-lobo': 3,
  texto: 5, cota: 5, seta: 5, balao: 5, circulo: 5,
};
const camada = (objeto: ObjetoCroqui) => CAMADAS[objeto.tipo] ?? 4;

/** Acima dos objetos da própria camada e abaixo das camadas seguintes. */
function inserirNaCamada(objetos: ObjetoCroqui[], objeto: ObjetoCroqui): ObjetoCroqui[] {
  const acima = objetos.findIndex(item => camada(item) > camada(objeto));
  const posicao = acima < 0 ? objetos.length : acima;
  return [...objetos.slice(0, posicao), objeto, ...objetos.slice(posicao)];
}

/** Superfícies, vias, vestígios, elementos e anotações, nesta ordem; na mesma camada, o novo fica no topo. */
export function adicionarObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  return sincronizarVinculos({ ...documento, objetos: inserirNaCamada(documento.objetos, objeto) });
}

export function substituirObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  const anterior = documento.objetos.find(item => item.id === objeto.id);
  // Código e cor são do veículo: valem para todas as posições desenhadas dele.
  const comum = anterior && ehElemento(anterior) && ehElemento(objeto) && objeto.grupo
    && (anterior.rotulo !== objeto.rotulo || anterior.cor !== objeto.cor) ? objeto : null;
  return sincronizarVinculos({
    ...documento,
    objetos: documento.objetos.map(item => {
      if (item.id === objeto.id) return objeto;
      return comum && ehElemento(item) && item.grupo === comum.grupo ? { ...item, rotulo: comum.rotulo, cor: comum.cor } : item;
    }),
  });
}

/** Cópia autossuficiente dos objetos: o que aponta para fora do conjunto fica livre no mesmo lugar. */
export function prepararCopia(documento: DocumentoCroqui, ids: ReadonlySet<string>): ObjetoCroqui[] {
  const soltar = (ponta: ExtremidadeCota): ExtremidadeCota => ponta.tipo === 'ancora' && !ids.has(ponta.objetoId)
    ? { tipo: 'livre', ...posicaoExtremidade(ponta, documento.objetos) }
    : ponta;
  return documento.objetos.filter(objeto => ids.has(objeto.id)).map(original => {
    const objeto = structuredClone(original);
    if ((objeto.tipo === 'pintura' || objeto.tipo === 'linha') && objeto.vinculo && !ids.has(objeto.vinculo.objetoId)) objeto.vinculo = null;
    if (objeto.tipo === 'cota' || objeto.tipo === 'seta') return { ...objeto, inicio: soltar(objeto.inicio), fim: soltar(objeto.fim) };
    if (objeto.tipo === 'circulo') return { ...objeto, centro: soltar(objeto.centro) };
    if (objeto.tipo !== 'balao') return objeto;
    const alvo = soltar(objeto.alvo);
    if (alvo === objeto.alvo) return objeto;
    return { ...objeto, alvo, texto: objeto.texto || rotuloDoAlvo(documento, objeto.alvo) };
  });
}

/** O balão sem texto próprio lê o identificador do objeto apontado. */
function rotuloDoAlvo(documento: DocumentoCroqui, ponta: ExtremidadeCota): string {
  if (ponta.tipo !== 'ancora') return '';
  const alvo = documento.objetos.find(item => item.id === ponta.objetoId);
  return alvo && 'rotulo' in alvo ? alvo.rotulo : '';
}

function prefixoDe(objeto: ObjetoCroqui): string | undefined {
  if (ehElemento(objeto)) return ELEMENTOS_CROQUI[objeto.tipo].prefixo;
  return { frenagem: 'F', sulcagem: 'S', detritos: 'D', trajetoria: 'T' }[objeto.tipo as 'frenagem'];
}

/**
 * Insere cópias com identidade e identificadores próprios, deslocadas das originais.
 * Devolve `null` quando o limite de objetos seria ultrapassado.
 */
export function colarObjetos(documento: DocumentoCroqui, copias: ObjetoCroqui[], deslocamento = 60) {
  if (!copias.length || documento.objetos.length + copias.length > LIMITE_OBJETOS_CROQUI) return null;
  const novosIds = new Map(copias.map(objeto => [objeto.id, crypto.randomUUID()]));
  const remapear = (ponta: ExtremidadeCota): ExtremidadeCota => ponta.tipo === 'ancora'
    ? { ...ponta, objetoId: novosIds.get(ponta.objetoId) ?? ponta.objetoId }
    : ponta;
  // Só um conjunto com duas ou mais posições continua sendo um grupo.
  const desenhos = new Map<string, number>();
  for (const objeto of copias) {
    if ('grupo' in objeto && objeto.grupo) desenhos.set(objeto.grupo, (desenhos.get(objeto.grupo) ?? 0) + 1);
  }
  const grupos = new Map<string, { id: string; rotulo: string }>();

  let objetos = documento.objetos;
  for (const original of copias) {
    let copia: ObjetoCroqui = { ...structuredClone(original), id: novosIds.get(original.id) ?? crypto.randomUUID() };
    // A cópia nasce solta, mesmo que o original esteja travado.
    delete copia.bloqueado;
    if ((copia.tipo === 'pintura' || copia.tipo === 'linha') && copia.vinculo) {
      copia.vinculo = { ...copia.vinculo, objetoId: novosIds.get(copia.vinculo.objetoId) ?? copia.vinculo.objetoId };
    }
    if (copia.tipo === 'cota' || copia.tipo === 'seta') copia = { ...copia, inicio: remapear(copia.inicio), fim: remapear(copia.fim) };
    if (copia.tipo === 'balao') copia = { ...copia, alvo: remapear(copia.alvo) };
    if (copia.tipo === 'circulo') copia = { ...copia, centro: remapear(copia.centro) };

    const grupo = 'grupo' in copia && copia.grupo && (desenhos.get(copia.grupo) ?? 0) > 1 ? copia.grupo : null;
    const irmao = grupo ? grupos.get(grupo) : undefined;
    const prefixo = prefixoDe(copia);
    if (prefixo && 'rotulo' in copia && copia.rotulo) {
      copia = { ...copia, rotulo: irmao?.rotulo ?? proximoRotulo({ ...documento, objetos }, prefixo) };
    }
    if (ehElemento(copia)) {
      if (grupo) {
        const dados = irmao ?? { id: crypto.randomUUID(), rotulo: copia.rotulo };
        grupos.set(grupo, dados);
        copia.grupo = dados.id;
      } else {
        delete copia.grupo;
        delete copia.posicao;
      }
    }
    objetos = inserirNaCamada(objetos, copia);
  }

  const ids = new Set(novosIds.values());
  return { documento: transformarObjetos({ ...documento, objetos }, ids, translacao(deslocamento, deslocamento)), ids: [...ids] };
}

export function duplicarObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): ObjetoCroqui {
  const resultado = colarObjetos(documento, prepararCopia(documento, new Set([objeto.id])));
  const copia = resultado?.documento.objetos.find(item => item.id === resultado.ids[0]);
  if (!copia) throw new Error('O croqui atingiu o limite de objetos.');
  return copia;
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

/** Desenha o mesmo veículo em outro momento, atrás da posição atual ou à frente dela no repouso. */
export function criarPosicao(documento: DocumentoCroqui, elemento: ElementoCroqui, posicao: PosicaoVeiculoCroqui) {
  if (documento.objetos.length >= LIMITE_OBJETOS_CROQUI) return null;
  const grupo = elemento.grupo ?? crypto.randomUUID();
  const passo = { anterior: -2.4, impacto: -1.2, repouso: 1.2 }[posicao] * elemento.comprimento;
  const radianos = elemento.rotacao * Math.PI / 180;
  const copia: ElementoCroqui = {
    ...elemento, id: crypto.randomUUID(), grupo, posicao,
    x: elemento.x + Math.cos(radianos) * passo, y: elemento.y + Math.sin(radianos) * passo,
  };
  delete copia.bloqueado;
  const comGrupo = { ...documento, objetos: documento.objetos.map(item => item.id === elemento.id ? { ...elemento, grupo } : item) };
  return { documento: adicionarObjeto(comGrupo, copia), id: copia.id };
}

export function anotacoesVinculadas(documento: DocumentoCroqui, objetoId: string): AnotacaoCroqui[] {
  return anotacoesForaDoConjunto(documento, new Set([objetoId]));
}

/** Anotações que ficariam sem apoio ao remover o conjunto. */
export function anotacoesForaDoConjunto(documento: DocumentoCroqui, ids: ReadonlySet<string>): AnotacaoCroqui[] {
  return documento.objetos.filter((objeto): objeto is AnotacaoCroqui => ehAnotacao(objeto) && !ids.has(objeto.id)
    && extremidadesDe(objeto).some(ponta => ponta.tipo === 'ancora' && ids.has(ponta.objetoId)));
}

export function removerObjeto(documento: DocumentoCroqui, objetoId: string, manterAnotacoes: boolean): DocumentoCroqui {
  return removerObjetos(documento, new Set([objetoId]), manterAnotacoes);
}

/** Com `manterAnotacoes`, as pontas presas aos objetos removidos viram pontos livres na mesma posição. */
export function removerObjetos(documento: DocumentoCroqui, ids: ReadonlySet<string>, manterAnotacoes: boolean): DocumentoCroqui {
  const afetadas = new Set(anotacoesForaDoConjunto(documento, ids).map(anotacao => anotacao.id));
  const soltar = (ponta: ExtremidadeCota): ExtremidadeCota => ponta.tipo === 'ancora' && ids.has(ponta.objetoId)
    ? { tipo: 'livre', ...posicaoExtremidade(ponta, documento.objetos) }
    : ponta;
  const liberar = (objeto: ObjetoCroqui): ObjetoCroqui => {
    if (!afetadas.has(objeto.id)) return objeto;
    if (objeto.tipo === 'cota' || objeto.tipo === 'seta') return { ...objeto, inicio: soltar(objeto.inicio), fim: soltar(objeto.fim) };
    if (objeto.tipo === 'circulo') return { ...objeto, centro: soltar(objeto.centro) };
    if (objeto.tipo !== 'balao') return objeto;
    // O balão que lia o identificador do objeto conserva o texto.
    return { ...objeto, texto: objeto.texto || rotuloDoAlvo(documento, objeto.alvo), alvo: soltar(objeto.alvo) };
  };
  const objetos = documento.objetos
    .filter(objeto => !ids.has(objeto.id) && (manterAnotacoes || !afetadas.has(objeto.id)))
    .map(liberar);
  const { legenda } = documento;
  // A entrada de um veículo passa para outra posição dele quando a representante é apagada.
  const itens = legenda?.itens.flatMap(item => {
    if (!ids.has(item.objetoId)) return [item];
    const removido = documento.objetos.find(objeto => objeto.id === item.objetoId);
    const herdeiro = removido && 'grupo' in removido && removido.grupo ? representanteDoGrupo(objetos, removido.grupo) : undefined;
    return herdeiro && !legenda.itens.some(outro => outro.objetoId === herdeiro.id) ? [{ ...item, objetoId: herdeiro.id }] : [];
  });
  return sincronizarVinculos({ ...documento, objetos, ...(legenda && itens ? { legenda: { ...legenda, itens } } : {}) });
}

export function definirBloqueio(documento: DocumentoCroqui, ids: ReadonlySet<string>, bloqueado: boolean): DocumentoCroqui {
  return {
    ...documento,
    objetos: documento.objetos.map(objeto => {
      if (!ids.has(objeto.id) || Boolean(objeto.bloqueado) === bloqueado) return objeto;
      const novo: ObjetoCroqui = { ...objeto, bloqueado };
      if (!bloqueado) delete novo.bloqueado;
      return novo;
    }),
  };
}

/** Leva os objetos para a frente ou para trás dentro da própria camada. */
export function reordenar(documento: DocumentoCroqui, ids: ReadonlySet<string>, direcao: 'frente' | 'tras'): DocumentoCroqui {
  const peso = (objeto: ObjetoCroqui) => ids.has(objeto.id) === (direcao === 'frente') ? 1 : 0;
  const objetos = [...documento.objetos].sort((a, b) => camada(a) - camada(b) || peso(a) - peso(b));
  if (objetos.every((objeto, i) => objeto === documento.objetos[i])) return documento;
  const { legenda } = documento;
  // Sem isto a ordem de desenho mudaria também a ordem das entradas da legenda.
  return { ...documento, objetos, ...(legenda ? { legenda: { ...legenda, itens: itensDaLegenda(entradasLegenda(documento)) } } : {}) };
}
