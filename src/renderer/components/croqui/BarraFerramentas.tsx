import { useRef } from 'react';
import { ChevronDown, MousePointer2, Ruler, Slash, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { EstiloLinhaCroqui } from '@shared/types/croqui.types';
import type { FerramentaCena } from './CenaCroqui';
import { MODELOS_MEDICAO } from './estilo';

export function BotaoBarra({ rotulo, dica, icone: Icone, ativo, texto = false, ...props }: {
  rotulo: string;
  /** Explicação ao passar o mouse, quando o rótulo não basta. */
  dica?: string;
  icone: LucideIcon; ativo?: boolean; texto?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <Button type="button" variant={ativo ? 'default' : 'outline'} size={texto ? 'sm' : 'icon'} title={dica ?? rotulo} aria-label={rotulo} aria-pressed={ativo} {...props}>
      <Icone />{texto && rotulo}
    </Button>
  );
}

interface Props {
  ferramenta: FerramentaCena;
  onFerramenta: (ferramenta: FerramentaCena, estilo?: EstiloLinhaCroqui) => void;
}

function MenuMedicoes({ ferramenta, onFerramenta }: Props) {
  const escolheu = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={ferramenta === 'cota' ? 'default' : 'outline'} size="sm"><Ruler />Medições<ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto"
        // Após a escolha o foco não volta ao botão, para as setas e o espaço valerem no desenho.
        onCloseAutoFocus={evento => {
          if (escolheu.current) evento.preventDefault();
          escolheu.current = false;
        }}>
        {MODELOS_MEDICAO.map(modelo => (
          <DropdownMenuItem key={modelo.rotulo} onSelect={() => {
            escolheu.current = true;
            onFerramenta('cota', modelo.estilo);
          }}>
            {modelo.rotulo}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FerramentasDesenho(props: Props) {
  const { ferramenta, onFerramenta } = props;
  return <>
    <BotaoBarra texto rotulo="Selecionar" icone={MousePointer2} ativo={ferramenta === 'selecionar'} onClick={() => onFerramenta('selecionar')} />
    <BotaoBarra texto rotulo="Linha" dica="Linha com traço, pontas, espessura e cor ajustáveis" icone={Slash} ativo={ferramenta === 'seta'} onClick={() => onFerramenta('seta')} />
    <MenuMedicoes {...props} />
  </>;
}
