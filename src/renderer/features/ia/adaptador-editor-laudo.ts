/**
 * Contrato único entre a IA e o editor do laudo. É o único ponto da IA que conhece o modo de
 * visualização (documento único ou por seções) e o único que altera o documento.
 */
import type { BlocoContextoIa, FragmentoIa } from '@shared/types/ia.types';
import { ATRIBUTO_LAYOUT_PARES_FIGURAS } from '@shared/figura/enquadramento';
import { normalizarTituloSecao } from '@/lib/estrutura-laudo';
import { destacarEvidencia, localizarAlvoEvidencia } from '@/lib/ia-evidencia-navegacao';
import { chaveSecao, type SecaoIdentificavel } from '@/lib/identidade-secao';

export const ESCOPO_DOCUMENTO = 'documento';

const EDITOR_UNICO = 'laudo-single-editor';
const SELETOR_SECAO = 'section[data-laudo-secao="true"]';
const SELETOR_CONTEUDO_SECAO = '[data-laudo-secao-content="true"]';
const SELETOR_PAR_FIGURAS = `table[${ATRIBUTO_LAYOUT_PARES_FIGURAS}]`;
// Inserir ali substituiria a imagem, quebraria a legenda ou desfaria o par lado a lado.
const SELETOR_ESTRUTURA_FIGURA = `.laudo-figure, ${SELETOR_PAR_FIGURAS}`;
const SELETOR_TITULO_SECAO = '[data-laudo-secao-header="true"]';
// Reescrever reinsere o trecho: nada disso pode passar pela reinserção.
const SELETOR_INTOCAVEL_NA_REESCRITA = `${SELETOR_ESTRUTURA_FIGURA}, figure, img, ${SELETOR_TITULO_SECAO}`;
const TENTATIVAS_EDITOR = 100;
const INTERVALO_EDITOR_MS = 100;

export type ModoAdaptadorEditor = 'single' | 'multi';

export interface SecaoLaudoIa extends SecaoIdentificavel {
  conteudo: string;
}

export interface EditorLaudoIa {
  getBody(): HTMLElement;
  getContent(): string;
  setContent(html: string): unknown;
  insertContent(html: string): unknown;
  selection: {
    getContent(args?: { format: 'html' | 'text' }): unknown;
    getBookmark(type?: number, normalized?: boolean): unknown;
    moveToBookmark(bookmark: unknown): unknown;
    getNode(): Element;
    getRng(): Range;
  };
  dom: { setHTML(elemento: Element, html: string): unknown };
  undoManager: { transact(acao: () => void): unknown };
}

export interface DependenciasAdaptadorEditor<E extends EditorLaudoIa = EditorLaudoIa> {
  obterEditor(editorId: string): E | null;
  /** Último editor que recebeu o foco. */
  obterEditorAtivo(): string | null;
  obterSecoes(): SecaoLaudoIa[];
  /** HTML do documento único enquanto o editor não está montado. */
  obterHtmlDocumento(): string;
  lerHtml(editor: E): string;
  dividirDocumento(html: string, base: SecaoLaudoIa[]): SecaoLaudoIa[];
  atualizarDocumento(html: string): void;
  atualizarSecao(indice: number, conteudo: string): void;
  revelarSecoes(indices: number[]): void;
  editorPronto(editor: E): boolean;
}

export interface EscopoSecaoIa {
  chave: string;
  indice: number;
  titulo: string;
  chavePai: string | null;
  conteudo: string;
}

export interface PosicaoIa {
  editorId: string;
  /** Chave da seção ou `ESCOPO_DOCUMENTO`. */
  chave: string;
  bookmark: unknown;
}

/** Trecho selecionado: o único alvo que a IA pode substituir. */
export interface AlvoEdicaoIa extends PosicaoIa {
  tipo: 'selecao';
  conteudo: string;
  textoSelecionado: string;
}

export type ImpedimentoSelecaoIa = 'figura' | 'secoes' | 'celulas' | 'protegida';

export interface ResumoSelecaoIa {
  texto: string;
  /** Por que o trecho não pode ser reescrito; `null` quando pode. */
  impedimento: ImpedimentoSelecaoIa | null;
}

