import * as React from 'react';
import { Info } from 'lucide-react';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface AjudaTooltipProps {
  /** Nome acessível do botão de ajuda. */
  rotulo: string;
  children: React.ReactNode;
}

export function AjudaTooltip({ rotulo, children }: AjudaTooltipProps) {
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" aria-label={rotulo} className="inline-flex shrink-0 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs space-y-1">{children}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
