import { observarConsultaGdl } from '../../services/gdl-diagnostico.service.js';
import { obterVersaoContextoGdl } from '../../services/gdl-agendamento-eventos.service.js';
import { obterAvisosRepositorioGdl, registrarConsultaRepositorioGdl } from '../../services/gdl-repositorio.service.js';
import { identificarRepGdl, completarConsultaRepGdl, obterConsultaRepConcluida, converterConsultaRepGdl, descartarConsultaRepGdl } from '../../services/gdl-consulta-local.service.js';
import { clipboard, ipcMain, type WebContents } from 'electron';
import { EMAIL_SUPORTE_LAWDO } from '../../../shared/gdl/suporte.js';
import { randomUUID } from 'crypto';
import { logError as registrarErroOriginal, logInfo } from '../../utils/logger.js';
import { sanitizeInput } from '../../security/index.js';
import * as gdlService from '../../services/gdl.service.js';
import { obterMinhasRepsEmCache, atualizarMinhasRepsEmCache } from '../../services/gdl-minhas-reps-cache.service.js';
import { definirListagemRepsGdlHabilitada, obterListagemRepsGdlHabilitada } from '../../services/gdl-listagem-preferencia.service.js';
import { classificarFalhaListaRepsGdl, respostaFalhaGdl } from '../../services/gdl-minhas-reps-erro.service.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { converterRepGdl, listarCodigosImportacaoGdl } from '../../services/gdl-adaptadores.service.js';
import { laudoService } from '../../services/laudo.service.js';
import { repService } from '../../services/rep.service.js';
import { estagiarImagemLaudoPorBytes, listarHashesImagensLaudo, listarResumosImagensLaudo } from '../../services/imagem-laudo.service.js';
import { comContextoImagens, cancelarProcessamentoImagens } from '../../services/processador-imagens.service.js';

function logError(mensagem: string, erro?: unknown): void {
  const falha = classificarFalhaListaRepsGdl(erro);
  if (falha.condicaoEsperada) logInfo('GDL sem acesso à rede institucional.', { codigo: falha.codigo, codigoSistema: falha.codigoSistema, etapa: falha.etapa });
  else registrarErroOriginal(mensagem, erro);
}

const contextosFotos = new Map<number, Set<string>>();

function validarCpf(valor: string): boolean {
  if (!/^\d{11}$/.test(valor) || /^(\d)\1{10}$/.test(valor)) return false;
  for (let posicao = 9; posicao <= 10; posicao += 1) {
    let soma = 0;
    for (let indice = 0; indice < posicao; indice += 1) soma += Number(valor[indice]) * (posicao + 1 - indice);
    const resto = soma % 11;
    if (Number(valor[posicao]) !== (resto < 2 ? 0 : 11 - resto)) return false;
  }
  return true;
}

function registrarFotos(canal: string, executar: Parameters<typeof ipcMain.handle>[1]): void {
  ipcMain.handle(canal, (evento, ...parametros: unknown[]) => {
    const chave = `gdl:${evento.sender?.id ?? 'teste'}:${typeof parametros[0] === 'string' ? parametros[0] : ''}`;
    const remetente = evento.sender;
    if (remetente && typeof remetente.once === 'function' && !contextosFotos.has(remetente.id)) {
      contextosFotos.set(remetente.id, new Set());
      remetente.once('destroyed', () => {
        for (const contexto of contextosFotos.get(remetente.id) ?? []) cancelarProcessamentoImagens(contexto);
        contextosFotos.delete(remetente.id);
      });
    }
    if (remetente) contextosFotos.get(remetente.id)?.add(chave);
    if (canal === 'gdl:fechar-sessao-imagens-laudo') cancelarProcessamentoImagens(chave);
    return comContextoImagens(chave, () => executar(evento, ...parametros));
  });
}
import { atualizacaoRepGdlService } from '../../services/atualizacao-rep-gdl.service.js';
import type { AplicarAtualizacaoRepGdlEntrada } from '../../../shared/types/atualizacao-rep-gdl.types.js';
import { esquemaRepsMesmoCasoGdl, type RepsMesmoCasoGdl } from '../../../shared/gdl/reps-mesmo-caso.js';
import { esquemaEstadoConexaoGdl } from '../../../shared/gdl/conexao.js';
import { auditCertificadoGdl } from '../../services/audit-log.service.js';
import { conexaoGdlService } from '../../services/gdl-conexao.service.js';
import { configuracaoService } from '../../services/configuracao.service.js';
import { safeStorageService } from '../../services/safe-storage.service.js';

