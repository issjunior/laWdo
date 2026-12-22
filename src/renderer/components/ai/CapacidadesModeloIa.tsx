import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { CapacidadeModeloIa } from '@shared/catalogos/modelos-ia.catalogo';

/** Todas as capacidades em ordem fixa; as ausentes aparecem riscadas. */
export function CapacidadesModeloIa({ capacidades }: { capacidades: CapacidadeModeloIa[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {capacidades.map(({ rotulo, disponivel }) => (
        <Badge
          key={rotulo}
          variant="outline"
          className={cn('shrink-0 px-1.5 py-0 text-[10px] font-normal', !disponivel && 'text-muted-foreground')}
        >
          {disponivel ? rotulo : (
            <>
              <s aria-hidden="true">{rotulo}</s>
              <span className="sr-only">{rotulo}: não</span>
            </>
          )}
        </Badge>
      ))}
    </div>
  );
}
