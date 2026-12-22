import {
  Car, ChevronDown, Footprints, MessageSquare, MousePointer2, PersonStanding, Route, Ruler, Signpost, TreePine, type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ELEMENTOS_CROQUI, TIPOS_ELEMENTO, type GrupoElementoCroqui } from '@shared/croqui/catalogo';
import type { FormaPinturaCroqui, LinhaPinturaCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import type { FerramentaCena } from './CenaCroqui';

export type Insercao = TipoElementoCroqui | 'via' | 'cruzamento-t' | 'cruzamento' | 'frenagem' | 'fragmento' | 'detritos'
  | `pintura-${FormaPinturaCroqui}` | `linha-${LinhaPinturaCroqui['estilo']}` | 'texto';

type Item = { rotulo: string; separar?: boolean } & ({ inserir: Insercao } | { ferramenta: FerramentaCena });

const doGrupo = (grupo: GrupoElementoCroqui): Item[] => TIPOS_ELEMENTO
  .filter(tipo => ELEMENTOS_CROQUI[tipo].grupo === grupo)
  .map(tipo => ({ rotulo: ELEMENTOS_CROQUI[tipo].nome, inserir: tipo }));

const MENUS: { rotulo: string; icone: LucideIcon; itens: Item[] }[] = [
  {
    rotulo: 'Vias', icone: Route, itens: [
      { rotulo: 'Via', inserir: 'via' },
      { rotulo: 'Cruzamento em T', inserir: 'cruzamento-t' },
      { rotulo: 'Cruzamento de quatro braços', inserir: 'cruzamento' },
      { rotulo: 'Área (superfície)', ferramenta: 'area' },
    ],
  },
  { rotulo: 'Veículos', icone: Car, itens: doGrupo('veiculo') },
  { rotulo: 'Pessoas', icone: PersonStanding, itens: doGrupo('pessoa') },
  {
    rotulo: 'Vestígios', icone: Footprints, itens: [
      { rotulo: 'Marca de frenagem', inserir: 'frenagem' },
      { rotulo: 'Sulcagem', ferramenta: 'sulcagem' },
      { rotulo: 'Fragmento', inserir: 'fragmento' },
      { rotulo: 'Área de detritos', inserir: 'detritos' },
      { rotulo: ELEMENTOS_CROQUI['ponto-impacto'].nome, inserir: 'ponto-impacto', separar: true },
    ],
  },
  {
    rotulo: 'Sinalização', icone: Signpost, itens: [
      { rotulo: 'Linha contínua', inserir: 'linha-continua' },
      { rotulo: 'Linha seccionada', inserir: 'linha-seccionada' },
      { rotulo: 'Linha dupla', inserir: 'linha-dupla' },
      { rotulo: 'Faixa de pedestres', inserir: 'pintura-faixa-pedestres' },
      { rotulo: 'Linha de retenção', inserir: 'pintura-retencao' },
      { rotulo: 'Seta de direção', inserir: 'pintura-seta' },
      ...doGrupo('sinalizacao').map((item, indice) => ({ ...item, separar: indice === 0 })),
    ],
  },
  { rotulo: 'Urbanos', icone: TreePine, itens: doGrupo('urbano') },
  {
    rotulo: 'Anotações', icone: MessageSquare, itens: [
      { rotulo: 'Seta', ferramenta: 'seta' },
      { rotulo: 'Balão', ferramenta: 'balao' },
      { rotulo: 'Circunferência', ferramenta: 'circulo' },
      { rotulo: 'Texto', inserir: 'texto' },
      { rotulo: 'Trajetória', ferramenta: 'trajetoria' },
      { rotulo: ELEMENTOS_CROQUI.norte.nome, inserir: 'norte', separar: true },
    ],
  },
];

export function BotaoBarra({ rotulo, icone: Icone, ativo, texto = false, ...props }: {
  rotulo: string; icone: LucideIcon; ativo?: boolean; texto?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <Button type="button" variant={ativo ? 'default' : 'outline'} size={texto ? 'sm' : 'icon'} title={rotulo} aria-label={rotulo} aria-pressed={ativo} {...props}>
      <Icone />{texto && rotulo}
    </Button>
  );
}

interface Props {
  ferramenta: FerramentaCena;
  onFerramenta: (ferramenta: FerramentaCena) => void;
  onInserir: (tipo: Insercao) => void;
}

export function FerramentasDesenho({ ferramenta, onFerramenta, onInserir }: Props) {
  return <>
    <BotaoBarra texto rotulo="Selecionar" icone={MousePointer2} ativo={ferramenta === 'selecionar'} onClick={() => onFerramenta('selecionar')} />
    {MENUS.map(({ rotulo, icone: Icone, itens }) => (
      <DropdownMenu key={rotulo}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant={itens.some(item => 'ferramenta' in item && item.ferramenta === ferramenta) ? 'default' : 'outline'} size="sm">
            <Icone />{rotulo}<ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          {itens.map(item => (
            <div key={item.rotulo}>
              {item.separar && <DropdownMenuSeparator />}
              <DropdownMenuItem onSelect={() => { if ('inserir' in item) onInserir(item.inserir); else onFerramenta(item.ferramenta); }}>
                {item.rotulo}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ))}
    <BotaoBarra texto rotulo="Cota" icone={Ruler} ativo={ferramenta === 'cota'} onClick={() => onFerramenta('cota')} />
  </>;
}
