import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, shell } from 'electron';
import { recuperacaoAtualizacaoService } from '../../main/services/recuperacao-atualizacao.service';
import { AtualizacaoService } from '../../main/services/atualizacao.service';
import type { ArtefatoAtualizacao, AtualizacaoDisponivel, EstadoAtualizacao, ManifestoAtualizacao, PlataformaAtualizacao } from '../../shared/atualizacao/atualizacao.types';

const mocks = vi.hoisted(() => ({ verificarAssinatura: vi.fn(() => true), buscar: vi.fn(), iniciarProcesso: vi.fn(() => ({ unref: vi.fn() })) }));

vi.mock('node:child_process', async importarOriginal => ({
  ...await importarOriginal<typeof import('node:child_process')>(),
  spawn: mocks.iniciarProcesso,
}));

vi.mock('../../main/utils/rede-externa.js', async importarOriginal => ({
  ...await importarOriginal<typeof import('../../main/utils/rede-externa')>(),
  buscarRedeExterna: mocks.buscar,
}));

vi.mock('node:crypto', async importarOriginal => ({
  ...await importarOriginal<typeof import('node:crypto')>(),
  verify: mocks.verificarAssinatura,
}));

const assinaturaValidaTeste = Buffer.alloc(64).toString('base64');

function criarManifestoAssinado(atualizacao: AtualizacaoDisponivel): { manifesto: ManifestoAtualizacao; assinatura: string } {
  return {
    manifesto: {
      versaoManifesto: 1,
      versao: atualizacao.versao,
      commit: 'a'.repeat(40),
      dataPublicacao: atualizacao.dataPublicacao,
      canais: ['stable'],
      versaoSchema: atualizacao.versaoSchema,
      requerBackupCompletoImagens: atualizacao.requerBackupCompletoImagens,
      notas: atualizacao.notas,
      artefatos: [atualizacao.artefato],
    },
    assinatura: assinaturaValidaTeste,
  };
}

function obterPlataformaAtualizacaoTeste(): PlataformaAtualizacao {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'macos';
  return 'linux';
}

function criarArtefatoCompativelComRunner(nome: string, tamanho: number, hashSha256: string): ArtefatoAtualizacao {
  const plataforma = obterPlataformaAtualizacaoTeste();

  return {
    plataforma,
    arquitetura: process.arch === 'arm64' ? 'arm64' : 'x64',
    formato: plataforma === 'windows' ? 'nsis' : plataforma === 'macos' ? 'dmg' : 'AppImage',
    canal: 'stable',
    nome,
    tamanho,
    hashSha256,
    url: 'https://example.invalid/arquivo',
  };
}

function prepararDownload(conteudo: Buffer, tamanho = conteudo.length) {
  const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-download-atualizacao-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  const service = new AtualizacaoService();
  const interno = service as unknown as { estado: EstadoAtualizacao; atualizacaoDisponivel: AtualizacaoDisponivel };
  interno.estado = 'disponivel';
  interno.atualizacaoDisponivel = {
    versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
    requerBackupCompletoImagens: false,
    artefato: criarArtefatoCompativelComRunner('laWdo-0.1.2-setup.exe', tamanho, createHash('sha256').update(conteudo).digest('hex')),
  };
  const parcial = path.join(diretorio, 'atualizacoes', 'laWdo-0.1.2-setup.exe.parcial');
  return { diretorio, service, parcial };
}

function prepararInstalacaoWindows() {
  const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-instalador-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  const nome = 'laWdo-0.1.2-setup.exe';
  const conteudo = Buffer.from('instalador validado');
  fs.mkdirSync(path.join(diretorio, 'atualizacoes'), { recursive: true });
  const caminhoDownload = path.join(diretorio, 'atualizacoes', nome);
  fs.writeFileSync(caminhoDownload, conteudo);
  const atualizacao: AtualizacaoDisponivel = {
    versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
    requerBackupCompletoImagens: false,
    artefato: { plataforma: 'windows', arquitetura: process.arch === 'arm64' ? 'arm64' : 'x64', formato: 'nsis', canal: 'stable', nome, tamanho: conteudo.length, hashSha256: createHash('sha256').update(conteudo).digest('hex'), url: 'https://example.invalid/arquivo' },
  };
  const service = new AtualizacaoService();
  Object.assign(service as unknown as Record<string, unknown>, { estado: 'baixada', caminhoDownload, atualizacaoDisponivel: atualizacao });
  return { diretorio, service, atualizacao };
}

