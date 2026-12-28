import { Alert, AlertDescription } from '@/components/ui/alert';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { BotaoConfigurarProxy } from '@/components/rede/BotaoConfigurarProxy';
import { cn } from '@/lib/utils';
import { localizarModeloIaPorId, type OpcaoModeloIa } from '@shared/catalogos/modelos-ia.catalogo';
import { perguntaTrataDeImagens } from '@shared/ia-figuras-consulta';
import type { AcaoIa, FigurasPerguntaIa, OpcaoEscopoIa, SelecaoPainelIa } from '@shared/types/ia.types';
import { MENSAGEM_PROXY_AUTENTICACAO } from '@shared/types/rede.types';
import { BarraDitadoIa, BotaoDitadoIa } from './ditado/ControleDitadoIa';
import { useDitadoIa } from './ditado/useDitadoIa';
import { FigurasPergunta, type AcoesFigurasPergunta } from './FigurasPergunta';
import { SeletorModeloIa } from './SeletorModeloIa';
import { ATALHOS_REESCRITA, rotulosAcaoIa } from './tipos-conversa';

interface CompositorIaProps extends AcoesFigurasPergunta {
  figurasPergunta: FigurasPerguntaIa | null;
  loading: boolean;
  podeEnviar: boolean;
  onSendMessage: (pergunta: string) => void;
  onParar?: () => void;
  /** Pergunta oferecida no campo vazio; Tab ou seta à direita a aceitam. */
  sugestao: string | null;
  rascunho: string;
  onRascunho?: (texto: string) => void;
  memoriaConsiderada: number;
  secaoTitulo: string;
  opcoesEscopo: OpcaoEscopoIa[];
  escopoSelecionado: number | null;
  onSelecionarEscopo?: (id: number) => void;
  selecao: SelecaoPainelIa | null;
  onExecutarAcao?: (acao: AcaoIa, complemento?: string) => void;
  rotuloFigura: string | null;
  onDescreverImagens?: () => void;
  onRemoverFigura?: () => void;
  opcoesModelo: OpcaoModeloIa[];
  modeloSelecionado?: string;
  onSelecionarModelo?: (modelo: string) => void;
}

const LIMITE_PERGUNTA = 10_000;

function descricaoMemoria(quantidade: number): string {
  return quantidade === 1 ? 'Considera 1 pergunta anterior' : `Considera ${quantidade} perguntas anteriores`;
}

