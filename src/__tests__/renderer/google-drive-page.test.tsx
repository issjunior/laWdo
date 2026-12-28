import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { GoogleDrivePage } from '@/pages/GoogleDrivePage';
import { TooltipProvider } from '@/components/ui/tooltip';

const estadoRapido = vi.fn();
const resumoCache = vi.fn();
const resumo = vi.fn();
const listarLaudosConcluidos = vi.fn();
const analisarRestauracao = vi.fn();
const confirmarRestauracao = vi.fn();
const conectar = vi.fn();
const prepararVisualizacao = vi.fn();
const abrirPastaCopia = vi.fn();
const cancelarConexao = vi.fn();
const onProgressoVerificacao = vi.fn(() => () => undefined);
const ipcApiOriginal = window.ipcAPI;

const estadoConectado = { conectado: true, email: 'perito@policiacientifica.pr.gov.br', envioAutomatico: false, pendencias: 0 };

beforeEach(() => {
  estadoRapido.mockReset().mockResolvedValue({
    success: true,
    data: { conectado: false, envioAutomatico: false, pendencias: 0 },
  });
  resumoCache.mockReset().mockResolvedValue({ success: true, data: null });
  resumo.mockReset().mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [], origem: 'drive' } });
  listarLaudosConcluidos.mockReset().mockResolvedValue({ success: true, data: [] });
  analisarRestauracao.mockReset();
  confirmarRestauracao.mockReset();
  conectar.mockReset().mockImplementation(() => new Promise(() => undefined));
  abrirPastaCopia.mockReset().mockResolvedValue({ success: true });
  cancelarConexao.mockReset().mockResolvedValue({ success: true });
  onProgressoVerificacao.mockClear();
  window.ipcAPI = {
    ...ipcApiOriginal,
    googleDrive: {
      ...ipcApiOriginal.googleDrive,
      estadoRapido,
      resumoCache,
      resumo,
      listarLaudosConcluidos,
      analisarRestauracao,
      confirmarRestauracao,
      onProgressoVerificacao,
      conectar,
      prepararVisualizacao,
      abrirPastaCopia,
      cancelarConexao,
    },
  };
});

afterEach(() => {
  cleanup();
  window.ipcAPI = ipcApiOriginal;
});

