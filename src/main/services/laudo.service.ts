import { obterSecoesDoLaudo, calcularPecasDoLaudo, lerEstruturaIncorporada } from './laudo-estrutura.service.js';
import { esquemaRespostasIncorporadas } from '../../shared/types/laudo-bkp.types.js';
import { capturarApresentacaoLaudo } from './apresentacao-laudo.service.js';
import { lerApresentacaoLaudo, type PersonalizacaoLaudo } from '../../shared/configuracoes/apresentacao-laudo.js';
import { obterPreviaEditorImagemLaudo } from './imagem-laudo.service.js';
import { criarRevisaoSecaoB601, preservarComplementoB601, preservarDescricaoAgrupadaB601, preservarRevisoesB601, preservarTextoPecasB601, reterDescricoesPendentesB601, revisarPecasAusentesB601, sinalizarDescricaoDesatualizadaB601 } from './b601-secoes.service.js';
import { preservarArmasB602 } from './b602-secoes.service.js';
import { calcularNumeracaoSecoes } from '../../shared/utils/numeracao-secoes.js';
import { BaseService } from './base.service.js';
import { LaudoRow } from '../types/database.js';
import type { LaudoResumoLista } from '../../shared/types/laudo.types.js';
import { getLogger } from '../utils/logger.js';
import { executeQuery, executeNonQuery, withTransaction } from '../database/sqlite.js';
import { randomUUID } from 'crypto';
import { STATUS_LAUDO } from '../utils/data-civil.js';
import { DomUtils, parseDocument } from 'htmlparser2';
import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import { templateService } from './template.service.js';
import {
  expandirSecoesRepetiveis,
  buildHtml,
  filtrarSecoesAtivas,
  processarBlocosCondicionais,
  vincularBlocosCondicionais,
} from './secao-builder.service.js';

const log = getLogger('laudo')

export function preservarBlocosCondicionaisLegados(htmlNovo: string, htmlAtual: string): string {
  const documento = parseDocument(htmlAtual);
  const semOrigem = new Set<string>();
  let secaoId = '';
  let conteudo: string[] = [];
  const conferirSecao = () => {
    if (!secaoId || conteudo.length === 0) return;
    const anterior = parseDocument(conteudo.join(''));
    const projetado = parseDocument(vincularBlocosCondicionais(conteudo.join(''), secaoId));
    const blocosAnteriores = DomUtils.findAll(no => no.name === 'div' && Boolean(no.attribs['data-cond-bloco']), anterior.children);
    const blocosProjetados = DomUtils.findAll(no => no.name === 'div' && Boolean(no.attribs['data-cond-bloco']), projetado.children);
    blocosAnteriores.forEach((bloco, indice) => {
      if (!bloco.attribs['data-cond-origem'] && blocosProjetados[indice]?.attribs['data-cond-origem']) {
        semOrigem.add(blocosProjetados[indice].attribs['data-cond-origem']);
      }
    });
  };
  for (const no of documento.children) {
    if ('attribs' in no && (no.name === 'h2' || no.name === 'h3') && no.attribs['data-secao-id']) {
      conferirSecao();
      secaoId = no.attribs['data-secao-id'];
      conteudo = [];
    } else {
      conteudo.push(DomUtils.getOuterHTML(no));
    }
  }
  conferirSecao();
  for (const origem of semOrigem) htmlNovo = htmlNovo.replaceAll(` data-cond-origem="${origem}"`, '');
  return htmlNovo;
}

