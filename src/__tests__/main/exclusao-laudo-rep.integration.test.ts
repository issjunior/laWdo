import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { app, ipcMain } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const avisos = vi.hoisted(() => vi.fn());
vi.mock('../../main/utils/logger.js', async importar => {
  const original = await importar<typeof import('../../main/utils/logger')>();
  return { ...original, getLogger: () => ({ info: vi.fn(), warn: avisos, error: vi.fn(), debug: vi.fn() }) };
});

const SENHA = 'senha-de-teste';
const evento = { sender: { id: 912 } } as Electron.IpcMainInvokeEvent;
let diretorio: string;
let laudoId: string;
let sqlite: typeof import('../../main/database/sqlite');
let laudos: typeof import('../../main/services/laudo.service')['laudoService'];
let reps: typeof import('../../main/services/rep.service')['repService'];
let sessao: typeof import('../../main/services/auth-sessao.service')['authSessaoService'];

function chamar(canal: string, ...argumentos: unknown[]) {
  const handler = vi.mocked(ipcMain.handle).mock.calls.filter(([nome]) => nome === canal).at(-1)?.[1];
  if (!handler) throw new Error(`Handler ${canal} não registrado`);
  return handler(evento, ...argumentos);
}
const pasta = () => path.join(diretorio, 'imagens', 'laudos', laudoId);
const definirStatus = (status: string) => sqlite.executeNonQuery('UPDATE laudos SET status = ?', [status]);
const auditoria = () => sqlite.executeQuery<{ acao: string; usuario_id: string | null }>('SELECT * FROM logs_auditoria');

async function conferirPreservado(status: string) {
  expect(await laudos.findById(laudoId)).toMatchObject({ status });
  expect(await reps.findById('rep')).toMatchObject({ status: 'Em Andamento' });
  expect(fs.existsSync(path.join(pasta(), 'figura.png'))).toBe(true);
}

beforeEach(async () => {
  diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-exclusao-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  avisos.mockClear();
  vi.resetModules();
  const banco = await import('../../main/database/index');
  sqlite = await import('../../main/database/sqlite');
  await banco.setupDatabase();
  sessao = (await import('../../main/services/auth-sessao.service')).authSessaoService;
  laudos = (await import('../../main/services/laudo.service')).laudoService;
  reps = (await import('../../main/services/rep.service')).repService;
  (await import('../../main/ipc/handlers/laudo.handlers')).registerLaudoHandlers();
  (await import('../../main/ipc/handlers/rep.handlers')).registerRepHandlers();
  await sqlite.executeNonQuery("INSERT INTO users (id, nome, email, username, senha_hash) VALUES ('perito', 'Perito', 'perito@teste.local', 'perito', ?)", [await bcrypt.hash(SENHA, 4)]);
  await sqlite.executeNonQuery("INSERT INTO templates (id, nome) VALUES ('template', 'Template de teste')");
  await sqlite.executeNonQuery("INSERT INTO reps (id, numero, data_requisicao) VALUES ('rep', 'rep', '2026-10-26')");
  laudoId = (await laudos.criarLaudoInicial({ rep_id: 'rep', perito_id: 'perito', template_id: 'template' })).id;
  fs.mkdirSync(pasta(), { recursive: true });
  fs.writeFileSync(path.join(pasta(), 'figura.png'), 'imagem');
  sessao.iniciar(evento.sender.id, 'perito');
}, 30_000);

afterEach(async () => {
  vi.restoreAllMocks();
  sessao?.encerrar(evento.sender.id);
  await sqlite?.closeDatabase();
  fs.rmSync(diretorio, { recursive: true, force: true });
  vi.mocked(app.getPath).mockReset();
});

