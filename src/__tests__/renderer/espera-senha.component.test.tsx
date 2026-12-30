import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthPage } from '@/pages/AuthPage';
import { BackupPage } from '@/pages/BackupPage';
import { LaudosPage } from '@/pages/LaudosPage';
import { LogsPage } from '@/pages/LogsPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/components/ui/flickering-grid', () => ({ FlickeringGrid: () => null }));
vi.mock('@/components/ui/sidebar', () => ({ useSidebar: () => ({ setTemporariamenteRecolhida: vi.fn() }) }));
vi.mock('@/contexts/AlteracoesPendentesContext', () => ({ useSolicitarSaida: () => vi.fn(), useRegistrarAlteracoesPendentes: vi.fn() }));
vi.mock('@/pages/GoogleDrivePage', () => ({ GoogleDrivePage: () => null }));
vi.mock('@/components/logs/CapturaLogsControle', () => ({ CapturaLogsControle: () => null }));
vi.mock('@/components/logs/HistoricoCapturasLogs', () => ({ HistoricoCapturasLogs: () => null }));
vi.mock('@/lib/usuario-sessao', async importar => ({
  ...await importar<typeof import('@/lib/usuario-sessao')>(),
  lerUsuarioSessao: () => ({ id: 'usuario-1', username: 'perito', nome: 'Perito', name: 'Perito', email: 'perito@teste.local' }),
}));

const ERRO = 'Muitas tentativas de senha. Aguarde para tentar novamente.';
const ipcOriginal = { ...window.ipcAPI };
const login = vi.fn();
const verificarSenha = vi.fn();
const criarBackup = vi.fn();
const analisar = vi.fn();
const excluir = vi.fn();
const relogioReal = performance.now.bind(performance);
let adiantado: number;

/** Adianta o relógio do hook e aguarda a próxima atualização da contagem. */
async function passar(ms: number) {
  adiantado += ms;
  await act(async () => { await new Promise(resolver => setTimeout(resolver, 300)); });
}
async function conferirEspera(botao: () => HTMLElement, chamada: ReturnType<typeof vi.fn>) {
  expect(await screen.findByText('Nova tentativa em 1 min 00 s.')).toBeInTheDocument();
  await waitFor(() => expect(botao()).toBeDisabled());
  await passar(30_500);
  // O relógio real continua correndo; com o computador ocupado, a contagem pode já estar abaixo de 30.
  expect(screen.getByText(/^Nova tentativa em (?:30|2\d) s\.$/)).toBeInTheDocument();
  expect(chamada).toHaveBeenCalledTimes(1);
  await passar(30_000);
  expect(screen.getByText('Nova tentativa disponível.')).toBeInTheDocument();
  expect(botao()).toBeEnabled();
}

beforeEach(() => {
  adiantado = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => relogioReal() + adiantado);
  login.mockReset().mockResolvedValue({ success: false, error: ERRO, esperaMs: 60_000 });
  verificarSenha.mockReset().mockResolvedValue({ success: false, valid: false, error: ERRO, esperaMs: 60_000 });
  criarBackup.mockReset().mockResolvedValue({ success: false, error: ERRO, esperaMs: 60_000 });
  analisar.mockReset().mockResolvedValue({ success: false, error: 'Senha incorreta' });
  excluir.mockReset().mockResolvedValue({ success: false, senhaRecusada: true, error: ERRO, esperaMs: 60_000 });
  const vazio = vi.fn().mockResolvedValue({ success: true, data: [] });
  const ouvir = () => vi.fn();
  Object.assign(window.ipcAPI, {
    login, verifyPassword: verificarSenha,
    user: { temUsuarios: vi.fn().mockResolvedValue({ success: true, data: true }) },
    backup: { criar: criarBackup, analisar, cancelar: vi.fn().mockResolvedValue({ success: true }),
      selecionar: vi.fn().mockResolvedValue({ success: true, selecaoId: 'selecao', nomeArquivo: 'copia.lawdo-backup' }) },
    log: { listar: vazio, listarAuditoria: vazio, contar: vi.fn().mockResolvedValue({ success: true, data: { sistema: 0, auditoria: 0 } }), limpar: vi.fn(), limparAuditoria: vi.fn(), timelineRep: vi.fn() },
    laudo: { findAll: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'laudo', rep_id: 'rep', rep_numero: '123/2026', status: 'Concluído', data_inicio: '2026-10-28' }] }),
      delete: excluir, verificarLibreOffice: vi.fn().mockResolvedValue({ success: true, data: false }) },
    categoria: { findAll: vazio }, placeholder: { findAll: vazio },
    ia: { onProgresso: ouvir, onProgressoConsulta: ouvir, onPainelPronto: ouvir, onPainelComando: ouvir,
      onPainelReencaixar: ouvir, onPainelFechado: ouvir, painelFechar: vi.fn() },
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.assign(window.ipcAPI, ipcOriginal); });

describe('espera após erros de senha', () => {
  it('bloqueia o login durante a contagem e libera ao final', async () => {
    render(<AuthPage onAuthenticated={vi.fn()} />);
    fireEvent.change(await screen.findByPlaceholderText('usuario.perito'), { target: { value: 'perito' } });
    fireEvent.change(screen.getByPlaceholderText('Digite sua senha'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText(ERRO)).toBeInTheDocument();
    await conferirEspera(() => screen.getByRole('button', { name: 'Entrar' }), login);
  });

  it('bloqueia a criação do backup, mas não a senha do arquivo ao restaurar', async () => {
    render(<MemoryRouter><BackupPage currentUser={null} /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Criar backup' })[0]);
    fireEvent.change(screen.getByLabelText('Senha de acesso ao laWdo'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar destino' }));
    expect(await screen.findByText('Nova tentativa em 1 min 00 s.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Selecionar destino' })).toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Restaurar backup' })[0]);
    fireEvent.change(await screen.findByLabelText('Senha do backup'), { target: { value: 'senha-do-arquivo' } });
    expect(screen.queryByText(/Nova tentativa/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Analisar backup' }));
    await waitFor(() => expect(analisar).toHaveBeenCalledWith('selecao', 'senha-do-arquivo'));
    expect(criarBackup).toHaveBeenCalledTimes(1);
  });

  it('bloqueia a limpeza dos registros durante a contagem, inclusive pela tecla Enter', async () => {
    render(<LogsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Limpar registros' }));
    const campo = await screen.findByLabelText('Digite sua senha para confirmar');
    fireEvent.change(campo, { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar Senha' }));
    await screen.findByText(ERRO);
    fireEvent.keyDown(campo, { key: 'Enter' });
    await conferirEspera(() => screen.getByRole('button', { name: 'Verificar Senha' }), verificarSenha);
  });

  it('bloqueia a exclusão de laudo concluído durante a contagem, inclusive pela tecla Enter', async () => {
    render(<MemoryRouter><TooltipProvider><LaudosPage /></TooltipProvider></MemoryRouter>);
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Todos/ }), { button: 0 });
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir laudo da REP 123/2026' }));
    const dialogo = within(await screen.findByRole('dialog'));
    const campo = dialogo.getByPlaceholderText('••••••••');
    fireEvent.change(campo, { target: { value: 'errada' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Confirmar Exclusão' }));
    await screen.findByText(ERRO);
    fireEvent.keyDown(campo, { key: 'Enter' });
    await conferirEspera(() => dialogo.getByRole('button', { name: 'Confirmar Exclusão' }), excluir);
    expect(excluir).toHaveBeenCalledWith('laudo', 'errada');
    expect(verificarSenha).not.toHaveBeenCalled();
  });
});
