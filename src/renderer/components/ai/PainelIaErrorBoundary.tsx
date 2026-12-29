import { FalhaArea } from '@/components/ui/falha-area';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface PainelIaErrorBoundaryProps {
  children: ReactNode;
}

interface PainelIaErrorBoundaryState {
  erro: Error | null;
}

export class PainelIaErrorBoundary extends Component<PainelIaErrorBoundaryProps, PainelIaErrorBoundaryState> {
  state: PainelIaErrorBoundaryState = { erro: null };

  static getDerivedStateFromError(erro: Error): PainelIaErrorBoundaryState {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo): void {
    console.error('[painel-ia] Falha isolada no painel', { mensagem: erro.message, componente: info.componentStack });
  }

  render(): ReactNode {
    if (!this.state.erro) return this.props.children;
    return (
      <FalhaArea
        className="h-full min-h-48"
        titulo="O painel de IA encontrou um problema"
        acao={<Button type="button" variant="outline" onClick={() => this.setState({ erro: null })}>Tentar novamente</Button>}
      >
        O editor e o conteúdo do laudo continuam disponíveis.
      </FalhaArea>
    );
  }
}
