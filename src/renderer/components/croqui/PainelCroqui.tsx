import { Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type {
  AreaCroqui, CotaCroqui, DocumentoCroqui, ElementoCroqui, ExtremidadeCota, ObjetoCroqui, OrientacaoCroqui,
} from '@shared/types/croqui.types';
import { CampoNumero, CampoSelecao } from './campos';
import { CamposCruzamento } from './CamposCruzamento';
import { CamposVia } from './CamposVia';
import { NOMES_ANCORAS } from './geometria';
import { CORES_VEICULO } from './objetos';

/** O documento usa décimos de milímetro; os campos mostram milímetros da figura impressa.
 * `chave` agrupa edições seguidas do mesmo campo em uma única operação de desfazer. */
type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

interface Props {
  documento: DocumentoCroqui;
  selecionado: ObjetoCroqui | undefined;
  onAlterarObjeto: AlterarObjeto;
  onAlterarEnquadramento: (enquadramento: OrientacaoCroqui) => void;
  onDuplicar: () => void;
  onExcluir: () => void;
}

function CamposElemento({ elemento, onAlterarObjeto }: { elemento: ElementoCroqui; onAlterarObjeto: AlterarObjeto }) {
  const alterar = (campos: Partial<ElementoCroqui>, campo?: string) => onAlterarObjeto({ ...elemento, ...campos }, campo && `${campo}:${elemento.id}`);
  const veiculo = elemento.tipo === 'automovel';
  return <>
    <Label className="grid gap-1.5">
      Identificação
      <Input value={elemento.rotulo} maxLength={LIMITE_TEXTO_CROQUI} onChange={evento => alterar({ rotulo: evento.target.value }, 'rotulo')} />
    </Label>
    {veiculo && <div className="grid gap-1.5">
      <span className="text-sm font-medium">Cor</span>
      <div className="flex flex-wrap gap-2">
        {CORES_VEICULO.map(cor => (
          <button key={cor.valor} type="button" aria-label={cor.nome} aria-pressed={elemento.cor === cor.valor}
            className={cn('h-7 w-7 rounded-full border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', cor.classe, elemento.cor === cor.valor && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
            onClick={() => alterar({ cor: cor.valor })} />
        ))}
      </div>
    </div>}
    <CampoNumero rotulo="Rotação (graus)" valor={elemento.rotacao} minimo={-180} maximo={180} onAlterar={rotacao => alterar({ rotacao }, 'rotacao')} />
    {veiculo ? <>
      <CampoNumero rotulo="Comprimento na figura (mm)" valor={elemento.comprimento / 10} minimo={5} maximo={100} onAlterar={mm => alterar({ comprimento: mm * 10 }, 'comprimento')} />
      <CampoNumero rotulo="Largura na figura (mm)" valor={elemento.largura / 10} minimo={3} maximo={60} onAlterar={mm => alterar({ largura: mm * 10 }, 'largura')} />
    </> : <CampoNumero rotulo="Diâmetro na figura (mm)" valor={elemento.comprimento / 10} minimo={2} maximo={40} onAlterar={mm => alterar({ comprimento: mm * 10, largura: mm * 10 }, 'diametro')} />}
  </>;
}

function CamposCota({ cota, documento, onAlterarObjeto }: { cota: CotaCroqui; documento: DocumentoCroqui; onAlterarObjeto: AlterarObjeto }) {
  const descrever = (ponta: ExtremidadeCota) => {
    if (ponta.tipo === 'livre') return 'ponto livre';
    const alvo = documento.objetos.find(objeto => objeto.id === ponta.objetoId);
    const nome = alvo?.tipo === 'poste' ? alvo.rotulo || 'poste' : alvo?.tipo === 'automovel' ? alvo.rotulo || 'automóvel' : 'objeto';
    return ponta.ancora === 'centro' ? `${nome} (centro)` : `${nome} (${NOMES_ANCORAS[ponta.ancora] ?? ponta.ancora})`;
  };
  return <>
    <Label className="grid gap-1.5">
      Medida
      <Input key={cota.id} autoFocus={!cota.texto} placeholder="Ex.: 3,20 m" value={cota.texto} maxLength={LIMITE_TEXTO_CROQUI}
        onChange={evento => onAlterarObjeto({ ...cota, texto: evento.target.value }, `medida:${cota.id}`)}
        onKeyDown={evento => { if (evento.key === 'Enter') evento.currentTarget.blur(); }} />
    </Label>
    <dl className="grid gap-1 text-sm">
      <div><dt className="text-xs text-muted-foreground">Início</dt><dd>{descrever(cota.inicio)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Fim</dt><dd>{descrever(cota.fim)}</dd></div>
    </dl>
    <p className="text-xs text-muted-foreground">A medida é a digitada: o desenho não tem escala.</p>
  </>;
}

const SUPERFICIES_AREA = { asfalto: 'Asfalto', terra: 'Terra', calcada: 'Calçada', vegetacao: 'Vegetação' };

function CamposArea({ area, onAlterarObjeto }: { area: AreaCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <CampoSelecao rotulo="Superfície" valor={area.superficie} opcoes={SUPERFICIES_AREA} onAlterar={superficie => onAlterarObjeto({ ...area, superficie })} />
    <p className="text-xs text-muted-foreground">Arraste os cantos para ajustar o contorno. Clique em um ponto do meio de um lado para acrescentar um canto e dê duplo clique em um canto para retirá-lo.</p>
  </>;
}

const TITULOS: Record<ObjetoCroqui['tipo'], string> = {
  via: 'Via', cruzamento: 'Cruzamento', area: 'Superfície', automovel: 'Automóvel', poste: 'Poste', cota: 'Cota',
};

export function PainelCroqui({ documento, selecionado, onAlterarObjeto, onAlterarEnquadramento, onDuplicar, onExcluir }: Props) {
  return (
    <aside aria-label="Propriedades do croqui" className="flex min-h-0 w-full flex-col gap-4 overflow-y-auto rounded-md border bg-card p-4">
      {!selecionado ? <>
        <h2 className="text-base font-semibold">Figura</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="croqui-enquadramento">Enquadramento</Label>
          <Select value={documento.enquadramento} onValueChange={valor => onAlterarEnquadramento(valor === 'retrato' ? 'retrato' : 'paisagem')}>
            <SelectTrigger id="croqui-enquadramento"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="paisagem">16 × 12 cm (paisagem)</SelectItem>
              <SelectItem value="retrato">16 × 22 cm (retrato)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">Só o que está dentro da folha aparece na exportação. Use a roda do mouse para aproximar e arraste o fundo para deslocar a vista.</p>
      </> : <>
        <h2 className="text-base font-semibold">{TITULOS[selecionado.tipo]}</h2>
        {selecionado.tipo === 'via' && <CamposVia key={selecionado.id} via={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'cruzamento' && <CamposCruzamento key={selecionado.id} cruzamento={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'area' && <CamposArea area={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {(selecionado.tipo === 'automovel' || selecionado.tipo === 'poste') && <CamposElemento key={selecionado.id} elemento={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'cota' && <CamposCota cota={selecionado} documento={documento} onAlterarObjeto={onAlterarObjeto} />}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {selecionado.tipo !== 'cota' && <Button type="button" variant="outline" size="sm" onClick={onDuplicar}><Copy />Duplicar</Button>}
          <Button type="button" variant="destructive" size="sm" onClick={onExcluir}><Trash2 />Excluir</Button>
        </div>
      </>}
    </aside>
  );
}