// Entrega um pedaço e fica parado até o signal abortar, como uma conexão travada.
function respostaTravada(sinal: AbortSignal, parte: string): Response {
  return new Response(new ReadableStream({
    start(controlador) {
      controlador.enqueue(new TextEncoder().encode(parte));
      sinal.addEventListener('abort', () => controlador.error(new Error('net::ERR_FAILED')));
    },
  }));
}

// No Linux o artefato escolhido depende do formato da instalação.
beforeEach(() => {
  vi.stubEnv('APPIMAGE', '/opt/laWdo.AppImage');
});

afterEach(() => {
  vi.unstubAllEnvs();
  mocks.buscar.mockReset();
  mocks.verificarAssinatura.mockReset();
  mocks.verificarAssinatura.mockReturnValue(true);
});

describe('AtualizacaoService', () => {
  it('deve iniciar em estado ocioso', () => {
    const service = new AtualizacaoService();

    expect(service.obterEstado()).toMatchObject({
      estado: 'ociosa',
      versaoInstalada: '0.1.0-test',
    });
  });

  it('deve registrar falha amigável quando o índice não estiver disponível', async () => {
    mocks.buscar.mockImplementation(async () => new Response('<html></html>', { status: 404, headers: { 'Content-Type': 'text/html' } }));
    const service = new AtualizacaoService();

    const estado = await service.verificar(true);

    expect(estado.estado).toBe('falhou');
    expect(estado.falha).toMatchObject({
      codigo: 'RECURSO_INDISPONIVEL',
      etapa: 'verificacao',
      acaoSugerida: 'verificar',
    });
    expect(estado.falha?.mensagem).not.toContain('Índice de atualização indisponível');
  });

  it('deve explicar falha de rede sem expor a mensagem bruta nem o endereço', async () => {
    mocks.buscar.mockRejectedValue(new Error('net::ERR_NAME_NOT_RESOLVED em https://example.invalid/indice'));
    const service = new AtualizacaoService();

    const estado = await service.verificar(true);

    expect(estado.falha).toMatchObject({
      codigo: 'REDE_INDISPONIVEL',
      mensagem: expect.stringContaining('não conseguiu acessar o servidor de atualizações'),
      detalheTecnico: expect.stringContaining('ERR_NAME_NOT_RESOLVED'),
    });
    expect(estado.falha?.mensagem).not.toContain('net::');
    expect(estado.falha?.detalheTecnico).not.toContain('example.invalid');
  });

  it.each([
    ['HTML com HTTP 200', 200],
    ['HTML com HTTP 403', 403],
  ])('trata manifesto substituído pela rede (%s) como rede indisponível', async (_cenario, status) => {
    mocks.buscar.mockImplementation(async () => new Response('<html>bloqueado</html>', { status, headers: { 'Content-Type': 'text/html' } }));
    const service = new AtualizacaoService();

    const estado = await service.verificar(true);

    expect(estado.falha?.codigo).toBe('REDE_INDISPONIVEL');
  });

  it('trata HTTP 407 como proxy que exige autenticação, mesmo com corpo HTML', async () => {
    mocks.buscar.mockImplementation(async () => new Response('<html>proxy</html>', { status: 407, headers: { 'Content-Type': 'text/html' } }));
    const service = new AtualizacaoService();

    const estado = await service.verificar(true);

    expect(estado.falha).toMatchObject({ codigo: 'PROXY_AUTENTICACAO', etapa: 'verificacao' });
  });

  it.each([
    ['antes da resposta', () => mocks.buscar.mockRejectedValue(new Error('net::ERR_CONNECTION_RESET')), 'REDE_INDISPONIVEL'],
    ['durante o corpo', () => mocks.buscar.mockResolvedValue(new Response(new ReadableStream({
      start(controlador) { controlador.error(new Error('net::ERR_CONTENT_LENGTH_MISMATCH')); },
    }))), 'DOWNLOAD_INTERROMPIDO'],
  ])('classifica falha de rede %s do download e remove o parcial', async (_cenario, simular, codigo) => {
    const { diretorio, service, parcial } = prepararDownload(Buffer.from('pacote'));
    simular();

    const estado = await service.baixar();

    expect(estado.falha?.codigo).toBe(codigo);
    expect(fs.existsSync(parcial)).toBe(false);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('interrompe download que excede o tamanho do manifesto e remove o parcial', async () => {
    const { diretorio, service, parcial } = prepararDownload(Buffer.from('pacote maior'), 4);
    let sinal: AbortSignal | undefined;
    mocks.buscar.mockImplementation(async (_url: string, opcoes: { signal: AbortSignal }) => {
      sinal = opcoes.signal;
      return respostaTravada(opcoes.signal, 'pacote maior');
    });

    const estado = await service.baixar();

    expect(estado.falha?.codigo).toBe('INTEGRIDADE_INVALIDA');
    expect(sinal?.aborted).toBe(true);
    expect(fs.existsSync(parcial)).toBe(false);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('encerra download parado por inatividade e remove o parcial', async () => {
    const { diretorio, service, parcial } = prepararDownload(Buffer.from('pacote completo'));
    mocks.buscar.mockImplementation(async (_url: string, opcoes: { signal: AbortSignal }) => respostaTravada(opcoes.signal, 'pac'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const download = service.baixar();
      await vi.advanceTimersByTimeAsync(91_000);
      const estado = await download;

      expect(estado.falha).toMatchObject({ codigo: 'TEMPO_ESGOTADO', acaoSugerida: 'baixar' });
      expect(fs.existsSync(parcial)).toBe(false);
    } finally {
      vi.useRealTimers();
      fs.rmSync(diretorio, { recursive: true, force: true });
    }
  });

  it('deve recusar download sem uma atualização disponível', async () => {
    const service = new AtualizacaoService();

    await expect(service.baixar()).rejects.toThrow('Não há atualização disponível para download.');
  });

  it('deve publicar progresso crescente durante o download e a validação', async () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-progresso-atualizacao-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    const conteudo = Buffer.from('pacote de atualização válido');
    const service = new AtualizacaoService();
    const interno = service as unknown as {
      estado: EstadoAtualizacao;
      atualizacaoDisponivel: AtualizacaoDisponivel;
      manifestoAssinado: { manifesto: ManifestoAtualizacao; assinatura: string };
    };
    interno.estado = 'disponivel';
    interno.atualizacaoDisponivel = {
      versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
      requerBackupCompletoImagens: false,
      artefato: {
        plataforma: 'windows', arquitetura: 'x64', formato: 'nsis', canal: 'stable', nome: 'laWdo-0.1.2-setup.exe',
        tamanho: conteudo.length, hashSha256: createHash('sha256').update(conteudo).digest('hex'), url: 'https://example.invalid/arquivo',
      },
    };
    interno.manifestoAssinado = criarManifestoAssinado(interno.atualizacaoDisponivel);
    const percentuais: number[] = [];
    service.onProgresso(progresso => percentuais.push(progresso.percentual));
    mocks.buscar.mockResolvedValue(new Response(conteudo));

    const estado = await service.baixar();

    expect(estado.estado).toBe('baixada');
    expect(percentuais[0]).toBe(0);
    expect(percentuais.at(-1)).toBe(100);
    expect(percentuais.every((valor, indice) => indice === 0 || valor >= percentuais[indice - 1])).toBe(true);
    expect(fs.existsSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'))).toBe(true);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('deve restaurar o pacote validado após reiniciar o aplicativo', () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-pacote-pronto-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    const plataforma = obterPlataformaAtualizacaoTeste();
    const nome = plataforma === 'windows' ? 'laWdo-0.1.2-setup.exe' : plataforma === 'macos' ? 'laWdo-0.1.2.dmg' : 'laWdo-0.1.2.AppImage';
    const conteudo = Buffer.from('instalador validado');
    const hashSha256 = createHash('sha256').update(conteudo).digest('hex');
    const diretorioAtualizacoes = path.join(diretorio, 'atualizacoes');
    fs.mkdirSync(diretorioAtualizacoes, { recursive: true });
    fs.writeFileSync(path.join(diretorioAtualizacoes, nome), conteudo);
    const atualizacao: AtualizacaoDisponivel = {
      versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
      requerBackupCompletoImagens: false,
      artefato: criarArtefatoCompativelComRunner(nome, conteudo.length, hashSha256),
    };
    fs.writeFileSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'), JSON.stringify(criarManifestoAssinado(atualizacao)));

    const service = new AtualizacaoService();

    expect(service.obterEstado()).toMatchObject({ estado: 'baixada', atualizacaoDisponivel: { versao: '0.1.2' } });
    expect(mocks.verificarAssinatura).toHaveBeenCalledTimes(1);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('descarta o pacote alterado depois do reinício', () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-pacote-modificado-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    const plataforma = obterPlataformaAtualizacaoTeste();
    const nome = plataforma === 'windows' ? 'laWdo-0.1.2-setup.exe' : plataforma === 'macos' ? 'laWdo-0.1.2.dmg' : 'laWdo-0.1.2.AppImage';
    const conteudoOriginal = Buffer.from('instalador validado');
    const diretorioAtualizacoes = path.join(diretorio, 'atualizacoes');
    fs.mkdirSync(diretorioAtualizacoes, { recursive: true });
    fs.writeFileSync(path.join(diretorioAtualizacoes, nome), Buffer.from('instalador adulterado'));
    const atualizacao: AtualizacaoDisponivel = {
      versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
      requerBackupCompletoImagens: false,
      artefato: criarArtefatoCompativelComRunner(nome, conteudoOriginal.length, createHash('sha256').update(conteudoOriginal).digest('hex')),
    };
    fs.writeFileSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'), JSON.stringify(criarManifestoAssinado(atualizacao)));

    const service = new AtualizacaoService();

    expect(service.obterEstado().estado).toBe('ociosa');
    expect(fs.existsSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'))).toBe(false);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('descarta pacote persistido sem uma assinatura válida após reiniciar', () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-pacote-adulterado-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    fs.writeFileSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'), JSON.stringify({ atualizacao: {} }));

    const service = new AtualizacaoService();

    expect(service.obterEstado().estado).toBe('ociosa');
    expect(fs.existsSync(path.join(diretorio, 'atualizacao-pacote-pronto.json'))).toBe(false);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('não executa uma atualização agendada sem manifesto assinado após reiniciar', async () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-pendencia-adulterada-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    fs.writeFileSync(path.join(diretorio, 'atualizacao-pendente.json'), JSON.stringify({
      formato: 'nsis', nome: 'laWdo-0.1.2-setup.exe', tamanho: 1, hashSha256: 'a'.repeat(64), versao: '0.1.2',
    }));

    const service = new AtualizacaoService();

    await expect(service.processarPendenciaInicializacao()).resolves.toBe(false);
    expect(shell.openPath).not.toHaveBeenCalled();
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('instala silenciosamente no Windows somente depois de o aplicativo encerrar', async () => {
    const { diretorio, service } = prepararInstalacaoWindows();
    const etapas: string[] = [];
    service.onProgresso(progresso => etapas.push(progresso.etapa));
    const preparar = vi.spyOn(recuperacaoAtualizacaoService, 'preparar').mockImplementation(async (_versao, aoProgredir) => {
      aoProgredir?.(1, 2);
      aoProgredir?.(2, 2);
      return {} as Awaited<ReturnType<typeof recuperacaoAtualizacaoService.preparar>>;
    });

    const estado = await service.instalarAgora(async () => undefined);

    expect(estado.estado).toBe('concluida');
    expect([...new Set(etapas)]).toEqual(['confirmando', 'backup', 'conferindo_pacote', 'reiniciando']);
    expect(app.quit).toHaveBeenCalled();
    expect(mocks.iniciarProcesso).not.toHaveBeenCalled();
    const aoSair = vi.mocked(app.once).mock.calls.at(-1)?.[1] as () => void;
    aoSair();
    expect(mocks.iniciarProcesso).toHaveBeenCalledWith(expect.stringContaining('setup.exe'), ['/S', '--updated', '--force-run'], expect.objectContaining({ detached: true }));
    preparar.mockRestore();
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('desiste do instalador quando o fechamento é cancelado', async () => {
    const { diretorio, service } = prepararInstalacaoWindows();
    const preparar = vi.spyOn(recuperacaoAtualizacaoService, 'preparar').mockResolvedValue({} as Awaited<ReturnType<typeof recuperacaoAtualizacaoService.preparar>>);
    const estados: EstadoAtualizacao[] = [];
    await service.instalarAgora(async () => undefined);
    service.onEstado(estado => estados.push(estado.estado));

    service.cancelarInstalacaoPendente();

    expect(app.removeListener).toHaveBeenCalledWith('quit', expect.any(Function));
    expect(estados).toEqual(['baixada']);
    preparar.mockRestore();
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('informa falha de backup e mantém o aplicativo aberto', async () => {
    const { diretorio, service } = prepararInstalacaoWindows();
    const preparar = vi.spyOn(recuperacaoAtualizacaoService, 'preparar').mockRejectedValue(new Error('ENOENT'));
    vi.mocked(app.quit).mockClear();

    const estado = await service.instalarAgora(async () => undefined);

    expect(estado.falha).toMatchObject({ codigo: 'BACKUP_FALHOU', acaoSugerida: 'instalar' });
    expect(app.quit).not.toHaveBeenCalled();
    preparar.mockRestore();
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('preserva o pacote já baixado ao verificar novamente a mesma versão', async () => {
    const { diretorio, service, atualizacao } = prepararInstalacaoWindows();
    const plataforma = obterPlataformaAtualizacaoTeste();
    const formato = plataforma === 'windows' ? 'nsis' : plataforma === 'macos' ? 'dmg' : 'AppImage';
    const { manifesto, assinatura } = criarManifestoAssinado({ ...atualizacao, artefato: { ...atualizacao.artefato, plataforma, formato } });
    mocks.buscar.mockImplementation(async (url: string) => new Response(url.endsWith('.sig') ? assinatura : JSON.stringify(manifesto)));

    const estado = await service.verificar(true);

    expect(estado.estado).toBe('baixada');
    expect(estado.caminhoDownload).toBeDefined();
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('deve persistir apenas um pacote automático já validado para a próxima inicialização', () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-atualizacao-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    const nome = 'laWdo-0.1.2-setup.exe';
    const conteudo = Buffer.from('instalador validado');
    const hashSha256 = createHash('sha256').update(conteudo).digest('hex');
    const diretorioAtualizacoes = path.join(diretorio, 'atualizacoes');
    fs.mkdirSync(diretorioAtualizacoes, { recursive: true });
    const caminhoDownload = path.join(diretorioAtualizacoes, nome);
    fs.writeFileSync(caminhoDownload, conteudo);
    const service = new AtualizacaoService();
    const interno = service as unknown as {
      estado: EstadoAtualizacao;
      atualizacaoDisponivel: AtualizacaoDisponivel;
      caminhoDownload: string;
      manifestoAssinado: { manifesto: ManifestoAtualizacao; assinatura: string };
    };
    interno.estado = 'baixada';
    interno.caminhoDownload = caminhoDownload;
    interno.atualizacaoDisponivel = {
      versao: '0.1.2', dataPublicacao: '2026-07-24T00:00:00.000Z', notas: 'Teste', versaoSchema: 1,
      requerBackupCompletoImagens: false,
      artefato: { plataforma: 'windows', arquitetura: 'x64', formato: 'nsis', canal: 'stable', nome, tamanho: conteudo.length, hashSha256, url: 'https://example.invalid/arquivo' },
    };
    interno.manifestoAssinado = criarManifestoAssinado(interno.atualizacaoDisponivel);

    const estado = service.agendarParaProximaInicializacao();

    expect(estado.estado).toBe('aguardando_reinicio');
    expect(JSON.parse(fs.readFileSync(path.join(diretorio, 'atualizacao-pendente.json'), 'utf8'))).toMatchObject({ assinatura: assinaturaValidaTeste, manifesto: { versao: '0.1.2', artefatos: [expect.objectContaining({ nome, hashSha256 })] } });
    fs.rmSync(diretorio, { recursive: true, force: true });
  });

  it('deve persistir a data da última verificação entre inicializações', () => {
    const diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-ultima-verificacao-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    const service = new AtualizacaoService();
    const interno = service as unknown as { registrarUltimaVerificacao: () => void };

    interno.registrarUltimaVerificacao();

    const reiniciado = new AtualizacaoService();
    expect(reiniciado.obterEstado().verificadoEm).toBe(service.obterEstado().verificadoEm);
    fs.rmSync(diretorio, { recursive: true, force: true });
  });
});