describe('exclusão de laudo e REP', () => {
  it('preserva laudo, status e imagens quando a gravação no banco falha', async () => {
    vi.spyOn(reps, 'updateStatus').mockResolvedValueOnce(null);
    expect((await chamar('laudo:delete', laudoId)).success).toBe(false);
    await conferirPreservado('Em andamento');

    vi.spyOn(laudos, 'delete').mockRejectedValueOnce(new Error('Banco indisponível'));
    expect((await chamar('laudo:delete', laudoId)).success).toBe(false);
    await conferirPreservado('Em andamento');

    vi.spyOn(reps, 'delete').mockRejectedValueOnce(new Error('Banco indisponível'));
    expect((await chamar('rep:delete', 'rep')).success).toBe(false);
    await conferirPreservado('Em andamento');
  });

  it('conclui a exclusão quando a pasta não pode ser apagada e não registra o caminho', async () => {
    vi.spyOn(fs.promises, 'rm').mockRejectedValueOnce(Object.assign(new Error(`EBUSY: ${pasta()}`), { code: 'EBUSY' }));
    expect((await chamar('laudo:delete', laudoId)).success).toBe(true);
    expect(await laudos.findById(laudoId)).toBeFalsy();
    expect(await reps.findById('rep')).toMatchObject({ status: 'Pendente' });
    expect(avisos).toHaveBeenCalledWith('Não foi possível remover as imagens do laudo excluído', { laudoId, codigo: 'EBUSY' });
  });

  it.each(['Concluído', 'Entregue'])('exige a senha correta para excluir laudo %s, também pela REP', async status => {
    await definirStatus(status);
    for (const [canal, id] of [['laudo:delete', laudoId], ['rep:delete', 'rep']]) {
      expect(await chamar(canal, id)).toMatchObject({ success: false, senhaRecusada: true, esperaMs: 0 });
      expect(await chamar(canal, id, { senha: SENHA })).toMatchObject({ success: false, senhaRecusada: true, esperaMs: 0 });
    }
    // As recusas acima não contam como tentativa; os dois canais compartilham a contagem.
    expect(await chamar('laudo:delete', laudoId, 'errada')).toMatchObject({ senhaRecusada: true, error: 'Senha incorreta.', esperaMs: 0 });
    expect(await chamar('rep:delete', 'rep', 'errada')).toMatchObject({ senhaRecusada: true, esperaMs: 0 });
    expect((await chamar('rep:delete', 'rep', 'errada')).esperaMs).toBeGreaterThan(9_000);
    expect(await chamar('laudo:delete', laudoId, SENHA)).toMatchObject({ success: false, senhaRecusada: true });
    await conferirPreservado(status);
  });

  it('exclui o laudo concluído e suas imagens com a senha correta', async () => {
    await definirStatus('Concluído');
    expect((await chamar('laudo:delete', laudoId, SENHA)).success).toBe(true);
    expect(await laudos.findById(laudoId)).toBeFalsy();
    expect(fs.existsSync(pasta())).toBe(false);
  });

  it('recusa sem a senha o laudo concluído enquanto a exclusão era processada', async () => {
    const buscar = laudos.findById.bind(laudos);
    let leituras = 0;
    const busca = vi.spyOn(laudos, 'findById').mockImplementation(async id => {
      const laudo = await buscar(id);
      leituras += 1;
      return laudo && leituras === 2 ? { ...laudo, status: 'Concluído' } : laudo;
    });
    expect(await chamar('laudo:delete', laudoId)).toMatchObject({ success: false, senhaRecusada: true });
    busca.mockRestore();
    await conferirPreservado('Em andamento');
  });

  it('exige sessão para excluir a REP e registra o autor, sem a senha', async () => {
    await definirStatus('Entregue');
    sessao.encerrar(evento.sender.id);
    expect((await chamar('rep:delete', 'rep', SENHA)).success).toBe(false);
    await conferirPreservado('Entregue');

    sessao.iniciar(evento.sender.id, 'perito');
    expect((await chamar('rep:delete', 'rep', SENHA)).success).toBe(true);
    expect(fs.existsSync(pasta())).toBe(false);
    await vi.waitFor(async () => {
      expect(await auditoria()).toContainEqual(expect.objectContaining({ acao: 'Requisição rep removida', usuario_id: 'perito' }));
    });
    expect(JSON.stringify(await auditoria())).not.toContain(SENHA);
  });
});

describe('status repetido do laudo', () => {
  it('mantém a data de conclusão e não audita de novo', async () => {
    expect((await chamar('laudo:updateStatus', laudoId, 'Concluído')).success).toBe(true);
    await vi.waitFor(async () => expect((await auditoria()).length).toBeGreaterThan(0));
    await sqlite.executeNonQuery("UPDATE laudos SET data_conclusao = '2020-01-01'");
    const registros = (await auditoria()).length;

    expect((await chamar('laudo:updateStatus', laudoId, 'Concluído')).success).toBe(true);
    expect((await laudos.findById(laudoId))?.data_conclusao).toContain('2020-01-01');
    // A fila do SQLite é única: uma auditoria nova já estaria gravada antes desta leitura.
    expect(await auditoria()).toHaveLength(registros);
  });
});