export interface AdaptadorEditorLaudo {
  listarEscopos(): EscopoSecaoIa[];
  escopoDoCursor(): string | null;
  /** Leitura barata, sem identificar a seção: serve para acompanhar a seleção. */
  resumirSelecao(): ResumoSelecaoIa | null;
  capturarSelecao(): AlvoEdicaoIa | null;
  capturarPosicao(): PosicaoIa | null;
  /** Conteúdo atual do trecho capturado, para conferir se ainda é o mesmo. */
  lerConteudo(alvo: PosicaoIa): string | null;
  inserir(alvo: PosicaoIa, html: string): Promise<boolean>;
  /** Troca somente o texto de cada trecho: parágrafos e formatação ficam como estão. */
  substituir(alvo: PosicaoIa, originais: FragmentoIa[], propostos: FragmentoIa[]): Promise<boolean>;
  navegar(evidencia: BlocoContextoIa, preparar: (html: string) => string): Promise<boolean>;
  rotuloFigura(imagemId: string, ocorrenciaId: string | null): string | null;
  /** Insere um bloco logo abaixo da ocorrência ou, se ela fizer par, abaixo do par. */
  inserirAposFigura(imagemId: string, ocorrenciaId: string | null, html: string): Promise<boolean>;
}

/** O que muda entre os modos; o restante do contrato é comum. */
interface EstrategiaEditor<E extends EditorLaudoIa> {
  listarEscopos(): EscopoSecaoIa[];
  escopoDoCursor(): string | null;
  editorIdDaSecao(chave: string): string | null;
  editorIdAtivo(): string | null;
  /** Elemento em que as evidências da seção são procuradas; inclui o título quando visível. */
  raizDeNavegacao(editor: E, chave: string): HTMLElement | null;
  posicaoValida(editor: E): boolean;
  sincronizar(editor: E, chave: string): void;
  revelar(chave: string): void;
}

const aguardar = (ms: number) => new Promise<void>(resolver => window.setTimeout(resolver, ms));

function montarEscopos(secoes: SecaoLaudoIa[], chaves: string[]): EscopoSecaoIa[] {
  return secoes.map((secao, indice) => ({
    chave: chaves[indice],
    indice,
    titulo: secao.titulo,
    chavePai: secao.parentId || null,
    conteudo: secao.conteudo,
  }));
}

/** Sem ocorrência conhecida, só serve a imagem que aparece uma única vez. */
function localizarFigura(raiz: ParentNode, imagemId: string, ocorrenciaId: string | null): HTMLElement | null {
  const daImagem = Array.from(raiz.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]'))
    .filter(figura => figura.getAttribute('data-image-id') === imagemId);
  if (ocorrenciaId) return daImagem.find(figura => figura.getAttribute('data-figure-id') === ocorrenciaId) ?? null;
  return daImagem.length === 1 ? daImagem[0] : null;
}

function contemElemento(intervalo: Range, elemento: Element): boolean {
  const doElemento = elemento.ownerDocument.createRange();
  doElemento.selectNode(elemento);
  return intervalo.compareBoundaryPoints(Range.START_TO_START, doElemento) <= 0
    && intervalo.compareBoundaryPoints(Range.END_TO_END, doElemento) >= 0;
}

/** Placeholder ou área não editável cortada ao meio. Inteiros no trecho, ficam preservados. */
function cortaAreaProtegida(intervalo: Range, texto: Text): boolean {
  for (let elemento = texto.parentElement; elemento; elemento = elemento.parentElement) {
    const editavel = elemento.getAttribute('contenteditable');
    if (elemento.hasAttribute('data-placeholder') && !contemElemento(intervalo, elemento)) return true;
    if (editavel === 'false') return !contemElemento(intervalo, elemento);
    if (editavel === 'true') return false;
  }
  return false;
}

