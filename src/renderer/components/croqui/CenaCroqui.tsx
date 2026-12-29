import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import type { Layer as CamadaKonva } from 'konva/lib/Layer';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import type { Stage as PalcoKonva } from 'konva/lib/Stage';
import type { Transformer as TransformadorKonva } from 'konva/lib/shapes/Transformer';
import { ehAnotacao, FOLHAS_CROQUI, LIMITE_PONTOS_AREA, LIMITE_PONTOS_TRACADO } from '@shared/croqui/documento';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type { DocumentoCroqui, EstiloLinhaCroqui, ExtremidadeCota, ObjetoCroqui, PontoCroqui } from '@shared/types/croqui.types';
import { AlcasAnotacao, AlcasCruzamento, AlcasDetritos, AlcasFrenagem, AlcasLinha, AlcasPontos, AlcasVia, type InteracaoAlcas } from './Alcas';
import { caixaDoCredito, CamadaFundo, CreditoFundo, ID_FUNDO } from './CamadaFundo';
import { ESTILO_LINHA_NOVA } from './estilo';
import { comporFigura } from './exportacao';
import { Rotulo } from './formas';
import { aderir, listarApoios, type Apoios, type Guia } from './guias';
import { LimiteCena } from './LimiteCroqui';
import { FormaLegenda } from './formasAnotacoes';
import { ehElemento, extremidadeEm, listarAncoras, posicaoExtremidade, posicaoRotulo } from './geometria';
import { Circle, Group, Layer, Line, Rect, Stage, Transformer } from './konva';
import { ehPosicionado, ObjetoCena, type AcoesObjeto } from './ObjetoCena';
import { criarArea, criarBalao, criarCirculo, criarCota, criarSeta, criarSulcagem, criarTrajetoria, substituirObjeto } from './objetos';
import { SelecaoGrupo } from './SelecaoGrupo';
import { limitesDosObjetos, type Retangulo } from './transformacao';
import { useGestosCena } from './useGestosCena';
import { Vegetacao } from './Vegetacao';
import { identificacaoDesenhada } from './veiculos';

export type FerramentaCena = 'selecionar' | 'cota' | 'seta' | 'balao' | 'circulo' | 'area' | 'sulcagem' | 'trajetoria';

/** Ferramentas de dois cliques: o primeiro pode se prender a um objeto. */
export const FERRAMENTAS_DE_PONTO: readonly FerramentaCena[] = ['cota', 'seta', 'balao', 'circulo'];

/** Ferramentas que marcam uma sequência de pontos antes de criar o objeto. */
const TRACADOS: Partial<Record<FerramentaCena, { minimo: number; maximo: number; fechado: boolean }>> = {
  area: { minimo: 3, maximo: LIMITE_PONTOS_AREA, fechado: true },
  sulcagem: { minimo: 2, maximo: LIMITE_PONTOS_TRACADO, fechado: false },
  trajetoria: { minimo: 2, maximo: LIMITE_PONTOS_TRACADO, fechado: false },
};

export interface ControleCena {
  /** Figura em 300 ppp, sem controles de edição; o fundo entra somente se pedido e o recorte, na área usada. */
  exportar: (comFundo: boolean, opcoes?: { recortar?: boolean }) => Promise<Uint8Array>;
  ajustar: () => void;
  aproximar: (fator: number) => void;
  centroVisivel: () => PontoCroqui;
  /** Converte a posição na janela; `null` fora da folha. */
  pontoNaFolha: (clientX: number, clientY: number) => PontoCroqui | null;
  /** Traz o ponto para o meio da área, quando a folha está ampliada. */
  centralizar: (ponto: PontoCroqui) => void;
  /** O ponteiro está sobre o desenho. */
  sobPonteiro: () => boolean;
  /** Interrompe um arraste ou transformação sem registrar a alteração. */
  cancelarInteracao: () => boolean;
  /** Conclui a superfície ou o traçado em desenho; devolve `false` enquanto faltarem pontos. */
  concluirTracado: () => boolean;
}

interface Props {
  ref: Ref<ControleCena>;
  documento: DocumentoCroqui;
  ferramenta: FerramentaCena;
  selecionadosIds: readonly string[];
  /** Área de detritos em ajuste fragmento a fragmento. */
  fragmentosId: string | null;
  /** Modelo escolhido para a próxima medição. */
  estiloMedicao?: EstiloLinhaCroqui;
  onSelecionar: (ids: string[]) => void;
  onAlterar: (documento: DocumentoCroqui) => void;
  onCriar: (objeto: ObjetoCroqui) => void;
  onAjustarFragmentos: (id: string) => void;
}

