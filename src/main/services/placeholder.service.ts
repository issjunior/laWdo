import { CATEGORIAS_PLACEHOLDERS_EXAME, CATEGORIAS_PLACEHOLDERS_COMUNS, PLACEHOLDERS_COMUNS as PLACEHOLDERS_SISTEMA } from '../../shared/catalogos/placeholders-comuns.catalogo.js';
import { DEFINICOES_PLACEHOLDERS, ehChaveCanonica, ehChaveSistema, personalizadoIgnorado } from '../../shared/placeholders/registro.js';
import { BaseService } from './base.service.js';
import { getLogger } from '../utils/logger.js';
import { executeNonQuery, withTransaction } from '../database/sqlite.js'
const log = getLogger('placeholder');

export interface PlaceholderRow {
  id: string;
  chave: string;
  valor: string;
  descricao: string | null;
  categoria_id: string | null;
  created_at: string;
  updated_at: string;
}

type PlaceholderCreateData = Omit<PlaceholderRow, 'id' | 'created_at' | 'updated_at'>;

/** Chaves antigas renomeadas no banco, derivadas dos aliases do registro. */
const RENOMEACOES: Record<string, string> = Object.fromEntries(DEFINICOES_PLACEHOLDERS.flatMap(definicao => (
  (definicao.aliases ?? [])
    .filter(alias => /^(rep|numeracao)_/.test(alias) && alias !== 'rep_prazo')
    .map(alias => [alias, definicao.chave])
)));

const CAMPOS_ESPECIFICOS_PLACEHOLDERS: PlaceholderCreateData[] = DEFINICOES_PLACEHOLDERS
  .filter(definicao => definicao.exame)
  .map(definicao => ({
    chave: definicao.chave,
    valor: '',
    descricao: definicao.exame === 'B-602' ? `${definicao.descricao} (B-602)` : definicao.descricao,
    categoria_id: definicao.categoriaId,
  }));

class PlaceholderService extends BaseService<PlaceholderRow> {
  constructor() {
    super('placeholders', 'id');
  }

  /**
   * Linha que um pacote de laudo precisa levar: fora do sistema, ou com alias
   * e valor que o sistema não sobrepõe.
   */
  entraNoPacote({ chave, valor }: { chave: string; valor: string }): boolean {
    if (!ehChaveSistema(chave)) return true;
    return !ehChaveCanonica(chave) && !personalizadoIgnorado(chave, valor);
  }

  /** Sem o limite de findAll: os consumidores precisam do catálogo inteiro. */
  async listarTodos(): Promise<PlaceholderRow[]> {
    return this.executeCustomQuery<PlaceholderRow>('SELECT * FROM placeholders ORDER BY created_at DESC');
  }

  async delete(id: string): Promise<boolean> {
    const row = await this.findById(id);
    if (!row) return false;

    if (ehChaveCanonica(row.chave)) {
      throw new Error('Placeholders do sistema não podem ser excluídos.');
    }

    return super.delete(id);
  }

  /**
   * Migrar placeholders do sistema renomeando chaves antigas para as novas.
   * Idempotente: pode ser executado múltiplas vezes sem efeitos colaterais.
   */
  async migrateSistema(): Promise<{ migradas: number; puladas: number }> {
    let migradas = 0;
    let puladas = 0;
    try {
      await withTransaction(async () => {
      for (const [oldChave, newChave] of Object.entries(RENOMEACOES)) {
        // Verifica se a chave nova já existe (já migrado ou instalação limpa)
        const jaMigrado = await this.executeCustomQuery<{ id: string }>(
          'SELECT id FROM placeholders WHERE chave = ?', [newChave]
        );
        if (jaMigrado.length > 0) {
          puladas++;
          continue;
        }
        // Verifica se a chave antiga existe (instalação existente)
        const existeAntigo = await this.executeCustomQuery<{ id: string }>(
          'SELECT id FROM placeholders WHERE chave = ?', [oldChave]
        );
        if (existeAntigo.length > 0) {
          await this.executeCustomQuery(
            'UPDATE placeholders SET chave = ?, updated_at = ? WHERE chave = ?',
            [newChave, new Date().toISOString(), oldChave]
          );
          migradas++;
        }
      }
      });
      log.info('Migração de placeholders concluída', { migradas, puladas });
    } catch (error) {
      log.error('Erro ao migrar placeholders', error);
      throw error;
    }
    return { migradas, puladas };
  }

  /**
   * Rótulo e chave são únicos: a categoria do usuário que ocupa o do sistema é
   * renomeada, sem perder placeholders nem subcategorias.
   */
  private async liberarIdentificador(coluna: 'label' | 'chave', valor: string, idSistema: string): Promise<void> {
    const [conflito] = await this.executeCustomQuery<{ id: string }>(
      `SELECT id FROM categorias_placeholders WHERE ${coluna} = ? AND id != ?`, [valor, idSistema]
    );
    if (!conflito) return;

    const base = `${valor}${coluna === 'label' ? ' (personalizada)' : '_personalizada'}`;
    let novo = base;
    for (let n = 2; (await this.executeCustomQuery(
      `SELECT id FROM categorias_placeholders WHERE ${coluna} = ?`, [novo]
    )).length > 0; n++) novo = `${base}_${n}`;

    await executeNonQuery(
      `UPDATE categorias_placeholders SET ${coluna} = ?, updated_at = ? WHERE id = ?`,
      [novo, new Date().toISOString(), conflito.id]
    );
    log.warn('Categoria renomeada por conflito com categoria do sistema', { id: conflito.id, coluna });
  }