export function CompositorIa({
  loading,
  podeEnviar,
  onSendMessage,
  onParar,
  sugestao,
  rascunho,
  onRascunho,
  memoriaConsiderada,
  secaoTitulo,
  opcoesEscopo,
  escopoSelecionado,
  onSelecionarEscopo,
  selecao,
  onExecutarAcao,
  rotuloFigura,
  onDescreverImagens,
  onRemoverFigura,
  opcoesModelo,
  modeloSelecionado,
  onSelecionarModelo,
  figurasPergunta,
  onDefinirFiguras,
  onDefinirQualidadeFiguras,
}: CompositorIaProps) {
  // O texto digitado fica aqui: cada tecla não redesenha a conversa nem a página do laudo.
  const [pergunta, setPergunta] = useState(rascunho);
  const [complemento, setComplemento] = useState('');
  const [avisoDitado, setAvisoDitado] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const idSugestao = useId();

  useEffect(() => {
    const foco = window.setTimeout(() => textareaRef.current?.focus(), 100);
    return () => window.clearTimeout(foco);
  }, []);

  const alterarPergunta = (texto: string) => {
    setPergunta(texto);
    onRascunho?.(texto);
  };

  const enviar = (texto: string) => {
    if (!texto.trim() || !podeEnviar || loading) return;
    onSendMessage(texto.trim());
    alterarPergunta('');
    setAvisoDitado(null);
    textareaRef.current?.focus();
  };

  // O ditado entra depois do que já estava digitado.
  const ditado = useDitadoIa((transcricao, enviarDireto) => {
    const completo = !pergunta || /\s$/.test(pergunta) ? `${pergunta}${transcricao}` : `${pergunta} ${transcricao}`;
    const cortado = completo.length > LIMITE_PERGUNTA;
    setAvisoDitado(cortado ? 'O ditado passou do limite da pergunta: ficou só o que coube. Revise antes de enviar.' : null);
    if (enviarDireto && !cortado && podeEnviar && !loading) {
      enviar(completo);
      return;
    }
    alterarPergunta(completo.slice(0, LIMITE_PERGUNTA));
    textareaRef.current?.focus();
  });
  const cancelarDitado = () => {
    ditado.cancelar();
    textareaRef.current?.focus();
  };

  const sugestaoVisivel = !pergunta && !loading && !ditado.ativo ? sugestao : null;
  const aceitarSugestao = () => {
    if (!sugestaoVisivel) return;
    alterarPergunta(sugestaoVisivel);
    textareaRef.current?.focus();
  };

  const reescrever = (acao: AcaoIa) => {
    onExecutarAcao?.(acao, complemento.trim() || undefined);
    setComplemento('');
  };

  const semContexto = !podeEnviar && opcoesEscopo.length > 0 && escopoSelecionado === null;

  return (
    <div className="shrink-0 space-y-2 border-t bg-background p-3">
      {selecao && (selecao.impedimento
        ? <p className="text-xs text-muted-foreground">{selecao.impedimento}</p>
        : (
          <div className="space-y-2 rounded-md border bg-muted/40 p-2">
            <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate font-medium">
                Seleção: {selecao.palavras} {selecao.palavras === 1 ? 'palavra' : 'palavras'}
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 gap-1 text-xs" disabled={loading || ditado.ativo}>
                    Reescrever seleção
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => reescrever('reescrever')}>Instrução padrão</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {ATALHOS_REESCRITA.map(acao => (
                    <DropdownMenuItem key={acao} onSelect={() => reescrever(acao)}>{rotulosAcaoIa[acao]}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Input
              value={complemento}
              onChange={evento => setComplemento(evento.target.value)}
              maxLength={2_000}
              disabled={loading}
              className="h-8 bg-background text-xs"
              placeholder="Complemento opcional para este pedido"
              aria-label="Complemento da reescrita"
            />
          </div>
        ))}
      {rotuloFigura && (
        <div className="flex min-w-0 items-center gap-2 rounded-md border bg-muted/40 py-1 pl-3 pr-1 text-xs">
          <span className="min-w-0 flex-1 truncate font-medium">{rotuloFigura}</span>
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={loading || ditado.ativo} onClick={onDescreverImagens}>Descrever</Button>
          <Button type="button" variant="ghost" size="icon" className="size-7" onClick={onRemoverFigura} aria-label={`Remover indicação da ${rotuloFigura}`}>
            <X className="size-3.5" />
          </Button>
        </div>
      )}
      {figurasPergunta && (
        <FigurasPergunta
          figuras={figurasPergunta}
          sobreImagens={perguntaTrataDeImagens(pergunta)}
          desabilitado={loading}
          onDefinirFiguras={onDefinirFiguras}
          onDefinirQualidadeFiguras={onDefinirQualidadeFiguras}
          onSelecionarModelo={onSelecionarModelo}
        />
      )}
      <div
        className="rounded-xl border bg-card p-1.5 shadow-sm transition-shadow focus-within:ring-1 focus-within:ring-ring"
        onKeyDown={evento => {
          if (evento.key !== 'Escape' || !ditado.ativo) return;
          evento.preventDefault();
          evento.stopPropagation();
          cancelarDitado();
        }}
      >
        <Select
          value={escopoSelecionado === null ? '' : String(escopoSelecionado)}
          onValueChange={valor => onSelecionarEscopo?.(Number(valor))}
          disabled={loading || !onSelecionarEscopo}
        >
          <SelectTrigger
            className="h-7 w-auto max-w-full gap-1 px-2 py-0 text-left text-xs font-medium hover:bg-accent focus:ring-1 [&>span]:truncate"
            aria-label="Contexto atual da IA"
          >
            <SelectValue placeholder={secaoTitulo || 'Escolha o contexto da pergunta'} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel className="mb-1 rounded-sm bg-muted text-xs font-bold tracking-wider">Contexto</SelectLabel>
              {opcoesEscopo.map(opcao => (
                <SelectItem key={opcao.id} value={String(opcao.id)} className={cn('text-xs', opcao.nivel && 'pl-12')}>
                  <span className="uppercase">{opcao.titulo}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <div className="relative">
          <Textarea
            ref={textareaRef}
            value={pergunta}
            readOnly={ditado.ativo}
            onChange={evento => {
              alterarPergunta(evento.target.value);
              setAvisoDitado(null);
            }}
            onKeyDown={evento => {
              if (evento.nativeEvent.isComposing) return;
              if (evento.key === 'Enter' && !evento.shiftKey) {
                evento.preventDefault();
                if (!ditado.ativo) enviar(pergunta);
              } else if (sugestaoVisivel && (evento.key === 'Tab' || evento.key === 'ArrowRight')
                && !evento.shiftKey && !evento.ctrlKey && !evento.altKey && !evento.metaKey) {
                evento.preventDefault();
                aceitarSugestao();
              }
            }}
            maxLength={LIMITE_PERGUNTA}
            placeholder={sugestaoVisivel ?? 'Shift + Enter para nova linha'}
            className={cn(
              'field-sizing-content max-h-40 min-h-14 resize-none border-0 px-2 py-1.5 focus-visible:ring-0 focus-visible:ring-offset-0',
              sugestaoVisivel && 'pr-14',
            )}
            aria-label="Pergunta ao assistente IA"
            aria-describedby={sugestaoVisivel ? idSugestao : undefined}
          />
          {sugestaoVisivel && (
            <>
              <span id={idSugestao} className="sr-only">Pergunta sugerida: {sugestaoVisivel} Pressione Tab para usar.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                tabIndex={-1}
                className="absolute right-1 top-1.5 h-5 rounded px-1.5 text-[10px] font-normal text-muted-foreground"
                onClick={aceitarSugestao}
                title="Usar a pergunta sugerida"
              >
                Tab
              </Button>
            </>
          )}
        </div>
        {ditado.ativo ? (
          <BarraDitadoIa
            estado={ditado.estado}
            limiteAtingido={ditado.limiteAtingido}
            podeEnviarDireto={podeEnviar && !loading}
            lerNivel={ditado.lerNivel}
            onCancelar={cancelarDitado}
            onConcluir={ditado.concluir}
          />
        ) : (
          <>
            {ditado.erro && (
              <Alert variant="destructive" className="mx-1 mb-1.5 w-auto">
                <AlertDescription className="space-y-1.5 text-xs">
                  <p>{ditado.erro}</p>
                  <div className="flex flex-wrap gap-1">
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={loading || !localizarModeloIaPorId(modeloSelecionado)?.suportaAudio} onClick={() => modeloSelecionado && ditado.tentarNovamente(modeloSelecionado)}>
                      Tentar novamente
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={cancelarDitado}>Descartar</Button>
                    {ditado.erro.startsWith(MENSAGEM_PROXY_AUTENTICACAO) && !window.location.hash.startsWith('#/painel-ia') && <BotaoConfigurarProxy />}
                  </div>
                </AlertDescription>
              </Alert>
            )}
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="min-w-0">
                {opcoesModelo.length > 0 && (
                  <SeletorModeloIa
                    opcoes={opcoesModelo}
                    selecionado={modeloSelecionado}
                    desabilitado={loading}
                    onSelecionar={onSelecionarModelo}
                  />
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <BotaoDitadoIa
                  modelo={modeloSelecionado}
                  opcoesModelo={opcoesModelo}
                  desabilitado={loading}
                  onGravar={ditado.iniciar}
                  onSelecionarModelo={onSelecionarModelo}
                />
                {loading && onParar ? (
                  <Button type="button" variant="secondary" size="icon" className="size-8 shrink-0 rounded-full" onClick={onParar} aria-label="Parar" title="Parar">
                    <Square className="fill-current" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="icon"
                    className="size-8 shrink-0 rounded-full"
                    onClick={() => enviar(pergunta)}
                    disabled={!podeEnviar || !pergunta.trim() || loading}
                    aria-label="Enviar pergunta"
                    title="Enviar pergunta"
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      <div className="space-y-0.5 px-1 text-[11px] text-muted-foreground">
        {avisoDitado && <p role="status" className="font-medium text-foreground">{avisoDitado}</p>}
        {(semContexto || memoriaConsiderada > 0) && (
          <p>{semContexto ? 'Escolha o contexto da pergunta antes de enviar.' : descricaoMemoria(memoriaConsiderada)}</p>
        )}
        <p>A IA pode errar: revise antes de aplicar.</p>
        <p>A conversa fica salva neste computador até a conclusão do laudo.</p>
      </div>
    </div>
  );
}
