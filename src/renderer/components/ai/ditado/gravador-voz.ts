/** Dono do microfone: tudo o que é aberto aqui é liberado por `encerrar()`. */
export interface GravadorVoz {
  /** Volume instantâneo, de 0 a 1. */
  lerNivel: () => number;
  /** Para a gravação, entrega o áudio e libera o microfone. */
  concluir: () => Promise<Blob>;
  /** Libera o microfone, descartando o que não foi entregue. Pode ser chamado mais de uma vez. */
  encerrar: () => void;
}

const FORMATO_PREFERIDO = 'audio/webm;codecs=opus';

const CODIGOS_FALHA: Readonly<Record<string, string>> = {
  NotAllowedError: 'MICROFONE_NEGADO',
  SecurityError: 'MICROFONE_NEGADO',
  NotFoundError: 'MICROFONE_AUSENTE',
  OverconstrainedError: 'MICROFONE_AUSENTE',
  NotReadableError: 'MICROFONE_OCUPADO',
  AbortError: 'MICROFONE_OCUPADO',
};

function codigoFalhaMicrofone(erro: unknown): string {
  const nome = erro && typeof erro === 'object' && 'name' in erro ? String(erro.name) : '';
  return CODIGOS_FALHA[nome] ?? 'GRAVACAO_INDISPONIVEL';
}

export async function iniciarGravadorVoz(): Promise<GravadorVoz> {
  let fluxo: MediaStream;
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
  } catch (erro: unknown) {
    throw new Error(codigoFalhaMicrofone(erro));
  }

  let contexto: AudioContext | null = null;
  let gravador: MediaRecorder | null = null;
  const partes: Blob[] = [];
  const encerrar = () => {
    if (gravador && gravador.state !== 'inactive') gravador.stop();
    fluxo.getTracks().forEach(faixa => faixa.stop());
    if (contexto && contexto.state !== 'closed') void contexto.close().catch(() => undefined);
  };

  try {
    contexto = new AudioContext();
    const analisador = contexto.createAnalyser();
    analisador.fftSize = 512;
    contexto.createMediaStreamSource(fluxo).connect(analisador);
    const amostras = new Uint8Array(analisador.fftSize);

    gravador = new MediaRecorder(fluxo, MediaRecorder.isTypeSupported(FORMATO_PREFERIDO) ? { mimeType: FORMATO_PREFERIDO } : undefined);
    const ativo = gravador;
    ativo.ondataavailable = evento => { if (evento.data.size) partes.push(evento.data); };
    ativo.start(1_000);

    const montar = () => new Blob(partes, { type: ativo.mimeType });
    return {
      lerNivel: () => {
        analisador.getByteTimeDomainData(amostras);
        const soma = amostras.reduce((total, valor) => total + ((valor - 128) / 128) ** 2, 0);
        return Math.sqrt(soma / amostras.length);
      },
      concluir: () => new Promise<Blob>(resolve => {
        // Microfone desconectado encerra o gravador sozinho: o que já chegou é aproveitado.
        if (ativo.state === 'inactive') {
          encerrar();
          resolve(montar());
          return;
        }
        ativo.onstop = () => {
          encerrar();
          resolve(montar());
        };
        ativo.stop();
      }),
      encerrar,
    };
  } catch {
    encerrar();
    throw new Error('GRAVACAO_INDISPONIVEL');
  }
}
