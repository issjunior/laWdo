import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type { DocumentoCroqui, ObjetoCroqui } from '@shared/types/croqui.types';
import { CampoMarcacao } from './campos';
import { entradasLegenda, itensDaLegenda, LEGENDA_PADRAO, type EntradaLegenda } from './legenda';

export function CamposLegenda({ documento, onAlterarDocumento, onAlterarObjeto }: {
  documento: DocumentoCroqui;
  onAlterarDocumento: (documento: DocumentoCroqui, chave?: string) => void;
  onAlterarObjeto: (objeto: ObjetoCroqui, chave?: string) => void;
}) {
  const legenda = documento.legenda ?? { ...LEGENDA_PADRAO, visivel: false };
  const entradas = entradasLegenda(documento);
  const gravar = (novas: EntradaLegenda[], chave?: string) => onAlterarDocumento({ ...documento, legenda: { ...legenda, itens: itensDaLegenda(novas) } }, chave);
  const alterarEntrada = (indice: number, campos: Partial<EntradaLegenda>, chave?: string) => gravar(entradas.map((item, i) => i === indice ? { ...item, ...campos } : item), chave);
  const mover = (indice: number, passo: 1 | -1) => {
    const novas = [...entradas];
    [novas[indice], novas[indice + passo]] = [novas[indice + passo], novas[indice]];
    gravar(novas);
  };

  return (
    <section className="grid gap-3 border-t pt-3">
      <h3 className="text-sm font-semibold">Legenda do croqui</h3>
      <CampoMarcacao rotulo="Mostrar legenda" marcado={legenda.visivel} onAlterar={visivel => onAlterarDocumento({ ...documento, legenda: { ...legenda, visivel } })} />
      {legenda.visivel && <>
        {!entradas.length && <p className="text-xs text-muted-foreground">Identifique veículos, pessoas ou vestígios para preencher a legenda.</p>}
        {entradas.map((entrada, indice) => {
          const objeto = documento.objetos.find(item => item.id === entrada.objetoId);
          return (
            <div key={entrada.objetoId} className="grid gap-1.5 rounded-md border p-2">
              <div className="flex items-center gap-1">
                <Checkbox aria-label={`Mostrar ${entrada.codigo} na legenda`} checked={!entrada.oculto}
                  onCheckedChange={valor => alterarEntrada(indice, { oculto: valor !== true })} />
                <Input aria-label={`Código de ${entrada.codigo}`} className="h-8" value={entrada.codigo} maxLength={LIMITE_TEXTO_CROQUI}
                  onChange={evento => {
                    // O código é o identificador do próprio objeto; em branco ele sairia da legenda.
                    if (objeto && 'rotulo' in objeto && evento.target.value) onAlterarObjeto({ ...objeto, rotulo: evento.target.value }, `rotulo:${objeto.id}`);
                  }} />
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Subir ${entrada.codigo}`} disabled={indice === 0} onClick={() => mover(indice, -1)}><ArrowUp /></Button>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Descer ${entrada.codigo}`} disabled={indice === entradas.length - 1} onClick={() => mover(indice, 1)}><ArrowDown /></Button>
              </div>
              <Input aria-label={`Descrição de ${entrada.codigo}`} className="h-8" value={entrada.descricao} maxLength={LIMITE_TEXTO_CROQUI}
                onChange={evento => alterarEntrada(indice, { descricao: evento.target.value }, `descricao:${entrada.objetoId}`)} />
            </div>
          );
        })}
        {entradas.length > 0 && <p className="text-xs text-muted-foreground">Arraste o quadro na folha para posicioná-lo.</p>}
      </>}
    </section>
  );
}
