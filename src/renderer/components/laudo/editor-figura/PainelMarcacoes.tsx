import { Circle, ListOrdered, MousePointer2, MoveUpRight, Square, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import {
  LIMITE_MARCACOES_FIGURA, NUMERO_MAXIMO_MARCACAO, type CorAnotacao, type MarcacaoFigura, type TamanhoAnotacao, type TipoMarcacaoFigura,
} from '@shared/types/imagem-laudo.types';
import { CampoNumero } from './ControleAjuste';
import { SeletorCor, SeletorTamanho } from './SeletoresAnotacao';

export interface EstiloMarcacao { cor: CorAnotacao; tamanho: TamanhoAnotacao }

const TIPOS: Array<{ tipo: TipoMarcacaoFigura | null; nome: string; icone: LucideIcon }> = [
  { tipo: null, nome: 'Selecionar', icone: MousePointer2 },
  { tipo: 'seta', nome: 'Seta', icone: MoveUpRight },
  { tipo: 'circulo', nome: 'Círculo', icone: Circle },
  { tipo: 'retangulo', nome: 'Retângulo', icone: Square },
  { tipo: 'numero', nome: 'Número', icone: ListOrdered },
];
const ORIENTACOES: Record<TipoMarcacaoFigura, string> = {
  seta: 'Arraste do texto ou da área livre até o ponto de interesse: a ponta fica onde você soltar.',
  circulo: 'Arraste sobre a foto para contornar o ponto de interesse.',
  retangulo: 'Arraste sobre a foto para contornar o ponto de interesse.',
  numero: 'Clique em cada ponto que deseja numerar.',
};

export function PainelMarcacoes({ edicao, tipo, onTipo, estilo, onEstilo, selecionadoId, onSelecionar }: {
  edicao: EdicaoFigura;
  tipo: TipoMarcacaoFigura | null;
  onTipo: (tipo: TipoMarcacaoFigura | null) => void;
  estilo: EstiloMarcacao;
  onEstilo: (estilo: EstiloMarcacao) => void;
  selecionadoId: string | null;
  onSelecionar: (id: string | null) => void;
}) {
  const marcacoes = edicao.ajustes.marcacoes ?? [];
  const selecionada = marcacoes.find(marcacao => marcacao.id === selecionadoId);
  const atualizar = (mudanca: Partial<MarcacaoFigura>, chave: string | null = null) => {
    if (selecionada) edicao.alterar(atual => ({ ...atual, marcacoes: atual.marcacoes?.map(item => item.id === selecionada.id ? { ...item, ...mudanca } : item) }), chave);
  };
  const mudarEstilo = (mudanca: Partial<EstiloMarcacao>) => { onEstilo({ ...estilo, ...mudanca }); atualizar(mudanca); };
  const { cor, tamanho } = selecionada ?? estilo;
  const linha = (selecionada?.tipo ?? tipo) !== 'numero';

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Tipo de marcação">
      {TIPOS.map(({ tipo: opcao, nome, icone: Icone }) => <Button key={nome} type="button" size="sm" variant={tipo === opcao ? 'default' : 'outline'} aria-pressed={tipo === opcao}
        className="justify-start" onClick={() => { onTipo(opcao); if (opcao) onSelecionar(null); }}><Icone className="size-4" />{nome}</Button>)}
    </div>
    <p className="text-sm text-muted-foreground" role="status">{marcacoes.length >= LIMITE_MARCACOES_FIGURA
      ? `Limite de ${LIMITE_MARCACOES_FIGURA} marcações atingido. Exclua uma para acrescentar outra.`
      : tipo ? ORIENTACOES[tipo] : 'Clique em uma marcação para mover, redimensionar ou mudar a aparência.'}</p>
    <SeletorCor valor={cor} onAlterar={nova => mudarEstilo({ cor: nova })} />
    <SeletorTamanho rotulo={linha ? 'Espessura' : 'Tamanho'} valor={tamanho} onAlterar={novo => mudarEstilo({ tamanho: novo })} />
    {selecionada && <div className="flex items-center gap-2 border-t pt-3">
      {selecionada.tipo === 'numero' && <><span className="text-sm">Número</span>
        <CampoNumero key={selecionada.id} rotulo="Número do marcador" valor={selecionada.numero ?? 0} minimo={0} maximo={NUMERO_MAXIMO_MARCACAO}
          onAlterar={numero => atualizar({ numero }, `numero-${selecionada.id}`)} onEncerrar={edicao.encerrarPasso} /></>}
      <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => {
        edicao.alterar(atual => ({ ...atual, marcacoes: atual.marcacoes?.filter(item => item.id !== selecionada.id) }));
        onSelecionar(null);
      }}><Trash2 className="size-4" />Excluir marcação</Button>
    </div>}
    <p className="text-xs text-muted-foreground">As marcações ficam presas ao ponto da foto ao girar, espelhar ou recortar. Excluir um número não altera os demais.</p>
  </div>;
}
