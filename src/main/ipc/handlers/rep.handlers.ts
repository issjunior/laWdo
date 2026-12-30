import { ipcMain } from 'electron';
import { randomUUID } from 'crypto';
import { logInfo, logError } from '../../utils/logger.js';
import { sanitizeInput } from '../../security/index.js';
import { auditCicloVida, auditDelete } from '../../services/audit-log.service.js';
import { repService } from '../../services/rep.service.js';
import { laudoService } from '../../services/laudo.service.js';
import { conversaIaService, descartarConversaSemFalhar } from '../../services/conversa-ia.service.js';
import type { REPRow } from '../../types/database.js';
import { ehRegistroB601, lerDadosB601 } from '../../../shared/types/b601.types.js';
import { obterPendenciaPecaB601 } from '../../../shared/catalogos/b601.catalogo.js';
import { normalizarDatasCivisRep, STATUS_REP } from '../../utils/data-civil.js';
import { withTransaction } from '../../database/sqlite.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { conferirSenhaExclusao, ErroSenhaExigida, laudoExigeSenhaParaExcluir, recusarSenha } from '../../services/confirmacao-senha.service.js';

type RepCreatePayload = Omit<REPRow, 'id' | 'created_at' | 'updated_at'> & { template_id?: string; perito_id?: string };
type RepUpdatePayload = Partial<REPRow> & { template_id?: string; perito_id?: string };
type RepSanitizada = Partial<REPRow> & { id?: string };

function validarCamposB601(json?: string | null): void {
  if (!json) return;
  let raiz: unknown;
  try { raiz = JSON.parse(json); } catch { return; }
  if (!ehRegistroB601(raiz) || !Object.hasOwn(raiz, 'b601')) return;
  const { dados } = lerDadosB601(json);
  if (!dados.semPecas && dados.pecas.length === 0) throw new Error('Adicione peças ou declare ausência de itens no B-601.');
  for (const peca of dados.pecas) {
    const pendencia = obterPendenciaPecaB601(peca);
    if (pendencia) throw new Error(pendencia);
  }
}

/**
 * Registra handlers IPC para operações de REP
 */
