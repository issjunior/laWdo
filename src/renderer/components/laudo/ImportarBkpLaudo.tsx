import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { TAMANHO_MINIMO_SENHA_BKP_LAUDO, type AnaliseBkpLaudo, type SelecaoBkpLaudo } from '@shared/types/laudo-bkp.types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { CampoSegredo } from '@/components/ui/campo-segredo';
import { Label } from '@/components/ui/label';

export function ImportarBkpLaudo({ onImportado }: { onImportado: (laudoId: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [analise, setAnalise] = useState<AnaliseBkpLaudo | null>(null);
  const [selecao, setSelecao] = useState<SelecaoBkpLaudo | null>(null);
  const [senha, setSenha] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [erro, setErro] = useState('');
  const operacaoRef = useRef<string | null>(null);
  const montadoRef = useRef(true);
  const cancelar = async () => {
    const id = operacaoRef.current;
    operacaoRef.current = null;
    if (id) await window.ipcAPI.laudo.cancelarBkp(id);
  };
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      const id = operacaoRef.current;
      if (id) void window.ipcAPI.laudo.cancelarBkp(id).catch(() => undefined);
    };
  }, []);
  const limparArquivo = () => { setSelecao(null); setAnalise(null); setSenha(''); setConfirmado(false); };
  const fechar = () => { setAberto(false); limparArquivo(); void cancelar(); };
  const iniciar = async () => {
    setAberto(true); setOcupado(true); setErro(''); limparArquivo();
    try {
      await cancelar();
      const resposta = await window.ipcAPI.laudo.selecionarBkp();
      if (resposta.canceled) { if (montadoRef.current) setAberto(false); return; }
      if (!resposta.success || !resposta.data) throw new Error(resposta.error || 'Não foi possível selecionar o arquivo.');
      operacaoRef.current = resposta.data.selecaoId;
      if (!montadoRef.current) { await cancelar(); return; }
      setSelecao(resposta.data);
    } catch (falha) {
      await cancelar();
      if (montadoRef.current) setErro(falha instanceof Error ? falha.message : 'Erro inesperado ao selecionar o BKP.');
    } finally { if (montadoRef.current) setOcupado(false); }
  };
  const analisar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!selecao || senha.length < TAMANHO_MINIMO_SENHA_BKP_LAUDO || ocupado) return;
    setOcupado(true); setErro('');
    try {
      const resultado = await window.ipcAPI.laudo.analisarBkp(selecao.selecaoId, senha);
      // Senha errada mantém a seleção: o perito tenta de novo sem escolher o arquivo outra vez.
      if (resultado.codigo === 'senha_incorreta') {
        if (montadoRef.current) setErro(resultado.error || 'Senha incorreta.');
        return;
      }
      if (!resultado.success || !resultado.data) throw new Error(resultado.error || 'Não foi possível analisar o BKP.');
      operacaoRef.current = resultado.data.operacaoId;
      if (!montadoRef.current) { await cancelar(); return; }
      setAnalise(resultado.data);
    } catch (falha) {
      await cancelar();
      if (montadoRef.current) { limparArquivo(); setErro(falha instanceof Error ? falha.message : 'Erro inesperado ao analisar o BKP.'); }
    } finally { if (montadoRef.current) setOcupado(false); }
  };
  const importar = async () => {
    if (!analise) return;
    setOcupado(true); setErro('');
    try {
      const resultado = await window.ipcAPI.laudo.importarBkp(analise.operacaoId, senha, confirmado);
      operacaoRef.current = null;
      if (!resultado.success || !resultado.data) throw new Error(resultado.error || 'Não foi possível importar o laudo.');
      if (!montadoRef.current) return;
      setAberto(false); limparArquivo();
      await onImportado(resultado.data.laudoId);
      toast.success('Laudo importado. Ele está disponível na lista de Laudos.');
    } catch (falha) {
      if (montadoRef.current) { limparArquivo(); setErro(falha instanceof Error ? falha.message : 'Erro inesperado ao importar o BKP.'); }
    } finally { if (montadoRef.current) setOcupado(false); }
  };
  const previa = analise?.previa;
  return <>
    <Button variant="outline" disabled={ocupado} onClick={() => void iniciar()}><Upload className="mr-2 size-4" />Importar BKP</Button>
    <Dialog open={aberto} onOpenChange={valor => { if (!ocupado && !valor) fechar(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Importar BKP de um laudo</DialogTitle><DialogDescription>Importe um caso sem substituir suas credenciais ou configurações.</DialogDescription></DialogHeader>
        {ocupado && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" />Processando BKP...</p>}
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        {selecao && !analise && <form id="senha-importacao-bkp" className="space-y-2" onSubmit={evento => void analisar(evento)}>
          <p className="break-all text-sm text-muted-foreground">{selecao.nomeArquivo}</p>
          <Label htmlFor="senha-bkp-importacao">Senha do arquivo</Label>
          <CampoSegredo id="senha-bkp-importacao" aria-describedby="ajuda-senha-bkp-importacao" value={senha} salva={false} protegida disabled={ocupado} autoFocus onChange={evento => setSenha(evento.target.value)} />
          <p id="ajuda-senha-bkp-importacao" className="text-xs text-muted-foreground">Senha definida na exportação do arquivo.</p>
        </form>}
        {previa && <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2"><dt>REP</dt><dd>{previa.numeroRep}</dd><dt>Exame</dt><dd>{previa.tipoExame}</dd><dt>Status</dt><dd>{previa.status}</dd><dt>Figuras</dt><dd>{previa.figuras}</dd></dl>
          <p>O laudo usará seus dados de perito. O texto, o cabeçalho, o fechamento, o status e as datas do arquivo serão preservados; arquivos antigos, sem cabeçalho, usarão os seus padrões.</p>
          {previa.bloqueio ? <Alert variant="destructive"><AlertDescription>{previa.bloqueio}</AlertDescription></Alert> : previa.substituiRep && <label className="flex items-start gap-3 rounded-md border p-3"><Checkbox checked={confirmado} disabled={ocupado} onCheckedChange={valor => setConfirmado(valor === true)} /><span>Confirmo substituir os dados da REP{previa.substituiLaudo ? ' e o laudo existente, incluindo suas imagens' : ''} pelos dados deste arquivo.</span></label>}
          {!previa.bloqueio && previa.conversaLocal && <p>A conversa do Assistente IA salva neste computador será descartada{previa.conversaNoArquivo === 'valida' ? ' e substituída pela do arquivo' : ''}.</p>}
          {!previa.bloqueio && previa.conversaNoArquivo === 'ilegivel' && <p>A conversa do Assistente IA deste arquivo não pôde ser lida. O laudo será importado sem ela.</p>}
        </div>}
        <DialogFooter>
          <Button variant="outline" disabled={ocupado} onClick={fechar}>Cancelar</Button>
          {!analise && !selecao && <Button disabled={ocupado} onClick={() => void iniciar()}>Selecionar arquivo</Button>}
          {!analise && selecao && <Button type="submit" form="senha-importacao-bkp" disabled={ocupado || senha.length < TAMANHO_MINIMO_SENHA_BKP_LAUDO}>Abrir arquivo</Button>}
          {analise && <Button disabled={ocupado || Boolean(previa?.bloqueio) || Boolean(previa?.substituiRep && !confirmado)} onClick={() => void importar()}>Importar laudo</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
