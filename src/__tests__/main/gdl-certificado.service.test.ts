import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rootCertificates } from 'node:tls';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const registrarAviso = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ app: { getPath: vi.fn() } }));
vi.mock('../../main/utils/logger.js', () => ({ getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: registrarAviso, error: vi.fn() }) }));

import { GdlCertificadoService, type RequisicaoCertificado } from '../../main/services/gdl-certificado.service';

const PRODUCAO = 'www.gdl.sesp.parana';
const pemProducao = fs.readFileSync(path.resolve('src/__tests__/fixtures/gdl/certificado-producao-simulado.pem'), 'utf8');
const agora = Date.parse('2026-12-24T12:00:00Z');
const digital = (letra: string) => `sha256/${letra.repeat(43)}=`;
let diretorio: string;
let caminho: string;

const criar = () => new GdlCertificadoService({ obterCaminho: () => caminho, agora: () => agora });
function apresentar(letra: string, dados: { codigo?: number; hostname?: string; pem?: string; vencido?: boolean } = {}): RequisicaoCertificado {
  return {
    hostname: dados.hostname ?? PRODUCAO,
    errorCode: dados.codigo ?? -202,
    verificationResult: 'net::ERR_CERT_AUTHORITY_INVALID',
    certificate: {
      data: dados.pem ?? pemProducao, issuerName: `Emissor ${letra}`, fingerprint: digital(letra),
      validExpiry: agora / 1000 + (dados.vencido ? -86_400 : 86_400),
    },
  };
}
const confirmados = (): string[] => (JSON.parse(fs.readFileSync(caminho, 'utf8')) as { confirmados: { impressaoDigital: string }[] })
  .confirmados.map(item => item.impressaoDigital);

beforeEach(() => {
  registrarAviso.mockClear();
  diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-certificado-'));
  caminho = path.join(diretorio, 'gdl', 'certificados.json');
});
afterEach(() => { fs.rmSync(diretorio, { recursive: true, force: true }); });

