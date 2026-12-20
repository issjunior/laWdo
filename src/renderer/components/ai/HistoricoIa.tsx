import { memo, useCallback, useState } from 'react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { MarcaDagua } from '@/components/ui/marca-dagua';
import { MensagemIa, type AcoesMensagemIa } from './MensagemIa';
import type { ChatMessage } from './tipos-conversa';

interface HistoricoIaProps {
  mensagens: ChatMessage[];
  acoes: AcoesMensagemIa;
  modoAplicacao: 'inserir' | 'substituir';
  loading: boolean;
  semFigura: boolean;
  /** Fase da operação em andamento; `null` quando não há ou quando o progresso por lotes a mostra. */
  andamento: string | null;
}

/** Única região rolável do painel. A posição de leitura é mantida quando chegam respostas. */
export const HistoricoIa = memo(function HistoricoIa({ mensagens, acoes, modoAplicacao, loading, semFigura, andamento }: HistoricoIaProps) {
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set());
  const alternarEvidencias = useCallback((mensagemId: string, aberto: boolean) => {
    setAbertas(atuais => {
      const proximas = new Set(atuais);
      if (aberto) proximas.add(mensagemId);
      else proximas.delete(mensagemId);
      return proximas;
    });
  }, []);

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <MessageScroller className="isolate min-h-0 flex-1">
        <MarcaDagua className="w-[min(20rem,70%)]" />
        <MessageScrollerViewport
          data-diagnostico-id="painel-ia.mensagens"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          aria-label="Conversa com o assistente"
        >
          <MessageScrollerContent>
            {mensagens.length === 0 && !loading && (
              <MessageScrollerItem className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                <h3 className="text-sm font-semibold text-foreground">Instruções</h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Faça uma pergunta sobre o laudo.</li>
                  <li>Para reescrever, selecione o trecho: a IA usa só a seleção.</li>
                  {semFigura && <li>Para descrever uma imagem, clique nela no laudo.</li>}
                </ul>
              </MessageScrollerItem>
            )}
            {mensagens.map((mensagem, indice) => (
              <MensagemIa
                key={mensagem.id}
                mensagem={mensagem}
                acoes={acoes}
                modoAplicacao={modoAplicacao}
                loading={loading}
                andamento={indice === mensagens.length - 1 ? andamento : null}
                evidenciasAbertas={abertas.has(mensagem.id)}
                onAlternarEvidencias={alternarEvidencias}
              />
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
});
