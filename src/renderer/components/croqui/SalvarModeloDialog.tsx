import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { DocumentoCroqui } from '@shared/types/croqui.types';
import { CenaCroqui, type ControleCena } from './CenaCroqui';

const LADO_MINIATURA = 320;
const nada = () => {};
const SEM_SELECAO: readonly string[] = [];

async function gerarMiniatura(figura: Uint8Array): Promise<string> {
  const imagem = await createImageBitmap(new Blob([new Uint8Array(figura)], { type: 'image/png' }));
  const escala = LADO_MINIATURA / Math.max(imagem.width, imagem.height);
  const tela = document.createElement('canvas');
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  const contexto = tela.getContext('2d');
  if (!contexto) throw new Error('Não foi possível gerar a miniatura.');
  contexto.drawImage(imagem, 0, 0, tela.width, tela.height);
  imagem.close();
  return tela.toDataURL('image/jpeg', 0.8);
}

/** Primeiro nome livre a partir do informado, sem sobrescrever o modelo existente. */
function sugerirNome(nome: string, usados: Set<string>): string {
  let numero = 2;
  while (usados.has(`${nome.slice(0, 114)} (${numero})`)) numero += 1;
  return `${nome.slice(0, 114)} (${numero})`;
}

interface Props {
  documento: DocumentoCroqui;
  nomeInicial: string;
  onFechar: (salvo: boolean) => void;
}

/** Prévia do que será guardado; é o único caminho de gravação na biblioteca. */
export function SalvarModeloDialog({ documento, nomeInicial, onFechar }: Props) {
  const [nome, setNome] = useState(nomeInicial.slice(0, 120));
  const [usados, setUsados] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cenaRef = useRef<ControleCena>(null);
  // Na prévia o fundo fica travado para não exibir alças de ajuste.
  const previa = useMemo(() => documento.fundo
    ? { ...documento, fundo: { ...documento.fundo, bloqueado: true } }
    : documento, [documento]);
  const titulo = nome.trim();
  const repetido = usados.has(titulo);

  useEffect(() => {
    void window.ipcAPI.croquiModelo.listar().then(resposta => {
      if (resposta.data) setUsados(new Set(resposta.data.map(modelo => modelo.nome)));
    });
  }, []);

  const salvar = async () => {
    if (!cenaRef.current) return;
    setSalvando(true);
    setErro(null);
    try {
      const miniatura = await gerarMiniatura(await cenaRef.current.exportar(true));
      const resposta = await window.ipcAPI.croquiModelo.salvar(titulo, documento, miniatura);
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar o modelo.');
      toast.success('Modelo salvo na biblioteca.');
      onFechar(true);
    } catch (falha: unknown) {
      setErro(falha instanceof Error ? falha.message : 'Erro inesperado');
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !salvando) onFechar(false); }}>
      <DialogContent className="max-w-2xl" onInteractOutside={evento => evento.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Salvar como modelo</DialogTitle>
          <DialogDescription>
            O modelo guarda o croqui inteiro, inclusive o que está oculto e a imagem de fundo. Textos, medidas e imagens podem conter dados deste caso.
          </DialogDescription>
        </DialogHeader>
        <div className="pointer-events-none grid h-72" aria-label="Prévia do modelo">
          <CenaCroqui ref={cenaRef} documento={previa} ferramenta="selecionar" selecionadosIds={SEM_SELECAO} fragmentosId={null}
            onSelecionar={nada} onAlterar={nada} onCriar={nada} onAjustarFragmentos={nada} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="nome-modelo-croqui">Nome do modelo</Label>
          <Input id="nome-modelo-croqui" maxLength={120} value={nome} onChange={evento => setNome(evento.target.value)} />
          {repetido && (
            <div className="flex flex-wrap items-center gap-2">
              <MensagemCurta>Já existe um modelo com este nome.</MensagemCurta>
              <Button type="button" variant="outline" size="sm" onClick={() => setNome(sugerirNome(titulo, usados))}>
                Usar “{sugerirNome(titulo, usados)}”
              </Button>
            </div>
          )}
        </div>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={salvando} onClick={() => onFechar(false)}>Cancelar</Button>
          <Button type="button" disabled={salvando || !titulo || repetido} onClick={() => { void salvar(); }}>
            {salvando ? 'Salvando...' : 'Salvar modelo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
