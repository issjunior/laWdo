/** Itens do painel de objetos: categorias, busca por nome ou sinônimo e usados recentemente. */
import {
  Car, Footprints, MessageSquare, PersonStanding, Route, Signpost, TreePine, type LucideIcon,
} from 'lucide-react';
import { ELEMENTOS_CROQUI, TIPOS_ELEMENTO, type GrupoElementoCroqui } from '@shared/croqui/catalogo';
import type {
  DocumentoCroqui, FormaPinturaCroqui, LinhaPinturaCroqui, ObjetoCroqui, PontoCroqui, TipoElementoCroqui,
} from '@shared/types/croqui.types';
import type { FerramentaCena } from './CenaCroqui';
import {
  criarArea, criarBalao, criarCirculo, criarCruzamento, criarDetritos, criarDocumento, criarElemento, criarFrenagem, criarLinha, criarPintura,
  criarRotatoria, criarSulcagem, criarTexto, criarTrajetoria, criarVia,
} from './objetos';

export type Insercao = TipoElementoCroqui | 'via' | 'cruzamento-t' | 'cruzamento' | 'rotatoria-t' | 'rotatoria' | 'frenagem' | 'fragmento' | 'detritos'
  | `pintura-${FormaPinturaCroqui}` | `linha-${LinhaPinturaCroqui['estilo']}` | 'texto';

type FerramentaPaleta = Extract<FerramentaCena, 'area' | 'sulcagem' | 'trajetoria' | 'balao' | 'circulo'>;

export interface ItemPaleta {
  rotulo: string;
  sinonimos?: readonly string[];
  /** O objeto nasce pronto na folha ou exige que o perito marque pontos. */
  acao: { inserir: Insercao } | { ferramenta: FerramentaPaleta };
  /** Pinturas brancas só aparecem sobre o asfalto. */
  sobreAsfalto?: boolean;
}

export interface CategoriaPaleta {
  nome: string;
  icone: LucideIcon;
  itens: ItemPaleta[];
}

export const chaveDoItem = ({ acao }: ItemPaleta): string => 'inserir' in acao ? acao.inserir : `ferramenta-${acao.ferramenta}`;

const doGrupo = (grupo: GrupoElementoCroqui): ItemPaleta[] => TIPOS_ELEMENTO
  .filter(tipo => ELEMENTOS_CROQUI[tipo].grupo === grupo && tipo !== 'norte')
  .map(tipo => ({ rotulo: ELEMENTOS_CROQUI[tipo].nome, sinonimos: ELEMENTOS_CROQUI[tipo].sinonimos, acao: { inserir: tipo } }));

