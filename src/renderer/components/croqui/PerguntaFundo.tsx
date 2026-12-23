import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/** A escolha vale para uma única geração de figura; o projeto mantém a imagem. */
export function PerguntaFundo({ aberta, onEscolher, onCancelar }: { aberta: boolean; onEscolher: (comFundo: boolean) => void; onCancelar: () => void }) {
  return (
    <AlertDialog open={aberta} onOpenChange={abrir => { if (!abrir) onCancelar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Incluir a imagem de fundo na figura?</AlertDialogTitle>
          <AlertDialogDescription>
            Confira se a origem permite reproduzir a imagem no laudo. A escolha vale só para esta figura; o croqui continua com o fundo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col sm:flex-row sm:flex-wrap">
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button type="button" variant="outline" onClick={() => onEscolher(false)}>Sem o fundo</Button>
          <AlertDialogAction onClick={event => { event.preventDefault(); onEscolher(true); }}>Com o fundo</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
