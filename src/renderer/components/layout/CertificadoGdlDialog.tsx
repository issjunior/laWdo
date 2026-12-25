import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import type { CertificadoGdl, CertificadoPendenteGdl } from '@shared/gdl/conexao';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

function DadosCertificado({ titulo, certificado }: { titulo: string; certificado: CertificadoGdl }) {
  const vencido = Date.parse(certificado.validoAte) < Date.now();
  return (
    <section className="space-y-1 rounded-md border p-3 text-sm">
      <h3 className="font-medium">{titulo}</h3>
      <p><span className="text-muted-foreground">Emissor: </span>{certificado.emissor || 'não informado'}</p>
      <p>
        <span className="text-muted-foreground">Válido até: </span>{new Date(certificado.validoAte).toLocaleDateString('pt-BR')}
        {vencido && <span className="ml-1 font-medium text-destructive">(vencido)</span>}
      </p>
      <p className="text-muted-foreground">Impressão digital (SHA-256):</p>
      <p className="select-text break-all font-mono text-xs">{certificado.impressaoHexadecimal}</p>
    </section>
  );
}

interface CertificadoGdlDialogProps {
  pendente: CertificadoPendenteGdl;
  aberto: boolean;
  onFechar: () => void;
  onConfirmado: () => void;
}

export function CertificadoGdlDialog({ pendente, aberto, onFechar, onConfirmado }: CertificadoGdlDialogProps) {
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const confirmar = async () => {
    setConfirmando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.gdl.confirmarCertificado(pendente.atual.impressaoDigital);
      if (!resposta.success) {
        setErro(resposta.error || 'Não foi possível confirmar o certificado do GDL.');
        return;
      }
      toast.success('Certificado confirmado. Reconectando ao GDL.');
      onConfirmado();
    } catch (error: unknown) {
      setErro(error instanceof Error ? error.message : 'Erro inesperado');
    } finally {
      setConfirmando(false);
    }
  };

  return (
    <AlertDialog open={aberto} onOpenChange={abrir => { if (!abrir && !confirmando) { setErro(null); onFechar(); } }}>
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />O certificado do GDL mudou</AlertDialogTitle>
          <AlertDialogDescription>
            O acesso ao GDL está pausado e suas credenciais não foram enviadas ao novo servidor. A troca pode ser uma renovação normal ou um servidor falso.
            Confira a impressão digital com a TI ou com um colega na rede da instituição antes de confirmar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          <DadosCertificado titulo="Certificado novo" certificado={pendente.atual} />
          {pendente.anterior
            ? <DadosCertificado titulo="Certificado conhecido" certificado={pendente.anterior} />
            : <p className="text-sm text-muted-foreground">Não foi possível ler o registro do certificado conhecido neste computador.</p>}
        </div>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <p className="text-xs text-muted-foreground">REPs, laudos e a última lista salva continuam disponíveis durante a pausa.</p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirmando}>Agora não</AlertDialogCancel>
          <Button disabled={confirmando} onClick={() => void confirmar()}>{confirmando ? 'Confirmando...' : 'Confirmar e reconectar'}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
