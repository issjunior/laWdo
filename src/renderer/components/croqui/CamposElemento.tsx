import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import { LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type { ElementoCroqui, ObjetoCroqui } from '@shared/types/croqui.types';
import { CampoNumero } from './campos';
import { CORES_VEICULO } from './objetos';

export function CamposElemento({ elemento, onAlterarObjeto }: {
  elemento: ElementoCroqui; onAlterarObjeto: (objeto: ObjetoCroqui, chave?: string) => void;
}) {
  const definicao = ELEMENTOS_CROQUI[elemento.tipo];
  const alterar = (campos: Partial<ElementoCroqui>, campo?: string) => onAlterarObjeto({ ...elemento, ...campos }, campo && `${campo}:${elemento.id}`);
  return <>
    <Label className="grid gap-1.5">
      Identificação
      <Input value={elemento.rotulo} maxLength={LIMITE_TEXTO_CROQUI} onChange={evento => alterar({ rotulo: evento.target.value }, 'rotulo')} />
    </Label>
    {(definicao.grupo === 'veiculo' || definicao.grupo === 'pessoa') && <div className="grid gap-1.5">
      <span className="text-sm font-medium">Cor</span>
      <div className="flex flex-wrap gap-2">
        {CORES_VEICULO.map(cor => (
          <button key={cor.valor} type="button" aria-label={cor.nome} aria-pressed={elemento.cor === cor.valor}
            className={cn('h-7 w-7 rounded-full border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', cor.classe, elemento.cor === cor.valor && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
            onClick={() => alterar({ cor: cor.valor })} />
        ))}
      </div>
    </div>}
    {definicao.valor !== undefined && <Label className="grid gap-1.5">
      Velocidade (km/h)
      <Input inputMode="numeric" value={elemento.valor ?? ''} maxLength={3} onChange={evento => alterar({ valor: evento.target.value.replace(/\D/g, '') }, 'valor')} />
    </Label>}
    <CampoNumero rotulo="Rotação (graus)" valor={elemento.rotacao} minimo={-180} maximo={180} onAlterar={rotacao => alterar({ rotacao }, 'rotacao')} />
    {definicao.proporcional ? (
      <CampoNumero rotulo="Tamanho na figura (mm)" valor={elemento.comprimento / 10} minimo={2} maximo={60} onAlterar={mm => alterar(
        { comprimento: mm * 10, largura: mm * 10 * elemento.largura / elemento.comprimento }, 'tamanho')} />
    ) : <>
      <CampoNumero rotulo="Comprimento na figura (mm)" valor={elemento.comprimento / 10} minimo={3} maximo={200} onAlterar={mm => alterar({ comprimento: mm * 10 }, 'comprimento')} />
      <CampoNumero rotulo="Largura na figura (mm)" valor={elemento.largura / 10} minimo={1} maximo={60} onAlterar={mm => alterar({ largura: mm * 10 }, 'largura')} />
    </>}
  </>;
}
