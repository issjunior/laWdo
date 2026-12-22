import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Hand, Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import type {
  DocumentoCroqui, ElementoCroqui, EstiloLinhaCroqui, FrenagemCroqui, ObjetoCroqui, PosicaoVeiculoCroqui,
} from '@shared/types/croqui.types';
import { useAreaDeTransferencia } from './areaDeTransferencia';
import { BotaoBarra, FerramentasDesenho, type Insercao } from './BarraFerramentas';
import { CenaCroqui, type ControleCena, type FerramentaCena } from './CenaCroqui';
import { FerramentasFundo } from './FerramentasFundo';
import { aplicarFundo, type ImagemImportada, type OrigemFundo } from './fundo';
import { desfazer, iniciarHistorico, refazer, registrar, type HistoricoCroqui } from './historico';
import {
  adicionarObjeto, anotacoesForaDoConjunto, colarObjetos, criarCruzamento, criarDetritos, criarElemento, criarFrenagem, criarLinha,
  criarPintura, criarPosicao, criarTexto, criarVia, definirBloqueio, prepararCopia, removerObjetos, reordenar, substituirObjeto,
} from './objetos';
import { PainelCroqui } from './PainelCroqui';
import { translacao, transformarObjetos } from './transformacao';
import { marcaParalela } from './vestigios';

