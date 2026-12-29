import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FileDown, FileUp, Save, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FalhaArea } from '@/components/ui/falha-area';
import { Input } from '@/components/ui/input';
import type { DocumentoCroqui, ModeloCroquiResumo, RespostaModeloCroqui } from '@shared/types/croqui.types';
import { normalizarBusca } from './paleta';
import { SalvarModeloDialog } from './SalvarModeloDialog';

export interface CroquiNomeado {
  nome: string;
  documento: DocumentoCroqui;
}

interface Props {
  /** Croqui em edição, quando houver, para ser guardado como modelo. */
  atual?: CroquiNomeado;
  onUsar: (modelo: CroquiNomeado) => void;
  onFechar: () => void;
}

/** Devolve `null` quando o perito cancela o diálogo do sistema. */
async function exigir<T>(chamada: Promise<RespostaModeloCroqui<T>>): Promise<{ data: T } | null> {
  const resposta = await chamada;
  if (resposta.canceled) return null;
  if (!resposta.success || resposta.data === undefined) throw new Error(resposta.error || 'Não foi possível acessar a biblioteca.');
  return { data: resposta.data };
}

export function ModelosCroquiDialog({ atual, onUsar, onFechar }: Props) {
  const [modelos, setModelos] = useState<ModeloCroquiResumo[] | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aSalvar, setASalvar] = useState<CroquiNomeado | null>(null);
  const [aUsar, setAUsar] = useState<ModeloCroquiResumo | null>(null);
  const [aExcluir, setAExcluir] = useState<ModeloCroquiResumo | null>(null);

  const encontrados = modelos?.filter(modelo => normalizarBusca(modelo.nome).includes(normalizarBusca(busca)));

  const listar = useCallback(async () => {
    try {
      const lista = await exigir(window.ipcAPI.croquiModelo.listar());
      if (lista) setModelos(lista.data);
      setFalha(null);
    } catch (erro: unknown) {
      setModelos(null);
      setFalha(erro instanceof Error ? erro.message : 'Erro inesperado');
    }
  }, []);
  useEffect(() => { void listar(); }, [listar]);

  const operar = async (operacao: () => Promise<void>) => {
    setOcupado(true);
    try {
      await operacao();
    } catch (falha: unknown) {
      toast.error(falha instanceof Error ? falha.message : 'Erro inesperado');
    } finally {
      setOcupado(false);
    }
  };

  const usar = (modelo: ModeloCroquiResumo) => operar(async () => {
    const lido = await exigir(window.ipcAPI.croquiModelo.obter(modelo.id));
    if (!lido) return;
    // Identidade nova: o croqui criado nunca grava por cima do modelo nem de um arquivo anterior.
    onUsar({ nome: lido.data.nome, documento: { ...lido.data.documento, id: crypto.randomUUID() } });
    onFechar();
  });

  const excluir = (modelo: ModeloCroquiResumo) => operar(async () => {
    await exigir(window.ipcAPI.croquiModelo.excluir(modelo.id));
    await listar();
  });

  const exportar = (modelo: ModeloCroquiResumo) => operar(async () => {
    if (await exigir(window.ipcAPI.croquiModelo.exportarArquivo(modelo.id))) toast.success('Modelo exportado.');
  });

  const importar = () => operar(async () => {
    const arquivo = await exigir(window.ipcAPI.croquiModelo.abrirArquivo());
    if (arquivo) setASalvar(arquivo.data);
  });

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto) onFechar(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col" onInteractOutside={evento => evento.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Modelos de croqui</DialogTitle>
          <DialogDescription>Biblioteca pessoal. Usar um modelo cria um croqui novo e preserva o original.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {atual && <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => setASalvar(atual)}><Save />Salvar o croqui atual</Button>}
          <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => { void importar(); }}><FileUp />Importar arquivo</Button>
          {Boolean(modelos?.length) && <Input type="search" value={busca} aria-label="Buscar modelo" placeholder="Buscar modelo" className="ml-auto h-8 w-56" onChange={evento => setBusca(evento.target.value)} />}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {falha && (
            <FalhaArea titulo="Não foi possível carregar a biblioteca"
              acao={<Button type="button" variant="outline" onClick={() => { setFalha(null); void listar(); }}>Tentar novamente</Button>}>
              {falha}
            </FalhaArea>
          )}
          {modelos === null && !falha && <p className="py-8 text-center text-sm text-muted-foreground">Carregando modelos...</p>}
          {modelos?.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum modelo na biblioteca.</p>}
          {Boolean(modelos?.length) && !encontrados?.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum modelo encontrado. Tente outro nome.</p>}
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {encontrados?.map(modelo => (
              <li key={modelo.id} className="flex flex-col gap-2 rounded-md border p-2">
                <img src={modelo.miniatura} alt={`Miniatura de ${modelo.nome}`} className="h-32 w-full rounded border bg-white object-contain" />
                <div>
                  <p className="truncate text-sm font-medium" title={modelo.nome}>{modelo.nome}</p>
                  <p className="text-xs text-muted-foreground">Alterado em {new Date(modelo.atualizadoEm).toLocaleDateString('pt-BR')}</p>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <Button type="button" size="sm" disabled={ocupado} aria-label={`Usar ${modelo.nome}`} onClick={() => setAUsar(modelo)}>Usar</Button>
                  <span className="flex">
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Exportar ${modelo.nome}`} title="Exportar arquivo" disabled={ocupado} onClick={() => { void exportar(modelo); }}><FileDown /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Excluir ${modelo.nome}`} title="Excluir" disabled={ocupado} onClick={() => setAExcluir(modelo)}><Trash2 /></Button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {aSalvar && <SalvarModeloDialog documento={aSalvar.documento} nomeInicial={aSalvar.nome}
          onFechar={salvo => { setASalvar(null); if (salvo) void listar(); }} />}

        <AlertDialog open={aUsar !== null} onOpenChange={aberto => { if (!aberto) setAUsar(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Usar o modelo {aUsar?.nome}?</AlertDialogTitle>
              <AlertDialogDescription>Textos, medidas e imagens podem conter dados do caso em que o modelo foi criado. Confira antes de inserir no laudo.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (aUsar) void usar(aUsar); }}>Usar modelo</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog open={aExcluir !== null} onOpenChange={aberto => { if (!aberto) setAExcluir(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir o modelo {aExcluir?.nome}?</AlertDialogTitle>
              <AlertDialogDescription>Os croquis já criados a partir dele não são afetados.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (aExcluir) void excluir(aExcluir); }}>Excluir</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
