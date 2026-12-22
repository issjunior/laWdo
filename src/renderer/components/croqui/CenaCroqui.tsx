import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Layer as CamadaKonva } from 'konva/lib/Layer';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import type { Stage as PalcoKonva } from 'konva/lib/Stage';
import type { Transformer as TransformadorKonva } from 'konva/lib/shapes/Transformer';
import { ehAnotacao, FOLHAS_CROQUI, LIMITE_PONTOS_AREA, LIMITE_PONTOS_TRACADO } from '@shared/croqui/documento';
import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type {
  AnotacaoCroqui, DocumentoCroqui, ElementoCroqui, ExtremidadeCota, ObjetoCroqui, PinturaCroqui, PontoCroqui, TextoCroqui,
} from '@shared/types/croqui.types';
import { AlcasAnotacao, AlcasCruzamento, AlcasDetritos, AlcasFrenagem, AlcasLinha, AlcasPontos, AlcasVia, type InteracaoAlcas } from './Alcas';
import { desenharCruzamento } from './cruzamento';
import { FormaArea, FormaCota, FormaDetritos, FormaFrenagem, FormaLinha, FormaPintura, FormaPista, FormaSulcagem, Rotulo } from './formas';
import { FormaElemento } from './formasElementos';
import { CamadaFundo, CreditoFundo, ID_FUNDO } from './CamadaFundo';
import { FormaBalao, FormaCirculo, FormaLegenda, FormaSeta, FormaTexto, FormaTrajetoria, textoDoBalao } from './formasAnotacoes';
import { ehElemento, extremidadeEm, listarAncoras, posicaoExtremidade, posicaoRotulo, posicaoTexto } from './geometria';
import { Circle, Group, Layer, Line, Rect, Stage, Transformer } from './konva';
import { criarArea, criarBalao, criarCirculo, criarCota, criarSeta, criarSulcagem, criarTrajetoria, deslocarObjeto, substituirObjeto } from './objetos';
import { desenharVia } from './pista';
import { moverPintura, normalizarAngulo } from './vinculos';

export type FerramentaCena = 'selecionar' | 'cota' | 'seta' | 'balao' | 'circulo' | 'area' | 'sulcagem' | 'trajetoria';

/** Ferramentas de dois cliques: o primeiro pode se prender a um objeto. */
export const FERRAMENTAS_DE_PONTO: readonly FerramentaCena[] = ['cota', 'seta', 'balao', 'circulo'];

/** Ferramentas que marcam uma sequência de pontos antes de criar o objeto. */
const TRACADOS: Partial<Record<FerramentaCena, { minimo: number; maximo: number; fechado: boolean }>> = {
  area: { minimo: 3, maximo: LIMITE_PONTOS_AREA, fechado: true },
  sulcagem: { minimo: 2, maximo: LIMITE_PONTOS_TRACADO, fechado: false },
  trajetoria: { minimo: 2, maximo: LIMITE_PONTOS_TRACADO, fechado: false },
};

function FormaLivre({ objeto }: { objeto: ObjetoCroqui }) {
  switch (objeto.tipo) {
    case 'via': return <FormaPista desenho={desenharVia(objeto)} />;
    case 'cruzamento': return <FormaPista desenho={desenharCruzamento(objeto)} />;
    case 'area': return <FormaArea area={objeto} />;
    case 'frenagem': return <FormaFrenagem marca={objeto} />;
    case 'sulcagem': return <FormaSulcagem sulcagem={objeto} />;
    case 'detritos': return <FormaDetritos detritos={objeto} />;
    case 'linha': return <FormaLinha linha={objeto} />;
    case 'trajetoria': return <FormaTrajetoria trajetoria={objeto} />;
    default: return null;
  }
}

