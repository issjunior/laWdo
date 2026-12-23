import { ConexaoGdlProvider } from '@/contexts/ConexaoGdlContext';
import React, { useState, lazy, Suspense, useMemo } from 'react';
import { createHashRouter, createRoutesFromElements, RouterProvider, Route, Link, Outlet } from 'react-router';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { AvisosReiteracaoProvider } from '@/contexts/AvisosReiteracaoContext';
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const SolicitantesPage = lazy(() => import('@/pages/SolicitantesPage').then(m => ({ default: m.SolicitantesPage })));
const TiposExamePage = lazy(() => import('@/pages/TiposExamePage').then(m => ({ default: m.TiposExamePage })));
const PerfilPage = lazy(() => import('@/pages/PerfilPage').then(m => ({ default: m.PerfilPage })));
const CabecalhoPage = lazy(() => import('@/pages/CabecalhoPage').then(m => ({ default: m.CabecalhoPage })));
const REPsPage = lazy(() => import('@/pages/REPsPage').then(m => ({ default: m.REPsPage })));
const PlaceholdersPage = lazy(() => import('@/pages/PlaceholdersPage').then(m => ({ default: m.PlaceholdersPage })));
const TemplatesPage = lazy(() => import('@/pages/TemplatesPage').then(m => ({ default: m.TemplatesPage })));
const LaudosPage = lazy(() => import('@/pages/LaudosPage').then(m => ({ default: m.LaudosPage })));
const ModelosIAPage = lazy(() => import('@/pages/ModelosIAPage').then(m => ({ default: m.ModelosIAPage })));
const ImagensPage = lazy(() => import('@/pages/ImagensPage').then(m => ({ default: m.ImagensPage })));
const BackupPage = lazy(() => import('@/pages/BackupPage').then(m => ({ default: m.BackupPage })));
const ProjeteisPage = lazy(() => import('@/pages/ProjeteisPage').then(m => ({ default: m.ProjeteisPage })));
const CroquiPage = lazy(() => import('@/pages/CroquiPage').then(m => ({ default: m.CroquiPage })));
const LogsPage = lazy(() => import('@/pages/LogsPage').then(m => ({ default: m.LogsPage })));
const GdlConfigPage = lazy(() => import('@/pages/GdlConfigPage').then(m => ({ default: m.GdlConfigPage })));
const MargensPage = lazy(() => import('@/pages/MargensPage').then(m => ({ default: m.MargensPage })));
const ProxyRedePage = lazy(() => import('@/pages/ProxyRedePage').then(m => ({ default: m.ProxyRedePage })));
const IlustracoesPanelWindow = lazy(() => import('@/pages/IlustracoesPanelWindow'));
const PainelIaWindow = lazy(() => import('@/pages/PainelIaWindow'));
const PecasPage = lazy(() => import('@/pages/PecasPage'));
const CategoriasPecasPage = lazy(() => import('@/pages/CategoriasPecasPage'));
const WizardsPage = lazy(() => import('@/pages/WizardsPage'));
const WizardEditorPage = lazy(() => import('@/pages/WizardEditorPage'));
const WizardLaudoPage = lazy(() => import('@/pages/WizardLaudoPage'));
import { AuthPage } from '@/pages/AuthPage';
import { AtualizacaoAgendadaPage } from '@/pages/AtualizacaoAgendadaPage';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AvisoProxyRede } from '@/components/rede/AvisoProxyRede';
import { ROTA_PROXY_REDE } from '@shared/types/rede.types';
import { DiagnosticoBridge } from '@/components/diagnostico/DiagnosticoBridge';
import { DesempenhoBridge } from '@/components/desempenho/DesempenhoBridge';
import { AlteracoesPendentesProvider, useSolicitarSaida } from '@/contexts/AlteracoesPendentesContext';
import { CHAVE_USUARIO_SESSAO, lerUsuarioSessao, salvarUsuarioSessao, type UsuarioSessao } from '@/lib/usuario-sessao';
import './styles/globals.css';

