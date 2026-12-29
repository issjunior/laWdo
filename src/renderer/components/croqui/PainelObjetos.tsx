import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type Ref } from 'react';
import { ChevronDown, ChevronRight, Lock, LockOpen, PanelLeftClose, PanelLeftOpen, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { ObjetoCroqui } from '@shared/types/croqui.types';
import type { FerramentaCena } from './CenaCroqui';
import { Miniatura } from './Miniatura';
import { listarNomes } from './nomes';
import {
  acrescentarRecente, buscarItens, CATEGORIAS, chaveDoItem, gravarRecolhido, lerRecentes, lerRecolhido, normalizarBusca, type ItemPaleta,
} from './paleta';

/** Identifica o arraste de um item do painel; arquivos e textos soltos na folha são ignorados. */
export const TIPO_ARRASTE_OBJETO = 'application/x-lawdo-croqui-objeto';

export interface ControlePainelObjetos {
  focarBusca: () => void;
}

interface Props {
  ref: Ref<ControlePainelObjetos>;
  objetos: ObjetoCroqui[];
  selecionadosIds: readonly string[];
  ferramenta: FerramentaCena;
  onEscolher: (item: ItemPaleta) => void;
  onSelecionar: (id: string, somar: boolean) => void;
  onAlternarBloqueio: (objeto: ObjetoCroqui) => void;
  onExcluir: (objeto: ObjetoCroqui) => void;
}

/** Depois do clique o foco sai do botão, para as setas e o espaço valerem no desenho. */
const liberarFoco = (evento: MouseEvent<HTMLButtonElement>) => { if (evento.detail > 0) evento.currentTarget.blur(); };

function Grade({ itens, ferramenta, onEscolher, onUsar }: {
  itens: ItemPaleta[]; ferramenta: FerramentaCena; onEscolher: (item: ItemPaleta) => void; onUsar: (item: ItemPaleta) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-1">
      {itens.map(item => {
        const { acao } = item;
        const ativo = 'ferramenta' in acao ? acao.ferramenta === ferramenta : undefined;
        return (
          <li key={chaveDoItem(item)}>
            <button type="button" aria-pressed={ativo} draggable={'inserir' in acao}
              title={'inserir' in acao ? 'Clique para inserir ou arraste até a folha' : 'Clique e depois marque os pontos na folha'}
              className={cn('flex h-full w-full flex-col items-center gap-1 rounded-md border border-transparent p-1.5 text-center text-xs hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                ativo && 'border-primary bg-accent')}
              onClick={evento => { liberarFoco(evento); onUsar(item); onEscolher(item); }}
              onDragStart={evento => {
                evento.dataTransfer.setData(TIPO_ARRASTE_OBJETO, chaveDoItem(item));
                evento.dataTransfer.effectAllowed = 'copy';
              }}
              onDragEnd={evento => { if (evento.dataTransfer.dropEffect !== 'none') onUsar(item); }}>
              <Miniatura item={item} />
              {item.rotulo}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ListaDesenho({ objetos, selecionadosIds, onSelecionar, onAlternarBloqueio, onExcluir }: Omit<Props, 'ref' | 'ferramenta' | 'onEscolher'>) {
  const [filtro, setFiltro] = useState('');
  // O que está por cima no desenho vem primeiro.
  const nomes = useMemo(() => listarNomes(objetos).reverse(), [objetos]);
  const termo = normalizarBusca(filtro);
  const visiveis = nomes.filter(({ nome }) => normalizarBusca(nome).includes(termo));
  if (!objetos.length) return <p className="py-6 text-center text-sm text-muted-foreground">Nenhum objeto no desenho.</p>;
  return <>
    <Input type="search" value={filtro} aria-label="Filtrar objetos do desenho" placeholder="Filtrar" className="h-8 shrink-0" onChange={evento => setFiltro(evento.target.value)} />
    {!visiveis.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum objeto corresponde ao filtro.</p>}
    <ul className="min-h-0 flex-1 overflow-y-auto">
      {visiveis.map(({ objeto, nome }) => {
        const selecionado = selecionadosIds.includes(objeto.id);
        return (
          <li key={objeto.id} className={cn('flex items-center rounded-md', selecionado && 'bg-accent')}>
            <button type="button" aria-pressed={selecionado} title={nome}
              className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={evento => { liberarFoco(evento); onSelecionar(objeto.id, evento.shiftKey); }}>
              {nome}
            </button>
            <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`${objeto.bloqueado ? 'Destravar' : 'Travar'} ${nome}`}
              title={objeto.bloqueado ? 'Destravar' : 'Travar'} onClick={evento => { liberarFoco(evento); onAlternarBloqueio(objeto); }}>
              {objeto.bloqueado ? <Lock /> : <LockOpen className="text-muted-foreground" />}
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Excluir ${nome}`}
              title={objeto.bloqueado ? 'Destrave para excluir' : 'Excluir'} disabled={objeto.bloqueado} onClick={evento => { liberarFoco(evento); onExcluir(objeto); }}>
              <Trash2 />
            </Button>
          </li>
        );
      })}
    </ul>
  </>;
}

/** Tudo o que pode ser inserido, com busca, e a lista do que já está no desenho. */
export function PainelObjetos({ ref, ferramenta, onEscolher, ...lista }: Props) {
  const [recolhido, setRecolhido] = useState(lerRecolhido);
  const [aba, setAba] = useState('objetos');
  const [busca, setBusca] = useState('');
  const [recentes, setRecentes] = useState(lerRecentes);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(['Vias', 'Veículos']));
  const buscaRef = useRef<HTMLInputElement>(null);

  const recolher = (valor: boolean) => {
    setRecolhido(valor);
    gravarRecolhido(valor);
  };
  useImperativeHandle(ref, () => ({
    focarBusca: () => {
      setRecolhido(false);
      gravarRecolhido(false);
      setAba('objetos');
      // O campo só existe depois que o painel e a aba abrem.
      window.setTimeout(() => buscaRef.current?.select());
    },
  }), []);

  const usar = (item: ItemPaleta) => setRecentes(atuais => acrescentarRecente(atuais, item));
  const encontrados = buscarItens(busca);
  const grade = { ferramenta, onEscolher, onUsar: usar };

  if (recolhido) {
    return (
      <Button type="button" variant="outline" size="icon" aria-label="Mostrar objetos" title="Mostrar objetos (Ctrl+F)" onClick={() => recolher(false)}><PanelLeftOpen /></Button>
    );
  }
  return (
    <aside aria-label="Objetos do croqui" className="flex min-h-0 w-60 flex-col rounded-md border bg-card p-2">
      <Tabs value={aba} onValueChange={setAba} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-1">
          <TabsList className="grid flex-1 grid-cols-2">
            <TabsTrigger value="objetos" className="px-2">Objetos</TabsTrigger>
            <TabsTrigger value="desenho" className="px-2">No desenho</TabsTrigger>
          </TabsList>
          <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Recolher painel" title="Recolher painel" onClick={() => recolher(true)}><PanelLeftClose /></Button>
        </div>

        <TabsContent value="objetos" className="flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden">
          <div className="relative shrink-0">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input ref={buscaRef} type="search" value={busca} aria-label="Buscar objeto" placeholder="Buscar objeto" title="Buscar objeto (Ctrl+F)" className="h-9 pl-8"
              onChange={evento => setBusca(evento.target.value)}
              onKeyDown={(evento: KeyboardEvent<HTMLInputElement>) => {
                if (evento.key !== 'Enter' || !encontrados.length) return;
                evento.preventDefault();
                evento.currentTarget.blur();
                usar(encontrados[0]);
                onEscolher(encontrados[0]);
              }} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {normalizarBusca(busca) ? (
              encontrados.length ? <Grade itens={encontrados} {...grade} />
                : <p className="py-6 text-center text-sm text-muted-foreground">Nenhum objeto encontrado. Tente outro nome.</p>
            ) : <>
              {recentes.length > 0 && (
                <section aria-label="Usados recentemente" className="mb-2 border-b pb-2">
                  <h3 className="px-1 py-1.5 text-xs font-medium text-muted-foreground">Usados recentemente</h3>
                  <Grade itens={recentes} {...grade} />
                </section>
              )}
              {CATEGORIAS.map(({ nome, icone: Icone, itens }) => {
                const aberta = abertas.has(nome);
                return (
                  <Collapsible key={nome} open={aberta} onOpenChange={abrir => setAbertas(atuais => {
                    const novas = new Set(atuais);
                    if (abrir) novas.add(nome); else novas.delete(nome);
                    return novas;
                  })}>
                    <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Icone aria-hidden="true" className="size-4 text-muted-foreground" />
                      <span className="flex-1 text-left">{nome}</span>
                      {aberta ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronRight aria-hidden="true" className="size-4" />}
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pb-2"><Grade itens={itens} {...grade} /></CollapsibleContent>
                  </Collapsible>
                );
              })}
            </>}
          </div>
        </TabsContent>

        <TabsContent value="desenho" className="flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden">
          <ListaDesenho {...lista} />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
