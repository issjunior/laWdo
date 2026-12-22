import { PERFIL_VIA_PADRAO, VERSAO_CROQUI } from '@shared/croqui/documento';
import type {
  AreaCroqui, BracoCroqui, CotaCroqui, CruzamentoCroqui, DocumentoCroqui, ElementoCroqui, ExtremidadeCota, ObjetoCroqui,
  PerfilViaCroqui, PontoCroqui, TipoElementoCroqui, ViaCroqui,
} from '@shared/types/croqui.types';
import { posicaoExtremidade } from './geometria';

export const CORES_VEICULO = [
  { valor: '#2563eb', nome: 'Azul', classe: 'bg-blue-600' },
  { valor: '#dc2626', nome: 'Vermelho', classe: 'bg-red-600' },
  { valor: '#f8fafc', nome: 'Branco', classe: 'bg-slate-50' },
  { valor: '#374151', nome: 'Preto', classe: 'bg-gray-700' },
  { valor: '#9ca3af', nome: 'Prata', classe: 'bg-gray-400' },
  { valor: '#facc15', nome: 'Amarelo', classe: 'bg-yellow-400' },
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

function proximoRotulo(documento: DocumentoCroqui): string {
  const usados = new Set(documento.objetos.flatMap(objeto => objeto.tipo === 'automovel' ? [objeto.rotulo] : []));
  let numero = 1;
  while (usados.has(`V${numero}`)) numero += 1;
  return `V${numero}`;
}

export function criarElemento(tipo: TipoElementoCroqui, ponto: PontoCroqui, documento: DocumentoCroqui): ElementoCroqui {
  const base = { id: crypto.randomUUID(), tipo, x: ponto.x, y: ponto.y, rotacao: 0 };
  return tipo === 'automovel'
    ? { ...base, comprimento: 220, largura: 100, cor: CORES_VEICULO[0].valor, rotulo: proximoRotulo(documento) }
    : { ...base, comprimento: 44, largura: 44, cor: '#6b7280', rotulo: '' };
}

export function criarCota(inicio: ExtremidadeCota, fim: ExtremidadeCota): CotaCroqui {
  return { id: crypto.randomUUID(), tipo: 'cota', inicio, fim, texto: '' };
}

const CAMADAS: Partial<Record<ObjetoCroqui['tipo'], number>> = { area: 0, via: 1, cruzamento: 1 };
const camada = (objeto: ObjetoCroqui) => CAMADAS[objeto.tipo] ?? 2;

/** Superfícies ficam abaixo das vias, e estas abaixo dos elementos; na mesma camada, o novo fica no topo. */
export function adicionarObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  const acima = documento.objetos.findIndex(item => camada(item) > camada(objeto));
  const posicao = acima < 0 ? documento.objetos.length : acima;
  return { ...documento, objetos: [...documento.objetos.slice(0, posicao), objeto, ...documento.objetos.slice(posicao)] };
}

export function substituirObjeto(documento: DocumentoCroqui, objeto: ObjetoCroqui): DocumentoCroqui {
  return { ...documento, objetos: documento.objetos.map(item => item.id === objeto.id ? objeto : item) };
}

export function duplicarObjeto(documento: DocumentoCroqui, objeto: Exclude<ObjetoCroqui, CotaCroqui>): ObjetoCroqui {
  const copia = { ...deslocarObjeto(structuredClone(objeto), 60, 60), id: crypto.randomUUID() };
  return copia.tipo === 'automovel' ? { ...copia, rotulo: proximoRotulo(documento) } : copia;
}

export function deslocarObjeto<T extends Exclude<ObjetoCroqui, CotaCroqui>>(objeto: T, dx: number, dy: number): T {
  const mover = (p: PontoCroqui) => ({ x: p.x + dx, y: p.y + dy });
  if (objeto.tipo === 'via') {
    const { inicio, meio, fim } = objeto.eixo;
    return { ...objeto, eixo: { inicio: mover(inicio), meio: mover(meio), fim: mover(fim) } };
  }
  if (objeto.tipo === 'area') return { ...objeto, pontos: objeto.pontos.map(mover) };
  return { ...objeto, x: objeto.x + dx, y: objeto.y + dy };
}

export function cotasVinculadas(documento: DocumentoCroqui, objetoId: string): CotaCroqui[] {
  const presa = (ponta: ExtremidadeCota) => ponta.tipo === 'ancora' && ponta.objetoId === objetoId;
  return documento.objetos.filter((objeto): objeto is CotaCroqui => objeto.tipo === 'cota' && (presa(objeto.inicio) || presa(objeto.fim)));
}

/** Com `manterCotas`, as pontas presas ao objeto removido viram pontos livres na mesma posição. */
export function removerObjeto(documento: DocumentoCroqui, objetoId: string, manterCotas: boolean): DocumentoCroqui {
  const afetadas = new Set(cotasVinculadas(documento, objetoId).map(cota => cota.id));
  const soltar = (ponta: ExtremidadeCota): ExtremidadeCota => ponta.tipo === 'ancora' && ponta.objetoId === objetoId
    ? { tipo: 'livre', ...posicaoExtremidade(ponta, documento.objetos) }
    : ponta;
  return {
    ...documento,
    objetos: documento.objetos
      .filter(objeto => objeto.id !== objetoId && (manterCotas || !afetadas.has(objeto.id)))
      .map(objeto => objeto.tipo === 'cota' && afetadas.has(objeto.id)
        ? { ...objeto, inicio: soltar(objeto.inicio), fim: soltar(objeto.fim) }
        : objeto),
  };
}
