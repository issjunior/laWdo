import { useEffect, useState } from 'react';
import { Loader2, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { localizarModeloIaPorId, localizarOpcaoComAudioIa, type OpcaoModeloIa } from '@shared/catalogos/modelos-ia.catalogo';
import { DURACAO_MAXIMA_DITADO_SEGUNDOS } from '@shared/types/ia-ditado.types';
import type { EstadoDitado } from './useDitadoIa';

interface BotaoDitadoIaProps {
  modelo?: string;
  opcoesModelo: OpcaoModeloIa[];
  desabilitado: boolean;
  onGravar: (modelo: string) => void;
  onSelecionarModelo?: (modelo: string) => void;
}

/** Sempre visível: sem suporte a áudio, o clique explica o motivo em vez de gravar. */
export function BotaoDitadoIa({ modelo, opcoesModelo, desabilitado, onGravar, onSelecionarModelo }: BotaoDitadoIaProps) {
  const [explicando, setExplicando] = useState(false);
  const propriedades = {
    type: 'button',
    variant: 'ghost',
    size: 'icon',
    className: 'size-8 shrink-0 rounded-full',
    disabled: desabilitado,
  } as const;

  if (modelo && localizarModeloIaPorId(modelo)?.suportaAudio) {
    return (
      <Button {...propriedades} onClick={() => onGravar(modelo)} aria-label="Ditar pergunta" title="Ditar pergunta">
        <Mic aria-hidden="true" />
      </Button>
    );
  }

  const compativel = localizarOpcaoComAudioIa(opcoesModelo);
  return (
    <Popover open={explicando} onOpenChange={setExplicando}>
      <PopoverTrigger asChild>
        <Button {...propriedades} className={cn(propriedades.className, 'opacity-50')} aria-disabled="true" aria-label="Ditar pergunta (indisponível)" title="Ditado indisponível">
          <Mic aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-2 p-3 text-xs">
        <p>O modelo escolhido não aceita áudio, necessário para o ditado.</p>
        {compativel && onSelecionarModelo ? (
          <Button type="button" size="sm" className="h-7 text-xs" onClick={() => { onSelecionarModelo(compativel.id); setExplicando(false); }}>
            Usar {compativel.rotulo}
          </Button>
        ) : (
          <p className="text-muted-foreground">Configure o Gemini em Modelos de IA para ditar.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}

const ALTURAS_MEDIDOR = ['h-0.5', 'h-1', 'h-2', 'h-3', 'h-4', 'h-5'] as const;
const BARRAS_MEDIDOR = 24;

/** Histórico curto do volume; parado, mostra que o microfone não está captando. */
function MedidorVoz({ lerNivel }: { lerNivel: () => number }) {
  const [niveis, setNiveis] = useState<number[]>(() => Array<number>(BARRAS_MEDIDOR).fill(0));
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      const nivel = Math.min(ALTURAS_MEDIDOR.length - 1, Math.floor(Math.sqrt(lerNivel()) * 10));
      setNiveis(atuais => [...atuais.slice(1), nivel]);
    }, 100);
    return () => window.clearInterval(intervalo);
  }, [lerNivel]);

  return (
    <div className="flex h-5 min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden" aria-hidden="true">
      {niveis.map((nivel, indice) => (
        <span key={indice} className={cn('w-1 shrink-0 rounded-full bg-primary', ALTURAS_MEDIDOR[nivel])} />
      ))}
    </div>
  );
}

function useSegundos(): number {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const intervalo = window.setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1_000)), 500);
    return () => window.clearInterval(intervalo);
  }, []);
  return segundos;
}

const formatarTempo = (segundos: number) => `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;

function TempoGravacao({ limiteAtingido }: { limiteAtingido: boolean }) {
  const segundos = useSegundos();
  const exibidos = limiteAtingido ? DURACAO_MAXIMA_DITADO_SEGUNDOS : Math.min(segundos, DURACAO_MAXIMA_DITADO_SEGUNDOS);
  return (
    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
      {formatarTempo(exibidos)} / {formatarTempo(DURACAO_MAXIMA_DITADO_SEGUNDOS)}
    </span>
  );
}

function Processamento({ texto, onCancelar }: { texto: string; onCancelar: () => void }) {
  const segundos = useSegundos();
  return (
    <div className="flex items-center gap-2 px-1">
      <Loader2 className="size-3.5 shrink-0 text-muted-foreground motion-safe:animate-spin" aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
        <span role="status">{texto}</span>
        {segundos > 0 && <span className="ml-1 tabular-nums" aria-hidden="true">{segundos}s</span>}
      </p>
      <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={onCancelar} autoFocus>Cancelar</Button>
    </div>
  );
}

interface BarraDitadoIaProps {
  estado: EstadoDitado;
  limiteAtingido: boolean;
  /** Sem contexto escolhido, só é possível conferir o texto na caixa. */
  podeEnviarDireto: boolean;
  lerNivel: () => number;
  onCancelar: () => void;
  onConcluir: (enviar: boolean) => void;
}

/** Substitui a barra inferior da caixa enquanto o ditado está em andamento. */
export function BarraDitadoIa({ estado, limiteAtingido, podeEnviarDireto, lerNivel, onCancelar, onConcluir }: BarraDitadoIaProps) {
  if (estado === 'solicitando') return <Processamento key={estado} texto="Aguardando o microfone…" onCancelar={onCancelar} />;
  if (estado === 'preparando') return <Processamento key={estado} texto="Preparando o áudio…" onCancelar={onCancelar} />;
  if (estado === 'transcrevendo') return <Processamento key={estado} texto="Transcrevendo…" onCancelar={onCancelar} />;

  return (
    <div className="space-y-1.5 px-1">
      <div className="flex min-w-0 items-center gap-2">
        <p role="status" className="shrink-0 text-xs font-medium">
          {limiteAtingido ? 'Limite de 2 minutos atingido' : 'Gravando'}
        </p>
        {limiteAtingido ? <span className="flex-1" /> : <MedidorVoz lerNivel={lerNivel} />}
        <TempoGravacao limiteAtingido={limiteAtingido} />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1">
        <Button type="button" variant="ghost" size="sm" className="mr-auto h-8 text-xs" onClick={onCancelar}>Cancelar</Button>
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => onConcluir(false)} autoFocus>Transcrever</Button>
        <Button type="button" size="sm" className="h-8 text-xs" disabled={!podeEnviarDireto} onClick={() => onConcluir(true)}>Enviar direto</Button>
      </div>
    </div>
  );
}
