import { memo } from 'react';
import { BookOpenText, Check, ChevronDown, CircleAlert, Copy, MapPin, TextCursorInput } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MessageScrollerItem } from '@/components/ui/message-scroller';
import { extrairTabelaMarkdownIa } from '@/lib/ia-resposta-formatada';
import type { BlocoContextoIa } from '@shared/types/ia.types';
import type { DestinoDescricaoIa } from '@shared/types/ia-figuras.types';
import { nomeModeloIa } from '@shared/catalogos/modelos-ia.catalogo';
import { formatarNumerosFiguras, ROTULOS_QUALIDADE_IMAGEM_IA } from '@shared/ia-figuras-consulta';
import { AvisoInsercaoIa } from './AvisoInsercaoIa';
import { MensagemEmAndamento } from './MensagemEmAndamento';
import { PropostaDescricaoFigura } from './PropostaDescricaoFigura';
import { rotulosAcaoIa, type ChatMessage } from './tipos-conversa';

/** Ações de mensagem com identidade estável, para que só a mensagem alterada seja redesenhada. */
export interface AcoesMensagemIa {
  copiar: (texto: string) => void;
  aplicar: (mensagem: ChatMessage) => void;
  reenviar?: (mensagemId: string, semIlegiveis?: boolean) => void;
  navegar?: (evidencia: BlocoContextoIa) => void;
  perguntarLaudoInteiro?: (pergunta: string) => void;
  inserirDescricao?: (mensagemId: string, destino: DestinoDescricaoIa, texto: string) => void;
  liberarInsercao?: (mensagemId: string) => void;
}

interface MensagemIaProps {
  mensagem: ChatMessage;
  acoes: AcoesMensagemIa;
  modoAplicacao: 'inserir' | 'substituir';
  loading: boolean;
  /**
   * Fase da operação em andamento, só na última mensagem. Não é um item próprio do histórico:
   * trocá-lo pela resposta manteria a quantidade de itens, e a rolagem saltaria para uma pergunta antiga.
   */
  andamento: string | null;
  evidenciasAbertas: boolean;
  onAlternarEvidencias: (mensagemId: string, aberto: boolean) => void;
}

const horario = (timestamp: number) => (
  new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
);

