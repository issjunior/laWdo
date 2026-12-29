import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TemplatesPage } from '@/pages/TemplatesPage';

vi.mock('@/components/editor/TinyMceEditor', () => ({ TinyMceEditor: () => null }));
vi.mock('@/components/editor/PlaceholderContextMenu', () => ({ PlaceholderContextMenu: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/template/ImportTemplateDialog', () => ({ ImportTemplateDialog: () => null }));
vi.mock('@/components/template/SecaoConfiguracaoTemplate', () => ({ SecaoConfiguracaoTemplate: () => null }));

const salvarCompleto = vi.fn();

beforeEach(() => {
  salvarCompleto.mockReset();
  const vazio = vi.fn().mockResolvedValue({ success: true, data: [] });
  Object.assign(window.ipcAPI, {
    template: { findAll: vazio, findSecoes: vazio, statusIntegrados: vazio, salvarCompleto },
    tipoExame: { findAllSemFiltroStatus: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'b601', codigo: 'B-601', nome: 'Balística' }] }) },
    categoria: { findAll: vazio },
    placeholder: { findAll: vazio },
  });
});

describe('campos obrigatórios do template', () => {
  it('leva o foco ao primeiro campo pendente, com o erro junto dele, sem salvar', async () => {
    render(<TemplatesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Novo Template' }));
    const criar = await screen.findByRole('button', { name: 'Criar Template' });

    fireEvent.click(criar);
    const nome = screen.getByLabelText('Nome *');
    await waitFor(() => expect(nome).toHaveFocus());
    expect(nome.parentElement).toHaveTextContent('Nome é obrigatório');

    fireEvent.change(nome, { target: { value: 'Modelo' } });
    fireEvent.click(criar);
    const tipo = screen.getByLabelText('Tipo de Exame *');
    await waitFor(() => expect(tipo).toHaveFocus());
    expect(tipo.parentElement).toHaveTextContent('Tipo de exame é obrigatório');
    expect(salvarCompleto).not.toHaveBeenCalled();
  });
});