/** Primeiro e último texto de fato selecionados: a borda do intervalo pode sobrar no bloco vizinho. */
function extremosSelecionados(raiz: HTMLElement, intervalo: Range): [Text, Text] | null {
  const percurso = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  let primeiro: Text | null = null;
  let ultimo: Text | null = null;
  for (let no = percurso.nextNode() as Text | null; no; no = percurso.nextNode() as Text | null) {
    if (!intervalo.intersectsNode(no)) continue;
    const inicio = no === intervalo.startContainer ? intervalo.startOffset : 0;
    const fim = no === intervalo.endContainer ? intervalo.endOffset : no.length;
    if (!no.data.slice(inicio, fim).trim()) continue;
    primeiro ??= no;
    ultimo = no;
  }
  return primeiro && ultimo ? [primeiro, ultimo] : null;
}

function impedimentoDaSelecao(editor: EditorLaudoIa): ImpedimentoSelecaoIa | null {
  const raiz = editor.getBody();
  const intervalo = editor.selection.getRng();
  const tocados = Array.from(raiz.querySelectorAll(SELETOR_INTOCAVEL_NA_REESCRITA))
    .filter(elemento => intervalo.intersectsNode(elemento));
  if (tocados.length) return tocados.some(elemento => elemento.matches(SELETOR_TITULO_SECAO)) ? 'secoes' : 'figura';
  if (raiz.querySelectorAll('td[data-mce-selected], th[data-mce-selected]').length > 1) return 'celulas';
  const extremos = extremosSelecionados(raiz, intervalo);
  if (!extremos) return 'protegida';
  const [primeiro, ultimo] = extremos.map(no => no.parentElement);
  if (raiz.querySelector(SELETOR_SECAO)) {
    const conteudo = primeiro?.closest(SELETOR_CONTEUDO_SECAO);
    if (!conteudo || conteudo !== ultimo?.closest(SELETOR_CONTEUDO_SECAO)) return 'secoes';
  }
  if (primeiro?.closest('td, th') !== ultimo?.closest('td, th')) return 'celulas';
  return extremos.some(no => cortaAreaProtegida(intervalo, no)) ? 'protegida' : null;
}

/** Parte de um nó de texto que está dentro da seleção. */
interface FatiaTexto {
  no: Text;
  inicio: number;
  fim: number;
}

const textoDaFatia = ({ no, inicio, fim }: FatiaTexto): string => no.data.slice(inicio, fim);
const compactar = (texto: string): string => texto.replace(/[\s\u200B]+/g, '');

/** Mesmos textos que ficam fora da reescrita ao extrair os fragmentos. */
function textoProtegido(texto: Text): boolean {
  if (texto.parentElement?.closest('figure, figcaption, script, style, [data-placeholder], [data-mce-bogus="all"]')) return true;
  return texto.parentElement?.closest('[contenteditable]')?.getAttribute('contenteditable') === 'false';
}

function fatiasSelecionadas(raiz: HTMLElement, intervalo: Range): FatiaTexto[] {
  const percurso = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const fatias: FatiaTexto[] = [];
  for (let no = percurso.nextNode() as Text | null; no; no = percurso.nextNode() as Text | null) {
    if (!intervalo.intersectsNode(no) || textoProtegido(no)) continue;
    const inicio = no === intervalo.startContainer ? intervalo.startOffset : 0;
    const fim = no === intervalo.endContainer ? intervalo.endOffset : no.length;
    if (fim > inicio) fatias.push({ no, inicio, fim });
  }
  return fatias;
}

/** O editor pode ter em vários nós o que o HTML da seleção entrega como um texto só. */
function agruparPorFragmento(fatias: FatiaTexto[], originais: FragmentoIa[]): FatiaTexto[][] | null {
  const grupos: FatiaTexto[][] = [];
  let indice = 0;
  for (const fragmento of originais) {
    const esperado = compactar(fragmento.texto);
    const grupo: FatiaTexto[] = [];
    let acumulado = '';
    while (acumulado !== esperado) {
      const fatia = fatias[indice];
      if (!fatia) return null;
      indice += 1;
      const texto = compactar(textoDaFatia(fatia));
      if (!grupo.length && !texto) continue;
      acumulado += texto;
      if (!esperado.startsWith(acumulado)) return null;
      grupo.push(fatia);
    }
    grupos.push(grupo);
  }
  return fatias.slice(indice).some(fatia => compactar(textoDaFatia(fatia))) ? null : grupos;
}

