import { useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { rotuloPerfilModeloIa, type OpcaoModeloIa, type PerfilModeloIa } from '@shared/catalogos/modelos-ia.catalogo';

const PERFIS: PerfilModeloIa[] = ['rapido', 'equilibrado', 'maior_precisao'];

interface SeletorModeloIaProps {
  opcoes: OpcaoModeloIa[];
  selecionado?: string;
  desabilitado: boolean;
  onSelecionar?: (modelo: string) => void;
}

/** Sem campo de busca: cada provedor oferece poucos modelos. As setas e Enter percorrem a lista. */
export function SeletorModeloIa({ opcoes, selecionado, desabilitado, onSelecionar }: SeletorModeloIaProps) {
  const [aberto, setAberto] = useState(false);
  const listaRef = useRef<HTMLDivElement>(null);
  const atual = opcoes.find(opcao => opcao.id === selecionado);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          role="combobox"
          aria-expanded={aberto}
          aria-label="Modelo da IA para esta sessão"
          disabled={desabilitado || !onSelecionar}
          className="h-7 min-w-0 gap-1 px-2 text-xs font-normal text-muted-foreground [&_svg]:size-3.5"
        >
          <span className="truncate">{atual?.rotulo ?? 'Modelo configurado'}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
        onOpenAutoFocus={evento => { evento.preventDefault(); listaRef.current?.focus(); }}
      >
        <Command ref={listaRef} defaultValue={selecionado} shouldFilter={false} label="Modelos de IA" className="outline-none">
          <CommandList>
            {PERFIS.map(perfil => {
              const modelos = opcoes.filter(opcao => opcao.perfil === perfil);
              if (!modelos.length) return null;
              return (
                <CommandGroup key={perfil} heading={rotuloPerfilModeloIa(perfil)}>
                  {modelos.map(modelo => (
                    <CommandItem
                      key={modelo.id}
                      value={modelo.id}
                      className="gap-1.5 text-xs"
                      onSelect={() => { onSelecionar?.(modelo.id); setAberto(false); }}
                    >
                      <span className="min-w-0 flex-1 truncate">{modelo.rotulo}</span>
                      {modelo.etiquetas.map(etiqueta => (
                        <Badge key={etiqueta} variant="outline" className="shrink-0 px-1.5 py-0 text-[10px] font-normal">{etiqueta}</Badge>
                      ))}
                      <Check className={cn(modelo.id !== selecionado && 'invisible')} aria-label={modelo.id === selecionado ? 'Selecionado' : undefined} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
