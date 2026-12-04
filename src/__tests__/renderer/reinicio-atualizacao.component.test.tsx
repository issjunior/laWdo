import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CentralAtualizacao } from '@/components/atualizacao/CentralAtualizacao';
import { AlteracoesPendentesProvider, useRegistrarAlteracoesPendentes } from '@/contexts/AlteracoesPendentesContext';

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

vi.mock('sonner', () => ({ toast }));

const dados = {
  versao: '0.1.14', dataPublicacao: '2026-09-18T00:00:00.000Z', notas: 'Melhorias.', versaoSchema: 1,
  requerBackupCompletoImagens: false,
  artefato: { plataforma: 'windows', arquitetura: 'x64', formato: 'nsis', canal: 'stable', nome: 'laWdo-0.1.14-setup.exe', tamanho: 100, hashSha256: 'a'.repeat(64), url: 'https://example.invalid/arquivo' },
};
const resposta = (estado: string) => ({ success: true, data: { estado, versaoInstalada: '0.1.12', atualizacaoDisponivel: dados } });
const instalarAgora = vi.fn();

function EditorFalso({ salvar }: { salvar: () => boolean }) {
  const estado = { pendente: true };
  useRegistrarAlteracoesPendentes('editor-laudo', {
    pendente: estado.pendente,
    salvando: false,
    verificar: () => estado.pendente,
    salvar: async () => {
      const salvo = salvar();
      estado.pendente = !salvo;
      return salvo;
    },
    erro: () => 'Falha ao gravar o laudo.',
  });
  return null;
}

async function baixarAtualizacao(salvar?: () => boolean) {
  const router = createMemoryRouter([{ path: '/', element: (
    <AlteracoesPendentesProvider>
      {salvar && <EditorFalso salvar={salvar} />}
      <CentralAtualizacao />
    </AlteracoesPendentesProvider>
  ) }]);
  render(<RouterProvider router={router} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  fireEvent.click(screen.getByRole('button', { name: /^Atualizações/ }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Baixar e instalar' })); });
}

const avancar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('Reinício para atualização', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    instalarAgora.mockResolvedValue(resposta('concluida'));
    Object.assign(window.ipcAPI, {
      onSolicitarFechamento: vi.fn().mockReturnValue(() => undefined),
      protegerFechamento: vi.fn(),
      confirmarFechamento: vi.fn(),
      cancelarFechamento: vi.fn(),
      atualizacao: {
        estado: vi.fn().mockResolvedValue(resposta('disponivel')),
        verificar: vi.fn(),
        baixar: vi.fn().mockResolvedValue(resposta('baixada')),
        adiar: vi.fn(),
        instalarAgora,
        agendar: vi.fn(),
        mostrarPacote: vi.fn(),
        onProgresso: vi.fn().mockReturnValue(() => undefined),
        onEstado: vi.fn().mockReturnValue(() => undefined),
        onSolicitarReinicio: vi.fn().mockReturnValue(() => undefined),
      },
    });
  });

  afterEach(() => vi.useRealTimers());

  it('reinicia sozinho quando a contagem de um minuto termina', async () => {
    await baixarAtualizacao();

    expect(screen.getByRole('button', { name: 'Reiniciar agora' })).toBeInTheDocument();
    await avancar(59_000);
    expect(instalarAgora).not.toHaveBeenCalled();
    await avancar(1_000);

    expect(instalarAgora).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Atualizando o laWdo')).toBeInTheDocument();
  });

  it('salva o trabalho aberto antes de instalar ao fim da contagem', async () => {
    const salvar = vi.fn(() => true);
    await baixarAtualizacao(salvar);

    expect(screen.getByText('O Editor de Laudos possui alterações não salvas.')).toBeInTheDocument();
    await avancar(60_000);
    await avancar(500);

    expect(salvar).toHaveBeenCalledTimes(1);
    expect(instalarAgora).toHaveBeenCalledTimes(1);
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(instalarAgora.mock.invocationCallOrder[0]);
  });

  it('não reinicia quando não consegue salvar', async () => {
    await baixarAtualizacao(() => false);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar e reiniciar agora' })); });
    await avancar(11_000);

    expect(instalarAgora).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao gravar o laudo. Seu trabalho continua aberto.');
    expect(screen.getByRole('button', { name: 'Voltar ao laWdo' })).toBeInTheDocument();
  });

  it('cancela a contagem ao adiar', async () => {
    await baixarAtualizacao();

    fireEvent.click(screen.getByRole('button', { name: 'Adiar' }));
    await avancar(90_000);

    expect(instalarAgora).not.toHaveBeenCalled();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
});
