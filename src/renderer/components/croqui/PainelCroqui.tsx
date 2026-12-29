import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal,
  AlignStartVertical, AlignVerticalSpaceAround, BringToFront, Copy, Lock, LockOpen, Maximize2, SendToBack, Trash2, type LucideIcon,
} from 'lucide-react';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Button } from '@/components/ui/button';
import { OpcaoCartao } from '@/components/ui/opcao-cartao';
import { RadioGroup } from '@/components/ui/radio-group';
import { ehAnotacao } from '@shared/croqui/documento';
import type {
  AreaCroqui, DocumentoCroqui, ElementoCroqui, FrenagemCroqui, ObjetoCroqui, OrientacaoCroqui, PosicaoVeiculoCroqui,
} from '@shared/types/croqui.types';
import { contarAlinhaveis, type Alinhamento, type Distribuicao } from './alinhamento';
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
  onAlinhar: (modo: Alinhamento) => void;
  onDistribuir: (eixo: Distribuicao) => void;
  onCriarPar: (marca: FrenagemCroqui, afastamento: number) => void;
  onAlternarBloqueio: () => void;
  onOrdenar: (direcao: 'frente' | 'tras') => void;
  onAjustarFragmentos: (id: string | null) => void;
  onCriarPosicao: (elemento: ElementoCroqui, posicao: PosicaoVeiculoCroqui) => void;
}

const SUPERFICIES_AREA = { asfalto: 'Asfalto', terra: 'Terra', calcada: 'Calçada', vegetacao: 'Vegetação' };

const FOLHAS: { valor: OrientacaoCroqui; titulo: string; medida: string; formato: string }[] = [
  { valor: 'paisagem', titulo: 'Paisagem', medida: '16 × 12 cm', formato: 'h-6 w-8' },
  { valor: 'retrato', titulo: 'Retrato', medida: '16 × 22 cm', formato: 'h-8 w-6' },
];

const GESTOS = [
  ['Roda do mouse', 'Zoom no ponteiro'],
  ['Arrastar no vazio', 'Selecionar vários'],
  ['Shift + arrastar', 'Selecionar de qualquer ponto'],
  ['Shift + clique', 'Acrescentar ou retirar'],
  ['Alt + arrastar', 'Mover sem aderir às guias'],
  ['Ctrl + F', 'Buscar objeto'],
];

const ALINHAMENTOS: { modo: Alinhamento; rotulo: string; icone: LucideIcon }[] = [
  { modo: 'esquerda', rotulo: 'Alinhar à esquerda', icone: AlignStartVertical },
  { modo: 'centro', rotulo: 'Alinhar pelo centro', icone: AlignCenterVertical },
  { modo: 'direita', rotulo: 'Alinhar à direita', icone: AlignEndVertical },
  { modo: 'topo', rotulo: 'Alinhar pelo topo', icone: AlignStartHorizontal },
  { modo: 'meio', rotulo: 'Alinhar pelo meio', icone: AlignCenterHorizontal },
  { modo: 'base', rotulo: 'Alinhar pela base', icone: AlignEndHorizontal },
];
const DISTRIBUICOES: { eixo: Distribuicao; rotulo: string; icone: LucideIcon }[] = [
  { eixo: 'horizontal', rotulo: 'Distribuir na horizontal', icone: AlignHorizontalSpaceAround },
  { eixo: 'vertical', rotulo: 'Distribuir na vertical', icone: AlignVerticalSpaceAround },
];

function CamposAlinhamento({ selecionados, onAlinhar, onDistribuir }: Pick<Props, 'selecionados' | 'onAlinhar' | 'onDistribuir'>) {
  const { total, livres } = contarAlinhaveis(selecionados);
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">Alinhar e distribuir</span>
      <div className="flex flex-wrap gap-1">
        {ALINHAMENTOS.map(({ modo, rotulo, icone: Icone }) => (
          <Button key={modo} type="button" variant="outline" size="icon" className="size-8" title={rotulo} aria-label={rotulo}
            disabled={total < 2 || !livres} onClick={() => onAlinhar(modo)}><Icone /></Button>
        ))}
        {DISTRIBUICOES.map(({ eixo, rotulo, icone: Icone }) => (
          <Button key={eixo} type="button" variant="outline" size="icon" className="size-8" title={`${rotulo} (três ou mais objetos)`} aria-label={rotulo}
            disabled={livres < 3} onClick={() => onDistribuir(eixo)}><Icone /></Button>
        ))}
      </div>
    </div>
  );
}

function CamposArea({ area, onAlterarObjeto }: { area: AreaCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <CampoSelecao rotulo="Superfície" valor={area.superficie} opcoes={SUPERFICIES_AREA} onAlterar={superficie => onAlterarObjeto({ ...area, superficie })} />
    <p className="text-xs text-muted-foreground">Arraste os cantos para ajustar o contorno. Clique em um ponto do meio de um lado para acrescentar um canto e dê duplo clique em um canto para retirá-lo.</p>
  </>;
}


export function PainelCroqui({
  documento, selecionados, fragmentosId, onAlterarObjeto, onAlterarDocumento, onDuplicar, onExcluir, onAlinhar, onDistribuir, onCriarPar,
  onAlternarBloqueio, onOrdenar, onAjustarFragmentos, onCriarPosicao,
}: Props) {
  const alterarEnquadramento = (enquadramento: OrientacaoCroqui) => onAlterarDocumento(trocarEnquadramento(documento, enquadramento));
  const selecionado = selecionados.length === 1 ? selecionados[0] : undefined;
  const travados = selecionados.length > 0 && selecionados.every(objeto => objeto.bloqueado);
  return (
    <aside aria-label="Propriedades do croqui" className="flex min-h-0 w-full flex-col gap-4 overflow-y-auto rounded-md border bg-card p-4">
      {!selecionados.length ? <>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Figura</h2>
          <AjudaTooltip rotulo="Ajuda sobre a figura">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {GESTOS.map(([gesto, efeito]) => (
                <div key={gesto} className="contents"><dt className="font-medium">{gesto}</dt><dd className="text-muted-foreground">{efeito}</dd></div>
              ))}
            </dl>
            <p className="border-t pt-1">Só o que está dentro da folha é exportado.</p>
          </AjudaTooltip>
        </div>
        <RadioGroup aria-label="Enquadramento" className="grid-cols-2" value={documento.enquadramento}
          onValueChange={valor => alterarEnquadramento(valor === 'retrato' ? 'retrato' : 'paisagem')}>
          {FOLHAS.map(folha => (
            <OpcaoCartao key={folha.valor} value={folha.valor} titulo={folha.titulo} className="gap-2 rounded-xl">
              <span className="flex h-8 items-center">
                <span aria-hidden="true" className={`${folha.formato} rounded-sm border-2 border-muted-foreground/50 group-data-[state=checked]:border-primary`} />
              </span>
              <span className="text-xs text-muted-foreground">{folha.medida}</span>
            </OpcaoCartao>
          ))}
        </RadioGroup>
        <Button type="button" variant="secondary" size="sm" disabled={!documento.objetos.length && !documento.fundo}
          onClick={() => { const ajustado = ajustarDesenho(documento); if (ajustado !== documento) onAlterarDocumento(ajustado); }}>
          <Maximize2 />Ajustar desenho à folha
        </Button>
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
        {!selecionado && <CamposAlinhamento selecionados={selecionados} onAlinhar={onAlinhar} onDistribuir={onDistribuir} />}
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
