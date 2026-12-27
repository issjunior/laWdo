import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LaudosPage } from '@/pages/LaudosPage';
import { TooltipProvider } from '@/components/ui/tooltip';
import { criarDadosB601 } from '@shared/types/b601.types';
import { criarPecaColeta } from '../fixtures/b601-coleta';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/components/ui/sidebar', () => ({ useSidebar: () => ({ setTemporariamenteRecolhida: recolher }) }));
const recolher = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AlteracoesPendentesContext', () => ({ useSolicitarSaida: () => vi.fn(), useRegistrarAlteracoesPendentes: vi.fn() }));

// No conteúdo salvo a tabela é só a chave: os XXX existem apenas depois de resolver a REP.
const COM_TABELA = '<h2 data-estrutura-nivel="2" data-ocultar-titulo="true" data-contar-na-numeracao="false">PREÂMBULO</h2><p>Texto</p>'
  + '<h2 data-estrutura-nivel="2">OBJETIVO</h2><p>Texto</p>'
  + '<h2 data-estrutura-nivel="2">MATERIAL</h2><p><span data-placeholder="{{b601_tabela_material_oficio}}">{{b601_tabela_material_oficio}}</span></p>';
const SEM_PENDENCIA = '<h2 data-estrutura-nivel="2">OBJETIVO</h2><p>Texto</p>';

const updateStatus = vi.fn();
const buscarRep = vi.fn();

function preparar(conteudo: string, status = 'Em andamento') {
  const laudo = { id: 'laudo', rep_id: 'rep', rep_numero: '123/2026', status, data_inicio: '2026-10-28' };
  const vazio = vi.fn().mockResolvedValue({ success: true, data: [] });
  const ouvir = () => vi.fn();
  Object.assign(window.ipcAPI, {
    laudo: {
      findAll: vi.fn().mockResolvedValue({ success: true, data: [laudo] }),
      findById: vi.fn().mockResolvedValue({ success: true, data: { ...laudo, conteudo } }),
      updateStatus, verificarLibreOffice: vi.fn().mockResolvedValue({ success: true, data: false }),
    },
    rep: { ...window.ipcAPI.rep, findById: buscarRep },
    croquiLaudo: { ...window.ipcAPI.croquiLaudo, listar: vazio },
    configuracao: { ...window.ipcAPI.configuracao, obter: vi.fn().mockResolvedValue({ success: true, data: null }) },
    categoria: { findAll: vazio }, placeholder: { findAll: vazio },
    ia: { onProgresso: ouvir, onProgressoConsulta: ouvir, onPainelPronto: ouvir, onPainelComando: ouvir,
      onPainelReencaixar: ouvir, onPainelFechado: ouvir, painelFechar: vi.fn() },
  });
  render(<MemoryRouter><TooltipProvider><LaudosPage /></TooltipProvider></MemoryRouter>);
}

/** O botão de concluir só tem dica visual, por isso é localizado pelo ícone. */
async function concluir() {
  const editar = await screen.findByRole('button', { name: 'Editar laudo da REP 123/2026' });
  const icone = editar.closest('tr')!.querySelector('.lucide-circle-check, .lucide-circle-check-big');
  fireEvent.click(icone!.closest('button')!);
}

beforeEach(() => {
  updateStatus.mockReset().mockResolvedValue({ success: true });
  buscarRep.mockReset().mockResolvedValue({ success: true, data: { id: 'rep', numero: '123/2026', campos_especificos: JSON.stringify({
    b601: { ...criarDadosB601(), pecas: [criarPecaColeta('Item 1', '94'), criarPecaColeta('Item 2', '95', 1, '101')] },
  }) } });
});

describe('conclusão do laudo na listagem', () => {
  it('avisa os XXX da tabela montada pela REP e permite concluir mesmo assim', async () => {
    preparar(COM_TABELA);
    await concluir();
    const aviso = await screen.findByRole('alertdialog');
    const linhas = within(aviso).getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(1);
    expect(within(linhas[0]).getAllByRole('cell').map(celula => celula.textContent)).toEqual(['2. MATERIAL', '2', '—']);
    expect(updateStatus).not.toHaveBeenCalled();

    fireEvent.click(within(aviso).getByRole('button', { name: 'Concluir mesmo assim' }));
    await waitFor(() => expect(updateStatus).toHaveBeenCalledExactlyOnceWith('laudo', 'Concluído'));
  });

  it('conclui direto quando não há pendência', async () => {
    preparar(SEM_PENDENCIA);
    await concluir();
    await waitFor(() => expect(updateStatus).toHaveBeenCalledExactlyOnceWith('laudo', 'Concluído'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('mostra o erro e não conclui quando a REP não carrega', async () => {
    buscarRep.mockResolvedValue({ success: false, error: 'Falha' });
    preparar(SEM_PENDENCIA);
    await concluir();
    expect(await screen.findByText(/Não foi possível carregar a REP para verificar as pendências/)).toBeInTheDocument();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('reabre o laudo concluído sem depender da REP', async () => {
    updateStatus.mockResolvedValue({ success: false, error: 'interrompido no teste' });
    preparar(SEM_PENDENCIA, 'Concluído');
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Concluídos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Editar laudo da REP 123/2026' }));
    await waitFor(() => expect(updateStatus).toHaveBeenCalledExactlyOnceWith('laudo', 'Em andamento'));
    expect(buscarRep).not.toHaveBeenCalled();
  });
});
