import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';

import { cn } from '@/lib/utils';

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
    /** Para faixas com zero no meio: marca o centro no lugar do preenchimento a partir da esquerda. */
    centrado?: boolean;
  }
>(({ className, centrado = false, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      'relative flex w-full touch-none select-none items-center',
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
      <SliderPrimitive.Range className={cn('absolute h-full', !centrado && 'bg-primary')} />
    </SliderPrimitive.Track>
    {centrado && <span aria-hidden="true" className="pointer-events-none absolute left-1/2 h-3 w-0.5 -translate-x-1/2 rounded-full bg-muted-foreground" />}
    <SliderPrimitive.Thumb aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']} className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
