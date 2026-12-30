import { obterContextoWizardLaudo, calcularPecasDoLaudo } from '../../services/laudo-estrutura.service.js';
import { esquemaPersonalizacaoLaudo } from '../../../shared/configuracoes/apresentacao-laudo.js';
import { esquemaRespostasIncorporadas } from '../../../shared/types/laudo-bkp.types.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { conferirSenhaExclusao, ErroSenhaExigida, laudoExigeSenhaParaExcluir, recusarSenha } from '../../services/confirmacao-senha.service.js';
import { STATUS_LAUDO } from '../../utils/data-civil.js';
import { ipcMain } from 'electron';
import { logDebug, logError } from '../../utils/logger.js';
import { auditCicloVida, auditDelete } from '../../services/audit-log.service.js';
import { laudoService } from '../../services/laudo.service.js';
import { repService } from '../../services/rep.service.js';
import { croquiLaudoService } from '../../services/croqui-laudo.service.js';
import { googleDriveService } from '../../services/google-drive.service.js';
import { conversaIaService, descartarConversaSemFalhar } from '../../services/conversa-ia.service.js';
import { withTransaction } from '../../database/sqlite.js';
import { concluirImagensLaudo, prepararConclusaoImagensLaudo, descartarPreparacaoImagens, descartarArquivosConcluidos } from '../../services/imagem-laudo.service.js';
import {
  exportarLaudo,
  verificarLibreOffice,
  type ExportarParams,
} from '../../services/exportacao.service.js';

type RespostasWizard = Record<string, string | string[]>;

type GerarWizardParams = {
  laudo_id: string;
  wizard_id: string;
  template_id: string | null;
  respostas: RespostasWizard;
  pecas_selecionadas?: string[];
};

/**
 * Registra handlers IPC para operações de Laudo
 */
