const ambiente = vi.hoisted(() => ({
  diretorio: '',
  handlers: new Map<string, (...args: unknown[]) => Promise<unknown>>(),
  salvar: vi.fn(),
  abrir: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: () => ambiente.diretorio, getVersion: () => '0.0.0', getAppPath: () => ambiente.diretorio },
  ipcMain: { handle: (canal: string, handler: (...args: unknown[]) => Promise<unknown>) => { ambiente.handlers.set(canal, handler); } },
  BrowserWindow: { fromWebContents: () => ({}) },
  dialog: { showSaveDialog: ambiente.salvar, showOpenDialog: ambiente.abrir },
  nativeImage: { createFromBuffer: () => ({ isEmpty: () => true }) },
}));

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const documento = (id = 'doc-1') => ({ formato: 'lawdo-croqui', versao: 1, id, enquadramento: 'paisagem', objetos: [] });
const miniatura = 'data:image/jpeg;base64,QUJD';

let sqlite: typeof import('../../main/database/sqlite');
let banco: typeof import('../../main/database/index');
let croquis: typeof import('../../main/services/croqui-laudo.service')['croquiLaudoService'];
let modelos: typeof import('../../main/services/croqui-modelo.service')['croquiModeloService'];

async function inicializar() {
  vi.resetModules();
  banco = await import('../../main/database/index');
  sqlite = await import('../../main/database/sqlite');
  await banco.setupDatabase();
  croquis = (await import('../../main/services/croqui-laudo.service')).croquiLaudoService;
  modelos = (await import('../../main/services/croqui-modelo.service')).croquiModeloService;
}

const criarUsuario = (id: string) => sqlite.executeNonQuery(
  'INSERT INTO users (id, nome, email, username, senha_hash) VALUES (?, ?, ?, ?, ?)', [id, id, `${id}@local.invalid`, id, 'hash']);

