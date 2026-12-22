import { toast } from 'sonner';
import type { LinhaPinturaCroqui, ObjetoCroqui, PinturaCroqui } from '@shared/types/croqui.types';
import { CampoMarcacao, CampoNumero, CampoSelecao } from './campos';
import { vinculoDaLinha, vinculoDaMarcacao, type PinturaDeVia } from './vinculos';

const DIRECOES = {
  frente: 'Em frente', esquerda: 'Esquerda', direita: 'Direita', 'frente-esquerda': 'Em frente ou esquerda', 'frente-direita': 'Em frente ou direita',
};
const ESTILOS = { continua: 'Contínua', seccionada: 'Seccionada', dupla: 'Dupla' };
const CORES = { branca: 'Branca', amarela: 'Amarela' };

type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

/** Vincular usa a pista sob o elemento; desvincular o mantém exatamente onde está. */
function Acompanhamento({ pintura, objetos, onAlterarObjeto }: { pintura: PinturaDeVia; objetos: ObjetoCroqui[]; onAlterarObjeto: AlterarObjeto }) {
  return <CampoMarcacao rotulo="Acompanha a via" marcado={pintura.vinculo !== null} onAlterar={marcado => {
    if (!marcado) {
      onAlterarObjeto({ ...pintura, vinculo: null });
      return;
    }
    const vinculo = pintura.tipo === 'linha' ? vinculoDaLinha(pintura, objetos) : vinculoDaMarcacao(pintura, objetos);
    if (!vinculo) {
      toast.error(pintura.tipo === 'linha'
        ? 'Posicione as duas pontas da linha sobre a mesma via antes de vincular.'
        : 'Posicione o elemento sobre uma via antes de vincular.');
      return;
    }
    onAlterarObjeto({ ...pintura, vinculo });
  }} />;
}

export function CamposPintura({ pintura, objetos, onAlterarObjeto }: {
  pintura: PinturaCroqui; objetos: ObjetoCroqui[]; onAlterarObjeto: AlterarObjeto;
}) {
  const alterar = (campos: Partial<PinturaCroqui>, campo?: string) => onAlterarObjeto({ ...pintura, ...campos }, campo && `${campo}:${pintura.id}`);
  const livre = pintura.vinculo === null;
  return <>
    <Acompanhamento pintura={pintura} objetos={objetos} onAlterarObjeto={onAlterarObjeto} />
    {pintura.forma === 'seta' && <CampoSelecao rotulo="Direção" valor={pintura.direcao} opcoes={DIRECOES} onAlterar={direcao => alterar({ direcao })} />}
    <CampoNumero rotulo="Extensão no sentido da via (mm)" valor={pintura.comprimento / 10} minimo={1} maximo={100} onAlterar={mm => alterar({ comprimento: mm * 10 }, 'comprimento')} />
    {(livre || pintura.forma === 'seta') && <CampoNumero rotulo="Largura atravessada (mm)" valor={pintura.largura / 10} minimo={2} maximo={200} onAlterar={mm => alterar({ largura: mm * 10 }, 'largura')} />}
    {livre && <CampoNumero rotulo="Rotação (graus)" valor={pintura.rotacao} minimo={-180} maximo={180} onAlterar={rotacao => alterar({ rotacao }, 'rotacao')} />}
    <p className="text-xs text-muted-foreground">{livre
      ? 'Elemento livre: mova, gire e redimensione à vontade.'
      : 'Preso à via: acompanha a largura e o traçado. Arraste para mudar de lugar na pista.'}</p>
  </>;
}

export function CamposLinha({ linha, objetos, onAlterarObjeto }: {
  linha: LinhaPinturaCroqui; objetos: ObjetoCroqui[]; onAlterarObjeto: AlterarObjeto;
}) {
  const alterar = (campos: Partial<LinhaPinturaCroqui>, campo?: string) => onAlterarObjeto({ ...linha, ...campos }, campo && `${campo}:${linha.id}`);
  return <>
    <Acompanhamento pintura={linha} objetos={objetos} onAlterarObjeto={onAlterarObjeto} />
    <CampoSelecao rotulo="Traço" valor={linha.estilo} opcoes={ESTILOS} onAlterar={estilo => alterar({ estilo })} />
    <CampoSelecao rotulo="Cor" valor={linha.cor} opcoes={CORES} onAlterar={cor => alterar({ cor })} />
    <CampoNumero rotulo="Espessura na figura (mm)" valor={linha.espessura / 10} minimo={0.3} maximo={3} onAlterar={mm => alterar({ espessura: mm * 10 }, 'espessura')} />
    <p className="text-xs text-muted-foreground">Arraste as pontas para definir o trecho{linha.vinculo ? '; a linha segue a curva da via' : ''}.</p>
  </>;
}