export const CATEGORIAS: CategoriaPaleta[] = [
  {
    nome: 'Vias', icone: Route, itens: [
      { rotulo: 'Via', sinonimos: ['rua', 'avenida', 'estrada', 'rodovia', 'pista', 'curva'], acao: { inserir: 'via' } },
      { rotulo: 'Cruzamento em T', sinonimos: ['entroncamento', 'interseção', 'esquina', 'bifurcação'], acao: { inserir: 'cruzamento-t' } },
      { rotulo: 'Cruzamento de quatro braços', sinonimos: ['interseção', 'esquina', 'encruzilhada'], acao: { inserir: 'cruzamento' } },
      { rotulo: 'Rotatória', sinonimos: ['rótula', 'balão', 'anel viário'], acao: { inserir: 'rotatoria' } },
      { rotulo: 'Rotatória de três acessos', sinonimos: ['rótula', 'balão', 'anel viário'], acao: { inserir: 'rotatoria-t' } },
      { rotulo: 'Área (superfície)', sinonimos: ['calçada', 'asfalto', 'terra', 'vegetação', 'gramado', 'canteiro', 'terreno'], acao: { ferramenta: 'area' } },
    ],
  },
  { nome: 'Veículos', icone: Car, itens: doGrupo('veiculo') },
  { nome: 'Pessoas e animais', icone: PersonStanding, itens: doGrupo('pessoa') },
  {
    nome: 'Vestígios', icone: Footprints, itens: [
      { rotulo: 'Marca de frenagem', sinonimos: ['pneu', 'derrapagem', 'freada'], acao: { inserir: 'frenagem' } },
      { rotulo: 'Sulcagem', sinonimos: ['sulco', 'ranhura', 'raspagem', 'arrasto'], acao: { ferramenta: 'sulcagem' } },
      { rotulo: 'Fragmento', sinonimos: ['vidro', 'peça', 'plástico'], acao: { inserir: 'fragmento' } },
      { rotulo: 'Área de detritos', sinonimos: ['destroços', 'fragmentos', 'vidro', 'estilhaços'], acao: { inserir: 'detritos' } },
      ...doGrupo('marcacao'),
    ],
  },
  {
    nome: 'Sinalização', icone: Signpost, itens: [
      { rotulo: 'Linha contínua', sinonimos: ['faixa', 'pintura'], acao: { inserir: 'linha-continua' }, sobreAsfalto: true },
      { rotulo: 'Linha seccionada', sinonimos: ['tracejada', 'faixa', 'pintura'], acao: { inserir: 'linha-seccionada' }, sobreAsfalto: true },
      { rotulo: 'Linha dupla', sinonimos: ['amarela', 'faixa', 'pintura'], acao: { inserir: 'linha-dupla' }, sobreAsfalto: true },
      { rotulo: 'Faixa de pedestres', sinonimos: ['travessia', 'zebra'], acao: { inserir: 'pintura-faixa-pedestres' }, sobreAsfalto: true },
      { rotulo: 'Linha de retenção', sinonimos: ['pare', 'pintura'], acao: { inserir: 'pintura-retencao' }, sobreAsfalto: true },
      { rotulo: 'Seta de direção', sinonimos: ['sentido', 'pintura'], acao: { inserir: 'pintura-seta' }, sobreAsfalto: true },
      ...doGrupo('sinalizacao'),
    ],
  },
  { nome: 'Urbanos', icone: TreePine, itens: doGrupo('urbano') },
  {
    nome: 'Anotações', icone: MessageSquare, itens: [
      { rotulo: 'Balão', sinonimos: ['chamada', 'legenda', 'nota'], acao: { ferramenta: 'balao' } },
      { rotulo: 'Circunferência', sinonimos: ['círculo', 'destaque'], acao: { ferramenta: 'circulo' } },
      { rotulo: 'Texto', sinonimos: ['escrita', 'nome da rua'], acao: { inserir: 'texto' } },
      { rotulo: 'Trajetória', sinonimos: ['percurso', 'caminho', 'seta'], acao: { ferramenta: 'trajetoria' } },
      { rotulo: ELEMENTOS_CROQUI.norte.nome, sinonimos: ELEMENTOS_CROQUI.norte.sinonimos, acao: { inserir: 'norte' } },
    ],
  },
];

const ITENS = new Map(CATEGORIAS.flatMap(categoria => categoria.itens).map(item => [chaveDoItem(item), item]));

/** Sem acentos, maiúsculas ou hífens. */
export const normalizarBusca = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Quanto menor, mais próximo do termo; `null` quando não corresponde. */
function proximidade(item: ItemPaleta, categoria: string, termo: string): number | null {
  const nome = normalizarBusca(item.rotulo);
  const sinonimos = (item.sinonimos ?? []).map(normalizarBusca);
  if (nome === termo || sinonimos.includes(termo)) return 0;
  if (nome.startsWith(termo)) return 1;
  if (sinonimos.some(sinonimo => sinonimo.startsWith(termo))) return 2;
  const tudo = [nome, ...sinonimos, normalizarBusca(categoria)].join(' ');
  return termo.split(' ').every(palavra => tudo.includes(palavra)) ? 3 : null;
}

export function buscarItens(texto: string): ItemPaleta[] {
  const termo = normalizarBusca(texto);
  if (!termo) return [];
  return CATEGORIAS
    .flatMap(({ nome, itens }) => itens.map(item => ({ item, peso: proximidade(item, nome, termo) })))
    .filter((par): par is { item: ItemPaleta; peso: number } => par.peso !== null)
    .sort((a, b) => a.peso - b.peso)
    .map(({ item }) => item);
}

