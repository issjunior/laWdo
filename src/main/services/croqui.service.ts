import { randomUUID } from 'node:crypto';
import { open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { FOLHAS_CROQUI, interpretarCroqui } from '../../shared/croqui/documento.js';
import type { DocumentoCroqui, OrientacaoCroqui } from '../../shared/types/croqui.types.js';
import { gerarPdfPreparado } from './pdf-prontidao.service.js';

/** Comporta a cena e a imagem de fundo incorporada. */
export const LIMITE_PROJETO_BYTES = 16 * 1024 * 1024;
const LIMITE_IMAGEM_BYTES = 40 * 1024 * 1024;
const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const POLEGADA_CM = 2.54;

/** Mensagem própria para o usuário; os demais erros são resumidos sem expor caminhos. */
export class ErroCroqui extends Error {}

function exigirDocumento(valor: unknown): DocumentoCroqui {
  const leitura = interpretarCroqui(valor);
  if (!leitura.ok) throw new ErroCroqui(leitura.erro);
  return leitura.documento;
}

/** Grava em um temporário da mesma pasta e só então substitui o destino. */
export async function gravarComSeguranca(caminho: string, conteudo: string | Uint8Array): Promise<void> {
  const temporario = `${caminho}.${randomUUID()}.tmp`;
  try {
    const arquivo = await open(temporario, 'wx');
    try {
      await writeFile(arquivo, conteudo);
      await arquivo.sync();
    } finally {
      await arquivo.close();
    }
    await rename(temporario, caminho);
  } finally {
    await unlink(temporario).catch(() => undefined);
  }
}

function exigirEnquadramento(valor: unknown): OrientacaoCroqui {
  if (valor !== 'paisagem' && valor !== 'retrato') throw new ErroCroqui('Enquadramento inválido.');
  return valor;
}

/** Com recorte, a figura pode ser menor que a folha, nunca maior. */
function exigirPng(valor: unknown, enquadramento: OrientacaoCroqui, permitirRecorte: boolean): Buffer {
  if (!(valor instanceof Uint8Array) || valor.byteLength < 33 || valor.byteLength > LIMITE_IMAGEM_BYTES) {
    throw new ErroCroqui('A figura gerada é inválida ou grande demais.');
  }
  const imagem = Buffer.from(valor.buffer, valor.byteOffset, valor.byteLength);
  const folha = FOLHAS_CROQUI[enquadramento];
  const cabe = (medida: number, limite: number) => permitirRecorte ? medida > 0 && medida <= limite : medida === limite;
  if (!imagem.subarray(0, 8).equals(ASSINATURA_PNG) || !cabe(imagem.readUInt32BE(16), folha.larguraPx) || !cabe(imagem.readUInt32BE(20), folha.alturaPx)) {
    throw new ErroCroqui('A figura gerada não corresponde ao enquadramento escolhido.');
  }
  return imagem;
}

export const croquiService = {
  async ler(caminho: string): Promise<DocumentoCroqui> {
    if ((await stat(caminho)).size > LIMITE_PROJETO_BYTES) throw new ErroCroqui('O arquivo é grande demais para um projeto de croqui.');
    let conteudo: unknown;
    try {
      conteudo = JSON.parse(await readFile(caminho, 'utf-8'));
    } catch (erro: unknown) {
      if (erro instanceof SyntaxError) throw new ErroCroqui('O arquivo está incompleto ou não é um projeto de croqui do laWdo.');
      throw erro;
    }
    return exigirDocumento(conteudo);
  },

  validar: exigirDocumento,

  async salvar(caminho: string, documento: DocumentoCroqui): Promise<void> {
    await gravarComSeguranca(caminho, JSON.stringify(documento));
  },

  prepararFigura(imagem: unknown, enquadramento: unknown, permitirRecorte = false) {
    const orientacao = exigirEnquadramento(enquadramento);
    return { orientacao, imagem: exigirPng(imagem, orientacao, permitirRecorte) };
  },

  async exportarPng(caminho: string, imagem: Buffer): Promise<void> {
    await gravarComSeguranca(caminho, imagem);
  },

  async exportarPdf(caminho: string, imagem: Buffer, enquadramento: OrientacaoCroqui): Promise<void> {
    const { larguraCm, alturaCm } = FOLHAS_CROQUI[enquadramento];
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{margin:0}img{display:block;width:${larguraCm}cm;height:${alturaCm}cm}</style></head><body><img alt="Croqui" src="data:image/png;base64,${imagem.toString('base64')}"></body></html>`;
    const pdf = await gerarPdfPreparado(html, {
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 2 / POLEGADA_CM, bottom: 2 / POLEGADA_CM, left: 3 / POLEGADA_CM, right: 2 / POLEGADA_CM },
    });
    await gravarComSeguranca(caminho, pdf);
  },
};
