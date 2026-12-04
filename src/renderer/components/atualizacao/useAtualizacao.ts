import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { EstadoAtualizacaoResposta, RespostaAtualizacao } from '@shared/atualizacao/atualizacao.types';

export type AcaoInterfaceAtualizacao = 'verificar' | 'baixar' | 'adiar' | 'instalar' | 'agendar' | 'mostrar';

const comFalha = (resposta: RespostaAtualizacao): EstadoAtualizacaoResposta => ({ ...resposta.data, falha: resposta.falha ?? resposta.data.falha });

export function useAtualizacao() {
  const [atualizacao, setAtualizacao] = useState<EstadoAtualizacaoResposta | null>(null);
  const [acao, setAcao] = useState<AcaoInterfaceAtualizacao | null>(null);

  useEffect(() => {
    const api = window.ipcAPI.atualizacao;
    if (!api) return;
    const consultar = () => {
      void api.estado().then(resposta => setAtualizacao(comFalha(resposta))).catch(() => undefined);
    };
    consultar();
    // O estado chega por evento; a consulta periódica só cobre um evento perdido.
    const intervalo = window.setInterval(consultar, 30_000);
    const cancelarEstado = api.onEstado?.(setAtualizacao);
    const cancelarProgresso = api.onProgresso(progresso => {
      setAtualizacao(atual => atual ? { ...atual, progresso: progresso.percentual, progressoDetalhado: progresso } : atual);
    });
    return () => {
      window.clearInterval(intervalo);
      cancelarEstado?.();
      cancelarProgresso();
    };
  }, []);

  const executar = useCallback(async (nova: Exclude<AcaoInterfaceAtualizacao, 'mostrar'>): Promise<RespostaAtualizacao | null> => {
    const api = window.ipcAPI.atualizacao;
    if (!api) {
      toast.error('Atualizações não estão disponíveis neste ambiente.');
      return null;
    }
    setAcao(nova);
    try {
      const resposta = nova === 'verificar' ? await api.verificar()
        : nova === 'baixar' ? await api.baixar()
          : nova === 'instalar' ? await api.instalarAgora()
            : nova === 'agendar' ? await api.agendar()
              : await api.adiar();
      setAtualizacao(comFalha(resposta));
      // A instalação apresenta a própria falha na tela de etapas.
      if (!resposta.success && nova !== 'instalar') toast.error((resposta.falha ?? resposta.data.falha)?.mensagem || 'Não foi possível concluir a atualização.');
      if (resposta.success && nova === 'agendar') toast.success('Instalação agendada para a próxima inicialização.');
      return resposta;
    } catch {
      if (nova !== 'instalar') toast.error('Não foi possível concluir a atualização.');
      return null;
    } finally {
      setAcao(null);
    }
  }, []);

  const mostrarPacote = useCallback(async () => {
    const api = window.ipcAPI.atualizacao;
    if (!api) return;
    setAcao('mostrar');
    try {
      const resposta = await api.mostrarPacote();
      if (!resposta.success) toast.error('Não foi possível localizar o pacote de atualização.');
    } catch {
      toast.error('Não foi possível abrir a pasta do instalador.');
    } finally {
      setAcao(null);
    }
  }, []);

  return { atualizacao, acao, executar, mostrarPacote };
}
