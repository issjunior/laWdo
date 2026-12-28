import React, { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Eye, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AbasApresentacao } from '@/components/cabecalho/AbasApresentacao';
import { criarRascunhoFechamento, lerRascunhoFechamento, prepararFechamentoParaSalvar, type RascunhoFechamento } from '@/components/cabecalho/rascunho-fechamento';
import type { CategoriaItem, PlaceholderItem } from '@/components/editor/PlaceholderContextMenu';
import { converterPlaceholdersTextuais, removerFormatacaoPlaceholders } from '@/lib/utils';
import { CHAVES_REFERENCIAVEIS } from '@shared/placeholders/registro';
import { carregarApresentacaoPadrao } from '@/lib/apresentacao-laudo';
import { buildPdfHeaderConfig, montarCabecalhoPrimeiraPagina } from '@/lib/pdf-header';
import { getMargens } from '@/lib/margens';
import {
  CHAVE_CABECALHO_DOCUMENTO, CHAVE_FECHAMENTO_LAUDO, FECHAMENTO_DESATIVADO, type CabecalhoLaudo, type ParteApresentacaoLaudo,
} from '@shared/configuracoes/apresentacao-laudo';

const esquemaCategorias = z.array(z.object({ id: z.string(), label: z.string(), icone: z.string(), cor: z.string(), is_sistema: z.number().optional() }));
const esquemaPlaceholders = z.array(z.object({ id: z.string(), chave: z.string(), descricao: z.string(), categoria_id: z.string() }));
const mensagemErro = (erro: unknown) => erro instanceof Error ? erro.message : 'Erro inesperado';

