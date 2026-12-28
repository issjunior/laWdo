import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { EnviarCopiaGoogleDriveDialog } from '@/components/google-drive/EnviarCopiaGoogleDriveDialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { criarSessaoPlaceholders } from '@/lib/placeholders/sessao';
import { getMargens } from '@/lib/margens';
import { obterPreferenciasAmbienteGdlEstritas } from '@/lib/gdl-ambiente';
import { buildPdfHeaderConfig, montarCabecalhoPrimeiraPagina } from '@/lib/pdf-header';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Cloud, Download, ExternalLink, FileText, Info, Loader2, RefreshCw, ShieldCheck, Trash2, Unplug, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { CopiaGoogleDrive, EstadoGoogleDrive, LaudoElegivelGoogleDrive, PreviaRestauracaoGoogleDrive, ResumoGoogleDrive } from '@shared/types/google-drive.types';

function tamanho(bytes?: number) {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return 'Indisponível';
  const unidades = ['B', 'KB', 'MB', 'GB', 'TB'];
  const indice = Math.min(Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024)), unidades.length - 1);
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: indice === 0 ? 0 : 1 }).format(bytes / 1024 ** indice)} ${unidades[indice]}`;
}

function criarUrlPdf(base64: string): string {
  const texto = atob(base64);
  const bytes = new Uint8Array(texto.length);
  for (let indice = 0; indice < texto.length; indice += 1) bytes[indice] = texto.charCodeAt(indice);
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
}

interface ResultadoRestauracao {
  sucesso: number;
  falhas: string[];
  restaurados: Array<{ laudoId: string; numeroRep: string; status: string; tamanho: number }>;
}

const TITULOS_RESTAURACAO = {
  concluida: 'Restauração concluída',
  parcial: 'Restauração parcial',
  interrompida: 'Restauração interrompida',
  falha: 'Restauração não concluída',
} as const;

export function GoogleDrivePage() {
  const navigate = useNavigate();
  const [estado, setEstado] = useState<EstadoGoogleDrive | null>(null);
  const [copias, setCopias] = useState<CopiaGoogleDrive[]>([]);
  const [resumoCopias, setResumoCopias] = useState<Pick<ResumoGoogleDrive, 'atualizadoEm' | 'origem'> | null>(null);
  const [laudos, setLaudos] = useState<LaudoElegivelGoogleDrive[]>([]);
  const [carregandoResumo, setCarregandoResumo] = useState(true);
  const [carregandoLaudos, setCarregandoLaudos] = useState(true);
  const [conectando, setConectando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [confirmacaoDesconexaoAberta, setConfirmacaoDesconexaoAberta] = useState(false);
  const [laudoSelecionado, setLaudoSelecionado] = useState('');
  const [confirmacaoEnvioAberta, setConfirmacaoEnvioAberta] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [itensPorPagina, setItensPorPagina] = useState(10);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [copiaEmLeituraId, setCopiaEmLeituraId] = useState<string | null>(null);
  const [copiaAbrindoId, setCopiaAbrindoId] = useState<string | null>(null);
  const [operacaoLeitura, setOperacaoLeitura] = useState<'integridade' | 'visualizacao' | null>(null);
  const [progressoLeitura, setProgressoLeitura] = useState<{ atual: number; total: number } | null>(null);
  const [progressoDownload, setProgressoDownload] = useState<{ recebidos: number; total?: number } | null>(null);
  const [segundosLeitura, setSegundosLeitura] = useState(0);
  const [visualizacaoUrl, setVisualizacaoUrl] = useState<string | null>(null);
  const [tituloVisualizacao, setTituloVisualizacao] = useState('');
  const [numeroRepVisualizacao, setNumeroRepVisualizacao] = useState('');
  const [exclusaoIds, setExclusaoIds] = useState<string[] | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [filaRestauracao, setFilaRestauracao] = useState<CopiaGoogleDrive[] | null>(null);
  const [indiceRestauracao, setIndiceRestauracao] = useState(0);
  const [restauracaoAtual, setRestauracaoAtual] = useState<PreviaRestauracaoGoogleDrive | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  const [resultadosRestauracao, setResultadosRestauracao] = useState<ResultadoRestauracao | null>(null);
  const cancelamentoRestauracao = useRef(false);
  const resultadosRestauracaoRef = useRef<ResultadoRestauracao>({ sucesso: 0, falhas: [], restaurados: [] });
  const urlPdf = useRef<string | null>(null);
  const operacaoIntegridade = useRef<string | null>(null);
  const cancelamentoIntegridade = useRef(false);
  const visualizacaoAtual = useRef(0);
  const tentativaConexao = useRef(0);

  const rotuloRep = (copia?: CopiaGoogleDrive) => copia?.numeroRep ? `REP ${copia.numeroRep}` : 'Laudo';
  const aplicarResumo = useCallback((resumo: ResumoGoogleDrive) => {
    setEstado(resumo.estado); setCopias(resumo.copias);
    setResumoCopias({ atualizadoEm: resumo.atualizadoEm, origem: resumo.origem });
    setSelecionadas(anterior => new Set([...anterior].filter(id => resumo.copias.some(copia => copia.id === id))));
  }, []);
  const carregar = useCallback(async () => {
    setCarregandoResumo(true); setCarregandoLaudos(true);
    try {
      const rapido = await window.ipcAPI.googleDrive.estadoRapido();
      if (!rapido.success || !rapido.data) { toast.error(rapido.error ?? 'Não foi possível consultar o Google Drive.'); return; }
      setEstado(rapido.data);
      if (!rapido.data.conectado) { setCopias([]); setLaudos([]); setResumoCopias(null); return; }
      const cache = await window.ipcAPI.googleDrive.resumoCache();
      if (cache.success && cache.data) aplicarResumo(cache.data);
      const [resposta, concluidos] = await Promise.all([window.ipcAPI.googleDrive.resumo(true), window.ipcAPI.googleDrive.listarLaudosConcluidos()]);
      if (resposta.success && resposta.data) {
        aplicarResumo(resposta.data);
      } else toast.error(resposta.error ?? 'Não foi possível concluir a atualização do Google Drive.');
      if (concluidos.success && concluidos.data) setLaudos(concluidos.data); else toast.error(concluidos.error ?? 'Não foi possível listar os laudos concluídos.');
    } finally { setCarregandoResumo(false); setCarregandoLaudos(false); }
  }, [aplicarResumo]);
  useEffect(() => { void carregar(); return () => { if (urlPdf.current) URL.revokeObjectURL(urlPdf.current); }; }, [carregar]);
  useEffect(() => {
    if (operacaoLeitura !== 'integridade') { setSegundosLeitura(0); return; }
    const inicio = Date.now();
    const temporizador = window.setInterval(() => setSegundosLeitura(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => window.clearInterval(temporizador);
  }, [operacaoLeitura]);
  useEffect(() => window.ipcAPI.googleDrive.onProgressoVerificacao(progresso => {
    if (progresso.operacaoId === operacaoIntegridade.current) setProgressoDownload({ recebidos: progresso.recebidos, total: progresso.total });
  }), []);

  const conexaoPendenteRemota = Boolean(estado?.conexaoPendente) && !conectando;
  useEffect(() => {
    if (!conexaoPendenteRemota) return;
    const temporizador = window.setInterval(() => {
      void window.ipcAPI.googleDrive.estadoRapido().then(resposta => {
        if (!resposta.success || !resposta.data || resposta.data.conexaoPendente) return;
        window.clearInterval(temporizador);
        void carregar();
      });
    }, 2000);
    return () => window.clearInterval(temporizador);
  }, [conexaoPendenteRemota, carregar]);
  const conectar = async () => {
    const tentativa = ++tentativaConexao.current;
    setConectando(true);
    try {
      const resposta = await window.ipcAPI.googleDrive.conectar();
      if (tentativa !== tentativaConexao.current) return;
      if (!resposta.success) { toast.error(resposta.error ?? 'Não foi possível conectar a conta.'); return; }
      window.dispatchEvent(new Event('google-drive:estado-alterado'));
      toast.success('Conta Google Drive conectada. Nenhum laudo foi enviado.'); await carregar();
    } finally {
      if (tentativa === tentativaConexao.current) {
        setConectando(false);
        setEstado(atual => atual?.conexaoPendente ? { ...atual, conexaoPendente: undefined } : atual);
      }
    }
  };
  const cancelarConexao = async () => {
    tentativaConexao.current++;
    setConectando(false);
    setEstado(atual => atual?.conexaoPendente ? { ...atual, conexaoPendente: undefined } : atual);
    const resposta = await window.ipcAPI.googleDrive.cancelarConexao();
    if (!resposta.success) { toast.error(resposta.error ?? 'Não foi possível cancelar a autorização.'); return; }
    toast.info('Autorização cancelada. Você pode conectar novamente.');
  };
  const desconectar = async () => {
    setDesconectando(true);
    try {
      const resposta = await window.ipcAPI.googleDrive.desconectar();
      if (!resposta.success) { toast.error(resposta.error ?? 'Não foi possível desconectar a conta.'); return; }
      setConfirmacaoDesconexaoAberta(false);
      setEstado(atual => atual ? { ...atual, conectado: false, email: undefined, protecaoChave: undefined, aviso: undefined } : atual);
      setLaudoSelecionado('');
      setCopias([]);
      setLaudos([]);
      setResumoCopias(null);
      window.dispatchEvent(new Event('google-drive:estado-alterado'));
      toast[resposta.data?.revogacaoRemota ? 'success' : 'warning'](resposta.data?.revogacaoRemota ? 'Conta Google Drive desconectada.' : 'Conta desconectada neste dispositivo, mas não foi possível confirmar a revogação no Google.');
      await carregar();
    } finally { setDesconectando(false); }
  };
  const alterarAutomatico = async (ativo: boolean) => {
    const anterior = estado; setEstado(atual => atual ? { ...atual, envioAutomatico: ativo } : atual);
    const resposta = await window.ipcAPI.googleDrive.definirEnvioAutomatico(ativo);
    if (!resposta.success || !resposta.data) { setEstado(anterior); toast.error(resposta.error ?? 'Não foi possível salvar a preferência.'); return; }
    setEstado(resposta.data); toast.success(ativo ? 'Envio automático habilitado.' : 'Envio automático desativado.'); void carregar();
  };
  const verificarCopias = async (itens: CopiaGoogleDrive[]) => {
    if (copiaEmLeituraId || !itens.length) return;
    const operacaoId = crypto.randomUUID();
    operacaoIntegridade.current = operacaoId;
    cancelamentoIntegridade.current = false;
    setOperacaoLeitura('integridade'); setProgressoDownload(null);
    const falhas: string[] = [];
    let verificadas = 0;
    try {
      for (const [indice, copia] of itens.entries()) {
        if (cancelamentoIntegridade.current) break;
        setCopiaEmLeituraId(copia.id); setProgressoLeitura({ atual: indice + 1, total: itens.length });
        const resposta = await window.ipcAPI.googleDrive.verificar(copia.id, operacaoId);
        if (!resposta.success || !resposta.data) falhas.push(`REP ${copia.numeroRep}: ${resposta.error ?? 'falha na integridade'}`);
        else verificadas += 1;
      }
      await carregar();
      if (cancelamentoIntegridade.current) toast.message(`Conferência interrompida: ${verificadas} de ${itens.length} cópia(s) verificadas.`);
      else if (falhas.length) toast.error(`${falhas.length} cópia(s) não passaram pela conferência de integridade.`);
      else toast.success(itens.length === 1 ? `Cópia íntegra: REP ${itens[0].numeroRep}.` : `${itens.length} cópias estão íntegras.`);
    } finally { setCopiaEmLeituraId(null); setOperacaoLeitura(null); setProgressoLeitura(null); setProgressoDownload(null); operacaoIntegridade.current = null; }
  };
  const integridade = (copiaId: string) => void verificarCopias(copias.filter(copia => copia.id === copiaId));
  const integridadeSelecionadas = () => void verificarCopias(copias.filter(copia => selecionadas.has(copia.id)));
  const cancelarIntegridade = async () => {
    cancelamentoIntegridade.current = true;
    if (!operacaoIntegridade.current) return;
    const resposta = await window.ipcAPI.googleDrive.cancelarVerificacao(operacaoIntegridade.current);
    if (!resposta.success) toast.error(resposta.error ?? 'Não foi possível interromper a conferência atual.');
  };
  const visualizar = async (copiaId: string) => {
    if (copiaEmLeituraId) return;
    const rotulo = rotuloRep(copias.find(copia => copia.id === copiaId));
    const visualizacao = ++visualizacaoAtual.current;
    const cancelada = () => visualizacao !== visualizacaoAtual.current;
    setCopiaEmLeituraId(copiaId); setOperacaoLeitura('visualizacao');
    try {
      const preparada = await window.ipcAPI.googleDrive.prepararVisualizacao(copiaId);
      if (cancelada()) return;
      if (!preparada.success || !preparada.data) { toast.error(`${rotulo}: ${preparada.error ?? 'Não foi possível preparar a visualização.'}`); return; }
      const rep = preparada.data.contexto.rep;
      const repData = {
        numero: rep.numero,
        data_requisicao: rep.data_requisicao,
        prazo: rep.prazo ?? undefined,
        tipo_solicitacao: rep.tipo_solicitacao ?? undefined,
        numero_documento: rep.numero_documento ?? undefined,
        data_documento: rep.data_documento ?? undefined,
        autoridade_solicitante: rep.autoridade_solicitante ?? undefined,
        data_acionamento: rep.data_acionamento ?? undefined,
        data_chegada: rep.data_chegada ?? undefined,
        data_saida: rep.data_saida ?? undefined,
        local_fato: rep.local_fato ?? undefined,
        latitude: rep.latitude?.toString(),
        longitude: rep.longitude?.toString(),
        observacoes: rep.observacoes ?? undefined,
        campos_especificos: rep.campos_especificos ?? undefined,
      };
      const margens = await getMargens();
      const preferenciasGdl = await obterPreferenciasAmbienteGdlEstritas().catch(() => null);
      const sessaoPlaceholders = criarSessaoPlaceholders({
        larguraUtilTabelasCm: 21 - margens.left - margens.right,
        ambienteGdl: preferenciasGdl?.ambiente ?? null,
        repData,
        solicitanteNome: preparada.data.contexto.solicitante?.nome,
        tipoExameNome: preparada.data.contexto.tipoExame.nome,
        tipoExameCodigo: preparada.data.contexto.tipoExame.codigo,
        placeholdersPersonalizados: preparada.data.contexto.placeholders,
      });
      const apresentacao = await buildPdfHeaderConfig({
        numeroRepFallback: preparada.data.contexto.rep.numero,
        usarCopiaLaudo: Boolean(preparada.data.apresentacaoJson),
        apresentacaoJson: preparada.data.apresentacaoJson,
        sessao: sessaoPlaceholders,
        estrito: true,
      });
      // Cabeçalho e fechamento já chegam resolvidos; resolvê-los de novo varreria os valores inseridos.
      const html = montarCabecalhoPrimeiraPagina(apresentacao.cabecalhoPrimeiraPagina)
        + sessaoPlaceholders.aplicarEmHtml(preparada.data.html)
        + apresentacao.fechamentoHtml;
      const pdf = await window.ipcAPI.template.previewPDF(html, margens, apresentacao.headerTemplate || undefined, preparada.data.titulo);
      if (cancelada()) return;
      if (!pdf.success || !pdf.data) { toast.error(`${rotulo}: ${pdf.error ?? 'Não foi possível gerar o PDF.'}`); return; }
      if (urlPdf.current) URL.revokeObjectURL(urlPdf.current);
      urlPdf.current = criarUrlPdf(pdf.data); setVisualizacaoUrl(urlPdf.current); setTituloVisualizacao(preparada.data.titulo); setNumeroRepVisualizacao(copias.find(copia => copia.id === copiaId)?.numeroRep ?? '');
    } finally { if (!cancelada()) { setCopiaEmLeituraId(null); setOperacaoLeitura(null); } }
  };
  const cancelarVisualizacao = () => {
    visualizacaoAtual.current += 1;
    setCopiaEmLeituraId(null); setOperacaoLeitura(null);
  };
  const proximaRestauracao = useCallback(async (fila: CopiaGoogleDrive[], indice: number, resultados: ResultadoRestauracao) => {
    resultadosRestauracaoRef.current = resultados;
    if (cancelamentoRestauracao.current || indice >= fila.length) { setRestaurando(false); setResultadosRestauracao(resultados); return; }
    const copia = fila[indice]; setIndiceRestauracao(indice); setRestaurando(true); setCopiaEmLeituraId(copia.id);
    try {
      const resposta = await window.ipcAPI.googleDrive.analisarRestauracao(copia.id);
      if (!resposta.success || !resposta.data) { await proximaRestauracao(fila, indice + 1, { ...resultados, falhas: [...resultados.falhas, resposta.error ?? `REP ${copia.numeroRep}`] }); return; }
      if (resposta.data.previa.bloqueio) {
        await window.ipcAPI.googleDrive.cancelarRestauracao(resposta.data.operacaoId);
        await proximaRestauracao(fila, indice + 1, { ...resultados, falhas: [...resultados.falhas, resposta.data.previa.bloqueio] }); return;
      }
      setRestauracaoAtual(resposta.data);
      if (resposta.data.previa.conversaNoArquivo === 'ilegivel') toast.warning(`A conversa do Assistente IA da REP ${copia.numeroRep} não pôde ser lida. O laudo será restaurado sem ela.`);
      if (!resposta.data.previa.substituiRep) {
        const confirmar = await window.ipcAPI.googleDrive.confirmarRestauracao(resposta.data.operacaoId, false);
        setRestauracaoAtual(null);
        if (!confirmar.success || !confirmar.data) await proximaRestauracao(fila, indice + 1, { ...resultados, falhas: [...resultados.falhas, confirmar.error ?? `REP ${copia.numeroRep}`] });
        else await proximaRestauracao(fila, indice + 1, { ...resultados, sucesso: resultados.sucesso + 1, restaurados: [...resultados.restaurados, { laudoId: confirmar.data.laudoId, numeroRep: copia.numeroRep, status: resposta.data.previa.status, tamanho: copia.tamanho }] });
      }
    } finally { setCopiaEmLeituraId(null); }
  }, []);
  const iniciarRestauracao = (itens: CopiaGoogleDrive[]) => {
    if (!itens.length || restaurando) return;
    cancelamentoRestauracao.current = false; resultadosRestauracaoRef.current = { sucesso: 0, falhas: [], restaurados: [] }; setFilaRestauracao(itens); setResultadosRestauracao(null); void proximaRestauracao(itens, 0, resultadosRestauracaoRef.current);
  };
  const confirmarSubstituicao = async () => {
    if (!restauracaoAtual || !filaRestauracao) return;
    const resposta = await window.ipcAPI.googleDrive.confirmarRestauracao(restauracaoAtual.operacaoId, true);
    setRestauracaoAtual(null);
    const resultados = resultadosRestauracaoRef.current;
    const copia = filaRestauracao[indiceRestauracao];
    if (!resposta.success || !resposta.data || !copia) await proximaRestauracao(filaRestauracao, indiceRestauracao + 1, { ...resultados, falhas: [...resultados.falhas, resposta.error ?? 'Falha ao restaurar a cópia.'] });
    else await proximaRestauracao(filaRestauracao, indiceRestauracao + 1, { ...resultados, sucesso: resultados.sucesso + 1, restaurados: [...resultados.restaurados, { laudoId: resposta.data.laudoId, numeroRep: copia.numeroRep, status: restauracaoAtual.previa.status, tamanho: copia.tamanho }] });
  };
  const cancelarRestauracao = async () => {
    cancelamentoRestauracao.current = true;
    if (restauracaoAtual) await window.ipcAPI.googleDrive.cancelarRestauracao(restauracaoAtual.operacaoId);
    setRestauracaoAtual(null);
    setRestaurando(false);
    setResultadosRestauracao(resultadosRestauracaoRef.current);
  };
  const abrirPastaCopia = async (copia: CopiaGoogleDrive) => {
    setCopiaAbrindoId(copia.id);
    try {
      const resposta = await window.ipcAPI.googleDrive.abrirPastaCopia(copia.id, copia.revisao);
      if (!resposta.success) toast.error(`${rotuloRep(copia)}: ${resposta.error || 'Não foi possível abrir a pasta do laudo no Drive.'}`);
    } catch (erro) { toast.error(`${rotuloRep(copia)}: ${erro instanceof Error ? erro.message : 'Erro inesperado'}`); }
    finally { setCopiaAbrindoId(null); }
  };
  const excluir = async () => {
    if (!exclusaoIds) return;
    setExcluindo(true); const falhas: string[] = [];
    try {
      for (const id of exclusaoIds) {
        const copia = copias.find(item => item.id === id);
        if (!copia) continue;
        const resposta = await window.ipcAPI.googleDrive.moverParaLixeira(copia.id, copia.revisao);
        if (!resposta.success) falhas.push(`REP ${copia.numeroRep}: ${resposta.error ?? 'falha'}`);
      }
      setExclusaoIds(null); setSelecionadas(new Set()); await carregar();
      if (falhas.length) toast.error(`${falhas.length} cópia(s) e sua(s) pasta(s) não foram enviadas para a Lixeira.`); else toast.success('Cópias e suas pastas foram enviadas para a Lixeira do Google Drive.');
    } finally { setExcluindo(false); }
  };

  const numeroRepSelecionado = laudos.find(laudo => laudo.id === laudoSelecionado)?.numeroRep ?? '';
  const contagemPorNumero = new Map<string, number>();
  for (const copia of copias) if (copia.numeroRep) contagemPorNumero.set(copia.numeroRep, (contagemPorNumero.get(copia.numeroRep) ?? 0) + 1);
  const numerosDuplicados = [...contagemPorNumero].filter(([, total]) => total > 1).map(([numero]) => numero);
  const todosSelecionados = copias.length > 0 && selecionadas.size === copias.length;
  const parcialmenteSelecionados = selecionadas.size > 0 && !todosSelecionados;
  const baixarVisualizacao = () => {
    if (!visualizacaoUrl) return;
    const link = document.createElement('a');
    link.href = visualizacaoUrl;
    link.download = `laudo-${numeroRepVisualizacao || 'google-drive'}.pdf`;
    link.click();
  };
  const copiaEmLeitura = copias.find(copia => copia.id === copiaEmLeituraId);
  const percentualBackups = estado?.percentualBackups ?? 0;
  const classeCota = percentualBackups >= 100 ? 'bg-destructive' : percentualBackups >= 80 ? 'bg-amber-500' : 'bg-primary';
  const bloqueado = Boolean(copiaEmLeituraId) || restaurando || excluindo;
  const totalPaginas = Math.max(1, Math.ceil(copias.length / itensPorPagina));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);
  const copiasPaginadas = copias.slice(paginaAtual * itensPorPagina, (paginaAtual + 1) * itensPorPagina);
  const situacaoRestauracao = !resultadosRestauracao ? null
    : resultadosRestauracao.falhas.length ? (resultadosRestauracao.sucesso ? 'parcial' : 'falha')
      : resultadosRestauracao.sucesso < (filaRestauracao?.length ?? 0) ? 'interrompida' : 'concluida';
  const restauradoUnico = resultadosRestauracao?.restaurados.length === 1 ? resultadosRestauracao.restaurados[0] : null;
  useEffect(() => { if (pagina !== paginaAtual) setPagina(paginaAtual); }, [pagina, paginaAtual]);

  return <div className="space-y-5 pb-8">
    <div className="space-y-1 pt-2">
      <h2 className="text-lg font-semibold tracking-tight">Backups no Google Drive</h2>
      <p className="text-sm text-muted-foreground">Cópias individuais protegidas na sua conta institucional.</p>
    </div>
    {estado?.aviso && <Alert variant="atencao"><AlertTitle>Atenção necessária</AlertTitle><AlertDescription>{estado.aviso}</AlertDescription></Alert>}
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-lg"><Cloud className="h-5 w-5 text-primary" />Conta e pasta</CardTitle>
        <CardDescription>A integração só acessa a pasta exclusiva do laWdo.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0"><p className="truncate font-medium">{estado?.conectado ? estado.email : 'Nenhuma conta conectada'}</p><p className="text-sm text-muted-foreground">Pasta de backups: {estado?.caminho ?? 'Meu Drive/laWdo'}</p></div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Badge className={estado?.conectado ? 'w-fit gap-1 border-emerald-600/25 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400' : 'w-fit gap-1 border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/15'}>
              {estado?.conectado ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {estado?.conectado ? 'Conectada' : 'Não conectada'}
            </Badge>
            {estado?.conectado ? <Button variant="outline" onClick={() => setConfirmacaoDesconexaoAberta(true)} disabled={desconectando || bloqueado}><Unplug className="mr-2 h-4 w-4" />Desconectar conta</Button> : <div className="flex flex-wrap items-center gap-2">{(conectando || estado?.conexaoPendente) && <span className="text-sm text-muted-foreground">Aguardando autorização no navegador…</span>}{(conectando || estado?.conexaoPendente) && <Button variant="outline" onClick={() => void cancelarConexao()}>Cancelar</Button>}<Button onClick={() => void conectar()}>{conectando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{estado?.protecaoChave === 'reconexao_necessaria' ? 'Reconectar conta institucional' : 'Conectar conta institucional'}</Button></div>}
          </div>
        </div>
      </CardContent>
    </Card>
    <Card>
      <CardHeader className="pb-4"><CardTitle className="text-lg">Envio e armazenamento</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 p-4"><div className="min-w-0"><p className="font-medium">Envio automático</p><div className="flex items-center gap-1 text-sm text-muted-foreground"><p className="truncate">Manual durante a elaboração; automático ao concluir.</p><Tooltip><TooltipTrigger asChild><button type="button" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Explicação sobre os envios ao Google Drive"><Info className="h-3.5 w-3.5" /></button></TooltipTrigger><TooltipContent>Envie cópias manualmente durante a elaboração ou automaticamente ao concluir o laudo.</TooltipContent></Tooltip></div></div><Switch checked={estado?.envioAutomatico ?? false} disabled={!estado?.conectado} onCheckedChange={ativo => void alterarAutomatico(ativo)} aria-label="Ativar envio automático" /></div>
          <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"><p className="flex shrink-0 items-center gap-2 font-medium">Enviar cópia agora{carregandoLaudos && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}</p><Select value={laudoSelecionado} onValueChange={setLaudoSelecionado} disabled={!estado?.conectado || carregandoLaudos}><SelectTrigger className="sm:flex-1"><SelectValue placeholder={carregandoLaudos ? 'Buscando laudos concluídos...' : laudos.length ? 'Selecione um laudo concluído' : 'Nenhum laudo concluído disponível'} /></SelectTrigger><SelectContent>{laudos.map(laudo => <SelectItem key={laudo.id} value={laudo.id}>REP {laudo.numeroRep} · concluído em {new Date(laudo.concluidoEm).toLocaleDateString('pt-BR')}</SelectItem>)}</SelectContent></Select><Button className="sm:shrink-0" disabled={!estado?.conectado || !laudoSelecionado} onClick={() => setConfirmacaoEnvioAberta(true)}><Upload className="mr-2 h-4 w-4" />Enviar cópia</Button></div>
        </div>
        {numerosDuplicados.length > 0 && <Alert variant="atencao"><AlertDescription>Há mais de uma cópia da REP {numerosDuplicados.join(', ')}. O próximo envio mantém somente a mais recente; ou envie as demais para a Lixeira.</AlertDescription></Alert>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3"><div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Cota de backups</p><span className="text-xs font-medium tabular-nums text-muted-foreground">{Math.round(percentualBackups)}%</span></div><p className="font-medium tabular-nums">{tamanho(estado?.backupsBytes)} de {tamanho(estado?.limiteBackupsBytes)}</p><Progress value={percentualBackups} indicatorClassName={classeCota} aria-label="Uso da cota de backups" /></div>
          <div className="flex h-full flex-col justify-center rounded-lg border bg-card px-3 py-3 text-center"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Último envio</p><p className="mt-2 break-words text-sm font-semibold tabular-nums">{estado?.ultimoEnvioEm ? new Date(estado.ultimoEnvioEm).toLocaleString('pt-BR') : 'Nenhum'}</p></div>
          <div className="flex h-full flex-col justify-center rounded-lg border bg-card px-3 py-3 text-center"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pendências</p><p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">{estado?.pendencias ?? 0}</p></div>
          <div className="flex h-full flex-col justify-center rounded-lg border bg-card px-3 py-3 text-center"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cópias disponíveis</p><p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">{copias.length}</p></div>
        </div>
      </CardContent>
    </Card>
    <Card><CardHeader className="flex-row items-center justify-between space-y-0"><div><CardTitle>Laudos no Drive</CardTitle><CardDescription>Integridade, visualização e restauração são executadas sem acessar outras pastas.{resumoCopias?.atualizadoEm ? ` Atualizado em ${new Date(resumoCopias.atualizadoEm).toLocaleString('pt-BR')}${resumoCopias.origem === 'cache' ? ' (cache local).' : '.'}` : ''}</CardDescription></div><Button variant="outline" size="icon" onClick={() => void carregar()} disabled={carregandoResumo || bloqueado} aria-label="Atualizar cópias"><RefreshCw className={carregandoResumo ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /></Button></CardHeader><CardContent className="space-y-3">
      {selecionadas.size > 0 && <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3"><p className="mr-auto text-sm">{selecionadas.size} cópia(s) selecionada(s)</p><Button size="sm" variant="outline" disabled={bloqueado} onClick={integridadeSelecionadas}>Integridade selecionados</Button><Button size="sm" variant="outline" disabled={bloqueado} onClick={() => iniciarRestauracao(copias.filter(copia => selecionadas.has(copia.id)))}>Restaurar selecionados</Button><Button size="sm" variant="destructive" disabled={bloqueado} onClick={() => setExclusaoIds([...selecionadas])}><Trash2 className="mr-2 h-4 w-4" />Excluir selecionados</Button></div>}
      {!estado?.conectado ? <p className="py-8 text-center text-sm text-muted-foreground">Conecte a conta institucional para consultar as cópias.</p> : carregandoResumo && resumoCopias === null ? <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground" role="status"><Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" /><p>Consultando cópias no Google Drive...</p></div> : copias.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Ainda não há cópias no Drive.</p> : <><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="w-10"><Checkbox checked={todosSelecionados ? true : parcialmenteSelecionados ? 'indeterminate' : false} onCheckedChange={valor => setSelecionadas(valor ? new Set(copias.map(copia => copia.id)) : new Set())} aria-label="Selecionar todas as cópias" /></TableHead><TableHead>REP</TableHead><TableHead>Arquivo</TableHead><TableHead>Última alteração</TableHead><TableHead>Integridade</TableHead><TableHead>Tamanho</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader><TableBody>{copiasPaginadas.map(copia => { const lendo = copiaEmLeituraId === copia.id; return <TableRow key={copia.id} data-state={selecionadas.has(copia.id) && 'selected'}><TableCell><Checkbox checked={selecionadas.has(copia.id)} onCheckedChange={valor => setSelecionadas(atual => { const proximo = new Set(atual); if (valor) proximo.add(copia.id); else proximo.delete(copia.id); return proximo; })} aria-label={`Selecionar REP ${copia.numeroRep}`} /></TableCell><TableCell>{copia.numeroRep || '—'}</TableCell><TableCell>{copia.nome}</TableCell><TableCell>{copia.modificadaEm ? new Date(copia.modificadaEm).toLocaleString('pt-BR') : '—'}</TableCell><TableCell>{copia.verificadaEm ? new Date(copia.verificadaEm).toLocaleString('pt-BR') : 'Nunca'}</TableCell><TableCell>{tamanho(copia.tamanho)}</TableCell><TableCell className="min-w-[560px]"><div className="flex items-center justify-end gap-2 whitespace-nowrap"><Button variant="outline" size="sm" disabled={bloqueado} onClick={() => void integridade(copia.id)}>{lendo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Integridade</Button><Button variant="outline" size="sm" disabled={bloqueado} onClick={() => void visualizar(copia.id)}>Visualizar</Button><Button variant="outline" size="sm" disabled={bloqueado} onClick={() => iniciarRestauracao([copia])}>Restaurar</Button><Button variant="outline" size="sm" disabled={bloqueado || copiaAbrindoId === copia.id} onClick={() => void abrirPastaCopia(copia)}>{copiaAbrindoId === copia.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-2 h-4 w-4" />}Abrir no Drive</Button><Button variant="ghost" size="icon" disabled={bloqueado} onClick={() => setExclusaoIds([copia.id])} aria-label={`Excluir backup da REP ${copia.numeroRep}`}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell></TableRow>; })}</TableBody></Table></div><div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1"><p className="text-sm text-muted-foreground">{copias.length} registro(s)</p><div className="flex flex-wrap items-center gap-2 sm:gap-4"><Select value={String(itensPorPagina)} onValueChange={valor => { setItensPorPagina(Number(valor)); setPagina(0); }}><SelectTrigger aria-label="Itens por página" className="h-8 w-[70px]"><SelectValue /></SelectTrigger><SelectContent side="top">{[10, 20, 30, 50].map(tamanhoPagina => <SelectItem key={tamanhoPagina} value={String(tamanhoPagina)}>{tamanhoPagina}</SelectItem>)}</SelectContent></Select><span className="text-sm font-medium">Pág {paginaAtual + 1} de {totalPaginas}</span><div className="flex items-center gap-2"><Button variant="outline" size="icon" className="size-8" disabled={paginaAtual === 0} onClick={() => setPagina(atual => Math.max(0, atual - 1))} aria-label="Página anterior"><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" className="size-8" disabled={paginaAtual >= totalPaginas - 1} onClick={() => setPagina(atual => Math.min(totalPaginas - 1, atual + 1))} aria-label="Próxima página"><ChevronRight className="h-4 w-4" /></Button></div></div></div></>}
    </CardContent></Card>
    <EnviarCopiaGoogleDriveDialog aberto={confirmacaoEnvioAberta} laudoId={laudoSelecionado || null} possuiCopiaVigente={copias.some(copia => copia.laudoId === laudoSelecionado || (numeroRepSelecionado !== '' && copia.numeroRep === numeroRepSelecionado))} onAbertoChange={setConfirmacaoEnvioAberta} onEnviado={() => void carregar()} />
    <AlertDialog open={operacaoLeitura !== null}><AlertDialogContent className="gap-0 overflow-hidden rounded-xl p-0"><AlertDialogHeader className="space-y-3 border-b bg-muted/30 px-6 py-5"><div className="flex items-center gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{operacaoLeitura === 'integridade' ? <ShieldCheck className="size-5" aria-hidden="true" /> : <FileText className="size-5" aria-hidden="true" />}</div><div className="min-w-0 space-y-1"><AlertDialogTitle>{operacaoLeitura === 'integridade' ? 'Conferindo integridade' : 'Preparando visualização'}</AlertDialogTitle>{copiaEmLeitura?.numeroRep && <p className="w-fit rounded-md bg-primary/10 px-2 py-0.5 text-sm font-semibold tabular-nums text-primary">REP {copiaEmLeitura.numeroRep}</p>}<AlertDialogDescription>{operacaoLeitura === 'integridade' ? 'A cópia é verificada sem alterar dados locais.' : 'A cópia é validada antes da geração do PDF.'}</AlertDialogDescription></div></div></AlertDialogHeader><div className="px-6 py-5" aria-live="polite"><div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground"><Progress value={null} /><div className="flex items-start gap-2"><Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden="true" /><div className="space-y-1"><p>{operacaoLeitura === 'integridade' && progressoLeitura ? `Conferindo ${copiaEmLeitura?.numeroRep ? `REP ${copiaEmLeitura.numeroRep} · ` : ''}${progressoLeitura.atual} de ${progressoLeitura.total} · ${segundosLeitura}s decorridos.` : 'Baixando, decifrando e validando a cópia.'}</p>{operacaoLeitura === 'integridade' && progressoDownload && <p className="text-xs">Recebidos: {tamanho(progressoDownload.recebidos)}{progressoDownload.total ? ` de ${tamanho(progressoDownload.total)}` : ''}.</p>}</div></div></div></div><AlertDialogFooter className="border-t bg-muted/20 px-6 py-4">{operacaoLeitura === 'visualizacao' ? <Button variant="outline" onClick={cancelarVisualizacao}>Cancelar visualização</Button> : <Button variant="outline" onClick={() => void cancelarIntegridade()}>Cancelar verificação</Button>}</AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={Boolean(filaRestauracao)} onOpenChange={aberto => { if (!aberto) void cancelarRestauracao(); }}><AlertDialogContent className="gap-0 overflow-hidden rounded-xl p-0"><AlertDialogHeader className="space-y-3 border-b bg-muted/30 px-6 py-5"><div className="flex items-center gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{situacaoRestauracao === 'concluida' ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <Download className="size-5" aria-hidden="true" />}</div><div className="min-w-0 space-y-1"><AlertDialogTitle>{situacaoRestauracao ? TITULOS_RESTAURACAO[situacaoRestauracao] : 'Restaurando laudo do Drive'}</AlertDialogTitle><AlertDialogDescription>{situacaoRestauracao ? (situacaoRestauracao === 'concluida' ? 'Os dados foram recuperados com segurança para esta instalação.' : situacaoRestauracao === 'interrompida' ? 'As cópias restantes não foram restauradas.' : 'Confira abaixo as cópias que não foram restauradas.') : filaRestauracao ? `Processando ${filaRestauracao[Math.min(indiceRestauracao, filaRestauracao.length - 1)]?.numeroRep ? `REP ${filaRestauracao[Math.min(indiceRestauracao, filaRestauracao.length - 1)].numeroRep} · ` : ''}${Math.min(indiceRestauracao + 1, filaRestauracao.length)} de ${filaRestauracao.length} cópia(s).` : ''}</AlertDialogDescription></div></div></AlertDialogHeader><div className="space-y-4 px-6 py-5" aria-live="polite">{resultadosRestauracao ? <><Alert variant={situacaoRestauracao === 'concluida' ? 'sucesso' : situacaoRestauracao === 'falha' ? 'destructive' : 'atencao'}><AlertDescription className="space-y-1"><p className="font-medium">{resultadosRestauracao.sucesso} laudo(s) restaurado(s) com sucesso.</p>{resultadosRestauracao.falhas.map(falha => <p key={falha}>{falha}</p>)}</AlertDescription></Alert>{restauradoUnico && <div className="space-y-3 rounded-lg border bg-background p-4"><div className="flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Laudo restaurado</span><span className="font-medium">REP {restauradoUnico.numeroRep}</span></div><div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm"><div className="space-y-1"><span className="block text-xs text-muted-foreground">Status</span><Badge variant="secondary">{restauradoUnico.status}</Badge></div><div className="space-y-1"><span className="block text-xs text-muted-foreground">Tamanho da cópia</span><span className="font-medium">{tamanho(restauradoUnico.tamanho)}</span></div></div></div>}</> : <><Progress value={filaRestauracao ? (indiceRestauracao / filaRestauracao.length) * 100 : 0} /><div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground"><Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden="true" /><p>{restauracaoAtual?.previa.substituiRep ? `A REP ${restauracaoAtual.previa.numeroRep} existe nesta instalação e precisa de confirmação.${restauracaoAtual.previa.conversaLocal ? ' A conversa do Assistente IA salva neste computador será descartada.' : ''}` : restaurando ? 'Conferindo a cópia, preparando figuras e gravando os dados com segurança.' : 'Preparando operação.'}</p></div></>}</div><AlertDialogFooter className="border-t bg-muted/20 px-6 py-4">{restauracaoAtual?.previa.substituiRep ? <><AlertDialogCancel onClick={() => void cancelarRestauracao()}>Cancelar fila</AlertDialogCancel><AlertDialogAction onClick={evento => { evento.preventDefault(); void confirmarSubstituicao(); }}>Substituir e continuar</AlertDialogAction></> : resultadosRestauracao ? <>{restauradoUnico && <Button variant="outline" onClick={() => { setFilaRestauracao(null); setResultadosRestauracao(null); navigate(`/laudos?status=${encodeURIComponent(restauradoUnico.status)}`); }}>Ver lista do status</Button>}{restauradoUnico && <Button onClick={() => { setFilaRestauracao(null); setResultadosRestauracao(null); navigate(`/laudos?status=${encodeURIComponent(restauradoUnico.status)}`, { state: { abrirLaudoId: restauradoUnico.laudoId } }); }}><ExternalLink className="mr-2 size-4" />Abrir no editor</Button>}{!restauradoUnico && <Button onClick={() => { setFilaRestauracao(null); setResultadosRestauracao(null); void carregar(); }}>Concluir</Button>}</> : <AlertDialogCancel onClick={() => void cancelarRestauracao()}>Cancelar após item atual</AlertDialogCancel>}</AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={Boolean(exclusaoIds)} onOpenChange={aberto => { if (!aberto && !excluindo) setExclusaoIds(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Enviar backups para a Lixeira?</AlertDialogTitle><AlertDialogDescription>{exclusaoIds?.length ?? 0} cópia(s) e sua(s) pasta(s) exclusivas serão enviadas para a Lixeira do Google Drive. A chave privada de recuperação e os demais arquivos serão preservados.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={excluindo} onClick={evento => { evento.preventDefault(); void excluir(); }}>{excluindo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar para a Lixeira</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={confirmacaoDesconexaoAberta} onOpenChange={aberto => { if (!desconectando) setConfirmacaoDesconexaoAberta(aberto); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Desconectar a conta do Google Drive?</AlertDialogTitle><AlertDialogDescription>O acesso da conta será removido deste dispositivo e a revogação da autorização será solicitada ao Google. Os backups já existentes no Drive serão preservados.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={desconectando}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={desconectando} onClick={evento => { evento.preventDefault(); void desconectar(); }}>{desconectando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Desconectar conta</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <Dialog open={Boolean(visualizacaoUrl)} onOpenChange={aberto => { if (!aberto) { if (urlPdf.current) URL.revokeObjectURL(urlPdf.current); urlPdf.current = null; setVisualizacaoUrl(null); } }}><DialogContent className="flex h-[95vh] w-[1000px] max-w-[90vw] flex-col overflow-hidden p-0"><DialogHeader className="border-b p-4"><DialogTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-primary" />Pré-visualização do Laudo (PDF){numeroRepVisualizacao && <span className="text-muted-foreground">· REP {numeroRepVisualizacao}</span>}</DialogTitle></DialogHeader><div className="flex-1 bg-slate-100 dark:bg-slate-800">{visualizacaoUrl && <iframe title={tituloVisualizacao} src={visualizacaoUrl} className="h-full w-full border-0" onError={() => toast.error('Não foi possível abrir a prévia. Baixe o PDF para visualizá-lo.')} />}</div><div className="flex justify-end gap-2 border-t bg-background p-4"><Button variant="outline" onClick={baixarVisualizacao} disabled={!visualizacaoUrl}><Download className="mr-2 h-4 w-4" />Baixar PDF</Button><Button variant="outline" onClick={() => { if (urlPdf.current) URL.revokeObjectURL(urlPdf.current); urlPdf.current = null; setVisualizacaoUrl(null); }}>Fechar</Button></div></DialogContent></Dialog>
  </div>;
}
