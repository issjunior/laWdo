import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_USUARIO_SESSAO } from '@/lib/usuario-sessao';
import { REPsPage } from '@/pages/REPsPage';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('@/contexts/AlteracoesPendentesContext', () => ({ useRegistrarAlteracoesPendentes: () => undefined }));
vi.mock('@/components/data-table/data-table', () => ({
  DataTable: ({ data, columns }: { data: unknown[]; columns: Array<{ id?: string; cell?: (contexto: { row: { original: unknown } }) => React.ReactNode }> }) => (
    <div>{data.map((rep, indice) => <div key={indice}>{columns.find(coluna => coluna.id === 'actions')?.cell?.({ row: { original: rep } })}</div>)}</div>
  ),
}));
vi.mock('@/components/rep/RepStepper', () => ({
  RepStepper: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useRepStepperContext: () => '',
}));

const ipcApiOriginal = window.ipcAPI;
const rep = {
  id: 'rep-1', numero: '12-2026', tipo_exame_id: 'tipo-1', status: 'Pendente', data_requisicao: '2026-01-01',
  tipo_solicitacao: 'Ofício', numero_documento: '1/2026', campos_especificos: '{}',
};
const falha = { success: false, error: 'Banco indisponível.' };
const excluir = vi.fn();
const atualizar = vi.fn();
const criarLaudo = vi.fn();
const buscarRep = vi.fn();
const listarReps = vi.fn();
const listarLaudos = vi.fn();

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = () => undefined;
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
  for (const canal of [excluir, atualizar, criarLaudo, buscarRep]) canal.mockReset().mockResolvedValue(falha);
  const sessao = JSON.stringify({ id: 'perito-1', username: 'perito', name: 'Perito', email: 'p@teste.local' });
  vi.mocked(window.sessionStorage.getItem).mockImplementation(chave => chave === CHAVE_USUARIO_SESSAO ? sessao : null);
  const vazio = vi.fn().mockResolvedValue({ success: true, data: [] });
  listarReps.mockReset().mockResolvedValue({ success: true, data: [rep] });
  listarLaudos.mockReset().mockResolvedValue({ success: true, data: [] });
  Object.defineProperty(window, 'ipcAPI', { writable: true, value: {
    ...ipcApiOriginal,
    rep: { findAll: listarReps, findById: buscarRep, delete: excluir, update: atualizar },
    laudo: { findAll: listarLaudos, create: criarLaudo, findByRepId: vi.fn().mockResolvedValue({ success: true, data: null }) },
    solicitante: { findAll: vazio },
    tipoExame: { findAll: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'tipo-1', codigo: 'X-100', nome: 'Exame de teste' }] }) },
    template: { findByTipoExame: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'template-1', nome: 'Laudo Padrão X-100' }] }) },
    configuracao: { ...ipcApiOriginal.configuracao, obter: vi.fn().mockResolvedValue({ success: true, data: null }) },
    gdl: { ...ipcApiOriginal.gdl, obterPreferenciaListagem: vi.fn().mockResolvedValue({ success: true, data: { habilitada: false } }) },
  } });
  render(<MemoryRouter><REPsPage /></MemoryRouter>);
});
afterEach(() => {
  cleanup();
  vi.mocked(window.sessionStorage.getItem).mockReset();
  Object.defineProperty(window, 'ipcAPI', { value: ipcApiOriginal, writable: true });
});

describe('mensagens de falha em REPs', () => {
  it('mantém a confirmação de exclusão aberta com a falha dentro dela', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir REP 12-2026' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir' }));
    expect(await within(screen.getByRole('dialog')).findByText('Banco indisponível.')).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir REP 12-2026' }));
    expect(within(await screen.findByRole('dialog')).queryByText('Banco indisponível.')).not.toBeInTheDocument();
  });

  it('mostra a falha ao criar o laudo dentro da janela', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Criar laudo para REP 12-2026' }));
    const janela = await screen.findByRole('dialog');
    const criar = within(janela).getByRole('button', { name: 'Criar Laudo' });
    await waitFor(() => expect(within(janela).getByLabelText('Template')).toBeEnabled());
    fireEvent.keyDown(within(janela).getByLabelText('Template'), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'Laudo Padrão X-100' }));
    await waitFor(() => expect(criar).toBeEnabled());
    fireEvent.click(criar);
    expect(await within(janela).findByText('Banco indisponível.')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('mostra a falha ao salvar na linha dos botões do formulário', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Editar REP 12-2026' }));
    const botao = await screen.findByRole('button', { name: 'Atualizar REP' });
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(botao);
    const mensagem = (await screen.findByText('Banco indisponível.')).closest('[role="alert"]');
    expect(mensagem?.parentElement).toBe(botao.parentElement);
  });

  it('avisa fora da lista quando a visualização de uma linha falha', async () => {
    fireEvent.click(await screen.findByTitle('Visualizar PDF'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao carregar dados da REP'));
    expect(screen.getByText('Erro ao carregar dados da REP').closest('[role="alert"]')).toBeInTheDocument();
  });
});

describe('senha ao excluir REP', () => {
  const abrirExclusao = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir REP 12-2026' }));
    return within(await screen.findByRole('dialog'));
  };

  it('pede a senha já na abertura quando a REP concluída tem laudo', async () => {
    cleanup();
    listarReps.mockResolvedValue({ success: true, data: [{ ...rep, status: 'Concluído' }] });
    listarLaudos.mockResolvedValue({ success: true, data: [{ id: 'laudo-1', rep_id: 'rep-1' }] });
    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Todas|Todos/ }), { button: 0 });
    const dialogo = await abrirExclusao();
    expect(dialogo.getByRole('button', { name: 'Excluir' })).toBeDisabled();
    fireEvent.change(dialogo.getByLabelText('Digite sua senha para confirmar a exclusão'), { target: { value: 'senha' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(excluir).toHaveBeenCalledExactlyOnceWith('rep-1', 'senha'));
  });

  it('passa a pedir a senha quando o main recusa, respeita a espera e limpa ao fechar', async () => {
    excluir.mockResolvedValueOnce({ success: false, senhaRecusada: true, error: 'O laudo está concluído.', esperaMs: 0 })
      .mockResolvedValue({ success: false, senhaRecusada: true, error: 'Senha incorreta.', esperaMs: 60_000 });
    let dialogo = await abrirExclusao();
    expect(dialogo.queryByLabelText('Digite sua senha para confirmar a exclusão')).not.toBeInTheDocument();
    fireEvent.click(dialogo.getByRole('button', { name: 'Excluir' }));
    const campo = await dialogo.findByLabelText('Digite sua senha para confirmar a exclusão');
    expect(excluir).toHaveBeenLastCalledWith('rep-1');
    await waitFor(() => expect(campo).toBeEnabled());

    fireEvent.change(campo, { target: { value: 'errada' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Excluir' }));
    expect(await dialogo.findByText('Senha incorreta.')).toBeInTheDocument();
    expect(dialogo.getByText(/^Nova tentativa em/)).toBeInTheDocument();
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(excluir).toHaveBeenCalledTimes(2);

    fireEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }));
    dialogo = await abrirExclusao();
    expect(dialogo.queryByText('Senha incorreta.')).not.toBeInTheDocument();
  });
});