function substituirTextos(grupos: FatiaTexto[][], propostos: FragmentoIa[]): void {
  grupos.forEach((grupo, indice) => {
    const antes = grupo.map(textoDaFatia).join('');
    // As pontas vêm do laudo: a IA e a edição manual costumam apará-las e colar as palavras.
    const novo = `${antes.match(/^\s*/)?.[0] ?? ''}${propostos[indice].texto.trim()}${antes.match(/\s*$/)?.[0] ?? ''}`;
    grupo.forEach(({ no, inicio, fim }, posicao) => no.replaceData(inicio, fim - inicio, posicao ? '' : novo));
  });
}

function criarAdaptador<E extends EditorLaudoIa>(
  deps: DependenciasAdaptadorEditor<E>,
  estrategia: EstrategiaEditor<E>,
): AdaptadorEditorLaudo {
  const obterEditorAtivo = (): { editorId: string; editor: E } | null => {
    const editorId = estrategia.editorIdAtivo();
    const editor = editorId ? deps.obterEditor(editorId) : null;
    return editorId && editor ? { editorId, editor } : null;
  };

  /** Monta a seção e espera o editor concluir a preparação antes de usá-lo. */
  const prepararEditor = async (editorId: string, chave: string): Promise<E | null> => {
    estrategia.revelar(chave);
    for (let tentativa = 0; tentativa < TENTATIVAS_EDITOR; tentativa += 1) {
      const editor = deps.obterEditor(editorId);
      if (editor && deps.editorPronto(editor)) return editor;
      await aguardar(INTERVALO_EDITOR_MS);
    }
    return null;
  };

  const resumirSelecao = (): ResumoSelecaoIa | null => {
    const ativo = obterEditorAtivo();
    if (!ativo || deps.obterEditorAtivo() !== ativo.editorId) return null;
    const texto = String(ativo.editor.selection.getContent({ format: 'text' })).trim();
    return texto ? { texto, impedimento: impedimentoDaSelecao(ativo.editor) } : null;
  };

  return {
    listarEscopos: () => estrategia.listarEscopos(),
    escopoDoCursor: () => estrategia.escopoDoCursor(),
    resumirSelecao,

    capturarSelecao() {
      const ativo = obterEditorAtivo();
      const resumo = resumirSelecao();
      if (!ativo || !resumo) return null;
      return {
        tipo: 'selecao',
        editorId: ativo.editorId,
        chave: estrategia.escopoDoCursor() ?? ESCOPO_DOCUMENTO,
        conteudo: String(ativo.editor.selection.getContent({ format: 'html' })),
        textoSelecionado: resumo.texto,
        bookmark: ativo.editor.selection.getBookmark(2, true),
      };
    },

    capturarPosicao() {
      const ativo = obterEditorAtivo();
      if (!ativo || deps.obterEditorAtivo() !== ativo.editorId || !estrategia.posicaoValida(ativo.editor)
        || ativo.editor.selection.getNode().closest(SELETOR_ESTRUTURA_FIGURA)) return null;
      return {
        editorId: ativo.editorId,
        chave: estrategia.escopoDoCursor() ?? ESCOPO_DOCUMENTO,
        bookmark: ativo.editor.selection.getBookmark(2, true),
      };
    },

    lerConteudo(alvo) {
      const editor = deps.obterEditor(alvo.editorId);
      if (!editor) return null;
      try {
        editor.selection.moveToBookmark(alvo.bookmark);
        return String(editor.selection.getContent({ format: 'html' }));
      } catch {
        return null;
      }
    },

    async inserir(alvo, html) {
      const editor = deps.obterEditor(alvo.editorId);
      if (!editor) return false;
      try {
        editor.selection.moveToBookmark(alvo.bookmark);
        editor.undoManager.transact(() => { editor.insertContent(html); });
      } catch {
        return false;
      }
      estrategia.sincronizar(editor, alvo.chave);
      // A posição pode estar em uma seção recolhida: o perito precisa ver o que entrou.
      estrategia.revelar(alvo.chave);
      return true;
    },

    async substituir(alvo, originais, propostos) {
      const editor = deps.obterEditor(alvo.editorId);
      if (!editor || originais.length !== propostos.length) return false;
      try {
        editor.selection.moveToBookmark(alvo.bookmark);
        if (impedimentoDaSelecao(editor)) return false;
        const grupos = agruparPorFragmento(fatiasSelecionadas(editor.getBody(), editor.selection.getRng()), originais);
        if (!grupos) return false;
        editor.undoManager.transact(() => { substituirTextos(grupos, propostos); });
      } catch {
        return false;
      }
      estrategia.sincronizar(editor, alvo.chave);
      estrategia.revelar(alvo.chave);
      return true;
    },

    async navegar(evidencia, preparar) {
      const editorId = estrategia.editorIdDaSecao(evidencia.secaoId);
      if (!editorId) return false;
      const editor = await prepararEditor(editorId, evidencia.secaoId);
      const raiz = editor ? estrategia.raizDeNavegacao(editor, evidencia.secaoId) : null;
      if (!raiz) return false;
      destacarEvidencia(localizarAlvoEvidencia(raiz, evidencia, preparar));
      return true;
    },

    async inserirAposFigura(imagemId, ocorrenciaId, html) {
      const escopo = estrategia.listarEscopos().find(item => localizarFigura(
        new DOMParser().parseFromString(item.conteudo, 'text/html'), imagemId, ocorrenciaId,
      ));
      const editorId = escopo && estrategia.editorIdDaSecao(escopo.chave);
      if (!escopo || !editorId) return false;
      const editor = await prepararEditor(editorId, escopo.chave);
      const figura = editor ? localizarFigura(editor.getBody(), imagemId, ocorrenciaId) : null;
      if (!editor || !figura) return false;
      const estrutura = figura.closest<HTMLElement>(SELETOR_PAR_FIGURAS) ?? figura;
      try {
        editor.undoManager.transact(() => { estrutura.insertAdjacentHTML('afterend', html); });
      } catch {
        return false;
      }
      estrategia.sincronizar(editor, escopo.chave);
      estrategia.revelar(escopo.chave);
      return true;
    },

    rotuloFigura(imagemId, ocorrenciaId) {
      const figuras = estrategia.listarEscopos().flatMap(escopo => Array.from(
        new DOMParser().parseFromString(escopo.conteudo, 'text/html')
          .querySelectorAll('.laudo-figure[data-image-id]'),
      ));
      const porOcorrencia = ocorrenciaId
        ? figuras.findIndex(figura => figura.getAttribute('data-figure-id') === ocorrenciaId)
        : -1;
      const indice = porOcorrencia >= 0
        ? porOcorrencia
        : figuras.findIndex(figura => figura.getAttribute('data-image-id') === imagemId);
      return indice >= 0 ? `Figura ${indice + 1}` : null;
    },
  };
}

