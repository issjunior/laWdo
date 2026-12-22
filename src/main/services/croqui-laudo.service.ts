import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { interpretarCroqui } from '../../shared/croqui/documento.js';
import type { CroquiLaudo, CroquiLaudoResumo, DocumentoCroqui } from '../../shared/types/croqui.types.js';
import { executeNonQuery, executeQuery, withTransaction } from '../database/sqlite.js';
import { ErroCroqui, LIMITE_PROJETO_BYTES } from './croqui.service.js';

const identificador = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const nomeCroqui = z.string().trim().min(1).max(120);
const revisaoValida = z.number().int().min(1);

/** Cópia do croqui levada no BKP do laudo; a identidade das imagens é remapeada na importação. */
export const esquemaCroquiPacote = z.object({
  id: identificador,
  nome: nomeCroqui,
  revisao: revisaoValida,
  figuras: z.array(z.object({ imagemId: identificador, revisao: revisaoValida })).max(1000),
  documento: z.unknown(),
});
export type CroquiPacote = Omit<z.infer<typeof esquemaCroquiPacote>, 'documento'> & { documento: DocumentoCroqui };

interface LinhaCroqui {
  id: string;
  nome: string;
  revisao: number;
  updated_at: string;
  documento_json: string;
}

function exigir<T>(esquema: z.ZodType<T>, valor: unknown, mensagem: string): T {
  const resultado = esquema.safeParse(valor);
  if (!resultado.success) throw new ErroCroqui(mensagem);
  return resultado.data;
}

export function exigirDocumentoDoLaudo(valor: unknown): DocumentoCroqui {
  const leitura = interpretarCroqui(valor);
  if (!leitura.ok) throw new ErroCroqui(leitura.erro);
  return leitura.documento;
}

function serializar(documento: DocumentoCroqui): string {
  const texto = JSON.stringify(documento);
  if (Buffer.byteLength(texto) > LIMITE_PROJETO_BYTES) throw new ErroCroqui('O croqui é grande demais. Reduza a imagem de fundo.');
  return texto;
}

const idLaudo = (valor: unknown) => exigir(identificador, valor, 'Laudo inválido.');
const idCroqui = (valor: unknown) => exigir(identificador, valor, 'Croqui inválido.');

async function exigirLaudoEmElaboracao(laudoId: string): Promise<void> {
  const [laudo] = await executeQuery<{ status: string }>('SELECT status FROM laudos WHERE id = ?', [laudoId]);
  if (!laudo) throw new ErroCroqui('Laudo não encontrado.');
  if (laudo.status !== 'Em andamento') throw new ErroCroqui('O laudo foi concluído e os croquis editáveis não estão mais disponíveis.');
}

async function exigirLinha(laudoId: string, croquiId: string): Promise<LinhaCroqui> {
  const [linha] = await executeQuery<LinhaCroqui>(
    'SELECT id, nome, revisao, updated_at, documento_json FROM croquis_laudo WHERE id = ? AND laudo_id = ?', [croquiId, laudoId],
  );
  if (!linha) throw new ErroCroqui('O croqui não está mais neste laudo.');
  return linha;
}

async function figurasDoLaudo(laudoId: string) {
  return executeQuery<{ croqui_id: string; imagem_id: string; revisao: number }>(
    `SELECT f.croqui_id, f.imagem_id, f.revisao FROM croqui_figuras f
     JOIN croquis_laudo c ON c.id = f.croqui_id WHERE c.laudo_id = ?`, [laudoId],
  );
}

async function resumo(laudoId: string, croquiId: string): Promise<CroquiLaudoResumo> {
  const linha = await exigirLinha(laudoId, croquiId);
  const figuras = (await figurasDoLaudo(laudoId)).filter(figura => figura.croqui_id === croquiId);
  return {
    id: linha.id, nome: linha.nome, revisao: linha.revisao, atualizadoEm: linha.updated_at,
    figuras: figuras.map(figura => ({ imagemId: figura.imagem_id, revisao: figura.revisao })),
  };
}