const remetentesConsultaGdl = new WeakSet<object>();
const remetentesConexaoGdl = new Map<number, WebContents>();
let observandoConexaoGdl = false;

function observarEstadoConexaoGdl(remetente: WebContents): void {
  if (!observandoConexaoGdl) {
    observandoConexaoGdl = true;
    conexaoGdlService.observar(estado => {
      for (const [id, janela] of remetentesConexaoGdl) {
        try {
          if (janela.isDestroyed()) { remetentesConexaoGdl.delete(id); continue; }
          authSessaoService.exigir(id);
          janela.send('gdl:estado-conexao-alterado', esquemaEstadoConexaoGdl.parse(estado));
        } catch { remetentesConexaoGdl.delete(id); }
      }
    });
  }
  if (remetentesConexaoGdl.has(remetente.id)) return;
  remetentesConexaoGdl.set(remetente.id, remetente);
  remetente.once('destroyed', () => remetentesConexaoGdl.delete(remetente.id));
}
const consultasMesmoCaso = new Map<string, Promise<RepsMesmoCasoGdl>>();
const revisoesAtualizacaoGdl = new Map<string, { remetenteId: number; usuarioId: string; identidade: string; expiraEm: number }>();

async function vincularRevisaoAtualizacaoGdl(remetenteId: number, consultaId: string, operacaoId: string): Promise<void> {
  const identidade = await gdlService.obterIdentidadeMinhasReps();
  await obterConsultaRepConcluida(remetenteId, consultaId);
  for (const [id, revisao] of revisoesAtualizacaoGdl) if (revisao.expiraEm <= Date.now() || revisao.remetenteId === remetenteId) revisoesAtualizacaoGdl.delete(id);
  revisoesAtualizacaoGdl.set(operacaoId, { remetenteId, usuarioId: authSessaoService.exigir(remetenteId), identidade, expiraEm: Date.now() + 10 * 60 * 1000 });
}

function vigiarConsultaGdl(remetente: WebContents): void {
  if (remetentesConsultaGdl.has(remetente)) return;
  remetentesConsultaGdl.add(remetente);
  const id = remetente.id;
  remetente.once('destroyed', () => {
    descartarConsultaRepGdl(id);
    for (const [operacaoId, revisao] of revisoesAtualizacaoGdl) if (revisao.remetenteId === id) revisoesAtualizacaoGdl.delete(operacaoId);
  });
}

function extrairNumeroEAnoDaRep(numero: string): { numero: string; ano: string } | null {
  const correspondencia = numero.trim().match(/^([\d.\s]+)\s*[/\\-]\s*(\d{4})$/);
  if (!correspondencia) return null;
  const numeroNormalizado = correspondencia[1].replace(/\D/g, '');
  return numeroNormalizado ? { numero: numeroNormalizado, ano: correspondencia[2] } : null;
}

async function resolverRepDoLaudo(laudoId: unknown): Promise<{ numero: string; ano: string; repId: string; numeroOriginal: string }> {
  if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido.');
  const laudo = await laudoService.findById(laudoId);
  if (!laudo) throw new Error('Laudo não encontrado.');
  const rep = await repService.findById(laudo.rep_id);
  if (!rep) throw new Error('REP associada ao laudo não encontrada.');
  const identificacao = extrairNumeroEAnoDaRep(rep.numero);
  if (!identificacao) throw new Error('O número da REP deve estar no formato número/ano para consultar imagens no GDL.');
  return { ...identificacao, repId: laudo.rep_id, numeroOriginal: rep.numero };
}

