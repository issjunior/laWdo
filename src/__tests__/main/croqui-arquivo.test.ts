const ambiente = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => Promise<unknown>>(),
  salvar: vi.fn(),
  abrir: vi.fn(),
  abrirExterno: vi.fn(),
  falharRename: false,
  log: vi.fn(),
  telas: [] as { thumbnail: { isEmpty: () => boolean; toPNG: () => Buffer } }[],
  falharCaptura: false,
}));

vi.mock('electron', () => ({
  app: { getPath: () => '', getVersion: () => '0.0.0', getAppPath: () => '' },
  ipcMain: { handle: (canal: string, handler: (...args: unknown[]) => Promise<unknown>) => { ambiente.handlers.set(canal, handler); } },
  BrowserWindow: { fromWebContents: () => ({ isDestroyed: () => false, minimize: vi.fn(), restore: vi.fn(), focus: vi.fn() }) },
  dialog: { showSaveDialog: ambiente.salvar, showOpenDialog: ambiente.abrir },
  shell: { openExternal: ambiente.abrirExterno },
  screen: { getAllDisplays: () => [{ size: { width: 1920, height: 1080 }, scaleFactor: 1.5 }] },
  desktopCapturer: { getSources: async () => { if (ambiente.falharCaptura) throw new Error('indisponível'); return ambiente.telas; } },
  systemPreferences: { getMediaAccessStatus: () => 'granted' },
}));
vi.mock('node:fs/promises', async importar => {
  const original = await importar<typeof import('node:fs/promises')>();
  const rename = (...args: Parameters<typeof original.rename>) => {
    if (!ambiente.falharRename) return original.rename(...args);
    ambiente.falharRename = false;
    return Promise.reject(Object.assign(new Error('destino ocupado'), { code: 'EBUSY' }));
  };
  return { ...original, rename, default: { ...original, rename } };
});
vi.mock('../../main/utils/logger.js', () => ({
  getLogger: () => ({ error: ambiente.log, warn: ambiente.log, info: ambiente.log, debug: ambiente.log }),
}));

import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerCroquiHandlers } from '../../main/ipc/handlers/croqui.handlers';
import { authSessaoService } from '../../main/services/auth-sessao.service';
import { urlDoMapa } from '../../main/services/croqui-captura.service';
import { croquiService, LIMITE_PROJETO_BYTES } from '../../main/services/croqui.service';

const documento = (id = 'doc-1') => ({ formato: 'lawdo-croqui' as const, versao: 1 as const, id, enquadramento: 'paisagem' as const, objetos: [] });
const evento = { sender: { id: 41 } };
const chamar = (canal: string, ...args: unknown[]) => ambiente.handlers.get(canal)!(evento, ...args);

/** Só o cabeçalho importa para a conferência de assinatura e dimensões. */
function png(largura: number, altura: number): Uint8Array {
  const bytes = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(largura, 16);
  bytes.writeUInt32BE(altura, 20);
  return new Uint8Array(bytes);
}

let pasta: string;
beforeAll(() => { registerCroquiHandlers(); });
beforeEach(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), 'lawdo-croqui-'));
  authSessaoService.iniciar(evento.sender.id, 'perito');
});
afterEach(async () => {
  ambiente.salvar.mockReset();
  ambiente.abrir.mockReset();
  ambiente.abrirExterno.mockReset();
  authSessaoService.encerrar(evento.sender.id);
  await rm(pasta, { recursive: true, force: true });
});
afterAll(() => { ambiente.handlers.clear(); });

describe('arquivo do projeto de croqui', () => {
  it('grava, reabre e não deixa temporário', async () => {
    const caminho = path.join(pasta, 'a.lawcroqui');
    await croquiService.salvar(caminho, documento());
    expect(await croquiService.ler(caminho)).toEqual(documento());
    expect(await readdir(pasta)).toEqual(['a.lawcroqui']);
  });

  it('preserva a última gravação válida quando a substituição falha', async () => {
    const caminho = path.join(pasta, 'a.lawcroqui');
    await croquiService.salvar(caminho, documento('antigo'));
    ambiente.falharRename = true;
    await expect(croquiService.salvar(caminho, documento('novo'))).rejects.toThrow('destino ocupado');
    expect((await croquiService.ler(caminho)).id).toBe('antigo');
    expect(await readdir(pasta)).toEqual(['a.lawcroqui']);
  });

  it.each([
    ['truncado', JSON.stringify(documento()).slice(0, 20), /incompleto/],
    ['alheio', '{"a":1}', /não é um projeto/],
    ['grande demais', ' '.repeat(LIMITE_PROJETO_BYTES + 1), /grande demais/],
  ])('recusa arquivo %s', async (_caso, conteudo, mensagem) => {
    const caminho = path.join(pasta, 'x.lawcroqui');
    await writeFile(caminho, conteudo);
    await expect(croquiService.ler(caminho)).rejects.toThrow(mensagem);
  });

  it('só exporta PNG com assinatura e dimensões do enquadramento', () => {
    expect(croquiService.prepararFigura(png(1890, 1417), 'paisagem').orientacao).toBe('paisagem');
    expect(croquiService.prepararFigura(png(1890, 2598), 'retrato').orientacao).toBe('retrato');
    expect(() => croquiService.prepararFigura(png(1890, 1417), 'retrato')).toThrow('enquadramento');
    expect(() => croquiService.prepararFigura(new Uint8Array(64), 'paisagem')).toThrow('enquadramento');
    expect(() => croquiService.prepararFigura('data:image/png', 'paisagem')).toThrow('inválida');
    expect(() => croquiService.prepararFigura(png(1890, 1417), 'quadrado')).toThrow('Enquadramento inválido');
  });

  it('aceita PNG recortado somente até o tamanho da folha', () => {
    expect(croquiService.prepararFigura(png(640, 480), 'paisagem', true).orientacao).toBe('paisagem');
    expect(() => croquiService.prepararFigura(png(640, 480), 'paisagem')).toThrow('enquadramento');
    expect(() => croquiService.prepararFigura(png(1890, 1418), 'paisagem', true)).toThrow('enquadramento');
    expect(() => croquiService.prepararFigura(png(0, 480), 'paisagem', true)).toThrow('enquadramento');
  });
});