export interface ControleCena {
  /** Figura do enquadramento em 300 ppp, sem controles de edição; o fundo entra somente se pedido. */
  exportar: (comFundo: boolean) => Promise<Uint8Array>;
  ajustar: () => void;
  aproximar: (fator: number) => void;
  centroVisivel: () => PontoCroqui;
  /** Interrompe um arraste ou transformação sem registrar a alteração. */
  cancelarInteracao: () => boolean;
  /** Conclui a superfície ou o traçado em desenho; devolve `false` enquanto faltarem pontos. */
  concluirTracado: () => boolean;
}

interface Props {
  ref: Ref<ControleCena>;
  documento: DocumentoCroqui;
  ferramenta: FerramentaCena;
  selecionadoId: string | null;
  onSelecionar: (id: string | null) => void;
  onAlterar: (documento: DocumentoCroqui) => void;
  onCriar: (objeto: ObjetoCroqui) => void;
}

const ALCANCE_ANCORA_PX = 14;
const ALCANCE_ESCALA = { minima: 0.08, maxima: 4 };

const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));

/** Objetos com posição, rotação e tamanho próprios, que aceitam as alças de transformação. */
type Posicionado = ElementoCroqui | PinturaCroqui;
const ehPosicionado = (objeto: ObjetoCroqui): objeto is Posicionado => ehElemento(objeto) || (objeto.tipo === 'pintura' && !objeto.vinculo);

function Anotacao({ anotacao, objetos }: { anotacao: AnotacaoCroqui; objetos: ObjetoCroqui[] }) {
  if (anotacao.tipo === 'balao') {
    return <FormaBalao ponta={posicaoExtremidade(anotacao.alvo, objetos)} x={anotacao.x} y={anotacao.y} texto={textoDoBalao(anotacao, objetos)} />;
  }
  if (anotacao.tipo === 'circulo') {
    return <FormaCirculo centro={posicaoExtremidade(anotacao.centro, objetos)} raio={anotacao.raio} tracejado={anotacao.tracejado}
      texto={anotacao.texto} posicaoTexto={posicaoTexto(anotacao, objetos)} />;
  }
  const Forma = anotacao.tipo === 'cota' ? FormaCota : FormaSeta;
  return <Forma inicio={posicaoExtremidade(anotacao.inicio, objetos)} fim={posicaoExtremidade(anotacao.fim, objetos)}
    texto={anotacao.texto} posicaoTexto={posicaoTexto(anotacao, objetos)} />;
}

function elementoDoNo(elemento: Posicionado, no: NoKonva): Posicionado {
  return {
    ...elemento,
    x: no.x(),
    y: no.y(),
    rotacao: normalizarAngulo(no.rotation()),
    comprimento: limitar(elemento.comprimento * Math.abs(no.scaleX()), 10, 2000),
    largura: limitar(elemento.largura * Math.abs(no.scaleY()), 10, 2000),
  };
}

