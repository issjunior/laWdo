import { useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { PERFIS_MODELO_IA, PROVEDOR_RECOMENDADO_IA, PROVEDORES_IA, ROTULOS_PROVEDORES_IA, type OpcaoModeloIa } from '@shared/catalogos/modelos-ia.catalogo';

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
          variant="outline"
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
        className="w-96 max-w-[calc(100vw-2rem)] p-0"
        onOpenAutoFocus={evento => { evento.preventDefault(); listaRef.current?.focus(); }}
      >
        <Command ref={listaRef} defaultValue={selecionado} shouldFilter={false} label="Modelos de IA" className="outline-none">
          <CommandList className="max-h-96">
            {PROVEDORES_IA.map(provedor => {
              const modelos = PERFIS_MODELO_IA.flatMap(perfil => (
                opcoes.filter(opcao => opcao.provedor === provedor && opcao.perfil === perfil)
              ));
              if (!modelos.length) return null;
              return (
                <CommandGroup
                  key={provedor}
                  heading={(
                    <div className="flex items-center gap-2">
                      {ROTULOS_PROVEDORES_IA[provedor]}
                      {provedor === PROVEDOR_RECOMENDADO_IA && (
                        <Badge className="px-1.5 py-0 text-[10px] font-medium tracking-normal">recomendado</Badge>
                      )}
                    </div>
                  )}
                  className="[&:not(:first-child)]:border-t [&_[cmdk-group-heading]]:mb-1 [&_[cmdk-group-heading]]:rounded-sm [&_[cmdk-group-heading]]:bg-muted [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-foreground">
                  {modelos.map(modelo => (
                    <CommandItem
                      key={modelo.id}
                      value={modelo.id}
                      className="text-xs"
                      onSelect={() => { onSelecionar?.(modelo.id); setAberto(false); }}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="truncate">
                          {modelo.rotulo}
                          {modelo.situacao.length > 0 && (
                            <span className="text-[11px] text-muted-foreground"> · {modelo.situacao.join(' · ')}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {modelo.capacidades.map(({ rotulo, disponivel }) => (
                            <Badge
                              key={rotulo}
                              variant="outline"
                              className={cn('shrink-0 px-1.5 py-0 text-[10px] font-normal', !disponivel && 'text-muted-foreground')}
                            >
                              {disponivel ? rotulo : (
                                <>
                                  <s aria-hidden="true">{rotulo}</s>
                                  <span className="sr-only">{rotulo}: não</span>
                                </>
                              )}
                            </Badge>
                          ))}
                        </div>
                      </div>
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
