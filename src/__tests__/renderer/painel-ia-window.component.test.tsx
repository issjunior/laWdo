import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_ANDAMENTO_MS } from '@/components/ui/alerta-andamento';
import PainelIaWindow from '@/pages/PainelIaWindow';
import type { EstadoPainelIa } from '@shared/types/ia.types';

const painelPronto = vi.fn();
const painelEnviarComando = vi.fn();
const painelReencaixar = vi.fn();
const copiarResposta = vi.fn().mockResolvedValue({ success: true });
let receberEstado: ((estado: unknown) => void) | undefined;

function renderizarJanela(rota = '/painel-ia?sessionId=sessao-teste') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/painel-ia" element={<PainelIaWindow />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PainelIaWindow', () => {
  beforeEach(() => {
    receberEstado = undefined;
    Object.assign(window.ipcAPI, {
      configuracao: {
        obter: vi.fn().mockResolvedValue({ success: true, data: 'gemini' }),
      },
      ia: {
        painelPronto,
        painelEnviarComando,
        painelReencaixar,
        copiarResposta,
        onPainelEstado: vi.fn((callback: (estado: unknown) => void) => {
          receberEstado = callback;
          return vi.fn();
        }),
      },
    });
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('oferece saída quando a sessão é inválida', () => {
    const fechar = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    renderizarJanela('/painel-ia');
    expect(screen.getByRole('alert')).toHaveTextContent('Sessão do painel inválida');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar janela' }));
    expect(fechar).toHaveBeenCalledTimes(1);
    fechar.mockRestore();
  });

  it('refaz a conexão quando o editor não responde', () => {
    vi.useFakeTimers();
    try {
      painelPronto.mockClear();
      renderizarJanela();
      act(() => { vi.advanceTimersByTime(LIMITE_ANDAMENTO_MS); });
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
      expect(painelPronto).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('status')).toHaveTextContent('Conectando ao editor...');
    } finally { vi.useRealTimers(); painelPronto.mockClear(); }
  });

  it('apresenta o histórico sincronizado e encaminha comandos ao editor proprietário', () => {
    renderizarJanela();
    expect(painelPronto).toHaveBeenCalledTimes(1);

    const estado: EstadoPainelIa = {
      revisao: 1,
      titulo: 'Documento completo',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
      selecao: { palavras: 3, impedimento: null },
          modoAplicacao: 'substituir',
          progresso: null,
          planoPendente: null,
          retomada: null,
      mensagens: [],
      escopos: [{ id: -1, titulo: 'Documento completo' }],
    };
    act(() => receberEstado?.({ tipo: 'snapshot', estado }));

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Reescrever seleção' }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ortografia' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'executar_acao', acao: 'ortografia' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Pergunta ao assistente IA' }), {
      target: { value: 'Torne o texto objetivo.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({
      tipo: 'enviar_pedido_livre',
      mensagem: 'Torne o texto objetivo.',
    });

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 2,
      alteracoes: {
        mensagens: [{
          id: 'mensagem-1',
          role: 'assistant',
          content: 'Texto revisado.',
          timestamp: Date.now(),
          acao: 'clareza',
          aplicacao: 'substituir',
          permiteAplicacao: true,
        }],
      },
    }));
    expect(screen.getByText('Texto revisado.')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Copiar resposta'));
    expect(copiarResposta).toHaveBeenCalledWith('Texto revisado.');
    fireEvent.click(screen.getByRole('button', { name: 'Revisar substituição' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'aplicar_resposta', mensagemId: 'mensagem-1' });

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 3,
      alteracoes: {
        mensagens: [{
          id: 'mensagem-1',
          role: 'assistant',
          content: 'Texto revisado.',
          timestamp: 1,
          evidencias: [{ id: 'secao-0:1', tipo: 'tabela', ordem: 0, secaoId: 'secao-0', secaoTitulo: 'Armas', titulo: 'Tabela de armas', texto: 'Arma A', ancora: 'tabela-armas' }],
        }],
      },
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Usou 1 evidência' }));
    fireEvent.click(screen.getByRole('button', { name: /Ver no laudo/ }));
    expect(painelEnviarComando).toHaveBeenCalledWith({
      tipo: 'navegar_evidencia',
      evidencia: expect.objectContaining({ id: 'secao-0:1' }),
    });

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 4,
      alteracoes: { rotuloFigura: 'Figura 3' },
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Descrever' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'descrever_imagem' });

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 5,
      alteracoes: { carregando: true },
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'cancelar_operacao' });

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 6,
      alteracoes: {
        carregando: false,
        retomada: { retomadaId: 'retomada-1', planoId: 'plano-1', lotesConcluidos: 1, totalLotes: 2 },
      },
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar do lote 2 de 2' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'retomar_operacao' });

    fireEvent.click(screen.getByRole('button', { name: /reencaixar/i }));
    expect(painelReencaixar).toHaveBeenCalledTimes(1);
  });

  it('ignora revisões antigas e solicita ressincronização ao detectar uma lacuna', () => {
    renderizarJanela();
    const estado: EstadoPainelIa = {
      revisao: 1,
      titulo: 'Seção inicial',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
          modoAplicacao: 'substituir',
          progresso: null,
          planoPendente: null,
          retomada: null,
      mensagens: [],
      escopos: [],
    };

    act(() => receberEstado?.({ tipo: 'snapshot', estado }));
    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 3,
      alteracoes: { titulo: 'Estado com lacuna' },
    }));
    expect(document.body).not.toHaveTextContent('Estado com lacuna');
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'solicitar_ressincronizacao' });

    act(() => receberEstado?.({
      tipo: 'snapshot',
      estado: { ...estado, revisao: 4, titulo: 'Estado ressincronizado' },
    }));
    expect(document.body).toHaveTextContent('Estado ressincronizado');

    act(() => receberEstado?.({
      tipo: 'delta',
      revisao: 2,
      alteracoes: { titulo: 'Estado atrasado' },
    }));
    expect(document.body).not.toHaveTextContent('Estado atrasado');
  });

  it('mostra a falha ao salvar a conversa e pede a nova tentativa ao editor proprietário', () => {
    renderizarJanela();
    const estado: EstadoPainelIa = {
      revisao: 1,
      titulo: 'Documento completo',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
      modoAplicacao: 'inserir',
      progresso: null,
      planoPendente: null,
      retomada: null,
      mensagens: [],
      escopos: [],
    };
    act(() => receberEstado?.({ tipo: 'snapshot', estado }));

    act(() => receberEstado?.({ tipo: 'delta', revisao: 2, alteracoes: { falhaConversa: 'Não foi possível salvar a conversa neste computador.' } }));
    expect(screen.getByText('Não foi possível salvar a conversa neste computador.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(painelEnviarComando).toHaveBeenCalledWith({ tipo: 'repetir_conversa' });

    act(() => receberEstado?.({ tipo: 'delta', revisao: 3, alteracoes: { falhaConversa: null } }));
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('lista os modelos do catálogo do provedor selecionado', () => {
    renderizarJanela();
    const estado: EstadoPainelIa = {
      revisao: 1,
      titulo: 'Documento completo',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
      modoAplicacao: 'inserir',
      progresso: null,
      planoPendente: null,
      retomada: null,
      mensagens: [],
      escopos: [],
      provedoresIa: ['gemini'],
      modeloSelecionado: 'gemini-2.5-flash',
    };

    act(() => receberEstado?.({ tipo: 'snapshot', estado }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Modelo da IA para esta sessão' }));
    expect(screen.getByRole('option', { name: /Gemini 3.8\/Flash/ })).not.toHaveAttribute('data-disabled', 'true');
  });
});
