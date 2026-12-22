import { useMemo, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  compararDadosIa,
  compararPalavrasIa,
  textoParaComparacaoIa,
  type TrechoComparado,
} from '@/lib/ia-comparacao';
import type { FragmentoIa } from '@shared/types/ia.types';

interface DialogoReescritaIaProps {
  htmlOriginal: string;
  htmlProposto: string;
  fragmentosOriginais: FragmentoIa[];
  fragmentosPropostos: FragmentoIa[];
  onAlterarFragmento: (id: string, texto: string) => void;
  onOpenChange: (open: boolean) => void;
  onConfirmar: () => void;
}

const juntar = (fragmentos: FragmentoIa[]) => fragmentos.map(fragmento => fragmento.texto).join(' ');

function TextoComparado({ trechos, lado }: { trechos: TrechoComparado[]; lado: 'removido' | 'acrescentado' }) {
  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
      {trechos.map((trecho, indice) => {
        if (trecho.tipo === 'igual') return <span key={indice}>{trecho.texto}</span>;
        if (trecho.tipo !== lado) return null;
        return trecho.tipo === 'removido'
          ? <del key={indice} className="rounded-sm bg-destructive/20 line-through decoration-2"><span className="sr-only">Removido: </span>{trecho.texto}</del>
          : <ins key={indice} className="rounded-sm bg-primary/20 underline decoration-2 underline-offset-2"><span className="sr-only">Acrescentado: </span>{trecho.texto}</ins>;
      })}
    </p>
  );
}

export function DialogoReescritaIa({
  htmlOriginal,
  htmlProposto,
  fragmentosOriginais,
  fragmentosPropostos,
  onAlterarFragmento,
  onOpenChange,
  onConfirmar,
}: DialogoReescritaIaProps) {
  const [editando, setEditando] = useState(false);
  // Durante a edição os destaques ficam ocultos: o recálculo acontece ao concluir.
  const trechos = useMemo(() => (
    editando ? [] : compararPalavrasIa(textoParaComparacaoIa(htmlOriginal), textoParaComparacaoIa(htmlProposto))
  ), [editando, htmlOriginal, htmlProposto]);
  const dados = compararDadosIa(juntar(fragmentosOriginais), juntar(fragmentosPropostos));
  const dadosMudaram = dados.removidos.length > 0 || dados.acrescentados.length > 0 || dados.reordenados;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Revisar reescrita da seleção</DialogTitle>
          <DialogDescription>O laudo só muda depois de Substituir seleção. Texto riscado sai; texto sublinhado entra.</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-2">
          <section className="min-w-0">
            <h3 className="mb-2 text-sm font-medium">Original</h3>
            <div className="max-h-[44vh] overflow-y-auto rounded-md border bg-muted/20 p-3">
              {editando
                ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{textoParaComparacaoIa(htmlOriginal)}</p>
                : <TextoComparado trechos={trechos} lado="removido" />}
            </div>
          </section>
          <section className="min-w-0">
            <h3 className="mb-2 text-sm font-medium">Proposta</h3>
            <div className="max-h-[44vh] space-y-2 overflow-y-auto rounded-md border bg-muted/20 p-3">
              {editando ? fragmentosPropostos.map((fragmento, indice) => (
                <Textarea
                  key={fragmento.id}
                  value={fragmento.texto}
                  onChange={evento => onAlterarFragmento(fragmento.id, evento.target.value)}
                  aria-label={`Trecho ${indice + 1} da proposta`}
                  className="min-h-20 resize-y bg-background text-sm"
                />
              )) : <TextoComparado trechos={trechos} lado="acrescentado" />}
            </div>
          </section>
        </div>
        {dadosMudaram && (
          <Alert variant="destructive" className="max-h-32 overflow-y-auto">
            <TriangleAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="text-xs">
              <p className="font-medium">Confira os dados antes de substituir.</p>
              {dados.removidos.length > 0 && <p>Saíram: {dados.removidos.join('; ')}</p>}
              {dados.acrescentados.length > 0 && <p>Entraram: {dados.acrescentados.join('; ')}</p>}
              {dados.reordenados && <p>Números, datas ou identificadores mudaram de ordem.</p>}
            </AlertDescription>
          </Alert>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="outline" disabled={!fragmentosPropostos.length} onClick={() => setEditando(atual => !atual)}>
            {editando ? 'Concluir edição' : 'Editar proposta'}
          </Button>
          <Button type="button" onClick={onConfirmar}>Substituir seleção</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
