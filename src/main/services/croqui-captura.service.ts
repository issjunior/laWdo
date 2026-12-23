import { desktopCapturer, screen, systemPreferences, type BrowserWindow } from 'electron';
import type { TelaCapturada } from '../../shared/types/croqui.types.js';
import { ErroCroqui } from './croqui.service.js';

/** Tempo para a janela do laWdo sair da frente antes da captura. */
const ESPERA_MINIMIZAR_MS = 700;
const ALTERNATIVAS = 'Use a captura do sistema (Win + Shift + S) e cole com Ctrl + V, ou abra um arquivo de imagem.';

/** Monta o endereço no processo principal; o renderer envia somente o provedor e as coordenadas. */
export function urlDoMapa(provedor: unknown, latitude: unknown, longitude: unknown): string {
  const dentro = (valor: unknown, limite: number): valor is number => typeof valor === 'number' && Number.isFinite(valor) && Math.abs(valor) <= limite;
  if ((provedor !== 'google' && provedor !== 'osm') || !dentro(latitude, 90) || !dentro(longitude, 180)) {
    throw new ErroCroqui('Informe uma latitude entre -90 e 90 e uma longitude entre -180 e 180.');
  }
  const [lat, lon] = [latitude.toFixed(6), longitude.toFixed(6)];
  return provedor === 'google'
    ? `https://www.google.com/maps/@?api=1&map_action=map&center=${lat}%2C${lon}&zoom=19&basemap=satellite`
    : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=19/${lat}/${lon}`;
}

export const croquiCapturaService = {
  /**
   * Fotografa as telas uma única vez, por ação do perito. Nada é gravado: as imagens seguem para o
   * recorte na janela do editor e são descartadas em seguida.
   */
  async capturar(janela: BrowserWindow): Promise<TelaCapturada[]> {
    if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') === 'denied') {
      throw new ErroCroqui(`O macOS não autorizou o laWdo a capturar a tela. ${ALTERNATIVAS}`);
    }
    const escalas = screen.getAllDisplays().map(tela => ({
      largura: Math.round(tela.size.width * tela.scaleFactor), altura: Math.round(tela.size.height * tela.scaleFactor),
    }));
    const thumbnailSize = { width: Math.max(...escalas.map(e => e.largura)), height: Math.max(...escalas.map(e => e.altura)) };
    try {
      janela.minimize();
      await new Promise(resolver => setTimeout(resolver, ESPERA_MINIMIZAR_MS));
      const fontes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
      const telas = fontes.filter(fonte => !fonte.thumbnail.isEmpty())
        .map((fonte, indice) => ({ nome: `Tela ${indice + 1}`, imagem: new Uint8Array(fonte.thumbnail.toPNG()) }));
      if (!telas.length) throw new ErroCroqui(`A captura de tela não está disponível neste computador. ${ALTERNATIVAS}`);
      return telas;
    } catch (erro: unknown) {
      if (erro instanceof ErroCroqui) throw erro;
      throw new ErroCroqui(`A captura de tela não está disponível neste computador. ${ALTERNATIVAS}`);
    } finally {
      // Devolve o editor mesmo quando a captura falha.
      if (!janela.isDestroyed()) {
        janela.restore();
        janela.focus();
      }
    }
  },
};
