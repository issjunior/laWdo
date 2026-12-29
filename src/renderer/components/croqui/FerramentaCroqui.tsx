import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { FileDown, FilePlus2, FolderOpen, ImageDown, LibraryBig, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRegistrarAlteracoesPendentes, useSolicitarSaida } from '@/contexts/AlteracoesPendentesContext';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { DocumentoCroqui, RespostaArquivoCroqui } from '@shared/types/croqui.types';
import { BotaoBarra } from './BarraFerramentas';
import { EditorCroqui, type ControleEditorCroqui } from './EditorCroqui';
import { LimiteCroqui } from './LimiteCroqui';
import { ModelosCroquiDialog, type CroquiNomeado } from './ModelosCroquiDialog';
import { criarDocumento } from './objetos';
import { PerguntaFundo } from './PerguntaFundo';

/** Croqui avulso, gravado em arquivo escolhido pelo perito. */
export function FerramentaCroqui() {
  const solicitarSaida = useSolicitarSaida();
  // A sessão muda somente ao criar ou abrir um arquivo, o que reinicia o histórico do editor.
  const [sessao, setSessao] = useState(() => ({ chave: 0, documento: criarDocumento() }));
  const [documento, setDocumento] = useState<DocumentoCroqui>(sessao.documento);
  const documentoRef = useRef(documento);
  const [salvo, setSalvo] = useState<DocumentoCroqui>(documento);
  const salvoRef = useRef(salvo);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [exportacaoPendente, setExportacaoPendente] = useState<'png' | 'pdf' | null>(null);
  const ocupadoRef = useRef(false);
  const erroRef = useRef<string | null>(null);
  const editorRef = useRef<ControleEditorCroqui>(null);
  const [modelos, setModelos] = useState<{ atual: CroquiNomeado } | null>(null);
  const pendente = documento !== salvo;

  const mudar = (novo: DocumentoCroqui) => {
    documentoRef.current = novo;
    setDocumento(novo);
  };
  const marcarSalvo = (novo: DocumentoCroqui) => {
    salvoRef.current = novo;
    setSalvo(novo);
  };

  const carregar = (novo: DocumentoCroqui, nome: string | null) => {
    setSessao(atual => ({ chave: atual.chave + 1, documento: novo }));
    mudar(novo);
    marcarSalvo(novo);
    setNomeArquivo(nome);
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
    const enviado = documentoRef.current;
    setSalvando(true);
    try {
      return await operarArquivo(() => window.ipcAPI.croqui.salvar(enviado, salvarComo), resposta => {
        marcarSalvo(enviado);
        setNomeArquivo(resposta.nomeArquivo ?? null);
        editorRef.current?.marcarPonto();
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

  /** Com imagem de fundo, o perito escolhe a cada exportação se ela entra na figura. */
  const pedirExportacao = (formato: 'png' | 'pdf') => {
    if (documentoRef.current.fundo) setExportacaoPendente(formato);
    else void exportar(formato, false);
  };

  const exportar = async (formato: 'png' | 'pdf', comFundo: boolean) => {
    const editor = editorRef.current;
    if (ocupadoRef.current || !editor) return;
    const { enquadramento } = documentoRef.current;
    setExportando(true);
    try {
      await operarArquivo(async () => {
        // A figura solta é recortada no desenho; o PDF mantém a folha inteira.
        const imagem = await editor.exportar(comFundo, { recortar: formato === 'png' });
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
    verificar: () => documentoRef.current !== salvoRef.current,
    salvar: () => salvar(),
    erro: () => erroRef.current,
    exigeInteracao: () => !nomeArquivo,
  });

  const ocupado = salvando || exportando;

  return (
    <>
      <LimiteCroqui key={sessao.chave} titulo="O desenho encontrou um problema"
        descricao="A última versão do croqui continua disponível. Salve-a em arquivo ou tente abrir o desenho outra vez."
        acoes={tentar => <>
          <Button type="button" variant="outline" onClick={() => {
            setSessao(atual => ({ ...atual, documento: documentoRef.current }));
            tentar();
          }}>Tentar novamente</Button>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => { void salvar(); }}>Salvar croqui</Button>
        </>}>
        <EditorCroqui
          ref={editorRef}
          documentoInicial={sessao.documento}
          onMudanca={mudar}
          onSalvar={salvarComo => { void salvar(salvarComo); }}
          cabecalho={(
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
                <BotaoBarra texto rotulo="Salvar" dica="Salvar (Ctrl+S; Ctrl+Shift+S grava uma cópia)" icone={Save} disabled={ocupado} onClick={() => { void salvar(); }} />
                <BotaoBarra texto rotulo="Exportar PNG" icone={ImageDown} disabled={ocupado} onClick={() => pedirExportacao('png')} />
                <BotaoBarra texto rotulo="PDF A4" icone={FileDown} disabled={ocupado} onClick={() => pedirExportacao('pdf')} />
                <BotaoBarra texto rotulo="Modelos" icone={LibraryBig} disabled={ocupado} onClick={() => setModelos({
                  atual: { nome: nomeArquivo?.replace(/\.lawcroqui$/i, '') ?? 'Modelo de croqui', documento: documentoRef.current },
                })} />
              </div>
            </div>
          )}
        />
      </LimiteCroqui>
      {modelos && <ModelosCroquiDialog atual={modelos.atual} onFechar={() => setModelos(null)}
        onUsar={modelo => solicitarSaida(() => carregar(modelo.documento, null))} />}
      <PerguntaFundo
        aberta={exportacaoPendente !== null}
        onCancelar={() => setExportacaoPendente(null)}
        onEscolher={comFundo => {
          const formato = exportacaoPendente;
          setExportacaoPendente(null);
          if (formato) void exportar(formato, comFundo);
        }}
      />
    </>
  );
}
