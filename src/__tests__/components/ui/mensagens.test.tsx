import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertaAndamento, LIMITE_ANDAMENTO_MS } from '@/components/ui/alerta-andamento';
import { FalhaArea } from '@/components/ui/falha-area';
import { MensagemCurta } from '@/components/ui/mensagem-curta';

afterEach(() => { vi.useRealTimers(); });

describe('Alert', () => {
  it.each([
    ['destructive', 'alert', 'bg-red-50', 'lucide-circle-alert'],
    ['atencao', 'alert', 'bg-amber-50', 'lucide-triangle-alert'],
    ['sucesso', 'status', 'bg-green-50', 'lucide-circle-check-big'],
    ['andamento', 'status', 'bg-primary/5', 'lucide-loader-circle'],
  ] as const)('%s traz papel, cor e ícone da categoria', (variante, papel, cor, icone) => {
    const { container } = render(<Alert variant={variante}><AlertDescription>Mensagem</AlertDescription></Alert>);
    expect(screen.getByRole(papel)).toHaveClass(cor, 'text-foreground');
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    expect(container.querySelector('svg')).toHaveClass(icone);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('não impõe ícone à informação e aceita papel definido pelo uso', () => {
    const { container } = render(<Alert role="status">Informação</Alert>);
    expect(screen.getByRole('status')).toHaveTextContent('Informação');
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('MensagemCurta', () => {
  it.each([
    ['destructive', 'text-red-700'],
    ['atencao', 'text-amber-700'],
    ['sucesso', 'text-green-700'],
  ] as const)('%s usa o tom legível e o ícone da categoria', (variante, cor) => {
    const { container } = render(<MensagemCurta id="ajuda" variant={variante}>Texto curto</MensagemCurta>);
    expect(container.querySelector('#ajuda')).toHaveClass(cor);
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });
});

describe('FalhaArea', () => {
  it('anuncia a falha e apresenta a saída oferecida', () => {
    const tentar = vi.fn();
    render(<FalhaArea titulo="Falha" acao={<button onClick={tentar}>Tentar novamente</button>}>Não foi possível carregar.</FalhaArea>);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(tentar).toHaveBeenCalledTimes(1);
  });
});

describe('AlertaAndamento', () => {
  it('oferece nova tentativa depois do limite e reinicia a contagem a cada tentativa', () => {
    vi.useFakeTimers();
    const tentar = vi.fn();
    render(<AlertaAndamento aoTentarNovamente={tentar}>Carregando dados...</AlertaAndamento>);
    act(() => { vi.advanceTimersByTime(LIMITE_ANDAMENTO_MS - 1); });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('status')).toHaveClass('bg-amber-50');
    expect(screen.getByRole('status')).toHaveTextContent('Carregando dados... Está demorando mais que o esperado.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(tentar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando dados...');
    act(() => { vi.advanceTimersByTime(LIMITE_ANDAMENTO_MS); });
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