function TabelaResposta({ texto }: { texto: string }) {
  const tabela = extrairTabelaMarkdownIa(texto)
  if (!tabela) return null
  return (
    <div className="max-w-full overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead><tr>{tabela.cabecalho.map((celula, indice) => <th key={`${celula}-${indice}`} className="border border-border bg-background/60 px-2 py-1 font-semibold">{celula}</th>)}</tr></thead>
        <tbody>{tabela.linhas.map((linha, indice) => <tr key={`${linha.join('-')}-${indice}`}>{linha.map((celula, indiceCelula) => <td key={`${celula}-${indiceCelula}`} className="border border-border px-2 py-1 align-top">{celula}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function ConteudoMensagem({ mensagem, acoes }: { mensagem: ChatMessage; acoes: AcoesMensagemIa }) {
  const { inserirDescricao, liberarInsercao } = acoes;
  if (mensagem.role === 'assistant' && mensagem.acao === 'descrever_imagem') {
    return (
      <PropostaDescricaoFigura
        texto={mensagem.content}
        limiteExcedido={mensagem.limiteExcedido}
        onCopiar={acoes.copiar}
        onInserir={inserirDescricao && ((destino, texto) => inserirDescricao(mensagem.id, destino, texto))}
        inserida={mensagem.inseridaEm}
        onLiberar={liberarInsercao && (() => liberarInsercao(mensagem.id))}
      />
    );
  }
  if (mensagem.role === 'assistant' && extrairTabelaMarkdownIa(mensagem.content)) {
    return <TabelaResposta texto={mensagem.content} />;
  }
  return <div className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">{mensagem.content}</div>;
}

function Evidencias({ mensagem, acoes, aberto, onAlternar }: {
  mensagem: ChatMessage;
  acoes: AcoesMensagemIa;
  aberto: boolean;
  onAlternar: (mensagemId: string, aberto: boolean) => void;
}) {
  const evidencias = mensagem.evidencias ?? [];
  const desatualizadas = new Set(mensagem.evidenciasDesatualizadas);
  const { navegar } = acoes;
  return (
    <Collapsible open={aberto} onOpenChange={proximo => onAlternar(mensagem.id, proximo)} className="mt-1 w-full max-w-[90%]">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="group h-6 gap-1.5 px-1.5 text-xs font-medium text-primary [&_svg]:size-3.5">
          <BookOpenText aria-hidden="true" />
          <span>
            {evidencias.length === 1 ? 'Usou 1 evidência' : `Usou ${evidencias.length} evidências`}
            {desatualizadas.size > 0 && ` · ${desatualizadas.size} desatualizada${desatualizadas.size > 1 ? 's' : ''}`}
          </span>
          <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1 space-y-0.5 border-l-2 pl-2 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=open]:slide-in-from-top-1">
        {evidencias.map(evidencia => {
          const conteudo = (
            <span className="min-w-0 flex-1 break-words text-xs font-normal text-muted-foreground">
              <strong className="font-medium text-foreground">{evidencia.titulo}</strong>
              <span className="line-clamp-3">{evidencia.texto}</span>
              {desatualizadas.has(evidencia.id) && (
                <em className="block font-medium text-foreground">Desatualizada: o trecho mudou depois da resposta.</em>
              )}
            </span>
          );
          return navegar ? (
            <Button
              key={evidencia.id}
              type="button"
              variant="ghost"
              className="h-auto w-full items-start justify-start whitespace-normal px-1.5 py-1 text-left [&_svg]:mt-0.5 [&_svg]:size-3.5"
              onClick={() => navegar(evidencia)}
              title="Ver no laudo"
            >
              <MapPin className="text-primary" aria-hidden="true" />
              {conteudo}
              <span className="sr-only">Ver no laudo</span>
            </Button>
          ) : <div key={evidencia.id} className="flex px-1.5 py-1">{conteudo}</div>;
        })}
      </CollapsibleContent>
    </Collapsible>
  );
}

const AVISOS_ESTADO = {
  insuficiente: 'Evidências insuficientes para uma conclusão completa.',
  conflitante: 'Há informações conflitantes. Revise as evidências antes de usar.',
} as const;

/** Toda resposta sobre um contexto com figuras diz o que foi enviado e o que ficou de fora. */
function descricaoFiguras({ enviadas, fora, qualidade }: NonNullable<ChatMessage['figurasConsulta']>): string {
  const total = enviadas.length + fora.length;
  const figuras = (numeros: number[]) => `${numeros.length === 1 ? 'Figura' : 'Figuras'} ${formatarNumerosFiguras(numeros)}`;
  if (!enviadas.length) {
    return `Respondida só com texto e legendas: ${total === 1 ? 'a figura não foi enviada' : `as ${total} figuras não foram enviadas`}.`;
  }
  const envio = `Enviadas ${enviadas.length} de ${total} figuras${qualidade ? ` (${ROTULOS_QUALIDADE_IMAGEM_IA[qualidade]})` : ''}.`;
  return fora.length ? `${envio} Ficaram de fora: ${figuras(fora)}.` : envio;
}

export const MensagemIa = memo(function MensagemIa({
  mensagem,
  acoes,
  modoAplicacao,
  loading,
  andamento,
  evidenciasAbertas,
  onAlternarEvidencias,
}: MensagemIaProps) {
  const assistente = mensagem.role === 'assistant';
  const aplicacao = mensagem.aplicacao || modoAplicacao;
  const { reenviar, perguntarLaudoInteiro, liberarInsercao } = acoes;
  const pergunta = mensagem.perguntaConsulta;
  const estado = mensagem.estadoConsulta;
  const aviso = assistente && (estado === 'insuficiente' || estado === 'conflitante') ? AVISOS_ESTADO[estado] : null;

  return (
    <MessageScrollerItem
      messageId={mensagem.id}
      scrollAnchor={!assistente}
      className={`flex flex-col motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300 ${assistente ? 'items-start' : 'items-end'}`}
    >
      {mensagem.contexto && (!assistente || mensagem.contextoIndisponivel) && (
        <span className="mb-1 max-w-[90%] break-words text-[10px] font-medium text-muted-foreground">
          Contexto: <span className="uppercase">{mensagem.contexto.rotulo}</span>
          {mensagem.contextoIndisponivel && ' (contexto não está mais disponível)'}
        </span>
      )}
      <div
        className={`${assistente && mensagem.acao === 'descrever_imagem' ? 'w-full' : 'max-w-[90%]'} rounded-xl px-4 py-3 text-sm ${
          assistente ? 'bg-muted text-foreground rounded-bl-sm' : 'bg-primary text-primary-foreground rounded-br-sm'
        }`}
      >
        <ConteudoMensagem mensagem={mensagem} acoes={acoes} />
        {!assistente && mensagem.miniaturaDataUri && (
          <img
            src={mensagem.miniaturaDataUri}
            alt="Miniatura da imagem enviada para descrição"
            className="mt-3 max-h-48 w-full rounded-lg border border-primary-foreground/30 bg-black/10 object-contain"
          />
        )}
        {assistente && mensagem.recomendacao && (
          <p className="mt-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
            {mensagem.recomendacao}
          </p>
        )}
      </div>
      {assistente && mensagem.figurasConsulta && (
        <p className="mt-1 max-w-[90%] break-words px-1.5 text-xs text-muted-foreground">
          {descricaoFiguras(mensagem.figurasConsulta)}
        </p>
      )}
      {aviso && (
        <p className="mt-1 flex max-w-[90%] items-start gap-1.5 px-1.5 text-xs text-muted-foreground">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          {aviso}
        </p>
      )}
      {assistente && mensagem.evidencias && mensagem.evidencias.length > 0 && (
        <Evidencias mensagem={mensagem} acoes={acoes} aberto={evidenciasAbertas} onAlternar={onAlternarEvidencias} />
      )}
      {assistente && estado === 'insuficiente'
        && mensagem.contexto?.chave !== 'documento' && pergunta && perguntarLaudoInteiro && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1 h-7 rounded-full text-xs"
            onClick={() => perguntarLaudoInteiro(pergunta)}
            disabled={loading}
          >
            Perguntar ao laudo inteiro
          </Button>
        )}
      {/* mousedown preservado: o clique, mesmo no botão já desativado, não tira o cursor do editor nem seleciona texto. */}
      <div
        className="mt-1 flex max-w-full select-none flex-wrap items-center gap-x-2 gap-y-0.5"
        onMouseDown={evento => evento.preventDefault()}
      >
        {mensagem.acao && mensagem.acao !== 'inserir' && (
          <Badge variant="outline" className="h-4 px-1 text-[9px] font-normal">
            {rotulosAcaoIa[mensagem.acao]}
          </Badge>
        )}
        <span className="text-[10px] text-muted-foreground">
          {horario(mensagem.timestamp)}
        </span>
        {assistente && mensagem.modeloConsulta && (
          <span className="min-w-0 truncate text-[10px] text-muted-foreground" title={mensagem.modeloConsulta}>
            {nomeModeloIa(mensagem.modeloConsulta)}
          </span>
        )}
        {!assistente && mensagem.permiteReenvio && reenviar && (
          <Button
            variant="ghost"
            size="sm"
            className="h-5 px-1.5 text-[10px]"
            onClick={() => reenviar(mensagem.id)}
            disabled={loading}
            title="Reenviar esta solicitação"
          >
            {mensagem.acao ? 'Reenviar' : 'Tentar novamente'}
          </Button>
        )}
        {!assistente && mensagem.permiteReenvio && reenviar && mensagem.figurasIlegiveis?.length ? (
          <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px]" onClick={() => reenviar(mensagem.id, true)} disabled={loading}>
            Enviar sem {mensagem.figurasIlegiveis.length === 1 ? 'a Figura' : 'as Figuras'} {formatarNumerosFiguras(mensagem.figurasIlegiveis)}
          </Button>
        ) : null}
        {assistente && mensagem.acao !== 'descrever_imagem' && estado !== 'conversa' && (
          <Button
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground [&_svg]:size-3.5"
            onClick={() => acoes.copiar(mensagem.content)}
            title="Copiar resposta"
            aria-label="Copiar resposta"
          >
            <Copy />
          </Button>
        )}
        {assistente && mensagem.acao !== 'descrever_imagem' && mensagem.permiteAplicacao !== false && (
          aplicacao === 'substituir' ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[10px] [&_svg]:size-3.5"
              onClick={() => acoes.aplicar(mensagem)}
              title="Revisar antes de substituir a seleção"
            >
              <Check />
              Revisar substituição
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[10px] [&_svg]:size-3.5"
              onClick={() => acoes.aplicar(mensagem)}
              disabled={Boolean(mensagem.inseridaEm)}
              title="Inserir resposta na posição atual do cursor"
            >
              {mensagem.inseridaEm ? <><Check />Inserida no laudo</> : <><TextCursorInput />Inserir no cursor</>}
            </Button>
          )
        )}
      </div>
      {assistente && mensagem.acao !== 'descrever_imagem' && mensagem.inseridaEm && liberarInsercao && (
        <AvisoInsercaoIa onLiberar={() => liberarInsercao(mensagem.id)} />
      )}
      {andamento && <MensagemEmAndamento fase={andamento} />}
    </MessageScrollerItem>
  );
});
