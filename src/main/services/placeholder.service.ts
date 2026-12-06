import { ehAlias, ehChaveSistema, ehIdSistema, personalizadoIgnorado, PLACEHOLDERS_LISTADOS } from '../../shared/placeholders/registro.js';
import { BaseService } from './base.service.js';

export interface PlaceholderRow {
  id: string;
  chave: string;
  valor: string;
  descricao: string | null;
  categoria_id: string | null;
  created_at: string;
  updated_at: string;
}

/** O banco guarda só os personalizados; os de sistema vêm do registro. */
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
    return ehAlias(chave) && !personalizadoIgnorado(chave, valor);
  }

  /** Personalizados do banco e definições de sistema, sem o limite de findAll. */
  async listarTodos(): Promise<PlaceholderRow[]> {
    const personalizados = await this.executeCustomQuery<PlaceholderRow>('SELECT * FROM placeholders ORDER BY created_at DESC');
    return [...personalizados, ...PLACEHOLDERS_LISTADOS];
  }

  async delete(id: string): Promise<boolean> {
    if (ehIdSistema(id)) throw new Error('Placeholders do sistema não podem ser excluídos.');
    return super.delete(id);
  }
}

export const placeholderService = new PlaceholderService();
