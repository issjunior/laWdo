import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import type { ModeloCroqui, ModeloCroquiArquivo, ModeloCroquiResumo } from '../../shared/types/croqui.types.js';
import { executeNonQuery, executeQuery, withTransaction } from '../database/sqlite.js';
import { exigirDocumentoDoLaudo } from './croqui-laudo.service.js';
import { ErroCroqui, gravarComSeguranca, LIMITE_PROJETO_BYTES } from './croqui.service.js';

const FORMATO_ARQUIVO = 'lawdo-modelo-croqui';
/** O arquivo leva o projeto inteiro e o envelope com o nome. */
const LIMITE_ARQUIVO_BYTES = LIMITE_PROJETO_BYTES + 4096;

const identificador = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const nomeModelo = z.string().trim().min(1).max(120);
const miniaturaValida = z.string().max(400_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/);
const esquemaArquivo = z.object({
  formato: z.literal(FORMATO_ARQUIVO),
  versao: z.literal(1),
  nome: nomeModelo,
  documento: z.unknown(),
});

interface LinhaModelo {
  id: string;
  nome: string;
  miniatura: string;
  updated_at: string;
  documento_json: string;
}

function exigir<T>(esquema: z.ZodType<T>, valor: unknown, mensagem: string): T {
  const resultado = esquema.safeParse(valor);
  if (!resultado.success) throw new ErroCroqui(mensagem);
  return resultado.data;
}

function interpretar(texto: string, mensagem: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroCroqui(mensagem);
  }
}

const resumo = (linha: Omit<LinhaModelo, 'documento_json'>): ModeloCroquiResumo => (
  { id: linha.id, nome: linha.nome, miniatura: linha.miniatura, atualizadoEm: linha.updated_at }
);

/** Toda consulta é filtrada pelo usuário da sessão: a biblioteca é pessoal. */
async function exigirLinha(usuarioId: string, modelo: unknown): Promise<LinhaModelo> {
  const id = exigir(identificador, modelo, 'Modelo inválido.');
  const [linha] = await executeQuery<LinhaModelo>(
    'SELECT id, nome, miniatura, updated_at, documento_json FROM croqui_modelos WHERE id = ? AND usuario_id = ?', [id, usuarioId],
  );
  if (!linha) throw new ErroCroqui('O modelo não está mais na biblioteca.');
  return linha;
}

const documentoDaLinha = (linha: LinhaModelo) => (
  exigirDocumentoDoLaudo(interpretar(linha.documento_json, 'O modelo está danificado e não pode ser aberto.'))
);

export const croquiModeloService = {
  async listar(usuarioId: string): Promise<ModeloCroquiResumo[]> {
    const linhas = await executeQuery<Omit<LinhaModelo, 'documento_json'>>(
      'SELECT id, nome, miniatura, updated_at FROM croqui_modelos WHERE usuario_id = ? ORDER BY updated_at DESC, rowid DESC', [usuarioId],
    );
    return linhas.map(resumo);
  },

  async obter(usuarioId: string, modelo: unknown): Promise<ModeloCroqui> {
    const linha = await exigirLinha(usuarioId, modelo);
    return { ...resumo(linha), documento: documentoDaLinha(linha) };
  },

  async salvar(usuarioId: string, nome: unknown, documento: unknown, miniatura: unknown): Promise<ModeloCroquiResumo> {
    const titulo = exigir(nomeModelo, nome, 'Informe um nome de até 120 caracteres.');
    const conteudo = JSON.stringify(exigirDocumentoDoLaudo(documento));
    if (Buffer.byteLength(conteudo) > LIMITE_PROJETO_BYTES) throw new ErroCroqui('O croqui é grande demais. Reduza a imagem de fundo.');
    const imagem = exigir(miniaturaValida, miniatura, 'A miniatura do modelo é inválida.');
    const id = randomUUID();
    await withTransaction(async () => {
      const [repetido] = await executeQuery<{ id: string }>('SELECT id FROM croqui_modelos WHERE usuario_id = ? AND nome = ?', [usuarioId, titulo]);
      if (repetido) throw new ErroCroqui('Já existe um modelo com este nome.');
      await executeNonQuery('INSERT INTO croqui_modelos (id, usuario_id, nome, documento_json, miniatura) VALUES (?, ?, ?, ?, ?)',
        [id, usuarioId, titulo, conteudo, imagem]);
    });
    return resumo(await exigirLinha(usuarioId, id));
  },

  async excluir(usuarioId: string, modelo: unknown): Promise<null> {
    const linha = await exigirLinha(usuarioId, modelo);
    await executeNonQuery('DELETE FROM croqui_modelos WHERE id = ? AND usuario_id = ?', [linha.id, usuarioId]);
    return null;
  },

  async exportar(usuarioId: string, modelo: unknown, caminho: string): Promise<void> {
    const linha = await exigirLinha(usuarioId, modelo);
    await gravarComSeguranca(caminho, JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1, nome: linha.nome, documento: documentoDaLinha(linha) }));
  },

  /** Somente lê e valida; a gravação na biblioteca passa pela mesma prévia usada no editor. */
  async lerArquivo(caminho: string): Promise<ModeloCroquiArquivo> {
    if ((await stat(caminho)).size > LIMITE_ARQUIVO_BYTES) throw new ErroCroqui('O arquivo é grande demais para um modelo de croqui.');
    const invalido = 'O arquivo está incompleto ou não é um modelo de croqui do laWdo.';
    const arquivo = exigir(esquemaArquivo, interpretar(await readFile(caminho, 'utf-8'), invalido), invalido);
    return { nome: arquivo.nome, documento: exigirDocumentoDoLaudo(arquivo.documento) };
  },
};
