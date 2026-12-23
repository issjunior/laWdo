import { useRef } from 'react';
import {
  Car, ChevronDown, Footprints, MessageSquare, MousePointer2, PersonStanding, Route, Ruler, Signpost, Slash, TreePine, type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ELEMENTOS_CROQUI, TIPOS_ELEMENTO, type GrupoElementoCroqui } from '@shared/croqui/catalogo';
import type { EstiloLinhaCroqui, FormaPinturaCroqui, LinhaPinturaCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import type { FerramentaCena } from './CenaCroqui';
import { MODELOS_MEDICAO } from './estilo';
import { Miniatura } from './Miniatura';

export type Insercao = TipoElementoCroqui | 'via' | 'cruzamento-t' | 'cruzamento' | 'frenagem' | 'fragmento' | 'detritos'
  | `pintura-${FormaPinturaCroqui}` | `linha-${LinhaPinturaCroqui['estilo']}` | 'texto';

type Item = { rotulo: string; separar?: boolean } & ({ inserir: Insercao } | { ferramenta: FerramentaCena; estilo?: EstiloLinhaCroqui });

interface DadosMenu {
  rotulo: string;
  icone: LucideIcon;
  itens: Item[];
}

const ehElemento = (insercao: Insercao): insercao is TipoElementoCroqui => insercao in ELEMENTOS_CROQUI;

const doGrupo = (grupo: GrupoElementoCroqui): Item[] => TIPOS_ELEMENTO
  .filter(tipo => ELEMENTOS_CROQUI[tipo].grupo === grupo)
  .map(tipo => ({ rotulo: ELEMENTOS_CROQUI[tipo].nome, inserir: tipo }));

const MENUS: DadosMenu[] = [
  {
    rotulo: 'Vias', icone: Route, itens: [
      { rotulo: 'Via', inserir: 'via' },
      { rotulo: 'Cruzamento em T', inserir: 'cruzamento-t' },
      { rotulo: 'Cruzamento de quatro braços', inserir: 'cruzamento' },
      { rotulo: 'Área (superfície)', ferramenta: 'area' },
    ],
  },
  { rotulo: 'Veículos', icone: Car, itens: doGrupo('veiculo') },
  { rotulo: 'Pessoas e animais', icone: PersonStanding, itens: doGrupo('pessoa') },
  {
    rotulo: 'Vestígios', icone: Footprints, itens: [
      { rotulo: 'Marca de frenagem', inserir: 'frenagem' },
      { rotulo: 'Sulcagem', ferramenta: 'sulcagem' },
      { rotulo: 'Fragmento', inserir: 'fragmento' },
      { rotulo: 'Área de detritos', inserir: 'detritos' },
      ...doGrupo('marcacao').filter(item => !('inserir' in item && item.inserir === 'norte')).map((item, indice) => ({ ...item, separar: indice === 0 })),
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
      { rotulo: 'Balão', ferramenta: 'balao' },
      { rotulo: 'Circunferência', ferramenta: 'circulo' },
      { rotulo: 'Texto', inserir: 'texto' },
      { rotulo: 'Trajetória', ferramenta: 'trajetoria' },
      { rotulo: ELEMENTOS_CROQUI.norte.nome, inserir: 'norte', separar: true },
    ],
  },
];

const MENU_MEDICOES: DadosMenu = {
  rotulo: 'Medições', icone: Ruler, itens: MODELOS_MEDICAO.map(modelo => ({ ...modelo, ferramenta: 'cota' })),
};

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
  onInserir: (tipo: Insercao) => void;
}

/** Itens que são figuras viram uma grade com o desenho de cada um; os demais, linhas inteiras. */
function Menu({ dados: { rotulo, icone: Icone, itens }, ferramenta, onFerramenta, onInserir }: Props & { dados: DadosMenu }) {
  const emGrade = itens.some(item => 'inserir' in item && ehElemento(item.inserir));
  const escolheu = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={itens.some(item => 'ferramenta' in item && item.ferramenta === ferramenta) ? 'default' : 'outline'} size="sm">
          <Icone />{rotulo}<ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={emGrade ? 'grid max-h-96 w-80 grid-cols-3 content-start overflow-y-auto' : 'max-h-80 overflow-y-auto'}
        // Após a escolha o foco não volta ao botão, para as setas e o espaço valerem no desenho.
        onCloseAutoFocus={evento => {
          if (escolheu.current) evento.preventDefault();
          escolheu.current = false;
        }}>
        {itens.map(item => {
          const figura = 'inserir' in item && ehElemento(item.inserir) ? item.inserir : null;
          return [
            item.separar ? <DropdownMenuSeparator key={`s-${item.rotulo}`} className="col-span-3" /> : null,
            <DropdownMenuItem key={item.rotulo} className={figura ? 'flex-col justify-start gap-1 text-center text-xs' : 'col-span-3'}
              onSelect={() => {
                escolheu.current = true;
                if ('inserir' in item) onInserir(item.inserir); else onFerramenta(item.ferramenta, item.estilo);
              }}>
              {figura && <Miniatura tipo={figura} />}
              {item.rotulo}
            </DropdownMenuItem>,
          ];
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FerramentasDesenho(props: Props) {
  const { ferramenta, onFerramenta } = props;
  return <>
    <BotaoBarra texto rotulo="Selecionar" icone={MousePointer2} ativo={ferramenta === 'selecionar'} onClick={() => onFerramenta('selecionar')} />
    {MENUS.map(dados => <Menu key={dados.rotulo} dados={dados} {...props} />)}
    <BotaoBarra texto rotulo="Linha" dica="Linha com traço, pontas, espessura e cor ajustáveis" icone={Slash} ativo={ferramenta === 'seta'} onClick={() => onFerramenta('seta')} />
    <Menu dados={MENU_MEDICOES} {...props} />
  </>;
}
