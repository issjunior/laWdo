import { navegacaoAplicacaoPermitida } from './navegacao.js';

export interface RegraMicrofone {
  enderecoAplicacao: string;
  janelaAutenticada: (conteudoId: number) => boolean;
}

export interface PedidoPermissao {
  permissao: string;
  conteudoId: number | null;
  midias: readonly string[];
  quadroPrincipal: boolean;
  /** URL do quadro; a origem de `file://` não traz o caminho. */
  endereco: string | undefined;
}

/** Única permissão liberada: captura só de áudio pelo próprio app, com sessão autenticada. */
export function permitirMicrofone(pedido: PedidoPermissao, regra?: RegraMicrofone): boolean {
  return Boolean(regra)
    && pedido.permissao === 'media'
    && pedido.midias.length > 0
    && pedido.midias.every(midia => midia === 'audio')
    && pedido.quadroPrincipal
    && pedido.endereco !== undefined
    && navegacaoAplicacaoPermitida(pedido.endereco, regra!.enderecoAplicacao)
    && pedido.conteudoId !== null
    && regra!.janelaAutenticada(pedido.conteudoId);
}
