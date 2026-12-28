import { Alert, AlertDescription } from '@/components/ui/alert';
import { useEffect, useRef, useState } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

const SEGUNDOS_PARA_REINICIO = 60;

interface DialogoReinicioProps {
  versaoAtual?: string;
  versaoNova?: string;
  pendencias: string[];
  automatico: boolean;
  aoReiniciar: () => void;
  aoAgendar: () => void;
  aoAdiar: () => void;
}

function ContagemReinicio({ comSalvamento, aoZerar }: { comSalvamento: boolean; aoZerar: () => void }) {
  const [terminaEm] = useState(() => Date.now() + SEGUNDOS_PARA_REINICIO * 1_000);
  const [agora, setAgora] = useState(() => Date.now());
  const aoZerarRef = useRef(aoZerar);
  aoZerarRef.current = aoZerar;
  const restante = Math.max(0, Math.ceil((terminaEm - agora) / 1_000));

  useEffect(() => {
    const temporizador = window.setInterval(() => setAgora(Date.now()), 1_000);
    return () => window.clearInterval(temporizador);
  }, []);

  useEffect(() => {
    if (restante === 0) aoZerarRef.current();
  }, [restante]);

  return (
    <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/10 p-3">
      <p role="timer" className="text-sm text-foreground">
        {comSalvamento ? 'Sem resposta, o laWdo salvará e reiniciará em ' : 'Sem resposta, o laWdo reiniciará em '}
        <span className="text-base font-bold tabular-nums text-primary">{restante} s</span>
      </p>
      <Progress value={(restante / SEGUNDOS_PARA_REINICIO) * 100} aria-label="Tempo restante para o reinício automático" />
      {/* Anunciado só em marcos, para o leitor de tela não repetir cada segundo. */}
      <span className="sr-only" aria-live="assertive">
        {restante <= 10 ? 'Reinício automático em 10 segundos.' : restante <= 30 ? 'Reinício automático em 30 segundos.' : 'Reinício automático em 1 minuto.'}
      </span>
    </div>
  );
}

export function DialogoReinicioAtualizacao({ versaoAtual, versaoNova, pendencias, automatico, aoReiniciar, aoAgendar, aoAdiar }: DialogoReinicioProps) {
  const comPendencias = pendencias.length > 0;
  const acaoPrincipal = automatico
    ? (comPendencias ? 'Salvar e reiniciar agora' : 'Reiniciar agora')
    : (comPendencias ? 'Salvar e abrir instalador' : 'Abrir instalador');

  return (
    <AlertDialog open onOpenChange={aberto => { if (!aberto) aoAdiar(); }}>
      <AlertDialogContent className="sm:max-w-xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{automatico ? 'Reiniciar e instalar a atualização?' : 'Abrir o instalador da atualização?'}</AlertDialogTitle>
          <AlertDialogDescription>
            {automatico
              ? `A atualização de v${versaoAtual} para v${versaoNova} está pronta. O laWdo criará uma cópia de segurança, fechará, instalará e abrirá sozinho.`
              : `A atualização de v${versaoAtual} para v${versaoNova} está pronta. O laWdo criará uma cópia de segurança e abrirá o instalador para você concluir a instalação.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {comPendencias && (
          <Alert variant="atencao">
            <AlertDescription>
            <ul className="list-disc space-y-1 pl-4">{pendencias.map(pendencia => <li key={pendencia}>{pendencia}</li>)}</ul>
            <p className="mt-2 font-medium">Tudo será salvo antes de continuar. Nada será descartado.</p>
            </AlertDescription>
          </Alert>
        )}
        {automatico && <ContagemReinicio comSalvamento={comPendencias} aoZerar={aoReiniciar} />}
        {/* O foco inicial fica em "Adiar": Enter durante a digitação não reinicia o aplicativo. */}
        <AlertDialogFooter className="flex-wrap">
          <AlertDialogCancel>Adiar</AlertDialogCancel>
          {automatico && <Button type="button" variant="outline" onClick={aoAgendar}>Instalar na próxima inicialização</Button>}
          <Button type="button" onClick={aoReiniciar}>{acaoPrincipal}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
