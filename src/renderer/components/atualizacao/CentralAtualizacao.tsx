import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { usePendenciasParaReinicio } from '@/contexts/AlteracoesPendentesContext';
import { DialogoReinicioAtualizacao } from './DialogoReinicioAtualizacao';
import { PainelAtualizacao } from './PainelAtualizacao';
import { SobreposicaoInstalacao, type SituacaoInstalacao } from './SobreposicaoInstalacao';
import { copiarDetalhesFalha, instalaAutomaticamente } from './diagnostico';
import { useAtualizacao } from './useAtualizacao';

export function CentralAtualizacao({ versaoApp }: { versaoApp?: string }) {
  const { atualizacao, acao, executar, mostrarPacote } = useAtualizacao();
  const { listarPendencias, salvarPendencias } = usePendenciasParaReinicio();
  const [painelAberto, setPainelAberto] = useState(false);
  const [pendenciasReinicio, setPendenciasReinicio] = useState<string[] | null>(null);
  const [situacao, setSituacao] = useState<SituacaoInstalacao | null>(null);
  const [aguardandoFechamento, setAguardandoFechamento] = useState(false);
  const instalandoRef = useRef(false);

  const versaoAtual = versaoApp ?? atualizacao?.versaoInstalada;
  const dados = atualizacao?.atualizacaoDisponivel;
  const estado = atualizacao?.estado;

  const pedirReinicio = useCallback(() => {
    setPainelAberto(false);
    setPendenciasReinicio(listarPendencias());
  }, [listarPendencias]);

  const baixarEInstalar = async () => {
    const resposta = await executar('baixar');
    if (!resposta?.success || resposta.data.estado !== 'baixada') return;
    toast.success('Atualização baixada e validada.');
    // Formatos manuais não fecham o laWdo, portanto não há reinício a contar.
    if (instalaAutomaticamente(resposta.data.atualizacaoDisponivel?.artefato.formato)) pedirReinicio();
  };

  const instalar = async () => {
    if (instalandoRef.current) return;
    instalandoRef.current = true;
    setPendenciasReinicio(null);
    setPainelAberto(false);
    setAguardandoFechamento(false);
    const comSalvamento = listarPendencias().length > 0;
    try {
      if (comSalvamento) {
        setSituacao({ fase: 'salvando', comSalvamento });
        const salvamento = await salvarPendencias();
        if (!salvamento.salvo) {
          setSituacao({ fase: 'erro', comSalvamento, erro: `${salvamento.erro} Seu trabalho continua aberto.` });
          return;
        }
      }
      setSituacao({ fase: 'instalando', comSalvamento });
      const resposta = await executar('instalar');
      const falha = resposta?.falha ?? resposta?.data.falha;
      if (!resposta?.success) setSituacao({ fase: 'erro', comSalvamento, falha, erro: falha?.mensagem ?? 'Não foi possível concluir a atualização.' });
      else if (!instalaAutomaticamente(resposta.data.atualizacaoDisponivel?.artefato.formato)) setSituacao({ fase: 'instalador_manual', comSalvamento });
      else setAguardandoFechamento(true);
    } finally {
      instalandoRef.current = false;
    }
  };

  // O processo principal volta a "baixada" quando o fechamento é cancelado.
  useEffect(() => {
    if (!aguardandoFechamento || estado !== 'baixada') return;
    setAguardandoFechamento(false);
    setSituacao(null);
  }, [aguardandoFechamento, estado]);

  // Uma pendência surgida no fechamento precisa do diálogo de saída, que não pode ficar coberto.
  useEffect(() => window.ipcAPI.onSolicitarFechamento?.(() => {
    if (listarPendencias().length > 0) setSituacao(null);
  }), [listarPendencias]);

  const ocupado = estado === 'baixando' || estado === 'instalando';
  const disponivel = ocupado || estado === 'disponivel' || estado === 'baixada' || estado === 'aguardando_reinicio';
  const rotulo = estado === 'baixando' ? `Baixando ${atualizacao?.progresso ?? 0}%`
    : estado === 'instalando' ? 'Instalando…'
      : estado === 'baixada' ? 'Pronta para instalar'
        : estado === 'aguardando_reinicio' ? 'Agendada'
          : 'Atualização';

  return (
    <>
      <Dialog open={painelAberto} onOpenChange={setPainelAberto}>
        <DialogTrigger asChild>
          <button
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={dados ? `${rotulo}: v${dados.versao}` : 'Atualizações'}
            aria-label={dados ? `Atualizações. Nova versão disponível: ${dados.versao}` : 'Atualizações'}
          >
            {ocupado ? <Loader2 size={18} className="animate-spin text-emerald-300" /> : <Download size={18} className={disponivel ? 'text-emerald-300' : undefined} />}
            {disponivel && <span className={`font-medium tabular-nums ${ocupado ? '' : 'hidden xl:inline'}`}>{rotulo}</span>}
            {estado === 'disponivel' && <Badge className="hidden bg-emerald-600 hover:bg-emerald-600 2xl:inline-flex">Nova versão</Badge>}
          </button>
        </DialogTrigger>
        <PainelAtualizacao
          atualizacao={atualizacao}
          versaoAtual={versaoAtual}
          acao={acao}
          aoVerificar={() => void executar('verificar')}
          aoBaixar={() => void baixarEInstalar()}
          aoInstalar={pedirReinicio}
          aoAgendar={() => void executar('agendar')}
          aoAdiar={() => { setPainelAberto(false); void executar('adiar'); }}
          aoMostrarPacote={() => void mostrarPacote()}
          aoFechar={() => setPainelAberto(false)}
        />
      </Dialog>
      {pendenciasReinicio && (
        <DialogoReinicioAtualizacao
          versaoAtual={versaoAtual}
          versaoNova={dados?.versao}
          pendencias={pendenciasReinicio}
          automatico={instalaAutomaticamente(dados?.artefato.formato)}
          aoReiniciar={() => void instalar()}
          aoAgendar={() => { setPendenciasReinicio(null); void executar('agendar'); }}
          aoAdiar={() => {
            setPendenciasReinicio(null);
            toast.info('Atualização adiada. Instale quando quiser pelo botão de atualização.');
          }}
        />
      )}
      <SobreposicaoInstalacao
        situacao={situacao}
        progresso={atualizacao?.progressoDetalhado}
        aoTentarNovamente={() => void instalar()}
        aoVoltar={() => setSituacao(null)}
        aoCopiarDetalhes={falha => void copiarDetalhesFalha(falha, versaoAtual)}
      />
    </>
  );
}
