import { BringToFront, Copy, Lock, LockOpen, Maximize2, SendToBack, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ehAnotacao } from '@shared/croqui/documento';
import type {
  AreaCroqui, DocumentoCroqui, ElementoCroqui, FrenagemCroqui, ObjetoCroqui, OrientacaoCroqui, PosicaoVeiculoCroqui,
} from '@shared/types/croqui.types';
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
import { ajustarDesenho, trocarEnquadramento } from './transformacao';

/** O documento usa décimos de milímetro; os campos mostram milímetros da figura impressa.
 * `chave` agrupa edições seguidas do mesmo campo em uma única operação de desfazer. */
type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

interface Props {
  documento: DocumentoCroqui;
  selecionados: ObjetoCroqui[];
  fragmentosId: string | null;
  onAlterarObjeto: AlterarObjeto;
  onAlterarDocumento: (documento: DocumentoCroqui, chave?: string) => void;
  onDuplicar: () => void;
  onExcluir: () => void;
  onCriarPar: (marca: FrenagemCroqui, afastamento: number) => void;
  onAlternarBloqueio: () => void;
  onOrdenar: (direcao: 'frente' | 'tras') => void;
  onAjustarFragmentos: (id: string | null) => void;
  onCriarPosicao: (elemento: ElementoCroqui, posicao: PosicaoVeiculoCroqui) => void;
}

const SUPERFICIES_AREA = { asfalto: 'Asfalto', terra: 'Terra', calcada: 'Calçada', vegetacao: 'Vegetação' };

function CamposArea({ area, onAlterarObjeto }: { area: AreaCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <CampoSelecao rotulo="Superfície" valor={area.superficie} opcoes={SUPERFICIES_AREA} onAlterar={superficie => onAlterarObjeto({ ...area, superficie })} />
    <p className="text-xs text-muted-foreground">Arraste os cantos para ajustar o contorno. Clique em um ponto do meio de um lado para acrescentar um canto e dê duplo clique em um canto para retirá-lo.</p>
  </>;
}


export function PainelCroqui({
  documento, selecionados, fragmentosId, onAlterarObjeto, onAlterarDocumento, onDuplicar, onExcluir, onCriarPar,
  onAlternarBloqueio, onOrdenar, onAjustarFragmentos, onCriarPosicao,
}: Props) {
  const alterarEnquadramento = (enquadramento: OrientacaoCroqui) => onAlterarDocumento(trocarEnquadramento(documento, enquadramento));
  const selecionado = selecionados.length === 1 ? selecionados[0] : undefined;
  const travados = selecionados.length > 0 && selecionados.every(objeto => objeto.bloqueado);
  return (
    <aside aria-label="Propriedades do croqui" className="flex min-h-0 w-full flex-col gap-4 overflow-y-auto rounded-md border bg-card p-4">
      {!selecionados.length ? <>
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
        <Button type="button" variant="outline" size="sm" disabled={!documento.objetos.length && !documento.fundo}
          onClick={() => { const ajustado = ajustarDesenho(documento); if (ajustado !== documento) onAlterarDocumento(ajustado); }}>
          <Maximize2 />Ajustar desenho à folha
        </Button>
        <p className="text-xs text-muted-foreground">Só o que está dentro da folha aparece na exportação. Use a roda do mouse para aproximar; o botão do meio, a barra de espaço ou Mover vista deslocam a folha.</p>
        <p className="text-xs text-muted-foreground">Arraste sobre um espaço vazio para selecionar vários objetos; com Shift, a seleção começa em qualquer lugar e o clique acrescenta ou retira.</p>
        <CamposLegenda documento={documento} onAlterarDocumento={onAlterarDocumento} onAlterarObjeto={onAlterarObjeto} />
        {documento.fundo && <CamposFundo documento={documento} fundo={documento.fundo} onAlterarDocumento={onAlterarDocumento} />}
      </> : <>
        <h2 className="text-base font-semibold">{selecionado ? nomeDoObjeto(selecionado) : `${selecionados.length} objetos`}</h2>
        {travados && <p className="text-xs text-muted-foreground">Travado: destrave para mover, editar ou excluir.</p>}
        {selecionado && (
          <fieldset disabled={selecionado.bloqueado} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            {selecionado.tipo === 'via' && <CamposVia key={selecionado.id} via={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'cruzamento' && <CamposCruzamento key={selecionado.id} cruzamento={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'area' && <CamposArea area={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {ehElemento(selecionado) && <CamposElemento key={selecionado.id} elemento={selecionado} objetos={documento.objetos}
              onAlterarObjeto={onAlterarObjeto} onCriarPosicao={onCriarPosicao} />}
            {selecionado.tipo === 'pintura' && <CamposPintura key={selecionado.id} pintura={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'linha' && <CamposLinha key={selecionado.id} linha={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'frenagem' && <CamposFrenagem key={selecionado.id} marca={selecionado} onAlterarObjeto={onAlterarObjeto} onCriarPar={onCriarPar} />}
            {selecionado.tipo === 'sulcagem' && <CamposSulcagem key={selecionado.id} sulcagem={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'detritos' && <>
              <CamposDetritos key={selecionado.id} detritos={selecionado} onAlterarObjeto={onAlterarObjeto} />
              <Button type="button" variant="outline" size="sm" aria-pressed={fragmentosId === selecionado.id}
                onClick={() => onAjustarFragmentos(fragmentosId === selecionado.id ? null : selecionado.id)}>
                {fragmentosId === selecionado.id ? 'Concluir ajuste dos fragmentos' : 'Ajustar fragmentos'}
              </Button>
            </>}
            {selecionado.tipo === 'texto' && <CamposTexto objeto={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {selecionado.tipo === 'trajetoria' && <CamposTrajetoria trajetoria={selecionado} onAlterarObjeto={onAlterarObjeto} />}
            {ehAnotacao(selecionado) && <CamposAnotacao anotacao={selecionado} objetos={documento.objetos} onAlterarObjeto={onAlterarObjeto} />}
          </fieldset>
        )}
        {!selecionado && <p className="text-xs text-muted-foreground">Arraste a caixa para mover o conjunto; as alças giram e redimensionam. As setas do teclado movem 1 mm, ou 5 mm com Shift.</p>}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button type="button" variant="outline" size="sm" onClick={onDuplicar}><Copy />Duplicar</Button>
          <Button type="button" variant="outline" size="sm" onClick={onAlternarBloqueio}>{travados ? <><LockOpen />Destravar</> : <><Lock />Travar</>}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOrdenar('frente')}><BringToFront />Frente</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOrdenar('tras')}><SendToBack />Trás</Button>
          <Button type="button" variant="destructive" size="sm" disabled={travados} onClick={onExcluir}><Trash2 />Excluir</Button>
        </div>
      </>}
    </aside>
  );
}
