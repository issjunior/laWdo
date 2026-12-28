import { Alert, AlertDescription } from '@/components/ui/alert';
import { Copy } from 'lucide-react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { FalhaAtualizacao, ProgressoAtualizacao } from '@shared/atualizacao/atualizacao.types';
import { EtapasInstalacao, type EtapaInstalacao } from './EtapasInstalacao';

export interface SituacaoInstalacao {
  fase: 'salvando' | 'instalando' | 'erro' | 'instalador_manual';
  comSalvamento: boolean;
  erro?: string;
  falha?: FalhaAtualizacao;
}

const TITULOS = {
  salvando: 'Atualizando o laWdo',
  instalando: 'Atualizando o laWdo',
  erro: 'A atualização não foi concluída',
  instalador_manual: 'Instalador aberto',
} as const;

function etapaDoProgresso(etapa: ProgressoAtualizacao['etapa'] | undefined): EtapaInstalacao {
  if (etapa === 'backup' || etapa === 'conferindo_pacote') return etapa;
  if (etapa === 'abrindo_instalador' || etapa === 'reiniciando') return 'reiniciando';
  return 'confirmando';
}

export function SobreposicaoInstalacao({ situacao, progresso, aoTentarNovamente, aoVoltar, aoCopiarDetalhes }: {
  situacao: SituacaoInstalacao | null;
  progresso?: ProgressoAtualizacao;
  aoTentarNovamente: () => void;
  aoVoltar: () => void;
  aoCopiarDetalhes: (falha: FalhaAtualizacao) => void;
}) {
  if (!situacao) return null;
  const { fase, comSalvamento, erro, falha } = situacao;
  const etapas: EtapaInstalacao[] = [...(comSalvamento ? ['salvando' as const] : []), 'confirmando', 'backup', 'conferindo_pacote', 'reiniciando'];
  // Sem falha do processo principal, o erro ocorreu ao salvar.
  const falhouAoSalvar = fase === 'erro' && comSalvamento && !falha;
  const etapaAtual = fase === 'salvando' || falhouAoSalvar ? 'salvando' : etapaDoProgresso(progresso?.etapa);

  return (
    <AlertDialog open>
      <AlertDialogContent overlayClassName="z-[2000]" className="z-[2000]" onEscapeKeyDown={evento => evento.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{TITULOS[fase]}</AlertDialogTitle>
          <AlertDialogDescription>
            {fase === 'erro' ? 'O laWdo não foi reiniciado e continua aberto.'
              : fase === 'instalador_manual' ? 'Conclua a instalação na janela do instalador. Depois, feche e abra o laWdo novamente.'
                : 'Não desligue o computador. O laWdo avisará antes de fechar.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {fase !== 'instalador_manual' && (
          <EtapasInstalacao etapas={etapas} indiceAtual={etapas.indexOf(etapaAtual)} progresso={fase === 'instalando' ? progresso : undefined} falhou={fase === 'erro'} />
        )}
        {fase === 'erro' && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        {(fase === 'erro' || fase === 'instalador_manual') && (
          <div className="flex flex-wrap justify-end gap-2">
            {falha && <Button type="button" variant="ghost" size="sm" onClick={() => aoCopiarDetalhes(falha)}><Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar detalhes</Button>}
            <Button type="button" variant="outline" size="sm" onClick={aoVoltar}>Voltar ao laWdo</Button>
            {fase === 'erro' && <Button type="button" size="sm" onClick={aoTentarNovamente}>Tentar novamente</Button>}
          </div>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
