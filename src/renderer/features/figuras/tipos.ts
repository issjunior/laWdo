export type { ImagemLaudoPainel as ImagemLaudo } from '@shared/figura/painel';

/** Ação da figura que depende dos diálogos e avisos do painel de ilustrações. */
export interface PedidoFiguraPainel {
  acao: 'substituir' | 'editar' | 'legenda';
  imagemId: string;
  ocorrenciaId?: string;
}