describe('endereço do mapa', () => {
  it('monta somente HTTPS dos provedores conhecidos', () => {
    expect(urlDoMapa('google', -25.4284, -49.2733)).toMatch(/^https:\/\/www\.google\.com\/maps\/.*center=-25\.428400%2C-49\.273300/);
    expect(urlDoMapa('osm', 0, 0)).toMatch(/^https:\/\/www\.openstreetmap\.org\/\?mlat=0\.000000/);
  });

  it.each([
    ['https://exemplo.test', 0, 0], ['google', 91, 0], ['google', 0, 181], ['osm', Number.NaN, 0], ['osm', '1', 2],
  ])('recusa provedor %s com %s e %s', (provedor, latitude, longitude) => {
    expect(() => urlDoMapa(provedor, latitude, longitude)).toThrow('Informe uma latitude');
  });
});

describe('canais do croqui avulso', () => {
  it.each(['croqui:abrirMapa', 'croqui:capturarTela', 'croqui:abrir', 'croqui:salvar', 'croqui:exportarPng', 'croqui:exportarPdf'])(
    '%s exige sessão', async canal => {
      authSessaoService.encerrar(evento.sender.id);
      expect(await chamar(canal)).toEqual({ success: false, error: expect.stringContaining('login') });
      expect(ambiente.salvar).not.toHaveBeenCalled();
      expect(ambiente.abrir).not.toHaveBeenCalled();
      expect(ambiente.abrirExterno).not.toHaveBeenCalled();
    });

  it('reutiliza o destino escolhido e nunca recebe caminho do renderer', async () => {
    const caminho = path.join(pasta, 'b.lawcroqui');
    ambiente.salvar.mockResolvedValue({ canceled: false, filePath: caminho });
    expect(await chamar('croqui:salvar', documento('b'), false)).toEqual({ success: true, nomeArquivo: 'b.lawcroqui' });
    expect(await chamar('croqui:salvar', documento('b'), false)).toMatchObject({ success: true });
    expect(ambiente.salvar).toHaveBeenCalledTimes(1);
    await chamar('croqui:salvar', documento('outro'), false);
    expect(ambiente.salvar).toHaveBeenCalledTimes(2);
  });

  it('informa cancelamento sem gravar', async () => {
    ambiente.salvar.mockResolvedValue({ canceled: true });
    expect(await chamar('croqui:salvar', documento('c'), true)).toEqual({ success: false, canceled: true });
    ambiente.abrir.mockResolvedValue({ canceled: true, filePaths: [] });
    expect(await chamar('croqui:abrir')).toEqual({ success: false, canceled: true });
    expect(await readdir(pasta)).toEqual([]);
  });

  it('não abre diálogo para documento inválido', async () => {
    expect(await chamar('croqui:salvar', { formato: 'outro' }, false)).toMatchObject({ success: false });
    expect(ambiente.salvar).not.toHaveBeenCalled();
  });

  it('resume a falha de gravação sem expor o caminho', async () => {
    const caminho = path.join(pasta, 'd.lawcroqui');
    ambiente.salvar.mockResolvedValue({ canceled: false, filePath: caminho });
    ambiente.falharRename = true;
    const resposta = await chamar('croqui:salvar', documento('d'), true) as { error: string };
    expect(resposta.error).toBe('Não foi possível salvar o croqui. O arquivo está em uso ou sem permissão de acesso.');
    expect(JSON.stringify(ambiente.log.mock.calls)).not.toContain(path.basename(pasta));
  });

  it('não registra coordenadas quando o navegador não abre', async () => {
    ambiente.log.mockClear();
    ambiente.abrirExterno.mockRejectedValue(new Error('falha em https://maps/-25.428400'));
    expect(await chamar('croqui:abrirMapa', 'google', -25.4284, -49.2733)).toMatchObject({ success: false, error: expect.stringContaining('navegador') });
    expect(JSON.stringify(ambiente.log.mock.calls)).not.toContain('25.428');
  });

  it('exporta o PNG para o destino escolhido', async () => {
    const caminho = path.join(pasta, 'e.png');
    ambiente.salvar.mockResolvedValue({ canceled: false, filePath: caminho });
    expect(await chamar('croqui:exportarPng', png(1890, 1417), 'paisagem')).toEqual({ success: true, nomeArquivo: 'e.png' });
    expect(new Uint8Array(await readFile(caminho))).toEqual(png(1890, 1417));
  });

  it('devolve as telas capturadas ou orienta a alternativa', async () => {
    ambiente.telas = [{ thumbnail: { isEmpty: () => false, toPNG: () => Buffer.from('tela') } }];
    expect(await chamar('croqui:capturarTela')).toEqual({ success: true, telas: [{ nome: 'Tela 1', imagem: new Uint8Array(Buffer.from('tela')) }] });
    ambiente.falharCaptura = true;
    expect(await chamar('croqui:capturarTela')).toMatchObject({ success: false, error: expect.stringContaining('Win + Shift + S') });
    ambiente.falharCaptura = false;
  });
});
