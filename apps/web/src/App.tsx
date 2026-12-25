import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { getToken } from './lib/api';
import { permissionForPath } from './lib/access';
import { useAccess } from './lib/useAccess';
import { LoadingBlock } from './components/ui';
import { useI18n } from './i18n/I18nProvider';
import { Shell } from './layout/Shell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';

const StandardsPage = lazy(() => import('./pages/StandardsPage').then((module) => ({ default: module.StandardsPage })));
const ControlsPage = lazy(() => import('./pages/ControlsPage').then((module) => ({ default: module.ControlsPage })));
const ControlDetailPage = lazy(() => import('./pages/ControlDetailPage').then((module) => ({ default: module.ControlDetailPage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((module) => ({ default: module.DocumentsPage })));
const DocumentDetailPage = lazy(() => import('./pages/DocumentDetailPage').then((module) => ({ default: module.DocumentDetailPage })));
const EvidencePage = lazy(() => import('./pages/EvidencePage').then((module) => ({ default: module.EvidencePage })));
const EvidenceDetailPage = lazy(() => import('./pages/EvidenceDetailPage').then((module) => ({ default: module.EvidenceDetailPage })));
const AuditsPage = lazy(() => import('./pages/AuditsPage').then((module) => ({ default: module.AuditsPage })));
const AuditDetailPage = lazy(() => import('./pages/AuditDetailPage').then((module) => ({ default: module.AuditDetailPage })));
const FindingsPage = lazy(() => import('./pages/FindingsPage').then((module) => ({ default: module.FindingsPage })));
const FindingDetailPage = lazy(() => import('./pages/FindingDetailPage').then((module) => ({ default: module.FindingDetailPage })));
const CompliancePage = lazy(() => import('./pages/CompliancePage').then((module) => ({ default: module.CompliancePage })));
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((module) => ({ default: module.AssistantPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((module) => ({ default: module.SearchPage })));
const OrganizationPage = lazy(() => import('./pages/OrganizationPage').then((module) => ({ default: module.OrganizationPage })));
const RequestsPage = lazy(() => import('./pages/RequestsPage').then((module) => ({ default: module.RequestsPage })));
const RequestDetailPage = lazy(() => import('./pages/RequestDetailPage').then((module) => ({ default: module.RequestDetailPage })));
const CommonControlsPage = lazy(() => import('./pages/CommonControlsPage').then((module) => ({ default: module.CommonControlsPage })));
const CommonControlDetailPage = lazy(() =>
  import('./pages/CommonControlDetailPage').then((module) => ({ default: module.CommonControlDetailPage })),
);
const FrameworkMappingsPage = lazy(() =>
  import('./pages/FrameworkMappingsPage').then((module) => ({ default: module.FrameworkMappingsPage })),
);
const ConnectorsPage = lazy(() => import('./pages/ConnectorsPage').then((module) => ({ default: module.ConnectorsPage })));
const ControlTestsPage = lazy(() => import('./pages/ControlTestsPage').then((module) => ({ default: module.ControlTestsPage })));
const RisksPage = lazy(() => import('./pages/RisksPage').then((module) => ({ default: module.RisksPage })));
const RiskDetailPage = lazy(() => import('./pages/RiskDetailPage').then((module) => ({ default: module.RiskDetailPage })));
const WorkflowsPage = lazy(() => import('./pages/WorkflowsPage').then((module) => ({ default: module.WorkflowsPage })));
const PlanningPage = lazy(() => import('./pages/PlanningPage').then((module) => ({ default: module.PlanningPage })));
const IntegrityPage = lazy(() => import('./pages/IntegrityPage').then((module) => ({ default: module.IntegrityPage })));
const GapAnalysisPage = lazy(() => import('./pages/GapAnalysisPage').then((module) => ({ default: module.GapAnalysisPage })));
const RegulatoryPage = lazy(() => import('./pages/RegulatoryPage').then((module) => ({ default: module.RegulatoryPage })));
const VendorsPage = lazy(() => import('./pages/VendorsPage').then((module) => ({ default: module.VendorsPage })));
const BenchmarksPage = lazy(() => import('./pages/BenchmarksPage').then((module) => ({ default: module.BenchmarksPage })));
const OperationsPage = lazy(() => import('./pages/OperationsPage').then((module) => ({ default: module.OperationsPage })));

function RequireAuth({ children }: { children: ReactNode }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  return children;
}

function RequireAccess({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { t } = useI18n();
  const access = useAccess();
  const needed = permissionForPath(location.pathname);
  if (!access.ready) return <LoadingBlock label={t('loadingReadiness')} />;
  if (needed && !access.can(needed)) {
    const fallback = Object.entries({
      '/': 'control.read',
      '/evidence': 'evidence.read',
      '/documents': 'document.read',
      '/audits': 'audit.read',
      '/controls': 'control.read',
    } as const).find(([, code]) => access.can(code))?.[0];
    return <Navigate to={fallback ?? '/login'} replace />;
  }
  return <Suspense fallback={<LoadingBlock label={t('loadingPage')} />}>{children}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route index element={<RequireAccess><DashboardPage /></RequireAccess>} />
        <Route path="standards" element={<RequireAccess><StandardsPage /></RequireAccess>} />
        <Route path="controls" element={<RequireAccess><ControlsPage /></RequireAccess>} />
        <Route path="controls/:id" element={<RequireAccess><ControlDetailPage /></RequireAccess>} />
        <Route path="common-controls" element={<RequireAccess><CommonControlsPage /></RequireAccess>} />
        <Route path="common-controls/:id" element={<RequireAccess><CommonControlDetailPage /></RequireAccess>} />
        <Route path="framework-mappings" element={<RequireAccess><FrameworkMappingsPage /></RequireAccess>} />
        <Route path="connectors" element={<RequireAccess><ConnectorsPage /></RequireAccess>} />
        <Route path="control-tests" element={<RequireAccess><ControlTestsPage /></RequireAccess>} />
        <Route path="risks" element={<RequireAccess><RisksPage /></RequireAccess>} />
        <Route path="risks/:id" element={<RequireAccess><RiskDetailPage /></RequireAccess>} />
        <Route path="workflows" element={<RequireAccess><WorkflowsPage /></RequireAccess>} />
        <Route path="planning" element={<RequireAccess><PlanningPage /></RequireAccess>} />
        <Route path="integrity" element={<RequireAccess><IntegrityPage /></RequireAccess>} />
        <Route path="gap-analysis" element={<RequireAccess><GapAnalysisPage /></RequireAccess>} />
        <Route path="regulatory" element={<RequireAccess><RegulatoryPage /></RequireAccess>} />
        <Route path="vendors" element={<RequireAccess><VendorsPage /></RequireAccess>} />
        <Route path="benchmarks" element={<RequireAccess><BenchmarksPage /></RequireAccess>} />
        <Route path="operations" element={<RequireAccess><OperationsPage /></RequireAccess>} />
        <Route path="documents" element={<RequireAccess><DocumentsPage /></RequireAccess>} />
        <Route path="documents/:id" element={<RequireAccess><DocumentDetailPage /></RequireAccess>} />
        <Route path="evidence" element={<RequireAccess><EvidencePage /></RequireAccess>} />
        <Route path="evidence/:id" element={<RequireAccess><EvidenceDetailPage /></RequireAccess>} />
        <Route path="audits" element={<RequireAccess><AuditsPage /></RequireAccess>} />
        <Route path="audits/:id" element={<RequireAccess><AuditDetailPage /></RequireAccess>} />
        <Route path="requests" element={<RequireAccess><RequestsPage /></RequireAccess>} />
        <Route path="requests/:id" element={<RequireAccess><RequestDetailPage /></RequireAccess>} />
        <Route path="findings" element={<RequireAccess><FindingsPage /></RequireAccess>} />
        <Route path="findings/:id" element={<RequireAccess><FindingDetailPage /></RequireAccess>} />
        <Route path="compliance" element={<RequireAccess><CompliancePage /></RequireAccess>} />
        <Route path="assistant" element={<RequireAccess><AssistantPage /></RequireAccess>} />
        <Route path="reports" element={<RequireAccess><ReportsPage /></RequireAccess>} />
        <Route path="admin" element={<RequireAccess><AdminPage /></RequireAccess>} />
        <Route path="organization" element={<RequireAccess><OrganizationPage /></RequireAccess>} />
        <Route path="search" element={<RequireAccess><SearchPage /></RequireAccess>} />
      </Route>
    </Routes>
  );
}
