import { useState } from 'react';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { CroquiNomeado } from './ModelosCroquiDialog';
import { SalvarModeloDialog } from './SalvarModeloDialog';

export interface CroquiPendente {
  id: string;
  nome: string;
  situacao: 'nao-inserido' | 'nao-aplicado';
}

const ROTULOS = { 'nao-inserido': 'Fora do laudo', 'nao-aplicado': 'Alterações não aplicadas' };

/** Croquis que a conclusão descartaria, com a opção de guardar cada um como modelo. */
export function PendenciasCroqui({ laudoId, pendentes }: { laudoId: string; pendentes: CroquiPendente[] }) {
  const [aSalvar, setASalvar] = useState<CroquiNomeado | null>(null);
  const foraDoLaudo = pendentes.filter(item => item.situacao === 'nao-inserido').length;
  const naoAplicados = pendentes.length - foraDoLaudo;

  const preparar = async (pendente: CroquiPendente) => {
    const resposta = await window.ipcAPI.croquiLaudo.obter(laudoId, pendente.id);
    const leitura = resposta.data ? interpretarCroqui(resposta.data.documento) : null;
    if (!leitura?.ok) {
      toast.error(resposta.error || leitura?.erro || 'Não foi possível abrir o croqui. Tente novamente.');
      return;
    }
    setASalvar({ nome: pendente.nome, documento: leitura.documento });
  };

  return (
    <div className="space-y-2">
      <Alert className="border-amber-200 bg-amber-50 py-3 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
        <AlertDescription>
          Croquis fora do laudo: <strong>{foraDoLaudo}</strong>. Com alterações não aplicadas: <strong>{naoAplicados}</strong>.
          Concluir mantém as figuras já inseridas e descarta os croquis editáveis e essas pendências.
        </AlertDescription>
      </Alert>
      <ul className="max-h-40 divide-y overflow-y-auto rounded-md border text-foreground">
        {pendentes.map(pendente => (
          <li key={pendente.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
            <span className="min-w-0 truncate">{pendente.nome} <span className="text-muted-foreground">· {ROTULOS[pendente.situacao]}</span></span>
            <Button type="button" variant="ghost" size="sm" aria-label={`Salvar ${pendente.nome} como modelo`} onClick={() => { void preparar(pendente); }}>
              <Save />Salvar como modelo
            </Button>
          </li>
        ))}
      </ul>
      {aSalvar && <SalvarModeloDialog documento={aSalvar.documento} nomeInicial={aSalvar.nome} onFechar={() => setASalvar(null)} />}
    </div>
  );
}
