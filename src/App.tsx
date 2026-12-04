import React, { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { AboutPage } from './pages/AboutPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { CanariesPage } from './pages/CanariesPage';
import { DetectorPage } from './pages/DetectorPage';
import { LiveFeedPage } from './pages/LiveFeedPage';
import { PlaygroundPage } from './pages/PlaygroundPage';
import { PoliciesPage } from './pages/PoliciesPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SessionsPage } from './pages/SessionsPage';
import { AegisProvider, useAegis } from './state/store';

const ConsoleShell: React.FC = () => {
  const { activePage } = useAegis();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderPage = () => {
    switch (activePage) {
      case 'live-feed':
        return <LiveFeedPage />;
      case 'playground':
        return <PlaygroundPage />;
      case 'scenarios':
        return <ScenariosPage />;
      case 'sessions':
        return <SessionsPage />;
      case 'policies':
        return <PoliciesPage />;
      case 'canaries':
        return <CanariesPage />;
      case 'detector':
        return <DetectorPage />;
      case 'audit-log':
        return <AuditLogPage />;
      case 'benchmark':
        return <BenchmarkPage />;
      case 'about':
        return <AboutPage />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#E6EDF3] flex">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AegisProvider>
      <ConsoleShell />
    </AegisProvider>
  );
}
