import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Car, FileDown, FilePlus2, FolderOpen, ImageDown, Maximize, MousePointer2, Pentagon, Plus, Redo2, Route, Ruler, Save, SaveAll, Split, Undo2, UtilityPole, ZoomIn, ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useRegistrarAlteracoesPendentes, useSolicitarSaida } from '@/contexts/AlteracoesPendentesContext';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { DocumentoCroqui, ObjetoCroqui, RespostaArquivoCroqui } from '@shared/types/croqui.types';
import { CenaCroqui, type ControleCena, type FerramentaCena } from './CenaCroqui';
import { desfazer, iniciarHistorico, refazer, registrar, type HistoricoCroqui } from './historico';
import {
  adicionarObjeto, cotasVinculadas, criarCruzamento, criarDocumento, criarElemento, criarVia, duplicarObjeto, removerObjeto, substituirObjeto,
} from './objetos';
import { PainelCroqui } from './PainelCroqui';

function BotaoBarra({ rotulo, icone: Icone, ativo, texto = false, ...props }: {
  rotulo: string; icone: LucideIcon; ativo?: boolean; texto?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <Button type="button" variant={ativo ? 'default' : 'outline'} size={texto ? 'sm' : 'icon'} title={rotulo} aria-label={rotulo} aria-pressed={ativo} {...props}>
      <Icone />{texto && rotulo}
    </Button>
  );
}

