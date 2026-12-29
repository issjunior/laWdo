import { useEffect, useImperativeHandle, useRef, useState, type DragEvent, type ReactNode, type Ref } from 'react';
import { Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { LIMITE_OBJETOS_CROQUI } from '@shared/croqui/documento';
import type {
  DocumentoCroqui, ElementoCroqui, EstiloLinhaCroqui, FrenagemCroqui, ObjetoCroqui, PontoCroqui, PosicaoVeiculoCroqui,
} from '@shared/types/croqui.types';
import { alinhar, distribuir } from './alinhamento';
import { useAreaDeTransferencia } from './areaDeTransferencia';
import { BotaoBarra, FerramentasDesenho } from './BarraFerramentas';
import { CenaCroqui, type ControleCena, type FerramentaCena } from './CenaCroqui';
import { FerramentasFundo } from './FerramentasFundo';
import { aplicarFundo, type ImagemImportada, type OrigemFundo } from './fundo';
import { desfazer, iniciarHistorico, refazer, registrar, type Historico } from '@/lib/historico';
import {
  adicionarObjeto, anotacoesForaDoConjunto, colarObjetos, criarFrenagem, criarPosicao, definirBloqueio, prepararCopia, removerObjetos, reordenar,
  substituirObjeto,
} from './objetos';
import { PainelCroqui } from './PainelCroqui';
import { PainelObjetos, TIPO_ARRASTE_OBJETO, type ControlePainelObjetos } from './PainelObjetos';
import { criarObjeto, itemDaChave, type Insercao, type ItemPaleta } from './paleta';
import { limitesDosObjetos, translacao, transformarObjetos } from './transformacao';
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

const ehPista = (objeto: ObjetoCroqui) => objeto.tipo === 'via' || objeto.tipo === 'cruzamento';

/** Área de desenho com histórico próprio; a origem e o destino do documento ficam com quem a usa. */
export function EditorCroqui({ ref, documentoInicial, onMudanca, onSalvar, cabecalho }: Props) {
  const [historico, setHistorico] = useState<Historico<DocumentoCroqui>>(() => iniciarHistorico(documentoInicial));
  const historicoRef = useRef(historico);
  const [selecionadosIds, setSelecionadosIds] = useState<string[]>([]);
  const [fragmentosId, setFragmentosId] = useState<string | null>(null);
  const [ferramenta, setFerramenta] = useState<FerramentaCena>('selecionar');
  const [estiloMedicao, setEstiloMedicao] = useState<EstiloLinhaCroqui | undefined>(undefined);
  const [exclusaoPendente, setExclusaoPendente] = useState<string[] | null>(null);
  const cenaRef = useRef<ControleCena>(null);
  const painelObjetosRef = useRef<ControlePainelObjetos>(null);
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

  const aplicar = (operacao: (atual: Historico<DocumentoCroqui>) => Historico<DocumentoCroqui>) => {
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
    // Além do limite, o contrato recusaria toda gravação seguinte.
    if (historicoRef.current.presente.objetos.length >= LIMITE_OBJETOS_CROQUI) {
      toast.error('O croqui atingiu o limite de objetos. Exclua algum antes de inserir.');
      return;
    }
    alterar(adicionarObjeto(historicoRef.current.presente, objeto));
    selecionar([objeto.id]);
    setFerramenta('selecionar');
  };

  /** Sem ponto informado, o objeto nasce no centro visível da folha. */
  const inserir = (tipo: Insercao, destino?: PontoCroqui) => {
    if (!cenaRef.current) return;
    const atual = historicoRef.current.presente;
    const ponto = destino ?? cenaRef.current.centroVisivel();
    // Inserções seguidas não ficam exatamente empilhadas. Pistas se comparam à parte: um veículo nasce sobre a via.
    const inserePista = ehPista(criarObjeto(tipo, ponto, atual));
    while (!destino && atual.objetos.some(objeto => {
      const centro = objeto.tipo === 'via' || objeto.tipo === 'frenagem' ? objeto.eixo.meio : 'x' in objeto ? objeto : null;
      return ehPista(objeto) === inserePista && centro?.x === ponto.x && centro.y === ponto.y;
    })) {
      ponto.x += 40;
      ponto.y += 40;
    }
    acrescentar(criarObjeto(tipo, ponto, atual));
  };

  const escolherItem = ({ acao }: ItemPaleta) => {
    if ('inserir' in acao) inserir(acao.inserir); else trocarFerramenta(acao.ferramenta);
  };

  const soltarItem = (evento: DragEvent<HTMLDivElement>) => {
    const chave = evento.dataTransfer.getData(TIPO_ARRASTE_OBJETO);
    if (!chave) return;
    evento.preventDefault();
    const acao = itemDaChave(chave)?.acao;
    const ponto = cenaRef.current?.pontoNaFolha(evento.clientX, evento.clientY);
    if (acao && 'inserir' in acao && ponto) inserir(acao.inserir, ponto);
    else evento.dataTransfer.dropEffect = 'none';
  };

  const selecionarNaLista = (id: string, somar: boolean) => {
    const atual = historicoRef.current.presente;
    const objeto = atual.objetos.find(item => item.id === id);
    if (!objeto) return;
    setFerramenta('selecionar');
    selecionar(!somar ? [id] : selecionadosIds.includes(id) ? selecionadosIds.filter(item => item !== id) : [...selecionadosIds, id]);
    const caixa = limitesDosObjetos([objeto], atual);
    if (caixa) cenaRef.current?.centralizar({ x: caixa.x + caixa.largura / 2, y: caixa.y + caixa.altura / 2 });
  };

  const criarPar = (marca: FrenagemCroqui, afastamento: number) => {
    const base = criarFrenagem(marca.eixo.meio, historicoRef.current.presente);
    acrescentar({ ...base, ...marcaParalela(marca, afastamento) });
  };

  const trocarFerramenta = (nova: FerramentaCena, estilo?: EstiloLinhaCroqui) => {
    if (nova !== 'selecionar') selecionar([]);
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

  const excluir = (ids = idsSelecionados(true)) => {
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
    // Botões, menus e listas usam as setas para a própria navegação, exceto com o ponteiro no desenho.
    const emControle = Boolean(alvo.closest('button, [role="menu"], [role="listbox"], [role="tablist"]')) && !cenaRef.current?.sobPonteiro();
    const direcao = DIRECOES[evento.key];
    let acao: (() => void) | undefined;
    if (comando && tecla === 's') acao = () => { onSalvar(evento.shiftKey); };
    else if (comando && tecla === 'f' && !evento.shiftKey) acao = () => { painelObjetosRef.current?.focarBusca(); };
    else if (evento.key === 'Enter' && (ferramenta === 'area' || ferramenta === 'sulcagem' || ferramenta === 'trajetoria') && !emCampo) acao = () => { cenaRef.current?.concluirTracado(); };
    else if (evento.key === 'Escape') {
      acao = () => {
        if (emCampo) alvo.blur();
        else if (!cenaRef.current?.cancelarInteracao()) {
          if (ferramenta !== 'selecionar') setFerramenta('selecionar');
          else if (fragmentosId) setFragmentosId(null);
          else selecionar([]);
        }
      };
    } else if (!emCampo) {
      if (comando && tecla === 'z') acao = evento.shiftKey ? refazerAlteracao : desfazerAlteracao;
      else if (comando && tecla === 'y') acao = refazerAlteracao;
      else if (comando && tecla === 'd') acao = duplicar;
      else if (comando && tecla === 'a') acao = trocarFerramentaESelecionarTudo;
      else if (evento.key === 'Delete') acao = () => excluir();
      else if (direcao && !comando && !emControle && ferramenta === 'selecionar' && selecionados.length) {
        const passo = evento.shiftKey ? PASSO_SETAS_LONGO : PASSO_SETAS;
        acao = () => {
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
    window.addEventListener('keydown', ouvir);
    return () => {
      window.removeEventListener('keydown', ouvir);
    };
  }, []);

  return (
    <div ref={raizRef} className="flex h-full min-h-[32rem] select-none flex-col gap-3">
      {cabecalho}

      <div role="toolbar" aria-label="Ferramentas de desenho" className="flex flex-wrap items-center gap-2">
        <FerramentasDesenho ferramenta={ferramenta} onFerramenta={trocarFerramenta} />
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

      <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)_16rem] grid-rows-[minmax(0,1fr)] gap-3">
        <PainelObjetos
          ref={painelObjetosRef}
          objetos={documento.objetos}
          selecionadosIds={selecionadosIds}
          ferramenta={ferramenta}
          onEscolher={escolherItem}
          onSelecionar={selecionarNaLista}
          onAlternarBloqueio={objeto => alterar(definirBloqueio(historicoRef.current.presente, new Set([objeto.id]), !objeto.bloqueado))}
          onExcluir={objeto => excluir(new Set([objeto.id]))}
        />
        <div className="min-h-0 min-w-0"
          onDragOver={evento => {
            if (!evento.dataTransfer.types.includes(TIPO_ARRASTE_OBJETO)) return;
            evento.preventDefault();
            evento.dataTransfer.dropEffect = cenaRef.current?.pontoNaFolha(evento.clientX, evento.clientY) ? 'copy' : 'none';
          }}
          onDrop={soltarItem}>
          <CenaCroqui
            ref={cenaRef}
            documento={documento}
            ferramenta={ferramenta}
            selecionadosIds={selecionadosIds}
            fragmentosId={fragmentosId}
            estiloMedicao={estiloMedicao}
            onSelecionar={selecionar}
            onAlterar={alterar}
            onCriar={acrescentar}
            onAjustarFragmentos={setFragmentosId}
          />
        </div>
        <PainelCroqui
          documento={documento}
          selecionados={selecionados}
          fragmentosId={fragmentosId}
          onAlterarObjeto={alterarObjeto}
          onAlterarDocumento={(novo, chave) => alterar(novo, chave ?? null)}
          onDuplicar={duplicar}
          onExcluir={() => excluir()}
          onAlinhar={modo => alterar(alinhar(historicoRef.current.presente, idsSelecionados(), modo))}
          onDistribuir={eixo => alterar(distribuir(historicoRef.current.presente, idsSelecionados(), eixo))}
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
