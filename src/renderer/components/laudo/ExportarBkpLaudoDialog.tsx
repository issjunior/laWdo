import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { TAMANHO_MINIMO_SENHA_BKP_LAUDO } from '@shared/types/laudo-bkp.types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CampoSegredo } from '@/components/ui/campo-segredo';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

interface ExportarBkpLaudoDialogProps {
  aberto: boolean;
  laudoId: string;
  emAndamento: boolean;
  falhaConversa?: string | null;
  onAbertoChange: (aberto: boolean) => void;
}

export function ExportarBkpLaudoDialog({ aberto, laudoId, emAndamento, falhaConversa, onAbertoChange }: ExportarBkpLaudoDialogProps) {
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [incluirConversa, setIncluirConversa] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setSenha(''); setConfirmacao(''); setIncluirConversa(true); setErro('');
  }, [aberto, laudoId]);

  const curta = senha.length < TAMANHO_MINIMO_SENHA_BKP_LAUDO;
  const divergente = confirmacao.length > 0 && senha !== confirmacao;
  const valido = !curta && senha === confirmacao;

  const exportar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!valido || exportando) return;
    const comConversa = emAndamento && incluirConversa;
    setExportando(true); setErro('');
    try {
      const resultado = await window.ipcAPI.laudo.exportarBkp(laudoId, senha, comConversa);
      if (resultado.canceled) return;
      if (!resultado.success) throw new Error(resultado.error || 'Não foi possível exportar o BKP.');
      toast.success('BKP do laudo exportado com sucesso.', {
        description: comConversa
          ? 'A conversa do Assistente IA foi solicitada e acompanha o arquivo, se houver uma salva.'
          : 'A conversa do Assistente IA não foi incluída.',
      });
      onAbertoChange(false);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Erro inesperado ao exportar o BKP.');
    } finally { setExportando(false); }
  };

  return (
    <Dialog open={aberto} onOpenChange={valor => { if (!exportando) onAbertoChange(valor); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar BKP do laudo</DialogTitle>
          <DialogDescription>O laudo sai em um arquivo cifrado.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={evento => void exportar(evento)}>
          <div className="space-y-2">
            <Label htmlFor="senha-bkp-laudo">Senha do arquivo</Label>
            <CampoSegredo id="senha-bkp-laudo" aria-describedby="ajuda-senha-bkp-laudo" value={senha} salva={false} protegida disabled={exportando} onChange={evento => setSenha(evento.target.value)} />
            <p id="ajuda-senha-bkp-laudo" className="text-xs text-muted-foreground">Senha própria deste arquivo, não a de acesso ao laWdo. Mínimo de {TAMANHO_MINIMO_SENHA_BKP_LAUDO} caracteres; não pode ser recuperada.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmacao-senha-bkp-laudo">Confirme a senha</Label>
            <CampoSegredo id="confirmacao-senha-bkp-laudo" value={confirmacao} salva={false} protegida disabled={exportando} onChange={evento => setConfirmacao(evento.target.value)} />
            {divergente && <MensagemCurta>As senhas não coincidem.</MensagemCurta>}
          </div>
          {emAndamento && (
            <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
              <Checkbox checked={incluirConversa} disabled={exportando} onCheckedChange={valor => setIncluirConversa(valor === true)} />
              <span>Incluir a conversa do Assistente IA</span>
            </label>
          )}
          {emAndamento && incluirConversa && falhaConversa && (
            <Alert variant="atencao"><AlertDescription>{falhaConversa} A conversa do arquivo pode estar desatualizada.</AlertDescription></Alert>
          )}
          {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={exportando} onClick={() => onAbertoChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={!valido || exportando}>
              {exportando && <Loader2 className="mr-2 size-4 animate-spin" />}
              {exportando ? 'Exportando...' : 'Exportar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
