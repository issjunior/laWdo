import * as React from 'react';
import { Check } from 'lucide-react';

import { RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

interface OpcaoCartaoProps extends Omit<React.ComponentProps<typeof RadioGroupItem>, 'title'> {
  titulo: string;
}

/** Cartão inteiro como item de um `RadioGroup`. Não coloque botões dentro dele. */
export const OpcaoCartao = React.forwardRef<React.ElementRef<typeof RadioGroupItem>, OpcaoCartaoProps>(
  ({ titulo, className, children, ...props }, ref) => (
    <RadioGroupItem
      ref={ref}
      className={cn(
        'group flex min-h-14 flex-col items-start gap-1 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 data-[state=checked]:border-primary data-[state=checked]:bg-primary/5 data-[state=checked]:ring-1 data-[state=checked]:ring-primary',
        className,
      )}
      {...props}
    >
      <span className="flex w-full items-start justify-between gap-2 text-sm font-medium">
        {titulo}
        <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary opacity-0 group-data-[state=checked]:opacity-100" />
      </span>
      {children}
    </RadioGroupItem>
  ),
);
OpcaoCartao.displayName = 'OpcaoCartao';
