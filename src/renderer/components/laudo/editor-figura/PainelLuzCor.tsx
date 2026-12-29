import { Contrast, RotateCcw } from 'lucide-react';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { tomNeutro } from '@/features/figuras/edicao/tom';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import { AJUSTES_TOM_FIGURA, LIMITES_TOM_FIGURA, type AjusteTomFigura, type TomFigura } from '@shared/types/imagem-laudo.types';
import { ControleAjuste } from './ControleAjuste';

const ROTULOS: Record<AjusteTomFigura, string> = {
  brilho: 'Brilho', contraste: 'Contraste', sombras: 'Sombras', realces: 'Realces', saturacao: 'Saturação', nitidez: 'Nitidez',
};
const INTERRUPTORES = [
  { campo: 'cinza', rotulo: 'Tons de cinza' },
  { campo: 'inverter', rotulo: 'Inverter cores' },
] as const;

export function PainelLuzCor({ edicao }: { edicao: EdicaoFigura }) {
  const tom = edicao.ajustes.tom ?? {};
  const mudar = (mudanca: Partial<TomFigura>, chave: string | null = null) => edicao.alterar(atual => ({ ...atual, tom: { ...atual.tom, ...mudanca } }), chave);
  return <div className="space-y-4">
    <div className="flex items-center gap-1.5">
      <span className="text-sm font-medium">Luz e cor</span>
      <AjudaTooltip rotulo="Sobre os ajustes de luz e cor">
        <p>Sombras age só nas partes escuras; Realces, só nas claras.</p>
        <p>Ajustes fortes podem apagar detalhes. Compare com Ver original. A foto original é preservada durante a elaboração.</p>
      </AjudaTooltip>
      <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={tomNeutro(edicao.ajustes.tom)}
        onClick={() => edicao.alterar(({ tom: _tom, ...atual }) => atual)}><RotateCcw className="size-4" />Zerar luz e cor</Button>
    </div>
    {AJUSTES_TOM_FIGURA.map(ajuste => <ControleAjuste key={ajuste} rotulo={ROTULOS[ajuste]} valor={tom[ajuste] ?? 0} {...LIMITES_TOM_FIGURA[ajuste]}
      onAlterar={valor => mudar({ [ajuste]: valor }, `tom-${ajuste}`)} onDigitar={valor => mudar({ [ajuste]: valor }, `campo-${ajuste}`)} onEncerrar={edicao.encerrarPasso} />)}
    <div className="space-y-3 border-t pt-3">
      {INTERRUPTORES.map(({ campo, rotulo }) => <label key={campo} className="flex items-center gap-2 text-sm">
        <Contrast className="size-4 text-muted-foreground" aria-hidden="true" /><span className="flex-1">{rotulo}</span>
        <Switch aria-label={rotulo} checked={tom[campo] ?? false} onCheckedChange={valor => mudar({ [campo]: valor })} />
      </label>)}
    </div>
  </div>;
}
