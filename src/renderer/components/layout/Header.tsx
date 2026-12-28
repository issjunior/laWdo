import { Alert, AlertDescription } from '@/components/ui/alert';
import React, { useState, useEffect } from 'react';
import { EMAIL_CONTATO_LAWDO } from '@shared/contato';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { IndicadorConexaoGdl } from './IndicadorConexaoGdl';
import { IndicadorGoogleDrive } from './IndicadorGoogleDrive';
import { Info, Code2, Mail, Moon, Sun, Clock3 } from 'lucide-react';
import { toast } from 'sonner';
import { CentralAtualizacao } from '@/components/atualizacao/CentralAtualizacao';
import type { EstadoCapturaLogs } from '@shared/captura-logs/contratos';

interface HeaderProps {
  currentUser: Record<string, unknown> | null;
}

const formatadorDataCompleta = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const nomesSondasCaptura: Record<string, string> = {
  sistema: 'Sistema',
  auditoria: 'Auditoria',
  linha_tempo: 'Linha do tempo',
  desempenho: 'Desempenho',
};

const extrairNomeUsuario = (usuario: Record<string, unknown> | null): string => {
  if (!usuario) return '';

  const nome = usuario.nome;
  if (typeof nome === 'string') {
    return nome;
  }

  const name = usuario.name;
  return typeof name === 'string' ? name : '';
};

const obterPrimeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] || 'Perito';

const formatarSaudacao = (nome: string, data = new Date()): string => {
  const hora = data.getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  return `${saudacao}, ${obterPrimeiroNome(nome)} - ${formatadorDataCompleta.format(data)}`;
};

