import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Copy, CopyPlus, ImagePlus, LibraryBig, Plus, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FalhaArea } from '@/components/ui/falha-area';
import { Input } from '@/components/ui/input';
import { useRegistrarAlteracoesPendentes } from '@/contexts/AlteracoesPendentesContext';
import { cn } from '@/lib/utils';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { CroquiLaudoResumo, DocumentoCroqui, FiguraCroquiLaudo, RespostaCroquiLaudo } from '@shared/types/croqui.types';
import { EditorCroqui, type ControleEditorCroqui } from './EditorCroqui';
import { LimiteCroqui } from './LimiteCroqui';
import { ModelosCroquiDialog, type CroquiNomeado } from './ModelosCroquiDialog';
import { criarDocumento } from './objetos';
import { PerguntaFundo } from './PerguntaFundo';

/** Atraso entre a última alteração e a gravação automática do rascunho. */
const ESPERA_RASCUNHO_MS = 1500;

/** Figura do croqui que está no texto do laudo. */
export interface SituacaoFigura {
  revisao: number;
  /** Recebeu anotações depois de inserida; atualizar as substitui. */
  anotada: boolean;
}

export interface PedidoFigura {
  bytes: Uint8Array;
  nome: string;
  figuras: FiguraCroquiLaudo[];
  /** Registra a imagem como revisão do croqui antes de ela entrar no texto. */
  vincular: (imagemId: string) => Promise<boolean>;
}

export type ResultadoFigura = { ok: true; atualizou: boolean } | { ok: false; motivo: string };

interface Props {
  laudoId: string;
  onFechar: () => void;
  situarFigura: (figuras: FiguraCroquiLaudo[]) => SituacaoFigura | null;
  aplicarFigura: (pedido: PedidoFigura) => Promise<ResultadoFigura>;
}

type EstadoRascunho = 'salvo' | 'pendente' | 'salvando' | 'falha';

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : 'Erro inesperado');

async function exigir<T>(chamada: Promise<RespostaCroquiLaudo<T>>, alternativa: string): Promise<T> {
  const resposta = await chamada;
  if (!resposta.success || resposta.data === undefined) throw new Error(resposta.error || alternativa);
  return resposta.data;
}

