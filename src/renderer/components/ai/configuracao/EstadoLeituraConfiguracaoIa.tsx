import { AlertaAndamento } from '@/components/ui/alerta-andamento';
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
  if (estado === 'carregando') return (
    <AlertaAndamento titulo={`Carregando ${nome}`} aoTentarNovamente={tentarNovamente}>Aguarde a leitura das configurações salvas.</AlertaAndamento>
  );
  return (
    <Alert variant="destructive">
      <AlertTitle>Não foi possível carregar {nome}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        {motivoErro === 'valor_invalido'
          ? avisoValorInvalido ?? 'A configuração salva tem formato inválido. O salvamento está bloqueado até que a leitura seja corrigida.'
          : 'A leitura falhou. O salvamento está bloqueado até que a leitura seja concluída.'}
        <Button type="button" variant="outline" size="sm" onClick={tentarNovamente}>Tentar novamente</Button>
      </AlertDescription>
    </Alert>
  );
}