const Layout: React.FC<{ children: React.ReactNode; onLogout: () => void; currentUser: UsuarioSessao | null }> = ({
  children,
  onLogout,
  currentUser,
}) => {
  return (
    <SidebarProvider className="h-screen min-h-0 flex-col overflow-hidden bg-sidebar">
      <Header currentUser={currentUser} />
      <div className="flex min-h-0 flex-1">
        <AppSidebar currentUser={currentUser} onLogout={onLogout} />
        <SidebarInset className="min-w-0">
          <div className="flex h-full flex-col overflow-hidden bg-background">
            <main id="conteudo-principal" data-diagnostico-id="layout.conteudo-principal" className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6">
              <div className="mx-auto h-full min-h-0 min-w-0 max-w-[1600px]">
                {children}
              </div>
            </main>
            <Footer />
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
};

const NotFoundPage = () => (
  <div className="container mx-auto p-6">
    <div className="text-center py-16">
      <h1 className="text-3xl font-bold mb-4">404 — Página não encontrada</h1>
      <p className="text-gray-600 mb-8">A página que você está procurando não existe.</p>
      <Link
        to="/"
        className="inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
      >
        Ir para Dashboard
      </Link>
    </div>
  </div>
);

const EstruturaRoteada = ({ onLogout, currentUser }: {
  onLogout: () => void;
  currentUser: UsuarioSessao | null;
}) => {
  const solicitarSaida = useSolicitarSaida();
  return (
    <ConexaoGdlProvider key={currentUser?.id}><Layout onLogout={() => solicitarSaida(onLogout)} currentUser={currentUser}>
      <AvisoProxyRede />
      <AvisosReiteracaoProvider key={currentUser?.id}><Outlet /></AvisosReiteracaoProvider>
    </Layout></ConexaoGdlProvider>
  );
};

const App = () => {
  const isPanelWindow = window.location.hash.startsWith('#/panel-ilustracoes') || window.location.hash.startsWith('#/painel-ia');
  const [currentUser, setCurrentUser] = useState<UsuarioSessao | null>(() => {
    if (!isPanelWindow) return null;
    return lerUsuarioSessao();
  });

  const handleAuthenticated = (user: Record<string, unknown>) => {
    const usuarioSessao = salvarUsuarioSessao(user);
    setCurrentUser(usuarioSessao);
  };

  const handleLogout = () => {
    void window.ipcAPI.logout();
    sessionStorage.removeItem(CHAVE_USUARIO_SESSAO);
    setCurrentUser(null);
  };

  const roteador = useMemo(() => createHashRouter(createRoutesFromElements(
    <Route element={<AlteracoesPendentesProvider><DiagnosticoBridge currentUser={currentUser} painelIlustracoes={isPanelWindow} /><DesempenhoBridge /><Suspense fallback={<div className="flex items-center justify-center h-64 text-muted-foreground">Carregando...</div>}><Outlet /></Suspense></AlteracoesPendentesProvider>}>
      <Route path="/panel-ilustracoes" element={<IlustracoesPanelWindow />} />
      <Route path="/painel-ia" element={<PainelIaWindow />} />
      <Route element={<EstruturaRoteada onLogout={handleLogout} currentUser={currentUser} />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/solicitantes" element={<SolicitantesPage />} />
        <Route path="/tipos-exame" element={<TiposExamePage />} />
        <Route path="/perfil" element={<PerfilPage />} />
        <Route path="/cabecalho" element={<CabecalhoPage />} />
        <Route path="/reps" element={<REPsPage />} />
        <Route path="/placeholders" element={<PlaceholdersPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/laudos" element={<LaudosPage />} />
        <Route path="/modelos-ia" element={<ModelosIAPage />} />
        <Route path="/imagens" element={<ImagensPage />} />
        <Route path="/backup" element={<BackupPage currentUser={currentUser} />} />
        <Route path="/projeteis" element={<ProjeteisPage />} />
        <Route path="/croqui" element={<CroquiPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/gdl-config" element={<GdlConfigPage />} />
        <Route path="/margens" element={<MargensPage />} />
        <Route path={ROTA_PROXY_REDE} element={<ProxyRedePage />} />
        <Route path="/pecas" element={<PecasPage />} />
        <Route path="/categorias-pecas" element={<CategoriasPecasPage />} />
        <Route path="/wizards" element={<WizardsPage />} />
        <Route path="/wizards/:id" element={<WizardEditorPage />} />
        <Route path="/reps/:repId/wizard" element={<WizardLaudoPage />} />
        <Route path="/laudos/:laudoId/wizard" element={<WizardLaudoPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Route>
  )), [currentUser, isPanelWindow]);

  return (
    <ErrorBoundary>
      <Toaster
        richColors
        closeButton
        visibleToasts={5}
        position="bottom-right"
        duration={4000}
      />
      {window.location.hash.startsWith('#/atualizacao-agendada') ? (
        <AtualizacaoAgendadaPage />
      ) : !currentUser && !isPanelWindow ? (
        <AuthPage onAuthenticated={handleAuthenticated} />
      ) : (
        <RouterProvider router={roteador} />
      )}
    </ErrorBoundary>
  );
};

export default App;