const ALCANCE_ANCORA_PX = 14;
const ALCANCE_GUIA_PX = 6;
const ALCANCE_ESCALA = { minima: 0.08, maxima: 4 };
const MARGEM_FOLHA_PX = 16;

const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));

/** A folha não se desloca: fica centralizada enquanto couber e, ampliada, não se afasta das bordas da área. */
const prenderFolha = (posicao: number, areaPx: number, folhaPx: number) => folhaPx + 2 * MARGEM_FOLHA_PX <= areaPx
  ? (areaPx - folhaPx) / 2
  : limitar(posicao, areaPx - folhaPx - MARGEM_FOLHA_PX, MARGEM_FOLHA_PX);

/** Interação em curso: o documento mostrado e, no arraste nativo, o objeto que o Konva está movendo. */
interface Previa {
  documento: DocumentoCroqui;
  nativoId?: string;
}

export function CenaCroqui({
  ref, documento, ferramenta, selecionadosIds, fragmentosId, estiloMedicao,
  onSelecionar, onAlterar, onCriar, onAjustarFragmentos,
}: Props) {
  const folha = FOLHAS_CROQUI[documento.enquadramento];
  const areaRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<PalcoKonva>(null);
  const cenaRef = useRef<CamadaKonva>(null);
  const fundoRef = useRef<CamadaKonva>(null);
  const creditoRef = useRef<CamadaKonva>(null);
  const transformadorRef = useRef<TransformadorKonva>(null);
  const transformadorGrupoRef = useRef<TransformadorKonva>(null);
  const acoesRef = useRef<AcoesObjeto | null>(null);
  const emArrasteRef = useRef<NoKonva | null>(null);
  const canceladoRef = useRef(false);
  const [falha, setFalha] = useState<Error | null>(null);
  if (falha) throw falha;
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [vista, setVista] = useState({ escala: 0.4, x: 0, y: 0 });
  // Estado durante o arraste: as cotas acompanham e só o resultado final entra no histórico.
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [guias, setGuias] = useState<Guia[]>([]);
  /** Calculados no primeiro movimento de cada arraste. */
  const apoiosRef = useRef<Apoios | null>(null);
  const [primeiroPonto, setPrimeiroPonto] = useState<ExtremidadeCota | null>(null);
  const [cursor, setCursor] = useState<PontoCroqui | null>(null);
  const [tracado, setTracado] = useState<PontoCroqui[]>([]);
  // A imagem chega depois do documento; as alças do fundo só podem ser ligadas quando o nó existe.
  const [cargasFundo, setCargasFundo] = useState(0);
  const aoCarregarFundo = useCallback(() => setCargasFundo(valor => valor + 1), []);

  const visivel = previa?.documento ?? documento;
  const selecionando = ferramenta === 'selecionar';
  const selecionados = useMemo(() => {
    const ids = new Set(selecionadosIds);
    return documento.objetos.filter(objeto => ids.has(objeto.id));
  }, [documento, selecionadosIds]);
  const livres = useMemo(() => new Set(selecionados.filter(objeto => !objeto.bloqueado).map(objeto => objeto.id)), [selecionados]);
  /** Objeto que mostra alças próprias: somente quando é o único selecionado. */
  const unico = selecionados.length === 1 && !selecionados[0].bloqueado ? selecionados[0] : undefined;
  const emGrupo = selecionando && (livres.size > 1
    || selecionados.some(objeto => objeto.tipo === 'detritos' && livres.has(objeto.id) && objeto.id !== fragmentosId));
  const selecionado = unico && visivel.objetos.find(objeto => objeto.id === unico.id);
  const unidadePx = 1 / vista.escala;
  const tolerancia = ALCANCE_ANCORA_PX * unidadePx;

  useEffect(() => {
    const elemento = areaRef.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      setArea({ largura: Math.floor(entrada.contentRect.width), altura: Math.floor(entrada.contentRect.height) });
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const ajustar = useCallback(() => {
    if (!area.largura || !area.altura) return;
    const escala = Math.max(ALCANCE_ESCALA.minima, Math.min(
      (area.largura - 2 * MARGEM_FOLHA_PX) / folha.largura, (area.altura - 2 * MARGEM_FOLHA_PX) / folha.altura,
    ));
    setVista({ escala, x: (area.largura - folha.largura * escala) / 2, y: (area.altura - folha.altura * escala) / 2 });
  }, [area.largura, area.altura, folha.largura, folha.altura]);

  useEffect(ajustar, [ajustar]);

  useEffect(() => { setPrimeiroPonto(null); setTracado([]); setCursor(null); }, [ferramenta, documento.id]);
  useEffect(() => { setPrevia(null); }, [documento]);

  const gestos = useGestosCena({ palcoRef, cenaRef, documento, selecionando, selecionadosIds, onSelecionar });

  // Depende do documento registrado, não da prévia, para não reanexar a cada quadro do arraste.
  useEffect(() => {
    const transformador = transformadorRef.current;
    if (!transformador) return;
    const alvo = unico && ehPosicionado(unico) && selecionando ? cenaRef.current?.findOne(`#${unico.id}`) : undefined;
    // Sem objeto selecionado, o fundo destravado recebe as alças.
    const fundoLivre = documento.fundo && documento.fundo.visivel && !documento.fundo.bloqueado;
    const no = !selecionados.length && selecionando && fundoLivre ? fundoRef.current?.findOne(`#${ID_FUNDO}`) : alvo;
    transformador.nodes(no ? [no] : []);
    transformador.getLayer()?.batchDraw();
  }, [documento, selecionados, unico, selecionando, cargasFundo]);

  const aproximarEm = useCallback((fator: number, alvo: PontoCroqui) => {
    setVista(atual => {
      const escala = limitar(atual.escala * fator, ALCANCE_ESCALA.minima, ALCANCE_ESCALA.maxima);
      const razao = escala / atual.escala;
      return {
        escala,
        x: prenderFolha(alvo.x - (alvo.x - atual.x) * razao, area.largura, folha.largura * escala),
        y: prenderFolha(alvo.y - (alvo.y - atual.y) * razao, area.altura, folha.altura * escala),
      };
    });
  }, [area.largura, area.altura, folha.largura, folha.altura]);

  const concluirTracado = useCallback(() => {
    const regra = TRACADOS[ferramenta];
    if (!regra || tracado.length < regra.minimo) return false;
    setTracado([]);
    onCriar(ferramenta === 'area' ? criarArea(tracado)
      : ferramenta === 'trajetoria' ? criarTrajetoria(tracado, documento) : criarSulcagem(tracado, documento));
    return true;
  }, [ferramenta, tracado, documento, onCriar]);

  useImperativeHandle(ref, () => ({
    concluirTracado,
    ajustar,
    sobPonteiro: () => areaRef.current?.matches(':hover') ?? false,
    aproximar: fator => aproximarEm(fator, { x: area.largura / 2, y: area.altura / 2 }),
    centroVisivel: () => ({
      x: limitar((area.largura / 2 - vista.x) / vista.escala, 0, folha.largura),
      y: limitar((area.altura / 2 - vista.y) / vista.escala, 0, folha.altura),
    }),
    pontoNaFolha: (clientX, clientY) => {
      const quadro = palcoRef.current?.container().getBoundingClientRect();
      if (!quadro) return null;
      const x = (clientX - quadro.left - vista.x) / vista.escala;
      const y = (clientY - quadro.top - vista.y) / vista.escala;
      return x >= 0 && y >= 0 && x <= folha.largura && y <= folha.altura ? { x, y } : null;
    },
    centralizar: ponto => setVista(atual => ({
      ...atual,
      x: prenderFolha(area.largura / 2 - ponto.x * atual.escala, area.largura, folha.largura * atual.escala),
      y: prenderFolha(area.altura / 2 - ponto.y * atual.escala, area.altura, folha.altura * atual.escala),
    })),
    cancelarInteracao: () => {
      if (gestos.cancelar()) return true;
      const transformador = [transformadorRef.current, transformadorGrupoRef.current].find(item => item?.isTransforming());
      const no = emArrasteRef.current;
      if (transformador) {
        canceladoRef.current = true;
        transformador.stopTransform();
        return true;
      }
      if (no) {
        canceladoRef.current = true;
        no.stopDrag();
        return true;
      }
      if (primeiroPonto || tracado.length) {
        setPrimeiroPonto(null);
        setTracado([]);
        return true;
      }
      return false;
    },
    exportar: async (comFundo, opcoes) => {
      const camada = cenaRef.current;
      const palco = palcoRef.current;
      if (!camada || !palco) throw new Error('A área de desenho ainda não está pronta.');
      const fundo = comFundo && documento.fundo ? fundoRef.current?.findOne(`#${ID_FUNDO}`) : undefined;
      if (comFundo && documento.fundo && !fundo) throw new Error('A imagem de fundo ainda está carregando. Tente novamente.');
      const camadas = fundo && fundoRef.current ? [fundoRef.current, camada] : [camada];
      const credito = fundo && documento.fundo ? caixaDoCredito(documento.fundo.credito, folha.largura) : null;
      const escala = palco.scaleX();
      const posicao = palco.position();
      const fundoVisivel = fundo?.visible();
      palco.scale({ x: 1, y: 1 });
      palco.position({ x: 0, y: 0 });
      // A visibilidade na edição não decide o que é exportado.
      fundo?.visible(true);
      creditoRef.current?.visible(true);
      const desenhar = (item: CamadaKonva) => item.toCanvas({
        x: 0, y: 0, width: folha.largura, height: folha.altura, pixelRatio: folha.larguraPx / folha.largura,
      });
      let origens: HTMLCanvasElement[];
      let telaCredito: HTMLCanvasElement | null;
      try {
        origens = camadas.map(desenhar);
        telaCredito = credito && creditoRef.current ? desenhar(creditoRef.current) : null;
      } finally {
        fundo?.visible(fundoVisivel ?? true);
        creditoRef.current?.visible(documento.fundo?.visivel ?? false);
        palco.scale({ x: escala, y: escala });
        palco.position(posicao);
      }
      return comporFigura({
        camadas: origens,
        credito: credito && telaCredito ? { tela: telaCredito, ...credito } : null,
        orientacao: documento.enquadramento,
        recortar: opcoes?.recortar ?? false,
      });
    },
  }), [concluirTracado, ajustar, aproximarEm, area, vista, folha, primeiroPonto, tracado, documento.fundo, documento.enquadramento, gestos]);

  const ponteiro = (): PontoCroqui | null => palcoRef.current?.getRelativePointerPosition() ?? null;

  const marcarPar = (ponto: PontoCroqui) => {
    const extremidade = extremidadeEm(ponto, documento.objetos, tolerancia);
    if (!primeiroPonto) { setPrimeiroPonto(extremidade); return; }
    const inicio = posicaoExtremidade(primeiroPonto, documento.objetos);
    const distancia = Math.hypot(ponto.x - inicio.x, ponto.y - inicio.y);
    if (distancia <= tolerancia) return;
    setPrimeiroPonto(null);
    if (ferramenta === 'balao') onCriar(criarBalao(primeiroPonto, ponto));
    else if (ferramenta === 'circulo') onCriar(criarCirculo(primeiroPonto, distancia));
    else onCriar(ferramenta === 'seta' ? criarSeta(primeiroPonto, extremidade, ESTILO_LINHA_NOVA) : criarCota(primeiroPonto, extremidade, estiloMedicao));
  };

  /** A superfície fecha no primeiro ponto; o traçado aberto termina ao clicar de novo no último. */
  const marcarPonto = (ponto: PontoCroqui, regra: { maximo: number; fechado: boolean }) => {
    const alvo = regra.fechado ? tracado[0] : tracado[tracado.length - 1];
    if (alvo && Math.hypot(ponto.x - alvo.x, ponto.y - alvo.y) <= tolerancia) {
      concluirTracado();
      return;
    }
    const ultimo = tracado[tracado.length - 1];
    if (tracado.length >= regra.maximo || (ultimo && Math.hypot(ponto.x - ultimo.x, ponto.y - ultimo.y) <= tolerancia / 2)) return;
    setTracado([...tracado, ponto]);
  };

  const aoPressionar = (evento: KonvaEventObject<MouseEvent>) => {
    if (evento.evt.button !== 0) return;
    if (FERRAMENTAS_DE_PONTO.includes(ferramenta)) {
      const ponto = ponteiro();
      if (ponto) marcarPar(ponto);
      return;
    }
    const regra = TRACADOS[ferramenta];
    if (regra) {
      const ponto = ponteiro();
      if (ponto) marcarPonto(ponto, regra);
    }
  };

  const iniciarArraste = (evento: KonvaEventObject<DragEvent>) => {
    emArrasteRef.current = evento.target;
    canceladoRef.current = false;
    apoiosRef.current = null;
  };

  const aderirConjunto = (evento: KonvaEventObject<DragEvent>, caixa: Retangulo, ids: ReadonlySet<string>, origem: PontoCroqui) => {
    const no = evento.target;
    let novas: Guia[] = [];
    // Alt move livremente.
    if (!evento.evt.altKey) {
      apoiosRef.current ??= listarApoios(documento, ids);
      const movida = { ...caixa, x: caixa.x + no.x() - origem.x, y: caixa.y + no.y() - origem.y };
      const ajuste = aderir(movida, apoiosRef.current, ALCANCE_GUIA_PX * unidadePx);
      no.position({ x: no.x() + ajuste.dx, y: no.y() + ajuste.dy });
      novas = ajuste.guias;
    }
    setGuias(atuais => atuais.length || novas.length ? novas : atuais);
  };

  /** Encerra a interação; devolve `false` quando ela foi cancelada com Esc. */
  const encerrarArraste = (restaurar: () => void) => {
    emArrasteRef.current = null;
    setGuias([]);
    if (!canceladoRef.current) return true;
    canceladoRef.current = false;
    restaurar();
    setPrevia(null);
    return false;
  };

  /** O objeto sob o ponteiro dentro da caixa do grupo, procurado na camada do desenho. */
  const objetoSobPonteiro = () => {
    const ponto = palcoRef.current?.getPointerPosition();
    return ponto ? cenaRef.current?.getIntersection(ponto)?.findAncestor('.objeto', true)?.id() : undefined;
  };

  const substituir = (objeto: ObjetoCroqui) => onAlterar(substituirObjeto(documento, objeto));
  useLayoutEffect(() => {
    acoesRef.current = {
      documento: () => documento,
      selecionar: (evento, id) => {
        if (selecionando && evento.evt.button === 0) onSelecionar([id]);
      },
      iniciarArraste,
      aderir: (evento, objeto, origem) => {
        const caixa = limitesDosObjetos([objeto], documento);
        if (caixa) aderirConjunto(evento, caixa, new Set([objeto.id]), origem);
      },
      iniciarTransformacao: () => { canceladoRef.current = false; },
      encerrar: encerrarArraste,
      previa: objeto => setPrevia({ documento: substituirObjeto(documento, objeto), nativoId: objeto.id }),
      alterar: substituir,
      reanexar: () => transformadorRef.current?.forceUpdate(),
    };
  });

  const original = unico;
  const interacao: InteracaoAlcas = {
    unidadePx,
    iniciar: iniciarArraste,
    previa: objeto => setPrevia({ documento: substituirObjeto(documento, objeto) }),
    concluir: (restaurar, resultado) => {
      if (encerrarArraste(restaurar)) substituir(resultado());
    },
    alterar: substituir,
  };
  // Contornos de quem está selecionado sem alças próprias: conjuntos e objetos travados.
  const contornados = selecionados.length > 1 || selecionados.some(objeto => objeto.bloqueado) ? selecionadosIds : [];
  const mostrarAncoras = FERRAMENTAS_DE_PONTO.includes(ferramenta) || Boolean(selecionado && ehAnotacao(selecionado));
  const proporcional = Boolean(selecionado && ehElemento(selecionado) && ELEMENTOS_CROQUI[selecionado.tipo].proporcional);

  return (
    <div ref={areaRef} className="relative h-full min-h-0 w-full overflow-hidden rounded-md border bg-muted">
      <div
        className="absolute inset-0"
        onMouseDownCapture={evento => {
          // Sem isto o navegador seleciona textos da interface e o arraste seguinte vira um arraste nativo,
          // que interrompe o desenho. Também impede que o clique roube o foco do campo da medida.
          evento.preventDefault();
          window.getSelection()?.removeAllRanges();
          // Como o padrão foi impedido, o campo em edição é liberado aqui para os atalhos valerem no desenho.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          gestos.aoPressionar(evento);
        }}
      >
        <Stage
          ref={palcoRef}
          width={area.largura}
          height={area.altura}
          x={vista.x}
          y={vista.y}
          scaleX={vista.escala}
          scaleY={vista.escala}
          onMouseDown={aoPressionar}
          onMouseMove={() => { if (primeiroPonto || tracado.length) setCursor(ponteiro()); }}
          onWheel={evento => {
            evento.evt.preventDefault();
            const alvo = palcoRef.current?.getPointerPosition();
            if (alvo) aproximarEm(evento.evt.deltaY < 0 ? 1.1 : 1 / 1.1, alvo);
          }}
        >
          <LimiteCena onFalha={setFalha}>
            <Layer listening={false}>
              <Rect width={folha.largura} height={folha.altura} fill="#ffffff" shadowColor="#000000" shadowOpacity={0.2} shadowBlur={16} />
            </Layer>

            <Layer ref={fundoRef}>
              {documento.fundo && (
                <CamadaFundo
                  fundo={documento.fundo}
                  recurso={documento.recursos?.find(item => item.id === documento.fundo?.recursoId)}
                  editavel={selecionando && documento.fundo.visivel && !documento.fundo.bloqueado}
                  onCarregar={aoCarregarFundo}
                  onSelecionar={() => onSelecionar([])}
                  onIniciar={() => { canceladoRef.current = false; }}
                  onArrastar={iniciarArraste}
                  encerrar={encerrarArraste}
                  onAlterar={fundo => onAlterar({ ...documento, fundo })}
                  reanexar={() => transformadorRef.current?.forceUpdate()}
                />
              )}
            </Layer>

            <Layer ref={cenaRef}>
              <Vegetacao objetos={visivel.objetos} />
              {visivel.objetos.map(objeto => (
                <ObjetoCena
                  key={objeto.id}
                  // Quem o Konva está arrastando é desenhado como registrado, para não se mover duas vezes.
                  objeto={previa?.nativoId === objeto.id ? documento.objetos.find(item => item.id === objeto.id) ?? objeto : objeto}
                  objetos={ehAnotacao(objeto) ? visivel.objetos : undefined}
                  selecionando={selecionando}
                  acoes={acoesRef}
                />
              ))}
              {visivel.objetos.map(objeto => {
                const posicao = 'rotulo' in objeto && objeto.rotulo ? posicaoRotulo(objeto, visivel.objetos) : null;
                return posicao ? <Rotulo key={objeto.id} {...posicao} texto={identificacaoDesenhada(objeto)} /> : null;
              })}
              {documento.legenda?.visivel && (
                <Group
                  name="legenda"
                  x={documento.legenda.x}
                  y={documento.legenda.y}
                  draggable={selecionando}
                  onMouseDown={evento => { if (selecionando && evento.evt.button === 0) onSelecionar([]); }}
                  onDragStart={iniciarArraste}
                  onDragEnd={evento => {
                    const no = evento.target;
                    const { legenda } = documento;
                    if (!legenda || !encerrarArraste(() => no.position({ x: legenda.x, y: legenda.y }))) return;
                    onAlterar({ ...documento, legenda: { ...legenda, x: no.x(), y: no.y() } });
                  }}
                >
                  <FormaLegenda documento={visivel} />
                </Group>
              )}
            </Layer>

            <Layer ref={creditoRef} listening={false} visible={documento.fundo?.visivel ?? false}>
              {documento.fundo && <CreditoFundo credito={documento.fundo.credito} largura={folha.largura} altura={folha.altura} />}
            </Layer>

            <Layer>
              <Rect width={folha.largura} height={folha.altura} stroke="#64748b" strokeWidth={unidadePx} dash={[6 * unidadePx, 4 * unidadePx]} listening={false} />

              {mostrarAncoras && listarAncoras(visivel.objetos).map(ancora => (
                <Circle key={`${ancora.objetoId}-${ancora.ancora}`} x={ancora.x} y={ancora.y} radius={4 * unidadePx} fill="#f97316" listening={false} />
              ))}

              {primeiroPonto && (() => {
                const inicio = posicaoExtremidade(primeiroPonto, documento.objetos);
                const fim = cursor ?? inicio;
                return <>
                  <Line points={[inicio.x, inicio.y, fim.x, fim.y]} stroke="#2563eb" strokeWidth={2 * unidadePx} dash={[8 * unidadePx, 6 * unidadePx]} listening={false} />
                  <Circle x={inicio.x} y={inicio.y} radius={6 * unidadePx} fill="#2563eb" listening={false} />
                </>;
              })()}

              {tracado.length > 0 && <>
                <Line points={[...tracado, cursor ?? tracado[tracado.length - 1]].flatMap(p => [p.x, p.y])} stroke="#2563eb" strokeWidth={2 * unidadePx} dash={[8 * unidadePx, 6 * unidadePx]} listening={false} />
                {tracado.map((ponto, i) => {
                  const fecha = i === (ferramenta === 'area' ? 0 : tracado.length - 1);
                  return <Circle key={i} {...ponto} radius={(fecha ? 8 : 4) * unidadePx} fill="#2563eb" listening={false} />;
                })}
              </>}

              {contornados.map(id => {
                const objeto = visivel.objetos.find(item => item.id === id);
                const caixa = objeto && limitesDosObjetos([objeto], visivel);
                return caixa ? (
                  <Rect key={id} x={caixa.x} y={caixa.y} width={caixa.largura} height={caixa.altura} listening={false}
                    stroke={objeto.bloqueado ? '#71717a' : '#60a5fa'} strokeWidth={unidadePx}
                    dash={[4 * unidadePx, 3 * unidadePx]} dashEnabled={objeto.bloqueado === true} />
                ) : null;
              })}

              {guias.map(({ eixo, posicao }) => (
                <Line key={eixo} points={eixo === 'x' ? [posicao, 0, posicao, folha.altura] : [0, posicao, folha.largura, posicao]}
                  stroke="#db2777" strokeWidth={unidadePx} listening={false} />
              ))}

              {gestos.retangulo && (
                <Rect x={gestos.retangulo.x} y={gestos.retangulo.y} width={gestos.retangulo.largura} height={gestos.retangulo.altura}
                  fill="rgba(37, 99, 235, 0.12)" stroke="#2563eb" strokeWidth={unidadePx} listening={false} />
              )}

              {selecionando && selecionado?.tipo === 'via' && original?.tipo === 'via' && <AlcasVia original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'cruzamento' && original?.tipo === 'cruzamento' && <AlcasCruzamento original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'area' && original?.tipo === 'area' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'sulcagem' && original?.tipo === 'sulcagem' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'trajetoria' && original?.tipo === 'trajetoria' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'frenagem' && original?.tipo === 'frenagem' && <AlcasFrenagem original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && !emGrupo && selecionado?.tipo === 'detritos' && original?.tipo === 'detritos' && <AlcasDetritos original={original} atual={selecionado} interacao={interacao} />}
              {selecionando && selecionado?.tipo === 'linha' && original?.tipo === 'linha' && <AlcasLinha original={original} atual={selecionado} objetos={documento.objetos} interacao={interacao} />}
              {selecionando && selecionado && original && ehAnotacao(selecionado) && ehAnotacao(original) && (
                <AlcasAnotacao original={original} atual={selecionado} objetos={visivel.objetos} tolerancia={tolerancia} interacao={interacao} />
              )}

              {emGrupo && (
                <SelecaoGrupo
                  documento={documento}
                  ids={livres}
                  escala={vista.escala}
                  transformadorRef={transformadorGrupoRef}
                  onPrevia={resultado => setPrevia(resultado && { documento: resultado })}
                  onAlterar={onAlterar}
                  iniciarArraste={iniciarArraste}
                  aderir={aderirConjunto}
                  iniciarTransformacao={() => { canceladoRef.current = false; }}
                  encerrar={encerrarArraste}
                  onClique={evento => {
                    if (evento.evt.button !== 0 || evento.evt.shiftKey) return;
                    const id = objetoSobPonteiro();
                    if (id) onSelecionar([id]);
                  }}
                  onDuploClique={() => {
                    if (selecionados.length === 1 && selecionados[0].tipo === 'detritos') onAjustarFragmentos(selecionados[0].id);
                  }}
                />
              )}

              <Transformer
                ref={transformadorRef}
                flipEnabled={false}
                keepRatio={proporcional || !selecionados.length}
                enabledAnchors={proporcional || !selecionados.length ? ['top-left', 'top-right', 'bottom-left', 'bottom-right'] : undefined}
                rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
                rotationSnapTolerance={4}
                anchorStroke="#2563eb"
                borderStroke="#2563eb"
              />
            </Layer>
          </LimiteCena>
        </Stage>
      </div>
    </div>
  );
}
