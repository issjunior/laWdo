import { app } from 'electron';
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { executeQuery } from '../database/sqlite.js';
import { getLogger } from '../utils/logger.js';
import {
  esquemaArquivoConversaIa,
  FORMATO_CONVERSA_IA,
  type ConversaIaCarregada,
  type MensagemConversaIa,
} from '../../shared/types/conversa-ia.types.js';

export const PASTA_CONVERSAS_IA = 'conversas-ia';
export const ERRO_CONVERSA_ENCERRADA = 'CONVERSA_ENCERRADA';
export const ERRO_CONVERSA_GRANDE = 'CONVERSA_GRANDE';
const LIMITE_BYTES = 10 * 1024 * 1024;
const ID_LAUDO = /^[A-Za-z0-9_-]{1,100}$/;
const AVISO_ARQUIVO_SEPARADO = 'A conversa salva deste laudo estava ilegível e foi separada. O laudo não foi alterado.';

const geracoes = new Map<string, number>();
const filas = new Map<string, Promise<unknown>>();

function diretorio(): string {
  return path.join(app.getPath('userData'), PASTA_CONVERSAS_IA);
}

function caminho(laudoId: string): string {
  if (!ID_LAUDO.test(laudoId)) throw new Error('Laudo inválido.');
  return path.join(diretorio(), `${laudoId}.json`);
}

/**
 * Uma operação por vez em cada laudo, na ordem em que foram pedidas. As tarefas consultam o banco:
 * não aguarde este serviço dentro de `withTransaction`.
 */
function naFila<T>(laudoId: string, tarefa: () => Promise<T>): Promise<T> {
  const proxima = (filas.get(laudoId) ?? Promise.resolve()).catch(() => undefined).then(tarefa);
  filas.set(laudoId, proxima);
  void proxima.catch(() => undefined).finally(() => {
    if (filas.get(laudoId) === proxima) filas.delete(laudoId);
  });
  return proxima;
}

function ausente(erro: unknown): boolean {
  return Boolean(erro) && typeof erro === 'object' && (erro as { code?: unknown }).code === 'ENOENT';
}

async function lerTexto(arquivo: string): Promise<string | null> {
  try {
    return await readFile(arquivo, 'utf8');
  } catch (erro) {
    if (ausente(erro)) return null;
    throw erro;
  }
}

async function emElaboracao(laudoId: string): Promise<boolean> {
  const [laudo] = await executeQuery<{ status: string }>('SELECT status FROM laudos WHERE id = ?', [laudoId]);
  return laudo?.status === 'Em andamento';
}

export function interpretarConversa(texto: string): MensagemConversaIa[] {
  return esquemaArquivoConversaIa.parse(JSON.parse(texto)).mensagens;
}

export function serializarConversa(mensagens: MensagemConversaIa[]): string {
  return JSON.stringify({ formato: FORMATO_CONVERSA_IA, mensagens });
}

async function escrever(laudoId: string, mensagens: MensagemConversaIa[]): Promise<void> {
  const destino = caminho(laudoId);
  if (!mensagens.length) {
    await rm(destino, { force: true });
    return;
  }
  const conteudo = serializarConversa(mensagens);
  if (Buffer.byteLength(conteudo, 'utf8') > LIMITE_BYTES) throw new Error(ERRO_CONVERSA_GRANDE);
  await mkdir(diretorio(), { recursive: true });
  const temporario = `${destino}.${randomUUID()}.tmp`;
  try {
    const arquivo = await open(temporario, 'wx');
    try {
      await arquivo.writeFile(conteudo, 'utf8');
      await arquivo.sync();
    } finally {
      await arquivo.close();
    }
    await rename(temporario, destino);
  } catch (erro) {
    await rm(temporario, { force: true }).catch(() => undefined);
    throw erro;
  }
}

/** Arquivos do laudo: a conversa, cópias separadas por corrupção e temporários. */
async function arquivosDoLaudo(laudoId: string): Promise<string[]> {
  const nomes = await readdir(diretorio()).catch((erro: unknown) => {
    if (ausente(erro)) return [] as string[];
    throw erro;
  });
  return nomes.filter(nome => nome.startsWith(`${laudoId}.`));
}

