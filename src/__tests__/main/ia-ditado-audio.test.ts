import { describe, expect, it } from 'vitest';
import { validarAudioDitado } from '@main/services/ia-transcricao.service';
import { gerarWav, limitarDuracao, possuiFalaAudivel } from '@/components/ai/ditado/audio-wav';
import {
  DURACAO_MAXIMA_DITADO_SEGUNDOS,
  LIMITE_BYTES_AUDIO_DITADO,
  solicitacaoTranscricaoIaValida,
  TAXA_AMOSTRAGEM_DITADO,
} from '@shared/types/ia-ditado.types';

const amostrasDe = (segundos: number, volume = 0.2) => new Float32Array(Math.round(segundos * TAXA_AMOSTRAGEM_DITADO)).fill(volume);
const MAXIMO = DURACAO_MAXIMA_DITADO_SEGUNDOS * TAXA_AMOSTRAGEM_DITADO;

/** Monta um WAV bloco a bloco, para variar o que o gerador do renderer nunca produz. */
function montarWav(blocos: Array<[string, Buffer, number?]>): Uint8Array {
  const corpo = Buffer.concat(blocos.map(([nome, dados, tamanhoDeclarado]) => {
    const cabecalho = Buffer.alloc(8);
    cabecalho.write(nome, 0, 'ascii');
    cabecalho.writeUInt32LE(tamanhoDeclarado ?? dados.length, 4);
    return Buffer.concat([cabecalho, dados, Buffer.alloc(dados.length % 2)]);
  }));
  const inicio = Buffer.alloc(12);
  inicio.write('RIFF', 0, 'ascii');
  inicio.writeUInt32LE(4 + corpo.length, 4);
  inicio.write('WAVE', 8, 'ascii');
  return new Uint8Array(Buffer.concat([inicio, corpo]));
}

function formato({ codigo = 1, canais = 1, taxa = TAXA_AMOSTRAGEM_DITADO, bits = 16 } = {}): Buffer {
  const dados = Buffer.alloc(16);
  dados.writeUInt16LE(codigo, 0);
  dados.writeUInt16LE(canais, 2);
  dados.writeUInt32LE(taxa, 4);
  dados.writeUInt16LE(bits, 14);
  return dados;
}

const umSegundo = Buffer.alloc(TAXA_AMOSTRAGEM_DITADO * 2);

describe('áudio do ditado entre renderer e processo principal', () => {
  it('aceita o WAV gerado na tela e calcula a duração', () => {
    expect(validarAudioDitado(gerarWav(amostrasDe(1.5)))).toEqual({ duracaoSegundos: 1.5 });
  });

  it('aceita a duração máxima e recusa uma amostra a mais', () => {
    expect(validarAudioDitado(gerarWav(new Float32Array(MAXIMO)))).toEqual({ duracaoSegundos: DURACAO_MAXIMA_DITADO_SEGUNDOS });
    expect(() => validarAudioDitado(gerarWav(new Float32Array(MAXIMO + 1)))).toThrow('AUDIO_INVALIDO');
  });

  it('corta o excedente antes de gerar o arquivo', () => {
    expect(limitarDuracao(new Float32Array(MAXIMO + 800))).toHaveLength(MAXIMO);
  });

  it('cabe no limite de bytes aceito pelo canal', () => {
    const audio = gerarWav(new Float32Array(MAXIMO));
    const solicitacao = { operationId: 'ditado-1', modelo: 'gemini-3.5-flash-lite', audio };

    expect(solicitacaoTranscricaoIaValida(solicitacao)).toBe(true);
    expect(solicitacaoTranscricaoIaValida({ ...solicitacao, audio: new Uint8Array(LIMITE_BYTES_AUDIO_DITADO + 1) })).toBe(false);
    expect(solicitacaoTranscricaoIaValida({ ...solicitacao, audio: new Uint8Array(0) })).toBe(false);
    expect(solicitacaoTranscricaoIaValida({ ...solicitacao, audio: 'UklGRg==' })).toBe(false);
    expect(solicitacaoTranscricaoIaValida({ ...solicitacao, extra: true })).toBe(false);
  });

  it('lê o WAV com bloco extra ímpar antes dos dados e a partir de uma fatia do buffer', () => {
    const audio = montarWav([['fmt ', formato()], ['LIST', Buffer.from('abc')], ['data', umSegundo]]);
    const deslocado = new Uint8Array(audio.length + 5);
    deslocado.set(audio, 5);

    expect(validarAudioDitado(audio)).toEqual({ duracaoSegundos: 1 });
    expect(validarAudioDitado(deslocado.subarray(5))).toEqual({ duracaoSegundos: 1 });
  });

  it.each<[string, Uint8Array]>([
    ['outro contêiner', new Uint8Array(Buffer.from('OggS dados quaisquer'))],
    ['cabeçalho incompleto', new Uint8Array([82, 73, 70, 70])],
    ['formato comprimido', montarWav([['fmt ', formato({ codigo: 3 })], ['data', umSegundo]])],
    ['estéreo', montarWav([['fmt ', formato({ canais: 2 })], ['data', umSegundo]])],
    ['44,1 kHz', montarWav([['fmt ', formato({ taxa: 44_100 })], ['data', umSegundo]])],
    ['8 bits', montarWav([['fmt ', formato({ bits: 8 })], ['data', umSegundo]])],
    ['formato depois dos dados', montarWav([['data', umSegundo], ['fmt ', formato()]])],
    ['dados vazios', montarWav([['fmt ', formato()], ['data', Buffer.alloc(0)]])],
    ['dados truncados', montarWav([['fmt ', formato()], ['data', Buffer.alloc(10), 500]])],
  ])('recusa %s', (_caso, audio) => {
    expect(() => validarAudioDitado(audio)).toThrow('AUDIO_INVALIDO');
  });
});

describe('detecção de fala', () => {
  it('recusa gravação curta demais e gravação muda', () => {
    expect(possuiFalaAudivel(amostrasDe(0.4))).toBe(false);
    expect(possuiFalaAudivel(amostrasDe(2, 0))).toBe(false);
    expect(possuiFalaAudivel(amostrasDe(2, 0.005))).toBe(false);
  });

  it('basta um trecho curto de fala no meio do silêncio', () => {
    const amostras = amostrasDe(3, 0);
    amostras.fill(0.3, TAXA_AMOSTRAGEM_DITADO, TAXA_AMOSTRAGEM_DITADO + 1_600);

    expect(possuiFalaAudivel(amostras)).toBe(true);
  });
});