describe('certificado do GDL', () => {
  it('memoriza no primeiro acesso e aceita o mesmo certificado após reiniciar, mesmo vencido', () => {
    expect(criar().verificar(apresentar('A'))).toBe(0);
    expect(confirmados()).toEqual([digital('A')]);

    const reiniciado = criar();
    expect(reiniciado.verificar(apresentar('A'))).toBe(0);
    expect(reiniciado.verificar(apresentar('A', { vencido: true }))).toBe(0);
    expect(reiniciado.verificar(apresentar('A', { codigo: -201, vencido: true }))).toBe(0);
    expect(reiniciado.obterPendente()).toBeNull();
  });

  it('recusa o certificado trocado até a confirmação e mantém o anterior válido', () => {
    const servico = criar();
    const ouvinte = vi.fn();
    servico.observar(ouvinte);
    servico.verificar(apresentar('A'));

    expect(servico.verificar(apresentar('B'))).toBe(-202);
    expect(servico.verificar(apresentar('B'))).toBe(-202);
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(confirmados()).toEqual([digital('A')]);
    expect(servico.obterPendente()).toMatchObject({
      atual: { impressaoDigital: digital('B'), emissor: 'Emissor B' },
      anterior: { impressaoDigital: digital('A'), emissor: 'Emissor A' },
    });
    expect(servico.obterPendente()?.atual.impressaoHexadecimal).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);

    expect(servico.confirmar(digital('B'))).toBe(true);
    expect(servico.obterPendente()).toBeNull();
    expect(servico.verificar(apresentar('B'))).toBe(0);
    expect(servico.verificar(apresentar('A'))).toBe(0);
    expect(criar().verificar(apresentar('B'))).toBe(0);
  });

  it('não confirma um certificado diferente do que está pendente', () => {
    const servico = criar();
    expect(servico.confirmar(digital('A'))).toBe(false);
    servico.verificar(apresentar('A'));
    servico.verificar(apresentar('B'));
    servico.verificar(apresentar('C'));
    expect(servico.confirmar(digital('B'))).toBe(false);
    expect(servico.obterPendente()?.atual.impressaoDigital).toBe(digital('C'));
    expect(confirmados()).toEqual([digital('A')]);
  });

  it('volta a perguntar após reiniciar sem resposta', () => {
    const servico = criar();
    servico.verificar(apresentar('A'));
    servico.verificar(apresentar('B'));
    const reiniciado = criar();
    expect(reiniciado.obterPendente()).toBeNull();
    expect(reiniciado.verificar(apresentar('B'))).toBe(-202);
    expect(reiniciado.obterPendente()?.anterior?.impressaoDigital).toBe(digital('A'));
  });

  it('recusa outro nome sem oferecer confirmação, inclusive no primeiro acesso', () => {
    const servico = criar();
    expect(servico.verificar(apresentar('A', { pem: rootCertificates[0] }))).toBe(-200);
    expect(servico.verificar(apresentar('A', { pem: 'certificado ilegível' }))).toBe(-200);
    expect(servico.obterPendente()).toBeNull();
    expect(fs.existsSync(caminho)).toBe(false);
  });

  it.each([-200, -206, -207])('mantém a recusa %i do sistema mesmo para certificado memorizado', codigo => {
    const servico = criar();
    servico.verificar(apresentar('A'));
    expect(servico.verificar(apresentar('A', { codigo }))).toBe(codigo);
    expect(servico.obterPendente()).toBeNull();
  });

  it('recusa certificado desconhecido e vencido de autoridade reconhecida', () => {
    expect(criar().verificar(apresentar('A', { codigo: -201, vencido: true }))).toBe(-201);
    expect(fs.existsSync(caminho)).toBe(false);
  });

  it('não interfere em outros endereços nem em certificado já confiável', () => {
    const servico = criar();
    expect(servico.verificar(apresentar('A', { hostname: 'iishml01.pr.gov.br' }))).toBe(-202);
    expect(servico.verificar(apresentar('A', { codigo: 0 }))).toBe(0);
    expect(servico.obterPendente()).toBeNull();
    expect(fs.existsSync(caminho)).toBe(false);
  });

  it.each(['{', '{"formato":2,"confirmados":[]}', '{"formato":1,"confirmados":[{"host":"x"}]}'])('pede confirmação quando o registro está ilegível: %s', conteudo => {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, conteudo);
    const servico = criar();
    expect(servico.verificar(apresentar('A'))).toBe(-202);
    expect(servico.obterPendente()).toMatchObject({ atual: { impressaoDigital: digital('A') }, anterior: null });
    expect(fs.readFileSync(caminho, 'utf8')).toBe(conteudo);
    expect(servico.confirmar(digital('A'))).toBe(true);
    expect(confirmados()).toEqual([digital('A')]);
  });

  it('segue em memória quando não consegue gravar', () => {
    fs.writeFileSync(path.join(diretorio, 'gdl'), 'ocupa o lugar da pasta');
    const servico = criar();
    expect(servico.verificar(apresentar('A'))).toBe(0);
    expect(servico.verificar(apresentar('A'))).toBe(0);
    expect(servico.verificar(apresentar('B'))).toBe(-202);
    expect(registrarAviso).toHaveBeenCalledWith(expect.stringContaining('Não foi possível gravar'), expect.anything());
  });

  it('explica somente a falha de certificado de Produção enquanto há pendência', () => {
    const servico = criar();
    const falha = new Error('net::ERR_CERT_AUTHORITY_INVALID');
    servico.verificar(apresentar('A'));
    expect(servico.explicarFalha(falha, `https://${PRODUCAO}/api`)).toBe(falha);
    servico.verificar(apresentar('B'));
    expect(servico.explicarFalha(falha, `https://${PRODUCAO}/api`)).toMatchObject({ code: 'CERTIFICADO_ALTERADO', cause: falha });
    expect(servico.explicarFalha(falha, 'https://outro.exemplo/api')).toBe(falha);
    const queda = new Error('net::ERR_CONNECTION_RESET');
    expect(servico.explicarFalha(queda, `https://${PRODUCAO}/api`)).toBe(queda);
  });
});
