// Prova que o feed gerado pelos scripts de release é aceito pelo aplicativo, com assinatura real.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app } from 'electron';
import formatoV1 from '../fixtures/atualizacao/indice-v1.json';
import { normalizarManifesto, selecionarArtefato, serializarCanonico, verificarAssinatura } from '../../main/services/atualizacao-contrato';
import { AtualizacaoService } from '../../main/services/atualizacao.service';
import type { ManifestoAtualizacao } from '../../shared/atualizacao/atualizacao.types';

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), chavePublica: { valor: '' } }));

vi.mock('../../main/utils/rede-externa.js', async importarOriginal => ({
  ...await importarOriginal<typeof import('../../main/utils/rede-externa')>(),
  buscarRedeExterna: mocks.buscar,
}));

vi.mock('../../shared/atualizacao/chave-publica-release.js', () => ({
  get chavePublicaRelease() { return mocks.chavePublica.valor; },
}));

const raizProjeto = path.resolve(import.meta.dirname, '../../..');
const URL_BASE = 'https://issjunior.github.io/laWdo/';
const VERSAO_NOVA = '1.2.3';

const instaladores: Record<string, string[]> = {
  'windows-x64': ['laWdo-Setup-1.2.3-x64.exe', 'laWdo-Setup-1.2.3-x64.exe.blockmap', 'latest.yml'],
  'linux-x64': ['laWdo-1.2.3.AppImage', 'laWdo-1.2.3-amd64.deb', 'latest-linux.yml'],
  'macos-x64': ['laWdo-1.2.3.dmg'],
  'macos-arm64': ['laWdo-1.2.3-arm64.dmg'],
};
// Formatos que o consumidor não conhece: o produtor não pode passar a publicá-los sem versão-ponte.
const extras = ['pacote.rpm', 'pacote.msi', 'pacote.snap', 'pacote.pkg'];

let temporario: string;
let feed: string;
let chavePublica: string;

function executarScript(script: string, argumentos: string[], ambiente: Record<string, string>): void {
  execFileSync(process.execPath, [path.join(raizProjeto, 'scripts/release', script), ...argumentos], {
    cwd: raizProjeto,
    env: { ...process.env, ...ambiente },
    stdio: 'pipe',
  });
}

beforeAll(async () => {
  const { generateKeyPairSync } = await import('node:crypto');
  const chaves = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  chavePublica = chaves.publicKey;
  mocks.chavePublica.valor = chaves.publicKey;

  temporario = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-contrato-'));
  const artefatos = path.join(temporario, 'artefatos');
  for (const [destino, nomes] of Object.entries(instaladores)) {
    const diretorio = path.join(artefatos, `release-${VERSAO_NOVA}-${destino}`);
    fs.mkdirSync(diretorio, { recursive: true });
    for (const nome of [...nomes, ...extras.map(extra => `${destino}-${extra}`)]) {
      fs.writeFileSync(path.join(diretorio, nome), `conteudo de ${nome}`);
    }
  }

  const publicada = path.join(temporario, 'publicadas', `v${VERSAO_NOVA}`);
  const ambiente = { CHAVE_PRIVADA_ASSINATURA: chaves.privateKey, NOTAS_ATUALIZACAO: 'Melhorias na atualização.' };
  executarScript('gerar-manifesto.mjs', [
    '--diretorio', artefatos,
    '--versao', VERSAO_NOVA,
    '--commit', 'a'.repeat(40),
    '--versao-schema', '7',
    '--url-release', `https://github.com/issjunior/laWdo/releases/download/v${VERSAO_NOVA}`,
    '--saida', path.join(publicada, 'manifesto.json'),
    '--assinatura', path.join(publicada, 'manifesto.json.sig'),
  ], ambiente);

  const caminhoChave = path.join(temporario, 'publica.pem');
  fs.writeFileSync(caminhoChave, chaves.publicKey);
  feed = path.join(temporario, 'feed');
  executarScript('gerar-feed.mjs', [
    '--diretorio', path.join(temporario, 'publicadas'),
    '--saida', feed,
    '--chave-publica', caminhoChave,
  ], ambiente);
}, 60_000);

afterAll(() => {
  fs.rmSync(temporario, { recursive: true, force: true });
});

function lerIndice(relativo: string) {
  const conteudo = fs.readFileSync(path.join(feed, relativo), 'utf8').trim();
  const assinatura = fs.readFileSync(path.join(feed, `${relativo}.sig`), 'utf8').trim();
  return { conteudo, assinatura, bruto: JSON.parse(conteudo) as Record<string, unknown> };
}

const indices = [
  'stable/windows-x64.json',
  'stable/linux-x64.json',
  'experimental/macos-x64.json',
  'experimental/macos-arm64.json',
];

