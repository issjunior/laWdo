import { Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ehAnotacao } from '@shared/croqui/documento';
import type { AreaCroqui, DocumentoCroqui, FrenagemCroqui, ObjetoCroqui, OrientacaoCroqui } from '@shared/types/croqui.types';
import { CamposAnotacao, CamposTexto, CamposTrajetoria } from './CamposAnotacoes';
import { CamposLegenda } from './CamposLegenda';
import { CampoSelecao } from './campos';
import { CamposCruzamento } from './CamposCruzamento';
import { CamposElemento } from './CamposElemento';
import { CamposFundo } from './CamposFundo';
import { CamposLinha, CamposPintura } from './CamposPintura';
import { CamposDetritos, CamposFrenagem, CamposSulcagem } from './CamposVestigios';
import { CamposVia } from './CamposVia';
import { ehElemento } from './geometria';
import { nomeDoObjeto } from './nomes';

/** O documento usa décimos de milímetro; os campos mostram milímetros da figura impressa.
 * `chave` agrupa edições seguidas do mesmo campo em uma única operação de desfazer. */
type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

interface Props {
  documento: DocumentoCroqui;
  selecionado: ObjetoCroqui | undefined;
  onAlterarObjeto: AlterarObjeto;
  onAlterarDocumento: (documento: DocumentoCroqui, chave?: string) => void;
  onDuplicar: () => void;
  onExcluir: () => void;
  onCriarPar: (marca: FrenagemCroqui, afastamento: number) => void;
}

const SUPERFICIES_AREA = { asfalto: 'Asfalto', terra: 'Terra', calcada: 'Calçada', vegetacao: 'Vegetação' };

function CamposArea({ area, onAlterarObjeto }: { area: AreaCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <CampoSelecao rotulo="Superfície" valor={area.superficie} opcoes={SUPERFICIES_AREA} onAlterar={superficie => onAlterarObjeto({ ...area, superficie })} />
    <p className="text-xs text-muted-foreground">Arraste os cantos para ajustar o contorno. Clique em um ponto do meio de um lado para acrescentar um canto e dê duplo clique em um canto para retirá-lo.</p>
  </>;
}


export function PainelCroqui({ documento, selecionado, onAlterarObjeto, onAlterarDocumento, onDuplicar, onExcluir, onCriarPar }: Props) {
  const alterarEnquadramento = (enquadramento: OrientacaoCroqui) => onAlterarDocumento({ ...documento, enquadramento });
  return (
    <aside aria-label="Propriedades do croqui" className="flex min-h-0 w-full flex-col gap-4 overflow-y-auto rounded-md border bg-card p-4">
      {!selecionado ? <>
        <h2 className="text-base font-semibold">Figura</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="croqui-enquadramento">Enquadramento</Label>
          <Select value={documento.enquadramento} onValueChange={valor => alterarEnquadramento(valor === 'retrato' ? 'retrato' : 'paisagem')}>
            <SelectTrigger id="croqui-enquadramento"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="paisagem">16 × 12 cm (paisagem)</SelectItem>
              <SelectItem value="retrato">16 × 22 cm (retrato)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">Só o que está dentro da folha aparece na exportação. Use a roda do mouse para aproximar e arraste o fundo para deslocar a vista.</p>
        <CamposLegenda documento={documento} onAlterarDocumento={onAlterarDocumento} onAlterarObjeto={onAlterarObjeto} />
        {documento.fundo && <CamposFundo documento={documento} fundo={documento.fundo} onAlterarDocumento={onAlterarDocumento} />}
      </> : <>
        <h2 className="text-base font-semibold">{nomeDoObjeto(selecionado)}</h2>
        {selecionado.tipo === 'via' && <CamposVia key={selecionado.id} via={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'cruzamento' && <CamposCruzamento key={selecionado.id} cruzamento={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'area' && <CamposArea area={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {ehElemento(selecionado) && <CamposElemento key={selecionado.id} elemento={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'pintura' && <CamposPintura key={selecionado.id} pintura={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'linha' && <CamposLinha key={selecionado.id} linha={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'frenagem' && <CamposFrenagem key={selecionado.id} marca={selecionado} onAlterarObjeto={onAlterarObjeto} onCriarPar={onCriarPar} />}
        {selecionado.tipo === 'sulcagem' && <CamposSulcagem key={selecionado.id} sulcagem={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'detritos' && <CamposDetritos key={selecionado.id} detritos={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'texto' && <CamposTexto objeto={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {selecionado.tipo === 'trajetoria' && <CamposTrajetoria trajetoria={selecionado} onAlterarObjeto={onAlterarObjeto} />}
        {ehAnotacao(selecionado) && <CamposAnotacao anotacao={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {!ehAnotacao(selecionado) && <Button type="button" variant="outline" size="sm" onClick={onDuplicar}><Copy />Duplicar</Button>}
          <Button type="button" variant="destructive" size="sm" onClick={onExcluir}><Trash2 />Excluir</Button>
        </div>
      </>}
    </aside>
  );
}
