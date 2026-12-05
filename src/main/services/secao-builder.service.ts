import { substituirReferencias } from '../../shared/placeholders/referencia.js';
import { ehRepeticaoB601, expandirSecaoB601 } from './b601-secoes.service.js';
import { calcularNumeracaoSecoes } from '../../shared/utils/numeracao-secoes.js';
import { SecaoTemplateRow } from '../types/database.js';
import { projetarB602ParaLaudo } from '../../shared/utils/b602-pecas-projecao.js';
import { validarDadosB601 } from '../../shared/types/b601.types.js';
import { DomUtils, parseDocument } from 'htmlparser2';

export function vincularBlocosCondicionais(html: string, secaoId: string): string {
  const documento = parseDocument(html);
  const ocorrencias = new Map<string, number>();
  const blocos = DomUtils.findAll(no => no.name === 'div' && Boolean(no.attribs['data-cond-bloco']), documento.children);
  const armasPorBloco = new Map<(typeof blocos)[number], string>();
  const gruposArmas = DomUtils.findAll(no => no.attribs['data-repeat-group'] === 'armas', documento.children);
  for (const grupo of gruposArmas) {
    let arma = '';
    for (const filho of grupo.children) {
      if ('attribs' in filho && filho.attribs['data-repeat-item'] === 'arma') arma = filho.attribs['data-arma-chave'] || '';
      if (!arma) continue;
      for (const bloco of DomUtils.findAll(no => no.name === 'div' && Boolean(no.attribs['data-cond-bloco']), [filho])) {
        armasPorBloco.set(bloco, arma);
      }
    }
  }
  for (const bloco of blocos) {
    let item = bloco.attribs['data-arma-chave'] || armasPorBloco.get(bloco) || '';
    for (let pai = bloco.parent; pai && !item; pai = pai.parent) {
      if ('attribs' in pai) item = pai.attribs['data-b601-peca'] || '';
    }
    const condicao = bloco.attribs['data-cond-bloco'];
    const chave = JSON.stringify([secaoId, item, condicao]);
    const ocorrencia = (ocorrencias.get(chave) || 0) + 1;
    ocorrencias.set(chave, ocorrencia);
    bloco.attribs['data-cond-origem'] = Buffer.from(JSON.stringify([secaoId, item, condicao, ocorrencia])).toString('base64url');
  }
  return DomUtils.getOuterHTML(documento);
}

