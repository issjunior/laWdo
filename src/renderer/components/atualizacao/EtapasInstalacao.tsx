import { Check, Circle, Loader2, X } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { ProgressoAtualizacao } from '@shared/atualizacao/atualizacao.types';

export type EtapaInstalacao = 'salvando' | 'confirmando' | 'backup' | 'conferindo_pacote' | 'reiniciando';

const NOMES: Record<EtapaInstalacao, string> = {
  salvando: 'Salvando suas alterações',
  confirmando: 'Confirmando o fechamento seguro',
  backup: 'Criando cópia de segurança',
  conferindo_pacote: 'Conferindo o instalador',
  reiniciando: 'Fechando o laWdo para instalar',
};

const formatarNumero = new Intl.NumberFormat('pt-BR');

export function EtapasInstalacao({ etapas, indiceAtual, progresso, falhou = false }: {
  etapas: EtapaInstalacao[];
  indiceAtual: number;
  progresso?: ProgressoAtualizacao;
  falhou?: boolean;
}) {
  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Etapas da atualização">
        {etapas.map((etapa, indice) => {
          const concluida = indice < indiceAtual;
          const atual = indice === indiceAtual;
          return (
            <li key={etapa} aria-current={atual ? 'step' : undefined} className="flex items-start gap-2 text-sm">
              {concluida ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Concluída" />
                : atual && falhou ? <X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Falhou" />
                  : atual ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" aria-label="Em andamento" />
                    : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Pendente" />}
              <div>
                <p className={atual ? 'font-medium text-foreground' : 'text-muted-foreground'}>{NOMES[etapa]}</p>
                {atual && etapa === 'backup' && progresso?.total ? (
                  <p className="text-xs tabular-nums text-muted-foreground">{formatarNumero.format(progresso.atual ?? 0)} de {formatarNumero.format(progresso.total)} arquivos</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {!falhou && progresso && (
        <div className="space-y-1" aria-live="polite">
          <p className="text-xs text-muted-foreground">{progresso.descricao}</p>
          <Progress value={progresso.percentual} aria-label={progresso.descricao} />
        </div>
      )}
    </div>
  );
}
