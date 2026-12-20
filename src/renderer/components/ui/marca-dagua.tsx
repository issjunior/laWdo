import logo from '@/assets/logo.png';
import { cn } from '@/lib/utils';

/** Logo ao fundo do conteúdo. O contêiner precisa de `relative isolate`; `className` define a largura. */
export function MarcaDagua({ className }: { className?: string }) {
  return (
    <img
      src={logo}
      alt=""
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.035] grayscale dark:opacity-[0.06]',
        className,
      )}
    />
  );
}