export const CabecalhoPage: React.FC = () => {
  const [cabecalho, setCabecalho] = useState<CabecalhoLaudo>({ primeiraPaginaHabilitada: true, todasPaginasHabilitadas: true, primeiraPagina: '', todasPaginas: '' });
  const [fechamento, setFechamento] = useState<RascunhoFechamento>(() => criarRascunhoFechamento(FECHAMENTO_DESATIVADO, []));
  const [aba, setAba] = useState<ParteApresentacaoLaudo>('cabecalho');
  const [perito, setPerito] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [previaAberta, setPreviaAberta] = useState(false);
  const [urlPrevia, setUrlPrevia] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [categorias, setCategorias] = useState<CategoriaItem[]>([]);
  const [placeholders, setPlaceholders] = useState<PlaceholderItem[]>([]);
  const chaves = useMemo(() => [...new Set([...CHAVES_REFERENCIAVEIS, ...placeholders.map(item => item.chave), 'pagina', 'totalPaginas'])], [placeholders]);

  useEffect(() => {
    let cancelado = false;
    void (async () => {
      try {
        const [apresentacao, respostaCategorias, respostaPlaceholders] = await Promise.all([
          carregarApresentacaoPadrao(), window.ipcAPI.categoria.findAll(), window.ipcAPI.placeholder.findAll(),
        ]);
        if (cancelado) return;
        const categoriasValidas = esquemaCategorias.safeParse(respostaCategorias.success ? respostaCategorias.data : []);
        const placeholdersValidos = esquemaPlaceholders.safeParse(respostaPlaceholders.success ? respostaPlaceholders.data : []);
        const placeholdersCarregados = placeholdersValidos.success ? placeholdersValidos.data : [];
        const chavesIniciais = [...CHAVES_REFERENCIAVEIS, ...placeholdersCarregados.map(item => item.chave), 'pagina', 'totalPaginas'];
        setCategorias(categoriasValidas.success ? categoriasValidas.data : []);
        setPlaceholders(placeholdersCarregados);
        setCabecalho({
          ...apresentacao.cabecalho,
          primeiraPagina: converterPlaceholdersTextuais(apresentacao.cabecalho.primeiraPagina, chavesIniciais),
          todasPaginas: converterPlaceholdersTextuais(apresentacao.cabecalho.todasPaginas, chavesIniciais),
        });
        setFechamento(criarRascunhoFechamento(apresentacao.fechamento, chavesIniciais));
        setPerito(apresentacao.perito);
        setCarregado(true);
      } catch (falha: unknown) {
        if (!cancelado) setErro(mensagemErro(falha));
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();
    return () => { cancelado = true; };
  }, []);

  useEffect(() => () => { if (urlPrevia) URL.revokeObjectURL(urlPrevia); }, [urlPrevia]);

  const salvar = async () => {
    setSalvando(true); setErroSalvamento(null); setSucesso(null);
    try {
      const dados = aba === 'cabecalho'
        ? { ...cabecalho, primeiraPagina: removerFormatacaoPlaceholders(cabecalho.primeiraPagina), todasPaginas: removerFormatacaoPlaceholders(cabecalho.todasPaginas) }
        : prepararFechamentoParaSalvar(fechamento);
      const resposta = await window.ipcAPI.configuracao.salvar(
        aba === 'cabecalho' ? CHAVE_CABECALHO_DOCUMENTO : CHAVE_FECHAMENTO_LAUDO,
        JSON.stringify(dados), 'json', aba === 'cabecalho' ? 'Cabeçalhos e ativação dos novos laudos' : 'Fechamento dos novos laudos',
      );
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar.');
      setSucesso(aba === 'cabecalho' ? 'Cabeçalho salvo para os novos laudos.' : 'Fechamento salvo para os novos laudos.');
    } catch (falha: unknown) {
      setErroSalvamento(mensagemErro(falha));
    } finally { setSalvando(false); }
  };

  const visualizar = async () => {
    setGerandoPdf(true); setErro(null); setPreviaAberta(true);
    try {
      const { headerTemplate, cabecalhoPrimeiraPagina, fechamentoHtml } = await buildPdfHeaderConfig({
        usarCopiaLaudo: true, apresentacaoJson: { versao: 1, cabecalho, fechamento: lerRascunhoFechamento(fechamento), perito }, numeroRepFallback: '321.654-2026',
      });
      const html = montarCabecalhoPrimeiraPagina(cabecalhoPrimeiraPagina)
        + '<p>Pré-visualização do conteúdo do laudo.</p>' + fechamentoHtml;
      const resposta = await window.ipcAPI.template.previewPDF(html, await getMargens(), headerTemplate || undefined);
      if (!resposta.success || typeof resposta.data !== 'string') throw new Error(resposta.error || 'Não foi possível gerar a prévia.');
      const bytes = Uint8Array.from(atob(resposta.data), caractere => caractere.charCodeAt(0));
      setUrlPrevia(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })));
    } catch (falha: unknown) {
      setErro(mensagemErro(falha));
      setPreviaAberta(false);
    } finally { setGerandoPdf(false); }
  };

  const contextoEditor = { carregando, carregado, categorias, placeholders, chaves };

  return <TooltipProvider><div className="container mx-auto space-y-6 p-6">
    <div className="flex items-start justify-between gap-4">
      <div><h1 className="text-3xl font-bold">Cabeçalho e fechamento</h1>
        <p className="mt-2 text-muted-foreground">As configurações salvas serão aplicadas aos novos laudos. Os existentes mantêm sua configuração.</p></div>
      <Button variant="outline" onClick={() => { void visualizar(); }} disabled={!carregado || gerandoPdf || salvando}><Eye className="mr-2 h-4 w-4" />{gerandoPdf ? 'Gerando PDF...' : 'Visualizar'}</Button>
    </div>
    {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
    <AbasApresentacao {...contextoEditor} aba={aba} aoTrocarAba={novaAba => { setAba(novaAba); setErroSalvamento(null); setSucesso(null); }} salvando={salvando}
      cabecalho={cabecalho} aoAlterarCabecalho={alterar => { setCabecalho(alterar); setSucesso(null); }}
      fechamento={fechamento} aoAlterarFechamento={alterar => { setFechamento(alterar); setSucesso(null); }}
      rotuloInserirFechamento="Inserir fechamento nos laudos"
      avisoFechamentoDesativado="Desativado — não será incluído nos novos laudos"
      descricaoFechamento="Inserido uma única vez, após todo o conteúdo. Revise os templates que já contenham fechamento para evitar duplicação. A indicação de assinatura digital é apenas visual." />
    <div className="flex flex-col justify-end gap-3 sm:flex-row sm:items-center">
      {(erroSalvamento || sucesso) && <Alert variant={erroSalvamento ? 'destructive' : 'sucesso'} className="sm:w-auto sm:flex-1"><AlertDescription>{erroSalvamento || sucesso}</AlertDescription></Alert>}
      <Button onClick={() => { void salvar(); }} disabled={!carregado || salvando}><Save className="mr-2 h-4 w-4" />{salvando ? 'Salvando...' : aba === 'cabecalho' ? 'Salvar cabeçalho' : 'Salvar fechamento'}</Button>
    </div>
    <Dialog open={previaAberta} onOpenChange={setPreviaAberta}><DialogContent className="flex h-[90vh] max-w-5xl flex-col"><DialogHeader><DialogTitle>Pré-visualização do cabeçalho e fechamento</DialogTitle></DialogHeader>
      {gerandoPdf ? <p className="text-center text-muted-foreground">Gerando PDF...</p> : <iframe src={urlPrevia} title="Prévia do laudo" className="min-h-0 w-full flex-1 rounded border" />}
    </DialogContent></Dialog>
  </div></TooltipProvider>;
};
