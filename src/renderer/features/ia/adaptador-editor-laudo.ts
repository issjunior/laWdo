/**
 * Contrato único entre a IA e o editor do laudo. É o único ponto da IA que conhece o modo de
 * visualização (documento único ou por seções) e o único que altera o documento.
 */
import type { BlocoContextoIa } from '@shared/types/ia.types';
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

export interface AlvoEdicaoIa extends PosicaoIa {
  tipo: 'selecao' | 'secao' | 'laudo_completo';
  conteudo: string;
  textoSelecionado?: string;
}

export interface AdaptadorEditorLaudo {
  listarEscopos(): EscopoSecaoIa[];
  escopoDoCursor(): string | null;
  capturarSelecao(): AlvoEdicaoIa | null;
  capturarEscopo(chave: string): AlvoEdicaoIa | null;
  capturarPosicao(): PosicaoIa | null;
  lerConteudo(alvo: AlvoEdicaoIa): string | null;
  /** Insere na posição capturada ou, sem ela, ao fim da seção. */
  inserir(alvo: PosicaoIa, html: string): Promise<boolean>;
  substituir(alvo: AlvoEdicaoIa, html: string): Promise<boolean>;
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
  /** Elemento que contém o texto da seção no editor montado. */
  raizDaSecao(editor: E, chave: string): HTMLElement | null;
  /** Elemento em que as evidências da seção são procuradas; inclui o título quando visível. */
  raizDeNavegacao(editor: E, chave: string): HTMLElement | null;
  posicaoValida(editor: E): boolean;
  capturarDocumento(): AlvoEdicaoIa | null;
  substituirSecao(editor: E, chave: string, html: string): boolean;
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

function criarAdaptador<E extends EditorLaudoIa>(
  deps: DependenciasAdaptadorEditor<E>,
  estrategia: EstrategiaEditor<E>,
): AdaptadorEditorLaudo {
  const obterEditorAtivo = (): { editorId: string; editor: E } | null => {
    const editorId = estrategia.editorIdAtivo();
    const editor = editorId ? deps.obterEditor(editorId) : null;
    return editorId && editor ? { editorId, editor } : null;
  };

  const cursorNaSecao = (editorId: string, chave: string): boolean => (
    deps.obterEditorAtivo() === editorId && estrategia.escopoDoCursor() === chave
  );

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

  const lerConteudoSecao = (chave: string): string | null => (
    estrategia.listarEscopos().find(escopo => escopo.chave === chave)?.conteudo ?? null
  );

  return {
    listarEscopos: () => estrategia.listarEscopos(),
    escopoDoCursor: () => estrategia.escopoDoCursor(),

    capturarSelecao() {
      const ativo = obterEditorAtivo();
      if (!ativo || deps.obterEditorAtivo() !== ativo.editorId) return null;
      const texto = String(ativo.editor.selection.getContent({ format: 'text' })).trim();
      if (!texto) return null;
      return {
        tipo: 'selecao',
        editorId: ativo.editorId,
        chave: estrategia.escopoDoCursor() ?? ESCOPO_DOCUMENTO,
        conteudo: String(ativo.editor.selection.getContent({ format: 'html' })),
        textoSelecionado: texto,
        bookmark: ativo.editor.selection.getBookmark(2, true),
      };
    },

    capturarEscopo(chave) {
      if (chave === ESCOPO_DOCUMENTO) return estrategia.capturarDocumento();
      const conteudo = lerConteudoSecao(chave);
      const editorId = estrategia.editorIdDaSecao(chave);
      if (conteudo === null || !editorId) return null;
      const editor = deps.obterEditor(editorId);
      return {
        tipo: 'secao',
        editorId,
        chave,
        conteudo,
        bookmark: editor && cursorNaSecao(editorId, chave) ? editor.selection.getBookmark(2, true) : null,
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
      if (alvo.tipo === 'secao') return lerConteudoSecao(alvo.chave);
      const editor = deps.obterEditor(alvo.editorId);
      if (!editor) return null;
      if (alvo.tipo === 'laudo_completo') return deps.lerHtml(editor);
      try {
        editor.selection.moveToBookmark(alvo.bookmark);
        return String(editor.selection.getContent({ format: 'html' }));
      } catch {
        return null;
      }
    },

    async inserir(alvo, html) {
      const editor = alvo.bookmark
        ? deps.obterEditor(alvo.editorId)
        : await prepararEditor(alvo.editorId, alvo.chave);
      if (!editor) return false;
      try {
        if (alvo.bookmark) {
          editor.selection.moveToBookmark(alvo.bookmark);
          editor.undoManager.transact(() => { editor.insertContent(html); });
        } else {
          const raiz = estrategia.raizDaSecao(editor, alvo.chave);
          if (!raiz) return false;
          editor.undoManager.transact(() => { editor.dom.setHTML(raiz, `${raiz.innerHTML}${html}`); });
        }
      } catch {
        return false;
      }
      estrategia.sincronizar(editor, alvo.chave);
      // A posição pode estar em uma seção recolhida: o perito precisa ver o que entrou.
      estrategia.revelar(alvo.chave);
      return true;
    },

    async substituir(alvo, html) {
      const editor = alvo.tipo === 'secao'
        ? await prepararEditor(alvo.editorId, alvo.chave)
        : deps.obterEditor(alvo.editorId);
      if (!editor) return false;
      try {
        if (alvo.tipo === 'selecao') {
          editor.selection.moveToBookmark(alvo.bookmark);
          editor.undoManager.transact(() => { editor.insertContent(html); });
        } else if (alvo.tipo === 'laudo_completo') {
          editor.undoManager.transact(() => { editor.setContent(html); });
        } else if (!estrategia.substituirSecao(editor, alvo.chave, html)) {
          return false;
        }
      } catch {
        return false;
      }
      estrategia.sincronizar(editor, alvo.chave);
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
    raizDaSecao: (editor, chave) => (
      noDaSecao(editor, chave)?.querySelector<HTMLElement>(`:scope > ${SELETOR_CONTEUDO_SECAO}`) ?? null
    ),
    raizDeNavegacao: noDaSecao,
    posicaoValida(editor) {
      return !editor.getBody().querySelector(SELETOR_SECAO)
        || Boolean(elementoDoCursor(editor).closest(SELETOR_CONTEUDO_SECAO));
    },
    capturarDocumento() {
      const editor = deps.obterEditor(EDITOR_UNICO);
      if (!editor) return null;
      return {
        tipo: 'laudo_completo',
        editorId: EDITOR_UNICO,
        chave: ESCOPO_DOCUMENTO,
        conteudo: deps.lerHtml(editor),
        bookmark: editor.selection.getBookmark(2, true),
      };
    },
    substituirSecao(editor, chave, html) {
      const raiz = noDaSecao(editor, chave)?.querySelector<HTMLElement>(`:scope > ${SELETOR_CONTEUDO_SECAO}`);
      if (!raiz) return false;
      editor.undoManager.transact(() => { editor.dom.setHTML(raiz, html); });
      return true;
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
    raizDaSecao: editor => editor.getBody(),
    raizDeNavegacao: editor => editor.getBody(),
    posicaoValida: () => true,
    // Cada seção tem editor próprio: não há alvo único que represente o documento.
    capturarDocumento: () => null,
    substituirSecao(editor, _chave, html) {
      editor.undoManager.transact(() => { editor.setContent(html); });
      return true;
    },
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
