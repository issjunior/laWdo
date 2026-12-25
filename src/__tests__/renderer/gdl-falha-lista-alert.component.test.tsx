import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GdlFalhaListaAlert } from '@/components/rep/GdlFalhaListaAlert';

it('credenciais ilegíveis aparecem em amarelo, sem contagem, e levam à configuração', () => {
  const configurar = vi.fn();
  const tentar = vi.fn();
  render(<GdlFalhaListaAlert falha={{ codigo: 'credenciais_ilegiveis', detalhes: '' }} listaSalva onTentarNovamente={tentar} onConfigurarCredenciais={configurar} />);
  expect(screen.getByRole('alert')).toHaveClass('bg-amber-50');
  expect(screen.getByText(/não puderam ser lidas neste computador.*Exibindo a última lista salva/)).toBeInTheDocument();
  expect(screen.queryByText(/Nova tentativa/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Configurar GDL' }));
  expect(configurar).toHaveBeenCalledTimes(1);
  expect(tentar).not.toHaveBeenCalled();
});

it('acesso fora da rede institucional continua como informação, sem destaque amarelo', () => {
  render(<GdlFalhaListaAlert falha={{ codigo: 'rede', detalhes: '', condicaoEsperada: 'acesso_rede_institucional' }} listaSalva={false} onTentarNovamente={vi.fn()} onConfigurarCredenciais={vi.fn()} />);
  expect(screen.getByRole('status')).not.toHaveClass('bg-amber-50');
});
