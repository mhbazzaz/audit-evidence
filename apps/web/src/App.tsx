import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { getToken } from './lib/api';
import { permissionForPath } from './lib/access';
import { useAccess } from './lib/useAccess';
import { LoadingBlock } from './components/ui';
import { useI18n } from './i18n/I18nProvider';
import { Shell } from './layout/Shell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { StandardsPage } from './pages/StandardsPage';
import { ControlsPage } from './pages/ControlsPage';
import { ControlDetailPage } from './pages/ControlDetailPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { DocumentDetailPage } from './pages/DocumentDetailPage';
import { EvidencePage } from './pages/EvidencePage';
import { EvidenceDetailPage } from './pages/EvidenceDetailPage';
import { AuditsPage } from './pages/AuditsPage';
import { AuditDetailPage } from './pages/AuditDetailPage';
import { FindingsPage } from './pages/FindingsPage';
import { FindingDetailPage } from './pages/FindingDetailPage';
import { CompliancePage } from './pages/CompliancePage';
import { AssistantPage } from './pages/AssistantPage';
import { ReportsPage } from './pages/ReportsPage';
import { AdminPage } from './pages/AdminPage';
import { OrganizationPage } from './pages/OrganizationPage';
import { SearchPage } from './pages/SearchPage';
import { RequestsPage } from './pages/RequestsPage';
import { RequestDetailPage } from './pages/RequestDetailPage';
import { CommonControlsPage } from './pages/CommonControlsPage';
import { CommonControlDetailPage } from './pages/CommonControlDetailPage';
import { FrameworkMappingsPage } from './pages/FrameworkMappingsPage';
import { ConnectorsPage } from './pages/ConnectorsPage';
import { ControlTestsPage } from './pages/ControlTestsPage';
import { RisksPage } from './pages/RisksPage';
import { RiskDetailPage } from './pages/RiskDetailPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { PlanningPage } from './pages/PlanningPage';
import { IntegrityPage } from './pages/IntegrityPage';
import { GapAnalysisPage } from './pages/GapAnalysisPage';
import { RegulatoryPage } from './pages/RegulatoryPage';
import { VendorsPage } from './pages/VendorsPage';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { OperationsPage } from './pages/OperationsPage';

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
  return children;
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
