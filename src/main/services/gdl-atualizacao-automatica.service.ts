import { AgendadorGdlService } from './gdl-agendador.service.js';
import { authSessaoService } from './auth-sessao.service.js';
import { obterListagemRepsGdlHabilitada } from './gdl-listagem-preferencia.service.js';
import { acessoGdlPausadoPorCertificado, credenciaisGdlExigemUsuario, obterIdentidadeMinhasReps } from './gdl.service.js';
import { atualizarMinhasRepsEmCache, obterMinhasRepsEmCache } from './gdl-minhas-reps-cache.service.js';
import { observarContextoGdl, observarListaGdl } from './gdl-agendamento-eventos.service.js';
import { classificarFalhaListaRepsGdl } from './gdl-minhas-reps-erro.service.js';
import { logError } from '../utils/logger.js';

function obterBloqueioTemporario(erro: unknown): number {
  const visitados = new Set<unknown>();
  let atual = erro;
  let atraso = 0;
  while (atual && typeof atual === 'object' && !visitados.has(atual)) {
    visitados.add(atual);
    if ('tentarNovamenteEmSegundos' in atual) {
      const segundos = atual.tentarNovamenteEmSegundos;
      if (typeof segundos === 'number' && Number.isSafeInteger(segundos) && segundos > 0) atraso = Math.max(atraso, segundos * 1000);
    }
    atual = 'cause' in atual ? atual.cause : undefined;
  }
  return atraso;
}

const agendador = new AgendadorGdlService({
  obterUsuarios: () => authSessaoService.obterUsuarios(),
  // Sem confirmação do certificado, repetir a consulta só geraria novas falhas. Confirmar notifica a mudança de contexto e reagenda.
  // Com credenciais ilegíveis ou recusadas, só uma atualização manual concluída ou novas credenciais reagendam.
  habilitada: async () => !await acessoGdlPausadoPorCertificado() && !await credenciaisGdlExigemUsuario() && await obterListagemRepsGdlHabilitada(),
  identidade: obterIdentidadeMinhasReps,
  obterCache: obterMinhasRepsEmCache,
  atualizar: (usuarioId, validar) => atualizarMinhasRepsEmCache(usuarioId, false, validar),
  registrarFalha: erro => {
    const falha = classificarFalhaListaRepsGdl(erro);
    logError('Falha na atualização automática de REPs do GDL', { codigo: falha.codigo, etapa: falha.etapa, detalhes: falha.detalhes });
    return obterBloqueioTemporario(erro);
  },
});

let removerObservadores: (() => void)[] = [];

export function iniciarAtualizacaoAutomaticaGdl(): void {
  void encerrarAtualizacaoAutomaticaGdl();
  removerObservadores = [
    observarContextoGdl(() => agendador.contextoAlterado()),
    observarListaGdl((usuarioId, identidade) => agendador.listaAlterada(usuarioId, identidade)),
  ];
  agendador.iniciar();
}

export function encerrarAtualizacaoAutomaticaGdl(): Promise<void> {
  for (const remover of removerObservadores) remover();
  removerObservadores = [];
  return agendador.encerrar();
}