export function CroquiLaudoDialog({ laudoId, onFechar, situarFigura, aplicarFigura }: Props) {
  const [croquis, setCroquis] = useState<CroquiLaudoResumo[] | null>(null);
  const [falhaLista, setFalhaLista] = useState<string | null>(null);
  /** Croqui que não pôde ser aberto quando nenhum outro está em edição. */
  const [falhaAbertura, setFalhaAbertura] = useState<{ croqui: CroquiLaudoResumo; erro: string } | null>(null);
  const [aberto, setAberto] = useState<{ chave: number; id: string; documento: DocumentoCroqui } | null>(null);
  const [nome, setNome] = useState('');
  const [estado, setEstado] = useState<EstadoRascunho>('salvo');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [exclusao, setExclusao] = useState<CroquiLaudoResumo | null>(null);
  const [confirmarAnotadas, setConfirmarAnotadas] = useState(false);
  const [perguntarFundo, setPerguntarFundo] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [modelos, setModelos] = useState<{ atual?: CroquiNomeado } | null>(null);

  const editorRef = useRef<ControleEditorCroqui>(null);
  const ativoRef = useRef<{ id: string; revisao: number } | null>(null);
  const documentoRef = useRef<DocumentoCroqui | null>(null);
  const nomeRef = useRef('');
  const gravadoRef = useRef<{ documento: DocumentoCroqui | null; nome: string }>({ documento: null, nome: '' });
  const filaRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const esperaRef = useRef<number>(undefined);
  const erroRef = useRef<string | null>(null);
  const chaveRef = useRef(0);
  const ocupadoRef = useRef(false);

  const registrarErro = (texto: string | null) => {
    erroRef.current = texto;
    setErro(texto);
  };
  const atualizarResumo = (resumo: CroquiLaudoResumo) => setCroquis(atual => (atual ?? []).map(item => item.id === resumo.id ? resumo : item));

  const sujo = () => Boolean(ativoRef.current) && (documentoRef.current !== gravadoRef.current.documento
    || (nomeRef.current.trim() || gravadoRef.current.nome) !== gravadoRef.current.nome);

  /** Grava o rascunho em fila, para que uma gravação nunca ultrapasse a anterior. */
  const salvarRascunho = useCallback((): Promise<boolean> => {
    window.clearTimeout(esperaRef.current);
    const fila = filaRef.current.then(async () => {
      const ativo = ativoRef.current;
      const documento = documentoRef.current;
      if (!ativo || !documento) return true;
      const titulo = nomeRef.current.trim() || gravadoRef.current.nome;
      if (documento === gravadoRef.current.documento && titulo === gravadoRef.current.nome) {
        setEstado('salvo');
        return true;
      }
      setEstado('salvando');
      try {
        const resumo = await exigir(window.ipcAPI.croquiLaudo.salvar(laudoId, ativo.id, ativo.revisao, titulo, documento), 'Não foi possível salvar o rascunho.');
        ativo.revisao = resumo.revisao;
        gravadoRef.current = { documento, nome: titulo };
        atualizarResumo(resumo);
        registrarErro(null);
        setEstado(documentoRef.current === documento ? 'salvo' : 'pendente');
        editorRef.current?.marcarPonto();
        return true;
      } catch (falha: unknown) {
        registrarErro(mensagem(falha));
        setEstado('falha');
        return false;
      }
    });
    filaRef.current = fila;
    return fila;
  }, [laudoId]);

  const agendar = () => {
    setEstado('pendente');
    window.clearTimeout(esperaRef.current);
    esperaRef.current = window.setTimeout(() => { void salvarRascunho(); }, ESPERA_RASCUNHO_MS);
  };

  const fecharCroqui = () => {
    window.clearTimeout(esperaRef.current);
    ativoRef.current = null;
    documentoRef.current = null;
    setAberto(null);
    setEstado('salvo');
    registrarErro(null);
  };

  /** Troca o croqui em edição; quem chama já garantiu que o anterior foi gravado. */
  const carregar = async (id: string) => {
    const croqui = await exigir(window.ipcAPI.croquiLaudo.obter(laudoId, id), 'Não foi possível abrir o croqui.');
    const leitura = interpretarCroqui(croqui.documento);
    if (!leitura.ok) throw new Error(leitura.erro);
    ativoRef.current = { id, revisao: croqui.revisao };
    documentoRef.current = leitura.documento;
    nomeRef.current = croqui.nome;
    gravadoRef.current = { documento: leitura.documento, nome: croqui.nome };
    chaveRef.current += 1;
    setNome(croqui.nome);
    setAberto({ chave: chaveRef.current, id, documento: leitura.documento });
    setFalhaAbertura(null);
    setEstado('salvo');
    registrarErro(null);
  };

  const abrir = async (croqui: CroquiLaudoResumo) => {
    try {
      await carregar(croqui.id);
    } catch (falha: unknown) {
      if (!ativoRef.current) setFalhaAbertura({ croqui, erro: mensagem(falha) });
      throw falha;
    }
  };

  const listar = async () => {
    try {
      const lista = await exigir(window.ipcAPI.croquiLaudo.listar(laudoId), 'Não foi possível listar os croquis.');
      setCroquis(lista);
      setFalhaLista(null);
      return lista;
    } catch (falha: unknown) {
      setFalhaLista(mensagem(falha));
      throw falha;
    }
  };

  /** Uma operação por vez, sempre depois de gravar o croqui atual. */
  const operar = async (operacao: () => Promise<void>, gravarAntes = true) => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setOcupado(true);
    try {
      if (gravarAntes && !await salvarRascunho()) return;
      await operacao();
    } catch (falha: unknown) {
      toast.error(mensagem(falha));
    } finally {
      ocupadoRef.current = false;
      setOcupado(false);
    }
  };

  const abrirMaisRecente = async (lista: CroquiLaudoResumo[]) => {
    const recente = [...lista].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
    if (recente) await abrir(recente);
  };

  const operarRef = useRef(operar);
  operarRef.current = operar;
  const inicializarRef = useRef(async () => { await abrirMaisRecente(await listar()); });
  useEffect(() => {
    void operarRef.current(inicializarRef.current, false);
    // Ao sair da tela, o que ainda não foi gravado segue para o banco.
    return () => {
      window.clearTimeout(esperaRef.current);
      void salvarRascunho();
    };
  }, [salvarRascunho]);

  useRegistrarAlteracoesPendentes('croqui-laudo', {
    pendente: estado !== 'salvo',
    salvando: estado === 'salvando',
    verificar: sujo,
    salvar: salvarRascunho,
    erro: () => erroRef.current,
  });

  const criar = (documento: DocumentoCroqui, titulo: string) => operar(async () => {
    const criado = await exigir(window.ipcAPI.croquiLaudo.criar(laudoId, titulo.slice(0, 120), documento), 'Não foi possível criar o croqui.');
    await listar();
    await carregar(criado.id);
  });

  /** Usar o mesmo modelo outra vez não cria dois croquis com o mesmo nome. */
  const criarDoModelo = (documento: DocumentoCroqui, titulo: string) => {
    const nomes = new Set((croquis ?? []).map(item => item.nome));
    let livre = titulo;
    for (let numero = 2; nomes.has(livre); numero += 1) livre = `${titulo.slice(0, 114)} (${numero})`;
    void criar(documento, livre);
  };

  const criarNovo = () => {
    const nomes = new Set((croquis ?? []).map(item => item.nome));
    let numero = (croquis?.length ?? 0) + 1;
    while (nomes.has(`Croqui ${numero}`)) numero += 1;
    void criar(criarDocumento(), `Croqui ${numero}`);
  };

  /** Saída para o rascunho que não pode mais ser gravado sobre o original. */
  const salvarComoCopia = () => operar(async () => {
    window.clearTimeout(esperaRef.current);
    await filaRef.current;
    const documento = documentoRef.current;
    if (!documento) return;
    const titulo = `Cópia de ${nomeRef.current.trim() || gravadoRef.current.nome}`.slice(0, 120);
    const criado = await exigir(
      window.ipcAPI.croquiLaudo.criar(laudoId, titulo, { ...documento, id: crypto.randomUUID() }), 'Não foi possível salvar a cópia.',
    );
    await carregar(criado.id);
    await listar();
    toast.success('Cópia salva. O croqui original não foi alterado.');
  }, false);

  const abrirModelos = () => setModelos({
    atual: documentoRef.current ? { nome: nomeRef.current.trim() || gravadoRef.current.nome, documento: documentoRef.current } : undefined,
  });

  const duplicar = (origem: CroquiLaudoResumo) => operar(async () => {
    const croqui = await exigir(window.ipcAPI.croquiLaudo.obter(laudoId, origem.id), 'Não foi possível abrir o croqui.');
    // A cópia é independente: documento, rascunho e figura próprios.
    const documento = { ...croqui.documento, id: crypto.randomUUID() };
    const criado = await exigir(window.ipcAPI.croquiLaudo.criar(laudoId, `Cópia de ${croqui.nome}`.slice(0, 120), documento), 'Não foi possível duplicar o croqui.');
    await listar();
    await carregar(criado.id);
  });

  const excluir = (alvo: CroquiLaudoResumo) => operar(async () => {
    const eraAtivo = ativoRef.current?.id === alvo.id;
    // Uma gravação agendada não pode recair sobre o croqui que está sendo excluído.
    if (eraAtivo) window.clearTimeout(esperaRef.current);
    await filaRef.current;
    const resposta = await window.ipcAPI.croquiLaudo.excluir(laudoId, alvo.id);
    if (!resposta.success) {
      if (eraAtivo && sujo()) agendar();
      throw new Error(resposta.error || 'Não foi possível excluir o croqui.');
    }
    if (eraAtivo) fecharCroqui();
    if (falhaAbertura?.croqui.id === alvo.id) setFalhaAbertura(null);
    const lista = await listar();
    if (eraAtivo) await abrirMaisRecente(lista);
  }, ativoRef.current?.id !== alvo.id);

  const resumoAtivo = croquis?.find(item => item.id === aberto?.id);
  const situacaoAtiva = resumoAtivo ? situarFigura(resumoAtivo.figuras) : null;

  const gerarFigura = (comFundo: boolean) => operar(async () => {
    const ativo = ativoRef.current;
    const editor = editorRef.current;
    if (!ativo || !editor || !resumoAtivo) return;
    const revisao = ativo.revisao;
    const bytes = await editor.exportar(comFundo, { recortar: true });
    const resultado = await aplicarFigura({
      bytes,
      nome: gravadoRef.current.nome,
      figuras: resumoAtivo.figuras,
      vincular: async imagemId => {
        const resposta = await window.ipcAPI.croquiLaudo.registrarFigura(laudoId, ativo.id, imagemId, revisao);
        if (resposta.success && resposta.data) atualizarResumo(resposta.data);
        return resposta.success;
      },
    });
    if (resultado.ok) toast.success(resultado.atualizou ? 'Figura atualizada. Salve o laudo para gravá-la.' : 'Figura inserida. Salve o laudo para gravá-la.');
    else toast.error(resultado.motivo);
  });

  const escolherFundo = () => {
    if (documentoRef.current?.fundo) setPerguntarFundo(true);
    else void gerarFigura(false);
  };
  const aplicar = () => {
    if (situacaoAtiva?.anotada) setConfirmarAnotadas(true);
    else escolherFundo();
  };

  const fechar = async () => {
    if (ocupadoRef.current) return;
    if (await salvarRascunho()) onFechar();
    else setConfirmarDescarte(true);
  };

  const rotuloSituacao = (croqui: CroquiLaudoResumo) => {
    const figura = situarFigura(croqui.figuras);
    if (!figura) return croqui.figuras.length ? 'Fora do laudo' : 'Não inserido';
    const alterado = figura.revisao < croqui.revisao || (croqui.id === aberto?.id && estado !== 'salvo');
    return alterado ? 'Alterações não aplicadas' : 'No laudo';
  };

  const textoRascunho = { salvo: 'Rascunho salvo', pendente: 'Alterações a salvar', salvando: 'Salvando rascunho...', falha: 'Rascunho não salvo' }[estado];

  return (
    <Dialog open onOpenChange={abrir => { if (!abrir) void fechar(); }}>
      <DialogContent
        className="flex h-[96vh] max-w-[98vw] flex-col gap-3 p-4"
        // Esc cancela ferramentas do desenho e cliques em avisos não podem fechar o croqui.
        onEscapeKeyDown={evento => evento.preventDefault()}
        onInteractOutside={evento => evento.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Croquis do laudo</DialogTitle>
          <DialogDescription>O rascunho é salvo automaticamente. O laudo só muda ao inserir ou atualizar a figura.</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 grid-cols-[13rem_minmax(0,1fr)] gap-3">
          <nav aria-label="Croquis deste laudo" className="flex min-h-0 flex-col gap-2 overflow-y-auto">
            <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={criarNovo}><Plus />Novo croqui</Button>
            <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={abrirModelos}><LibraryBig />Modelos</Button>
            {(croquis ?? []).map(croqui => (
              <div key={croqui.id} className={cn('rounded-md border p-2', croqui.id === aberto?.id && 'border-primary bg-accent/50')}>
                <button type="button" className="block w-full truncate text-left text-sm font-medium" aria-current={croqui.id === aberto?.id}
                  disabled={ocupado} onClick={() => { if (croqui.id !== aberto?.id) void operar(() => abrir(croqui)); }}>
                  {croqui.nome}
                </button>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <Badge variant="outline" className="text-[0.65rem]">{rotuloSituacao(croqui)}</Badge>
                  <span className="flex shrink-0">
                    <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Duplicar ${croqui.nome}`} title="Duplicar" disabled={ocupado} onClick={() => { void duplicar(croqui); }}><Copy /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Excluir ${croqui.nome}`} title="Excluir" disabled={ocupado} onClick={() => setExclusao(croqui)}><Trash2 /></Button>
                  </span>
                </div>
              </div>
            ))}
          </nav>
          <div className="min-h-0 min-w-0 overflow-auto">
            {aberto ? (
              <LimiteCroqui key={aberto.chave} titulo="O desenho encontrou um problema"
                descricao="O laudo e a última versão deste croqui continuam disponíveis."
                acoes={tentar => <Button type="button" variant="outline" onClick={() => {
                  const documento = documentoRef.current;
                  if (documento) setAberto(atual => atual && { ...atual, documento });
                  tentar();
                }}>Tentar novamente</Button>}>
                <EditorCroqui
                  ref={editorRef}
                  documentoInicial={aberto.documento}
                  onMudanca={documento => { documentoRef.current = documento; agendar(); }}
                  onSalvar={() => { void salvarRascunho(); }}
                  cabecalho={(
                    <div className="flex flex-wrap items-center gap-2">
                      <Input aria-label="Nome do croqui" className="h-8 w-56" maxLength={120} value={nome}
                        onChange={evento => { setNome(evento.target.value); nomeRef.current = evento.target.value; agendar(); }} />
                      <span className={cn('text-sm', estado === 'falha' ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground')} role="status">
                        Ilustração sem escala · {textoRascunho}{estado === 'falha' && erro ? `: ${erro}` : ''}
                      </span>
                      {estado === 'falha' && <Button type="button" variant="outline" size="sm" onClick={() => { void salvarRascunho(); }}>Tentar novamente</Button>}
                      {estado === 'falha' && <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => { void salvarComoCopia(); }}><CopyPlus />Salvar como cópia</Button>}
                      <Button type="button" size="sm" className="ml-auto" disabled={ocupado} onClick={aplicar}>
                        <ImagePlus />{situacaoAtiva ? 'Atualizar figura' : 'Inserir no laudo'}
                      </Button>
                    </div>
                  )}
                />
              </LimiteCroqui>
            ) : falhaAbertura ? (
              <FalhaArea className="h-full" titulo={`Não foi possível abrir ${falhaAbertura.croqui.nome}`}
                acao={<Button type="button" variant="outline" disabled={ocupado} onClick={() => { void operar(() => abrir(falhaAbertura.croqui)); }}>Tentar novamente</Button>}>
                {falhaAbertura.erro} Você também pode escolher outro croqui na lista.
              </FalhaArea>
            ) : falhaLista && croquis === null ? (
              <FalhaArea className="h-full" titulo="Não foi possível carregar os croquis"
                acao={<Button type="button" variant="outline" disabled={ocupado} onClick={() => { void operar(async () => { await abrirMaisRecente(await listar()); }); }}>Tentar novamente</Button>}>
                {falhaLista}
              </FalhaArea>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
                {croquis === null ? <p>Carregando croquis...</p> : <>
                  <p>{croquis.length ? 'Escolha um croqui na lista.' : 'Nenhum croqui neste laudo.'}</p>
                  <Button type="button" disabled={ocupado} onClick={criarNovo}><Plus />Criar croqui</Button>
                </>}
              </div>
            )}
          </div>
        </div>

        {modelos && <ModelosCroquiDialog atual={modelos.atual} onFechar={() => setModelos(null)}
          onUsar={modelo => criarDoModelo(modelo.documento, modelo.nome)} />}
        <PerguntaFundo aberta={perguntarFundo} onCancelar={() => setPerguntarFundo(false)}
          onEscolher={comFundo => { setPerguntarFundo(false); void gerarFigura(comFundo); }} />
        <Confirmacao aberta={confirmarAnotadas} titulo="Substituir a figura anotada?" acao="Atualizar mesmo assim"
          descricao="A figura recebeu anotações no laudo. Atualizar a partir do croqui substitui essas anotações."
          onCancelar={() => setConfirmarAnotadas(false)} onConfirmar={() => { setConfirmarAnotadas(false); escolherFundo(); }} />
        <Confirmacao aberta={exclusao !== null} titulo={`Excluir ${exclusao?.nome ?? 'croqui'}?`} acao="Excluir"
          descricao="O rascunho editável será apagado. A figura já inserida no laudo permanece."
          onCancelar={() => setExclusao(null)} onConfirmar={() => { const alvo = exclusao; setExclusao(null); if (alvo) void excluir(alvo); }} />
        <Confirmacao aberta={confirmarDescarte} titulo="Fechar sem salvar o rascunho?" acao="Descartar alterações"
          descricao={`${erro ?? 'O rascunho não pôde ser salvo.'} Fechar agora perde o que foi alterado desde a última gravação.`}
          onCancelar={() => setConfirmarDescarte(false)} onConfirmar={() => { fecharCroqui(); onFechar(); }} />
      </DialogContent>
    </Dialog>
  );
}

function Confirmacao({ aberta, titulo, descricao, acao, onCancelar, onConfirmar }: {
  aberta: boolean; titulo: string; descricao: string; acao: string; onCancelar: () => void; onConfirmar: () => void;
}) {
  return (
    <AlertDialog open={aberta} onOpenChange={abrir => { if (!abrir) onCancelar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <AlertDialogAction onClick={evento => { evento.preventDefault(); onConfirmar(); }}>{acao}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
