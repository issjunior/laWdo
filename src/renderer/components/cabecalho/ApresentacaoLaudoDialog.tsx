import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useConfirmacaoConteudo } from '@/components/editor/ConfirmacaoConteudo';
import type { CategoriaItem, PlaceholderItem } from '@/components/editor/PlaceholderContextMenu';
import { useRegistrarAlteracoesPendentes } from '@/contexts/AlteracoesPendentesContext';
import { carregarApresentacaoPadrao } from '@/lib/apresentacao-laudo';
import { converterPlaceholdersTextuais, removerFormatacaoPlaceholders } from '@/lib/utils';
import {
  FECHAMENTO_DESATIVADO, lerApresentacaoLaudo,
  type CabecalhoLaudo, type FechamentoLaudo, type ParteApresentacaoLaudo,
} from '@shared/configuracoes/apresentacao-laudo';
import { AbasApresentacao } from './AbasApresentacao';
import type { OrigemAlteracao } from './EditorApresentacao';
import { criarRascunhoFechamento, prepararFechamentoParaSalvar, type RascunhoFechamento } from './rascunho-fechamento';

const esquemaApresentacaoSalva = z.object({ id: z.string(), apresentacao_json: z.string(), updated_at: z.string() });
type ApresentacaoSalva = z.infer<typeof esquemaApresentacaoSalva>;

interface Props {
  laudoId: string;
  abaInicial: ParteApresentacaoLaudo;
  apresentacaoJson: string | null | undefined;
  categorias: CategoriaItem[];
  placeholders: PlaceholderItem[];
  placeholderChaves: string[];
  onSalvo: (salvo: ApresentacaoSalva) => void;
  onFechar: () => void;
}

const CABECALHO_VAZIO: CabecalhoLaudo = { primeiraPaginaHabilitada: false, todasPaginasHabilitadas: false, primeiraPagina: '', todasPaginas: '' };
const SEM_ALTERACOES: Record<ParteApresentacaoLaudo, boolean> = { cabecalho: false, fechamento: false };
const mensagemErro = (erro: unknown) => erro instanceof Error ? erro.message : 'Erro inesperado';

const prepararCabecalho = (cabecalho: CabecalhoLaudo, chaves: string[]): CabecalhoLaudo => ({
  ...cabecalho,
  primeiraPagina: converterPlaceholdersTextuais(cabecalho.primeiraPagina, chaves),
  todasPaginas: converterPlaceholdersTextuais(cabecalho.todasPaginas, chaves),
});

