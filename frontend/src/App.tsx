import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { useHealth } from './hooks/useHealth';
import { ToastProvider } from './hooks/useToast';
import { opsApi } from './services/api';
import type { ActivityLog } from './types';
import { AIAnalysis } from './pages/AIAnalysis';
import { Analytics } from './pages/Analytics';
import { Dashboard } from './pages/Dashboard';
import { IncidentDetails } from './pages/IncidentDetails';
import { Incidents } from './pages/Incidents';
import { LearningHistory } from './pages/LearningHistory';
import { MemoryExplorer } from './pages/MemoryExplorer';
import { ResolutionCopilot } from './pages/ResolutionCopilot';
import { Settings } from './pages/Settings';

function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [recentEvents, setRecentEvents] = useState<ActivityLog[]>([]);
  const { health } = useHealth(30000);

  useEffect(() => {
    opsApi
      .getAnalyticsOverview()
      .then((res) => setRecentEvents(res.learning_activity || []))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen flex bg-[#060d1f] text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          health={health}
          recentEvents={recentEvents}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/incidents/:id" element={<IncidentDetails />} />
            <Route path="/ai-diagnosis" element={<AIAnalysis />} />
            <Route path="/copilot" element={<ResolutionCopilot />} />
            <Route path="/memory" element={<MemoryExplorer />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/learning-history" element={<LearningHistory />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ToastProvider>
  );
}
