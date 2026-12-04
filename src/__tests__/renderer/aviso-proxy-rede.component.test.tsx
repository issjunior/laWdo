import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AvisoProxyRede } from '@/components/rede/AvisoProxyRede';

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock('sonner', () => ({ toast }));

const ROTA_ORIGEM = '/laudos';
const ROTA_PROXY = '/proxy-rede';

type Aviso = { motivo: 'sem_credenciais' | 'credenciais_recusadas' };
let emitirAviso: ((aviso: Aviso) => void) | undefined;
const cancelarAssinatura = vi.fn();

function LocalAtual() {
  const { pathname } = useLocation();
  return <output data-testid="rota">{pathname}</output>;
}

function renderizar(rota = ROTA_ORIGEM) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <AvisoProxyRede />
      <Routes>
        <Route path="*" element={<LocalAtual />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AvisoProxyRede', () => {
  beforeEach(() => {
    toast.error.mockClear();
    toast.dismiss.mockClear();
    cancelarAssinatura.mockClear();
    emitirAviso = undefined;
    Object.assign(window.ipcAPI, {
      rede: {
        onAutenticacaoNecessaria: vi.fn((callback: (aviso: Aviso) => void) => {
          emitirAviso = callback;
          return cancelarAssinatura;
        }),
      },
    });
  });

  it('assina o aviso de rede ao montar e cancela a assinatura ao desmontar', () => {
    const { unmount } = renderizar();

    expect(window.ipcAPI.rede.onAutenticacaoNecessaria).toHaveBeenCalledTimes(1);
    unmount();
    expect(cancelarAssinatura).toHaveBeenCalledTimes(1);
  });

  it('exibe aviso persistente com ação de configurar quando faltam credenciais', () => {
    renderizar();

    act(() => emitirAviso?.({ motivo: 'sem_credenciais' }));

    expect(toast.error).toHaveBeenCalledWith(
      'O proxy da rede exige usuário e senha',
      expect.objectContaining({
        id: 'proxy-autenticacao',
        duration: Infinity,
        action: expect.objectContaining({ label: 'Configurar proxy' }),
      }),
    );
  });

  it('usa mensagem específica quando o proxy recusa as credenciais salvas', () => {
    renderizar();

    act(() => emitirAviso?.({ motivo: 'credenciais_recusadas' }));

    expect(toast.error).toHaveBeenCalledWith('O proxy recusou as credenciais salvas', expect.objectContaining({ id: 'proxy-autenticacao' }));
  });

  it('leva à tela do proxy ao acionar a ação do aviso', () => {
    renderizar();

    act(() => emitirAviso?.({ motivo: 'sem_credenciais' }));
    const [, opcoes] = toast.error.mock.calls[0] as [string, { action: { onClick: () => void } }];
    act(() => opcoes.action.onClick());

    expect(screen.getByTestId('rota')).toHaveTextContent(ROTA_PROXY);
  });

  it('não exibe aviso enquanto a própria tela do proxy está aberta', () => {
    renderizar(ROTA_PROXY);

    act(() => emitirAviso?.({ motivo: 'sem_credenciais' }));

    expect(toast.error).not.toHaveBeenCalled();
  });

  it('remove o aviso pendente ao abrir a tela do proxy', () => {
    renderizar(ROTA_PROXY);

    expect(toast.dismiss).toHaveBeenCalledWith('proxy-autenticacao');
  });

  it('não descarta aviso em rotas que não são a do proxy', () => {
    renderizar(ROTA_ORIGEM);

    expect(toast.dismiss).not.toHaveBeenCalled();
  });
});
