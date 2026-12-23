import { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function CampoNumero({ rotulo, valor, minimo, maximo, onAlterar }: {
  rotulo: string; valor: number; minimo: number; maximo: number; onAlterar: (valor: number) => void;
}) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  return (
    <Label className="grid gap-1.5">
      {rotulo}
      <Input
        type="number"
        min={minimo}
        max={maximo}
        value={rascunho ?? String(Math.round(valor * 10) / 10)}
        onChange={evento => {
          setRascunho(evento.target.value);
          const numero = evento.target.valueAsNumber;
          if (Number.isFinite(numero) && numero >= minimo && numero <= maximo) onAlterar(numero);
        }}
        onBlur={() => setRascunho(null)}
      />
    </Label>
  );
}

export function Contador({ rotulo, valor, podeRetirar, podeAcrescentar, onAlterar }: {
  rotulo: string; valor: number; podeRetirar: boolean; podeAcrescentar: boolean; onAlterar: (variacao: 1 | -1) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm">{rotulo}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label={`Retirar faixa: ${rotulo}`} disabled={!podeRetirar} onClick={() => onAlterar(-1)}><Minus /></Button>
        <span className="w-5 text-center text-sm font-medium tabular-nums">{valor}</span>
        <Button type="button" variant="outline" size="icon" aria-label={`Acrescentar faixa: ${rotulo}`} disabled={!podeAcrescentar} onClick={() => onAlterar(1)}><Plus /></Button>
      </div>
    </div>
  );
}

export function CampoSelecao<T extends string>({ rotulo, valor, opcoes, onAlterar }: {
  rotulo: string; valor: T; opcoes: Record<T, string>; onAlterar: (valor: T) => void;
}) {
  const id = useId();
  const chaves = Object.keys(opcoes) as T[];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Select value={valor} onValueChange={novo => { const chave = chaves.find(item => item === novo); if (chave) onAlterar(chave); }}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {chaves.map(chave => <SelectItem key={chave} value={chave}>{opcoes[chave]}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export function CampoMarcacao({ rotulo, marcado, onAlterar }: { rotulo: string; marcado: boolean; onAlterar: (marcado: boolean) => void }) {
  return (
    <Label className="flex items-center gap-2 font-normal">
      <Checkbox checked={marcado} onCheckedChange={valor => onAlterar(valor === true)} />
      {rotulo}
    </Label>
  );
}