export const registerLaudoHandlers = (): void => {
  ipcMain.handle('laudo:obterBlocoCondicionalOriginal', async (evento, laudoId: unknown, origem: unknown) => {
    try {
      authSessaoService.exigir(evento.sender.id);
      if (typeof laudoId !== 'string' || !laudoId || typeof origem !== 'string' || !origem) throw new Error('Vínculo do bloco inválido.');
      return { success: true, data: await laudoService.obterBlocoCondicionalOriginal(laudoId, origem) };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível restaurar o bloco.' };
    }
  });
  ipcMain.handle('laudo:contextoWizard', async (evento, laudoId: unknown) => {
    try {
      authSessaoService.exigir(evento.sender.id);
      if (typeof laudoId !== 'string' || !laudoId) throw new Error('Laudo inválido.');
      const laudo = await laudoService.findById(laudoId);
      if (!laudo) throw new Error('Laudo não encontrado.');
      return { success: true, data: await obterContextoWizardLaudo(laudo) };
    } catch (erro) { return { success: false, error: erro instanceof Error ? erro.message : 'Erro ao carregar wizard.' }; }
  });
  ipcMain.handle('laudo:calcularPecasWizard', async (evento, laudoId: unknown, respostas: unknown, wizardId: unknown) => {
    try {
      authSessaoService.exigir(evento.sender.id);
      if (typeof laudoId !== 'string' || !laudoId) throw new Error('Laudo inválido.');
      const laudo = await laudoService.findById(laudoId);
      if (!laudo) throw new Error('Laudo não encontrado.');
      return { success: true, data: await calcularPecasDoLaudo(laudo, esquemaRespostasIncorporadas.parse(respostas), typeof wizardId === 'string' ? wizardId : undefined) };
    } catch (erro) { return { success: false, error: erro instanceof Error ? erro.message : 'Erro ao calcular peças.' }; }
  });

  /**
   * Buscar laudo por ID
   */
  ipcMain.handle('laudo:findById', async (event, id: string) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!id) return { success: false, error: 'ID inválido' };
      const laudo = await laudoService.findById(id);
      return { success: true, data: laudo };
    } catch (error) {
      logError('Erro ao buscar laudo por ID', { id, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Buscar laudo por REP (retorna o primeiro — compatibilidade legada)
   */
  ipcMain.handle('laudo:findByRepId', async (event, repId: string) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!repId) return { success: false, error: 'ID da REP inválido' };
      const laudo = await laudoService.findByRepId(repId);
      return { success: true, data: laudo };
    } catch (error) {
      logError('Erro ao buscar laudo por REP', { repId, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Buscar todos os laudos de uma REP (template + wizard)
   */
  ipcMain.handle('laudo:findAllByRepId', async (event, repId: string) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!repId) return { success: false, error: 'ID da REP inválido' };
      const laudos = await laudoService.findAllByRepId(repId);
      return { success: true, data: laudos };
    } catch (error) {
      logError('Erro ao buscar laudos por REP', { repId, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Listar todos os laudos com dados da REP e template
   */
  ipcMain.handle('laudo:findAll', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      const laudos = await laudoService.findAllComRep();
      return { success: true, data: laudos };
    } catch (error) {
      logError('Erro ao buscar todos os laudos', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Atualizar conteúdo HTML de um laudo
   */
  ipcMain.handle('laudo:updateConteudo', async (event, laudoId: string, conteudo: string) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (!laudoId) return { success: false, error: 'ID do laudo inválido' };
      if (typeof conteudo !== 'string') return { success: false, error: 'Conteúdo inválido' };
      const laudo = await laudoService.updateConteudo(laudoId, conteudo);

      const rep = await repService.findById(laudo.rep_id);
      const repNumero = rep?.numero ?? laudo.rep_id;

      auditCicloVida(usuarioId, 'laudo', laudoId, 'atualizacao',
        `Laudo da Requisição ${repNumero} salvo (versão ${laudo?.versao ?? '?'})`,
        null,
        { versao: laudo?.versao },
      );

      return { success: true, data: laudo };
    } catch (error) {
      logError('Erro ao atualizar conteúdo do laudo', { laudoId, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Atualizar o cabeçalho e/ou o fechamento somente de um laudo
   */
  ipcMain.handle('laudo:atualizarApresentacao', async (event, laudoId: unknown, personalizacao: unknown) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (typeof laudoId !== 'string' || !laudoId) return { success: false, error: 'ID do laudo inválido' };
      const validado = esquemaPersonalizacaoLaudo.safeParse(personalizacao);
      if (!validado.success) return { success: false, error: 'Cabeçalho ou fechamento inválido' };
      const { cabecalho, fechamento } = validado.data;
      const laudo = await laudoService.atualizarApresentacao(laudoId, validado.data);

      const rep = await repService.findById(laudo.rep_id);
      const partes = cabecalho && fechamento ? 'Cabeçalho e fechamento' : cabecalho ? 'Cabeçalho' : 'Fechamento';
      auditCicloVida(usuarioId, 'laudo', laudoId, 'atualizacao',
        `Personalização do laudo da Requisição ${rep?.numero ?? laudo.rep_id}: ${partes}`,
        null,
        { versao: laudo.versao },
      );

      return { success: true, data: { id: laudo.id, apresentacao_json: laudo.apresentacao_json, updated_at: laudo.updated_at } };
    } catch (error) {
      logError('Erro ao atualizar cabeçalho e fechamento do laudo', { laudoId, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro inesperado' };
    }
  });

  /**
   * Criar laudo para uma REP existente (via botão "Criar Laudo" na tabela de REPs)
   */
  ipcMain.handle('laudo:create', async (event, data: { rep_id: string; template_id: string }) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (!data.rep_id) return { success: false, error: 'ID da REP é obrigatório' };
      if (!data.template_id) return { success: false, error: 'ID do template é obrigatório' };

      const laudo = await laudoService.criarLaudoInicial({
        rep_id: data.rep_id,
        perito_id: usuarioId,
        template_id: data.template_id,
      });

      const rep = await repService.findById(data.rep_id);
      const repNumero = rep?.numero ?? data.rep_id;

      auditCicloVida(usuarioId, 'laudo', laudo.id, 'criacao',
        `Laudo da Requisição ${repNumero} iniciado`,
        null,
        { rep_id: data.rep_id, perito_id: usuarioId, template_id: data.template_id, status: 'Em andamento', versao: 1 },
      );

      return { success: true, data: laudo };
    } catch (error) {
      logError('Erro ao criar laudo para Requisição', { rep_id: data.rep_id, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Gerar laudo wizard (preenche laudo existente com peças)
   */
  ipcMain.handle('laudo:gerarWizard', async (event, params: GerarWizardParams) => {
    try {
      authSessaoService.exigir(event.sender.id);
      const laudo = await laudoService.gerarLaudoWizard(params);
      return { success: true, data: laudo };
    } catch (error) {
      logError('Erro ao gerar laudo pelo assistente', { laudo_id: params.laudo_id, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Salvar progresso do wizard (respostas parciais)
   */
  ipcMain.handle('laudo:salvarProgressoWizard', async (event, laudoId: string, respostas: RespostasWizard) => {
    try {
      authSessaoService.exigir(event.sender.id);
      await laudoService.salvarProgressoWizard(laudoId, respostas);
      return { success: true, message: 'Progresso salvo' };
    } catch (error) {
      logError('Erro ao salvar progresso do assistente', { laudoId, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Buscar respostas salvas de um laudo wizard
   */
  ipcMain.handle('laudo:getRespostasWizard', async (event, laudoId: string) => {
    try {
      authSessaoService.exigir(event.sender.id);
      const respostas = await laudoService.getRespostasWizard(laudoId);
      return { success: true, data: respostas };
    } catch (error) {
      logError('Erro ao buscar respostas do wizard', { laudoId, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Excluir laudo e resetar status da REP para Pendente
   * @param laudoId ID do laudo
   * @param senha Senha da conta, exigida quando o laudo está concluído ou entregue
   */
  ipcMain.handle('laudo:delete', async (event, laudoId: string, senha?: unknown) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (!laudoId) return { success: false, error: 'ID do laudo inválido' };

      const laudo = await laudoService.findById(laudoId);
      if (!laudo) return { success: false, error: 'Laudo não encontrado' };

      const exigeSenha = laudoExigeSenhaParaExcluir(laudo.status);
      if (exigeSenha) {
        const recusa = await conferirSenhaExclusao(usuarioId, senha);
        if (recusa) return recusa;
      }

      const { rep_id, statusAnterior } = await withTransaction(async () => {
        const vigente = await laudoService.findById(laudoId);
        if (!vigente) throw new Error('Laudo não encontrado');
        if (!exigeSenha && laudoExigeSenhaParaExcluir(vigente.status)) throw new ErroSenhaExigida();
        const { rep_id } = await laudoService.deletar(laudoId);
        const repAtualizada = await repService.updateStatus(rep_id, 'Pendente');
        if (!repAtualizada) throw new Error('Não foi possível atualizar o status da REP vinculada');
        return { rep_id, statusAnterior: vigente.status };
      });
      // Só depois de a exclusão estar confirmada no banco; se ela falhar, as imagens permanecem.
      await laudoService.removerArquivosDosLaudos([laudoId]);
      await descartarConversaSemFalhar(() => conversaIaService.remover(laudoId));

      const rep = await repService.findById(rep_id);
      const repNumero = rep?.numero ?? rep_id;

      logDebug('Laudo excluído e REP resetada para Pendente', { laudoId, repId: rep_id, status: statusAnterior });
      auditDelete(usuarioId, 'laudos', laudoId,
        `Laudo da Requisição ${repNumero} excluído. Requisição ${repNumero} voltou a Pendente`,
        `REP ${rep_id} resetada para Pendente`);
      auditCicloVida(usuarioId, 'rep', rep_id, 'transicao_status',
        `Requisição ${repNumero} voltou a Pendente`,
        { status: statusAnterior },
        { status: 'Pendente', motivo: 'laudo_excluido' },
      );
      return { success: true, message: 'Laudo excluído. A REP voltou para o status Pendente.' };
    } catch (error) {
      if (error instanceof ErroSenhaExigida) return recusarSenha(error.message);
      logError('Erro ao excluir laudo', { laudoId, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Atualizar status do laudo (Em andamento → Concluído → Entregue)
   */
  ipcMain.handle('laudo:updateStatus', async (event, laudoId: string, novoStatus: string) => {
    let preparacao: Awaited<ReturnType<typeof prepararConclusaoImagensLaudo>> | undefined;
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (!laudoId) return { success: false, error: 'ID do laudo inválido' };
      if (!STATUS_LAUDO.includes(novoStatus as typeof STATUS_LAUDO[number])) {
        return { success: false, error: `Status inválido. Use: ${STATUS_LAUDO.join(', ')}` };
      }

      const laudoAntes = await laudoService.findById(laudoId);
      if (!laudoAntes) return { success: false, error: 'Laudo não encontrado' };

      const statusAnterior = laudoAntes.status;
      // Repetir o status não regrava datas nem auditoria.
      if (novoStatus === statusAnterior) return { success: true, data: laudoAntes };
      // Na reabertura a remoção precisa se confirmar antes, para a conversa antiga não reaparecer.
      if (novoStatus === 'Em andamento' && statusAnterior !== 'Em andamento') await conversaIaService.remover(laudoId);
      preparacao = novoStatus === 'Concluído' && statusAnterior !== 'Concluído'
        ? await prepararConclusaoImagensLaudo(laudoId) : undefined;
      const { laudo, caminhosAntigos } = await withTransaction(async () => {
        const vigente = await laudoService.findById(laudoId);
        if (!vigente || vigente.status !== statusAnterior) throw new Error('O status do laudo foi alterado. Consulte novamente.');
        const caminhosAntigos = novoStatus === 'Concluído' && statusAnterior !== 'Concluído'
          ? await concluirImagensLaudo(laudoId, preparacao) : [];
        // As cenas editáveis só são descartadas junto com a conclusão: se ela falhar, continuam disponíveis.
        if (novoStatus !== 'Em andamento') await croquiLaudoService.descartarDoLaudo(laudoId);
        const atualizado = await laudoService.updateStatus(laudoId, novoStatus);
        const repAtualizada = await repService.updateStatus(laudoAntes.rep_id, novoStatus === 'Em andamento' ? 'Em Andamento' : 'Concluído');
        if (!repAtualizada) throw new Error('Não foi possível atualizar o status da REP vinculada');
        return { laudo: atualizado, caminhosAntigos };
      });
      // Só depois de a conclusão estar gravada no banco; se ela falhar, a conversa permanece.
      if (novoStatus !== 'Em andamento') await descartarConversaSemFalhar(() => conversaIaService.remover(laudoId));
      if (novoStatus === 'Concluído' && statusAnterior !== 'Concluído') {
        try { await descartarArquivosConcluidos(laudoId, caminhosAntigos); }
        catch (error) { logError('Falha ao descartar arquivos após conclusão do laudo', { laudoId, error }); }
        void googleDriveService.enfileirarConclusao(laudo.perito_id, laudo.id).catch(error => {
          logError('Falha ao enfileirar backup automático do laudo', { laudoId, error });
        });
      }

      const rep = await repService.findById(laudoAntes.rep_id);
      const repNumero = rep?.numero ?? laudoAntes.rep_id;

      auditCicloVida(usuarioId, 'laudo', laudoId, 'transicao_status',
        `Laudo da Requisição ${repNumero}: ${statusAnterior ?? '?'} → ${novoStatus}`,
        { status: statusAnterior, data_conclusao: laudoAntes.data_conclusao, data_entrega: laudoAntes.data_entrega },
        { status: novoStatus, data_conclusao: laudo.data_conclusao, data_entrega: laudo.data_entrega },
      );

      return { success: true, data: laudo, message: `Status do laudo atualizado para "${novoStatus}"` };
    } catch (error) {
      if (preparacao) await descartarPreparacaoImagens(preparacao).catch(erroLimpeza => logError('Falha ao limpar derivados da conclusão', erroLimpeza));
      logError('Erro ao atualizar status do laudo', { laudoId, novoStatus, error });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      };
    }
  });

  /**
   * Exportar laudo (PDF, DOCX ou ODT)
   */
  ipcMain.handle('laudo:exportar', async (event, params: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!params || typeof params !== 'object') {
        return { success: false, error: 'Parâmetros inválidos' };
      }
      const entrada = params as Partial<ExportarParams>;
      if (typeof entrada.laudoId !== 'string' || !entrada.laudoId || !['pdf', 'docx', 'odt'].includes(entrada.formato || '') || typeof entrada.html !== 'string') {
        return { success: false, error: 'Parâmetros inválidos' };
      }
      const result = await exportarLaudo(entrada as ExportarParams);
      return result;
    } catch (error) {
      logError('Erro ao exportar laudo', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Sincronizar seções condicionais/repetíveis do laudo com o template e dados da REP
   */
  ipcMain.handle('laudo:sincronizarSecoes', async (event, laudoId: string) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!laudoId) return { success: false, error: 'ID do laudo inválido' };
      await laudoService.sincronizarSecoesCondicionais(laudoId);
      return { success: true, message: 'Seções sincronizadas com sucesso' };
    } catch (error) {
      logError('Erro ao sincronizar seções do laudo', { laudoId, error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  /**
   * Verificar se LibreOffice está disponível (para habilitar opção ODT)
   */
  ipcMain.handle('laudo:verificarLibreOffice', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      const disponivel = await verificarLibreOffice();
      return { success: true, data: disponivel };
    } catch {
      return { success: true, data: false };
    }
  });
};