export const registerRepHandlers = (): void => {
  /**
   * Criar nova REP
   * template_id e perito_id são opcionais: se fornecidos, um laudo é criado automaticamente
   */
  ipcMain.handle('rep:create', async (_event, data: RepCreatePayload) => {
    try {
      validarCamposB601(data.campos_especificos);
      if (!data.numero || !data.numero.trim()) {
        return { success: false, error: 'Número da REP é obrigatório.' };
      }

      // Verificar duplicidade
      const existing = await repService.findByNumero(data.numero.trim());
      if (existing) {
        return { success: false, error: `Já existe outra REP com o número '${data.numero}'.` };
      }

      const sanitizedData: RepSanitizada = {
        id: randomUUID(),
        numero: sanitizeInput(data.numero.trim()),
        data_requisicao: data.data_requisicao,
        status: 'Pendente',
      };

      if (data.solicitante_id) sanitizedData.solicitante_id = data.solicitante_id;
      if (data.tipo_exame_id) sanitizedData.tipo_exame_id = data.tipo_exame_id;
      if (data.tipo_solicitacao) sanitizedData.tipo_solicitacao = sanitizeInput(data.tipo_solicitacao);
      if (data.numero_documento) sanitizedData.numero_documento = sanitizeInput(data.numero_documento);
      if (data.data_documento) sanitizedData.data_documento = data.data_documento;
      if (data.autoridade_solicitante) sanitizedData.autoridade_solicitante = sanitizeInput(data.autoridade_solicitante);
      if (data.data_acionamento) sanitizedData.data_acionamento = data.data_acionamento;
      if (data.data_chegada) sanitizedData.data_chegada = data.data_chegada;
      if (data.data_saida) sanitizedData.data_saida = data.data_saida;
      if (data.local_fato) sanitizedData.local_fato = sanitizeInput(data.local_fato);
      if (data.latitude != null) sanitizedData.latitude = data.latitude;
      if (data.longitude != null) sanitizedData.longitude = data.longitude;
      if (data.usuario_id) sanitizedData.usuario_id = data.usuario_id;
      if (data.observacoes) sanitizedData.observacoes = sanitizeInput(data.observacoes);
      if (data.prazo) sanitizedData.prazo = data.prazo;
      if (data.campos_especificos) sanitizedData.campos_especificos = data.campos_especificos;
      Object.assign(sanitizedData, normalizarDatasCivisRep(sanitizedData as Record<string, unknown>));

      let rep: REPRow | undefined;
      await withTransaction(async () => {
        rep = await repService.create(sanitizedData as Omit<REPRow, 'id' | 'created_at' | 'updated_at'>);
        if (data.template_id && data.perito_id && data.template_id !== 'tpl-nao-definido') {
          await laudoService.criarLaudoInicial({
            rep_id: rep.id,
            perito_id: data.perito_id,
            template_id: data.template_id,
          });
        }
      });
      if (!rep) throw new Error('Não foi possível criar a REP.');
      logInfo('REP criada', { numero: data.numero, id: rep.id });
      auditCicloVida('', 'rep', rep.id, 'criacao', `Requisição ${data.numero} registrada`, null, {
        numero: data.numero, status: 'Pendente', solicitante_id: data.solicitante_id, tipo_exame_id: data.tipo_exame_id,
      });
      if (data.template_id && data.perito_id && data.template_id !== 'tpl-nao-definido') {
        auditCicloVida('', 'laudo', rep.id, 'criacao', `Laudo da Requisição ${data.numero} iniciado automaticamente`, null,
          { rep_id: rep.id, perito_id: data.perito_id, template_id: data.template_id });
      }

      return { success: true, data: rep };
    } catch (error) {
      logError('Erro ao criar REP', { numero: data.numero, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  /**
   * Buscar todas as REPs
   */
  ipcMain.handle('rep:findAll', async () => {
    try {
      const reps = await repService.findAllOrdered();
      return { success: true, data: reps, total: reps.length };
    } catch (error) {
      logError('Erro ao buscar REPs', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  /**
   * Buscar REP por ID
   */
  ipcMain.handle('rep:findById', async (_event, id: string) => {
    try {
      if (!id) return { success: false, error: 'ID inválido' };
      const rep = await repService.findById(id);
      if (!rep) return { success: false, error: 'REP não encontrada' };
      return { success: true, data: rep };
    } catch (error) {
      logError('Erro ao buscar REP por ID', { id, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  ipcMain.handle('rep:findByNumero', async (_event, numero: string) => {
    try {
      if (!numero) return { success: false, error: 'Número inválido' };
      const rep = await repService.findByNumero(numero.trim());
      if (!rep) return { success: false, error: 'REP não encontrada' };
      return { success: true, data: rep };
    } catch (error) {
      logError('Erro ao buscar REP por número', { numero, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  /**
   * Atualizar REP
   */
  ipcMain.handle('rep:update', async (_event, id: string, data: RepUpdatePayload) => {
    let repAntes: REPRow | null = null;
    try {
      validarCamposB601(data.campos_especificos);
      if (!id) return { success: false, error: 'ID inválido' };

      const sanitizedData: Partial<Omit<REPRow, 'id' | 'created_at'>> = {};
      if (data.numero) sanitizedData.numero = sanitizeInput(data.numero);
      if (data.solicitante_id !== undefined) sanitizedData.solicitante_id = data.solicitante_id;
      if (data.tipo_exame_id !== undefined) sanitizedData.tipo_exame_id = data.tipo_exame_id;
      if (data.data_requisicao) sanitizedData.data_requisicao = data.data_requisicao;
      if (data.status) {
        if (!STATUS_REP.includes(data.status as typeof STATUS_REP[number])) throw new Error('Status inválido.');
        sanitizedData.status = data.status;
      }
      if (data.tipo_solicitacao !== undefined) sanitizedData.tipo_solicitacao = sanitizeInput(data.tipo_solicitacao);
      if (data.numero_documento !== undefined) sanitizedData.numero_documento = sanitizeInput(data.numero_documento);
      if (data.data_documento !== undefined) sanitizedData.data_documento = data.data_documento;
      if (data.autoridade_solicitante !== undefined) sanitizedData.autoridade_solicitante = sanitizeInput(data.autoridade_solicitante);
      if (data.data_acionamento !== undefined) sanitizedData.data_acionamento = data.data_acionamento;
      if (data.data_chegada !== undefined) sanitizedData.data_chegada = data.data_chegada;
      if (data.data_saida !== undefined) sanitizedData.data_saida = data.data_saida;
      if (data.local_fato !== undefined) sanitizedData.local_fato = sanitizeInput(data.local_fato);
      if (data.latitude !== undefined) sanitizedData.latitude = data.latitude;
      if (data.longitude !== undefined) sanitizedData.longitude = data.longitude;
      if (data.observacoes !== undefined) sanitizedData.observacoes = sanitizeInput(data.observacoes);
      if (data.prazo !== undefined) sanitizedData.prazo = data.prazo;
      if (data.campos_especificos !== undefined) sanitizedData.campos_especificos = data.campos_especificos;
      Object.assign(sanitizedData, normalizarDatasCivisRep(sanitizedData as Record<string, unknown>));

      repAntes = await repService.findById(id);
      const statusAnterior = repAntes?.status;
      const updated = await withTransaction(async () => {
        const repAtualizada = await repService.update(id, sanitizedData);
        if (data.template_id && data.template_id !== 'tpl-nao-definido') {
          const laudoExistente = await laudoService.findByRepId(id);
          if (!laudoExistente) {
            if (!data.perito_id) throw new Error('Perito é obrigatório para criar o laudo da REP.');
            await laudoService.criarLaudoInicial({
              rep_id: id,
              perito_id: data.perito_id,
              template_id: data.template_id,
            });
          } else if (laudoExistente.template_id !== data.template_id) {
            await laudoService.update(laudoExistente.id, { template_id: data.template_id });
          } else {
            await laudoService.sincronizarSecoesCondicionais(laudoExistente.id);
          }
        }
        return repAtualizada;
      });

      if (sanitizedData.status && sanitizedData.status !== statusAnterior) {
        auditCicloVida('', 'rep', id, 'transicao_status',
          `Requisição ${repAntes?.numero ?? id}: ${statusAnterior ?? '?'} → ${sanitizedData.status}`,
          { status: statusAnterior },
          { status: sanitizedData.status },
        );
      }

      return { success: true, data: updated };
    } catch (error) {
      logError('Erro ao atualizar REP', { id, numero: repAntes?.numero, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  /**
   * Excluir REP (remove o laudo vinculado antes para evitar erro de FK)
   * A senha da conta é exigida quando há laudo vinculado concluído ou entregue.
   */
  ipcMain.handle('rep:delete', async (event, id: string, senha?: unknown) => {
    let rep: REPRow | null = null;
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (!id) return { success: false, error: 'ID inválido' };

      rep = await repService.findById(id);

      const possuiLaudoProtegido = async () =>
        (await laudoService.findAllByRepId(id)).some(laudo => laudoExigeSenhaParaExcluir(laudo.status));
      const exigeSenha = await possuiLaudoProtegido();
      if (exigeSenha) {
        const recusa = await conferirSenhaExclusao(usuarioId, senha);
        if (recusa) return recusa;
      }

      const laudosExcluidos = await withTransaction(async () => {
        if (!exigeSenha && await possuiLaudoProtegido()) throw new ErroSenhaExigida();
        const ids = await laudoService.deletarPorRepId(id);
        await repService.delete(id);
        return ids;
      });
      // Só depois de a exclusão estar confirmada no banco; se ela falhar, as imagens permanecem.
      await laudoService.removerArquivosDosLaudos(laudosExcluidos);
      await descartarConversaSemFalhar(() => conversaIaService.limparOrfas());
      logInfo('REP excluída', { id });
      auditDelete(usuarioId, 'reps', id, `Requisição ${rep?.numero ?? id} removida`);
      return { success: true, message: 'REP excluída com sucesso!' };
    } catch (error) {
      if (error instanceof ErroSenhaExigida) return recusarSenha(error.message);
      logError('Erro ao excluir REP', { id, numero: rep?.numero, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });

  /**
   * Atualizar status da REP
   */
  ipcMain.handle('rep:updateStatus', async (_event, id: string, status: string) => {
    let repAntes: REPRow | null = null;
    try {
      if (!id) return { success: false, error: 'ID inválido' };
      if (!STATUS_REP.includes(status as typeof STATUS_REP[number])) {
        return { success: false, error: 'Status inválido' };
      }
      repAntes = await repService.findById(id);
      const statusAnterior = repAntes?.status;
      const updated = await repService.updateStatus(id, status);

      auditCicloVida('', 'rep', id, 'transicao_status',
        `Requisição ${repAntes?.numero ?? id}: ${statusAnterior ?? '?'} → ${status}`,
        statusAnterior ? { status: statusAnterior } : null,
        { status },
      );

      return { success: true, data: updated, message: `Status atualizado para "${status}"` };
    } catch (error) {
      logError('Erro ao atualizar status da REP', { id, numero: repAntes?.numero, status, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      };
    }
  });
}
