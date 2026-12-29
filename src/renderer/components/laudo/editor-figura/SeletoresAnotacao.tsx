import { Check } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { CORES_ANOTACAO, TAMANHOS_ANOTACAO, type CorAnotacao, type TamanhoAnotacao } from '@shared/types/imagem-laudo.types';

const CORES: Record<CorAnotacao, { nome: string; classe: string }> = {
  branco: { nome: 'Branco', classe: 'bg-white text-black' },
  preto: { nome: 'Preto', classe: 'bg-black text-white' },
  vermelho: { nome: 'Vermelho', classe: 'bg-red-600 text-white' },
  amarelo: { nome: 'Amarelo', classe: 'bg-yellow-400 text-black' },
  azul: { nome: 'Azul', classe: 'bg-blue-600 text-white' },
};
const TAMANHOS = {
  Tamanho: { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' },
  Espessura: { pequeno: 'Fina', medio: 'Média', grande: 'Grossa' },
} satisfies Record<string, Record<TamanhoAnotacao, string>>;

export function SeletorCor({ valor, onAlterar }: { valor: CorAnotacao; onAlterar: (cor: CorAnotacao) => void }) {
  return <div className="space-y-1.5">
    <span className="text-sm">Cor</span>
    <RadioGroup aria-label="Cor" className="flex gap-2" value={valor} onValueChange={cor => { const escolhida = CORES_ANOTACAO.find(item => item === cor); if (escolhida) onAlterar(escolhida); }}>
      {CORES_ANOTACAO.map(cor => <RadioGroupItem key={cor} value={cor} aria-label={CORES[cor].nome} title={CORES[cor].nome}
        className={cn('flex size-8 items-center justify-center rounded-full border border-input', CORES[cor].classe)}>
        {valor === cor && <Check className="size-4" aria-hidden="true" />}
      </RadioGroupItem>)}
    </RadioGroup>
  </div>;
}

export function SeletorTamanho({ rotulo = 'Tamanho', valor, onAlterar }: { rotulo?: keyof typeof TAMANHOS; valor: TamanhoAnotacao; onAlterar: (tamanho: TamanhoAnotacao) => void }) {
  return <div className="space-y-1.5">
    <span className="text-sm">{rotulo}</span>
    <RadioGroup aria-label={rotulo} className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1" value={valor}
      onValueChange={tamanho => { const escolhido = TAMANHOS_ANOTACAO.find(item => item === tamanho); if (escolhido) onAlterar(escolhido); }}>
      {TAMANHOS_ANOTACAO.map(tamanho => <RadioGroupItem key={tamanho} value={tamanho}
        className="rounded-sm px-2 py-1 text-sm text-muted-foreground data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow">{TAMANHOS[rotulo][tamanho]}</RadioGroupItem>)}
    </RadioGroup>
  </div>;
}