export function FerramentaCroqui() {
  const solicitarSaida = useSolicitarSaida();
  const [historico, setHistorico] = useState<HistoricoCroqui>(() => iniciarHistorico(criarDocumento()));
  const historicoRef = useRef(historico);
  const [salvo, setSalvo] = useState<DocumentoCroqui>(historico.presente);
  const salvoRef = useRef(salvo);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [ferramenta, setFerramenta] = useState<FerramentaCena>('selecionar');
  const [salvando, setSalvando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [exclusaoPendente, setExclusaoPendente] = useState<string | null>(null);
  const ocupadoRef = useRef(false);
  const erroRef = useRef<string | null>(null);
  const cenaRef = useRef<ControleCena>(null);
  const raizRef = useRef<HTMLDivElement>(null);

  const documento = historico.presente;
  const selecionado = documento.objetos.find(objeto => objeto.id === selecionadoId);
  const pendente = documento !== salvo;

  const aplicar = (operacao: (atual: HistoricoCroqui) => HistoricoCroqui) => {
    historicoRef.current = operacao(historicoRef.current);
    setHistorico(historicoRef.current);
  };
  const alterar = (novo: DocumentoCroqui, chave: string | null = null) => aplicar(atual => registrar(atual, novo, chave));
  const alterarObjeto = (objeto: ObjetoCroqui, chave?: string) => alterar(substituirObjeto(historicoRef.current.presente, objeto), chave ?? null);
  const marcarSalvo = (novo: DocumentoCroqui) => {
    salvoRef.current = novo;
    setSalvo(novo);
  };

  const carregar = (novo: DocumentoCroqui, nome: string | null) => {
    aplicar(() => iniciarHistorico(novo));
    marcarSalvo(novo);
    setNomeArquivo(nome);
    setSelecionadoId(null);
    setFerramenta('selecionar');
  };

  /** Executa uma operação de arquivo por vez; devolve `true` somente quando ela se completa. */
  const operarArquivo = async (operacao: () => Promise<RespostaArquivoCroqui>, aoConcluir: (resposta: RespostaArquivoCroqui) => void): Promise<boolean> => {
    if (ocupadoRef.current) return false;
    ocupadoRef.current = true;
    erroRef.current = null;
    try {
      const resposta = await operacao();
      if (resposta.success) {
        aoConcluir(resposta);
        return true;
      }
      if (resposta.canceled) erroRef.current = 'Salvamento cancelado. O croqui continua aberto.';
      else {
        erroRef.current = resposta.error || 'Não foi possível concluir a operação. Tente novamente.';
        toast.error(erroRef.current);
      }
    } catch (erro: unknown) {
      erroRef.current = erro instanceof Error ? erro.message : 'Erro inesperado';
      toast.error(erroRef.current);
    } finally {
      ocupadoRef.current = false;
    }
    return false;
  };

  const salvar = async (salvarComo = false) => {
    if (ocupadoRef.current) return false;
    const enviado = historicoRef.current.presente;
    setSalvando(true);
    try {
      return await operarArquivo(() => window.ipcAPI.croqui.salvar(enviado, salvarComo), resposta => {
        marcarSalvo(enviado);
        setNomeArquivo(resposta.nomeArquivo ?? null);
        aplicar(atual => ({ ...atual, chave: null }));
        toast.success('Croqui salvo.');
      });
    } finally {
      setSalvando(false);
    }
  };

  const abrir = () => operarArquivo(() => window.ipcAPI.croqui.abrir().then(resposta => {
    if (!resposta.success) return resposta;
    const leitura = interpretarCroqui(resposta.documento);
    if (!leitura.ok) return { success: false, error: leitura.erro };
    carregar(leitura.documento, resposta.nomeArquivo ?? null);
    return resposta;
  }), () => undefined);

  const exportar = async (formato: 'png' | 'pdf') => {
    if (ocupadoRef.current || !cenaRef.current) return;
    const { enquadramento } = historicoRef.current.presente;
    const cena = cenaRef.current;
    setExportando(true);
    try {
      await operarArquivo(async () => {
        const imagem = await cena.exportar();
        return formato === 'png'
          ? window.ipcAPI.croqui.exportarPng(imagem, enquadramento)
          : window.ipcAPI.croqui.exportarPdf(imagem, enquadramento);
      }, () => toast.success(formato === 'png' ? 'Figura PNG exportada.' : 'PDF A4 exportado.'));
    } finally {
      setExportando(false);
    }
  };

  useRegistrarAlteracoesPendentes('croqui', {
    pendente,
    salvando,
    verificar: () => historicoRef.current.presente !== salvoRef.current,
    salvar: () => salvar(),
    erro: () => erroRef.current,
    exigeInteracao: () => !nomeArquivo,
  });

  const inserir = (tipo: 'via' | 'cruzamento-t' | 'cruzamento' | 'automovel' | 'poste') => {
    if (!cenaRef.current) return;
    const atual = historicoRef.current.presente;
    const ponto = cenaRef.current.centroVisivel();
    // Inserções seguidas não ficam exatamente empilhadas.
    // Pistas e elementos se comparam à parte: um veículo nasce sobre a via, no centro da vista.
    const inserePista = tipo === 'via' || tipo === 'cruzamento-t' || tipo === 'cruzamento';
    while (atual.objetos.some(objeto => {
      const pista = objeto.tipo === 'via' || objeto.tipo === 'cruzamento';
      const centro = objeto.tipo === 'via' ? objeto.eixo.meio : 'x' in objeto ? objeto : null;
      return pista === inserePista && centro?.x === ponto.x && centro.y === ponto.y;
    })) {
      ponto.x += 40;
      ponto.y += 40;
    }
    const objeto = tipo === 'via' ? criarVia(ponto)
      : tipo === 'cruzamento-t' ? criarCruzamento(ponto, 3)
        : tipo === 'cruzamento' ? criarCruzamento(ponto, 4)
          : criarElemento(tipo, ponto, atual);
    alterar(adicionarObjeto(atual, objeto));
    setSelecionadoId(objeto.id);
    setFerramenta('selecionar');
  };

  const duplicar = () => {
    const atual = historicoRef.current.presente;
    const origem = atual.objetos.find(objeto => objeto.id === selecionadoId);
    if (!origem || origem.tipo === 'cota') return;
    const copia = duplicarObjeto(atual, origem);
    alterar(adicionarObjeto(atual, copia));
    setSelecionadoId(copia.id);
  };

  const remover = (id: string, manterCotas: boolean) => {
    alterar(removerObjeto(historicoRef.current.presente, id, manterCotas));
    setSelecionadoId(null);
    setExclusaoPendente(null);
  };

  const excluir = () => {
    if (!selecionado) return;
    if (selecionado.tipo !== 'cota' && cotasVinculadas(documento, selecionado.id).length) setExclusaoPendente(selecionado.id);
    else remover(selecionado.id, false);
  };

  const desfazerAlteracao = () => aplicar(desfazer);
  const refazerAlteracao = () => aplicar(refazer);

  const aoTeclar = (evento: KeyboardEvent) => {
    const alvo = evento.target instanceof HTMLElement ? evento.target : null;
    // Diálogos e listas abertas ficam fora da raiz e tratam as próprias teclas.
    if (!alvo || (alvo !== document.body && !raizRef.current?.contains(alvo))) return;
    const tecla = evento.key.toLowerCase();
    const comando = evento.ctrlKey || evento.metaKey;
    const emCampo = Boolean(alvo.closest('input, textarea, select, [contenteditable="true"], [role="combobox"]'));
    let acao: (() => void) | undefined;
    if (comando && tecla === 's') acao = () => { void salvar(evento.shiftKey); };
    else if (evento.key === 'Enter' && ferramenta === 'area' && !emCampo) acao = () => { cenaRef.current?.concluirArea(); };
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

  const ocupado = salvando || exportando;

  return (
    <div ref={raizRef} className="flex h-full min-h-[32rem] select-none flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Croqui</h1>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Ilustração sem escala · {nomeArquivo ?? 'Projeto não salvo em arquivo'}{pendente && ' · alterações não salvas'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoBarra texto rotulo="Novo" icone={FilePlus2} disabled={ocupado} onClick={() => solicitarSaida(() => carregar(criarDocumento(), null))} />
          <BotaoBarra texto rotulo="Abrir" icone={FolderOpen} disabled={ocupado} onClick={() => solicitarSaida(() => { void abrir(); })} />
          <BotaoBarra texto rotulo="Salvar" icone={Save} disabled={ocupado} onClick={() => { void salvar(); }} />
          <BotaoBarra texto rotulo="Salvar como" icone={SaveAll} disabled={ocupado} onClick={() => { void salvar(true); }} />
          <BotaoBarra texto rotulo="Exportar PNG" icone={ImageDown} disabled={ocupado} onClick={() => { void exportar('png'); }} />
          <BotaoBarra texto rotulo="PDF A4" icone={FileDown} disabled={ocupado} onClick={() => { void exportar('pdf'); }} />
        </div>
      </div>

      <div role="toolbar" aria-label="Ferramentas de desenho" className="flex flex-wrap items-center gap-2">
        <BotaoBarra texto rotulo="Selecionar" icone={MousePointer2} ativo={ferramenta === 'selecionar'} onClick={() => setFerramenta('selecionar')} />
        <BotaoBarra texto rotulo="Via" icone={Route} onClick={() => inserir('via')} />
        <BotaoBarra texto rotulo="Cruzamento em T" icone={Split} onClick={() => inserir('cruzamento-t')} />
        <BotaoBarra texto rotulo="Cruzamento" icone={Plus} onClick={() => inserir('cruzamento')} />
        <BotaoBarra texto rotulo="Área" icone={Pentagon} ativo={ferramenta === 'area'} onClick={() => { setSelecionadoId(null); setFerramenta('area'); }} />
        <BotaoBarra texto rotulo="Automóvel" icone={Car} onClick={() => inserir('automovel')} />
        <BotaoBarra texto rotulo="Poste" icone={UtilityPole} onClick={() => inserir('poste')} />
        <BotaoBarra texto rotulo="Cota" icone={Ruler} ativo={ferramenta === 'cota'} onClick={() => { setSelecionadoId(null); setFerramenta('cota'); }} />
        <Separator orientation="vertical" className="h-6" />
        <BotaoBarra rotulo="Desfazer (Ctrl+Z)" icone={Undo2} disabled={!historico.passado.length} onClick={desfazerAlteracao} />
        <BotaoBarra rotulo="Refazer (Ctrl+Y)" icone={Redo2} disabled={!historico.futuro.length} onClick={refazerAlteracao} />
        <Separator orientation="vertical" className="h-6" />
        <BotaoBarra rotulo="Aproximar" icone={ZoomIn} onClick={() => cenaRef.current?.aproximar(1.2)} />
        <BotaoBarra rotulo="Afastar" icone={ZoomOut} onClick={() => cenaRef.current?.aproximar(1 / 1.2)} />
        <BotaoBarra rotulo="Ajustar à folha" icone={Maximize} onClick={() => cenaRef.current?.ajustar()} />
        {ferramenta === 'cota' && <span className="text-sm text-muted-foreground">Clique no primeiro ponto e depois no segundo. Os pontos laranja vinculam a cota ao objeto.</span>}
        {ferramenta === 'area' && <span className="text-sm text-muted-foreground">Clique para marcar o contorno. Feche no primeiro ponto ou com Enter; Esc cancela.</span>}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-3">
        <CenaCroqui
          ref={cenaRef}
          documento={documento}
          ferramenta={ferramenta}
          selecionadoId={selecionadoId}
          onSelecionar={setSelecionadoId}
          onAlterar={alterar}
          onCriarArea={area => {
            alterar(adicionarObjeto(historicoRef.current.presente, area));
            setSelecionadoId(area.id);
            setFerramenta('selecionar');
          }}
          onCriarCota={cota => {
            alterar(adicionarObjeto(historicoRef.current.presente, cota));
            setSelecionadoId(cota.id);
            setFerramenta('selecionar');
          }}
        />
        <PainelCroqui
          documento={documento}
          selecionado={selecionado}
          onAlterarObjeto={alterarObjeto}
          onAlterarEnquadramento={enquadramento => alterar({ ...historicoRef.current.presente, enquadramento })}
          onDuplicar={duplicar}
          onExcluir={excluir}
        />
      </div>

      <AlertDialog open={exclusaoPendente !== null} onOpenChange={aberto => { if (!aberto) setExclusaoPendente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir objeto com cota vinculada?</AlertDialogTitle>
            <AlertDialogDescription>
              Há cota presa a este objeto. Você pode manter a cota com o ponto livre no mesmo lugar ou removê-la junto.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row sm:flex-wrap">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={() => { if (exclusaoPendente) remover(exclusaoPendente, false); }}>Remover cota junto</Button>
            <AlertDialogAction onClick={() => { if (exclusaoPendente) remover(exclusaoPendente, true); }}>Manter ponto livre</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
