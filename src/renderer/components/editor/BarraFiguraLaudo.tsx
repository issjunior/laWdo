import { createPortal } from 'react-dom';
import {
  BetweenHorizontalEnd, Columns2, Crop, LayoutGrid, Maximize2, PanelBottomClose, PanelTopClose, RectangleHorizontal,
  RefreshCw, Rows2, ScanText, Sparkles, Square, Trash2, type LucideIcon,
} from 'lucide-react';
import { MENSAGEM_DESCRICAO_IA_BLOQUEADA, MENSAGEM_LEGENDA_IA_BLOQUEADA } from '@shared/types/ia.types';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ControlesFiguraLaudo, SessaoBarraFigura } from '@/features/figuras/barra-figura';
import type { AcaoReorganizacaoFiguras } from '@/features/figuras/documento';

const ACOES_TAMANHO = { 'tamanho-metade': 'metade', 'tamanho-inteira': 'inteira' } as const;

const OPCOES_REORGANIZACAO: Record<AcaoReorganizacaoFiguras, { rotulo: string; Icone: LucideIcon }> = {
  'uma-por-linha': { rotulo: 'Uma figura por linha', Icone: Rows2 },
  'usar-so-uma': { rotulo: 'Usar só uma figura', Icone: RectangleHorizontal },
  'tamanho-metade': { rotulo: 'Largura média', Icone: Square },
  'tamanho-inteira': { rotulo: 'Largura máxima', Icone: RectangleHorizontal },
  'juntar-acima': { rotulo: 'Juntar com a de cima', Icone: PanelTopClose },
  'juntar-abaixo': { rotulo: 'Juntar com a de baixo', Icone: PanelBottomClose },
  'adicionar-ao-lado': { rotulo: 'Adicionar figura ao lado', Icone: Columns2 },
  'adicionar-abaixo': { rotulo: 'Adicionar figura abaixo', Icone: BetweenHorizontalEnd },
};

interface BotaoBarraProps {
  rotulo: string;
  Icone: LucideIcon;
  onClick: () => void;
  bloqueio?: string;
  destrutivo?: boolean;
}

function BotaoBarra({ rotulo, Icone, onClick, bloqueio, destrutivo = false }: BotaoBarraProps) {
  return (
    // O botão desabilitado não recebe o ponteiro; o aviso precisa ficar no elemento externo.
    <span className="inline-flex" title={bloqueio ?? rotulo}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={destrutivo ? 'h-7 w-7 hover:text-destructive' : 'h-7 w-7'}
        aria-label={bloqueio ?? rotulo}
        disabled={Boolean(bloqueio)}
        onClick={onClick}
      >
        <Icone size={15} />
      </Button>
    </span>
  );
}

export function BarraFiguraLaudo({ sessao, controles }: { sessao: SessaoBarraFigura; controles: ControlesFiguraLaudo }) {
  const { imagemId, ocorrenciaId, exemplo, reorganizacao } = sessao;
  const executar = (acao: () => void) => () => { sessao.fechar(); acao(); };
  const executarForaDaTelaCheia = (acao: () => void) => executar(() => { sessao.sairDaTelaCheia(); acao(); });
  const noPainel = (acao: 'substituir' | 'editar' | 'legenda') => executarForaDaTelaCheia(
    () => controles.solicitarNoPainel({ acao, imagemId, ocorrenciaId }),
  );
  const reorganizar = (acao: AcaoReorganizacaoFiguras) => executar(() => controles.reorganizar(ocorrenciaId, acao));

  return createPortal(
    <div
      role="toolbar"
      aria-label="Ações da figura"
      data-barra-figura-ancora={sessao.ancora}
      className="fixed z-[1250] flex -translate-x-1/2 items-center gap-0.5 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
      onMouseEnter={() => sessao.reter('ponteiro', true)}
      onMouseLeave={() => sessao.reter('ponteiro', false)}
      onMouseDown={evento => evento.preventDefault()}
    >
      {!exemplo && (
        <>
          <BotaoBarra rotulo="Ampliar" Icone={Maximize2} onClick={executar(() => controles.ampliar(ocorrenciaId))} />
          <BotaoBarra rotulo="Gerar legenda com IA" Icone={Sparkles} onClick={noPainel('legenda')}
            bloqueio={controles.iaBloqueada ? MENSAGEM_LEGENDA_IA_BLOQUEADA : undefined} />
          <BotaoBarra rotulo="Descrever com IA" Icone={ScanText} onClick={executarForaDaTelaCheia(() => controles.descrever(imagemId, ocorrenciaId))}
            bloqueio={controles.iaBloqueada ? MENSAGEM_DESCRICAO_IA_BLOQUEADA : undefined} />
        </>
      )}
      <BotaoBarra rotulo={exemplo ? 'Selecionar foto' : 'Substituir figura'} Icone={RefreshCw} onClick={noPainel('substituir')} />
      {!exemplo && <BotaoBarra rotulo="Editar imagem" Icone={Crop} onClick={noPainel('editar')} />}
      {reorganizacao && (
        <DropdownMenu onOpenChange={aberto => sessao.reter('menu', aberto)}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" title="Reorganizar figuras" aria-label="Reorganizar figuras">
              <LayoutGrid size={15} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="z-[1300]" onCloseAutoFocus={evento => evento.preventDefault()}>
            {reorganizacao.acoes.map(acao => {
              const { rotulo, Icone } = OPCOES_REORGANIZACAO[acao];
              if (acao === 'tamanho-metade' || acao === 'tamanho-inteira') {
                return (
                  <DropdownMenuCheckboxItem key={acao} checked={reorganizacao.tamanho === ACOES_TAMANHO[acao]}
                    disabled={reorganizacao.tamanho === ACOES_TAMANHO[acao]} onSelect={reorganizar(acao)}>
                    {rotulo}
                  </DropdownMenuCheckboxItem>
                );
              }
              return (
                <DropdownMenuItem key={acao} onSelect={reorganizar(acao)}>
                  <Icone size={15} /> {rotulo}
                </DropdownMenuItem>
              );
            }).flatMap((item, posicao) => reorganizacao.acoes[posicao] === 'tamanho-inteira'
              ? [item, <DropdownMenuSeparator key="separador-tamanho" />] : [item])}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <BotaoBarra rotulo={exemplo ? 'Remover figura de exemplo' : 'Remover figura do laudo'} Icone={Trash2} destrutivo
        onClick={executar(() => controles.remover(imagemId, ocorrenciaId))} />
    </div>,
    document.body,
  );
}
