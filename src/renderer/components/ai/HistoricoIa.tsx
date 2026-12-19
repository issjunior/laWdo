import { memo, useCallback, useState } from 'react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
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
      <MessageScroller className="min-h-0 flex-1">
        <MessageScrollerViewport
          data-diagnostico-id="painel-ia.mensagens"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          aria-label="Conversa com o assistente"
        >
          <MessageScrollerContent>
            {mensagens.length === 0 && !loading && (
              <MessageScrollerItem className="space-y-2 py-4 text-center text-sm text-muted-foreground">
                <p>Faça uma pergunta sobre o laudo.</p>
                <p className="text-xs">Para reescrever, selecione um trecho no texto. A IA usa somente a seleção.</p>
                {semFigura && <p className="text-xs">Para descrever uma imagem, clique nela no laudo.</p>}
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
