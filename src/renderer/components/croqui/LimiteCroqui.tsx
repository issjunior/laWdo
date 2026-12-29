import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FalhaArea } from '@/components/ui/falha-area';

interface Props {
  children: ReactNode;
  titulo: string;
  descricao: string;
  /** Saídas oferecidas; `tentar` monta o conteúdo outra vez. */
  acoes: (tentar: () => void) => ReactNode;
  className?: string;
}

/**
 * Leva para fora da folha uma falha ocorrida dentro dela. O Konva mantém uma árvore React própria:
 * sem isto, o erro não chega ao `LimiteCroqui` e a folha fica em branco, sem aviso.
 */
export class LimiteCena extends Component<{ children: ReactNode; onFalha: (erro: Error) => void }, { falhou: boolean }> {
  state = { falhou: false };

  static getDerivedStateFromError(): { falhou: boolean } {
    return { falhou: true };
  }

  componentDidCatch(erro: Error): void {
    this.props.onFalha(erro);
  }

  render(): ReactNode {
    return this.state.falhou ? null : this.props.children;
  }
}

/** Contém uma falha de desenho no croqui, para ela não derrubar a tela e o laudo aberto. */
export class LimiteCroqui extends Component<Props, { falhou: boolean }> {
  state = { falhou: false };

  static getDerivedStateFromError(): { falhou: boolean } {
    return { falhou: true };
  }

  componentDidCatch(erro: Error, info: ErrorInfo): void {
    console.error('[croqui] Falha isolada', { mensagem: erro.message, componente: info.componentStack });
  }

  render(): ReactNode {
    if (!this.state.falhou) return this.props.children;
    return (
      <FalhaArea className={this.props.className ?? 'h-full min-h-48'} titulo={this.props.titulo}
        acao={<div className="flex flex-wrap justify-center gap-2">{this.props.acoes(() => this.setState({ falhou: false }))}</div>}>
        {this.props.descricao}
      </FalhaArea>
    );
  }
}
