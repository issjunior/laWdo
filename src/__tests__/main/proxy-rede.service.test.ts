import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  janelas: [] as Array<{ webContents: { isDestroyed: () => boolean; send: ReturnType<typeof vi.fn> } }>,
  definirProvedorProxy: vi.fn(),
  obterEstadoDesafioProxy: vi.fn(),
  redefinirDesafioProxy: vi.fn(),
  obter: vi.fn(),
  salvar: vi.fn(),
  excluirCredenciaisProxy: vi.fn(),
}));

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => mocks.janelas },
}));

vi.mock('../../main/services/safe-storage.service', () => ({
  safeStorageService: { isSecurelyAvailable: () => true },
}));

vi.mock('../../main/utils/logger', () => ({
  getLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

vi.mock('../../main/utils/rede-externa', () => ({
  definirProvedorProxy: mocks.definirProvedorProxy,
  obterEstadoDesafioProxy: mocks.obterEstadoDesafioProxy,
  redefinirDesafioProxy: mocks.redefinirDesafioProxy,
  esquecerAutenticacaoProxy: vi.fn(),
}));

vi.mock('../../main/services/configuracao.service', () => ({
  configuracaoService: {
    obter: mocks.obter,
    salvar: mocks.salvar,
    excluirCredenciaisProxy: mocks.excluirCredenciaisProxy,
  },
}));

import { CANAL_PROXY_AUTENTICACAO_NECESSARIA, MENSAGEM_PROXY_AUTENTICACAO } from '../../shared/types/rede.types';
import { proxyRedeService } from '../../main/services/proxy-rede.service';

type ProvedorCapturado = {
  obterCredenciais: () => Promise<{ usuario: string; senha: string } | null>;
  aoFalharAutenticacao: (motivo: 'sem_credenciais' | 'credenciais_recusadas', desafio?: { esquema: string; host: string; porta: number; realm: string; registradoEm: string }) => void;
};

const provedor = mocks.definirProvedorProxy.mock.calls[0][0] as ProvedorCapturado;
const DESAFIO = { esquema: 'ntlm', host: 'proxy.local', porta: 8080, realm: 'corp', registradoEm: '2024-01-01T00:00:00.000Z' };
const INICIO = new Date('2024-01-01T00:00:00.000Z').getTime();

function criarJanela(destruida = false) {
  return { webContents: { isDestroyed: () => destruida, send: vi.fn() } };
}

function envios() {
  return mocks.janelas.flatMap(janela => janela.webContents.send.mock.calls);
}

describe('proxyRedeService', () => {
  beforeEach(async () => {
    vi.mocked(Date.now).mockReturnValue(INICIO);
    mocks.janelas.length = 0;
    mocks.obter.mockReset();
    mocks.obterEstadoDesafioProxy.mockReturnValue({ credenciaisRecusadas: false });
    // Zera o throttle de avisos entre os casos, pelo mesmo caminho usado em produção.
    await proxyRedeService.removerCredenciais();
    mocks.redefinirDesafioProxy.mockClear();
    mocks.excluirCredenciaisProxy.mockClear();
    mocks.salvar.mockClear();
    mocks.janelas.length = 0;
  });

  describe('credenciais', () => {
    it('retorna null quando usuário ou senha não estão salvos', async () => {
      mocks.obter.mockResolvedValueOnce('usuario').mockResolvedValueOnce(null);
      await expect(proxyRedeService.obterCredenciais()).resolves.toBeNull();

      mocks.obter.mockResolvedValueOnce(null).mockResolvedValueOnce('senha');
      await expect(proxyRedeService.obterCredenciais()).resolves.toBeNull();
    });

    it('retorna o par quando ambos estão salvos', async () => {
      mocks.obter.mockImplementation(async (chave: string) => (chave === 'proxy_usuario' ? 'DOM\\ana' : 'segredo'));
      await expect(proxyRedeService.obterCredenciais()).resolves.toEqual({ usuario: 'DOM\\ana', senha: 'segredo' });
    });

    it('salva usuário e senha como tipo senha e reinicia o estado do desafio', async () => {
      await proxyRedeService.salvarCredenciais('ana', 'segredo');

      expect(mocks.salvar).toHaveBeenCalledWith('proxy_usuario', 'ana', 'senha', 'Usuário do proxy da rede');
      expect(mocks.salvar).toHaveBeenCalledWith('proxy_senha', 'segredo', 'senha', 'Senha do proxy da rede');
      expect(mocks.redefinirDesafioProxy).toHaveBeenCalledTimes(1);
    });

    it('remove as credenciais e reinicia o estado do desafio', async () => {
      await proxyRedeService.removerCredenciais();

      expect(mocks.excluirCredenciaisProxy).toHaveBeenCalledTimes(1);
      expect(mocks.redefinirDesafioProxy).toHaveBeenCalledTimes(1);
    });
  });

  describe('obterEstado', () => {
    it('combina presença das credenciais com o estado do desafio', async () => {
      mocks.obter.mockResolvedValue('valor');
      mocks.obterEstadoDesafioProxy.mockReturnValue({ credenciaisRecusadas: true, desafio: DESAFIO });

      await expect(proxyRedeService.obterEstado()).resolves.toEqual({
        credenciaisConfiguradas: true,
        credenciaisRecusadas: true,
        usuario: 'valor',
        protegida: true,
        ultimoDesafio: DESAFIO,
      });
    });

    it('informa credenciais ausentes sem desafio anterior', async () => {
      mocks.obter.mockResolvedValue(null);

      await expect(proxyRedeService.obterEstado()).resolves.toEqual({
        credenciaisConfiguradas: false,
        credenciaisRecusadas: false,
        usuario: undefined,
        protegida: true,
        ultimoDesafio: undefined,
      });
    });
  });

  describe('aviso de autenticação necessária', () => {
    it('envia o aviso a todas as janelas vivas no canal de rede', () => {
      const viva = criarJanela();
      const destruida = criarJanela(true);
      mocks.janelas.push(viva, destruida);

      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);

      expect(viva.webContents.send).toHaveBeenCalledWith(CANAL_PROXY_AUTENTICACAO_NECESSARIA, {
        motivo: 'sem_credenciais',
        esquema: 'ntlm',
        host: 'proxy.local',
        porta: 8080,
      });
      expect(destruida.webContents.send).not.toHaveBeenCalled();
    });

    it('envia aviso sem dados do desafio quando ele não existe', () => {
      const janela = criarJanela();
      mocks.janelas.push(janela);

      provedor.aoFalharAutenticacao('credenciais_recusadas');

      expect(janela.webContents.send).toHaveBeenCalledWith(CANAL_PROXY_AUTENTICACAO_NECESSARIA, { motivo: 'credenciais_recusadas', esquema: undefined, host: undefined, porta: undefined });
    });

    it('não repete o mesmo motivo dentro de 60 segundos, mas avisa de novo depois', () => {
      const janela = criarJanela();
      mocks.janelas.push(janela);

      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);
      vi.mocked(Date.now).mockReturnValue(INICIO + 59_999);
      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);
      expect(janela.webContents.send).toHaveBeenCalledTimes(1);

      vi.mocked(Date.now).mockReturnValue(INICIO + 60_000);
      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);
      expect(janela.webContents.send).toHaveBeenCalledTimes(2);
    });

    it('controla o throttle por motivo, de modo que motivos distintos avisam juntos', () => {
      const janela = criarJanela();
      mocks.janelas.push(janela);

      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);
      provedor.aoFalharAutenticacao('credenciais_recusadas', DESAFIO);

      expect(janela.webContents.send).toHaveBeenCalledTimes(2);
      expect(envios().map(([, aviso]) => (aviso as { motivo: string }).motivo)).toEqual(['sem_credenciais', 'credenciais_recusadas']);
    });

    it('avisa imediatamente após salvar credenciais, reiniciando o throttle', async () => {
      const janela = criarJanela();
      mocks.janelas.push(janela);

      provedor.aoFalharAutenticacao('credenciais_recusadas', DESAFIO);
      await proxyRedeService.salvarCredenciais('ana', 'nova');
      provedor.aoFalharAutenticacao('credenciais_recusadas', DESAFIO);

      expect(janela.webContents.send).toHaveBeenCalledTimes(2);
    });

    it('reinicia o throttle ao remover credenciais', async () => {
      const janela = criarJanela();
      mocks.janelas.push(janela);

      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);
      await proxyRedeService.removerCredenciais();
      provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO);

      expect(janela.webContents.send).toHaveBeenCalledTimes(2);
    });

    it('não lança quando não há janelas abertas', () => {
      expect(() => provedor.aoFalharAutenticacao('sem_credenciais', DESAFIO)).not.toThrow();
    });
  });

  describe('provedor registrado', () => {
    it('entrega ao transporte as credenciais salvas', async () => {
      mocks.obter.mockImplementation(async (chave: string) => (chave === 'proxy_usuario' ? 'ana' : 'segredo'));

      await expect(provedor.obterCredenciais()).resolves.toEqual({ usuario: 'ana', senha: 'segredo' });
    });

    it('mantém a mensagem padrão de autenticação como texto orientativo', () => {
      expect(MENSAGEM_PROXY_AUTENTICACAO).toContain('Configurações > Proxy da rede');
    });
  });
});
