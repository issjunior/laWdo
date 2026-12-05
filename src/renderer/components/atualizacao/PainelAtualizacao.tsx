import { AlertCircle, Clock3, Copy, Download, Loader2, RefreshCw } from 'lucide-react';
import { BotaoConfigurarProxy } from '@/components/rede/BotaoConfigurarProxy';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import type { EstadoAtualizacao, EstadoAtualizacaoResposta } from '@shared/atualizacao/atualizacao.types';
import { copiarDetalhesFalha, instalaAutomaticamente } from './diagnostico';
import type { AcaoInterfaceAtualizacao } from './useAtualizacao';

const ROTULOS_STATUS: Partial<Record<EstadoAtualizacao, string>> = {
  verificando: 'Verificando…',
  baixando: 'Baixando…',
  baixada: 'Pronta para instalar',
  aguardando_reinicio: 'Instalação agendada',
  instalando: 'Instalando…',
  concluida: 'Instalador aberto',
};

interface PainelAtualizacaoProps {
  atualizacao: EstadoAtualizacaoResposta | null;
  versaoAtual?: string;
  acao: AcaoInterfaceAtualizacao | null;
  aoVerificar: () => void;
  aoBaixar: () => void;
  aoInstalar: () => void;
  aoAgendar: () => void;
  aoAdiar: () => void;
  aoMostrarPacote: () => void;
  aoFechar: () => void;
}