export function criarAdaptadorDocumentoUnico<E extends EditorLaudoIa>(
  deps: DependenciasAdaptadorEditor<E>,
): AdaptadorEditorLaudo {
  const obterHtml = () => {
    const editor = deps.obterEditor(EDITOR_UNICO);
    return editor ? deps.lerHtml(editor) : deps.obterHtmlDocumento();
  };

  const listarEscopos = (): EscopoSecaoIa[] => {
    const estado = deps.obterSecoes();
    const html = obterHtml();
    const secoes = deps.dividirDocumento(html, estado);
    const indicesNoEstado = Array.from(
      new DOMParser().parseFromString(html, 'text/html').querySelectorAll(SELETOR_SECAO),
      no => no.getAttribute('data-secao-index'),
    );
    const chaves = secoes.map((secao, indice) => {
      // A reserva vem do estado quando o documento ainda aponta para a mesma seção dele.
      const atributo = indicesNoEstado[indice];
      const posicao = atributo === null || atributo === undefined ? NaN : Number(atributo);
      const correspondente = estado[posicao];
      return !secao.id && correspondente && !correspondente.id
        && secao.titulo.startsWith(normalizarTituloSecao(correspondente.titulo))
        ? chaveSecao(estado, posicao)
        : chaveSecao(secoes, indice);
    });
    return montarEscopos(secoes, chaves);
  };

  // A ordem das seções divididas é a mesma dos nós `section` do documento.
  const noDaSecao = (editor: E, chave: string): HTMLElement | null => {
    const indice = listarEscopos().findIndex(escopo => escopo.chave === chave);
    return indice < 0 ? null : editor.getBody().querySelectorAll<HTMLElement>(SELETOR_SECAO)[indice] ?? null;
  };

  const elementoDoCursor = (editor: E) => editor.selection.getNode();

  return criarAdaptador(deps, {
    listarEscopos,
    escopoDoCursor() {
      const editor = deps.obterEditor(EDITOR_UNICO);
      if (!editor || deps.obterEditorAtivo() !== EDITOR_UNICO) return null;
      const no = elementoDoCursor(editor).closest(SELETOR_SECAO);
      if (!no) return null;
      const indice = Array.from(editor.getBody().querySelectorAll(SELETOR_SECAO)).indexOf(no);
      return listarEscopos()[indice]?.chave ?? null;
    },
    editorIdDaSecao: chave => listarEscopos().some(escopo => escopo.chave === chave) ? EDITOR_UNICO : null,
    editorIdAtivo: () => EDITOR_UNICO,
    raizDeNavegacao: noDaSecao,
    posicaoValida(editor) {
      return !editor.getBody().querySelector(SELETOR_SECAO)
        || Boolean(elementoDoCursor(editor).closest(SELETOR_CONTEUDO_SECAO));
    },
    sincronizar: editor => deps.atualizarDocumento(editor.getContent()),
    revelar: () => undefined,
  });
}