export function CenaCroqui({ ref, documento, ferramenta, selecionadoId, onSelecionar, onAlterar, onCriar }: Props) {
  const folha = FOLHAS_CROQUI[documento.enquadramento];
  const areaRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<PalcoKonva>(null);
  const cenaRef = useRef<CamadaKonva>(null);
  const fundoRef = useRef<CamadaKonva>(null);
  const creditoRef = useRef<CamadaKonva>(null);
  const transformadorRef = useRef<TransformadorKonva>(null);
  const emArrasteRef = useRef<NoKonva | null>(null);
  const canceladoRef = useRef(false);
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [vista, setVista] = useState({ escala: 0.4, x: 0, y: 0 });
  // Estado durante o arraste: as cotas acompanham e só o resultado final entra no histórico.
  const [previa, setPrevia] = useState<ObjetoCroqui | null>(null);
  const [primeiroPonto, setPrimeiroPonto] = useState<ExtremidadeCota | null>(null);
  const [cursor, setCursor] = useState<PontoCroqui | null>(null);
  const [tracado, setTracado] = useState<PontoCroqui[]>([]);
  // A imagem chega depois do documento; as alças do fundo só podem ser ligadas quando o nó existe.
  const [cargasFundo, setCargasFundo] = useState(0);
  const aoCarregarFundo = useCallback(() => setCargasFundo(valor => valor + 1), []);

  const visivel = previa ? substituirObjeto(documento, previa) : documento;
  const selecionado = visivel.objetos.find(objeto => objeto.id === selecionadoId);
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
    const escala = Math.max(ALCANCE_ESCALA.minima, Math.min((area.largura - 32) / folha.largura, (area.altura - 32) / folha.altura));
    setVista({ escala, x: (area.largura - folha.largura * escala) / 2, y: (area.altura - folha.altura * escala) / 2 });
  }, [area.largura, area.altura, folha.largura, folha.altura]);

  useEffect(ajustar, [ajustar]);

  useEffect(() => { setPrimeiroPonto(null); setTracado([]); setCursor(null); }, [ferramenta, documento.id]);
  useEffect(() => { setPrevia(null); }, [documento]);

  // Depende do documento registrado, não da prévia, para não reanexar a cada quadro do arraste.
  useEffect(() => {
    const transformador = transformadorRef.current;
    if (!transformador) return;
    const alvo = documento.objetos.find(objeto => objeto.id === selecionadoId);
    const posicionado = alvo ? ehPosicionado(alvo) : false;
    let no = posicionado && ferramenta === 'selecionar' ? cenaRef.current?.findOne(`#${selecionadoId}`) : undefined;
    // Sem objeto selecionado, o fundo destravado recebe as alças.
    const fundoLivre = documento.fundo && documento.fundo.visivel && !documento.fundo.bloqueado;
    if (!selecionadoId && ferramenta === 'selecionar' && fundoLivre) no = fundoRef.current?.findOne(`#${ID_FUNDO}`);
    transformador.nodes(no ? [no] : []);
    transformador.getLayer()?.batchDraw();
  }, [documento, selecionadoId, ferramenta, cargasFundo]);

  const aproximarEm = useCallback((fator: number, alvo: PontoCroqui) => {
    setVista(atual => {
      const escala = limitar(atual.escala * fator, ALCANCE_ESCALA.minima, ALCANCE_ESCALA.maxima);
      const razao = escala / atual.escala;
      return { escala, x: alvo.x - (alvo.x - atual.x) * razao, y: alvo.y - (alvo.y - atual.y) * razao };
    });
  }, []);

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
    aproximar: fator => aproximarEm(fator, { x: area.largura / 2, y: area.altura / 2 }),
    centroVisivel: () => ({
      x: limitar((area.largura / 2 - vista.x) / vista.escala, 0, folha.largura),
      y: limitar((area.altura / 2 - vista.y) / vista.escala, 0, folha.altura),
    }),
    cancelarInteracao: () => {
      const transformador = transformadorRef.current;
      const no = emArrasteRef.current;
      if (transformador?.isTransforming()) {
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
    exportar: async comFundo => {
      const camada = cenaRef.current;
      const palco = palcoRef.current;
      if (!camada || !palco) throw new Error('A área de desenho ainda não está pronta.');
      const fundo = comFundo && documento.fundo ? fundoRef.current?.findOne(`#${ID_FUNDO}`) : undefined;
      if (comFundo && documento.fundo && !fundo) throw new Error('A imagem de fundo ainda está carregando. Tente novamente.');
      const camadas = fundo && fundoRef.current && creditoRef.current ? [fundoRef.current, camada, creditoRef.current] : [camada];
      const escala = palco.scaleX();
      const posicao = palco.position();
      const fundoVisivel = fundo?.visible();
      palco.scale({ x: 1, y: 1 });
      palco.position({ x: 0, y: 0 });
      // A visibilidade na edição não decide o que é exportado.
      fundo?.visible(true);
      creditoRef.current?.visible(true);
      let origens: HTMLCanvasElement[];
      try {
        origens = camadas.map(item => item.toCanvas({ x: 0, y: 0, width: folha.largura, height: folha.altura, pixelRatio: folha.larguraPx / folha.largura }));
      } finally {
        fundo?.visible(fundoVisivel ?? true);
        creditoRef.current?.visible(documento.fundo?.visivel ?? false);
        palco.scale({ x: escala, y: escala });
        palco.position(posicao);
      }
      const destino = document.createElement('canvas');
      destino.width = folha.larguraPx;
      destino.height = folha.alturaPx;
      const contexto = destino.getContext('2d');
      if (!contexto) throw new Error('Não foi possível gerar a figura.');
      contexto.fillStyle = '#ffffff';
      contexto.fillRect(0, 0, destino.width, destino.height);
      origens.forEach(origem => contexto.drawImage(origem, 0, 0));
      const imagem = await new Promise<Blob | null>(resolver => destino.toBlob(resolver, 'image/png'));
      if (!imagem) throw new Error('Não foi possível gerar a figura.');
      return new Uint8Array(await imagem.arrayBuffer());
    },
  }), [concluirTracado, ajustar, aproximarEm, area, vista, folha, primeiroPonto, tracado, documento.fundo]);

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
    else onCriar(ferramenta === 'seta' ? criarSeta(primeiroPonto, extremidade) : criarCota(primeiroPonto, extremidade));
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
      return;
    }
    if (evento.target === evento.target.getStage()) onSelecionar(null);
  };

  const selecionar = (evento: KonvaEventObject<MouseEvent>, id: string) => {
    if (ferramenta === 'selecionar' && evento.evt.button === 0) onSelecionar(id);
  };

  const iniciarArraste = (evento: KonvaEventObject<DragEvent>) => {
    emArrasteRef.current = evento.target;
    canceladoRef.current = false;
  };

  /** Encerra a interação; devolve `false` quando ela foi cancelada com Esc. */
  const encerrarArraste = (restaurar: () => void) => {
    emArrasteRef.current = null;
    if (!canceladoRef.current) return true;
    canceladoRef.current = false;
    restaurar();
    setPrevia(null);
    return false;
  };

  const restaurarElemento = (no: NoKonva, elemento: Posicionado) => {
    no.setAttrs({ x: elemento.x, y: elemento.y, rotation: elemento.rotacao, scaleX: 1, scaleY: 1 });
    transformadorRef.current?.forceUpdate();
  };

  const arrastar = (objeto: Exclude<ObjetoCroqui, AnotacaoCroqui>, dx: number, dy: number) => objeto.tipo === 'linha'
    ? moverPintura(objeto, dx, dy, documento.objetos)
    : deslocarObjeto(objeto, dx, dy);

  const original = documento.objetos.find(objeto => objeto.id === selecionadoId);
  const interacao: InteracaoAlcas = {
    unidadePx,
    iniciar: iniciarArraste,
    previa: setPrevia,
    concluir: (restaurar, resultado) => {
      if (encerrarArraste(restaurar)) onAlterar(substituirObjeto(documento, resultado()));
    },
    alterar: objeto => onAlterar(substituirObjeto(documento, objeto)),
  };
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
          draggable={ferramenta === 'selecionar'}
          onMouseDown={aoPressionar}
          onMouseMove={() => { if (primeiroPonto || tracado.length) setCursor(ponteiro()); }}
          onWheel={evento => {
            evento.evt.preventDefault();
            const alvo = palcoRef.current?.getPointerPosition();
            if (alvo) aproximarEm(evento.evt.deltaY < 0 ? 1.1 : 1 / 1.1, alvo);
          }}
          onDragEnd={evento => {
            if (evento.target === palcoRef.current) setVista(atual => ({ ...atual, x: evento.target.x(), y: evento.target.y() }));
          }}
        >
          <Layer listening={false}>
            <Rect width={folha.largura} height={folha.altura} fill="#ffffff" shadowColor="#000000" shadowOpacity={0.2} shadowBlur={16} />
          </Layer>

          <Layer ref={fundoRef}>
            {documento.fundo && (
              <CamadaFundo
                fundo={documento.fundo}
                recurso={documento.recursos?.find(item => item.id === documento.fundo?.recursoId)}
                editavel={ferramenta === 'selecionar' && documento.fundo.visivel && !documento.fundo.bloqueado}
                onCarregar={aoCarregarFundo}
                onSelecionar={() => onSelecionar(null)}
                onIniciar={() => { canceladoRef.current = false; }}
                onArrastar={iniciarArraste}
                encerrar={encerrarArraste}
                onAlterar={fundo => onAlterar({ ...documento, fundo })}
                reanexar={() => transformadorRef.current?.forceUpdate()}
              />
            )}
          </Layer>

          <Layer ref={cenaRef}>
            {documento.objetos.map(objeto => {
              if (ehAnotacao(objeto)) {
                const atual = visivel.objetos.find(item => item.id === objeto.id) as AnotacaoCroqui;
                return (
                  <Group key={objeto.id} onMouseDown={evento => { selecionar(evento, objeto.id); evento.cancelBubble = ferramenta === 'selecionar'; }}>
                    <Anotacao anotacao={atual} objetos={visivel.objetos} />
                  </Group>
                );
              }
              if (objeto.tipo === 'texto') {
                return (
                  <Group
                    key={objeto.id}
                    x={objeto.x}
                    y={objeto.y}
                    rotation={objeto.rotacao}
                    draggable={ferramenta === 'selecionar'}
                    onMouseDown={evento => selecionar(evento, objeto.id)}
                    onDragStart={iniciarArraste}
                    onDragEnd={evento => {
                      const no = evento.target;
                      const movido: TextoCroqui = { ...objeto, x: no.x(), y: no.y() };
                      if (!encerrarArraste(() => no.position({ x: objeto.x, y: objeto.y }))) return;
                      if (movido.x !== objeto.x || movido.y !== objeto.y) onAlterar(substituirObjeto(documento, movido));
                    }}
                  >
                    <FormaTexto objeto={objeto} />
                  </Group>
                );
              }
              if (objeto.tipo === 'pintura' && objeto.vinculo) {
                // Presa à via: o arraste a leva ao longo da pista, sem girar nem redimensionar.
                const forma = (previa?.id === objeto.id ? previa : objeto) as PinturaCroqui;
                const arrastada = (no: NoKonva) => moverPintura(objeto, no.x() - objeto.x, no.y() - objeto.y, documento.objetos);
                return (
                  <Group
                    key={`${objeto.id}-presa`}
                    x={objeto.x}
                    y={objeto.y}
                    rotation={objeto.rotacao}
                    draggable={ferramenta === 'selecionar'}
                    onMouseDown={evento => selecionar(evento, objeto.id)}
                    onDragStart={iniciarArraste}
                    onDragMove={evento => setPrevia(arrastada(evento.target))}
                    onDragEnd={evento => {
                      const no = evento.target;
                      const resultado = arrastada(no);
                      const moveu = no.x() !== objeto.x || no.y() !== objeto.y;
                      no.position({ x: objeto.x, y: objeto.y });
                      if (encerrarArraste(() => undefined) && moveu) onAlterar(substituirObjeto(documento, resultado));
                    }}
                  >
                    <FormaPintura pintura={forma} />
                  </Group>
                );
              }
              if (!ehPosicionado(objeto)) {
                // Ao arrastar o objeto inteiro o Konva move o grupo; só as alças redesenham a forma.
                const forma = previa?.id === objeto.id && emArrasteRef.current?.name() === 'alca' ? previa : objeto;
                return (
                  <Group
                    key={objeto.id}
                    draggable={ferramenta === 'selecionar'}
                    onMouseDown={evento => selecionar(evento, objeto.id)}
                    onDragStart={iniciarArraste}
                    onDragMove={evento => setPrevia(arrastar(objeto, evento.target.x(), evento.target.y()))}
                    onDragEnd={evento => {
                      const no = evento.target;
                      const { x, y } = no.position();
                      no.position({ x: 0, y: 0 });
                      if (encerrarArraste(() => undefined) && (x || y)) onAlterar(substituirObjeto(documento, arrastar(objeto, x, y)));
                    }}
                  >
                    <FormaLivre objeto={forma} />
                  </Group>
                );
              }
              return (
                <Group
                  key={objeto.id}
                  id={objeto.id}
                  x={objeto.x}
                  y={objeto.y}
                  rotation={objeto.rotacao}
                  draggable={ferramenta === 'selecionar'}
                  onMouseDown={evento => selecionar(evento, objeto.id)}
                  onDragStart={iniciarArraste}
                  onDragMove={evento => setPrevia(elementoDoNo(objeto, evento.target))}
                  onDragEnd={evento => {
                    const no = evento.target;
                    if (!encerrarArraste(() => restaurarElemento(no, objeto))) return;
                    if (no.x() !== objeto.x || no.y() !== objeto.y) onAlterar(substituirObjeto(documento, elementoDoNo(objeto, no)));
                  }}
                  onTransformStart={() => { canceladoRef.current = false; }}
                  onTransform={evento => setPrevia(elementoDoNo(objeto, evento.target))}
                  onTransformEnd={evento => {
                    const no = evento.target;
                    if (!encerrarArraste(() => restaurarElemento(no, objeto))) return;
                    const alterado = elementoDoNo(objeto, no);
                    no.scale({ x: 1, y: 1 });
                    onAlterar(substituirObjeto(documento, alterado));
                  }}
                >
                  {objeto.tipo === 'pintura' ? <FormaPintura pintura={objeto} /> : <FormaElemento elemento={objeto} />}
                </Group>
              );
            })}
            {visivel.objetos.map(objeto => {
              const posicao = 'rotulo' in objeto && objeto.rotulo ? posicaoRotulo(objeto, visivel.objetos) : null;
              return posicao && 'rotulo' in objeto ? <Rotulo key={objeto.id} {...posicao} texto={objeto.rotulo} /> : null;
            })}
            {documento.legenda?.visivel && (
              <Group
                x={documento.legenda.x}
                y={documento.legenda.y}
                draggable={ferramenta === 'selecionar'}
                onMouseDown={evento => { if (ferramenta === 'selecionar' && evento.evt.button === 0) onSelecionar(null); }}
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

            {ferramenta === 'selecionar' && selecionado?.tipo === 'via' && original?.tipo === 'via' && <AlcasVia original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'cruzamento' && original?.tipo === 'cruzamento' && <AlcasCruzamento original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'area' && original?.tipo === 'area' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'sulcagem' && original?.tipo === 'sulcagem' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'trajetoria' && original?.tipo === 'trajetoria' && <AlcasPontos original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'frenagem' && original?.tipo === 'frenagem' && <AlcasFrenagem original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'detritos' && original?.tipo === 'detritos' && <AlcasDetritos original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'linha' && original?.tipo === 'linha' && <AlcasLinha original={original} atual={selecionado} objetos={documento.objetos} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado && original && ehAnotacao(selecionado) && ehAnotacao(original) && (
              <AlcasAnotacao original={original} atual={selecionado} objetos={visivel.objetos} tolerancia={tolerancia} interacao={interacao} />
            )}

            <Transformer
              ref={transformadorRef}
              flipEnabled={false}
              keepRatio={proporcional || !selecionado}
              enabledAnchors={proporcional || !selecionado ? ['top-left', 'top-right', 'bottom-left', 'bottom-right'] : undefined}
              rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
              rotationSnapTolerance={4}
              anchorStroke="#2563eb"
              borderStroke="#2563eb"
            />
          </Layer>
        </Stage>
      </div>
    </div>
  );
}
