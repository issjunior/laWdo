import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Layer as CamadaKonva } from 'konva/lib/Layer';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import type { Stage as PalcoKonva } from 'konva/lib/Stage';
import type { Transformer as TransformadorKonva } from 'konva/lib/shapes/Transformer';
import { FOLHAS_CROQUI, LIMITE_PONTOS_AREA } from '@shared/croqui/documento';
import type {
  AreaCroqui, CotaCroqui, DocumentoCroqui, ElementoCroqui, ExtremidadeCota, ObjetoCroqui, PontoCroqui,
} from '@shared/types/croqui.types';
import { AlcasArea, AlcasCota, AlcasCruzamento, AlcasVia, type InteracaoAlcas } from './Alcas';
import { desenharCruzamento } from './cruzamento';
import { FormaArea, FormaCota, FormaElemento, FormaPista, Rotulo } from './formas';
import { alturaRotulo, extremidadeEm, listarAncoras, posicaoExtremidade } from './geometria';
import { Circle, Group, Layer, Line, Rect, Stage, Transformer } from './konva';
import { criarArea, criarCota, deslocarObjeto, substituirObjeto } from './objetos';
import { desenharVia } from './pista';

export type FerramentaCena = 'selecionar' | 'cota' | 'area';

export interface ControleCena {
  /** Figura do enquadramento em 300 ppp, sem controles de edição. */
  exportar: () => Promise<Uint8Array>;
  ajustar: () => void;
  aproximar: (fator: number) => void;
  centroVisivel: () => PontoCroqui;
  /** Interrompe um arraste ou transformação sem registrar a alteração. */
  cancelarInteracao: () => boolean;
  /** Fecha a superfície em desenho; devolve `false` enquanto faltarem pontos. */
  concluirArea: () => boolean;
}

interface Props {
  ref: Ref<ControleCena>;
  documento: DocumentoCroqui;
  ferramenta: FerramentaCena;
  selecionadoId: string | null;
  onSelecionar: (id: string | null) => void;
  onAlterar: (documento: DocumentoCroqui) => void;
  onCriarCota: (cota: CotaCroqui) => void;
  onCriarArea: (area: AreaCroqui) => void;
}

const ALCANCE_ANCORA_PX = 14;
const ALCANCE_ESCALA = { minima: 0.08, maxima: 4 };

const normalizarAngulo = (angulo: number) => ((angulo % 360) + 540) % 360 - 180;
const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));

function elementoDoNo(elemento: ElementoCroqui, no: NoKonva): ElementoCroqui {
  return {
    ...elemento,
    x: no.x(),
    y: no.y(),
    rotacao: normalizarAngulo(no.rotation()),
    comprimento: limitar(elemento.comprimento * Math.abs(no.scaleX()), 10, 2000),
    largura: limitar(elemento.largura * Math.abs(no.scaleY()), 10, 2000),
  };
}