export function criarObjeto(tipo: Insercao, ponto: PontoCroqui, documento: DocumentoCroqui): ObjetoCroqui {
  switch (tipo) {
    case 'via': return criarVia(ponto);
    case 'cruzamento-t': return criarCruzamento(ponto, 3);
    case 'cruzamento': return criarCruzamento(ponto, 4);
    case 'rotatoria-t': return criarRotatoria(ponto, 3);
    case 'rotatoria': return criarRotatoria(ponto, 4);
    case 'frenagem': return criarFrenagem(ponto, documento);
    case 'fragmento': return criarDetritos(ponto, documento, 1);
    case 'detritos': return criarDetritos(ponto, documento, 25);
    case 'pintura-faixa-pedestres': return criarPintura('faixa-pedestres', ponto, documento.objetos);
    case 'pintura-retencao': return criarPintura('retencao', ponto, documento.objetos);
    case 'pintura-seta': return criarPintura('seta', ponto, documento.objetos);
    case 'linha-continua': return criarLinha('continua', ponto, documento.objetos);
    case 'linha-seccionada': return criarLinha('seccionada', ponto, documento.objetos);
    case 'linha-dupla': return criarLinha('dupla', ponto, documento.objetos);
    case 'texto': return criarTexto(ponto);
    default: return criarElemento(tipo, ponto, documento);
  }
}

/** Objeto que ilustra o item; os compridos são encurtados para continuarem legíveis na miniatura. */
export function objetoDeExemplo({ acao }: ItemPaleta): ObjetoCroqui {
  const origem = { x: 0, y: 0 };
  const documento = criarDocumento();
  if ('ferramenta' in acao) {
    switch (acao.ferramenta) {
      case 'area': return criarArea([{ x: -70, y: -30 }, { x: 50, y: -40 }, { x: 70, y: 25 }, { x: -50, y: 40 }]);
      case 'sulcagem': return criarSulcagem([{ x: -70, y: 20 }, { x: -20, y: -8 }, { x: 25, y: 6 }, { x: 70, y: -20 }], documento);
      case 'trajetoria': return criarTrajetoria([{ x: -110, y: 40 }, { x: 0, y: 20 }, { x: 100, y: -40 }], documento);
      case 'balao': return { ...criarBalao({ tipo: 'livre', x: -60, y: 60 }, { x: 10, y: -10 }), texto: 'V1' };
      case 'circulo': return criarCirculo({ tipo: 'livre', ...origem }, 60);
    }
  }
  const objeto = criarObjeto(acao.inserir, origem, documento);
  if (objeto.tipo === 'linha') return { ...objeto, pontos: [{ x: -90, y: 0 }, { x: 90, y: 0 }] };
  if (objeto.tipo === 'frenagem') return { ...objeto, eixo: { inicio: { x: -80, y: 0 }, meio: origem, fim: { x: 80, y: 0 } } };
  if (objeto.tipo === 'via') return { ...objeto, eixo: { inicio: { x: -300, y: 0 }, meio: origem, fim: { x: 300, y: 0 } } };
  return objeto;
}

const CHAVE_RECENTES = 'lawdo:croqui:objetos-recentes:v1';
const CHAVE_RECOLHIDO = 'lawdo:croqui:painel-objetos-recolhido:v1';
const LIMITE_RECENTES = 6;

/** Preferências são acessórias: sem armazenamento, o painel funciona do mesmo jeito. */
function ler(chave: string): string | null {
  try { return window.localStorage.getItem(chave); } catch { return null; }
}
function gravar(chave: string, valor: string): void {
  try { window.localStorage.setItem(chave, valor); } catch { /* A preferência vale só para esta sessão. */ }
}

export const itemDaChave = (chave: string): ItemPaleta | undefined => ITENS.get(chave);

export function lerRecentes(): ItemPaleta[] {
  try {
    const lista: unknown = JSON.parse(ler(CHAVE_RECENTES) ?? '[]');
    if (!Array.isArray(lista)) return [];
    const chaves = new Set(lista.filter((chave): chave is string => typeof chave === 'string'));
    return [...chaves].flatMap(chave => ITENS.get(chave) ?? []).slice(0, LIMITE_RECENTES);
  } catch {
    return [];
  }
}

export function acrescentarRecente(recentes: ItemPaleta[], item: ItemPaleta): ItemPaleta[] {
  const novos = [item, ...recentes.filter(outro => outro !== item)].slice(0, LIMITE_RECENTES);
  gravar(CHAVE_RECENTES, JSON.stringify(novos.map(chaveDoItem)));
  return novos;
}

export const lerRecolhido = () => ler(CHAVE_RECOLHIDO) === '1';
export const gravarRecolhido = (recolhido: boolean) => gravar(CHAVE_RECOLHIDO, recolhido ? '1' : '0');