beforeEach(async () => {
  ambiente.diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-croqui-laudo-'));
  ambiente.handlers.clear();
  await inicializar();
  await criarUsuario('perito');
  await sqlite.executeNonQuery("INSERT INTO tipos_exame (id, codigo, nome) VALUES ('tipo', 'TESTE', 'Exame de teste')");
  await sqlite.executeNonQuery("INSERT INTO templates (id, nome, tipo_exame_id) VALUES ('template', 'Modelo', 'tipo')");
  await sqlite.executeNonQuery("INSERT INTO secoes_template (id, template_id, nome, ordem, conteudo) VALUES ('secao', 'template', 'Seção', 1, '')");
  await sqlite.executeNonQuery("INSERT INTO reps (id, numero, tipo_exame_id, data_requisicao, usuario_id) VALUES ('rep', 'TESTE/2026', 'tipo', '2026-12-20', 'perito')");
  const laudos = (await import('../../main/services/laudo.service')).laudoService;
  const laudo = await laudos.criarLaudoInicial({ rep_id: 'rep', perito_id: 'perito', template_id: 'template' });
  await sqlite.executeNonQuery("UPDATE laudos SET id = 'laudo', conteudo = '' WHERE id = ?", [laudo.id]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await sqlite?.closeDatabase();
  await rm(ambiente.diretorio, { recursive: true, force: true });
});

const linhas = (tabela: 'croquis_laudo' | 'croqui_figuras' | 'croqui_modelos') => sqlite.executeQuery<Record<string, unknown>>(`SELECT * FROM ${tabela}`);

describe('rascunho do croqui no laudo', () => {
  it('versiona somente quando o conteúdo muda e recusa gravação atrasada', async () => {
    const criado = await croquis.criar('laudo', ' Croqui 1 ', documento());
    expect(criado).toMatchObject({ nome: 'Croqui 1', revisao: 1, figuras: [] });
    expect((await croquis.salvar('laudo', criado.id, 1, 'Croqui 1', documento())).revisao).toBe(1);
    expect((await croquis.salvar('laudo', criado.id, 1, 'Croqui 1', documento('doc-2'))).revisao).toBe(2);
    await expect(croquis.salvar('laudo', criado.id, 1, 'Croqui 1', documento('doc-3'))).rejects.toThrow('mudou desde a abertura');
    expect((await croquis.obter('laudo', criado.id)).documento.id).toBe('doc-2');
  });

  it('mantém cópias independentes e exclui uma sem afetar a outra', async () => {
    const a = await croquis.criar('laudo', 'A', documento('a'));
    const b = await croquis.criar('laudo', 'B', documento('b'));
    await croquis.registrarFigura('laudo', b.id, 'img-b', 1);
    await croquis.salvar('laudo', b.id, 1, 'B', documento('b-editado'));
    expect((await croquis.obter('laudo', a.id)).revisao).toBe(1);
    expect((await croquis.listar('laudo')).map(item => [item.nome, item.revisao, item.figuras])).toEqual([
      ['A', 1, []], ['B', 2, [{ imagemId: 'img-b', revisao: 1 }]],
    ]);
    await croquis.excluir('laudo', b.id);
    expect(await linhas('croqui_figuras')).toEqual([]);
    expect(await croquis.listar('laudo')).toHaveLength(1);
  });

  it('recusa identificadores, nomes e documentos inválidos', async () => {
    await expect(croquis.listar("laudo' OR 1=1")).rejects.toThrow('Laudo inválido');
    await expect(croquis.criar('laudo', '  ', documento())).rejects.toThrow('nome');
    await expect(croquis.criar('laudo', 'A', { formato: 'outro' })).rejects.toThrow('não é um projeto');
    await expect(croquis.criar('inexistente', 'A', documento())).rejects.toThrow('Laudo não encontrado');
    expect(await linhas('croquis_laudo')).toEqual([]);
  });

  it('não permite alterar croquis de um laudo concluído', async () => {
    const criado = await croquis.criar('laudo', 'A', documento());
    await sqlite.executeNonQuery("UPDATE laudos SET status = 'Concluído' WHERE id = 'laudo'");
    for (const operacao of [
      croquis.criar('laudo', 'B', documento()), croquis.salvar('laudo', criado.id, 1, 'A', documento('x')),
      croquis.excluir('laudo', criado.id), croquis.registrarFigura('laudo', criado.id, 'img', 1),
    ]) await expect(operacao).rejects.toThrow('concluído');
  });

  it('avisa quando o rascunho gravado está danificado', async () => {
    const criado = await croquis.criar('laudo', 'A', documento());
    await sqlite.executeNonQuery("UPDATE croquis_laudo SET documento_json = '{' WHERE id = ?", [criado.id]);
    await expect(croquis.obter('laudo', criado.id)).rejects.toThrow('danificado');
  });
});

describe('canais dos croquis do laudo', () => {
  it('exigem sessão e não expõem erros internos', async () => {
    const { registerCroquiLaudoHandlers } = await import('../../main/ipc/handlers/croqui-laudo.handlers');
    const { authSessaoService } = await import('../../main/services/auth-sessao.service');
    registerCroquiLaudoHandlers();
    const evento = { sender: { id: 7 } };
    for (const canal of ['listar', 'obter', 'criar', 'salvar', 'excluir', 'registrarFigura']) {
      expect(await ambiente.handlers.get(`croqui-laudo:${canal}`)!(evento, 'laudo')).toEqual({ success: false, error: expect.stringContaining('login') });
    }
    authSessaoService.iniciar(7, 'perito');
    vi.spyOn(croquis, 'listar').mockRejectedValueOnce(new Error('SQLITE_ERROR: tabela interna'));
    expect(await ambiente.handlers.get('croqui-laudo:listar')!(evento, 'laudo'))
      .toEqual({ success: false, error: 'Não foi possível listar o croqui. Tente novamente.' });
  });
});

describe('painel de figuras', () => {
  it('não devolve ao painel versões antigas de um croqui', async () => {
    const imagens = await import('../../main/services/imagem-laudo.service');
    const criado = await croquis.criar('laudo', 'A', documento());
    for (const [id, revisao] of [['v1', 1], ['v2', 2]] as const) {
      await sqlite.executeNonQuery(`INSERT INTO imagens_laudo (id, laudo_id, nome_arquivo, caminho_relativo, mime_type, tamanho, sha256, disponivel_painel)
        VALUES (?, 'laudo', ?, ?, 'image/png', 1, 'x', 0)`, [id, `${id}.png`, `imagens/laudos/laudo/${id}.png`]);
      await croquis.registrarFigura('laudo', criado.id, id, revisao);
    }
    const noPainel = async () => (await sqlite.executeQuery<{ id: string }>('SELECT id FROM imagens_laudo WHERE disponivel_painel = 1 ORDER BY id')).map(item => item.id);

    await imagens.reconciliarImagensLaudo('laudo', '<figure data-image-id="v2"><img></figure>');
    expect(await noPainel()).toEqual([]);
    await imagens.reconciliarImagensLaudo('laudo', '<p>sem figura</p>');
    expect(await noPainel()).toEqual(['v2']);
    await imagens.reconciliarImagensLaudo('laudo', '<figure data-image-id="v1"><img></figure>');
    expect(await noPainel()).toEqual([]);
  });
});

describe('conclusão do laudo', () => {
  async function preparar() {
    const { authSessaoService } = await import('../../main/services/auth-sessao.service');
    const reps = (await import('../../main/services/rep.service')).repService;
    (await import('../../main/ipc/handlers/laudo.handlers')).registerLaudoHandlers();
    authSessaoService.iniciar(9, 'perito');
    const criado = await croquis.criar('laudo', 'A', documento());
    await croquis.registrarFigura('laudo', criado.id, 'fora-do-banco', 1);
    const concluir = () => ambiente.handlers.get('laudo:updateStatus')!({ sender: { id: 9 } }, 'laudo', 'Concluído');
    return { concluir, reps };
  }

  it('mantém cenas e vínculos quando a conclusão falha', async () => {
    const { concluir, reps } = await preparar();
    vi.spyOn(reps, 'updateStatus').mockResolvedValueOnce(null);
    expect(await concluir()).toMatchObject({ success: false });
    expect(await linhas('croquis_laudo')).toHaveLength(1);
    expect(await linhas('croqui_figuras')).toHaveLength(1);
    expect(await sqlite.executeQuery('SELECT status FROM laudos')).toEqual([{ status: 'Em andamento' }]);
  });

  it('descarta os croquis editáveis junto com a conclusão', async () => {
    const { concluir } = await preparar();
    expect(await concluir()).toMatchObject({ success: true });
    expect(await linhas('croquis_laudo')).toEqual([]);
    expect(await linhas('croqui_figuras')).toEqual([]);
  });
});

describe('BKP do laudo com croquis', () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1sAAAAASUVORK5CYII=', 'base64');

  async function preparar() {
    const servico = await import('../../main/services/laudo-bkp.service');
    const relativo = 'imagens/laudos/laudo/figura.png';
    const { mkdir } = await import('node:fs/promises');
    await mkdir(path.join(ambiente.diretorio, 'imagens/laudos/laudo'), { recursive: true });
    await writeFile(path.join(ambiente.diretorio, relativo), PNG);
    await sqlite.executeNonQuery(`INSERT INTO imagens_laudo (id, laudo_id, nome_arquivo, caminho_relativo, mime_type, tamanho, sha256)
      VALUES ('figura', 'laudo', 'figura.png', ?, 'image/png', ?, ?)`, [relativo, PNG.length, createHash('sha256').update(PNG).digest('hex')]);
    await sqlite.executeNonQuery("UPDATE laudos SET conteudo = ? WHERE id = 'laudo'", ['<figure data-image-id="figura"><img></figure>']);
    const arquivo = path.join(ambiente.diretorio, 'caso.bkp');
    const exportar = () => servico.exportarPacoteLaudo('laudo', arquivo);
    let extracao = 0;
    const importar = async () => {
      const destino = path.join(ambiente.diretorio, `extraido-${++extracao}`);
      const pacote = await servico.lerPacoteLaudo(arquivo, destino);
      const previa = await servico.analisarConflitosBkp(pacote, destino);
      return servico.importarBkpLaudo(pacote, destino, 'perito', previa.identidade, true);
    };
    return { exportar, importar, arquivo };
  }

  it('restaura o rascunho e religa a figura à imagem recriada', async () => {
    const { exportar, importar } = await preparar();
    const criado = await croquis.criar('laudo', 'A', documento('origem'));
    await croquis.registrarFigura('laudo', criado.id, 'figura', 1);
    await croquis.salvar('laudo', criado.id, 1, 'A', documento('pendente'));
    await exportar();
    await croquis.salvar('laudo', criado.id, 2, 'A', documento('depois-do-bkp'));

    await importar();

    const [restaurado, ...outros] = await croquis.listar('laudo');
    expect(outros).toEqual([]);
    expect(restaurado).toMatchObject({ nome: 'A', revisao: 2 });
    expect(restaurado.id).not.toBe(criado.id);
    expect((await croquis.obter('laudo', restaurado.id)).documento.id).toBe('pendente');
    const [imagem] = await sqlite.executeQuery<{ id: string }>('SELECT id FROM imagens_laudo');
    expect(imagem.id).not.toBe('figura');
    expect(restaurado.figuras).toEqual([{ imagemId: imagem.id, revisao: 1 }]);
  });

  it('preserva os rascunhos locais ao importar um pacote sem croquis', async () => {
    const { exportar, importar } = await preparar();
    await exportar();
    await croquis.criar('laudo', 'Local', documento());
    await importar();
    expect((await croquis.listar('laudo')).map(item => item.nome)).toEqual(['Local']);
  });

  it('não recria nem conserva croquis ao importar um laudo concluído', async () => {
    const { exportar, importar } = await preparar();
    await croquis.criar('laudo', 'A', documento());
    await sqlite.executeNonQuery("UPDATE laudos SET status = 'Concluído', data_conclusao = '2026-12-21' WHERE id = 'laudo'");
    await exportar();
    await importar();
    expect(await linhas('croquis_laudo')).toEqual([]);
  });

  it('recusa um croqui inválido dentro do pacote', async () => {
    const { exportar, arquivo } = await preparar();
    await croquis.criar('laudo', 'A', documento());
    await sqlite.executeNonQuery("UPDATE croquis_laudo SET documento_json = '{\"formato\":\"outro\"}'");
    await expect(exportar()).rejects.toThrow('não é um projeto');
    await expect(readFile(arquivo)).rejects.toThrow();
  });
});

