import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app, ipcMain } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let diretorio: string;
let sqlite: typeof import('../../main/database/sqlite');
let conversa: typeof import('../../main/services/conversa-ia.service')['conversaIaService'];
let laudos: typeof import('../../main/services/laudo.service')['laudoService'];
let authSessaoService: typeof import('../../main/services/auth-sessao.service')['authSessaoService'];
let laudoId: string;
const evento = { sender: { id: 911 } } as Electron.IpcMainInvokeEvent;

beforeEach(async () => {
  diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-conversa-ciclo-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  vi.resetModules();
  const banco = await import('../../main/database/index');
  sqlite = await import('../../main/database/sqlite');
  await banco.setupDatabase();
  authSessaoService = (await import('../../main/services/auth-sessao.service')).authSessaoService;
  laudos = (await import('../../main/services/laudo.service')).laudoService;
  conversa = (await import('../../main/services/conversa-ia.service')).conversaIaService;
  (await import('../../main/ipc/handlers/laudo.handlers')).registerLaudoHandlers();
  (await import('../../main/ipc/handlers/rep.handlers')).registerRepHandlers();
  await sqlite.executeNonQuery("INSERT INTO users (id, nome, email, username, senha_hash) VALUES ('perito', 'Perito', 'perito@teste.local', 'perito', 'hash')");
  await sqlite.executeNonQuery("INSERT INTO templates (id, nome) VALUES ('template', 'Template de teste')");
  await sqlite.executeNonQuery("INSERT INTO reps (id, numero, data_requisicao) VALUES ('rep', 'rep', '2026-10-26')");
  laudoId = (await laudos.criarLaudoInicial({ rep_id: 'rep', perito_id: 'perito', template_id: 'template' })).id;
  authSessaoService.iniciar(evento.sender.id, 'perito');
  const { geracao } = await conversa.carregar(laudoId);
  await conversa.gravar(laudoId, geracao, [{ id: 'm1', role: 'user', content: 'Pergunta', timestamp: 1 }]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  authSessaoService?.encerrar(evento.sender.id);
  await sqlite?.closeDatabase();
  await rm(diretorio, { recursive: true, force: true });
  vi.mocked(app.getPath).mockReset();
});

function chamar(canal: string, ...argumentos: unknown[]) {
  // `clearAllMocks` do setup limpa as chamadas entre os testes; a última inscrição é a do banco atual.
  const handler = vi.mocked(ipcMain.handle).mock.calls.filter(([nome]) => nome === canal).at(-1)?.[1];
  if (!handler) throw new Error(`Handler ${canal} não registrado`);
  return handler(evento, ...argumentos);
}

const salvas = async () => (await readdir(path.join(diretorio, 'conversas-ia')).catch(() => [] as string[]));
const status = async () => (await laudos.findById(laudoId))?.status;

describe('ciclo de vida do laudo e conversa do assistente de IA', () => {
  it('apaga a conversa depois de concluir e reabre com conversa vazia', async () => {
    expect((await chamar('laudo:updateStatus', laudoId, 'Concluído')).success).toBe(true);
    expect(await salvas()).toEqual([]);

    expect((await chamar('laudo:updateStatus', laudoId, 'Em andamento')).success).toBe(true);
    expect((await conversa.carregar(laudoId)).mensagens).toEqual([]);
  });

  it('mantém a conversa quando a conclusão falha antes de ser gravada no banco', async () => {
    const repService = (await import('../../main/services/rep.service')).repService;
    vi.spyOn(repService, 'updateStatus').mockResolvedValueOnce(null);

    expect((await chamar('laudo:updateStatus', laudoId, 'Concluído')).success).toBe(false);

    expect(await status()).toBe('Em andamento');
    expect((await conversa.carregar(laudoId)).mensagens).toHaveLength(1);
  });

  it('conclui mesmo sem apagar a conversa e só reabre depois de confirmar a remoção', async () => {
    const remover = vi.spyOn(conversa, 'remover').mockRejectedValue(new Error('arquivo em uso'));

    expect((await chamar('laudo:updateStatus', laudoId, 'Concluído')).success).toBe(true);
    expect(await salvas()).toHaveLength(1);
    expect((await chamar('laudo:updateStatus', laudoId, 'Em andamento')).success).toBe(false);
    expect(await status()).toBe('Concluído');

    remover.mockRestore();
    expect((await chamar('laudo:updateStatus', laudoId, 'Em andamento')).success).toBe(true);
    expect((await conversa.carregar(laudoId)).mensagens).toEqual([]);
  });

  it('apaga a conversa ao excluir o laudo', async () => {
    expect((await chamar('laudo:delete', laudoId)).success).toBe(true);
    expect(await salvas()).toEqual([]);
  });

  it('apaga a conversa ao excluir a REP', async () => {
    expect((await chamar('rep:delete', 'rep')).success).toBe(true);
    expect(await salvas()).toEqual([]);
  });
});
