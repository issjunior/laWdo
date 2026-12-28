import { Crop, FlipHorizontal2, FlipVertical2, RectangleVertical, RotateCcw, RotateCw, Scan } from 'lucide-react';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { ajustarCorteProporcao, corteInteiro, corteSemCantos, CORTE_INTEIRO, espelharFigura, girarFigura } from '@/features/figuras/edicao/geometria';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import { CampoNumero } from './ControleAjuste';

/** Abaixo de 45° para que o ajuste fino não mude de quadrante no fim do curso. */
const LIMITE_ENDIREITAR = 44.9;
const PROPORCOES = [
  { nome: 'Livre', valor: undefined }, { nome: 'Original', valor: 'original' }, { nome: '3:2', valor: 3 / 2 }, { nome: '4:3', valor: 4 / 3 }, { nome: '1:1', valor: 1 },
] as const;

export interface ProporcaoRecorte { nome: string; valor?: number }
export const PROPORCAO_LIVRE: ProporcaoRecorte = { nome: 'Livre' };

export function PainelAjustar({ edicao, proporcao, onProporcao }: { edicao: EdicaoFigura; proporcao: ProporcaoRecorte; onProporcao: (proporcao: ProporcaoRecorte) => void }) {
  const { ajustes, foto, quadro } = edicao;
  if (!foto || !quadro) return null;
  const { corte, angulo } = ajustes;
  const quadrante = Math.round(angulo / 90) * 90;
  const fino = Number((angulo - quadrante).toFixed(1));
  const largura = Math.max(1, Math.round(quadro.largura * corte.largura / 100));
  const altura = Math.max(1, Math.round(quadro.altura * corte.altura / 100));

  const girar = (novo: number, chave = 'angulo') => edicao.alterarDesdeInicio(inicio => girarFigura(inicio, novo, foto), chave);
  const girarQuarto = (sentido: 1 | -1) => {
    edicao.alterar(atual => girarFigura(atual, atual.angulo + 90 * sentido, foto));
    if (proporcao.valor) onProporcao({ ...proporcao, valor: 1 / proporcao.valor });
  };
  const aplicarProporcao = (nova: ProporcaoRecorte) => {
    onProporcao(nova);
    const { valor } = nova;
    if (valor) edicao.alterar(atual => ({ ...atual, corte: ajustarCorteProporcao(atual.corte, valor * quadro.altura / quadro.largura) }));
  };
  const escolherProporcao = ({ nome, valor }: typeof PROPORCOES[number]) => {
    const emPe = altura > largura;
    const deitado = Math.abs(quadrante) % 180 === 90;
    aplicarProporcao({ nome, valor: valor === 'original' ? (deitado ? foto.altura / foto.largura : foto.largura / foto.altura) : valor && emPe ? 1 / valor : valor });
  };

  return <div className="space-y-5">
    <section className="space-y-2.5" aria-label="Recorte">
      <div className="flex items-center justify-between"><h3 className="text-sm font-medium">Recorte</h3><span className="text-xs tabular-nums text-muted-foreground">{largura} × {altura} px</span></div>
      <p className="text-xs text-muted-foreground">Arraste sobre a foto para selecionar. Mova a seleção ou ajuste as alças; as setas do teclado fazem o ajuste fino.</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Proporção do recorte">
        {PROPORCOES.map(opcao => <Button key={opcao.nome} type="button" size="sm" className="h-8 px-2.5" variant={proporcao.nome === opcao.nome ? 'secondary' : 'outline'} aria-pressed={proporcao.nome === opcao.nome}
          onClick={() => escolherProporcao(opcao)}>{opcao.nome}</Button>)}
        <Button type="button" size="icon" variant="outline" className="size-8" title="Alternar entre deitado e em pé" aria-label="Alternar entre deitado e em pé" disabled={!proporcao.valor || proporcao.valor === 1}
          onClick={() => { if (proporcao.valor) aplicarProporcao({ ...proporcao, valor: 1 / proporcao.valor }); }}><RectangleVertical className="size-4" /></Button>
      </div>
      {!corteInteiro(corte) && <Button type="button" variant="outline" size="sm" onClick={() => { onProporcao(PROPORCAO_LIVRE); edicao.alterar(atual => ({ ...atual, corte: CORTE_INTEIRO })); }}><Crop className="size-4" />Remover recorte</Button>}
    </section>
    <section className="space-y-2.5 border-t pt-4" aria-label="Rotação">
      <div className="flex items-center justify-between"><h3 className="text-sm font-medium">Rotação</h3>
        <Button type="button" variant="ghost" size="sm" className="h-7" disabled={angulo === 0} onClick={() => edicao.alterar(atual => girarFigura(atual, 0, foto))}>Zerar rotação</Button></div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={() => girarQuarto(-1)}><RotateCcw className="size-4" />90° à esquerda</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => girarQuarto(1)}><RotateCw className="size-4" />90° à direita</Button>
      </div>
      <div className="flex items-center gap-2 text-sm"><span className="flex-1">Endireitar</span>
        <CampoNumero rotulo="Ângulo (graus)" valor={angulo} minimo={-180} maximo={180} passo={0.1} onAlterar={valor => girar(valor)} onEncerrar={edicao.encerrarPasso} /><span aria-hidden="true">°</span></div>
      <Slider aria-label="Endireitar a imagem" centrado min={-LIMITE_ENDIREITAR} max={LIMITE_ENDIREITAR} step={0.1} value={[fino]}
        onValueChange={valores => { if (valores[0] !== undefined) girar(quadrante + valores[0]); }} onValueCommit={edicao.encerrarPasso} />
      <div className="flex justify-between text-xs text-muted-foreground"><span>−45°</span><span>0°</span><span>+45°</span></div>
      {fino !== 0 && <Button type="button" variant="outline" size="sm" onClick={() => { onProporcao(PROPORCAO_LIVRE); edicao.alterar(atual => ({ ...atual, corte: corteSemCantos(foto, atual.angulo) })); }}><Scan className="size-4" />Remover cantos brancos</Button>}
    </section>
    <section className="space-y-2.5 border-t pt-4" aria-label="Espelhamento">
      <div className="flex items-center gap-1.5"><h3 className="text-sm font-medium">Espelhamento</h3>
        <AjudaTooltip rotulo="Sobre o espelhamento"><p>Espelhar inverte letras, placas e os lados esquerdo e direito da cena.</p></AjudaTooltip></div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button type="button" size="sm" variant={ajustes.espelharHorizontal ? 'secondary' : 'outline'} aria-pressed={ajustes.espelharHorizontal} onClick={() => edicao.alterar(atual => espelharFigura(atual, 'horizontal'))}><FlipVertical2 className="size-4" />Horizontal</Button>
        <Button type="button" size="sm" variant={ajustes.espelharVertical ? 'secondary' : 'outline'} aria-pressed={ajustes.espelharVertical} onClick={() => edicao.alterar(atual => espelharFigura(atual, 'vertical'))}><FlipHorizontal2 className="size-4" />Vertical</Button>
      </div>
    </section>
  </div>;
}
