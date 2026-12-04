import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { EtapasInstalacao, type EtapaInstalacao } from '@/components/atualizacao/EtapasInstalacao';
import type { ProgressoAtualizacao } from '@shared/atualizacao/atualizacao.types';

const ETAPAS: EtapaInstalacao[] = ['backup', 'conferindo_pacote', 'reiniciando'];

function indiceDaEtapa(progresso: ProgressoAtualizacao | undefined): number {
  if (!progresso) return -1;
  if (progresso.etapa === 'backup') return 0;
  // A conferência inicial antecede a cópia de segurança.
  if (progresso.etapa === 'conferindo_pacote') return progresso.percentual < 35 ? -1 : 1;
  return 2;
}

/** Exibida em janela própria enquanto a atualização agendada roda, antes da abertura do aplicativo. */
export function AtualizacaoAgendadaPage() {
  const [progresso, setProgresso] = useState<ProgressoAtualizacao>();

  useEffect(() => window.ipcAPI.atualizacao?.onProgresso(setProgresso), []);

  return (
    <main className="barra-titulo-janela flex h-screen flex-col justify-center gap-4 bg-background p-6 text-foreground">
      <h1 className="flex items-center gap-2 text-lg font-semibold"><Download className="h-5 w-5 text-primary" /> Instalando a atualização agendada</h1>
      <p className="text-sm text-muted-foreground">Não desligue o computador. O laWdo abrirá sozinho ao terminar.</p>
      <EtapasInstalacao etapas={ETAPAS} indiceAtual={indiceDaEtapa(progresso)} progresso={progresso} />
      {!progresso && <p role="status" className="text-xs text-muted-foreground">Preparando a atualização…</p>}
    </main>
  );
}