export const Header: React.FC<HeaderProps> = ({ currentUser }) => {
  const [appInfo, setAppInfo] = useState<{
    version: string;
    name: string;
    platform: string;
    osVersion: string;
    arch: string;
    memory: string;
    dbVersion: number;
  } | null>(null);
  const [falhaAppInfo, setFalhaAppInfo] = useState(false);
  const [informacoesAbertas, setInformacoesAbertas] = useState(false);
  const [capturaLogs, setCapturaLogs] = useState<EstadoCapturaLogs>({ ativa: null });
  const [agoraCaptura, setAgoraCaptura] = useState(Date.now());

  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('theme');
    return savedTheme === 'dark';
  });

  useEffect(() => {
    if (isDarkMode) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const fetchAppInfo = async () => {
      try {
        const info = await window.ipcAPI.getAppInfo();
        setAppInfo(info);
        setFalhaAppInfo(false);
      } catch {
        setFalhaAppInfo(true);
      }
    };
    fetchAppInfo();
  }, []);

  useEffect(() => {
    if (!informacoesAbertas || appInfo || !falhaAppInfo) return;
    let ativo = true;
    void window.ipcAPI.getAppInfo().then(info => {
      if (!ativo) return;
      setAppInfo(info);
      setFalhaAppInfo(false);
    }).catch(() => undefined);
    return () => { ativo = false; };
  }, [appInfo, falhaAppInfo, informacoesAbertas]);

  useEffect(() => {
    const api = window.ipcAPI.capturaLogs;
    if (!api) return;
    void api.estado().then(resposta => {
      if (resposta.success && resposta.data) setCapturaLogs(resposta.data);
    }).catch(() => undefined);
    return api.onEstadoAlterado(setCapturaLogs);
  }, []);

  useEffect(() => {
    if (!capturaLogs.ativa) return;
    const temporizador = window.setInterval(() => setAgoraCaptura(Date.now()), 1_000);
    return () => window.clearInterval(temporizador);
  }, [capturaLogs.ativa]);

  const toggleDarkMode = () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    localStorage.setItem('theme', newMode ? 'dark' : 'light');
  };

  const nomeUsuario = extrairNomeUsuario(currentUser).trim() || 'Perito';
  const saudacao = formatarSaudacao(nomeUsuario);
  const restanteCaptura = capturaLogs.ativa ? Math.max(0, Math.ceil((Date.parse(capturaLogs.ativa.terminaEm) - agoraCaptura) / 1_000)) : null;

  return (
    <header className="barra-titulo-janela flex h-11 shrink-0 items-center border-b border-sidebar-border bg-sidebar px-3 pr-[148px] text-sidebar-foreground">
      <div className="flex w-full min-w-0 items-center">
        <div className="flex min-w-0 items-center gap-3">
          <SidebarTrigger className="-ml-1 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
          <p className="truncate text-sm font-medium text-sidebar-foreground">
            {saudacao}
          </p>
        </div>
        
        <div className="ml-auto flex min-w-0 items-center gap-1">
          {capturaLogs.ativa && <div className="mr-1 flex min-w-0 items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 text-xs">
            <Clock3 className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span className="hidden max-w-[330px] truncate xl:inline">Captura: {capturaLogs.ativa.sondas.map(sonda => nomesSondasCaptura[sonda] ?? sonda).join(', ')} · {Math.floor((restanteCaptura ?? 0) / 60)}m {(restanteCaptura ?? 0) % 60}s</span>
            <span className="whitespace-nowrap xl:hidden">Captura ativa</span>
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={async () => {
              try {
                const resposta = await window.ipcAPI.capturaLogs.parar();
                if (!resposta.success) toast.error(resposta.error || 'Não foi possível encerrar a captura.');
                else toast.success('Captura encerrada e preservada.');
              } catch {
                toast.error('Não foi possível encerrar a captura.');
              }
            }}>Parar</Button>
          </div>}
          <div className="flex shrink-0 items-center gap-0.5" aria-label="Estado dos serviços">
            <IndicadorConexaoGdl key={typeof currentUser?.id === 'string' ? currentUser.id : 'sessao'} />
            <IndicadorGoogleDrive key={typeof currentUser?.id === 'string' ? currentUser.id : 'sessao'} />
          </div>
          <div className="mx-1 h-5 w-px shrink-0 bg-sidebar-border" aria-hidden="true" />

          {/* Informações do aplicativo */}
          <Dialog open={informacoesAbertas} onOpenChange={setInformacoesAbertas}>
            <DialogContent className="sm:max-w-[480px]">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Info className="h-5 w-5 text-primary" />
                  Informações
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                {appInfo ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">Nome da Aplicação</span>
                      <span className="text-sm font-bold">laWdo</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">Versão Sistema</span>
                      <Badge variant="default" className="bg-green-500 hover:bg-green-600">v{appInfo.version}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">Versão Banco de Dados</span>
                      <Badge variant="default" className="bg-green-500 hover:bg-green-600">v{appInfo.dbVersion}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">Ambiente</span>
                      <Badge variant="default" className="bg-green-500 hover:bg-green-600 capitalize">
                        {import.meta.env.DEV ? 'Desenvolvimento' : 'Produção'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-border">
                      <span className="text-xs text-muted-foreground">Edição do SO</span>
                      <span className="text-xs font-semibold">{appInfo.osVersion} ({appInfo.arch})</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Memória RAM</span>
                      <span className="text-xs font-semibold">{appInfo.memory}</span>
                    </div>
                  </div>
                ) : falhaAppInfo ? (
                  <Alert variant="destructive">
                    <AlertDescription>Não foi possível carregar as informações do aplicativo. Feche esta janela e tente novamente mais tarde.</AlertDescription>
                  </Alert>
                ) : (
                  <div className="flex items-center justify-center py-8 text-muted-foreground">
                    Carregando...
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-border">
                  <h4 className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">Canais de Contato</h4>
                  <div className="grid grid-cols-1 gap-2">
                    <a
                      href="https://github.com/issjunior/laWdo"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-2 rounded-md hover:bg-muted transition-colors group"
                    >
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20">
                        <Code2 className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">Repositório GitHub</span>
                        <span className="text-[10px] text-muted-foreground">issjunior/laWdo</span>
                      </div>
                    </a>
                    <button
                      onClick={async () => {
                        try {
                          const resposta = await window.ipcAPI.copiarEmailContato();
                          if (resposta.success) toast.success('E-mail copiado!');
                          else toast.error('Não foi possível copiar o e-mail.');
                        } catch {
                          toast.error('Não foi possível copiar o e-mail.');
                        }
                      }}
                      className="flex items-center gap-3 p-2 rounded-md hover:bg-muted transition-colors group cursor-pointer w-full text-left"
                    >
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20">
                        <Mail className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">Dúvidas e sugestões</span>
                        <span className="text-[10px] text-muted-foreground">{EMAIL_CONTATO_LAWDO}</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-primary/5 p-3 border border-primary/10">
                  <p className="text-[10px] text-center text-muted-foreground italic">
                    Sistema desenvolvido para automatização de laudos periciais.
                  </p>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <CentralAtualizacao versaoApp={appInfo?.version} />

          <div className="mx-1 h-5 w-px shrink-0 bg-sidebar-border" aria-hidden="true" />
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleDarkMode}
            className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            title={isDarkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            aria-label={isDarkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
          >
            {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setInformacoesAbertas(true)}
            className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            title="Informações do aplicativo"
            aria-label="Informações do aplicativo"
          >
            <Info className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
};
