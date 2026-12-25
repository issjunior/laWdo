import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: vi.fn() } }));
vi.mock('../../main/utils/logger.js', () => ({ getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) }));

import { calcularEsperaSenha, TentativasSenhaService } from '../../main/services/tentativas-senha.service';

let diretorio: string;
let caminho: string;
let horaSistema: number;
let relogioInterno: number;

const criar = () => new TentativasSenhaService({
  obterCaminho: () => caminho, horaSistema: () => horaSistema, relogioInterno: () => relogioInterno,
});
const errada = async () => null;
const certa = async () => 'perito';
const passar = (ms: number) => { horaSistema += ms; relogioInterno += ms; };
async function errar(servico: TentativasSenhaService, vezes: number): Promise<number> {
  let esperaMs = 0;
  for (let i = 0; i < vezes; i += 1) {
    passar(esperaMs);
    const resultado = await servico.verificar(errada);
    if (resultado.situacao !== 'incorreta') throw new Error(`Situação inesperada: ${resultado.situacao}`);
    esperaMs = resultado.esperaMs;
  }
  return esperaMs;
}

beforeEach(() => {
  diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-tentativas-'));
  caminho = path.join(diretorio, 'tentativas-senha.json');
  horaSistema = Date.parse('2026-12-24T12:00:00Z');
  relogioInterno = 1_000;
});
afterEach(() => { fs.rmSync(diretorio, { recursive: true, force: true }); });

describe('limite de tentativas de senha', () => {
  it.each([[0, 0], [1, 0], [2, 0], [3, 10], [4, 20], [5, 30], [19, 170], [20, 180], [21, 180], [500, 180]])(
    'após %i erros seguidos espera %i segundos', (erros, segundos) => {
      expect(calcularEsperaSenha(erros)).toBe(segundos * 1000);
    });

  it('não compara a senha durante a espera e libera ao fim do prazo', async () => {
    const servico = criar();
    expect(await errar(servico, 3)).toBe(10_000);
    const comparar = vi.fn(certa);
    passar(9_999);
    expect(await servico.verificar(comparar)).toEqual({ situacao: 'aguardando', esperaMs: 1 });
    expect(comparar).not.toHaveBeenCalled();
    passar(1);
    expect(await servico.verificar(comparar)).toEqual({ situacao: 'correta', valor: 'perito' });
  });

  it('a senha correta zera a contagem', async () => {
    const servico = criar();
    passar(await errar(servico, 4));
    await servico.verificar(certa);
    expect(await errar(servico, 2)).toBe(0);
    expect(await errar(servico, 1)).toBe(10_000);
  });

  it('nunca bloqueia: a senha correta entra após a maior espera', async () => {
    const servico = criar();
    passar(await errar(servico, 25));
    expect(await servico.verificar(certa)).toMatchObject({ situacao: 'correta' });
  });

  it('reiniciar o aplicativo não apaga a contagem nem a espera', async () => {
    await errar(criar(), 4);
    horaSistema += 5_000;
    relogioInterno = 50;
    const reiniciado = criar();
    expect(await reiniciado.verificar(certa)).toEqual({ situacao: 'aguardando', esperaMs: 15_000 });
    passar(15_000);
    expect(await errar(reiniciado, 1)).toBe(30_000);
  });

  it('adiantar o relógio com o aplicativo aberto não encurta a espera', async () => {
    const servico = criar();
    await errar(servico, 3);
    horaSistema += 86_400_000;
    expect(await servico.verificar(certa)).toMatchObject({ situacao: 'aguardando', esperaMs: 10_000 });
  });

  it('relógio atrasado não prolonga a espera além do degrau nem a reinicia a cada abertura', async () => {
    await errar(criar(), 3);
    horaSistema -= 86_400_000;
    expect(await criar().verificar(certa)).toMatchObject({ situacao: 'aguardando', esperaMs: 10_000 });
    passar(4_000);
    expect(await criar().verificar(certa)).toMatchObject({ situacao: 'aguardando', esperaMs: 6_000 });
  });

  it('pedidos simultâneos não contornam o limite', async () => {
    const servico = criar();
    const comparar = vi.fn(errada);
    const resultados = await Promise.all(Array.from({ length: 10 }, () => servico.verificar(comparar)));
    expect(comparar).toHaveBeenCalledTimes(3);
    expect(resultados.filter(item => item.situacao === 'aguardando')).toHaveLength(7);
  });

  it('falha ao comparar não conta como erro de senha nem trava as próximas tentativas', async () => {
    const servico = criar();
    for (let i = 0; i < 5; i += 1) {
      await expect(servico.verificar(async () => { throw new Error('Banco indisponível'); })).rejects.toThrow('Banco indisponível');
    }
    expect(await servico.verificar(certa)).toMatchObject({ situacao: 'correta' });
  });

  it.each(['{', '{"formato":1,"erros":-1,"esperaAte":0}'])('registro ilegível não impede o acesso: %s', async conteudo => {
    fs.writeFileSync(caminho, conteudo);
    expect(await criar().verificar(certa)).toMatchObject({ situacao: 'correta' });
  });

  it('mantém o limite em memória quando não consegue gravar e não guarda a senha', async () => {
    const servico = criar();
    await errar(servico, 3);
    expect(Object.keys(JSON.parse(fs.readFileSync(caminho, 'utf8')) as object).sort()).toEqual(['erros', 'esperaAte', 'formato']);
    caminho = path.join(diretorio, 'inexistente', 'tentativas.json');
    const semDisco = criar();
    expect(await errar(semDisco, 3)).toBe(10_000);
    expect(await semDisco.verificar(certa)).toMatchObject({ situacao: 'aguardando' });
  });
});
