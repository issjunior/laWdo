import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export function MensagemEmAndamento({ fase }: { fase: string }) {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const intervalo = window.setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => window.clearInterval(intervalo);
  }, []);
  return (
    <div className="mt-4 flex w-fit items-center self-start gap-2 rounded-xl rounded-bl-sm bg-muted px-4 py-3 text-sm text-muted-foreground motion-safe:animate-in motion-safe:fade-in-0">
      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      <span role="status" className="motion-safe:animate-pulse">{fase}</span>
      {segundos > 0 && <span className="text-xs tabular-nums" aria-hidden="true">{segundos}s</span>}
    </div>
  );
}
