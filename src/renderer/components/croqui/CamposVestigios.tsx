import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LIMITE_FRAGMENTOS, LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type { DetritosCroqui, FrenagemCroqui, ObjetoCroqui, SulcagemCroqui } from '@shared/types/croqui.types';
import { CampoNumero } from './campos';
import { alterarDispersao, alterarQuantidade, alterarTamanho, raioDispersao, tamanhoMedio } from './vestigios';

type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

function Identificacao({ objeto, onAlterarObjeto }: { objeto: FrenagemCroqui | SulcagemCroqui | DetritosCroqui; onAlterarObjeto: AlterarObjeto }) {
  return (
    <Label className="grid gap-1.5">
      Identificação
      <Input value={objeto.rotulo} maxLength={LIMITE_TEXTO_CROQUI} onChange={evento => onAlterarObjeto({ ...objeto, rotulo: evento.target.value }, `rotulo:${objeto.id}`)} />
    </Label>
  );
}

export function CamposFrenagem({ marca, onAlterarObjeto, onCriarPar }: {
  marca: FrenagemCroqui; onAlterarObjeto: AlterarObjeto; onCriarPar: (marca: FrenagemCroqui, afastamento: number) => void;
}) {
  const [afastamento, setAfastamento] = useState(9);
  return <>
    <Identificacao objeto={marca} onAlterarObjeto={onAlterarObjeto} />
    <CampoNumero rotulo="Largura na figura (mm)" valor={marca.largura / 10} minimo={0.5} maximo={8} onAlterar={mm => onAlterarObjeto({ ...marca, largura: mm * 10 }, `largura:${marca.id}`)} />
    <section className="grid gap-2 border-t pt-3">
      <h3 className="text-sm font-semibold">Par paralelo</h3>
      <CampoNumero rotulo="Afastamento (mm)" valor={afastamento} minimo={-40} maximo={40} onAlterar={setAfastamento} />
      <Button type="button" variant="outline" size="sm" onClick={() => onCriarPar(marca, afastamento * 10)}><Copy />Criar marca paralela</Button>
      <p className="text-xs text-muted-foreground">Cada marca é independente: ajuste extremidades e curva de uma sem mover a outra.</p>
    </section>
  </>;
}

export function CamposSulcagem({ sulcagem, onAlterarObjeto }: { sulcagem: SulcagemCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <Identificacao objeto={sulcagem} onAlterarObjeto={onAlterarObjeto} />
    <CampoNumero rotulo="Espessura na figura (mm)" valor={sulcagem.espessura / 10} minimo={0.3} maximo={5} onAlterar={mm => onAlterarObjeto({ ...sulcagem, espessura: mm * 10 }, `espessura:${sulcagem.id}`)} />
    <p className="text-xs text-muted-foreground">Arraste os pontos para ajustar o traçado. O ponto azul acrescenta um ponto e o duplo clique retira.</p>
  </>;
}

export function CamposDetritos({ detritos, onAlterarObjeto }: { detritos: DetritosCroqui; onAlterarObjeto: AlterarObjeto }) {
  const chave = (campo: string) => `${campo}:${detritos.id}`;
  const varios = detritos.fragmentos.length > 1;
  return <>
    <Identificacao objeto={detritos} onAlterarObjeto={onAlterarObjeto} />
    <CampoNumero rotulo="Quantidade" valor={detritos.fragmentos.length} minimo={1} maximo={LIMITE_FRAGMENTOS} onAlterar={quantidade => onAlterarObjeto(alterarQuantidade(detritos, quantidade), chave('quantidade'))} />
    <CampoNumero rotulo="Tamanho médio (mm)" valor={tamanhoMedio(detritos) / 10} minimo={0.5} maximo={10} onAlterar={mm => onAlterarObjeto(alterarTamanho(detritos, mm * 10), chave('tamanho'))} />
    {varios && <CampoNumero rotulo="Dispersão (raio em mm)" valor={raioDispersao(detritos) / 10} minimo={1} maximo={80} onAlterar={mm => onAlterarObjeto(alterarDispersao(detritos, mm * 10), chave('dispersao'))} />}
    <p className="text-xs text-muted-foreground">Arraste a caixa para levar a área inteira; as alças giram, ampliam e esticam. Para mexer em um fragmento por vez, dê duplo clique na caixa: o ponto branco o move e o duplo clique o retira.</p>
  </>;
}
