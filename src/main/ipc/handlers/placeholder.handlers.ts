import { ipcMain } from 'electron';
import { logDebug, logError } from '../../utils/logger.js';
import { auditDelete } from '../../services/audit-log.service.js';
import { placeholderService } from '../../services/placeholder.service.js';
import { categoriaService } from '../../services/categoria-placeholder.service.js';
import { sanitizeInput } from '../../security/index.js';
import { validarChavePersonalizada } from '../../../shared/placeholders/registro.js';
import type { PlaceholderRow } from '../../services/placeholder.service.js';

type PlaceholderPayload = Partial<Omit<PlaceholderRow, 'id' | 'created_at' | 'updated_at'>>;

const CATEGORIA_INEXISTENTE = 'A categoria selecionada não existe mais. Atualize a página e escolha outra.';

const LIMITE_DESCRICAO = 1000;
const TEXTO_INVALIDO = 'Chave, valor e descrição precisam ser texto.';

/** Valor e descrição são texto: o escape acontece na saída, nunca na gravação. */
function textosValidos(data: PlaceholderPayload): boolean {
  return [data.chave, data.valor, data.descricao].every(campo => campo == null || typeof campo === 'string');
}

async function categoriaExiste(id: string | null | undefined): Promise<boolean> {
  return !id || Boolean(await categoriaService.findById(id));
}

export const registerPlaceholderHandlers = (): void => {
  logDebug('Registrando handlers de placeholder...');

  ipcMain.handle('placeholder:findAll', async () => {
    try {
      const rows = await placeholderService.listarTodos();
      return { success: true, data: rows };
    } catch (error) {
      logError('Erro ao buscar placeholders', error);
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:findById', async (_event, id: string) => {
    try {
      if (!id || typeof id !== 'string') return { success: false, error: 'ID inválido' };
      const row = await placeholderService.findById(id);
      if (!row) return { success: false, error: 'Placeholder não encontrado' };
      return { success: true, data: row };
    } catch (error) {
      logError('Erro ao buscar placeholder', { id, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:create', async (_event, data: PlaceholderPayload) => {
    try {
      if (!data.chave || typeof data.chave !== 'string' || !data.chave.trim()) {
        return { success: false, error: 'Chave do placeholder é obrigatória.' };
      }
      if (!textosValidos(data)) return { success: false, error: TEXTO_INVALIDO };
      const chave = data.chave.trim();
      const recusa = validarChavePersonalizada(chave);
      if (recusa) return { success: false, error: recusa };
      const createData = {
        chave,
        valor: data.valor ?? '',
        descricao: data.descricao ? data.descricao.slice(0, LIMITE_DESCRICAO) : null,
        categoria_id: data.categoria_id ? sanitizeInput(data.categoria_id) : null,
      };
      if (!await categoriaExiste(createData.categoria_id)) return { success: false, error: CATEGORIA_INEXISTENTE };
      const row = await placeholderService.create(createData);
      return { success: true, data: row, message: 'Placeholder criado com sucesso' };
    } catch (error) {
      logError('Erro ao criar placeholder', { data, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:update', async (_event, id: string, data: PlaceholderPayload) => {
    try {
      if (!id || typeof id !== 'string') return { success: false, error: 'ID inválido' };
      if (!textosValidos(data)) return { success: false, error: TEXTO_INVALIDO };
      const atual = await placeholderService.findById(id);
      if (!atual) return { success: false, error: 'Placeholder não encontrado' };
      const updateData: PlaceholderPayload = {};
      // A chave atual pode ficar como está, mesmo fora do padrão; só a renomeação é validada.
      if (data.chave !== undefined && data.chave !== atual.chave) {
        const chave = data.chave.trim();
        if (chave !== atual.chave) {
          const recusa = placeholderService.ehChaveSistema(atual.chave)
            ? 'Placeholders do sistema não podem ter a chave alterada.'
            : validarChavePersonalizada(chave);
          if (recusa) return { success: false, error: recusa };
          updateData.chave = chave;
        }
      }
      if (data.valor !== undefined) updateData.valor = data.valor ?? '';
      if (data.descricao !== undefined) updateData.descricao = data.descricao ? data.descricao.slice(0, LIMITE_DESCRICAO) : null;
      if (data.categoria_id !== undefined) updateData.categoria_id = data.categoria_id ? sanitizeInput(data.categoria_id) : null;

      if (!await categoriaExiste(updateData.categoria_id)) return { success: false, error: CATEGORIA_INEXISTENTE };
      const row = await placeholderService.update(id, updateData);
      if (!row) return { success: false, error: 'Placeholder não encontrado' };
      return { success: true, data: row, message: 'Placeholder atualizado com sucesso' };
    } catch (error) {
      logError('Erro ao atualizar placeholder', { id, data, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:delete', async (_event, id: string) => {
    try {
      if (!id || typeof id !== 'string') return { success: false, error: 'ID inválido' };
      await placeholderService.delete(id);
      auditDelete('', 'placeholders', id, `Placeholder ${id} excluído`);
      return { success: true, message: 'Placeholder excluído com sucesso' };
    } catch (error) {
      logError('Erro ao excluir placeholder', { id, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:migrateSistema', async () => {
    try {
      const result = await placeholderService.migrateSistema();
      return { success: true, data: result, message: 'Migração de placeholders concluída' };
    } catch (error) {
      logError('Erro ao migrar placeholders do sistema', error);
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('placeholder:seedSistema', async () => {
    try {
      await placeholderService.seedSistema();
      return { success: true, message: 'Placeholders do sistema semeados com sucesso' };
    } catch (error) {
      logError('Erro ao semear placeholders do sistema', error);
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  logDebug('Handlers de placeholder registrados com sucesso');
};