export const croquiLaudoService = {
  async listar(laudo: unknown): Promise<CroquiLaudoResumo[]> {
    const laudoId = idLaudo(laudo);
    const linhas = await executeQuery<Omit<LinhaCroqui, 'documento_json'>>(
      'SELECT id, nome, revisao, updated_at FROM croquis_laudo WHERE laudo_id = ? ORDER BY created_at, rowid', [laudoId],
    );
    const figuras = await figurasDoLaudo(laudoId);
    return linhas.map(linha => ({
      id: linha.id, nome: linha.nome, revisao: linha.revisao, atualizadoEm: linha.updated_at,
      figuras: figuras.filter(figura => figura.croqui_id === linha.id).map(figura => ({ imagemId: figura.imagem_id, revisao: figura.revisao })),
    }));
  },

  async obter(laudo: unknown, croqui: unknown): Promise<CroquiLaudo> {
    const [laudoId, croquiId] = [idLaudo(laudo), idCroqui(croqui)];
    const linha = await exigirLinha(laudoId, croquiId);
    let conteudo: unknown;
    try {
      conteudo = JSON.parse(linha.documento_json);
    } catch {
      throw new ErroCroqui('O rascunho deste croqui está danificado e não pode ser aberto.');
    }
    return { ...await resumo(laudoId, croquiId), documento: exigirDocumentoDoLaudo(conteudo) };
  },

  async criar(laudo: unknown, nome: unknown, documento: unknown): Promise<CroquiLaudoResumo> {
    const laudoId = idLaudo(laudo);
    const titulo = exigir(nomeCroqui, nome, 'Informe um nome de até 120 caracteres.');
    const conteudo = serializar(exigirDocumentoDoLaudo(documento));
    const id = randomUUID();
    await withTransaction(async () => {
      await exigirLaudoEmElaboracao(laudoId);
      await executeNonQuery('INSERT INTO croquis_laudo (id, laudo_id, nome, documento_json) VALUES (?, ?, ?, ?)', [id, laudoId, titulo, conteudo]);
    });
    return resumo(laudoId, id);
  },

  /** A revisão informada precisa ser a gravada: uma gravação atrasada não desfaz outra mais nova. */
  async salvar(laudo: unknown, croqui: unknown, revisaoBase: unknown, nome: unknown, documento: unknown): Promise<CroquiLaudoResumo> {
    const [laudoId, croquiId] = [idLaudo(laudo), idCroqui(croqui)];
    const base = exigir(revisaoValida, revisaoBase, 'Revisão inválida.');
    const titulo = exigir(nomeCroqui, nome, 'Informe um nome de até 120 caracteres.');
    const conteudo = serializar(exigirDocumentoDoLaudo(documento));
    await withTransaction(async () => {
      await exigirLaudoEmElaboracao(laudoId);
      const linha = await exigirLinha(laudoId, croquiId);
      if (linha.revisao !== base) throw new ErroCroqui('O rascunho mudou desde a abertura. Reabra o croqui antes de continuar.');
      if (linha.documento_json === conteudo && linha.nome === titulo) return;
      await executeNonQuery(
        'UPDATE croquis_laudo SET nome = ?, documento_json = ?, revisao = revisao + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [titulo, conteudo, croquiId],
      );
    });
    return resumo(laudoId, croquiId);
  },

  async excluir(laudo: unknown, croqui: unknown): Promise<null> {
    const [laudoId, croquiId] = [idLaudo(laudo), idCroqui(croqui)];
    await withTransaction(async () => {
      await exigirLaudoEmElaboracao(laudoId);
      await exigirLinha(laudoId, croquiId);
      await executeNonQuery('DELETE FROM croquis_laudo WHERE id = ?', [croquiId]);
    });
    return null;
  },

  /** Apaga as cenas editáveis; as figuras já inseridas continuam no laudo. */
  async descartarDoLaudo(laudoId: string): Promise<void> {
    await executeNonQuery('DELETE FROM croquis_laudo WHERE laudo_id = ?', [laudoId]);
  },

  async registrarFigura(laudo: unknown, croqui: unknown, imagem: unknown, revisao: unknown): Promise<CroquiLaudoResumo> {
    const [laudoId, croquiId] = [idLaudo(laudo), idCroqui(croqui)];
    const imagemId = exigir(identificador, imagem, 'Figura inválida.');
    const aplicada = exigir(revisaoValida, revisao, 'Revisão inválida.');
    await withTransaction(async () => {
      await exigirLaudoEmElaboracao(laudoId);
      await exigirLinha(laudoId, croquiId);
      await executeNonQuery('INSERT OR REPLACE INTO croqui_figuras (imagem_id, croqui_id, revisao) VALUES (?, ?, ?)', [imagemId, croquiId, aplicada]);
    });
    return resumo(laudoId, croquiId);
  },

  async exportarParaPacote(laudoId: string): Promise<CroquiPacote[]> {
    const resumos = await this.listar(laudoId);
    const croquis: CroquiPacote[] = [];
    for (const item of resumos) {
      const { id, nome, revisao, figuras, documento } = await this.obter(laudoId, item.id);
      croquis.push({ id, nome, revisao, figuras, documento });
    }
    return croquis;
  },

  /** Recria os croquis com novas identidades dentro da transação da importação. */
  async importarDoPacote(laudoId: string, croquis: CroquiPacote[], imagens: Map<string, string>): Promise<void> {
    await executeNonQuery('DELETE FROM croquis_laudo WHERE laudo_id = ?', [laudoId]);
    for (const croqui of croquis) {
      const id = randomUUID();
      await executeNonQuery('INSERT INTO croquis_laudo (id, laudo_id, nome, documento_json, revisao) VALUES (?, ?, ?, ?, ?)',
        [id, laudoId, croqui.nome, serializar(croqui.documento), croqui.revisao]);
      for (const figura of croqui.figuras) {
        const imagemId = imagens.get(figura.imagemId);
        if (imagemId) await executeNonQuery('INSERT INTO croqui_figuras (imagem_id, croqui_id, revisao) VALUES (?, ?, ?)', [imagemId, id, figura.revisao]);
      }
    }
  },
};
