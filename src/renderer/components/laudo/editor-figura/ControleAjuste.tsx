import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

interface FaixaAjuste {
  valor: number;
  minimo: number;
  maximo: number;
  passo?: number;
  onAlterar: (valor: number) => void;
  /** Fim do arraste ou da digitação: a próxima mudança é outro passo do histórico. */
  onEncerrar: () => void;
}

/** Aceita digitação intermediária, como um sinal sozinho; só valores dentro da faixa são aplicados. */
export function CampoNumero({ rotulo, valor, minimo, maximo, passo = 1, onAlterar, onEncerrar, className }: FaixaAjuste & { rotulo: string; className?: string }) {
  const [texto, setTexto] = useState(String(valor));
  const digitando = useRef(false);
  useEffect(() => { if (!digitando.current) setTexto(String(valor)); }, [valor]);
  return <Input type="number" aria-label={rotulo} min={minimo} max={maximo} step={passo} value={texto} className={cn('h-8 w-20 px-2 text-right tabular-nums', className)}
    onFocus={() => { digitando.current = true; }}
    onBlur={() => { digitando.current = false; setTexto(String(valor)); onEncerrar(); }}
    onChange={evento => {
      setTexto(evento.target.value);
      const numero = evento.target.valueAsNumber;
      if (Number.isFinite(numero) && numero >= minimo && numero <= maximo) onAlterar(passo === 1 ? Math.round(numero) : numero);
    }} />;
}

export function ControleAjuste({ rotulo, onDigitar, ...faixa }: FaixaAjuste & { rotulo: string; onDigitar: (valor: number) => void }) {
  const { valor, minimo, maximo, passo = 1, onAlterar, onEncerrar } = faixa;
  return <div className="space-y-1.5">
    <div className="flex items-center gap-1.5">
      <span className="min-w-0 flex-1 text-sm">{rotulo}</span>
      <Button type="button" variant="ghost" size="icon" className="size-7" disabled={valor === 0} title={`Zerar ${rotulo.toLowerCase()}`} aria-label={`Zerar ${rotulo.toLowerCase()}`}
        onClick={() => { onAlterar(0); onEncerrar(); }}><RotateCcw className="size-3.5" /></Button>
      <CampoNumero rotulo={`${rotulo}: valor`} {...faixa} onAlterar={onDigitar} />
    </div>
    <Slider aria-label={rotulo} centrado={minimo < 0} min={minimo} max={maximo} step={passo} value={[valor]}
      onValueChange={valores => { if (valores[0] !== undefined) onAlterar(valores[0]); }} onValueCommit={onEncerrar} />
  </div>;
}