async function apagar(laudoId: string): Promise<void> {
  for (const nome of await arquivosDoLaudo(laudoId)) await rm(path.join(diretorio(), nome), { force: true });
}

function novaGeracao(laudoId: string): void {
  geracoes.set(laudoId, (geracoes.get(laudoId) ?? 0) + 1);
}

export const conversaIaService = {
  carregar(laudoId: string): Promise<ConversaIaCarregada> {
    const arquivo = caminho(laudoId);
    return naFila(laudoId, async () => {
      const geracao = geracoes.get(laudoId) ?? 0;
      if (!await emElaboracao(laudoId)) return { mensagens: [], geracao, persistente: false };
      const texto = await lerTexto(arquivo);
      if (texto === null) return { mensagens: [], geracao, persistente: true };
      try {
        return { mensagens: interpretarConversa(texto), geracao, persistente: true };
      } catch {
        await rename(arquivo, path.join(diretorio(), `${laudoId}.corrompido-${Date.now()}`));
        getLogger('laudo').warn('Conversa do assistente de IA ilegível foi separada.', { laudoId });
        return { mensagens: [], geracao, persistente: true, aviso: AVISO_ARQUIVO_SEPARADO };
      }
    });
  },

  gravar(laudoId: string, geracao: number, mensagens: MensagemConversaIa[]): Promise<void> {
    caminho(laudoId);
    return naFila(laudoId, async () => {
      if (geracao !== (geracoes.get(laudoId) ?? 0) || !await emElaboracao(laudoId)) throw new Error(ERRO_CONVERSA_ENCERRADA);
      await escrever(laudoId, mensagens);
    });
  },

  /** Encerra a conversa. A geração muda já na chamada, para barrar gravações pedidas antes. */
  remover(laudoId: string): Promise<void> {
    caminho(laudoId);
    novaGeracao(laudoId);
    return naFila(laudoId, () => apagar(laudoId));
  },

  /** Troca a conversa pela que veio de fora, como numa restauração. */
  substituir(laudoId: string, mensagens: MensagemConversaIa[]): Promise<void> {
    caminho(laudoId);
    novaGeracao(laudoId);
    return naFila(laudoId, async () => {
      await apagar(laudoId);
      if (mensagens.length && await emElaboracao(laudoId)) await escrever(laudoId, mensagens);
    });
  },

  async existe(laudoId: string): Promise<boolean> {
    return stat(caminho(laudoId)).then(info => info.isFile()).catch((erro: unknown) => {
      if (ausente(erro)) return false;
      throw erro;
    });
  },

  /** Conteúdo para uma cópia cifrada; conversa ausente ou ilegível fica de fora. */
  async lerParaCopia(laudoId: string): Promise<string | null> {
    const arquivo = caminho(laudoId);
    return naFila(laudoId, async () => {
      const texto = await lerTexto(arquivo);
      if (texto === null) return null;
      try {
        return serializarConversa(interpretarConversa(texto));
      } catch {
        getLogger('laudo').warn('Conversa do assistente de IA ilegível ficou fora da cópia.', { laudoId });
        return null;
      }
    });
  },

  /** Remove conversas de laudos concluídos, entregues ou inexistentes, e temporários interrompidos. */
  async limparOrfas(): Promise<void> {
    const nomes = await readdir(diretorio()).catch((erro: unknown) => {
      if (ausente(erro)) return [] as string[];
      throw erro;
    });
    const orfas = new Set<string>();
    for (const nome of nomes) {
      const laudoId = nome.split('.')[0];
      if (!ID_LAUDO.test(laudoId)) continue;
      if (!await emElaboracao(laudoId)) orfas.add(laudoId);
      else if (nome.endsWith('.tmp') && !filas.has(laudoId)) await rm(path.join(diretorio(), nome), { force: true });
    }
    for (const laudoId of orfas) await conversaIaService.remover(laudoId);
  },
};

/** Para os ganchos de ciclo de vida: a operação principal já aconteceu e não pode falhar por aqui. */
export async function descartarConversaSemFalhar(acao: () => Promise<void>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    getLogger('laudo').warn('Não foi possível limpar a conversa do assistente de IA.', {
      erro: erro instanceof Error ? erro.message : 'Erro inesperado',
    });
  }
}