describe('contrato do feed de atualização', () => {
  it.each(indices)('o aplicativo aceita %s e a assinatura confere', relativo => {
    const { conteudo, assinatura, bruto } = lerIndice(relativo);
    const manifesto = normalizarManifesto(bruto);

    expect(serializarCanonico(manifesto)).toBe(conteudo);
    expect(verificarAssinatura(manifesto, assinatura, chavePublica)).toBe(true);
    expect(verificarAssinatura({ ...manifesto, versao: '9.9.9' }, assinatura, chavePublica)).toBe(false);
  });

  it.each(indices)('%s não sai do formato v1 conhecido pelas versões instaladas', relativo => {
    const { bruto } = lerIndice(relativo);
    const manifesto = bruto as unknown as ManifestoAtualizacao;
    const formatos: Record<string, string[]> = formatoV1.formatosPorPlataforma;

    expect(Object.keys(bruto).sort()).toEqual(formatoV1.camposManifesto);
    expect(manifesto.versaoManifesto).toBe(formatoV1.versaoManifesto);
    for (const canal of manifesto.canais) expect(formatoV1.canais).toContain(canal);
    for (const artefato of manifesto.artefatos) {
      expect(Object.keys(artefato).sort()).toEqual(formatoV1.camposArtefato);
      expect(formatoV1.canais).toContain(artefato.canal);
      expect(formatoV1.arquiteturas).toContain(artefato.arquitetura);
      expect(formatos[artefato.plataforma]).toContain(artefato.formato);
    }
  });

  it('publica somente os índices e formatos esperados', () => {
    const gerados = ['stable', 'experimental'].flatMap(canal =>
      fs.readdirSync(path.join(feed, canal)).filter(nome => nome.endsWith('.json')).map(nome => `${canal}/${nome}`));
    const formatos = indices.flatMap(relativo =>
      (lerIndice(relativo).bruto as unknown as ManifestoAtualizacao).artefatos.map(item => `${item.plataforma}/${item.arquitetura}/${item.formato}`));

    expect(gerados.sort()).toEqual([...indices].sort());
    expect(formatos.sort()).toEqual(['linux/x64/AppImage', 'linux/x64/deb', 'macos/arm64/dmg', 'macos/x64/dmg', 'windows/x64/nsis']);
  });

  it('usa a mesma chave pública no aplicativo e nos scripts', async () => {
    const consumidor = await vi.importActual<typeof import('../../shared/atualizacao/chave-publica-release')>('../../shared/atualizacao/chave-publica-release.js');
    const produtor = await import(pathToFileURL(path.join(raizProjeto, 'scripts/release/manifesto.mjs')).href) as { chavePublicaReleasePadrao: string };

    expect(consumidor.chavePublicaRelease.replace(/\r\n/g, '\n')).toBe(produtor.chavePublicaReleasePadrao.replace(/\r\n/g, '\n'));
  });
});

describe('versão instalada consultando o feed gerado', () => {
  const plataformaReal = process.platform;
  const arquiteturaReal = process.arch;

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: plataformaReal });
    Object.defineProperty(process, 'arch', { value: arquiteturaReal });
  });

  it.each([
    ['1.2.2', 'disponivel'],
    ['1.2.3', 'ociosa'],
    ['1.3.0', 'ociosa'],
  ])('instalação %s fica %s', async (versaoInstalada, estadoEsperado) => {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    Object.defineProperty(process, 'arch', { value: 'x64' });
    const userData = fs.mkdtempSync(path.join(temporario, 'userData-'));
    vi.mocked(app.getPath).mockReturnValue(userData);
    vi.mocked(app.getVersion).mockReturnValue(versaoInstalada);
    // O endereço consultado pelo aplicativo é resolvido dentro do feed gerado.
    mocks.buscar.mockImplementation(async (url: string) => {
      expect(url.startsWith(`${URL_BASE}stable/windows-x64.json`)).toBe(true);
      return new Response(fs.readFileSync(path.join(feed, url.slice(URL_BASE.length))));
    });

    const estado = await new AtualizacaoService().verificar(true);

    expect(estado.falha).toBeUndefined();
    expect(estado.estado).toBe(estadoEsperado);
  });
});

describe('seleção do artefato', () => {
  const manifestoDe = (relativo: string) => normalizarManifesto(lerIndice(relativo).bruto);

  it.each([
    [true, 'AppImage'],
    [false, 'deb'],
  ])('no Linux com APPIMAGE=%s escolhe %s', (appImage, formato) => {
    const artefato = selecionarArtefato(manifestoDe('stable/linux-x64.json'), { plataforma: 'linux', arquitetura: 'x64', appImage });

    expect(artefato?.formato).toBe(formato);
  });

  it('no Windows escolhe o instalador nsis', () => {
    const artefato = selecionarArtefato(manifestoDe('stable/windows-x64.json'), { plataforma: 'windows', arquitetura: 'x64', appImage: false });

    expect(artefato?.formato).toBe('nsis');
  });

  it('não oferece o canal experimental do macOS', () => {
    const artefato = selecionarArtefato(manifestoDe('experimental/macos-arm64.json'), { plataforma: 'macos', arquitetura: 'arm64', appImage: false });

    expect(artefato).toBeUndefined();
  });
});
