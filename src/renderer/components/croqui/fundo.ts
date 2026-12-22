import { FOLHAS_CROQUI, LIMITE_RECURSO_CROQUI } from '@shared/croqui/documento';
import type { DocumentoCroqui, FonteFundoCroqui, FundoCroqui, RecursoCroqui } from '@shared/types/croqui.types';

/** Arquivos maiores que isto são recusados antes da decodificação. */
const LIMITE_ARQUIVO_BYTES = 30 * 1024 * 1024;
/** Suficiente para a folha de 16 cm a 300 ppp com folga para recorte e ampliação. */
const LADO_MAXIMO = 3000;
const LADO_MINIMO = 32;

export const FONTES_FUNDO: Record<FonteFundoCroqui, string> = { google: 'Google Maps', osm: 'OpenStreetMap', outra: 'Outra origem' };
export const CREDITOS_FUNDO: Record<FonteFundoCroqui, string> = {
  google: 'Imagem: Google Maps',
  osm: '© colaboradores do OpenStreetMap (openstreetmap.org/copyright)',
  outra: '',
};

export type ImagemImportada = Omit<RecursoCroqui, 'id'>;

export const urlDoRecurso = (recurso: ImagemImportada) => `data:${recurso.mime};base64,${recurso.dados}`;

/** Confere a assinatura do arquivo; a extensão e o tipo declarado não bastam. */
async function ehPngOuJpeg(arquivo: Blob): Promise<boolean> {
  const b = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer());
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((valor, i) => b[i] === valor);
  return png || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff);
}

/** Recodifica em JPEG: limita o tamanho do projeto e descarta os metadados do arquivo original. */
export async function codificarImagem(origem: CanvasImageSource, largura: number, altura: number): Promise<ImagemImportada> {
  if (largura < LADO_MINIMO || altura < LADO_MINIMO) throw new Error('A imagem é pequena demais para servir de fundo.');
  const fator = Math.min(1, LADO_MAXIMO / Math.max(largura, altura));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(largura * fator));
  tela.height = Math.max(1, Math.round(altura * fator));
  const contexto = tela.getContext('2d');
  if (!contexto) throw new Error('Não foi possível preparar a imagem.');
  contexto.fillStyle = '#ffffff';
  contexto.fillRect(0, 0, tela.width, tela.height);
  contexto.drawImage(origem, 0, 0, tela.width, tela.height);
  for (const qualidade of [0.9, 0.8, 0.65]) {
    const dados = tela.toDataURL('image/jpeg', qualidade).split(',')[1];
    if (dados && dados.length <= LIMITE_RECURSO_CROQUI) return { mime: 'image/jpeg', dados, largura: tela.width, altura: tela.height };
  }
  throw new Error('A imagem continua grande demais. Recorte a região de interesse e tente novamente.');
}

export async function importarImagem(arquivo: Blob): Promise<ImagemImportada> {
  if (arquivo.size > LIMITE_ARQUIVO_BYTES) throw new Error('A imagem passa de 30 MB. Reduza o arquivo e tente novamente.');
  if (!await ehPngOuJpeg(arquivo)) throw new Error('Use uma imagem PNG ou JPEG válida.');
  let imagem: ImageBitmap;
  try {
    imagem = await createImageBitmap(arquivo);
  } catch {
    throw new Error('Não foi possível ler a imagem. O arquivo pode estar danificado.');
  }
  try {
    return await codificarImagem(imagem, imagem.width, imagem.height);
  } finally {
    imagem.close();
  }
}

export interface OrigemFundo {
  fonte: FonteFundoCroqui;
  consultadoEm: string;
  credito: string;
}

/** Coloca a imagem inteira dentro da folha, centralizada; substitui o fundo anterior. */
export function aplicarFundo(documento: DocumentoCroqui, imagem: ImagemImportada, origem: OrigemFundo): DocumentoCroqui {
  const folha = FOLHAS_CROQUI[documento.enquadramento];
  const fator = Math.min(folha.largura / imagem.largura, folha.altura / imagem.altura);
  const largura = imagem.largura * fator;
  const altura = imagem.altura * fator;
  const recurso: RecursoCroqui = { id: crypto.randomUUID(), ...imagem };
  const fundo: FundoCroqui = {
    recursoId: recurso.id, x: (folha.largura - largura) / 2, y: (folha.altura - altura) / 2, largura, altura,
    rotacao: 0, opacidade: 1, bloqueado: false, visivel: true, ...origem,
  };
  return { ...documento, recursos: [recurso], fundo };
}

export function removerFundo(documento: DocumentoCroqui): DocumentoCroqui {
  const semFundo = { ...documento };
  delete semFundo.fundo;
  delete semFundo.recursos;
  return semFundo;
}

export function hojeIso(): string {
  const agora = new Date();
  return new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