interface ContextoCondicionalArma {
  indiceArma?: number;
  arma?: Record<string, unknown>;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function removerPrefixoNumerico(titulo: string): string {
  return (titulo || '')
    .replace(/^\s*\d+(?:\.\d+)*\.?\s*/u, '')
    .trim();
}

function normalizarNomeSecao(nome: string): string {
  return (nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function temConteudoUtil(html?: string | null): boolean {
  return Boolean(
    (html || '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, '')
      .trim()
  );
}

function isSecaoDerivadaRep(secao: SecaoTemplateRow, camposEspecificos?: Record<string, unknown>): boolean {
  if (camposEspecificos?.b601) return ehRepeticaoB601(secao.repetir_para);
  const nome = normalizarNomeSecao(secao.nome);
  return Boolean(
    ehRepeticaoB601(secao.repetir_para) || secao.repetir_para === 'armas'
    || /data-cond-bloco="b602_(?:cartuchos|estojos)_toggle"/i.test(secao.conteudo || '')
    || nome.includes('CARTUCHO')
    || nome.includes('ESTOJO')
    || nome.includes('ARMA')
  );
}

function possuiDadosDerivados(secao: SecaoTemplateRow, camposEspecificos: Record<string, unknown>): boolean {
  if (ehRepeticaoB601(secao.repetir_para)) return Boolean(expandirSecaoB601(secao, [secao], camposEspecificos.b601));
  const b602 = camposEspecificos?.b602 as Record<string, unknown> | undefined;
  if (!b602) return false;
  const projecaoB602 = projetarB602ParaLaudo(b602);

  if (secao.repetir_para === 'armas') {
    return projecaoB602.armas.length > 0;
  }

  const nome = normalizarNomeSecao(secao.nome);
  if (nome.includes('CARTUCHO')) {
    return b602.cartuchos_toggle === 'on' || projecaoB602.cartuchos.length > 0;
  }

  if (nome.includes('ESTOJO')) {
    return b602.estojos_toggle === 'on' || projecaoB602.estojos.length > 0;
  }

  if (nome.includes('ARMA')) {
    return b602.armas_toggle === 'on' || projecaoB602.armas.length > 0;
  }

  return true;
}

function criarHeading(params: {
  tag: 'h2' | 'h3' | 'h4';
  secaoId?: string;
  parentId?: string | null;
  nivel?: 2 | 3;
  tituloBase: string;
  tituloVisivel: string;
  incluirTituloBase?: boolean;
  derivadaRep?: boolean;
  ocultarTitulo?: boolean;
  contarNaNumeracao?: boolean;
  atributosExtras?: Array<[string, string]>;
}): string {
  const atributos: string[] = [];

  if (params.secaoId) atributos.push(`data-secao-id="${escaparHtml(params.secaoId)}"`);
  if (params.parentId) atributos.push(`data-parent-id="${escaparHtml(params.parentId)}"`);
  if (params.nivel) atributos.push(`data-estrutura-nivel="${params.nivel}"`);
  if (params.incluirTituloBase !== false) {
    atributos.push(`data-titulo-base="${escaparHtml(params.tituloBase)}"`);
  }
  if (params.ocultarTitulo) atributos.push('data-ocultar-titulo="true"');
  if (params.contarNaNumeracao === false) atributos.push('data-contar-na-numeracao="false"');
  if (params.derivadaRep) atributos.push('data-derivada-rep="true"');
  for (const [chave, valor] of params.atributosExtras || []) {
    atributos.push(`${chave}="${escaparHtml(valor)}"`);
  }

  return `<${params.tag}${atributos.length > 0 ? ` ${atributos.join(' ')}` : ''}>${escaparHtml(params.tituloVisivel)}</${params.tag}>`;
}

function avaliarToggleSecao(toggleId: string, camposEspecificos: Record<string, unknown>): boolean {
  if (toggleId.startsWith('b601_')) {
    if (!camposEspecificos.b601) return false;
    const { pecas } = validarDadosB601(camposEspecificos.b601);
    if (toggleId === 'b601_lacres_saida_toggle') return pecas.length > 0;
    if (toggleId === 'b601_outros_materiais_toggle') return pecas.some(peca => !['105', '101'].includes(peca.tipoCodigo));
    return false;
  }
  const b602 = camposEspecificos?.b602 as Record<string, unknown> | undefined;
  if (!b602) return false;

  const armaMatch = toggleId.match(/^b602_arma_(\d+)_(func|coleta)_toggle$/);
  if (armaMatch) {
    const idx = Number(armaMatch[1]) - 1;
    const arma = projetarB602ParaLaudo(b602).armas[idx];
    if (arma?.exibeBlocosPericiais === true) return true;
    return arma?.[`${armaMatch[2]}_toggle`] === 'on';
  }

  const chave = toggleId.replace(/^b602_/, '');
  if (b602[chave] === 'on') return true;

  const chaveColecao = chave.replace(/_toggle$/, '');
  const projecaoB602 = projetarB602ParaLaudo(b602);
  if (chaveColecao === 'lacres_saida') {
    return projecaoB602.armas.length > 0 || projecaoB602.estojos.length > 0;
  }
  if (chaveColecao === 'armas') return projecaoB602.armas.length > 0;
  if (chaveColecao === 'cartuchos') return projecaoB602.cartuchos.length > 0;
  if (chaveColecao === 'estojos') return projecaoB602.estojos.length > 0;
  const valorColecao = b602[chaveColecao];
  return Array.isArray(valorColecao) && valorColecao.length > 0;
}

function substituirIndicePlaceholders(html: string, idx: number): string {
  return substituirReferencias(html, (_chave, original) => original.replace(/_1_/g, `_${idx}_`));
}

function normalizarCondicaoPorArma(toggleId: string, idx: number): string {
  return toggleId
    .replace(/b602_arma_N_func_toggle/g, `b602_arma_${idx}_func_toggle`)
    .replace(/b602_arma_N_coleta_toggle/g, `b602_arma_${idx}_coleta_toggle`)
    .replace(/b602_arma_N_funcionamento_eficiencia_v2/g, `b602_arma_${idx}_funcionamento_eficiencia_v2`)
    .replace(/b602_arma_N_coleta_padroes_v2/g, `b602_arma_${idx}_coleta_padroes_v2`);
}

function identificarFigurasDummy(html: string, secaoId: string, indiceArma: number): string {
  let indiceFigura = 0;
  return html.replace(/<figure\b([^>]*\bdata-dummy="true"[^>]*)>/gi, (figure, atributos: string) => {
    indiceFigura += 1;
    const id = `dummy-${secaoId}-${indiceArma}-${indiceFigura}`;
    const atributosComId = /\bdata-image-id="[^"]*"/i.test(atributos)
      ? atributos.replace(/\bdata-image-id="[^"]*"/i, `data-image-id="${id}"`)
      : `${atributos} data-image-id="${id}"`;
    return figure.replace(atributos, atributosComId);
  });
}

function avaliarCondicaoBloco(
  toggleId: string,
  camposEspecificos: Record<string, unknown>,
  contexto: ContextoCondicionalArma = {}
): boolean {
  if (toggleId.startsWith('b601_')) return avaliarToggleSecao(toggleId, camposEspecificos);
  const b602 = camposEspecificos?.b602 as Record<string, unknown> | undefined;
  if (!b602) return false;

  const marcadorV2 = toggleId.match(/^b602_arma_(\d+)_(funcionamento_eficiencia|coleta_padroes)_v2$/);
  if (marcadorV2) {
    const idx = Number(marcadorV2[1]) - 1;
    const armaAtual = contexto.arma && contexto.indiceArma === idx + 1
      ? contexto.arma
      : projetarB602ParaLaudo(b602).armas[idx];
    return armaAtual?.exibeBlocosPericiais === true;
  }

  const armaMatch = toggleId.match(/^b602_arma_(\d+)_(func|coleta)_toggle$/);
  if (armaMatch) {
    const idx = Number(armaMatch[1]) - 1;
    const chaveArma = `${armaMatch[2]}_toggle`;
    const armaAtual =
      contexto.arma && contexto.indiceArma === idx + 1
        ? contexto.arma
        : projetarB602ParaLaudo(b602).armas[idx];

    if (contexto.arma && contexto.indiceArma === idx + 1) {
      return contexto.arma.exibeBlocosPericiais === true || armaAtual?.[chaveArma] === 'on';
    }
    if (armaAtual?.exibeBlocosPericiais === true) return true;
    return armaAtual?.[chaveArma] === 'on';
  }

  return avaliarToggleSecao(toggleId, camposEspecificos);
}

export function processarBlocosCondicionais(
  html: string,
  camposEspecificos: Record<string, unknown>,
  contexto: ContextoCondicionalArma = {}
): string {
  const BLOCK_REGEX_INNERMOST = /<div\b([^>]*)\bdata-cond-bloco="([^"]*)"([^>]*)>((?:(?!<div\b[^>]*\bdata-cond-bloco=)[\s\S])*?)<\/div>/gi;
  const MAX_PASSES = 50;

  let resultado = html.replace(
    /(<div\b[^>]*\bdata-bloco-pericial="[^"]+"[^>]*>)\s*<h3[^>]*>[\s\S]*?<\/h3>/gi,
    '$1',
  );
  for (let passagem = 0; passagem < MAX_PASSES; passagem += 1) {
    const proximoResultado = resultado.replace(BLOCK_REGEX_INNERMOST, (match, _attrsAntes, toggleId, _attrsDepois) => {
      const toggleNormalizado = contexto.indiceArma
        ? normalizarCondicaoPorArma(toggleId, contexto.indiceArma)
        : toggleId;

      if (!avaliarCondicaoBloco(toggleNormalizado, camposEspecificos, contexto)) {
        return '';
      }

      if (toggleNormalizado === toggleId) {
        return match;
      }

      return match.replace(
        /\bdata-cond-bloco="[^"]*"/i,
        `data-cond-bloco="${toggleNormalizado}"`
      );
    });

    if (proximoResultado === resultado) {
      return resultado;
    }

    resultado = proximoResultado;
  }