describe('GoogleDrivePage', () => {
  it('explica que o envio manual pode ocorrer durante a elaboração', async () => {
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    expect(await screen.findByText('Manual durante a elaboração; automático ao concluir.')).toBeInTheDocument();
    expect(screen.queryByText('O envio manual e automático é habilitado somente para laudos concluídos.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explicação sobre os envios ao Google Drive' })).toBeInTheDocument();
  });

  it('exibe a lista cacheada antes da atualização remota', async () => {
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumoCache.mockResolvedValue({
      success: true,
      data: {
        estado: estadoConectado,
        copias: [{ id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia-cache.laWdo', tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' }],
        atualizadoEm: '2026-11-24T12:00:00.000Z',
        origem: 'cache',
      },
    });
    resumo.mockImplementation(() => new Promise(() => undefined));

    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    expect(await screen.findByText('copia-cache.laWdo')).toBeInTheDocument();
    expect(resumo).toHaveBeenCalledWith(true);
  });

  it('mostra carregamento sem cache e exibe vazio apenas após a consulta remota', async () => {
    let concluirResumo!: (resultado: unknown) => void;
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockImplementation(() => new Promise(resolve => { concluirResumo = resolve; }));

    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    expect(await screen.findByRole('status')).toHaveTextContent('Consultando cópias no Google Drive...');
    expect(screen.queryByText('Ainda não há cópias no Drive.')).not.toBeInTheDocument();

    await act(async () => {
      concluirResumo({ success: true, data: { estado: estadoConectado, copias: [], origem: 'drive' } });
    });

    expect(await screen.findByText('Ainda não há cópias no Drive.')).toBeInTheDocument();
  });

  it('resume a restauração com status, tamanho e ações do laudo recuperado', async () => {
    const copia = { id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia.laWdo', tamanho: 1_572_864, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' };
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [copia], origem: 'drive' } });
    analisarRestauracao.mockResolvedValue({ success: true, data: { operacaoId: 'operacao-1', copiaId: copia.id, revisao: copia.revisao, previa: { numeroRep: copia.numeroRep, tipoExame: 'B-601', status: 'Concluído', figuras: 0, substituiRep: false, substituiLaudo: false } } });
    confirmarRestauracao.mockResolvedValue({ success: true, data: { laudoId: copia.laudoId } });

    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar' }));

    expect(await screen.findByText('Restauração concluída')).toBeInTheDocument();
    expect(screen.getByText('Concluído')).toBeInTheDocument();
    expect(screen.getAllByText('1,5 MB')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Ver lista do status' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir no editor' })).toBeInTheDocument();
  });

  it('apresenta como parcial a restauração em que só parte das cópias funcionou', async () => {
    const copias = ['1', '2'].map(n => ({ id: `copia-${n}`, laudoId: `laudo-${n}`, numeroRep: `12${n}`, nome: `copia-${n}.laWdo`, tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' }));
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias, origem: 'drive' } });
    analisarRestauracao.mockImplementation(async (id: string) => id === 'copia-1'
      ? { success: true, data: { operacaoId: 'operacao-1', copiaId: id, revisao: 'r1', previa: { numeroRep: '121', tipoExame: 'B-601', status: 'Concluído', figuras: 0, substituiRep: false, substituiLaudo: false } } }
      : { success: false, error: 'REP 122: arquivo ilegível.' });
    confirmarRestauracao.mockResolvedValue({ success: true, data: { laudoId: 'laudo-1' } });
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    await screen.findByText('copia-1.laWdo');
    screen.getAllByRole('checkbox', { name: /REP 12/ }).forEach(caixa => fireEvent.click(caixa));
    fireEvent.click(screen.getByRole('button', { name: /Restaurar selecionad/ }));

    expect(await screen.findByText('Restauração parcial')).toBeInTheDocument();
    const alerta = screen.getByText('REP 122: arquivo ilegível.').closest('[role="alert"]');
    expect(alerta).toHaveClass('bg-amber-50');
    expect(alerta).toHaveTextContent('1 laudo(s) restaurado(s) com sucesso.');
  });

  it('não apresenta como concluída a restauração cancelada', async () => {
    const copia = { id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia.laWdo', tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' };
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [copia], origem: 'drive' } });
    analisarRestauracao.mockImplementation(() => new Promise(() => undefined));
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar após item atual' }));
    expect(await screen.findByText('Restauração interrompida')).toBeInTheDocument();
    expect(screen.queryByText('Restauração concluída')).not.toBeInTheDocument();
  });

  it('permite cancelar a visualização que não responde e descarta o resultado atrasado', async () => {
    const copia = { id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia.laWdo', tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' };
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [copia], origem: 'drive' } });
    let responder!: (valor: unknown) => void;
    prepararVisualizacao.mockReset().mockImplementation(() => new Promise(resolve => { responder = resolve; }));
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: /^Visualizar/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar visualização' }));
    expect(screen.queryByText('Preparando visualização')).not.toBeInTheDocument();
    await act(async () => { responder({ success: false, error: 'Falha tardia' }); });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('abre a pasta da cópia no Drive com o identificador e a revisão da linha', async () => {
    const copia = { id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia.laWdo', tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' };
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [copia], origem: 'drive' } });
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    const botao = await screen.findByRole('button', { name: 'Abrir no Drive' });
    await act(async () => { fireEvent.click(botao); });

    expect(abrirPastaCopia).toHaveBeenCalledWith('copia-1', 'r1');
  });

  it('informa a falha ao abrir a pasta da cópia sem interromper a página', async () => {
    const copia = { id: 'copia-1', laudoId: 'laudo-1', numeroRep: '123', nome: 'copia.laWdo', tamanho: 1, modificadaEm: '2026-11-24T12:00:00.000Z', revisao: 'r1' };
    estadoRapido.mockResolvedValue({ success: true, data: estadoConectado });
    resumo.mockResolvedValue({ success: true, data: { estado: estadoConectado, copias: [copia], origem: 'drive' } });
    abrirPastaCopia.mockResolvedValue({ success: false, error: 'A cópia foi alterada desde a última consulta.' });
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    const botao = await screen.findByRole('button', { name: 'Abrir no Drive' });
    await act(async () => { fireEvent.click(botao); });

    expect(abrirPastaCopia).toHaveBeenCalledOnce();
    expect(screen.getByText('copia.laWdo')).toBeInTheDocument();
  });

  it('permite cancelar a autorização e ignora a resposta da tentativa cancelada', async () => {
    let concluir!: (resultado: unknown) => void;
    conectar.mockImplementation(() => new Promise(resolve => { concluir = resolve; }));
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Conectar conta institucional' }));
    expect(screen.getByText('Aguardando autorização no navegador…')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cancelar' })); });

    expect(cancelarConexao).toHaveBeenCalledOnce();
    expect(screen.queryByText('Aguardando autorização no navegador…')).not.toBeInTheDocument();

    estadoRapido.mockClear();
    await act(async () => { concluir({ success: true, data: estadoConectado }); });
    expect(estadoRapido).not.toHaveBeenCalled();
  });

  it('mantém a espera da tentativa nova quando a substituída responde', async () => {
    const respostas: Array<(resultado: unknown) => void> = [];
    conectar.mockImplementation(() => new Promise(resolve => { respostas.push(resolve); }));
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    const botao = await screen.findByRole('button', { name: 'Conectar conta institucional' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    await act(async () => { respostas[0]({ success: false, error: 'A conexão com o Google Drive foi cancelada.' }); });

    expect(conectar).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Aguardando autorização no navegador…')).toBeInTheDocument();
  });

  it('acompanha a tentativa já pendente ao abrir a página e recarrega quando termina', async () => {
    estadoRapido
      .mockResolvedValueOnce({ success: true, data: { conectado: false, envioAutomatico: false, pendencias: 0, conexaoPendente: { iniciadaEm: '2026-12-02T12:00:00.000Z' } } })
      .mockResolvedValue({ success: true, data: estadoConectado });
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>);

    expect(await screen.findByText('Aguardando autorização no navegador…')).toBeInTheDocument();
    expect(await screen.findByText('Ainda não há cópias no Drive.', undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByText('Aguardando autorização no navegador…')).not.toBeInTheDocument();
  });
});