  /**
   * Semear placeholders do sistema (UPSERT por chave)
   */
  async seedSistema(): Promise<void> {
    try {
      await withTransaction(async () => {
      // Safety net: garantir categorias de sistema antes do seed
      const categoriasSistema = [
        ...CATEGORIAS_PLACEHOLDERS_COMUNS,
        { id: 'cat-lacres', chave: 'Lacres', label: 'Lacres', descricao: 'Lacres de entrada e saída', cor: 'emerald', icone: 'ShieldCheck', is_sistema: 1, ordem: 3 },
        { id: 'cat-personalizados', chave: 'Personalizados', label: 'Personalizados', descricao: 'Placeholders personalizados pelo usuário', cor: 'pink', icone: 'Edit', is_sistema: 0, ordem: 7 },
        { id: 'cat-sem-categoria', chave: 'sem_categoria', label: 'Sem Categoria', descricao: 'Placeholders sem categoria definida', cor: 'slate', icone: 'Puzzle', is_sistema: 1, ordem: 999 },
      ];

      for (const cat of categoriasSistema) {
        const existente = await this.executeCustomQuery<{ id: string }>(
          'SELECT id FROM categorias_placeholders WHERE id = ?', [cat.id]
        );

        // O rótulo só é gravado na inserção; no update, apenas a chave.
        if (existente.length === 0) await this.liberarIdentificador('label', cat.label, cat.id);
        await this.liberarIdentificador('chave', cat.chave, cat.id);

        if (existente.length === 0) {
          await executeNonQuery(
            'INSERT INTO categorias_placeholders (id, chave, label, descricao, cor, icone, is_sistema, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [cat.id, cat.chave, cat.label, cat.descricao, cat.cor, cat.icone, cat.is_sistema, cat.ordem]
          );
        } else {
          await executeNonQuery(
            'UPDATE categorias_placeholders SET is_sistema = ?, chave = ?, descricao = ?, cor = ?, icone = ?, ordem = ?, updated_at = ? WHERE id = ?',
            [cat.is_sistema, cat.chave, cat.descricao, cat.cor, cat.icone, cat.ordem, new Date().toISOString(), cat.id]
          );
        }
      }

      for (const examCat of CATEGORIAS_PLACEHOLDERS_EXAME) {
        await this.liberarIdentificador('label', examCat.label, examCat.id);
        await this.liberarIdentificador('chave', examCat.codigo, examCat.id);

        const existente = await this.executeCustomQuery<{ id: string }>(
          'SELECT id FROM categorias_placeholders WHERE id = ?', [examCat.id]
        );
        if (existente.length === 0) {
          await executeNonQuery(
            'INSERT INTO categorias_placeholders (id, chave, label, descricao, cor, icone, is_sistema, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [examCat.id, examCat.codigo, examCat.label, `Placeholders do exame ${examCat.codigo}`, examCat.cor, examCat.icone, examCat.is_sistema, examCat.ordem]
          );
        } else {
          await executeNonQuery(
            'UPDATE categorias_placeholders SET is_sistema = 1, chave = ?, label = ?, descricao = ?, cor = ?, icone = ?, updated_at = ? WHERE id = ?',
            [examCat.codigo, examCat.label, `Placeholders do exame ${examCat.codigo}`, examCat.cor, examCat.icone, new Date().toISOString(), examCat.id]
          );
        }
      }

      for (const p of PLACEHOLDERS_SISTEMA) {
        const existing = await this.executeCustomQuery<PlaceholderRow>(
          'SELECT id FROM placeholders WHERE chave = ?',
          [p.chave]
        );

        if (existing.length === 0) {
          await this.create(p);
        } else if (p.chave === 'observacoes_rep') {
          await executeNonQuery(
            'UPDATE placeholders SET descricao = ?, updated_at = ? WHERE chave = ?',
            [p.descricao, new Date().toISOString(), p.chave]
          );
        }
      }
      for (const p of CAMPOS_ESPECIFICOS_PLACEHOLDERS) {
        const existing = await this.executeCustomQuery<PlaceholderRow>(
          'SELECT id FROM placeholders WHERE chave = ?',
          [p.chave]
        );

        if (existing.length === 0) {
          await this.create(p);
        }
      }
      });
      log.info('Seed de placeholders do sistema concluído', { total: PLACEHOLDERS_SISTEMA.length + CAMPOS_ESPECIFICOS_PLACEHOLDERS.length });
    } catch (error) {
      log.error('Erro ao semear placeholders do sistema', error);
      throw error;
    }
  }
}

export const placeholderService = new PlaceholderService();
