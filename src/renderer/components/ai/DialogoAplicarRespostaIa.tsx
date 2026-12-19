import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface DialogoAplicarRespostaIaProps {
  open: boolean;
  secaoTitulo: string;
  conteudoProposto: string;
  onOpenChange: (open: boolean) => void;
  onConfirmar: () => void;
}

/** Confirmação da inserção de uma resposta no cursor. A reescrita usa o DialogoReescritaIa. */
export function DialogoAplicarRespostaIa({
  open,
  secaoTitulo,
  conteudoProposto,
  onOpenChange,
  onConfirmar,
}: DialogoAplicarRespostaIaProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>Revisar inserção no cursor</DialogTitle>
          <DialogDescription>
            A resposta será inserida na posição capturada em “{secaoTitulo}”. Confirme antes de alterar o laudo.
          </DialogDescription>
        </DialogHeader>
        <section className="min-w-0">
          <h3 className="mb-2 text-sm font-medium">Conteúdo proposto</h3>
          <div className="max-h-[48vh] overflow-y-auto rounded-md border bg-muted/20 p-3">
            <p className="whitespace-pre-wrap text-sm">{conteudoProposto || 'Resposta vazia'}</p>
          </div>
        </section>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={onConfirmar}>Inserir no cursor</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