export async function compactarFigurasParaEditor(laudoId: string, conteudo: string): Promise<string> {
  const padraoFigura = /<figure\b[^>]*>[\s\S]*?<\/figure>/gi
  const partes: string[] = []
  const previas = new Map<string, string>()
  let cursor = 0
  for (const correspondencia of conteudo.matchAll(padraoFigura)) {
    const figura = correspondencia[0]
    const inicio = correspondencia.index
    partes.push(conteudo.slice(cursor, inicio))
    cursor = inicio + figura.length
    if (/\bdata-dummy\s*=\s*["']true["']/i.test(figura) || /\bdata-imagem-previa\s*=\s*["']true["']/i.test(figura)) {
      partes.push(figura)
      continue
    }
    const imagemId = figura.match(/\bdata-image-id\s*=\s*["']([^"']+)["']/i)?.[1]
    const imagem = figura.match(/<img\b[^>]*>/i)?.[0]
    const origem = imagem?.match(/\bsrc\s*=\s*(["'])(data:image\/(?:jpeg|png|gif|bmp|webp);base64,[^"']+)\1/i)
    if (!imagemId || !imagem || !origem) {
      partes.push(figura)
      continue
    }
    let previa = previas.get(imagemId)
    if (!previa) {
      try {
        previa = await obterPreviaEditorImagemLaudo(laudoId, imagemId)
      } catch {
        partes.push(figura)
        continue
      }
      previas.set(imagemId, previa)
    }
    if (previa.length >= origem[2].length) {
      partes.push(figura)
      continue
    }
    const imagemCompacta = imagem.replace(origem[0], `src=${origem[1]}${previa}${origem[1]}`)
    partes.push(figura.replace(imagem, imagemCompacta).replace(/<figure\b/i, '<figure data-imagem-previa="true"'))
  }
  if (cursor === 0) return conteudo
  partes.push(conteudo.slice(cursor))
  return partes.join('')
}

interface ReferenciaFiguraPersistivel {
  imagemId: string;
  posicao: number;
}

function extrairReferenciasFigurasPersistiveis(conteudo: string): ReferenciaFiguraPersistivel[] {
  const documento = parseDocument(conteudo)
  const figuras = DomUtils.findAll(no => no.type === 'tag' && no.name === 'figure'
    && (no.attribs.class || '').split(/\s+/).includes('laudo-figure')
    && no.attribs['data-dummy'] !== 'true', documento.children)
  const referencias: ReferenciaFiguraPersistivel[] = []
  for (let indice = 0; indice < figuras.length; indice++) {
    const figura = figuras[indice]
    const imagemId = figura.attribs['data-image-id']?.trim()
    const imagem = DomUtils.findOne(no => no.type === 'tag' && no.name === 'img', figura.children)
    if (!imagemId || !imagem) {
      throw new Error(`A figura na posição ${indice + 1} possui uma referência incompleta. Revise ou substitua a imagem antes de salvar.`)
    }
    referencias.push({ imagemId, posicao: indice + 1 })
  }
  return referencias
}

export function validarReferenciasFigurasPersistiveis(conteudo: string): void {
  extrairReferenciasFigurasPersistiveis(conteudo)
}

async function validarExistenciaFigurasPersistiveis(laudoId: string, referencias: ReferenciaFiguraPersistivel[]): Promise<void> {
  if (referencias.length === 0) return
  const registros = await executeQuery<{ id: string }>(
    'SELECT id FROM imagens_laudo WHERE laudo_id = ?',
    [laudoId],
  )
  const existentes = new Set(registros.map(registro => registro.id))
  const ausente = referencias.find(referencia => !existentes.has(referencia.imagemId))
  if (ausente) {
    throw new Error(`A imagem da figura na posição ${ausente.posicao} não está mais disponível. Revise ou substitua a imagem antes de salvar.`)
  }
}

class LaudoService extends BaseService<LaudoRow> {
  constructor() {
    super('laudos', 'id');
  }

  async criarLaudoInicial(params: {
    rep_id: string;
    perito_id: string;
    template_id: string;
  }): Promise<LaudoRow> {
    try {
      const existe = await executeQuery<LaudoRow>(
        'SELECT id FROM laudos WHERE rep_id = ?',
        [params.rep_id]
      );
      if (existe.length > 0) {
        throw new Error('Já existe um laudo para esta REP');
      }

      const template = await templateService.findById(params.template_id);
      if (!template) throw new Error('Template não encontrado');
      if (template.origem === 'integrado' && !template.disponivel_novos_laudos) {
        throw new Error('O template integrado está indisponível para novos laudos. Verifique o tipo de exame associado.');
      }

      // Buscar seções do template
      const secoes = await templateService.findSecoesByTemplate(params.template_id);
      if (template.origem === 'integrado' && secoes.length === 0) {
        throw new Error('O template integrado está inconsistente e não possui seções. Nenhum laudo foi criado.');
      }

      // Buscar campos_especificos da REP
      const [rep] = await executeQuery<{ campos_especificos?: string | null }>(
        'SELECT campos_especificos FROM reps WHERE id = ?', [params.rep_id]
      );
      const especificos = rep?.campos_especificos ? JSON.parse(rep.campos_especificos) : {};

      const secoesAtivas = filtrarSecoesAtivas(secoes, especificos);
      const expansoes = expandirSecoesRepetiveis(secoesAtivas, especificos);
      const conteudo = buildHtml(secoesAtivas, expansoes, especificos, true);

      const id = randomUUID();
      const now = new Date().toISOString();

      const apresentacao = await capturarApresentacaoLaudo(params.perito_id);
      const sql = `
        INSERT INTO laudos (id, rep_id, perito_id, template_id, conteudo, status, tipo_criacao, data_inicio, versao, created_at, updated_at, apresentacao_json)
        VALUES (?, ?, ?, ?, ?, 'Em andamento', 'template', ?, 1, ?, ?, ?)
      `;

      await withTransaction(async () => {
        await executeNonQuery(sql, [
          id,
          params.rep_id,
          params.perito_id,
          params.template_id,
          conteudo || '<p>Laudo em elaboração.</p>',
          now,
          now,
          now,
          JSON.stringify(apresentacao),
        ]);
        await executeNonQuery(
          "UPDATE reps SET status = 'Em Andamento', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [params.rep_id],
        );
      });

      log.info('Laudo criado para REP', { laudoId: id, repId: params.rep_id });

      const [laudo] = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [id]);
      return laudo;
    } catch (error) {
      log.error('Erro ao criar laudo para Requisição', error);
      throw error;
    }
  }

  async findByRepId(repId: string): Promise<LaudoRow | null> {
    try {
      const rows = await executeQuery<LaudoRow>(
        'SELECT * FROM laudos WHERE rep_id = ?',
        [repId],
      );
      return rows[0] || null;
    } catch (error) {
      log.error('Erro ao buscar laudo da Requisição', error);
      throw error;
    }
  }

  async findAllByRepId(repId: string): Promise<LaudoRow[]> {
    try {
      return await executeQuery<LaudoRow>(
        'SELECT * FROM laudos WHERE rep_id = ?',
        [repId],
      );
    } catch (error) {
      log.error('Erro ao buscar laudos da Requisição', error);
      throw error;
    }
  }

  async findAllComRep(): Promise<LaudoResumoLista[]> {
    try {
      const sql = `
        SELECT
          l.id,
          l.rep_id,
          l.perito_id,
          l.template_id,
          l.status,
          l.data_inicio,
          l.data_conclusao,
          l.data_entrega,
          l.updated_at,
          l.tipo_criacao,
          l.wizard_id,
          r.numero AS rep_numero,
          r.status AS status_rep,
          r.data_requisicao,
          r.tipo_solicitacao,
          r.numero_documento,
          COALESCE(t.nome, json_extract(l.estrutura_incorporada_json, '$.template.nome')) AS template_nome,
          te.nome AS tipo_exame_nome,
          te.codigo AS tipo_exame_codigo
        FROM laudos l
        JOIN reps r ON r.id = l.rep_id
        LEFT JOIN templates t ON t.id = l.template_id
        LEFT JOIN tipos_exame te ON te.id = r.tipo_exame_id
        ORDER BY l.updated_at DESC
      `;
      return await executeQuery<LaudoResumoLista>(sql);
    } catch (error) {
      log.error('Erro ao buscar laudos com REPs', error);
      throw error;
    }
  }

  async updateConteudo(id: string, conteudo: string): Promise<LaudoRow> {
    try {
      const referencias = extrairReferenciasFigurasPersistiveis(conteudo);
      const sql = `
        UPDATE laudos
        SET conteudo = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      return await withTransaction(async () => {
        await validarExistenciaFigurasPersistiveis(id, referencias);
        const conteudoPersistido = await compactarFigurasParaEditor(id, conteudo);
        await executeNonQuery(sql, [conteudoPersistido, id]);
        const rows = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [id]);
        return rows[0];
      });
    } catch (error) {
      log.error('Erro ao salvar conteúdo do laudo', error);
      throw error;
    }
  }

  /** Troca o cabeçalho e/ou o fechamento deste laudo; o que não for enviado e os dados do perito permanecem os gravados. */
  async atualizarApresentacao(id: string, { cabecalho, fechamento }: PersonalizacaoLaudo): Promise<LaudoRow> {
    try {
      return await withTransaction(async () => {
        const [laudo] = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [id]);
        if (!laudo) throw new Error('Laudo não encontrado.');
        if (laudo.status !== 'Em andamento') throw new Error('Só é possível editar o cabeçalho e o fechamento de laudos em andamento.');
        const atual = laudo.apresentacao_json
          ? lerApresentacaoLaudo(laudo.apresentacao_json)
          : await capturarApresentacaoLaudo(laudo.perito_id);
        await executeNonQuery(
          'UPDATE laudos SET apresentacao_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [JSON.stringify({ ...atual, cabecalho: cabecalho ?? atual.cabecalho, fechamento: fechamento ?? atual.fechamento }), id],
        );
        const rows = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [id]);
        return rows[0];
      });
    } catch (error) {
      log.error('Erro ao salvar cabeçalho e fechamento do laudo', error);
      throw error;
    }
  }

  async updateStatus(id: string, status: string): Promise<LaudoRow> {
    try {
      if (!STATUS_LAUDO.includes(status as typeof STATUS_LAUDO[number])) {
        throw new Error(`Status inválido. Use: ${STATUS_LAUDO.join(', ')}`);
      }

      const now = new Date().toISOString();
      const updates: string[] = ['status = ?'];
      const params: string[] = [status];

      if (status === 'Concluído') {
        updates.push('data_conclusao = ?');
        params.push(now);
      }
      if (status === 'Entregue') {
        updates.push('data_entrega = ?');
        params.push(now);
      }

      params.push(id);
      const sql = `UPDATE laudos SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
      await executeNonQuery(sql, params);

      const rows = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [id]);
      return rows[0];
    } catch (error) {
      log.error('Erro ao atualizar status do laudo', { id, status, error });
      throw error;
    }
  }

  /** Exclui do banco os laudos da REP e devolve os ids. Os arquivos são removidos depois de confirmada a transação. */
  async deletarPorRepId(repId: string): Promise<string[]> {
    try {
      const laudos = await executeQuery<LaudoRow>('SELECT id FROM laudos WHERE rep_id = ?', [repId]);
      for (const laudo of laudos) {
        await executeNonQuery('DELETE FROM imagens_laudo WHERE laudo_id = ?', [laudo.id]);
      }
      await executeNonQuery('DELETE FROM laudos WHERE rep_id = ?', [repId]);
      return laudos.map(laudo => laudo.id);
    } catch (error) {
      log.error('Erro ao excluir laudos da Requisição', { repId, error });
      throw error;
    }
  }

  /** Exclui o laudo do banco. Os arquivos são removidos depois de confirmada a transação. */
  async deletar(laudoId: string): Promise<{ rep_id: string }> {
    try {
      const laudo = await this.findById(laudoId);
      if (!laudo) throw new Error('Laudo não encontrado');

      await executeNonQuery('DELETE FROM imagens_laudo WHERE laudo_id = ?', [laudoId]);
      await this.delete(laudoId);
      return { rep_id: laudo.rep_id };
    } catch (error) {
      log.error('Erro ao excluir laudo', { laudoId, error });
      throw error;
    }
  }

  /** Apaga as pastas de imagens de laudos já excluídos do banco. Uma falha não interrompe as demais. */
  async removerArquivosDosLaudos(laudoIds: string[]): Promise<void> {
    for (const laudoId of laudoIds) {
      try {
        await fs.promises.rm(path.join(app.getPath('userData'), 'imagens', 'laudos', laudoId), { recursive: true, force: true });
      } catch (error) {
        // A mensagem do sistema de arquivos traz o caminho completo: registrar só o código.
        const codigo = error instanceof Error && 'code' in error ? String(error.code) : 'desconhecido';
        log.warn('Não foi possível remover as imagens do laudo excluído', { laudoId, codigo });
      }
    }
  }

  // ==================== WIZARD (preenchimento do laudo existente) ====================

  /**
   * Gera conteúdo do wizard e salva no laudo EXISTENTE.
   * O status permanece "Em andamento" — o usuário pode continuar editando no TinyMCE.
   */
  async gerarLaudoWizard(params: {
    laudo_id: string;
    wizard_id: string;
    template_id: string | null;
    respostas: Record<string, string | string[]>;
    pecas_selecionadas?: string[];
  }): Promise<LaudoRow> {
    return withTransaction(async () => {
    const laudo = await this.findById(params.laudo_id);
    if (!laudo) throw new Error('Laudo não encontrado');

    // 1. Carregar seções do template
    const secoes = await obterSecoesDoLaudo(laudo);

    // 2. Calcular peças
    const pecasComSecao = await calcularPecasDoLaudo(laudo, params.respostas, params.wizard_id);

    // 3. Filtrar por selecionadas
    const pecasFiltradas = params.pecas_selecionadas
      ? pecasComSecao.filter(p => params.pecas_selecionadas!.includes(p.peca.id))
      : pecasComSecao;

    // 4. Montar HTML por seção
    const secoesHtml = secoes.map(secao => {
      const pecasDaSecao = pecasFiltradas.filter(p => p.secao_template_id === secao.id);
      const pecasHtml = pecasDaSecao.map(p => {
        const conteudo = p.peca.conteudo || '';
        return `<div data-peca-id="${p.peca.id}" data-peca-hash="${this._hashContent(conteudo)}" class="peca-wizard">${conteudo}</div>`;
      }).join('\n');
      return `<h2>${secao.nome}</h2>\n${secao.conteudo || ''}\n${pecasHtml}`;
    });

    const conteudoHtml = secoesHtml.join('\n') || '<p>Laudo gerado pelo Wizard.</p>';
    const respostasJson = JSON.stringify({
      ...params.respostas,
      _wizard_id: params.wizard_id,
      _atualizado_em: new Date().toISOString(),
    });

    const now = new Date().toISOString();

    // Reaplicação com hash detection
    const conteudoFinal = this._reaplicarBlocosPeca(laudo.conteudo, conteudoHtml);

    await executeNonQuery(
      `UPDATE laudos SET conteudo = ?, respostas_wizard = ?, wizard_id = ?, updated_at = ? WHERE id = ?`,
      [conteudoFinal, respostasJson, laudo.estrutura_incorporada_json ? null : params.wizard_id, now, laudo.id]
    );

    // Sobrescrever respostas_wizard (tabela)
    await executeNonQuery('DELETE FROM respostas_wizard WHERE laudo_id = ?', [laudo.id]);
    for (const [etapaId, valor] of Object.entries(laudo.estrutura_incorporada_json ? {} : params.respostas)) {
      const valorTexto = Array.isArray(valor) ? JSON.stringify(valor) : String(valor);
      await executeNonQuery(
        `INSERT INTO respostas_wizard (id, laudo_id, etapa_id, valor_texto, created_at) VALUES (?, ?, ?, ?, ?)`,
        [randomUUID(), laudo.id, etapaId, valorTexto, now]
      );
    }

    const [updated] = await executeQuery<LaudoRow>('SELECT * FROM laudos WHERE id = ?', [laudo.id]);
    return updated;
    });
  }

  async salvarProgressoWizard(
    laudoId: string,
    respostas: Record<string, string | string[]>
  ): Promise<void> {
    await withTransaction(async () => {
    const laudo = await this.findById(laudoId);
    if (!laudo) throw new Error('Laudo não encontrado');

    const cacheJson = JSON.stringify({
      ...respostas,
      _wizard_id: laudo.wizard_id,
      _atualizado_em: new Date().toISOString(),
    });
    await executeNonQuery(
      'UPDATE laudos SET respostas_wizard = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [cacheJson, laudoId]
    );

    await executeNonQuery('DELETE FROM respostas_wizard WHERE laudo_id = ?', [laudoId]);

    const now = new Date().toISOString();
    for (const [etapaId, valor] of Object.entries(laudo.estrutura_incorporada_json ? {} : respostas)) {
      const valorTexto = Array.isArray(valor) ? JSON.stringify(valor) : String(valor);
      await executeNonQuery(
        `INSERT INTO respostas_wizard (id, laudo_id, etapa_id, valor_texto, created_at) VALUES (?, ?, ?, ?, ?)`,
        [randomUUID(), laudoId, etapaId, valorTexto, now]
      );
    }
    });
  }

  async getRespostasWizard(laudoId: string): Promise<Record<string, string | string[]>> {
    const laudo = await this.findById(laudoId);
    if (laudo && lerEstruturaIncorporada(laudo)) {
      const bruto: unknown = JSON.parse(laudo.respostas_wizard || '{}');
      if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) throw new Error('Respostas do wizard inválidas.');
      return esquemaRespostasIncorporadas.parse(Object.fromEntries(Object.entries(bruto).filter(([chave]) => !chave.startsWith('_'))));
    }
    const rows = await executeQuery<{ etapa_id: string; valor_texto: string }>(
      'SELECT etapa_id, valor_texto FROM respostas_wizard WHERE laudo_id = ?',
      [laudoId]
    );
    const respostas: Record<string, string | string[]> = {};
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.valor_texto);
        respostas[row.etapa_id] = Array.isArray(parsed) ? parsed : row.valor_texto;
      } catch {
        respostas[row.etapa_id] = row.valor_texto;
      }
    }
    return respostas;
  }

  // ==================== SEÇÕES CONDICIONAIS ====================

  async obterBlocoCondicionalOriginal(laudoId: string, origem: string): Promise<string> {
    if (!origem || origem.length > 1024) throw new Error('Vínculo do bloco inválido.');
    const laudo = await this.findById(laudoId);
    if (!laudo) throw new Error('Laudo não encontrado.');
    const [rep] = await executeQuery<{ campos_especificos?: string | null }>(
      'SELECT campos_especificos FROM reps WHERE id = ?', [laudo.rep_id]
    );
    if (!rep) throw new Error('REP local não encontrada.');
    const dados: unknown = rep.campos_especificos ? JSON.parse(rep.campos_especificos) : {};
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('Dados da REP inválidos.');
    const bloco = await this.montarBlocoCondicional(laudo, origem, dados as Record<string, unknown>);
    if (bloco === null) throw new Error('Não foi possível identificar um único bloco no modelo atual.');
    return bloco;
  }

  /** Bloco do modelo montado com os dados informados; null quando não há um único correspondente. */
  async montarBlocoCondicional(laudo: LaudoRow, origem: string, especificos: Record<string, unknown>): Promise<string | null> {
    const secoes = filtrarSecoesAtivas(await obterSecoesDoLaudo(laudo), especificos);
    const expansoes = expandirSecoesRepetiveis(secoes, especificos);
    const base = parseDocument(buildHtml(secoes, expansoes, especificos, true));
    const blocos = DomUtils.findAll(no => no.name === 'div' && no.attribs['data-cond-origem'] === origem, base.children);
    return blocos.length === 1 ? DomUtils.getOuterHTML(blocos[0]) : null;
  }

  async sincronizarSecoesCondicionais(
    laudoId: string,
    _camposEspecificosAnteriores?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const laudo = await this.findById(laudoId);
      if (!laudo) return;

      // Buscar seções do template
      const secoes = await obterSecoesDoLaudo(laudo);

      // Buscar campos específicos da REP
      const [rep] = await executeQuery<{ campos_especificos?: string | null }>(
        'SELECT campos_especificos FROM reps WHERE id = ?', [laudo.rep_id]
      );
      const especificos = rep?.campos_especificos ? JSON.parse(rep.campos_especificos) : {};

      let secoesFiltradas = filtrarSecoesAtivas(secoes, especificos);
      const expansoes = expandirSecoesRepetiveis(secoesFiltradas, especificos);
      if (especificos.b601) secoesFiltradas = reterDescricoesPendentesB601(secoes, secoesFiltradas, expansoes, laudo.conteudo);
      const conteudoBase = buildHtml(secoesFiltradas, expansoes, especificos, true);

      const novoConteudo = preservarBlocosCondicionaisLegados(this._reconciliarComBase(laudo.conteudo, conteudoBase, especificos), laudo.conteudo);

      if (novoConteudo !== laudo.conteudo) {
        await executeNonQuery(
          'UPDATE laudos SET conteudo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [novoConteudo, laudoId]
        );
        log.info('Seções condicionais sincronizadas', { laudoId });
      }
    } catch (error) {
      log.error('Erro ao sincronizar seções condicionais', { laudoId, error });
      throw error;
    }
  }

  /**
   * Reconcilia a estrutura H2/H3 preservando edições do usuário fora das seções derivadas da REP.
   */
  private _reconciliarComBase(
    htmlAtual: string,
    htmlBase: string,
    camposEspecificos: Record<string, unknown>
  ): string {
    const blocosAtuais = this._parseBlocosEstruturais(htmlAtual);
    const blocosBase = this._parseBlocosEstruturais(htmlBase);

    const mapaAtualPorId = new Map<string, typeof blocosAtuais[number]>();
    const mapaAtualPorNome = new Map<string, typeof blocosAtuais[number]>();
    for (const bloco of blocosAtuais) {
      if (bloco.secaoId) mapaAtualPorId.set(bloco.secaoId, bloco);
      mapaAtualPorNome.set(bloco.nomeNormalizado, bloco);
    }

    const partes: string[] = [];
    const preambuloAtual = blocosAtuais.length > 0
      ? htmlAtual.slice(0, blocosAtuais[0].inicio).trim()
      : htmlAtual.trim();
    if (preambuloAtual) {
      partes.push(preambuloAtual);
    }

    const blocosReconciliados = blocosBase.map(bloco => {
      const atual = bloco.secaoId ? mapaAtualPorId.get(bloco.secaoId) : mapaAtualPorNome.get(bloco.nomeNormalizado);
      return { ...bloco, ocultarTitulo: atual?.ocultarTitulo === true, contarNaNumeracao: atual?.contarNaNumeracao !== false };
    });
    const numeracoes = calcularNumeracaoSecoes(blocosReconciliados);
    const chavesBase = new Set<string>();
    const revisoesB601 = new Map<string, string[]>();
    const secoesRevisadasB601 = new Set<string>();
    const chaveBloco = (bloco: typeof blocosAtuais[number]) => bloco.secaoId || bloco.nomeNormalizado;
    const chavesAtivas = new Set(blocosReconciliados.map(chaveBloco));
    if (camposEspecificos.b601) {
      for (const [indice, bloco] of blocosAtuais.entries()) {
        if (chavesAtivas.has(chaveBloco(bloco)) || !(bloco.repeatSection?.startsWith('b601_') || /data-cond-bloco="b601_/.test(bloco.conteudo))) continue;
        const revisao = criarRevisaoSecaoB601(chaveBloco(bloco), bloco.conteudo, htmlBase);
        secoesRevisadasB601.add(chaveBloco(bloco));
        if (!revisao) continue;
        const destino = bloco.parentId
          ? blocosReconciliados.filter(item => item.parentId === bloco.parentId || item.secaoId === bloco.parentId).at(-1)
          : blocosAtuais.slice(0, indice).reverse().find(item => chavesAtivas.has(chaveBloco(item)));
        const chave = destino ? chaveBloco(destino) : '__preambulo';
        revisoesB601.set(chave, [...(revisoesB601.get(chave) || []), revisao]);
      }
      partes.push(...(revisoesB601.get('__preambulo') || []));
    }

    for (const [indice, blocoBase] of blocosReconciliados.entries()) {
      const blocoAtual = blocoBase.secaoId
        ? mapaAtualPorId.get(blocoBase.secaoId)
        : mapaAtualPorNome.get(blocoBase.nomeNormalizado);

      const preservarAtual = blocoAtual && !blocoBase.derivadaRep;
      const tituloBase = preservarAtual
        ? this._normalizarTituloBase(blocoAtual.tituloBase)
        : blocoBase.tituloBase;
      let conteudoBaseEscolhido = blocoBase.conteudo;
      if (preservarAtual) {
        conteudoBaseEscolhido = blocoAtual.conteudo;
      } else if (blocoBase.derivadaRep) {
        if (blocoBase.conteudo.includes('data-b601-grupo=')) {
          conteudoBaseEscolhido = blocoAtual && !blocoAtual.conteudo.includes('data-b601-grupo=')
            ? blocoAtual.conteudo
            : preservarTextoPecasB601(preservarDescricaoAgrupadaB601(blocoBase.conteudo, blocoAtual?.conteudo || ''), htmlAtual, camposEspecificos.b601);
        } else if (blocoBase.conteudo.includes('data-repeat-group="b601_pecas"')) {
          conteudoBaseEscolhido = blocoAtual && !blocoAtual.conteudo.includes('data-repeat-group="b601_pecas"')
            ? blocoAtual.conteudo
            : preservarTextoPecasB601(blocoBase.conteudo, htmlAtual, camposEspecificos.b601);
        } else {
          const conteudoAtual = blocoAtual?.conteudo || '';
          conteudoBaseEscolhido = preservarArmasB602(this._preservarBlocosPericiaisB602(blocoBase.conteudo, conteudoAtual), conteudoAtual);
        }
      }
      if (camposEspecificos.b601) {
        conteudoBaseEscolhido = preservarComplementoB601(conteudoBaseEscolhido, blocoAtual?.conteudo || '');
        conteudoBaseEscolhido = preservarRevisoesB601(conteudoBaseEscolhido, blocoAtual?.conteudo || '');
      }
      const conteudo = processarBlocosCondicionais(conteudoBaseEscolhido, camposEspecificos);

      partes.push(this._montarHeadingEstrutural({
        tag: blocoBase.nivel === 2 ? 'h2' : 'h3',
        secaoId: blocoBase.secaoId,
        parentId: blocoBase.parentId,
        nivel: blocoBase.nivel,
        tituloBase,
        numeracao: numeracoes[indice],
        derivadaRep: blocoBase.derivadaRep,
        ocultarTitulo: blocoBase.ocultarTitulo,
        contarNaNumeracao: blocoBase.contarNaNumeracao,
        repeatSection: blocoBase.repeatSection,
      }));

      if (conteudo.trim()) {
        partes.push(conteudo);
      }
      partes.push(...(revisoesB601.get(chaveBloco(blocoBase)) || []));

      if (blocoBase.secaoId) {
        chavesBase.add(blocoBase.secaoId);
      } else {
        chavesBase.add(blocoBase.nomeNormalizado);
      }
    }

    for (const blocoAtual of blocosAtuais) {
      const chave = blocoAtual.secaoId || blocoAtual.nomeNormalizado;
      if (chavesBase.has(chave) || secoesRevisadasB601.has(chave)) continue;
      partes.push(`${blocoAtual.heading}\n${processarBlocosCondicionais(blocoAtual.conteudo, camposEspecificos)}`);
    }

    const reconciliado = partes.join('\n');
    return camposEspecificos.b601
      ? sinalizarDescricaoDesatualizadaB601(revisarPecasAusentesB601(reconciliado, camposEspecificos.b601), camposEspecificos.b601)
      : reconciliado;
  }

  /** Preserva texto e supressão dos blocos B-602 versionados ao recompor uma seção derivada. */
  private _preservarBlocosPericiaisB602(htmlBase: string, htmlAtual: string): string {
    const regexBloco = /<div\b([^>]*\bdata-bloco-pericial="([^"]+)"[^>]*)>([\s\S]*?)<\/div>/gi;
    const atuais = new Map<string, string>();
    const htmlAtualSemTitulos = htmlAtual.replace(
      /(<div\b[^>]*\bdata-bloco-pericial="[^"]+"[^>]*>)\s*<h3[^>]*>[\s\S]*?<\/h3>/gi,
      '$1',
    );

    for (const match of htmlAtualSemTitulos.matchAll(regexBloco)) {
      const chaveArma = match[1].match(/data-arma-chave="([^"]+)"/i)?.[1];
      const tipo = match[2];
      if (chaveArma && tipo) atuais.set(`${chaveArma}:${tipo}`, match[0]);
    }

    return htmlBase.replace(regexBloco, (match, atributos: string, tipo: string) => {
      const chaveArma = atributos.match(/data-arma-chave="([^"]+)"/i)?.[1];
      return chaveArma ? atuais.get(`${chaveArma}:${tipo}`) || match : match;
    });
  }

  private _parseBlocosEstruturais(html: string) {
    const blocos: Array<{
      heading: string;
      conteudo: string;
      inicio: number;
      fim: number;
      nivel: 2 | 3;
      secaoId?: string;
      parentId?: string | null;
      tituloBase: string;
      nomeNormalizado: string;
      derivadaRep: boolean;
      ocultarTitulo: boolean;
      contarNaNumeracao: boolean;
      repeatSection?: string;
    }> = [];

    const regexHeading = /<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>/gi;
    const headings: Array<{
      heading: string;
      tag: 'h2' | 'h3';
      attrs: string;
      texto: string;
      inicio: number;
      fimHeading: number;
    }> = [];

    let match: RegExpExecArray | null;
    while ((match = regexHeading.exec(html)) !== null) {
      const tag = match[1].toLowerCase() as 'h2' | 'h3';
      const attrs = match[2] || '';
      const isEstrutural = tag === 'h2' || /data-secao-id=/i.test(attrs) || /data-estrutura-nivel="3"/i.test(attrs);
      if (!isEstrutural) continue;

      headings.push({
        heading: match[0],
        tag,
        attrs,
        texto: match[3] || '',
        inicio: match.index,
        fimHeading: match.index + match[0].length,
      });
    }

    for (let i = 0; i < headings.length; i++) {
      const atual = headings[i];
      const proximoInicio = i + 1 < headings.length ? headings[i + 1].inicio : html.length;
      const secaoId = atual.attrs.match(/data-secao-id="([^"]+)"/i)?.[1];
      const parentId = atual.attrs.match(/data-parent-id="([^"]+)"/i)?.[1] || null;
      const tituloBaseAttr = atual.attrs.match(/data-titulo-base="([^"]+)"/i)?.[1];
      const repeatSection = atual.attrs.match(/data-repeat-section="([^"]+)"/i)?.[1];
      const tituloBase = this._normalizarTituloBase(this._decodificarHtml(tituloBaseAttr || atual.texto));
      const nomeNormalizado = tituloBase.toLowerCase();

      blocos.push({
        heading: atual.heading,
        conteudo: html.slice(atual.fimHeading, proximoInicio).trim(),
        inicio: atual.inicio,
        fim: proximoInicio,
        nivel: atual.tag === 'h2' ? 2 : 3,
        secaoId,
        parentId,
        tituloBase,
        nomeNormalizado,
        derivadaRep: /data-derivada-rep="true"/i.test(atual.attrs),
        ocultarTitulo: /data-ocultar-titulo="true"/i.test(atual.attrs),
        contarNaNumeracao: !/data-contar-na-numeracao="false"/i.test(atual.attrs),
        repeatSection,
      });
    }

    return blocos;
  }

  private _montarHeadingEstrutural(params: {
    tag: 'h2' | 'h3';
    secaoId?: string;
    parentId?: string | null;
    nivel: 2 | 3;
    tituloBase: string;
    numeracao: string;
    derivadaRep?: boolean;
    ocultarTitulo?: boolean;
    contarNaNumeracao?: boolean;
    repeatSection?: string;
  }): string {
    const tituloVisivel = [params.numeracao, params.tituloBase].filter(Boolean).join(' ');
    const atributos = [
      params.secaoId ? `data-secao-id="${this._escaparHtml(params.secaoId)}"` : '',
      params.parentId ? `data-parent-id="${this._escaparHtml(params.parentId)}"` : '',
      `data-estrutura-nivel="${params.nivel}"`,
      `data-titulo-base="${this._escaparHtml(params.tituloBase)}"`,
      params.ocultarTitulo ? 'data-ocultar-titulo="true"' : '',
      params.contarNaNumeracao === false ? 'data-contar-na-numeracao="false"' : '',
      params.derivadaRep ? 'data-derivada-rep="true"' : '',
      params.repeatSection ? `data-repeat-section="${this._escaparHtml(params.repeatSection)}"` : '',
    ].filter(Boolean).join(' ');

    return `<${params.tag}${atributos ? ` ${atributos}` : ''}>${this._escaparHtml(tituloVisivel)}</${params.tag}>`;
  }

  private _normalizarTituloBase(titulo: string): string {
    return (titulo || '')
      .replace(/<[^>]*>/g, '')
      .replace(/^\s*\d+(?:\.\d+)*\.?\s*/u, '')
      .trim();
  }

  private _decodificarHtml(texto: string): string {
    return (texto || '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, '\'');
  }

  private _escaparHtml(texto: string): string {
    return (texto || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== HELPERS ====================

  private _hashContent(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }

  private _reaplicarBlocosPeca(htmlAtual: string, novoHtml: string): string {
    if (!htmlAtual || htmlAtual.trim() === '') return novoHtml;

    const H2_REGEX = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
    const normalizeH2 = (h2: string) =>
      h2.replace(/<\/?h2[^>]*>/gi, '').replace(/^\d+\.\s*/, '').trim().toLowerCase();

    // Parse HTML into sections delimited by <h2> tags
    function parseSections(html: string) {
      const positions: { h2: string; name: string; start: number; end: number }[] = [];
      H2_REGEX.lastIndex = 0;
      let m;
      while ((m = H2_REGEX.exec(html)) !== null) {
        positions.push({ h2: m[0], name: normalizeH2(m[0]), start: m.index, end: 0 });
      }
      for (let i = 0; i < positions.length; i++) {
        positions[i].end = i + 1 < positions.length ? positions[i + 1].start : html.length;
      }
      return positions;
    }

    const novoSecoes = parseSections(novoHtml);
    const atualSecoes = parseSections(htmlAtual);

    // Build lookup: section name -> old section HTML
    const atualContent = new Map<string, string>();
    for (const s of atualSecoes) {
      atualContent.set(s.name, htmlAtual.substring(s.start, s.end));
    }

    // Fallback: no H2 sections in novoHtml — reconcile flat (preserve existing behavior)
    if (novoSecoes.length === 0) {
      return this._reconcileFlat(htmlAtual, novoHtml);
    }

    const resultParts: string[] = [];

    // Preserve content before the first H2 in the old HTML
    if (atualSecoes.length > 0 && atualSecoes[0].start > 0) {
      resultParts.push(htmlAtual.substring(0, atualSecoes[0].start));
    }

    // Walk through novoHtml sections, reconcile peças within each
    const matchedAtualNames = new Set<string>();

    for (let i = 0; i < novoSecoes.length; i++) {
      const novoSec = novoSecoes[i];
      const novoSecHtml = novoHtml.substring(novoSec.start, novoSec.end);
      const atualSecHtml = atualContent.get(novoSec.name);

      if (atualSecHtml) {
        matchedAtualNames.add(novoSec.name);
        resultParts.push(this._mergeSectionPecas(atualSecHtml, novoSecHtml));
      } else {
        resultParts.push(novoSecHtml);
      }
    }

    // Preserve sections from old HTML that are not in novoHtml (user-added sections)
    for (const s of atualSecoes) {
      if (!matchedAtualNames.has(s.name)) {
        resultParts.push(htmlAtual.substring(s.start, s.end));
      }
    }

    // Preserve content after the last H2 in the old HTML (if novoHtml has fewer sections or no sections)
    if (atualSecoes.length > 0) {
      const lastAtual = atualSecoes[atualSecoes.length - 1];
      // Check if there's trailing content after the last section and novoHtml didn't cover it
      const afterLast = htmlAtual.substring(lastAtual.end);
      if (afterLast.trim() && !matchedAtualNames.has(lastAtual.name)) {
        // Only append if the last section wasn't already merged
      }
    }

    return resultParts.join('\n') || htmlAtual;
  }

  private _reconcileFlat(htmlAtual: string, novoHtml: string): string {
    const PECA_REGEX = /<div data-peca-id="([^"]*)"[^>]*>([\s\S]*?)<\/div>/gi;
    const novosBlocos = new Map<string, string>();
    let m;
    while ((m = PECA_REGEX.exec(novoHtml)) !== null) {
      novosBlocos.set(m[1], m[0]);
    }

    let result = htmlAtual;
    PECA_REGEX.lastIndex = 0;
    while ((m = PECA_REGEX.exec(result)) !== null) {
      const pecaId = m[1];
      const blocoNovo = novosBlocos.get(pecaId);
      if (!blocoNovo) {
        result = result.replace(m[0], '');
      } else {
        const hashAtualMatch = m[0].match(/data-peca-hash="([^"]*)"/);
        const hashAtual = hashAtualMatch ? hashAtualMatch[1] : null;
        const conteudoAtual = m[0].replace(/<div[^>]*>|<\/div>/g, '').trim();
        const hashCalculado = this._hashContent(conteudoAtual);
        if (hashAtual && hashAtual !== hashCalculado) {
          novosBlocos.delete(pecaId);
        } else {
          result = result.replace(m[0], blocoNovo);
          novosBlocos.delete(pecaId);
        }
      }
    }

    for (const [pecaId, bloco] of novosBlocos) {
      if (!result.includes(`data-peca-id="${pecaId}"`)) {
        result += '\n' + bloco;
      }
    }
    return result;
  }

  private _mergeSectionPecas(atualSectionHtml: string, novoSectionHtml: string): string {
    const PECA_REGEX = /<div data-peca-id="([^"]*)"[^>]*>([\s\S]*?)<\/div>/gi;

    const novosBlocos = new Map<string, string>();
    PECA_REGEX.lastIndex = 0;
    let m;
    while ((m = PECA_REGEX.exec(novoSectionHtml)) !== null) {
      novosBlocos.set(m[1], m[0]);
    }

    let result = atualSectionHtml;

    PECA_REGEX.lastIndex = 0;
    while ((m = PECA_REGEX.exec(atualSectionHtml)) !== null) {
      const pecaId = m[1];
      const blocoNovo = novosBlocos.get(pecaId);

      if (!blocoNovo) {
        result = result.replace(m[0], '');
      } else {
        const hashAtualMatch = m[0].match(/data-peca-hash="([^"]*)"/);
        const hashAtual = hashAtualMatch ? hashAtualMatch[1] : null;
        const conteudoAtual = m[0].replace(/<div[^>]*>|<\/div>/g, '').trim();
        const hashCalculado = this._hashContent(conteudoAtual);

        if (hashAtual && hashAtual !== hashCalculado) {
          novosBlocos.delete(pecaId);
        } else {
          result = result.replace(m[0], blocoNovo);
          novosBlocos.delete(pecaId);
        }
      }
    }

    for (const [pecaId, bloco] of novosBlocos) {
      if (!result.includes(`data-peca-id="${pecaId}"`)) {
        result += '\n' + bloco;
      }
    }

    return result;
  }
}

export const laudoService = new LaudoService();