export function PainelAtualizacao({ atualizacao, versaoAtual, acao, aoVerificar, aoBaixar, aoInstalar, aoAgendar, aoAdiar, aoMostrarPacote, aoFechar }: PainelAtualizacaoProps) {
  const dados = atualizacao?.atualizacaoDisponivel;
  const progresso = atualizacao?.progressoDetalhado;
  const falha = atualizacao?.falha;
  const estado = atualizacao?.estado;
  const automatico = instalaAutomaticamente(dados?.artefato.formato);
  const ocupado = estado === 'baixando' || estado === 'instalando';
  const rotuloStatus = (estado && ROTULOS_STATUS[estado]) ?? 'Atualização disponível';
  const icone = (alvo: AcaoInterfaceAtualizacao, Padrao: typeof Download) => acao === alvo
    ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
    : <Padrao className="mr-1.5 h-3.5 w-3.5" />;

  const formatarPacote = () => {
    if (!dados) return '';
    const plataforma = { windows: 'Windows', linux: 'Linux', macos: 'macOS' }[dados.artefato.plataforma];
    return `${plataforma} ${dados.artefato.arquitetura} · ${(dados.artefato.tamanho / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  };

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Download className="h-5 w-5 text-primary" />
          Atualizações
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-4 pt-2">
        {dados && (
          <div className="rounded-lg border border-primary/25 bg-primary/10 p-4" aria-live="polite">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Nova versão disponível</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">Versão atual</p>
                <p className="text-2xl font-bold tabular-nums">v{versaoAtual}</p>
              </div>
              <span className="text-lg font-semibold text-primary" aria-hidden="true">→</span>
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Nova versão</p>
                <p className="text-2xl font-bold tabular-nums text-primary">v{dados.versao}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {automatico
                ? 'Depois do download, o laWdo pede sua autorização, cria uma cópia de segurança, fecha, instala e abre sozinho.'
                : 'Depois do download, o laWdo cria uma cópia de segurança e abre o instalador para você concluir a instalação.'}
            </p>
          </div>
        )}
        {progresso && ['verificando', 'baixando', 'instalando', 'aguardando_reinicio'].includes(estado ?? '') && (
          <div className="space-y-2 rounded-lg border border-primary/15 bg-primary/5 p-3" aria-live="polite">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-foreground">{progresso.descricao}</span>
              <span className="font-semibold tabular-nums text-primary">{progresso.percentual}%</span>
            </div>
            <Progress value={progresso.percentual} aria-label={progresso.descricao} />
            {estado === 'baixando' && <p className="text-xs text-muted-foreground">Você pode fechar esta janela e continuar trabalhando.</p>}
          </div>
        )}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-muted-foreground">Versão atual do laWdo</span>
            <Badge variant="default" className="bg-green-500 px-3 py-1 text-base tabular-nums hover:bg-green-600">{versaoAtual ? `v${versaoAtual}` : 'Carregando...'}</Badge>
          </div>
          {atualizacao?.verificadoEm && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-muted-foreground">Última verificação</span>
              <span className="text-xs font-semibold">
                {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(atualizacao.verificadoEm))}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-2">
            <span className="text-sm font-medium text-muted-foreground">Status</span>
            {falha ? (
              <Badge variant="destructive">Falha na atualização</Badge>
            ) : dados ? (
              <Badge variant="default" className="bg-green-500 hover:bg-green-600">{rotuloStatus}</Badge>
            ) : (
              <span className="text-xs font-semibold">{estado === 'verificando' ? 'Verificando…' : 'Nenhuma atualização disponível'}</span>
            )}
          </div>
        </div>
        {dados && (
          <div className="space-y-2 border-t border-border pt-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Detalhes da atualização</h4>
            <div className="space-y-2 text-xs text-muted-foreground">
              <p className="text-sm"><span className="font-medium text-foreground">Versão que será instalada:</span> <span className="text-base font-bold tabular-nums text-primary">v{dados.versao}</span></p>
              <p><span className="font-medium text-foreground">Publicada:</span> {new Intl.DateTimeFormat('pt-BR').format(new Date(dados.dataPublicacao))}</p>
              <p><span className="font-medium text-foreground">Sistema:</span> {formatarPacote()}</p>
              <Collapsible>
                <CollapsibleTrigger className="text-left font-medium text-foreground underline underline-offset-2">Ver notas desta versão</CollapsibleTrigger>
                <CollapsibleContent className="mt-2 whitespace-pre-wrap">{dados.notas}</CollapsibleContent>
              </Collapsible>
            </div>
          </div>
        )}
        {falha && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Não foi possível concluir a atualização</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>{falha.mensagem}</p>
              {falha.codigo === 'PROXY_AUTENTICACAO' && <BotaoConfigurarProxy className="w-full text-foreground" onAntesNavegar={aoFechar} />}
              <Collapsible>
                <CollapsibleTrigger className="text-xs font-medium underline underline-offset-2">Ver detalhes técnicos</CollapsibleTrigger>
                <CollapsibleContent className="mt-2 space-y-2 rounded-md bg-destructive/10 p-2 text-xs">
                  <p><span className="font-medium">Código:</span> {falha.codigo}</p>
                  <p><span className="font-medium">Etapa:</span> {falha.etapa}</p>
                  <p><span className="font-medium">Detalhe:</span> {falha.detalheTecnico}</p>
                  <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => void copiarDetalhesFalha(falha)}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar detalhes
                  </Button>
                </CollapsibleContent>
              </Collapsible>
            </AlertDescription>
          </Alert>
        )}
        {estado === 'baixada' && <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300"><Download className="h-3.5 w-3.5" />Pacote validado. A instalação só começa depois da sua autorização.</p>}
        {estado === 'aguardando_reinicio' && <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300"><Clock3 className="h-3.5 w-3.5" />Instalação agendada. Na próxima abertura, o laWdo mostrará o andamento, instalará e abrirá sozinho.</p>}
        {estado === 'concluida' && <p role="status" className="text-xs text-muted-foreground">Instalador aberto. Conclua a instalação e abra o laWdo novamente.</p>}
        <div className="space-y-2 border-t border-border pt-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ações</h4>
          <div className="grid grid-cols-1 gap-2">
            <Button size="sm" variant="outline" className="w-full" onClick={aoVerificar} disabled={acao !== null || ocupado}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${acao === 'verificar' ? 'animate-spin' : ''}`} /> Verificar atualizações
            </Button>
            {falha?.acaoSugerida === 'baixar' && (
              <Button size="sm" className="w-full" onClick={aoBaixar} disabled={acao !== null}>
                {icone('baixar', Download)} Tentar baixar novamente
              </Button>
            )}
            {falha?.acaoSugerida === 'instalar' && (
              <>
                <Button size="sm" className="w-full" onClick={aoInstalar} disabled={acao !== null}>
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Tentar instalar novamente
                </Button>
                <Button size="sm" variant="outline" className="w-full" onClick={aoMostrarPacote} disabled={acao !== null}>
                  Abrir pasta do instalador
                </Button>
              </>
            )}
            {estado === 'disponivel' && (
              <Button size="sm" className="w-full" onClick={aoBaixar} disabled={acao !== null}>
                {icone('baixar', Download)} {automatico ? 'Baixar e instalar' : 'Baixar agora'}
              </Button>
            )}
            {estado === 'baixada' && (
              <Button size="sm" className="w-full" onClick={aoInstalar} disabled={acao !== null}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> {automatico ? 'Reiniciar e instalar' : 'Abrir instalador'}
              </Button>
            )}
            {estado === 'baixada' && automatico && (
              <Button size="sm" variant="outline" className="w-full" onClick={aoAgendar} disabled={acao !== null}>
                {icone('agendar', Clock3)} Instalar na próxima inicialização
              </Button>
            )}
            {dados && estado !== 'baixada' && !ocupado && (
              <Button size="sm" variant="ghost" className="w-full" onClick={aoAdiar} disabled={acao !== null}>
                {icone('adiar', Clock3)} Lembrar depois
              </Button>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-primary/10 bg-primary/5 p-3">
          <p className="text-center text-xs text-muted-foreground">
            Baixe o instalador manualmente em{' '}
            <a href="https://issjunior.github.io/laWdo/" target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline underline-offset-2">
              https://issjunior.github.io/laWdo/
            </a>
          </p>
        </div>
      </div>
    </DialogContent>
  );
}
