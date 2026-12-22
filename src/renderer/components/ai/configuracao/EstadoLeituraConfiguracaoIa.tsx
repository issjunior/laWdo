import { AlertTriangle, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { EstadoCarregamentoIa, MotivoErroCarregamentoIa } from '@/hooks/useConfiguracoesIa';

interface Props {
  estado: EstadoCarregamentoIa;
  nome: string;
  motivoErro?: MotivoErroCarregamentoIa | null;
  avisoValorInvalido?: string;
  tentarNovamente: () => void;
}

export function EstadoLeituraConfiguracaoIa({ estado, nome, motivoErro, avisoValorInvalido, tentarNovamente }: Props) {
  if (estado === 'pronto') return null;
  return (
    <Alert variant={estado === 'erro' ? 'destructive' : 'default'} role={estado === 'erro' ? 'alert' : 'status'}>
      {estado === 'erro' ? <AlertTriangle className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
      <AlertTitle>{estado === 'erro' ? `Não foi possível carregar ${nome}` : `Carregando ${nome}`}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        {estado === 'erro'
          ? motivoErro === 'valor_invalido'
            ? avisoValorInvalido ?? 'A configuração salva tem formato inválido. O salvamento está bloqueado até que a leitura seja corrigida.'
            : 'A leitura falhou. O salvamento está bloqueado até que a leitura seja concluída.'
          : 'Aguarde a leitura das configurações salvas.'}
        {estado === 'erro' && <Button type="button" variant="outline" size="sm" onClick={tentarNovamente}>Tentar novamente</Button>}
      </AlertDescription>
    </Alert>
  );
}