  throw new Error(
    `Processamento de blocos condicionais excedeu o limite de ${MAX_PASSES} iterações`
  );
}

function avaliarCondicaoSecao(secao: SecaoTemplateRow, camposEspecificos: Record<string, unknown>): boolean {
  if (isSecaoDerivadaRep(secao, camposEspecificos) && !possuiDadosDerivados(secao, camposEspecificos)) {
    return false;
  }

  if (!secao.condicao) return true;

  try {
    const condicao = JSON.parse(secao.condicao) as { campo?: string };
    if (!condicao?.campo) return true;
    return avaliarToggleSecao(condicao.campo, camposEspecificos);
  } catch {
    return true;
  }
}

function ordenarSecoes(secoes: SecaoTemplateRow[]): SecaoTemplateRow[] {
  return [...secoes].sort((a, b) => a.ordem - b.ordem);
}

export function filtrarSecoesAtivas(
  secoes: SecaoTemplateRow[],
  camposEspecificos: Record<string, unknown>
): SecaoTemplateRow[] {
  const secoesOrdenadas = ordenarSecoes(secoes);
  const ativas = new Set(
    secoesOrdenadas
      .filter(secao => avaliarCondicaoSecao(secao, camposEspecificos)
        && (!ehRepeticaoB601(secao.repetir_para) || Boolean(expandirSecaoB601(secao, secoesOrdenadas, camposEspecificos.b601))))
      .map(secao => secao.id)
  );

  const filhosPorPai = new Map<string, SecaoTemplateRow[]>();
  for (const secao of secoesOrdenadas) {
    if (!secao.parent_id) continue;
    const filhos = filhosPorPai.get(secao.parent_id) || [];
    filhos.push(secao);
    filhosPorPai.set(secao.parent_id, ordenarSecoes(filhos));
  }

  for (const secao of secoesOrdenadas.filter(item => !item.parent_id)) {
    const filhos = filhosPorPai.get(secao.id) || [];
    const filhosAtivos = filhos.filter(filho => ativas.has(filho.id));
    const conteudoPai = processarBlocosCondicionais(secao.conteudo || '', camposEspecificos);

    if (filhosAtivos.length > 0) {
      ativas.add(secao.id);
      continue;
    }

    if (filhos.length > 0 && !temConteudoUtil(conteudoPai)) {
      ativas.delete(secao.id);
    }
  }

  return secoesOrdenadas.filter(secao => (
    ativas.has(secao.id)
    && (!secao.parent_id || ativas.has(secao.parent_id))
  ));
}