export function CenaCroqui({ ref, documento, ferramenta, selecionadoId, onSelecionar, onAlterar, onCriarCota, onCriarArea }: Props) {
  const folha = FOLHAS_CROQUI[documento.enquadramento];
  const areaRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<PalcoKonva>(null);
  const cenaRef = useRef<CamadaKonva>(null);
  const transformadorRef = useRef<TransformadorKonva>(null);
  const emArrasteRef = useRef<NoKonva | null>(null);
  const canceladoRef = useRef(false);
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [vista, setVista] = useState({ escala: 0.4, x: 0, y: 0 });
  // Estado durante o arraste: as cotas acompanham e só o resultado final entra no histórico.
  const [previa, setPrevia] = useState<ObjetoCroqui | null>(null);
  const [primeiroPonto, setPrimeiroPonto] = useState<ExtremidadeCota | null>(null);
  const [cursor, setCursor] = useState<PontoCroqui | null>(null);
  const [pontosArea, setPontosArea] = useState<PontoCroqui[]>([]);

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

  useEffect(() => { setPrimeiroPonto(null); setPontosArea([]); setCursor(null); }, [ferramenta, documento.id]);
  useEffect(() => { setPrevia(null); }, [documento]);

  // Depende do documento registrado, não da prévia, para não reanexar a cada quadro do arraste.
  useEffect(() => {
    const transformador = transformadorRef.current;
    if (!transformador) return;
    const alvo = documento.objetos.find(objeto => objeto.id === selecionadoId);
    const elemento = alvo?.tipo === 'automovel' || alvo?.tipo === 'poste';
    const no = elemento && ferramenta === 'selecionar' ? cenaRef.current?.findOne(`#${selecionadoId}`) : undefined;
    transformador.nodes(no ? [no] : []);
    transformador.getLayer()?.batchDraw();
  }, [documento, selecionadoId, ferramenta]);

  const aproximarEm = useCallback((fator: number, alvo: PontoCroqui) => {
    setVista(atual => {
      const escala = limitar(atual.escala * fator, ALCANCE_ESCALA.minima, ALCANCE_ESCALA.maxima);
      const razao = escala / atual.escala;
      return { escala, x: alvo.x - (alvo.x - atual.x) * razao, y: alvo.y - (alvo.y - atual.y) * razao };
    });
  }, []);

  const concluirArea = useCallback(() => {
    if (pontosArea.length < 3) return false;
    setPontosArea([]);
    onCriarArea(criarArea(pontosArea));
    return true;
  }, [pontosArea, onCriarArea]);

  useImperativeHandle(ref, () => ({
    concluirArea,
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
      if (primeiroPonto || pontosArea.length) {
        setPrimeiroPonto(null);
        setPontosArea([]);
        return true;
      }
      return false;
    },
    exportar: async () => {
      const camada = cenaRef.current;
      const palco = palcoRef.current;
      if (!camada || !palco) throw new Error('A área de desenho ainda não está pronta.');
      const escala = palco.scaleX();
      const posicao = palco.position();
      palco.scale({ x: 1, y: 1 });
      palco.position({ x: 0, y: 0 });
      let origem: HTMLCanvasElement;
      try {
        origem = camada.toCanvas({ x: 0, y: 0, width: folha.largura, height: folha.altura, pixelRatio: folha.larguraPx / folha.largura });
      } finally {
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
      contexto.drawImage(origem, 0, 0);
      const imagem = await new Promise<Blob | null>(resolver => destino.toBlob(resolver, 'image/png'));
      if (!imagem) throw new Error('Não foi possível gerar a figura.');
      return new Uint8Array(await imagem.arrayBuffer());
    },
  }), [concluirArea, ajustar, aproximarEm, area, vista, folha, primeiroPonto, pontosArea]);

  const ponteiro = (): PontoCroqui | null => palcoRef.current?.getRelativePointerPosition() ?? null;

  const concluirCota = (ponto: PontoCroqui) => {
    const extremidade = extremidadeEm(ponto, documento.objetos, tolerancia);
    if (!primeiroPonto) { setPrimeiroPonto(extremidade); return; }
    const inicio = posicaoExtremidade(primeiroPonto, documento.objetos);
    if (Math.hypot(ponto.x - inicio.x, ponto.y - inicio.y) <= tolerancia) return;
    setPrimeiroPonto(null);
    onCriarCota(criarCota(primeiroPonto, extremidade));
  };

  const marcarPontoArea = (ponto: PontoCroqui) => {
    const [primeiro] = pontosArea;
    if (primeiro && Math.hypot(ponto.x - primeiro.x, ponto.y - primeiro.y) <= tolerancia) {
      concluirArea();
      return;
    }
    const ultimo = pontosArea[pontosArea.length - 1];
    if (pontosArea.length >= LIMITE_PONTOS_AREA || (ultimo && Math.hypot(ponto.x - ultimo.x, ponto.y - ultimo.y) <= tolerancia / 2)) return;
    setPontosArea([...pontosArea, ponto]);
  };

  const aoPressionar = (evento: KonvaEventObject<MouseEvent>) => {
    if (evento.evt.button !== 0) return;
    if (ferramenta === 'cota') {
      const ponto = ponteiro();
      if (ponto) concluirCota(ponto);
      return;
    }
    if (ferramenta === 'area') {
      const ponto = ponteiro();
      if (ponto) marcarPontoArea(ponto);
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

  const restaurarElemento = (no: NoKonva, elemento: ElementoCroqui) => {
    no.setAttrs({ x: elemento.x, y: elemento.y, rotation: elemento.rotacao, scaleX: 1, scaleY: 1 });
    transformadorRef.current?.forceUpdate();
  };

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
  const mostrarAncoras = ferramenta === 'cota' || selecionado?.tipo === 'cota';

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
          onMouseMove={() => { if (primeiroPonto || pontosArea.length) setCursor(ponteiro()); }}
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

          <Layer ref={cenaRef}>
            {documento.objetos.map(objeto => {
              if (objeto.tipo === 'via' || objeto.tipo === 'cruzamento' || objeto.tipo === 'area') {
                // Ao arrastar o objeto inteiro o Konva move o grupo; só as alças redesenham a forma.
                const forma = previa?.id === objeto.id && emArrasteRef.current?.name() === 'alca' ? previa : objeto;
                return (
                  <Group
                    key={objeto.id}
                    draggable={ferramenta === 'selecionar'}
                    onMouseDown={evento => selecionar(evento, objeto.id)}
                    onDragStart={iniciarArraste}
                    onDragMove={evento => setPrevia(deslocarObjeto(objeto, evento.target.x(), evento.target.y()))}
                    onDragEnd={evento => {
                      const no = evento.target;
                      const { x, y } = no.position();
                      no.position({ x: 0, y: 0 });
                      if (encerrarArraste(() => undefined) && (x || y)) onAlterar(substituirObjeto(documento, deslocarObjeto(objeto, x, y)));
                    }}
                  >
                    {forma.tipo === 'via' && <FormaPista desenho={desenharVia(forma)} />}
                    {forma.tipo === 'cruzamento' && <FormaPista desenho={desenharCruzamento(forma)} />}
                    {forma.tipo === 'area' && <FormaArea area={forma} />}
                  </Group>
                );
              }
              if (objeto.tipo === 'cota') {
                const atual = visivel.objetos.find(item => item.id === objeto.id) as CotaCroqui;
                return (
                  <Group key={objeto.id} onMouseDown={evento => { selecionar(evento, objeto.id); evento.cancelBubble = ferramenta === 'selecionar'; }}>
                    <FormaCota
                      inicio={posicaoExtremidade(atual.inicio, visivel.objetos)}
                      fim={posicaoExtremidade(atual.fim, visivel.objetos)}
                      texto={atual.texto}
                    />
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
                  <FormaElemento elemento={objeto} />
                </Group>
              );
            })}
            {visivel.objetos.map(objeto => objeto.tipo === 'automovel' || objeto.tipo === 'poste'
              ? <Rotulo key={objeto.id} x={objeto.x} y={alturaRotulo(objeto, visivel.objetos)} texto={objeto.rotulo} />
              : null)}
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

            {pontosArea.length > 0 && <>
              <Line points={[...pontosArea, cursor ?? pontosArea[pontosArea.length - 1]].flatMap(p => [p.x, p.y])} stroke="#2563eb" strokeWidth={2 * unidadePx} dash={[8 * unidadePx, 6 * unidadePx]} listening={false} />
              {pontosArea.map((ponto, i) => <Circle key={i} {...ponto} radius={(i ? 4 : 8) * unidadePx} fill="#2563eb" listening={false} />)}
            </>}

            {ferramenta === 'selecionar' && selecionado?.tipo === 'via' && original?.tipo === 'via' && <AlcasVia original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'cruzamento' && original?.tipo === 'cruzamento' && <AlcasCruzamento original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'area' && original?.tipo === 'area' && <AlcasArea original={original} atual={selecionado} interacao={interacao} />}
            {ferramenta === 'selecionar' && selecionado?.tipo === 'cota' && original?.tipo === 'cota' && (
              <AlcasCota original={original} atual={selecionado} objetos={documento.objetos} tolerancia={tolerancia} interacao={interacao} />
            )}

            <Transformer
              ref={transformadorRef}
              flipEnabled={false}
              keepRatio={selecionado?.tipo === 'poste'}
              enabledAnchors={selecionado?.tipo === 'poste' ? ['top-left', 'top-right', 'bottom-left', 'bottom-right'] : undefined}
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