describe('biblioteca de modelos', () => {
  it('é pessoal, não repete nome e sobrevive à conclusão do laudo', async () => {
    await criarUsuario('outro');
    const salvo = await modelos.salvar('perito', 'Cruzamento', documento(), miniatura);
    await expect(modelos.salvar('perito', ' Cruzamento ', documento(), miniatura)).rejects.toThrow('Já existe');
    await expect(modelos.salvar('outro', 'Cruzamento', documento(), miniatura)).resolves.toMatchObject({ nome: 'Cruzamento' });
    await expect(modelos.obter('outro', salvo.id)).rejects.toThrow('não está mais');
    await expect(modelos.excluir('outro', salvo.id)).rejects.toThrow('não está mais');
    await croquis.descartarDoLaudo('laudo');
    expect(await modelos.listar('perito')).toEqual([salvo]);
  });

  it('recusa miniatura que não seja JPEG em data URI', async () => {
    for (const invalida of ['https://exemplo.test/a.jpg', 'data:image/svg+xml;base64,QUJD', '']) {
      await expect(modelos.salvar('perito', 'A', documento(), invalida)).rejects.toThrow('miniatura');
    }
  });

  it('exporta, importa sem gravar e recusa arquivo alheio', async () => {
    const salvo = await modelos.salvar('perito', 'T oblíquo', documento('m'), miniatura);
    const caminho = path.join(ambiente.diretorio, 't.lawmodelo');
    await modelos.exportar('perito', salvo.id, caminho);
    expect(await modelos.lerArquivo(caminho)).toEqual({ nome: 'T oblíquo', documento: documento('m') });
    expect(await linhas('croqui_modelos')).toHaveLength(1);
    await writeFile(caminho, JSON.stringify(documento()));
    await expect(modelos.lerArquivo(caminho)).rejects.toThrow('não é um modelo');
    await writeFile(caminho, '{');
    await expect(modelos.lerArquivo(caminho)).rejects.toThrow('não é um modelo');
  });

  it('não grava se a sessão mudar enquanto o diálogo está aberto', async () => {
    const { registerCroquiModeloHandlers } = await import('../../main/ipc/handlers/croqui-modelo.handlers');
    const { authSessaoService } = await import('../../main/services/auth-sessao.service');
    registerCroquiModeloHandlers();
    await criarUsuario('outro');
    const salvo = await modelos.salvar('perito', 'A', documento(), miniatura);
    const caminho = path.join(ambiente.diretorio, 'a.lawmodelo');
    authSessaoService.iniciar(5, 'perito');
    ambiente.salvar.mockImplementationOnce(async () => {
      authSessaoService.iniciar(5, 'outro');
      return { canceled: false, filePath: caminho };
    });
    const exportar = () => ambiente.handlers.get('croqui-modelo:exportarArquivo')!({ sender: { id: 5 } }, salvo.id);
    expect(await exportar()).toEqual({ success: false, error: 'A sessão foi alterada.' });
    await expect(readFile(caminho)).rejects.toThrow();
  });
});

describe('migrations 54 e 55', () => {
  it('criam as tabelas do croqui em um banco da versão 53 sem perder dados', async () => {
    for (const tabela of ['croqui_figuras', 'croquis_laudo', 'croqui_modelos']) await sqlite.executeNonQuery(`DROP TABLE ${tabela}`);
    await sqlite.executeNonQuery('DELETE FROM schema_version');
    await sqlite.executeNonQuery('INSERT INTO schema_version (version) VALUES (53)');
    await sqlite.closeDatabase();

    await inicializar();

    expect(await banco.getSchemaVersion()).toBe(banco.CURRENT_SCHEMA_VERSION);
    expect(await sqlite.executeQuery('SELECT id FROM laudos')).toEqual([{ id: 'laudo' }]);
    await expect(croquis.criar('laudo', 'A', documento())).resolves.toMatchObject({ revisao: 1 });
    await expect(modelos.salvar('perito', 'A', documento(), miniatura)).resolves.toMatchObject({ nome: 'A' });
  });
});
