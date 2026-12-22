import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ehAnotacao } from '@shared/croqui/documento';
import type { DocumentoCroqui, FrenagemCroqui, ObjetoCroqui } from '@shared/types/croqui.types';
import { BotaoBarra, FerramentasDesenho, type Insercao } from './BarraFerramentas';
import { CenaCroqui, type ControleCena, type FerramentaCena } from './CenaCroqui';
import { FerramentasFundo } from './FerramentasFundo';
import { aplicarFundo, type ImagemImportada, type OrigemFundo } from './fundo';
import { desfazer, iniciarHistorico, refazer, registrar, type HistoricoCroqui } from './historico';
import {
  adicionarObjeto, anotacoesVinculadas, criarCruzamento, criarDetritos, criarElemento, criarFrenagem, criarLinha, criarPintura,
  criarTexto, criarVia, duplicarObjeto, removerObjeto, substituirObjeto,
} from './objetos';
import { PainelCroqui } from './PainelCroqui';
import { marcaParalela } from './vestigios';

export interface ControleEditorCroqui {
  exportar: (comFundo: boolean) => Promise<Uint8Array>;
  /** Encerra o agrupamento de edições do histórico, após uma gravação. */
  marcarPonto: () => void;
}

interface Props {
  ref: Ref<ControleEditorCroqui>;
  /** Lido somente na montagem; para abrir outro croqui, troque a `key` do componente. */
  documentoInicial: DocumentoCroqui;
  onMudanca: (documento: DocumentoCroqui) => void;
  onSalvar: (salvarComo: boolean) => void;
  cabecalho: ReactNode;
}