export function criarAdaptadorPorSecoes<E extends EditorLaudoIa>(
  deps: DependenciasAdaptadorEditor<E>,
): AdaptadorEditorLaudo {
  const listarEscopos = (): EscopoSecaoIa[] => {
    const secoes = deps.obterSecoes().map((secao, indice) => {
      const editor = deps.obterEditor(`secao-${indice}`);
      return editor ? { ...secao, conteudo: deps.lerHtml(editor) } : secao;
    });
    return montarEscopos(secoes, secoes.map((_, indice) => chaveSecao(secoes, indice)));
  };

  const indiceDaSecao = (chave: string) => {
    const secoes = deps.obterSecoes();
    return secoes.findIndex((_, indice) => chaveSecao(secoes, indice) === chave);
  };

  const editorIdAtivo = () => {
    const editorId = deps.obterEditorAtivo();
    return editorId?.startsWith('secao-') ? editorId : null;
  };

  return criarAdaptador(deps, {
    listarEscopos,
    escopoDoCursor() {
      const editorId = editorIdAtivo();
      if (!editorId) return null;
      const secoes = deps.obterSecoes();
      const indice = Number(editorId.slice('secao-'.length));
      return secoes[indice] ? chaveSecao(secoes, indice) : null;
    },
    editorIdDaSecao(chave) {
      const indice = indiceDaSecao(chave);
      return indice < 0 ? null : `secao-${indice}`;
    },
    editorIdAtivo,
    raizDeNavegacao: editor => editor.getBody(),
    posicaoValida: () => true,
    sincronizar(editor, chave) {
      const indice = indiceDaSecao(chave);
      if (indice >= 0) deps.atualizarSecao(indice, editor.getContent());
    },
    revelar(chave) {
      const secoes = deps.obterSecoes();
      const indices: number[] = [];
      let indice = indiceDaSecao(chave);
      while (indice >= 0 && !indices.includes(indice)) {
        indices.push(indice);
        const paiId = secoes[indice].parentId;
        indice = paiId ? secoes.findIndex(secao => secao.id === paiId) : -1;
      }
      if (indices.length) deps.revelarSecoes(indices);
    },
  });
}

export function criarAdaptadorEditorLaudo<E extends EditorLaudoIa>(
  modo: ModoAdaptadorEditor,
  deps: DependenciasAdaptadorEditor<E>,
): AdaptadorEditorLaudo {
  return modo === 'single' ? criarAdaptadorDocumentoUnico(deps) : criarAdaptadorPorSecoes(deps);
}