export const registerGdlHandlers = (): void => {
  ipcMain.handle('gdl:obter-estado-credenciais', async (event, ambiente: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (ambiente !== 'producao' && ambiente !== 'homologacao') throw new Error('Ambiente GDL inválido.');
      const estado = await configuracaoService.obterEstadoCredenciaisGdl(ambiente);
      return {
        success: true,
        data: {
          configuradas: estado.configuradas === true,
          cpfValido: estado.cpfValido === true,
          login: estado.login,
          cpfUsuario: estado.cpfUsuario,
          ilegiveis: estado.ilegiveis === true,
          protegida: safeStorageService.isSecurelyAvailable(),
        },
      };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível consultar o estado das credenciais.' };
    }
  });
  ipcMain.handle('gdl:salvar-credenciais', async (event, ambiente: unknown, credenciais: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (ambiente !== 'producao' && ambiente !== 'homologacao' || !credenciais || typeof credenciais !== 'object' || Array.isArray(credenciais)) throw new Error('Credenciais GDL inválidas.');
      const entrada = credenciais as Record<string, unknown>;
      if (typeof entrada.login !== 'string' || typeof entrada.senha !== 'string' || typeof entrada.cpfUsuario !== 'string') throw new Error('Credenciais GDL inválidas.');
      const login = sanitizeInput(entrada.login).trim();
      const cpfUsuario = entrada.cpfUsuario.replace(/\D/g, '');
      if (!login || !validarCpf(cpfUsuario)) throw new Error('Credenciais GDL inválidas.');
      const senha = await configuracaoService.resolverSenhaGdl(ambiente, login, entrada.senha.trim());
      if (!senha) throw new Error('Informe a senha do GDL.');
      await configuracaoService.salvarCredenciaisGdl(ambiente, { login, senha, cpfUsuario });
      return { success: true };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível salvar as credenciais.' };
    }
  });
  ipcMain.handle('gdl:excluir-credenciais', async (event, ambiente: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (ambiente !== 'producao' && ambiente !== 'homologacao') throw new Error('Ambiente GDL inválido.');
      await configuracaoService.excluirCredenciaisGdl(ambiente);
      return { success: true };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível excluir as credenciais do GDL.' };
    }
  });
  for (const canal of ['gdl:obter-estado-conexao', 'gdl:verificar-conexao']) {
    ipcMain.handle(canal, async event => {
      try {
        const usuarioId = authSessaoService.exigir(event.sender.id);
        observarEstadoConexaoGdl(event.sender);
        const estado = canal === 'gdl:verificar-conexao' ? await conexaoGdlService.verificar() : await conexaoGdlService.obterEstado();
        if (usuarioId !== authSessaoService.exigir(event.sender.id)) throw new Error('A sessão local mudou.');
        return { success: true, data: esquemaEstadoConexaoGdl.parse(estado) };
      } catch {
        return { success: false, error: 'Não foi possível verificar o estado da conexão com o GDL.' };
      }
    });
  }
  ipcMain.handle('gdl:confirmar-certificado', async (event, impressaoDigital: unknown) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      if (typeof impressaoDigital !== 'string' || !/^sha256\/[A-Za-z0-9+/]{43}=$/.test(impressaoDigital)) throw new Error('Certificado inválido.');
      gdlService.confirmarCertificadoGdl(impressaoDigital);
      auditCertificadoGdl(usuarioId, impressaoDigital);
      return { success: true };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível confirmar o certificado do GDL.' };
    }
  });
  ipcMain.handle('gdl:consultar-reps-mesmo-caso', async (event, laudoId: unknown) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      const identidade = await gdlService.obterIdentidadeMinhasReps();
      if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido.');
      const chave = JSON.stringify([event.sender.id, usuarioId, identidade, laudoId]);
      let consulta = consultasMesmoCaso.get(chave);
      if (!consulta) {
        consulta = (async () => {
          const referencia = await resolverRepDoLaudo(laudoId);
          const data = esquemaRepsMesmoCasoGdl.parse(await gdlService.consultarRepsMesmoCaso(referencia.numero, referencia.ano));
          if (data.numeroRep !== referencia.numero || data.anoRep !== referencia.ano) throw new Error('A identificação retornada pelo GDL diverge da REP do laudo.');
          const validarContexto = async () => {
            const atual = await resolverRepDoLaudo(laudoId);
            if (atual.repId !== referencia.repId || atual.numero !== referencia.numero || atual.ano !== referencia.ano) throw new Error('A REP vinculada ao laudo mudou. Consulte novamente.');
            if (event.sender.isDestroyed?.() || usuarioId !== authSessaoService.exigir(event.sender.id) || identidade !== await gdlService.obterIdentidadeMinhasReps()) {
              throw new Error('A sessão ou configuração GDL mudou. Consulte novamente.');
            }
          };
          await validarContexto();
          await repService.salvarReferenciasMesmoCaso(referencia.repId, referencia.numeroOriginal, data, validarContexto);
          return data;
        })();
        consultasMesmoCaso.set(chave, consulta);
      }
      try {
        return { success: true, data: await consulta };
      } finally {
        if (consultasMesmoCaso.get(chave) === consulta) consultasMesmoCaso.delete(chave);
      }
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível consultar as REPs do caso.');
    }
  });
  ipcMain.handle('gdl:obter-avisos-reiteracao', async event => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      const identidade = await gdlService.obterIdentidadeMinhasReps();
      const avisos = await obterAvisosRepositorioGdl(usuarioId, identidade);
      if (usuarioId !== authSessaoService.exigir(event.sender.id) || identidade !== await gdlService.obterIdentidadeMinhasReps()) {
        throw new Error('A sessão ou configuração GDL mudou.');
      }
      return { success: true, data: avisos };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível ler os avisos locais.');
    }
  });
  ipcMain.handle('gdl:copiar-email-suporte', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      await clipboard.writeText(EMAIL_SUPORTE_LAWDO);
      return { success: true, data: { email: EMAIL_SUPORTE_LAWDO } };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível copiar o e-mail de suporte.' };
    }
  });
  ipcMain.handle('gdl:obter-preferencia-listagem', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      return { success: true, data: { habilitada: await obterListagemRepsGdlHabilitada() } };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível ler a preferência da listagem.');
    }
  });

  ipcMain.handle('gdl:definir-preferencia-listagem', async (event, habilitada: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof habilitada !== 'boolean') throw new Error('Preferência de listagem inválida.');
      await definirListagemRepsGdlHabilitada(habilitada);
      return { success: true, data: { habilitada } };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível alterar a preferência da listagem.');
    }
  });

  ipcMain.handle('gdl:obter-minhas-reps-cache', async event => {
    try {
      return { success: true, data: await obterMinhasRepsEmCache(authSessaoService.exigir(event.sender.id)) };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível ler as REPs salvas.');
    }
  });

  ipcMain.handle('gdl:atualizar-minhas-reps-cache', async (event, forcar: unknown) => {
    const inicio = Date.now();
    try {
      if (typeof forcar !== 'boolean') throw new Error('Opção de atualização inválida.');
      const usuarioId = authSessaoService.exigir(event.sender.id);
      const versao = obterVersaoContextoGdl();
      const validar = async () => {
        if (usuarioId !== authSessaoService.exigir(event.sender.id) || versao !== obterVersaoContextoGdl()) {
          throw new Error('A sessão ou configuração GDL mudou.');
        }
      };
      return { success: true, data: await atualizarMinhasRepsEmCache(usuarioId, forcar, validar) };
    } catch (erro: unknown) {
      const falha = classificarFalhaListaRepsGdl(erro);
      const referencia = randomUUID();
      (falha.condicaoEsperada ? logInfo : logError)('Falha ao atualizar Minhas REPs no GDL', {
        referencia,
        codigo: falha.codigo,
        etapa: falha.etapa,
        detalhes: falha.detalhes,
        tipoErro: falha.tipoErro,
        codigoSistema: falha.codigoSistema,
        statusHttp: falha.statusHttp,
        bloqueioTemporario: falha.bloqueioTemporario,
        tentarNovamenteEmSegundos: falha.tentarNovamenteEmSegundos,
        duracaoMs: Date.now() - inicio,
        pilha: erro instanceof Error ? erro.stack?.split('\n').slice(1, 5).join('\n') : undefined,
      });
      return {
        success: false,
        error: falha.detalhes,
        falha: { condicaoEsperada: falha.condicaoEsperada, codigo: falha.codigo, detalhes: falha.detalhes, referencia, etapa: falha.etapa, codigoSistema: falha.codigoSistema, statusHttp: falha.statusHttp, bloqueioTemporario: falha.bloqueioTemporario, tentarNovamenteEmSegundos: falha.tentarNovamenteEmSegundos },
      };
    }
  });
  ipcMain.handle('gdl:preparar-atualizacao-rep', async (event, repId: unknown) => {
    try {
      vigiarConsultaGdl(event.sender);
      authSessaoService.exigir(event.sender.id);
      if (typeof repId !== 'string' || !repId.trim()) throw new Error('REP inválida.');
      const rep = await repService.findById(repId);
      if (!rep) throw new Error('REP não encontrada.');
      const numero = extrairNumeroEAnoDaRep(rep.numero);
      if (!numero) throw new Error('Número de REP inválido.');
      const identificacao = await identificarRepGdl(event.sender.id, numero.numero, numero.ano);
      if (identificacao.detalhes?.estado === 'aguardando_confirmacao') return { success: true, data: {
        operacaoId: '', repId, repNumero: rep.numero, codigoExame: identificacao.identificacao.codigoSugerido ?? '', diferencas: [], avisos: identificacao.avisos, consultaDetalhes: identificacao,
      } };
      const consulta = await obterConsultaRepConcluida(event.sender.id, identificacao.consultaId);
      const previa = await atualizacaoRepGdlService.preparar(repId, consulta.resultado, consulta.camposVaziosConfirmados);
      await vincularRevisaoAtualizacaoGdl(event.sender.id, identificacao.consultaId, previa.operacaoId);
      return { success: true, data: { ...previa, avisos: [...new Set([...previa.avisos, ...consulta.avisos])] } };
    } catch (erro: unknown) { return respostaFalhaGdl(erro, 'Falha ao preparar atualização.'); }
  });
  ipcMain.handle('gdl:completar-atualizacao-rep', async (event, repId: unknown, consultaId: unknown, abrirDetalhes: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof repId !== 'string' || typeof consultaId !== 'string' || typeof abrirDetalhes !== 'boolean') throw new Error('Decisão inválida.');
      await completarConsultaRepGdl(event.sender.id, consultaId, abrirDetalhes);
      const consulta = await obterConsultaRepConcluida(event.sender.id, consultaId);
      const rep = await repService.findById(repId);
      const numero = rep && extrairNumeroEAnoDaRep(rep.numero);
      if (!numero || numero.numero !== consulta.numero || numero.ano !== consulta.ano) throw new Error('A revisão não corresponde à REP local.');
      const previa = await atualizacaoRepGdlService.preparar(repId, consulta.resultado, consulta.camposVaziosConfirmados);
      await vincularRevisaoAtualizacaoGdl(event.sender.id, consultaId, previa.operacaoId);
      return { success: true, data: { ...previa, avisos: [...new Set([...previa.avisos, ...consulta.avisos])] } };
    } catch (erro: unknown) { return respostaFalhaGdl(erro, 'Falha ao preparar atualização.'); }
  });

  ipcMain.handle('gdl:aplicar-atualizacao-rep', async (event, entrada: unknown) => {
    try {
      if (!entrada || typeof entrada !== 'object') return { success: false, error: 'Dados de atualização inválidos.' };
      const dados = entrada as Partial<AplicarAtualizacaoRepGdlEntrada>;
      if (typeof dados.operacaoId !== 'string' || !Array.isArray(dados.diferencasSelecionadas) || typeof dados.reabrirLaudo !== 'boolean'
        || dados.diferencasSelecionadas.some(id => typeof id !== 'string')) return { success: false, error: 'Dados de atualização inválidos.' };
      const revisao = revisoesAtualizacaoGdl.get(dados.operacaoId);
      if (!revisao || revisao.remetenteId !== event.sender.id || revisao.usuarioId !== authSessaoService.exigir(event.sender.id)
        || revisao.expiraEm <= Date.now() || revisao.identidade !== await gdlService.obterIdentidadeMinhasReps()) throw new Error('A revisão expirou ou a sessão GDL mudou. Consulte novamente.');
      const resultado = await atualizacaoRepGdlService.aplicar(dados as AplicarAtualizacaoRepGdlEntrada);
      revisoesAtualizacaoGdl.delete(dados.operacaoId);
      return { success: true, data: resultado, ...('falha' in resultado ? { falha: resultado.falha } : {}) };
    } catch (error) {
      return respostaFalhaGdl(error, 'Não foi possível aplicar a atualização da REP.');
    }
  });

  ipcMain.handle('gdl:preparar-bloco-condicional', async (event, laudoId: unknown, origem: unknown, consultaConfirmada: unknown) => {
    try {
      vigiarConsultaGdl(event.sender);
      authSessaoService.exigir(event.sender.id);
      if (typeof origem !== 'string' || !origem || origem.length > 1024 || (consultaConfirmada !== null && typeof consultaConfirmada !== 'string')) throw new Error('Bloco inválido.');
      const rep = await resolverRepDoLaudo(laudoId);
      let consultaId = consultaConfirmada;
      if (consultaId === null) {
        const identificacao = await identificarRepGdl(event.sender.id, rep.numero, rep.ano);
        if (identificacao.detalhes?.estado === 'aguardando_confirmacao') return { success: true, data: { operacaoId: '', mudancas: [], avisos: identificacao.avisos, consultaDetalhes: identificacao } };
        consultaId = identificacao.consultaId;
      } else {
        await completarConsultaRepGdl(event.sender.id, consultaId, true);
      }
      const consulta = await obterConsultaRepConcluida(event.sender.id, consultaId);
      if (consulta.numero !== rep.numero || consulta.ano !== rep.ano) throw new Error('A revisão não corresponde à REP local.');
      const previa = await atualizacaoRepGdlService.prepararBloco(laudoId as string, origem, consulta.resultado);
      await vincularRevisaoAtualizacaoGdl(event.sender.id, consultaId, previa.operacaoId);
      return { success: true, data: { ...previa, avisos: [...new Set([...previa.avisos, ...consulta.avisos])] } };
    } catch (erro: unknown) { return respostaFalhaGdl(erro, 'Falha ao consultar o GDL para o bloco.'); }
  });

  ipcMain.handle('gdl:aplicar-bloco-condicional', async (event, operacaoId: unknown) => {
    try {
      if (typeof operacaoId !== 'string' || !operacaoId) throw new Error('Dados de atualização inválidos.');
      const revisao = revisoesAtualizacaoGdl.get(operacaoId);
      if (!revisao || revisao.remetenteId !== event.sender.id || revisao.usuarioId !== authSessaoService.exigir(event.sender.id)
        || revisao.expiraEm <= Date.now() || revisao.identidade !== await gdlService.obterIdentidadeMinhasReps()) throw new Error('A revisão expirou ou a sessão GDL mudou. Consulte novamente.');
      await atualizacaoRepGdlService.aplicarBloco(operacaoId);
      revisoesAtualizacaoGdl.delete(operacaoId);
      return { success: true };
    } catch (erro: unknown) { return respostaFalhaGdl(erro, 'Não foi possível atualizar a REP com os dados do bloco.'); }
  });

  ipcMain.handle('gdl:testar-conexao', async (event, ambiente: string) => {
    try {
      const resultado = await observarConsultaGdl(event.sender.id, '', '', () => gdlService.testarConexao(ambiente || 'producao'));
      return { success: true, data: resultado, ...('falha' in resultado ? { falha: resultado.falha } : {}) };
    } catch (error) {
      const amb = ambiente || 'producao';
      const ambLabel = amb === 'producao' ? 'Produção' : 'Homologação';
      logError(`Falha ao testar conexão GDL em ambiente ${ambLabel}`, error);
      return respostaFalhaGdl(error, 'Erro desconhecido ao testar conexão GDL');
    }
  });

  ipcMain.handle('gdl:obter-validacao-sessao', async (_event, ambiente?: string) => {
    try {
      return { success: true, data: gdlService.obterValidacaoSessao(ambiente) };
    } catch (error) {
      return respostaFalhaGdl(error, 'Erro desconhecido ao obter validação GDL');
    }
  });

  ipcMain.handle('gdl:limpar-validacao-sessao', async (_event, ambiente?: string) => {
    try {
      return { success: true, data: gdlService.limparValidacaoSessao(ambiente) };
    } catch (error) {
      return respostaFalhaGdl(error, 'Erro desconhecido ao limpar validação GDL');
    }
  });

  ipcMain.handle('gdl:validar-credenciais', async (event, ambiente: string, credenciais: { login: string; senha: string; cpfUsuario?: string }, numero: string, ano: string) => {
    try {
      if (!numero || typeof numero !== 'string' || !ano || typeof ano !== 'string') {
        return { success: false, error: 'Número e ano da REP são obrigatórios.' };
      }

      authSessaoService.exigir(event.sender.id);
      const ambienteValidado = ambiente || 'producao';
      if (ambienteValidado !== 'producao' && ambienteValidado !== 'homologacao') {
        return { success: false, error: 'Ambiente GDL inválido.' };
      }
      const login = sanitizeInput(credenciais?.login || '').trim();
      const senha = await configuracaoService.resolverSenhaGdl(ambienteValidado, login, credenciais?.senha || '');

      const resultado = await observarConsultaGdl(event.sender.id, sanitizeInput(numero), sanitizeInput(ano), () => gdlService.validarCredenciais(
        ambienteValidado,
        {
          login,
          senha,
          cpfUsuario: sanitizeInput(credenciais?.cpfUsuario || ''),
        },
        sanitizeInput(numero),
        sanitizeInput(ano),
      ));

      if (!resultado.sucesso) {
        return { success: false, error: resultado.erro || 'Erro ao validar credenciais do GDL', falha: resultado.falha };
      }

      return { success: true, data: resultado.dados };
    } catch (error) {
      logError(`Falha ao validar credenciais GDL com REP ${sanitizeInput(numero)}/${sanitizeInput(ano)}`, error);
      return respostaFalhaGdl(error, 'Erro desconhecido ao validar credenciais GDL');
    }
  });

  ipcMain.handle('gdl:identificar-rep', async (event, numero: unknown, ano: unknown, naturezaLista: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof numero !== 'string' || !/^\d{1,12}$/.test(numero)
        || typeof ano !== 'string' || !/^\d{4}$/.test(ano)
        || (naturezaLista !== undefined && (typeof naturezaLista !== 'string' || naturezaLista.length > 500))) {
        throw new Error('Identificação da REP inválida.');
      }
      vigiarConsultaGdl(event.sender);
      const data = await identificarRepGdl(event.sender.id, numero, ano, naturezaLista);
      return { success: true, data };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível identificar o exame.');
    }
  });

  ipcMain.handle('gdl:completar-consulta-rep', async (event, consultaId: unknown, abrirDetalhes: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof consultaId !== 'string' || typeof abrirDetalhes !== 'boolean') throw new Error('Decisão de consulta inválida.');
      return { success: true, data: await completarConsultaRepGdl(event.sender.id, consultaId, abrirDetalhes) };
    } catch (erro: unknown) { return respostaFalhaGdl(erro, 'Falha ao consultar detalhes.'); }
  });
  ipcMain.handle('gdl:descartar-consulta-rep', async event => {
    authSessaoService.exigir(event.sender.id);
    descartarConsultaRepGdl(event.sender.id);
    return { success: true };
  });

  ipcMain.handle('gdl:converter-consulta-rep', async (event, consultaId: unknown, tipoExameId: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof consultaId !== 'string' || typeof tipoExameId !== 'string' || !tipoExameId.trim()) {
        throw new Error('Escolha do tipo de exame inválida.');
      }
      return { success: true, data: await converterConsultaRepGdl(event.sender.id, consultaId, tipoExameId) };
    } catch (erro: unknown) {
      return respostaFalhaGdl(erro, 'Não foi possível converter os dados.');
    }
  });

  ipcMain.handle('gdl:consultar-rep', async (event, numero: string, ano: string) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id);
      const identidade = await gdlService.obterIdentidadeMinhasReps();
      if (!numero || typeof numero !== 'string' || !ano || typeof ano !== 'string') {
        return { success: false, error: 'Número e ano da REP são obrigatórios.' };
      }

      const resultado = await observarConsultaGdl(event.sender.id, sanitizeInput(numero), sanitizeInput(ano), () => gdlService.consultarRep(sanitizeInput(numero), sanitizeInput(ano)));
      if (!resultado.sucesso || !resultado.dados) {
        return { success: false, error: resultado.erro || 'Erro ao consultar REP no GDL', falha: resultado.falha };
      }
      if (String(resultado.dados.numero) !== numero.replace(/\D/g, '').replace(/^0+/, '') || String(resultado.dados.ano) !== ano.trim()) {
        throw new Error('A API retornou uma REP diferente da consultada.');
      }
      const validarContexto = async () => {
        if (usuarioId !== authSessaoService.exigir(event.sender.id) || identidade !== await gdlService.obterIdentidadeMinhasReps()) {
          throw new Error('A sessão ou configuração GDL mudou.');
        }
      };
      await validarContexto();
      try {
        await registrarConsultaRepositorioGdl(usuarioId, identidade, resultado.dados.codRep, String(resultado.dados.numero), String(resultado.dados.ano), {
          fonte: 'api', natureza: resultado.naturezaExame ?? null, status: resultado.statusRep ?? null, dados: resultado.dados,
        }, validarContexto);
      } catch {
        logError('Não foi possível persistir a observação local da consulta GDL.');
      }
      await validarContexto();
      const naturezaExameGdl = resultado.naturezaExame?.trim() || '';
      const codigoExame = gdlService.extrairCodigoNaturezaExame(naturezaExameGdl);
      if (!codigoExame) {
        return { success: false, error: resultado.erroNaturezaExame || 'O GDL não retornou uma natureza de exame identificável para esta REP.' };
      }
      if (!listarCodigosImportacaoGdl().includes(codigoExame)) {
        return {
          success: false,
          error: `O formulário para a natureza de exame ${naturezaExameGdl} ainda está em desenvolvimento no laWdo. Os dados não foram importados.`,
        };
      }

      return {
        success: true,
        data: {
          ...converterRepGdl(codigoExame, resultado.dados, {
          repsMesmoCaso: resultado.repsMesmoCaso,
          origemInicial: 'gdl',
          ultimaConsulta: {
            ambiente: resultado.ambiente ?? 'producao',
            numeroRep: sanitizeInput(numero),
            anoRep: sanitizeInput(ano),
            consultadoEm: new Date().toISOString(),
          },
          }),
          naturezaExameGdl,
        },
      };
    } catch (error) {
      logError(`Falha ao consultar REP ${sanitizeInput(numero)}/${sanitizeInput(ano)} no GDL`, error);
      return respostaFalhaGdl(error, 'Erro desconhecido ao consultar REP');
    }
  });

  registrarFotos('gdl:listar-imagens-laudo', async (event, laudoId: unknown) => {
    try {
      const { numero, ano } = await resolverRepDoLaudo(laudoId);
      if (typeof laudoId !== 'string') return { success: false, error: 'Laudo inválido.' };
      let hashesExistentes = new Set<string>();
      let avisoVerificacao: string | undefined;
      try {
        hashesExistentes = await listarHashesImagensLaudo(laudoId);
      } catch (error) {
        logError('Falha ao verificar fotos já incluídas no laudo', error);
        avisoVerificacao = 'Não foi possível verificar as fotos já incluídas. A captura ainda impedirá imagens repetidas.';
      }
      const lista = await gdlService.abrirSessaoImagensRepGdl(laudoId, numero, ano, progresso => {
        if (!event.sender.isDestroyed()) event.sender.send('gdl:progresso-imagens-laudo', { laudoId, ...progresso });
      }, hashesExistentes);
      return {
        success: true,
        data: { ...lista, avisoVerificacao: lista.avisoVerificacao || avisoVerificacao },
      };
    } catch (error) {
      return respostaFalhaGdl(error, 'Erro desconhecido ao listar imagens da REP.');
    }
  });

  registrarFotos('gdl:obter-miniaturas-imagens-laudo', async (_event, laudoId: unknown, sessaoId: unknown, idsSelecao: unknown) => {
    try {
      if (typeof laudoId !== 'string' || typeof sessaoId !== 'string' || !/^[a-z0-9-]{36}$/i.test(sessaoId)
        || !Array.isArray(idsSelecao) || idsSelecao.length > 30
        || idsSelecao.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))) {
        return { success: false, error: 'Solicitação de miniaturas inválida.' };
      }
      return { success: true, data: await gdlService.obterMiniaturasDaSessaoImagensRepGdl(laudoId, sessaoId, idsSelecao) };
    } catch (error) {
      return respostaFalhaGdl(error, 'Erro ao preparar miniaturas da REP.');
    }
  });

  registrarFotos('gdl:capturar-imagens-laudo', async (_event, laudoId: unknown, sessaoId: unknown, idsSelecao: unknown, permitirDuplicadas: unknown) => {
    try {
      if (typeof sessaoId !== 'string' || !/^[a-z0-9-]{36}$/i.test(sessaoId) || !Array.isArray(idsSelecao) || idsSelecao.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))) {
        return { success: false, error: 'Seleção de imagens inválida.' };
      }
      if (typeof laudoId !== 'string') return { success: false, error: 'Laudo inválido.' };
      if (typeof permitirDuplicadas !== 'undefined' && typeof permitirDuplicadas !== 'boolean') {
        return { success: false, error: 'Confirmação de duplicatas inválida.' };
      }
      await resolverRepDoLaudo(laudoId);
      const existentes = await listarResumosImagensLaudo(laudoId);
      const porHash = new Map(existentes.map(imagem => [imagem.sha256, imagem]));
      let proximaSequencia = existentes.reduce((maior, imagem) => Math.max(maior, imagem.sequencia), 0) + 1;
      const resultado = await gdlService.capturarImagensDaSessaoGdlParaLaudo(laudoId, sessaoId, idsSelecao, async imagem => {
        const existente = porHash.get(imagem.sha256);
        if (existente && permitirDuplicadas !== true) {
          return { idSelecao: imagem.idSelecao, nomeArquivo: imagem.nomeArquivo,
            imagemExistenteId: existente.id, localizacao: 'painel' as const };
        }
        const sequencia = proximaSequencia;
        const estagiada = await estagiarImagemLaudoPorBytes(laudoId, {
          id: randomUUID(),
          nomeArquivo: imagem.nomeArquivo,
          mimeType: imagem.mimeType,
          bytes: imagem.bytes,
          legenda: imagem.nomeArquivo.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(),
          origem: 'gdl',
          sequencia,
        });
        proximaSequencia += 1;
        return {
          idSelecao: imagem.idSelecao,
          imagemId: estagiada.id,
          nomeArquivo: estagiada.nomeArquivo,
          mimeType: imagem.mimeType,
          tamanho: estagiada.tamanho,
          sha256: estagiada.sha256,
          sequencia,
          thumbnailDataUri: estagiada.thumbnailDataUri,
        };
      }, false);
      return { success: true, data: resultado, ...('falha' in resultado ? { falha: resultado.falha } : {}) };
    } catch (error) {
      return respostaFalhaGdl(error, 'Erro desconhecido ao capturar imagens da REP.');
    }
  });

  registrarFotos('gdl:fechar-sessao-imagens-laudo', async (_event, laudoId: unknown, sessaoId: unknown) => {
    try {
      if (typeof laudoId !== 'string' || typeof sessaoId !== 'string') throw new Error('Sessão de imagens inválida.')
      gdlService.fecharSessaoImagensRepGdl(laudoId, sessaoId)
      return { success: true }
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Erro ao liberar a sessão de imagens.' }
    }
  })
};
