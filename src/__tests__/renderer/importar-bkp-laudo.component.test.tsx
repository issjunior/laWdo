import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportarBkpLaudo } from '@/components/laudo/ImportarBkpLaudo';

const analisarBkp = vi.fn();
const importarBkp = vi.fn();
const cancelarBkp = vi.fn(async () => ({ success: true }));
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(window.ipcAPI, { laudo: {
    selecionarBkp: vi.fn(async () => ({ success: true, data: { selecaoId: 'selecao', nomeArquivo: 'teste.bkp' } })),
    analisarBkp, importarBkp, cancelarBkp,
  } });
  analisarBkp.mockResolvedValue({ success: true, data: { operacaoId: 'operacao', previa: {
    numeroRep: '1/2026', tipoExame: 'B-601', status: 'Entregue', figuras: 2, substituiRep: true, substituiLaudo: true,
  } } });
});

async function abrirComSenha() {
  fireEvent.click(screen.getByRole('button', { name: 'Importar BKP' }));
  fireEvent.change(await screen.findByLabelText('Senha do arquivo'), { target: { value: 'senha-de-teste' } });
  fireEvent.click(screen.getByRole('button', { name: 'Abrir arquivo' }));
}

describe('importação de BKP na página de laudos', () => {
  it('exige confirmação explícita antes de substituir o caso e recarrega a lista após sucesso', async () => {
    importarBkp.mockResolvedValue({ success: true, data: { laudoId: 'novo' } });
    const aoImportar = vi.fn(async () => undefined);
    render(<ImportarBkpLaudo onImportado={aoImportar} />);
    await abrirComSenha();
    expect(await screen.findByText('1/2026')).toBeInTheDocument();
    const confirmar = screen.getByRole('button', { name: 'Importar laudo' });
    expect(confirmar).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(confirmar).not.toBeDisabled();
    fireEvent.click(confirmar);
    await waitFor(() => expect(importarBkp).toHaveBeenCalledWith('operacao', 'senha-de-teste', true));
    await waitFor(() => expect(aoImportar).toHaveBeenCalledWith('novo'));
  });

  it('mostra o bloqueio sem oferecer uma importação possível e cancela a prévia', async () => {
    analisarBkp.mockResolvedValue({ success: true, data: { operacaoId: 'bloqueada', previa: {
      numeroRep: '1/2026', tipoExame: 'B-601', status: 'Entregue', figuras: 0, substituiRep: true, substituiLaudo: true,
      bloqueio: 'A REP possui vários laudos.',
    } } });
    render(<ImportarBkpLaudo onImportado={vi.fn()} />);
    await abrirComSenha();
    expect(await screen.findByText('A REP possui vários laudos.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar laudo' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(cancelarBkp).toHaveBeenCalledWith('bloqueada'));
    expect(importarBkp).not.toHaveBeenCalled();
  });

  it('mostra falhas da análise e permite selecionar outro arquivo', async () => {
    analisarBkp.mockResolvedValue({ success: false, error: 'BKP corrompido.' });
    render(<ImportarBkpLaudo onImportado={vi.fn()} />);
    await abrirComSenha();
    expect(await screen.findByText('BKP corrompido.')).toBeInTheDocument();
    expect(cancelarBkp).toHaveBeenCalledWith('selecao');
    expect(screen.getByRole('button', { name: 'Selecionar arquivo' })).not.toBeDisabled();
    expect(importarBkp).not.toHaveBeenCalled();
  });

  it('explica de qual senha se trata e exige o mínimo antes de abrir o arquivo', async () => {
    render(<ImportarBkpLaudo onImportado={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Importar BKP' }));
    const campo = await screen.findByLabelText('Senha do arquivo');
    expect(campo).toHaveAccessibleDescription('Senha definida na exportação do arquivo.');
    const abrir = screen.getByRole('button', { name: 'Abrir arquivo' });
    fireEvent.change(campo, { target: { value: '1234567' } });
    expect(abrir).toBeDisabled();
    fireEvent.change(campo, { target: { value: '12345678' } });
    expect(abrir).toBeEnabled();
    expect(analisarBkp).not.toHaveBeenCalled();
  });

  it('mantém o arquivo selecionado quando a senha está errada', async () => {
    analisarBkp.mockResolvedValueOnce({ success: false, codigo: 'senha_incorreta', error: 'Senha incorreta ou backup alterado.' });
    render(<ImportarBkpLaudo onImportado={vi.fn()} />);
    await abrirComSenha();
    expect(await screen.findByText('Senha incorreta ou backup alterado.')).toBeInTheDocument();
    expect(cancelarBkp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Senha do arquivo'), { target: { value: 'senha-correta-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir arquivo' }));
    expect(await screen.findByText('1/2026')).toBeInTheDocument();
    expect(analisarBkp).toHaveBeenLastCalledWith('selecao', 'senha-correta-123');
    expect(window.ipcAPI.laudo.selecionarBkp).toHaveBeenCalledTimes(1);
  });
});