export function expandirSecoesRepetiveis(
  secoes: SecaoTemplateRow[],
  camposEspecificos: Record<string, unknown>
): Map<string, string> {
  const resultado = new Map<string, string>();

  for (const secao of secoes) {
    if (ehRepeticaoB601(secao.repetir_para)) {
      resultado.set(secao.id, expandirSecaoB601(secao, secoes, camposEspecificos.b601));
      continue;
    }
    if (secao.repetir_para !== 'armas') continue;

    const b602 = camposEspecificos?.b602 as Record<string, unknown> | undefined;
    const armas = projetarB602ParaLaudo(b602).armas;

    if (armas.length === 0) {
      resultado.set('armas', '');
      continue;
    }

    const partes: string[] = [];
    for (let i = 0; i < armas.length; i++) {
      const idx = i + 1;
      const armaAtual = armas[i] as Record<string, unknown>;
      const tituloBase = substituirIndicePlaceholders(secao.repetir_titulo || secao.nome, idx);
      const conteudo = processarBlocosCondicionais(
        substituirIndicePlaceholders(secao.conteudo || '', idx),
        camposEspecificos,
        { indiceArma: idx, arma: armaAtual }
      );
      const conteudoComFigurasIdentificadas = identificarFigurasDummy(conteudo, secao.id, idx);

      partes.push(
        criarHeading({
          tag: 'h4',
          tituloBase,
          tituloVisivel: removerPrefixoNumerico(tituloBase),
          incluirTituloBase: false,
          atributosExtras: [
            ['data-repeat-item', 'arma'],
            ['data-arma-indice', String(idx)],
            ['data-arma-chave', String(armaAtual.chaveOrigem || `legado-${idx}`)],
          ],
        })
      );

      if (temConteudoUtil(conteudoComFigurasIdentificadas) || /<figure\b/i.test(conteudoComFigurasIdentificadas)) {
        const conteudoComChave = conteudoComFigurasIdentificadas.replace(
          /(<div\b[^>]*\bdata-bloco-pericial="[^"]+"[^>]*)>/gi,
          (_match, atributos: string) => {
            const comChave = /\bdata-arma-chave=/i.test(atributos)
              ? atributos
              : `${atributos} data-arma-chave="${escaparHtml(String(armaAtual.chaveOrigem || `legado-${idx}`))}"`;
            return /\bdata-arma-indice=/i.test(comChave)
              ? `${comChave}>`
              : `${comChave} data-arma-indice="${idx}">`;
          }
        );
        partes.push(conteudoComChave);
      }
    }

    resultado.set('armas',
      `<div data-repeat-group="armas" data-repeat-owner="${escaparHtml(secao.id)}">\n${partes.join('\n')}\n</div>`
    );
  }

  return resultado;
}

