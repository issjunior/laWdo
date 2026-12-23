import { Trash2 } from 'lucide-react';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { DocumentoCroqui, FundoCroqui } from '@shared/types/croqui.types';
import { CampoMarcacao, CampoNumero, CampoSelecao } from './campos';
import { CREDITOS_FUNDO, FONTES_FUNDO, removerFundo } from './fundo';

export function CamposFundo({ documento, fundo, onAlterarDocumento }: {
  documento: DocumentoCroqui; fundo: FundoCroqui; onAlterarDocumento: (documento: DocumentoCroqui, chave?: string) => void;
}) {
  const alterar = (parcial: Partial<FundoCroqui>, chave?: string) => onAlterarDocumento({ ...documento, fundo: { ...fundo, ...parcial } }, chave);
  const proporcao = fundo.altura / fundo.largura;
  return (
    <section aria-label="Imagem de fundo" className="grid gap-3 border-t pt-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">Imagem de fundo</h3>
        <AjudaTooltip rotulo="Ajuda sobre a imagem de fundo">
          <p>Destravada, arraste a imagem ou use as alças para alinhar. Trave antes de desenhar.</p>
        </AjudaTooltip>
      </div>
      <CampoMarcacao rotulo="Mostrar durante a edição" marcado={fundo.visivel} onAlterar={visivel => alterar({ visivel })} />
      <CampoMarcacao rotulo="Travar posição e tamanho" marcado={fundo.bloqueado} onAlterar={bloqueado => alterar({ bloqueado })} />
      {!fundo.bloqueado && <>
        <div className="grid grid-cols-2 gap-2">
          <CampoNumero rotulo="Posição X (mm)" valor={fundo.x / 10} minimo={-2000} maximo={2000} onAlterar={x => alterar({ x: x * 10 }, 'fundo-x')} />
          <CampoNumero rotulo="Posição Y (mm)" valor={fundo.y / 10} minimo={-2000} maximo={2000} onAlterar={y => alterar({ y: y * 10 }, 'fundo-y')} />
          <CampoNumero rotulo="Largura (mm)" valor={fundo.largura / 10} minimo={10} maximo={2000}
            onAlterar={largura => alterar({ largura: largura * 10, altura: largura * 10 * proporcao }, 'fundo-largura')} />
          <CampoNumero rotulo="Rotação (°)" valor={fundo.rotacao} minimo={-360} maximo={360} onAlterar={rotacao => alterar({ rotacao }, 'fundo-rotacao')} />
        </div>
      </>}
      <CampoNumero rotulo="Opacidade (%)" valor={fundo.opacidade * 100} minimo={5} maximo={100}
        onAlterar={valor => alterar({ opacidade: valor / 100 }, 'fundo-opacidade')} />
      <CampoSelecao rotulo="Origem" valor={fundo.fonte} opcoes={FONTES_FUNDO} onAlterar={fonte => alterar({ fonte, credito: CREDITOS_FUNDO[fonte] })} />
      <Label className="grid gap-1.5">
        Data da consulta
        <Input type="date" value={fundo.consultadoEm} onChange={evento => { if (evento.target.value) alterar({ consultadoEm: evento.target.value }, 'fundo-data'); }} />
      </Label>
      <Label className="grid gap-1.5">
        Crédito impresso
        <Input value={fundo.credito} maxLength={160} onChange={evento => alterar({ credito: evento.target.value }, 'fundo-credito')} />
      </Label>
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onAlterarDocumento(removerFundo(documento))}>
        <Trash2 />Remover fundo
      </Button>
    </section>
  );
}
