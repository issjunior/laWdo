import { useCallback, useEffect, useRef, useState } from 'react';
import { DURACAO_MAXIMA_DITADO_SEGUNDOS, transcricaoIaValida } from '@shared/types/ia-ditado.types';
import type { LimiteUsoIa } from '@shared/types/ia.types';
import { decodificarAudio, gerarWav, limitarDuracao, possuiFalaAudivel } from './audio-wav';
import { iniciarGravadorVoz, type GravadorVoz } from './gravador-voz';
import { obterMensagemDitado } from './mensagens-ditado';

export type EstadoDitado = 'ocioso' | 'solicitando' | 'gravando' | 'preparando' | 'transcrevendo' | 'erro';

interface Gravacao {
  modelo: string;
  bruto?: Promise<Blob>;
  audio?: Uint8Array;
}

/** `enviar` indica que o perito pediu o envio direto, sem conferir o texto. */
export function useDitadoIa(aoTranscrever: (texto: string, enviar: boolean) => void) {
  const [estado, setEstado] = useState<EstadoDitado>('ocioso');
  const [erro, setErro] = useState<string | null>(null);
  const [limiteAtingido, setLimiteAtingido] = useState(false);
  // Muda a cada gravação ou descarte; resultados de uma sessão anterior são ignorados.
  const sessaoRef = useRef(0);
  const gravadorRef = useRef<GravadorVoz | null>(null);
  const gravacaoRef = useRef<Gravacao | null>(null);
  const operacaoRef = useRef<string | null>(null);
  const processandoRef = useRef(false);
  const enviarRef = useRef(false);
  const limiteRef = useRef<number | undefined>(undefined);
  const aoTranscreverRef = useRef(aoTranscrever);
  aoTranscreverRef.current = aoTranscrever;

  const liberar = useCallback(() => {
    sessaoRef.current += 1;
    window.clearTimeout(limiteRef.current);
    gravadorRef.current?.encerrar();
    gravadorRef.current = null;
    gravacaoRef.current = null;
    processandoRef.current = false;
    if (operacaoRef.current) void window.ipcAPI.ia.cancelar(operacaoRef.current);
    operacaoRef.current = null;
  }, []);

  useEffect(() => liberar, [liberar]);

  const cancelar = () => {
    liberar();
    setErro(null);
    setLimiteAtingido(false);
    setEstado('ocioso');
  };

  const falhar = (mensagem: string) => {
    processandoRef.current = false;
    setErro(mensagem);
    setEstado('erro');
  };

  const encerrarCaptura = () => {
    const gravador = gravadorRef.current;
    const gravacao = gravacaoRef.current;
    window.clearTimeout(limiteRef.current);
    if (!gravador || !gravacao) return;
    gravadorRef.current = null;
    gravacao.bruto = gravador.concluir();
  };

  const iniciar = async (modelo: string) => {
    liberar();
    const sessao = sessaoRef.current;
    setErro(null);
    setLimiteAtingido(false);
    setEstado('solicitando');
    try {
      const gravador = await iniciarGravadorVoz();
      if (sessao !== sessaoRef.current) {
        gravador.encerrar();
        return;
      }
      gravadorRef.current = gravador;
      gravacaoRef.current = { modelo };
      // No limite a gravação para e aguarda a escolha; nada é enviado sozinho.
      limiteRef.current = window.setTimeout(() => {
        encerrarCaptura();
        setLimiteAtingido(true);
      }, DURACAO_MAXIMA_DITADO_SEGUNDOS * 1_000);
      setEstado('gravando');
    } catch (falha: unknown) {
      if (sessao === sessaoRef.current) falhar(obterMensagemDitado(falha));
    }
  };

  const transcrever = async () => {
    const gravacao = gravacaoRef.current;
    if (!gravacao || processandoRef.current) return;
    processandoRef.current = true;
    const sessao = sessaoRef.current;
    let limite: LimiteUsoIa | undefined;
    setErro(null);
    try {
      let audio = gravacao.audio;
      if (!audio) {
        setEstado('preparando');
        const bruto = await gravacao.bruto;
        if (!bruto) throw new Error('AUDIO_INVALIDO');
        const amostras = limitarDuracao(await decodificarAudio(bruto).catch(() => { throw new Error('AUDIO_INVALIDO'); }));
        if (sessao !== sessaoRef.current) return;
        if (!possuiFalaAudivel(amostras)) {
          gravacaoRef.current = null;
          throw new Error('SEM_FALA');
        }
        audio = gravacao.audio = gerarWav(amostras);
      }
      setEstado('transcrevendo');
      const operationId = crypto.randomUUID();
      operacaoRef.current = operationId;
      const resposta = await window.ipcAPI.ia.transcreverAudio({ operationId, modelo: gravacao.modelo, audio });
      if (sessao !== sessaoRef.current) return;
      operacaoRef.current = null;
      if (!resposta.success) {
        limite = resposta.limiteRequisicoes;
        throw new Error(resposta.error || 'ERRO_INTERNO');
      }
      const dados: unknown = resposta.data;
      if (!transcricaoIaValida(dados) || dados.operationId !== operationId) throw new Error('RESPOSTA_INVALIDA');
      if (!dados.transcricao.trim()) throw new Error('RESPOSTA_VAZIA');
      gravacaoRef.current = null;
      processandoRef.current = false;
      setLimiteAtingido(false);
      setEstado('ocioso');
      aoTranscreverRef.current(dados.transcricao.trim(), enviarRef.current);
    } catch (falha: unknown) {
      if (sessao !== sessaoRef.current) return;
      operacaoRef.current = null;
      falhar(obterMensagemDitado(falha, limite));
    }
  };

  return {
    estado,
    /** Gravando ou processando: a caixa de pergunta fica somente leitura. */
    ativo: estado !== 'ocioso' && estado !== 'erro',
    erro,
    limiteAtingido,
    iniciar,
    cancelar,
    concluir: (enviar: boolean) => {
      enviarRef.current = enviar;
      encerrarCaptura();
      void transcrever();
    },
    /** Usa o modelo escolhido agora; reaproveita a gravação ou, sem ela, grava de novo. */
    tentarNovamente: (modelo: string) => {
      if (!gravacaoRef.current) {
        void iniciar(modelo);
        return;
      }
      gravacaoRef.current.modelo = modelo;
      void transcrever();
    },
    lerNivel: useCallback(() => gravadorRef.current?.lerNivel() ?? 0, []),
  };
}