/** Edita o cabeçalho e o fechamento de um único laudo. */
export function ApresentacaoLaudoDialog({
  laudoId, abaInicial, apresentacaoJson, categorias, placeholders, placeholderChaves, onSalvo, onFechar,
}: Props) {
  const chaves = useMemo(() => [...new Set([...placeholderChaves, 'pagina', 'totalPaginas'])], [placeholderChaves]);
  const [aba, setAba] = useState(abaInicial);
  const [cabecalho, setCabecalho] = useState(CABECALHO_VAZIO);
  const [fechamento, setFechamento] = useState<RascunhoFechamento>(() => criarRascunhoFechamento(FECHAMENTO_DESATIVADO, []));
  const [carregando, setCarregando] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [alteracoes, setAlteracoes] = useState(SEM_ALTERACOES);
  const alteracoesRef = useRef(SEM_ALTERACOES);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const erroRef = useRef<string | null>(null);
  const { confirmar, dialogo } = useConfirmacaoConteudo();
  const origemInicial = useRef({ apresentacaoJson, chaves });
  const alterado = alteracoes.cabecalho || alteracoes.fechamento;

  // A saída do app consulta a pendência logo após salvar, antes de a tela ser redesenhada.
  const definirAlteracoes = (novas: Record<ParteApresentacaoLaudo, boolean>) => {
    alteracoesRef.current = novas;
    setAlteracoes(novas);
  };
  const marcarAlterada = (parte: ParteApresentacaoLaudo, origem?: OrigemAlteracao) => {
    if (origem !== 'normalizacao-inicial' && !alteracoesRef.current[parte]) definirAlteracoes({ ...alteracoesRef.current, [parte]: true });
  };

  const definirErro = (mensagem: string | null) => {
    erroRef.current = mensagem;
    setErro(mensagem);
  };

  useEffect(() => {
    let cancelado = false;
    void (async () => {
      try {
        const { apresentacaoJson: json, chaves: chavesIniciais } = origemInicial.current;
        const apresentacao = json ? lerApresentacaoLaudo(json) : await carregarApresentacaoPadrao();
        if (cancelado) return;
        setCabecalho(prepararCabecalho(apresentacao.cabecalho, chavesIniciais));
        setFechamento(criarRascunhoFechamento(apresentacao.fechamento, chavesIniciais));
        setCarregado(true);
      } catch {
        if (!cancelado) definirErro('Não foi possível ler o cabeçalho e o fechamento deste laudo. Feche e abra o laudo novamente.');
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();
    return () => { cancelado = true; };
  }, []);

  // Traz da configuração geral o texto, a formatação, o espaçamento e as opções de inserir.
  const restaurarPadrao = async (partes: ParteApresentacaoLaudo[]) => {
    definirErro(null);
    try {
      const padrao = await carregarApresentacaoPadrao();
      if (partes.includes('cabecalho')) setCabecalho(prepararCabecalho(padrao.cabecalho, chaves));
      if (partes.includes('fechamento')) setFechamento(criarRascunhoFechamento(padrao.fechamento, chaves));
      partes.forEach(parte => marcarAlterada(parte));
      toast.info('Padrão restaurado. Clique em Salvar para aplicar a este laudo.');
    } catch (falha: unknown) {
      definirErro(mensagemErro(falha));
    }
  };

  const salvar = async (): Promise<boolean> => {
    const partes = alteracoesRef.current;
    definirErro(null);
    let fechamentoValido: FechamentoLaudo | undefined;
    try {
      if (partes.fechamento) fechamentoValido = prepararFechamentoParaSalvar(fechamento);
    } catch (falha: unknown) {
      setAba('fechamento');
      definirErro(mensagemErro(falha));
      return false;
    }
    setSalvando(true);
    try {
      const resposta = await window.ipcAPI.laudo.atualizarApresentacao(laudoId, {
        ...(partes.cabecalho && {
          cabecalho: {
            ...cabecalho,
            primeiraPagina: removerFormatacaoPlaceholders(cabecalho.primeiraPagina),
            todasPaginas: removerFormatacaoPlaceholders(cabecalho.todasPaginas),
          },
        }),
        ...(fechamentoValido && { fechamento: fechamentoValido }),
      });
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar o cabeçalho e o fechamento.');
      const salvo = esquemaApresentacaoSalva.safeParse(resposta.data);
      if (!salvo.success) throw new Error('As alterações foram salvas, mas a resposta é inválida. Reabra o laudo.');
      onSalvo(salvo.data);
      definirAlteracoes(SEM_ALTERACOES);
      toast.success('Alterações salvas somente neste laudo.');
      return true;
    } catch (falha: unknown) {
      definirErro(mensagemErro(falha));
      return false;
    } finally {
      setSalvando(false);
    }
  };

  useRegistrarAlteracoesPendentes('apresentacao-laudo', {
    pendente: alterado,
    salvando,
    verificar: () => alteracoesRef.current.cabecalho || alteracoesRef.current.fechamento,
    salvar,
    erro: () => erroRef.current,
  });

  const fechar = async () => {
    if (salvando) return;
    if (alterado && !await confirmar('As alterações do cabeçalho e do fechamento não foram salvas. Deseja descartá-las?')) return;
    onFechar();
  };

  return (
    // Não modal: um diálogo modal bloquearia os menus do editor, que abrem fora dele.
    <Dialog open modal={false} onOpenChange={aberto => { if (!aberto) void fechar(); }}>
      {createPortal(<div className="fixed inset-0 z-50 bg-black/80" aria-hidden="true" />, document.body)}
      <DialogContent
        // Centralizado sem translate: com ele, a tela cheia do editor ficaria presa ao diálogo.
        className="inset-0 m-auto flex h-[92vh] max-w-5xl translate-none flex-col"
        onInteractOutside={evento => evento.preventDefault()}
        onEscapeKeyDown={evento => {
          if (document.querySelector('.tox-menu, .tox-dialog, .tox-pop, [role="menu"], [role="alertdialog"]')) evento.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Cabeçalho e fechamento deste laudo</DialogTitle>
          <DialogDescription>As alterações valem somente para este laudo. A configuração dos novos laudos não muda.</DialogDescription>
        </DialogHeader>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <AbasApresentacao
          abasFixas
          prefixo="laudo-"
          aba={aba}
          aoTrocarAba={setAba}
          carregando={carregando}
          carregado={carregado}
          salvando={salvando}
          categorias={categorias}
          placeholders={placeholders}
          chaves={chaves}
          cabecalho={cabecalho}
          aoAlterarCabecalho={(alterar, origem) => { setCabecalho(alterar); marcarAlterada('cabecalho', origem); }}
          fechamento={fechamento}
          aoAlterarFechamento={(alterar, origem) => { setFechamento(alterar); marcarAlterada('fechamento', origem); }}
          rotuloInserirFechamento="Inserir fechamento neste laudo"
          avisoFechamentoDesativado="Desativado — não será incluído neste laudo"
          descricaoFechamento="Inserido uma única vez, após todo o conteúdo do laudo. A indicação de assinatura digital é apenas visual."
        />
        <DialogFooter className="gap-2 sm:justify-between sm:space-x-0">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" disabled={!carregado || salvando} title="Volta ao que está gravado em Cabeçalho e fechamento">
                <RotateCcw className="mr-2 size-4" />Restaurar padrão<ChevronDown className="ml-2 size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              <DropdownMenuItem onSelect={() => { void restaurarPadrao([aba]); }}>
                {aba === 'cabecalho' ? 'Somente o cabeçalho' : 'Somente o fechamento'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { void restaurarPadrao(['cabecalho', 'fechamento']); }}>Cabeçalho e fechamento</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={salvando} onClick={() => { void fechar(); }}>Cancelar</Button>
            <Button type="button" disabled={!carregado || salvando || !alterado} onClick={() => { void salvar().then(salvo => { if (salvo) onFechar(); }); }}>
              <Save className="mr-2 size-4" />{salvando ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
      {dialogo}
    </Dialog>
  );
}
