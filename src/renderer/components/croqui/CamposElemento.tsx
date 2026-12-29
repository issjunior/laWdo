import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import { LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type { ElementoCroqui, ObjetoCroqui, PosicaoVeiculoCroqui } from '@shared/types/croqui.types';
import { CampoNumero, CampoSelecao } from './campos';
import { CORES_VEICULO } from './objetos';
import { ehVeiculo, POSICOES, posicoesExistentes, temVistaLateral, trocarVista, VISTAS } from './veiculos';

export function CamposElemento({ elemento, objetos, onAlterarObjeto, onCriarPosicao }: {
  elemento: ElementoCroqui; objetos: ObjetoCroqui[]; onAlterarObjeto: (objeto: ObjetoCroqui, chave?: string) => void;
  onCriarPosicao: (elemento: ElementoCroqui, posicao: PosicaoVeiculoCroqui) => void;
}) {
  const definicao = ELEMENTOS_CROQUI[elemento.tipo];
  const alterar = (campos: Partial<ElementoCroqui>, campo?: string) => onAlterarObjeto({ ...elemento, ...campos }, campo && `${campo}:${elemento.id}`);
  const veiculo = ehVeiculo(elemento);
  const tombado = veiculo && elemento.vista !== undefined && elemento.vista !== 'cima';
  const existentes = posicoesExistentes(objetos, elemento);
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
    {veiculo && temVistaLateral(elemento.tipo) && <CampoSelecao rotulo="Vista" valor={elemento.vista ?? 'cima'} opcoes={VISTAS} onAlterar={vista => onAlterarObjeto(trocarVista(elemento, vista))} />}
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
      <CampoNumero rotulo={tombado ? 'Altura na figura (mm)' : 'Largura na figura (mm)'} valor={elemento.largura / 10} minimo={1} maximo={tombado ? 80 : 60}
        onAlterar={mm => alterar({ largura: mm * 10 }, 'largura')} />
    </>}
    {veiculo && <div className="grid gap-1.5 border-t pt-3">
      <span className="text-sm font-medium">Outras posições deste veículo</span>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(POSICOES) as PosicaoVeiculoCroqui[]).map(posicao => (
          <Button key={posicao} type="button" variant="outline" size="sm" disabled={existentes.has(posicao)} onClick={() => onCriarPosicao(elemento, posicao)}>
            {POSICOES[posicao]}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Cada botão cria uma cópia ligada: código e cor valem para todas, e a legenda cita o veículo uma vez.</p>
    </div>}
  </>;
}
