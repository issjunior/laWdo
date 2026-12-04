import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ROTA_PROXY_REDE } from '@shared/types/rede.types';

const ID_AVISO = 'proxy-autenticacao';

// Ponto único de aviso: qualquer serviço que passe pela rede externa chega aqui.
export function AvisoProxyRede() {
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const rotaAtual = useRef(pathname);

  useEffect(() => {
    rotaAtual.current = pathname;
    if (pathname === ROTA_PROXY_REDE) toast.dismiss(ID_AVISO);
  }, [pathname]);

  useEffect(() => window.ipcAPI?.rede?.onAutenticacaoNecessaria?.(({ motivo }) => {
    if (rotaAtual.current === ROTA_PROXY_REDE) return;
    toast.error(motivo === 'credenciais_recusadas' ? 'O proxy recusou as credenciais salvas' : 'O proxy da rede exige usuário e senha', {
      id: ID_AVISO,
      description: 'Os serviços que dependem da internet só funcionam depois da autenticação no proxy.',
      duration: Infinity,
      action: { label: 'Configurar proxy', onClick: () => navegar(ROTA_PROXY_REDE) },
    });
  }), [navegar]);

  return null;
}
