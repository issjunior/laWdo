import { useConexaoGdl } from '@/hooks/useConexaoGdl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ReiterandoBadge } from '@/components/ui/reiterando-badge';
import { useConsultarRepReiterando } from '@/contexts/AvisosReiteracaoContext';
import { separarNaturezaExame } from '@shared/gdl/natureza-exame';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { Clock3, Filter, RefreshCw, Search, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/data-table/data-table';
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header';
import type { DefinicaoColunaTabela } from '@/components/data-table/data-table-features';
import { GdlConsultaEmAndamento } from '@/components/rep/GdlConsultaEmAndamento';
import { GdlFalhaListaAlert, normalizarFalhaListaGdl } from '@/components/rep/GdlFalhaListaAlert';
import type { FalhaListaGdlApresentavel } from '@/components/rep/GdlFalhaListaAlert';
import { GdlStatusBadge } from '@/components/rep/GdlStatusBadge';
import type { MinhaRepGdl, SnapshotMinhasRepsGdl, StatusMinhaRepGdl } from '@shared/types/gdl-minhas-reps.types';

const statusDisponiveis: StatusMinhaRepGdl[] = ['Aberta e Distribuída', 'Laudo em Execução', 'Concluída e Não Remetida'];
const esquemaSnapshot = z.object({
  atualizadoEm: z.string().datetime(),
  reps: z.array(z.object({
    idGdl: z.number().int().positive(), numero: z.string().regex(/^\d+$/), ano: z.string().regex(/^\d{4}$/),
    naturezaExame: z.string().min(1), naturezaExameComCodigo: z.string().min(1).nullable(),
    status: z.enum(statusDisponiveis), dataDesignacao: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable(),
    quantidadeFotos: z.number().int().nonnegative().nullable(),
      oficioReiterando: z.boolean().optional(),
      naturezaConfirmada: z.boolean().optional(), naturezaDivergente: z.boolean().optional(),
      naturezaConsultadaEm: z.string().optional(), statusNecessitaAtualizacao: z.boolean().optional(),
  })),
});

function formatarData(valor: string | null): string {
  if (!valor) return 'Não informada';
  return `${valor.slice(8, 10)}/${valor.slice(5, 7)}/${valor.slice(0, 4)} • ${valor.slice(11, 16)}`;
}

function normalizarBusca(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
}

type RepDaTabela = MinhaRepGdl & { codigoExame: string | null; descricaoExame: string };

function QuantidadeReps({ quantidade }: { quantidade: number }) {
  return <span className="min-w-6 rounded-md bg-muted px-1.5 py-0.5 text-center text-xs font-medium tabular-nums text-muted-foreground">
    {quantidade}<span className="sr-only"> {quantidade === 1 ? 'REP' : 'REPs'}</span>
  </span>;
}

const obterIdRep = (rep: RepDaTabela) => String(rep.idGdl);

export function GdlMinhasRepsDashboard() {
  const navegar = useNavigate();
  const consultarReiterando = useConsultarRepReiterando();
  const { resumo } = useConexaoGdl();
  const [snapshot, setSnapshot] = useState<SnapshotMinhasRepsGdl | null>(null);
  const [listagemHabilitada, setListagemHabilitada] = useState<boolean | null>(null);
  const [carregando, setCarregando] = useState(false);
  const consultaEmAndamento = useRef(false);
  const geracaoConsulta = useRef(0);
  const [erro, setErro] = useState<FalhaListaGdlApresentavel | null>(null);
  const [destinoControleColunas, setDestinoControleColunas] = useState<HTMLDivElement | null>(null);
  const [buscaRep, setBuscaRep] = useState('');
  const [codigoFiltro, setCodigoFiltro] = useState('');

  const atualizar = useCallback(async (habilitada: boolean) => {
    if (!habilitada) {
      return;
    }
    if (consultaEmAndamento.current) return;
    const geracao = geracaoConsulta.current;
    consultaEmAndamento.current = true;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.gdl.atualizarMinhasRepsCache(true);
      if (geracao !== geracaoConsulta.current) return;
      if (!resposta.success) {
        const falha = normalizarFalhaListaGdl(resposta);
        setErro(falha);
        if (falha.codigo === 'desativada') setListagemHabilitada(false);
        return;
      }
      const validacao = esquemaSnapshot.safeParse(resposta.data);
      if (!validacao.success) {
        window.ipcAPI.logError('gdl', 'Lista de REPs do GDL inválida no Dashboard', {
          campos: validacao.error.issues.map(ocorrencia => ocorrencia.path.join('.')),
        });
        setErro({ codigo: 'estrutura', detalhes: 'A resposta da lista não corresponde ao formato esperado pelo laWdo.' });
        return;
      }
      setSnapshot(validacao.data);
    } catch (falha: unknown) {
      if (geracao !== geracaoConsulta.current) return;
      window.ipcAPI.logError('gdl', 'Falha inesperada ao atualizar a lista no Dashboard', {
        tipoErro: falha instanceof Error ? falha.name : 'Erro desconhecido',
      });
      setErro({
        codigo: 'inesperado',
        detalhes: 'A interface não conseguiu concluir a atualização da lista. Consulte o log do aplicativo.',
      });
    } finally {
      consultaEmAndamento.current = false;
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    let revisao = 0;
    const atualizarLocal = () => {
      const atual = ++revisao;
      void Promise.all([window.ipcAPI.gdl.obterPreferenciaListagem(), window.ipcAPI.gdl.obterMinhasRepsCache()]).then(([preferencia, resposta]) => {
        if (!ativo || atual !== revisao) return;
        setListagemHabilitada(preferencia.success && preferencia.data?.habilitada === true);
        const validacao = esquemaSnapshot.safeParse(resposta.data);
        setSnapshot(resposta.success && validacao.success ? validacao.data : null);
      }).catch(() => { if (ativo && atual === revisao) setListagemHabilitada(false); });
    };
    const aoAlterarAvisos = (reiniciar: boolean) => {
      if (reiniciar) {
        geracaoConsulta.current += 1;
        setSnapshot(null);
        setErro(null);
      }
      atualizarLocal();
    };
    const remover = window.ipcAPI.gdl.onAvisosAlterados(aoAlterarAvisos);
    window.addEventListener('focus', atualizarLocal);
    atualizarLocal();
    return () => { ativo = false; geracaoConsulta.current += 1; remover(); window.removeEventListener('focus', atualizarLocal); };
  }, []);

  const credenciaisAusentes = resumo.problemaCredenciais === 'ausentes';
  const credenciaisIlegiveis = resumo.problemaCredenciais === 'ilegiveis';
  const credenciaisInvalidas = resumo.problemaCredenciais === 'rejeitadas';
  const orientarCredenciais = credenciaisAusentes || credenciaisIlegiveis || credenciaisInvalidas;
  const orientarAcessoGdl = !erro && listagemHabilitada === true && (resumo.aparencia === 'atencao' || resumo.aparencia === 'indisponivel');
  const snapshotExibido = listagemHabilitada === true && !orientarCredenciais ? snapshot : null;
  const repsExibidas = useMemo<RepDaTabela[]>(() => snapshotExibido?.reps.map(rep => {
    const { codigo, descricao } = separarNaturezaExame(rep.naturezaExameComCodigo ?? rep.naturezaExame);
    return {
      ...rep,
      codigoExame: codigo,
      descricaoExame: descricao,
      oficioReiterando: rep.oficioReiterando ?? consultarReiterando(`${rep.numero}/${rep.ano}`),
    };
  }) ?? [], [snapshotExibido, consultarReiterando]);
  const opcoesCodigo = useMemo(() => {
    const opcoes = new Map<string, { descricao: string; quantidade: number }>();
    for (const rep of repsExibidas) {
      if (!rep.codigoExame) continue;
      const opcao = opcoes.get(rep.codigoExame);
      if (opcao) opcao.quantidade += 1;
      else opcoes.set(rep.codigoExame, { descricao: rep.descricaoExame, quantidade: 1 });
    }
    return [...opcoes].sort(([a], [b]) => a.localeCompare(b));
  }, [repsExibidas]);
  const codigoAtivo = opcoesCodigo.some(([codigo]) => codigo === codigoFiltro) ? codigoFiltro : '';
  const repsFiltradas = useMemo(() => {
    const busca = normalizarBusca(buscaRep);
    // Com letras, os dígitos pertencem ao código ou à natureza, não ao número da REP.
    const digitos = /[A-Z]/.test(busca) ? '' : busca.replace(/\D/g, '');
    return repsExibidas.filter(rep => {
      if (codigoAtivo && rep.codigoExame !== codigoAtivo) return false;
      if (!busca) return true;
      const numeroExibido = `${rep.numero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}/${rep.ano}`;
      return numeroExibido.includes(busca)
        || (digitos.length > 0 && `${rep.numero}${rep.ano}`.includes(digitos))
        || normalizarBusca(`${rep.codigoExame ?? ''} - ${rep.descricaoExame}`).includes(busca)
        || (rep.codigoExame !== null && rep.codigoExame === busca.replace(/[\s-]/g, ''));
    });
  }, [buscaRep, codigoAtivo, repsExibidas]);
  const filtrando = Boolean(buscaRep.trim() || codigoAtivo);
  const limparFiltros = () => {
    setBuscaRep('');
    setCodigoFiltro('');
  };

  const selecionar = useCallback((rep: MinhaRepGdl) => {
    navegar('/reps', { state: { importarGdl: { numero: rep.numero, ano: rep.ano, naturezaExame: rep.naturezaExame } } });
  }, [navegar]);

  const colunas = useMemo<DefinicaoColunaTabela<RepDaTabela>[]>(() => [
    {
      id: 'numeroRep',
      meta: { titulo: 'Nº REP' },
      size: 150,
      enableHiding: false,
      accessorFn: rep => `${rep.ano}/${rep.numero.padStart(12, '0')}`,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Nº REP" />,
      cell: ({ row }) => <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Button variant="link" className="h-auto justify-start p-0 font-semibold" onClick={() => selecionar(row.original)}>
          {row.original.numero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}/{row.original.ano}
        </Button>
        <ReiterandoBadge juntoNumero numeroRep={`${row.original.numero}/${row.original.ano}`} reiterando={row.original.oficioReiterando} />
      </div>,
    },
    {
      id: 'codigoExame',
      meta: { titulo: 'Código' },
      size: 110,
      accessorFn: rep => rep.codigoExame ?? '',
      header: ({ column }) => <div className="flex items-center gap-1">
        <DataTableColumnHeader column={column} title="Código" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant={codigoAtivo ? 'default' : 'ghost'} size="icon" className="h-7 w-7"
              aria-label={codigoAtivo ? `Filtrar por código (ativo: ${codigoAtivo})` : 'Filtrar por código'}
              title={codigoAtivo ? `Filtrando por ${codigoAtivo}` : 'Filtrar por código'}>
              <Filter className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup value={codigoAtivo} onValueChange={setCodigoFiltro}>
              <DropdownMenuRadioItem value="" className="gap-6">
                <span className="flex-1">Todos os códigos</span>
                <QuantidadeReps quantidade={repsExibidas.length} />
              </DropdownMenuRadioItem>
              <DropdownMenuSeparator />
              {opcoesCodigo.map(([codigo, opcao]) => <DropdownMenuRadioItem key={codigo} value={codigo} className="gap-6">
                <span className="flex-1">{codigo} - {opcao.descricao}</span>
                <QuantidadeReps quantidade={opcao.quantidade} />
              </DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>,
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.codigoExame ?? '—'}</span>,
    },
    {
      id: 'natureza',
      meta: { titulo: 'Natureza do Exame' },
      size: 380,
      accessorFn: rep => rep.descricaoExame,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Natureza do Exame" />,
      cell: ({ row }) => <div>{row.original.descricaoExame}{row.original.naturezaDivergente && <p className="mt-1 text-xs text-muted-foreground">Natureza divergente; confirme na consulta individual.</p>}</div>,
    },
    {
      accessorKey: 'dataDesignacao',
      meta: { titulo: 'Data de designação' },
      size: 170,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Data de designação" />,
      cell: ({ row }) => formatarData(row.original.dataDesignacao),
    },
    {
      id: 'fotos',
      meta: { titulo: 'Fotos' },
      size: 90,
      accessorFn: rep => rep.quantidadeFotos ?? -1,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Fotos" />,
      cell: ({ row }) => `${row.original.quantidadeFotos ?? '—'} fotos`,
    },
    {
      accessorKey: 'status',
      meta: { titulo: 'Status' },
      size: 200,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
      cell: ({ row }) => <div><GdlStatusBadge status={row.original.status} />{row.original.statusNecessitaAtualizacao && <p className="mt-1 text-xs text-muted-foreground">Atualize a lista para conferir o status.</p>}</div>,
    },
  ], [selecionar, codigoAtivo, opcoesCodigo, repsExibidas.length]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          {snapshotExibido ? <>
            <Badge variant="secondary" className="text-sm" aria-live="polite">
              {filtrando
                ? `${repsFiltradas.length} de ${repsExibidas.length} REPs visíveis`
                : `${repsExibidas.length} ${repsExibidas.length === 1 ? 'REP' : 'REPs'}`}
            </Badge>
            {filtrando && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={limparFiltros}
              aria-label="Limpar busca e filtro" title="Limpar busca e filtro">
              <X className="h-4 w-4" />
            </Button>}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
              <Clock3 className="h-3.5 w-3.5" />
              <span>Última atualização:</span>
              <time className="font-semibold tabular-nums" dateTime={snapshotExibido.atualizadoEm}>
                {new Date(snapshotExibido.atualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </time>
            </span>
          </> : <span>Nenhuma lista recente</span>}
          {carregando && <GdlConsultaEmAndamento />}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={carregando || listagemHabilitada !== true || credenciaisAusentes || credenciaisIlegiveis} onClick={() => void atualizar(listagemHabilitada === true)}><RefreshCw className="mr-2 h-4 w-4" />Atualizar</Button>
        </div>
      </div>
      {listagemHabilitada !== false && (orientarCredenciais || orientarAcessoGdl) && <Alert variant="atencao" className="shrink-0">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-[1_1_20rem]">
            {credenciaisAusentes
              ? 'Para acessar suas REPs do GDL, abra a página API GDL, cadastre seu login, sua senha e seu CPF e salve as configurações. A listagem será ativada automaticamente.'
              : credenciaisIlegiveis
              ? resumo.orientacao
              : credenciaisInvalidas
              ? 'O GDL não aceitou as credenciais cadastradas. Abra a página API GDL, confira seu login e sua senha e salve as configurações. Depois, atualize a lista de REPs.'
              : 'Não foi possível acessar a lista de REPs do GDL. Na página API GDL, confira suas credenciais e execute o Teste de Rede. Depois, tente atualizar a lista novamente.'}
          </p>
          <Button variant="outline" size="sm" onClick={() => navegar('/gdl-config')}>Abrir API GDL</Button>
        </AlertDescription>
      </Alert>}
      {listagemHabilitada === false && <Alert variant="atencao" className="shrink-0">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="min-w-0 flex-[1_1_20rem]">A listagem de REPs do GDL está desativada. Para visualizar suas REPs, abra a página API GDL e ative a opção Listagem de REPs. Se ainda não cadastrou suas credenciais, informe login, senha e CPF e salve as configurações.</p>
          <Button variant="outline" size="sm" onClick={() => navegar('/gdl-config', { state: { focarListagemGdl: true } })}>Abrir API GDL</Button>
        </AlertDescription>
      </Alert>}
      {listagemHabilitada === true && !orientarCredenciais && erro && <GdlFalhaListaAlert falha={erro} listaSalva={Boolean(snapshotExibido)}
        onTentarNovamente={() => void atualizar(listagemHabilitada === true)} onConfigurarCredenciais={() => navegar('/gdl-config')} />}
      {snapshotExibido && <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Pesquisar REP" placeholder="Pesquisar REP, código ou natureza..." value={buscaRep}
            onChange={evento => setBuscaRep(evento.target.value)} className="pl-8" />
        </div>
        <div ref={setDestinoControleColunas} className="flex items-center" />
      </div>}
      {snapshotExibido ? <DataTable columns={colunas} data={repsFiltradas} hideSearch destinoControleColunas={destinoControleColunas}
        chavePreferencias="dashboard_gdl_disposicao"
        tamanhoPaginaFixo={20} chaveReinicioPagina={`${codigoAtivo}|${buscaRep}`}
        densidade="compacta" preencherAltura fixarPrimeiraColuna colunasAjustaveis
        enableRowPinning obterIdLinha={obterIdRep}
        defaultSorting={[{ id: 'dataDesignacao', desc: true }]} />
        : !orientarCredenciais && !orientarAcessoGdl && !carregando && listagemHabilitada && <p className="rounded-md border p-5 text-center text-sm text-muted-foreground">Nenhuma lista disponível. Use Atualizar para tentar novamente.</p>}
    </div>
  );
}