/** Área de desenho com histórico próprio; a origem e o destino do documento ficam com quem a usa. */
export function EditorCroqui({ ref, documentoInicial, onMudanca, onSalvar, cabecalho }: Props) {
  const [historico, setHistorico] = useState<HistoricoCroqui>(() => iniciarHistorico(documentoInicial));
  const historicoRef = useRef(historico);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [ferramenta, setFerramenta] = useState<FerramentaCena>('selecionar');
  const [exclusaoPendente, setExclusaoPendente] = useState<string | null>(null);
  const cenaRef = useRef<ControleCena>(null);
  const raizRef = useRef<HTMLDivElement>(null);

  const documento = historico.presente;
  const selecionado = documento.objetos.find(objeto => objeto.id === selecionadoId);

  const aplicar = (operacao: (atual: HistoricoCroqui) => HistoricoCroqui) => {
    const anterior = historicoRef.current.presente;
    historicoRef.current = operacao(historicoRef.current);
    setHistorico(historicoRef.current);
    if (historicoRef.current.presente !== anterior) onMudanca(historicoRef.current.presente);
  };
  const alterar = (novo: DocumentoCroqui, chave: string | null = null) => aplicar(atual => registrar(atual, novo, chave));
  const alterarObjeto = (objeto: ObjetoCroqui, chave?: string) => alterar(substituirObjeto(historicoRef.current.presente, objeto), chave ?? null);

  useImperativeHandle(ref, () => ({
    exportar: comFundo => {
      if (!cenaRef.current) return Promise.reject(new Error('A área de desenho ainda não está pronta.'));
      return cenaRef.current.exportar(comFundo);
    },
    marcarPonto: () => {
      historicoRef.current = { ...historicoRef.current, chave: null };
      setHistorico(historicoRef.current);
    },
  }), []);

  const usarFundo = (imagem: ImagemImportada, origem: OrigemFundo) => {
    alterar(aplicarFundo(historicoRef.current.presente, imagem, origem));
    setSelecionadoId(null);
    setFerramenta('selecionar');
  };

  const acrescentar = (objeto: ObjetoCroqui) => {
    alterar(adicionarObjeto(historicoRef.current.presente, objeto));
    setSelecionadoId(objeto.id);
    setFerramenta('selecionar');
  };

  const inserir = (tipo: Insercao) => {
    if (!cenaRef.current) return;
    const atual = historicoRef.current.presente;
    const ponto = cenaRef.current.centroVisivel();
    // Inserções seguidas não ficam exatamente empilhadas. Pistas se comparam à parte: um veículo nasce sobre a via.
    const inserePista = tipo === 'via' || tipo === 'cruzamento-t' || tipo === 'cruzamento';
    while (atual.objetos.some(objeto => {
      const pista = objeto.tipo === 'via' || objeto.tipo === 'cruzamento';
      const centro = objeto.tipo === 'via' || objeto.tipo === 'frenagem' ? objeto.eixo.meio : 'x' in objeto ? objeto : null;
      return pista === inserePista && centro?.x === ponto.x && centro.y === ponto.y;
    })) {
      ponto.x += 40;
      ponto.y += 40;
    }
    if (tipo === 'via') acrescentar(criarVia(ponto));
    else if (tipo === 'cruzamento-t' || tipo === 'cruzamento') acrescentar(criarCruzamento(ponto, tipo === 'cruzamento' ? 4 : 3));
    else if (tipo === 'frenagem') acrescentar(criarFrenagem(ponto, atual));
    else if (tipo === 'fragmento' || tipo === 'detritos') acrescentar(criarDetritos(ponto, atual, tipo === 'detritos' ? 25 : 1));
    else if (tipo === 'pintura-faixa-pedestres') acrescentar(criarPintura('faixa-pedestres', ponto, atual.objetos));
    else if (tipo === 'pintura-retencao') acrescentar(criarPintura('retencao', ponto, atual.objetos));
    else if (tipo === 'pintura-seta') acrescentar(criarPintura('seta', ponto, atual.objetos));
    else if (tipo === 'linha-continua') acrescentar(criarLinha('continua', ponto, atual.objetos));
    else if (tipo === 'linha-seccionada') acrescentar(criarLinha('seccionada', ponto, atual.objetos));
    else if (tipo === 'linha-dupla') acrescentar(criarLinha('dupla', ponto, atual.objetos));
    else if (tipo === 'texto') acrescentar(criarTexto(ponto));
    else acrescentar(criarElemento(tipo, ponto, atual));
  };

  const criarPar = (marca: FrenagemCroqui, afastamento: number) => {
    const base = criarFrenagem(marca.eixo.meio, historicoRef.current.presente);
    acrescentar({ ...base, ...marcaParalela(marca, afastamento) });
  };

  const trocarFerramenta = (nova: FerramentaCena) => {
    if (nova !== 'selecionar') setSelecionadoId(null);
    setFerramenta(nova);
  };

  const duplicar = () => {
    const atual = historicoRef.current.presente;
    const origem = atual.objetos.find(objeto => objeto.id === selecionadoId);
    if (!origem || ehAnotacao(origem)) return;
    const copia = duplicarObjeto(atual, origem);
    alterar(adicionarObjeto(atual, copia));
    setSelecionadoId(copia.id);
  };

  const remover = (id: string, manterAnotacoes: boolean) => {
    alterar(removerObjeto(historicoRef.current.presente, id, manterAnotacoes));
    setSelecionadoId(null);
    setExclusaoPendente(null);
  };

  const excluir = () => {
    if (!selecionado) return;
    if (anotacoesVinculadas(documento, selecionado.id).length) setExclusaoPendente(selecionado.id);
    else remover(selecionado.id, false);
  };

  const desfazerAlteracao = () => aplicar(desfazer);
  const refazerAlteracao = () => aplicar(refazer);

  const aoTeclar = (evento: KeyboardEvent) => {
    const alvo = evento.target instanceof HTMLElement ? evento.target : null;
    const raiz = raizRef.current;
    // Diálogos e listas abertas não contêm a raiz nem estão dentro dela e tratam as próprias teclas.
    if (!alvo || !raiz || (alvo !== document.body && !raiz.contains(alvo) && !alvo.contains(raiz))) return;
    const tecla = evento.key.toLowerCase();
    const comando = evento.ctrlKey || evento.metaKey;
    const emCampo = Boolean(alvo.closest('input, textarea, select, [contenteditable="true"], [role="combobox"]'));
    let acao: (() => void) | undefined;
    if (comando && tecla === 's') acao = () => { onSalvar(evento.shiftKey); };
    else if (evento.key === 'Enter' && (ferramenta === 'area' || ferramenta === 'sulcagem' || ferramenta === 'trajetoria') && !emCampo) acao = () => { cenaRef.current?.concluirTracado(); };
    else if (evento.key === 'Escape') {
      acao = () => {
        if (emCampo) alvo.blur();
        else if (!cenaRef.current?.cancelarInteracao()) {
          if (ferramenta !== 'selecionar') setFerramenta('selecionar');
          else setSelecionadoId(null);
        }
      };
    } else if (!emCampo) {
      if (comando && tecla === 'z') acao = evento.shiftKey ? refazerAlteracao : desfazerAlteracao;
      else if (comando && tecla === 'y') acao = refazerAlteracao;
      else if (comando && tecla === 'd') acao = duplicar;
      else if (evento.key === 'Delete') acao = excluir;
    }
    if (!acao) return;
    evento.preventDefault();
    acao();
  };

  const aoTeclarRef = useRef(aoTeclar);
  aoTeclarRef.current = aoTeclar;
  useEffect(() => {
    const ouvir = (evento: KeyboardEvent) => aoTeclarRef.current(evento);
    window.addEventListener('keydown', ouvir);
    return () => window.removeEventListener('keydown', ouvir);
  }, []);

  return (
    <div ref={raizRef} className="flex h-full min-h-[32rem] select-none flex-col gap-3">
      {cabecalho}

      <div role="toolbar" aria-label="Ferramentas de desenho" className="flex flex-wrap items-center gap-2">
        <FerramentasDesenho ferramenta={ferramenta} onFerramenta={trocarFerramenta} onInserir={inserir} />
        <FerramentasFundo raizRef={raizRef} possuiFundo={Boolean(documento.fundo)} onUsar={usarFundo} />
        {/* Histórico e zoom quebram de linha juntos em janelas estreitas. */}
        <div className="flex items-center gap-2">
          <Separator orientation="vertical" className="h-6" />
          <BotaoBarra rotulo="Desfazer (Ctrl+Z)" icone={Undo2} disabled={!historico.passado.length} onClick={desfazerAlteracao} />
          <BotaoBarra rotulo="Refazer (Ctrl+Y)" icone={Redo2} disabled={!historico.futuro.length} onClick={refazerAlteracao} />
          <Separator orientation="vertical" className="h-6" />
          <BotaoBarra rotulo="Aproximar" icone={ZoomIn} onClick={() => cenaRef.current?.aproximar(1.2)} />
          <BotaoBarra rotulo="Afastar" icone={ZoomOut} onClick={() => cenaRef.current?.aproximar(1 / 1.2)} />
          <BotaoBarra rotulo="Ajustar à folha" icone={Maximize} onClick={() => cenaRef.current?.ajustar()} />
        </div>
        {(ferramenta === 'cota' || ferramenta === 'seta') && <span className="text-sm text-muted-foreground">Clique no primeiro ponto e depois no segundo. Os pontos laranja prendem a anotação ao objeto.</span>}
        {ferramenta === 'balao' && <span className="text-sm text-muted-foreground">Clique no que o balão aponta e depois onde ele ficará.</span>}
        {ferramenta === 'circulo' && <span className="text-sm text-muted-foreground">Clique no centro e depois na borda da circunferência.</span>}
        {ferramenta === 'trajetoria' && <span className="text-sm text-muted-foreground">Clique ao longo do percurso. Termine clicando de novo no último ponto ou com Enter; Esc cancela.</span>}
        {ferramenta === 'area' && <span className="text-sm text-muted-foreground">Clique para marcar o contorno. Feche no primeiro ponto ou com Enter; Esc cancela.</span>}
        {ferramenta === 'sulcagem' && <span className="text-sm text-muted-foreground">Clique ao longo do traçado. Termine clicando de novo no último ponto ou com Enter; Esc cancela.</span>}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-3">
        <CenaCroqui
          ref={cenaRef}
          documento={documento}
          ferramenta={ferramenta}
          selecionadoId={selecionadoId}
          onSelecionar={setSelecionadoId}
          onAlterar={alterar}
          onCriar={acrescentar}
        />
        <PainelCroqui
          documento={documento}
          selecionado={selecionado}
          onAlterarObjeto={alterarObjeto}
          onAlterarDocumento={(novo, chave) => alterar(novo, chave ?? null)}
          onDuplicar={duplicar}
          onExcluir={excluir}
          onCriarPar={criarPar}
        />
      </div>

      <AlertDialog open={exclusaoPendente !== null} onOpenChange={aberto => { if (!aberto) setExclusaoPendente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir objeto com anotação vinculada?</AlertDialogTitle>
            <AlertDialogDescription>
              Há cota, seta, balão ou circunferência presa a este objeto. Você pode manter a anotação com o ponto livre no mesmo lugar ou removê-la junto.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row sm:flex-wrap">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={() => { if (exclusaoPendente) remover(exclusaoPendente, false); }}>Remover anotação junto</Button>
            <AlertDialogAction onClick={() => { if (exclusaoPendente) remover(exclusaoPendente, true); }}>Manter ponto livre</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
