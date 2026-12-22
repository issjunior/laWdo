import { Button } from '@/components/ui/button';

/** Texto já inserido: a liberação existe porque o perito pode tê-lo desfeito no editor. */
export function AvisoInsercaoIa({ onLiberar }: { onLiberar: () => void }) {
  return (
    <p className="text-xs text-muted-foreground">
      Já inserida no laudo. Se você desfez,{' '}
      <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={onLiberar}>libere a inserção</Button>.
    </p>
  );
}
