import { useNavigate } from 'react-router';
import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROTA_PROXY_REDE } from '@shared/types/rede.types';

interface BotaoConfigurarProxyProps {
  className?: string;
  onAntesNavegar?: () => void;
}

export function BotaoConfigurarProxy({ className, onAntesNavegar }: BotaoConfigurarProxyProps) {
  const navegar = useNavigate();
  return (
    <Button type="button" size="sm" variant="outline" className={className} onClick={() => { onAntesNavegar?.(); navegar(ROTA_PROXY_REDE); }}>
      <Globe className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Configurar proxy
    </Button>
  );
}