export interface ControleEditorCroqui {
  exportar: (comFundo: boolean, opcoes?: { recortar?: boolean }) => Promise<Uint8Array>;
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

/** Deslocamento pelas setas em unidades da folha: 1 mm, ou 5 mm com Shift. */
const PASSO_SETAS = 10;
const PASSO_SETAS_LONGO = 50;
const DIRECOES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Área de desenho com histórico próprio; a origem e o destino do documento ficam com quem a usa. */
export function EditorCroqui({ ref, documentoInicial, onMudanca, onSalvar, cabecalho }: Props) {
  const [historico, setHistorico] = useState<HistoricoCroqui>(() => iniciarHistorico(documentoInicial));
  const historicoRef = useRef(historico);
  const [selecionadosIds, setSelecionadosIds] = useState<string[]>([]);
  const [fragmentosId, setFragmentosId] = useState<string | null>(null);
  const [ferramenta, setFerramenta] = useState<FerramentaCena>('selecionar');
  const [estiloMedicao, setEstiloMedicao] = useState<EstiloLinhaCroqui | undefined>(undefined);
  const [moverVista, setMoverVista] = useState(false);
  const [espaco, setEspaco] = useState(false);
  const [exclusaoPendente, setExclusaoPendente] = useState<string[] | null>(null);
  const cenaRef = useRef<ControleCena>(null);
  const raizRef = useRef<HTMLDivElement>(null);

  const documento = historico.presente;
  const selecionados = documento.objetos.filter(objeto => selecionadosIds.includes(objeto.id));
  const selecionar = (ids: string[]) => {
    setSelecionadosIds(ids);
    setFragmentosId(atual => ids.length === 1 && ids[0] === atual ? atual : null);
  };
  /** Ids da seleção no documento atual; sem os travados quando a operação os move ou apaga. */
  const idsSelecionados = (somenteLivres = false) => new Set(historicoRef.current.presente.objetos
    .filter(objeto => selecionadosIds.includes(objeto.id) && !(somenteLivres && objeto.bloqueado))
    .map(objeto => objeto.id));

  const aplicar = (operacao: (atual: HistoricoCroqui) => HistoricoCroqui) => {
    const anterior = historicoRef.current.presente;
    historicoRef.current = operacao(historicoRef.current);
    setHistorico(historicoRef.current);
    if (historicoRef.current.presente !== anterior) onMudanca(historicoRef.current.presente);
  };
  const alterar = (novo: DocumentoCroqui, chave: string | null = null) => aplicar(atual => registrar(atual, novo, chave));
  const alterarObjeto = (objeto: ObjetoCroqui, chave?: string) => alterar(substituirObjeto(historicoRef.current.presente, objeto), chave ?? null);

  useImperativeHandle(ref, () => ({
    exportar: (comFundo, opcoes) => {
      if (!cenaRef.current) return Promise.reject(new Error('A área de desenho ainda não está pronta.'));
      return cenaRef.current.exportar(comFundo, opcoes);
    },
    marcarPonto: () => {
      historicoRef.current = { ...historicoRef.current, chave: null };
      setHistorico(historicoRef.current);
    },
  }), []);

  const usarFundo = (imagem: ImagemImportada, origem: OrigemFundo) => {
    alterar(aplicarFundo(historicoRef.current.presente, imagem, origem));
    selecionar([]);
    setFerramenta('selecionar');
  };

  const acrescentar = (objeto: ObjetoCroqui) => {
    alterar(adicionarObjeto(historicoRef.current.presente, objeto));
    selecionar([objeto.id]);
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

  const trocarFerramenta = (nova: FerramentaCena, estilo?: EstiloLinhaCroqui) => {
    if (nova !== 'selecionar') {
      selecionar([]);
      setMoverVista(false);
    }
    setEstiloMedicao(estilo);
    setFerramenta(nova);
  };

  const colar = (copias: ObjetoCroqui[], vez = 1) => {
    if (!copias.length) return false;
    const resultado = colarObjetos(historicoRef.current.presente, copias, 60 * vez);
    if (!resultado) {
      toast.error('O croqui atingiu o limite de objetos. Exclua algum antes de copiar.');
      return false;
    }
    alterar(resultado.documento);
    selecionar(resultado.ids);
    setFerramenta('selecionar');
    return true;
  };
  const duplicar = () => { colar(prepararCopia(historicoRef.current.presente, idsSelecionados())); };

  useAreaDeTransferencia(raizRef, {
    copiar: () => prepararCopia(historicoRef.current.presente, idsSelecionados()),
    colar,
    indisponivel: () => toast.error('A cópia não está mais disponível. Copie os objetos novamente.'),
  });

  const remover = (ids: string[], manterAnotacoes: boolean) => {
    alterar(removerObjetos(historicoRef.current.presente, new Set(ids), manterAnotacoes));
    selecionar([]);
    setExclusaoPendente(null);
  };

  const excluir = () => {
    const ids = idsSelecionados(true);
    if (!ids.size) {
      if (selecionados.length) toast.error('Objeto travado. Destrave para excluir.');
      return;
    }
    if (anotacoesForaDoConjunto(historicoRef.current.presente, ids).length) setExclusaoPendente([...ids]);
    else remover([...ids], false);
  };

  const alternarBloqueio = () => {
    const travar = !selecionados.every(objeto => objeto.bloqueado);
    alterar(definirBloqueio(historicoRef.current.presente, idsSelecionados(), travar));
    setFragmentosId(null);
  };
  const ordenar = (direcao: 'frente' | 'tras') => alterar(reordenar(historicoRef.current.presente, idsSelecionados(), direcao));

  const acrescentarPosicao = (elemento: ElementoCroqui, posicao: PosicaoVeiculoCroqui) => {
    const resultado = criarPosicao(historicoRef.current.presente, elemento, posicao);
    if (!resultado) {
      toast.error('O croqui atingiu o limite de objetos.');
      return;
    }
    alterar(resultado.documento);
    selecionar([resultado.id]);
  };

  const trocarFerramentaESelecionarTudo = () => {
    setFerramenta('selecionar');
    selecionar(historicoRef.current.presente.objetos.filter(objeto => !objeto.bloqueado).map(objeto => objeto.id));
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
    // Botões, menus e listas usam o espaço e as setas para a própria navegação, exceto com o ponteiro no desenho.
    const emControle = Boolean(alvo.closest('button, [role="menu"], [role="listbox"], [role="tablist"]')) && !cenaRef.current?.sobPonteiro();
    // Um botão que ficou com o foco seria acionado ao soltar o espaço.
    const liberarBotao = () => { if (alvo.closest('button')) alvo.blur(); };
    const direcao = DIRECOES[evento.key];
    let acao: (() => void) | undefined;
    if (comando && tecla === 's') acao = () => { onSalvar(evento.shiftKey); };
    else if (evento.key === 'Enter' && (ferramenta === 'area' || ferramenta === 'sulcagem' || ferramenta === 'trajetoria') && !emCampo) acao = () => { cenaRef.current?.concluirTracado(); };
    else if (evento.key === 'Escape') {
      acao = () => {
        if (emCampo) alvo.blur();
        else if (!cenaRef.current?.cancelarInteracao()) {
          if (ferramenta !== 'selecionar') setFerramenta('selecionar');
          else if (moverVista) setMoverVista(false);
          else if (fragmentosId) setFragmentosId(null);
          else selecionar([]);
        }
      };
    } else if (!emCampo) {
      if (comando && tecla === 'z') acao = evento.shiftKey ? refazerAlteracao : desfazerAlteracao;
      else if (comando && tecla === 'y') acao = refazerAlteracao;
      else if (comando && tecla === 'd') acao = duplicar;
      else if (comando && tecla === 'a') acao = trocarFerramentaESelecionarTudo;
      else if (evento.key === 'Delete') acao = excluir;
      else if (evento.code === 'Space' && !emControle) acao = () => { liberarBotao(); setEspaco(true); };
      else if (direcao && !comando && !emControle && ferramenta === 'selecionar' && selecionados.length) {
        const passo = evento.shiftKey ? PASSO_SETAS_LONGO : PASSO_SETAS;
        acao = () => {
          liberarBotao();
          const ids = idsSelecionados(true);
          if (!ids.size) return;
          alterar(
            transformarObjetos(historicoRef.current.presente, ids, translacao(direcao[0] * passo, direcao[1] * passo)),
            `setas:${[...ids].join()}`,
          );
        };
      }
    }
    if (!acao) return;
    evento.preventDefault();
    acao();
  };

  const aoTeclarRef = useRef(aoTeclar);
  aoTeclarRef.current = aoTeclar;
  useEffect(() => {
    const ouvir = (evento: KeyboardEvent) => aoTeclarRef.current(evento);
    const soltar = (evento: KeyboardEvent) => { if (evento.code === 'Space') setEspaco(false); };
    const perderFoco = () => setEspaco(false);
    window.addEventListener('keydown', ouvir);
    window.addEventListener('keyup', soltar);
    window.addEventListener('blur', perderFoco);
    return () => {
      window.removeEventListener('keydown', ouvir);
      window.removeEventListener('keyup', soltar);
      window.removeEventListener('blur', perderFoco);
    };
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
          <BotaoBarra rotulo="Mover vista" dica="Mover vista (ou segure a barra de espaço)" icone={Hand} ativo={moverVista} onClick={() => setMoverVista(valor => !valor)} />
        </div>
        {(ferramenta === 'cota' || ferramenta === 'seta') && <span className="text-sm text-muted-foreground">Clique no primeiro ponto e depois no segundo. Os pontos laranja prendem a anotação ao objeto.</span>}
        {moverVista && <span className="text-sm text-muted-foreground">Arraste para deslocar a folha. Esc volta a selecionar.</span>}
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
          selecionadosIds={selecionadosIds}
          panoramica={moverVista || espaco}
          fragmentosId={fragmentosId}
          estiloMedicao={estiloMedicao}
          onSelecionar={selecionar}
          onAlterar={alterar}
          onCriar={acrescentar}
          onAjustarFragmentos={setFragmentosId}
        />
        <PainelCroqui
          documento={documento}
          selecionados={selecionados}
          fragmentosId={fragmentosId}
          onAlterarObjeto={alterarObjeto}
          onAlterarDocumento={(novo, chave) => alterar(novo, chave ?? null)}
          onDuplicar={duplicar}
          onExcluir={excluir}
          onCriarPar={criarPar}
          onAlternarBloqueio={alternarBloqueio}
          onOrdenar={ordenar}
          onAjustarFragmentos={setFragmentosId}
          onCriarPosicao={acrescentarPosicao}
        />
      </div>

      <AlertDialog open={exclusaoPendente !== null} onOpenChange={aberto => { if (!aberto) setExclusaoPendente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir objeto com anotação vinculada?</AlertDialogTitle>
            <AlertDialogDescription>
              Há medição, linha, balão ou circunferência presa ao que será excluído. Você pode manter a anotação com o ponto livre no mesmo lugar ou removê-la junto.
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
