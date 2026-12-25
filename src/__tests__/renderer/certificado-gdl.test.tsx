import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { IndicadorConexaoGdl } from '@/components/layout/IndicadorConexaoGdl';
import { GdlFalhaListaAlert } from '@/components/rep/GdlFalhaListaAlert';
import { ConexaoGdlProvider } from '@/contexts/ConexaoGdlContext';
import type { CertificadoGdl, EstadoConexaoGdl } from '@shared/gdl/conexao';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TITULO = 'O certificado do GDL mudou';
const ipcOriginal = window.ipcAPI;
const confirmar = vi.fn();
const verificar = vi.fn();
let estado: EstadoConexaoGdl;
let ouvinte: (estado: EstadoConexaoGdl) => void;

const certificado = (letra: string, validoAte = '2099-01-10T12:00:00.000Z'): CertificadoGdl => ({
  impressaoDigital: `sha256/${letra}`, impressaoHexadecimal: `${letra}${letra}:${letra}${letra}`, emissor: `Autoridade ${letra}`, validoAte,
});
async function publicar(dados: Partial<EstadoConexaoGdl>) {
  estado = { ...estado, ...dados, versaoEstado: estado.versaoEstado + 1 };
  await act(async () => { ouvinte({ ...estado }); });
}
const dialogo = () => screen.queryByRole('alertdialog', { name: TITULO });
async function clicar(nome: string) {
  await act(async () => { fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: nome })); });
}

beforeEach(async () => {
  vi.mocked(toast.success).mockClear();
  confirmar.mockReset().mockResolvedValue({ success: true });
  verificar.mockReset().mockImplementation(async () => ({ success: true, data: { ...estado } }));
  estado = { ambiente: 'producao', revisao: 0, versaoEstado: 0, rede: 'acessivel', redeVerificadaEm: new Date(Date.now()).toISOString(),
    credenciais: 'validadas', credenciaisValidadasEm: null, web: 'desconhecida', verificando: false };
  Object.defineProperty(window, 'ipcAPI', { writable: true, value: { ...ipcOriginal, gdl: {
    obterEstadoConexao: async () => ({ success: true, data: { ...estado } }), verificarConexao: verificar, confirmarCertificado: confirmar,
    onEstadoConexaoAlterado: (callback: typeof ouvinte) => { ouvinte = callback; return vi.fn(); },
  } } });
  render(<MemoryRouter><ConexaoGdlProvider>
    <IndicadorConexaoGdl />
    <GdlFalhaListaAlert falha={{ codigo: 'certificado_alterado', detalhes: '' }} listaSalva onTentarNovamente={vi.fn()} onConfigurarCredenciais={vi.fn()} />
  </ConexaoGdlProvider></MemoryRouter>);
  await act(async () => undefined);
});
afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'ipcAPI', { value: ipcOriginal, writable: true });
});

it('abre sozinho uma vez por certificado e mostra os dados para conferência', async () => {
  expect(dialogo()).not.toBeInTheDocument();
  await publicar({ certificadoPendente: { atual: certificado('B', '2020-01-10T12:00:00.000Z'), anterior: certificado('A') } });
  const aviso = within(screen.getByRole('alertdialog', { name: TITULO }));
  for (const texto of ['Certificado novo', 'Certificado conhecido', 'Autoridade B', 'Autoridade A', 'BB:BB', 'AA:AA', '(vencido)']) {
    expect(aviso.getByText(texto)).toBeInTheDocument();
  }
  expect(aviso.getByRole('button', { name: 'Agora não' })).toHaveFocus();

  await clicar('Agora não');
  await publicar({ rede: 'indisponivel' });
  expect(dialogo()).not.toBeInTheDocument();
  expect(confirmar).not.toHaveBeenCalled();

  await publicar({ certificadoPendente: { atual: certificado('C'), anterior: null } });
  expect(dialogo()).toBeInTheDocument();
  expect(screen.getByText(/Não foi possível ler o registro do certificado conhecido/)).toBeInTheDocument();
});

it('reabre pelo alerta da lista e pelo indicador depois de adiado', async () => {
  await publicar({ certificadoPendente: { atual: certificado('B'), anterior: certificado('A') } });
  await clicar('Agora não');
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Conferir certificado' })); });
  expect(dialogo()).toBeInTheDocument();

  await clicar('Agora não');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: `GDL: ${TITULO}` })); });
  const painel = within(screen.getByRole('dialog', { name: 'Conexão com o GDL' }));
  await act(async () => { fireEvent.click(painel.getByRole('button', { name: 'Conferir certificado' })); });
  expect(dialogo()).toBeInTheDocument();
});

it('confirma o certificado exibido e verifica a conexão', async () => {
  await publicar({ certificadoPendente: { atual: certificado('B'), anterior: certificado('A') } });
  verificar.mockClear();
  await clicar('Confirmar e reconectar');
  expect(confirmar).toHaveBeenCalledExactlyOnceWith('sha256/B');
  expect(toast.success).toHaveBeenCalledTimes(1);
  expect(verificar).toHaveBeenCalledTimes(1);
  await publicar({ certificadoPendente: undefined });
  expect(dialogo()).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
});

it.each([
  ['resposta de falha', () => confirmar.mockResolvedValue({ success: false, error: 'O certificado mudou novamente.' })],
  ['exceção do IPC', () => confirmar.mockRejectedValue(new Error('O certificado mudou novamente.'))],
])('mantém o aviso aberto e mostra o erro: %s', async (_caso, falhar) => {
  falhar();
  await publicar({ certificadoPendente: { atual: certificado('B'), anterior: certificado('A') } });
  verificar.mockClear();
  await clicar('Confirmar e reconectar');
  expect(within(screen.getByRole('alertdialog')).getByText('O certificado mudou novamente.')).toBeInTheDocument();
  expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar e reconectar' })).toBeEnabled();
  expect(toast.success).not.toHaveBeenCalled();
  expect(verificar).not.toHaveBeenCalled();
});