export function buildHtml(
  secoes: SecaoTemplateRow[],
  expansoes: Map<string, string>,
  camposEspecificos: Record<string, unknown>,
  vincularOrigem = false
): string {
  const secoesOrdenadas = ordenarSecoes(secoes);
  const filhosPorPai = new Map<string, SecaoTemplateRow[]>();

  for (const secao of secoesOrdenadas) {
    if (!secao.parent_id) continue;
    const filhos = filhosPorPai.get(secao.parent_id) || [];
    filhos.push(secao);
    filhosPorPai.set(secao.parent_id, ordenarSecoes(filhos));
  }

  const estrutura: Array<{ secao: SecaoTemplateRow; nivel: 2 | 3; conteudo: string }> = [];
  for (const pai of secoesOrdenadas.filter(secao => !secao.parent_id)) {
    const filhos = filhosPorPai.get(pai.id) || [];
    const conteudoPai = ehRepeticaoB601(pai.repetir_para) ? (expansoes.get(pai.id) || '') : processarBlocosCondicionais(pai.conteudo || '', camposEspecificos);
    if (filhos.length === 0 && !temConteudoUtil(conteudoPai)) continue;
    estrutura.push({ secao: pai, nivel: 2, conteudo: temConteudoUtil(conteudoPai) ? conteudoPai : '' });
    for (const filho of filhos) {
      const conteudoFilho = ehRepeticaoB601(filho.repetir_para) ? (expansoes.get(filho.id) || '') : filho.repetir_para === 'armas'
        ? (expansoes.get('armas') || '')
        : processarBlocosCondicionais(filho.conteudo || '', camposEspecificos);
      estrutura.push({
        secao: filho, nivel: 3,
        conteudo: temConteudoUtil(conteudoFilho) || /data-repeat-group=/.test(conteudoFilho) ? conteudoFilho : '',
      });
    }
  }
  const numeracoes = calcularNumeracaoSecoes(estrutura.map(({ secao, nivel }) => ({
    nivel, ocultarTitulo: secao.ocultar_titulo === 1, contarNaNumeracao: secao.contar_na_numeracao !== 0,
  })));
  return estrutura.flatMap(({ secao, nivel, conteudo }, indice) => {
    const tituloBase = removerPrefixoNumerico(secao.nome);
    const heading = criarHeading({
      tag: nivel === 2 ? 'h2' : 'h3',
      secaoId: secao.id,
      parentId: nivel === 3 ? secao.parent_id : undefined,
      nivel,
      ocultarTitulo: secao.ocultar_titulo === 1,
      contarNaNumeracao: secao.contar_na_numeracao !== 0,
      tituloBase,
      tituloVisivel: [numeracoes[indice], tituloBase].filter(Boolean).join(' '),
      derivadaRep: isSecaoDerivadaRep(secao, camposEspecificos),
      atributosExtras: nivel === 3 && secao.repetir_para ? [['data-repeat-section', secao.repetir_para]] : undefined,
    });
    return conteudo ? [heading, vincularOrigem ? vincularBlocosCondicionais(conteudo, secao.id) : conteudo] : [heading];
  }).join('\n');
}
