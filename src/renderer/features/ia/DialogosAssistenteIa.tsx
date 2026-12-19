import { DialogoAplicarRespostaIa } from '@/components/ai/DialogoAplicarRespostaIa';
import { DialogoReescritaIa } from '@/components/ai/DialogoReescritaIa';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { useAssistenteIaLaudo } from './useAssistenteIaLaudo';

interface DialogosAssistenteIaProps {
  dialogos: ReturnType<typeof useAssistenteIaLaudo>['dialogos'];
  onAbrirConfiguracoes: () => void;
}

export function DialogosAssistenteIa({ dialogos, onAbrirConfiguracoes }: DialogosAssistenteIaProps) {
  const { respostaPendente, fallbackModelo } = dialogos;

  return (
    <>
      <DialogoAplicarRespostaIa
        open={respostaPendente?.modo === 'inserir'}
        secaoTitulo={respostaPendente?.tituloAlvo || 'Seção atual'}
        conteudoProposto={respostaPendente?.texto || ''}
        onOpenChange={aberto => { if (!aberto) dialogos.descartarResposta(); }}
        onConfirmar={dialogos.confirmarResposta}
      />
      {respostaPendente?.modo === 'substituir' && (
        <DialogoReescritaIa
          htmlOriginal={respostaPendente.htmlOriginal}
          htmlProposto={respostaPendente.htmlProposto}
          fragmentosOriginais={respostaPendente.fragmentosOriginais}
          fragmentosPropostos={respostaPendente.fragmentosPropostos}
          onAlterarFragmento={dialogos.alterarFragmentoProposto}
          onOpenChange={aberto => { if (!aberto) dialogos.descartarResposta(); }}
          onConfirmar={dialogos.confirmarResposta}
        />
      )}

      <AlertDialog open={fallbackModelo !== null} onOpenChange={aberto => {
        if (!aberto) dialogos.descartarFallback();
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Escolha como continuar com a IA</AlertDialogTitle>
            <AlertDialogDescription>
              {fallbackModelo?.codigo === 'MODELO_REMOVIDO'
                ? 'O modelo selecionado não está mais disponível no provedor.'
                : fallbackModelo?.codigo === 'MODELO_INCOMPATIVEL'
                  ? 'O modelo selecionado não é compatível com esta solicitação.'
                  : 'A configuração do modelo ou da chave precisa de atenção antes de continuar.'}
              {' '}{fallbackModelo?.figura ? 'A figura indicada foi preservada.' : 'A pergunta e o escopo foram preservados.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-wrap">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button type="button" variant="outline" onClick={dialogos.descartarFallback}>
              Selecionar outro modelo
            </Button>
            <Button type="button" variant="outline" onClick={() => {
              dialogos.descartarFallback();
              onAbrirConfiguracoes();
            }}>
              Abrir configurações
            </Button>
            {fallbackModelo?.modeloRecomendado && (
              <AlertDialogAction onClick={dialogos.reenviarComModeloRecomendado}>
                Reenviar com o modelo recomendado
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
