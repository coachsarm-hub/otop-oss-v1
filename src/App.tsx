import { useEffect, useState } from 'react';
import { api, type MetaResponse } from './lib/api';
import type { KnowledgeDocument, ServiceType, UserAccount } from './types/otop';
import { TopNav, type AppRoute } from './components/TopNav';
import { AuthModal } from './components/AuthModal';
import { LandingPage } from './components/LandingPage';
import { ServiceRequestView } from './components/ServiceRequestView';
import { TrackingView } from './components/TrackingView';
import { OfficerWorkbench } from './components/OfficerWorkbench';
import { KnowledgeRagView } from './components/KnowledgeRagView';
import { BlueprintDocsView } from './components/BlueprintDocsView';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [publicDocs, setPublicDocs] = useState<KnowledgeDocument[]>([]);
  const [selectedService, setSelectedService] = useState<ServiceType>('knowledge_product');
  const [trackCode, setTrackCode] = useState<string>('KSN-2569-0001');

  // Session token held strictly in React state memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>('normal');

  useEffect(() => {
    api.getMeta().then(setMeta).catch(() => {});
    api
      .getKnowledge(null)
      .then((res) => setPublicDocs(res.documents))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (fontScale === 'large') {
      root.style.fontSize = '18px';
    } else if (fontScale === 'xlarge') {
      root.style.fontSize = '20px';
    } else {
      root.style.fontSize = '16px';
    }
  }, [fontScale]);

  const handleSelectServiceFromLanding = (svc: ServiceType) => {
    setSelectedService(svc);
    setRoute('request');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickTrack = (code: string) => {
    setTrackCode(code);
    setRoute('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6EE] text-[#1B2A4A]">
      <TopNav
        activeRoute={route}
        onNavigate={handleNavigate}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1">
        {route === 'landing' && (
          <LandingPage
            meta={meta}
            publicDocs={publicDocs}
            onNavigate={handleNavigate}
            onSelectService={handleSelectServiceFromLanding}
            onQuickTrack={handleQuickTrack}
            fontScale={fontScale}
            onChangeFontScale={setFontScale}
          />
        )}

        {route === 'request' && (
          <ServiceRequestView
            meta={meta}
            selectedService={selectedService}
            onChangeService={setSelectedService}
            currentUser={currentUser}
            token={token}
            onOpenAuth={() => setAuthModalOpen(true)}
            onCreated={(created) => {
              setTrackCode(created.trackingCode);
              setRoute('track');
            }}
          />
        )}

        {route === 'track' && (
          <TrackingView
            initialCode={trackCode}
            currentUser={currentUser}
            token={token}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route === 'knowledge' && (
          <KnowledgeRagView meta={meta} currentUser={currentUser} token={token} />
        )}

        {route === 'workbench' && (
          <OfficerWorkbench
            meta={meta}
            currentUser={currentUser}
            token={token}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route === 'blueprint' && <BlueprintDocsView />}
      </main>

      <footer className="border-t border-[#DFD3C3] bg-[#FFFDF9] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#646D7A]">
          <div className="space-y-1">
            <p className="font-semibold text-[#1B2A4A]">
              OTOP One Stop Service จังหวัดกาฬสินธุ์ (ระบบต้นแบบข้อมูลตัวอย่าง)
            </p>
            <p>
              แยกการให้บริการคำปรึกษาออกจากระบบร้านค้า OHK Shop อย่างชัดเจน · ข้อมูลติดต่อทางการและ SLA รอยืนยัน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('knowledge')}
              className="hover:text-[#1B2A4A] underline cursor-pointer"
            >
              คลังความรู้
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('blueprint')}
              className="hover:text-[#1B2A4A] underline cursor-pointer"
            >
              Sitemap, Wireframe, Schema & ความปลอดภัย
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        token={token}
        onAuthenticated={(newToken, user) => {
          setToken(newToken);
          setCurrentUser(user);
        }}
        onLogout={() => {
          setToken(null);
          setCurrentUser(null);
        }}
      />
    </div>
  );
}
