import { lazy, Suspense, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import './styles/global.css';
import './styles/site.css';
import { StoreProvider } from './lib/store';
import Layout from './components/Layout';
import Home from './pages/Home';
import { Loading } from './components/ui';

const S = lazy(() => import('./pages/Services').then(m => ({ default: m.ServicesPage })));
const SD = lazy(() => import('./pages/Services').then(m => ({ default: m.ServiceDetail })));
const P = lazy(() => import('./pages/Portfolio').then(m => ({ default: m.PortfolioPage })));
const PD = lazy(() => import('./pages/Portfolio').then(m => ({ default: m.ProjectDetail })));
const Gal = lazy(() => import('./pages/Portfolio').then(m => ({ default: m.GalleryPage })));
const About = lazy(() => import('./pages/Info').then(m => ({ default: m.AboutPage })));
const Proc = lazy(() => import('./pages/Info').then(m => ({ default: m.ProcessPage })));
const Ind = lazy(() => import('./pages/Info').then(m => ({ default: m.IndustriesPage })));
const Faq = lazy(() => import('./pages/Info').then(m => ({ default: m.FaqPage })));
const Res = lazy(() => import('./pages/Info').then(m => ({ default: m.ResourcesPage })));
const RD = lazy(() => import('./pages/Info').then(m => ({ default: m.ResourceDetail })));
const Legal = lazy(() => import('./pages/Info').then(m => ({ default: m.LegalPage })));
const Form = lazy(() => import('./pages/Forms').then(m => ({ default: m.ProjectFormPage })));
const Track = lazy(() => import('./pages/Forms').then(m => ({ default: m.TrackPage })));
const Contact = lazy(() => import('./pages/Forms').then(m => ({ default: m.ContactPage })));
const NotFound = lazy(() => import('./pages/NotFound'));
const Admin = lazy(() => import('./admin/AdminApp'));

function Site() {
  const fb = <div className="phd"><div className="wrap"><Loading /></div></div>;
  return <Layout><Suspense fallback={fb}><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/services" element={<S />} /><Route path="/services/:slug" element={<SD />} />
    <Route path="/portfolio" element={<P />} /><Route path="/portfolio/:slug" element={<PD />} />
    <Route path="/gallery" element={<Gal />} /><Route path="/about" element={<About />} /><Route path="/process" element={<Proc />} />
    <Route path="/industries" element={<Ind />} /><Route path="/faq" element={<Faq />} />
    <Route path="/resources" element={<Res />} /><Route path="/resources/:slug" element={<RD />} />
    <Route path="/request-quote" element={<Form kind="quote" />} /><Route path="/order" element={<Form kind="order" />} />
    <Route path="/track-order" element={<Track />} /><Route path="/contact" element={<Contact />} />
    <Route path="/privacy-policy" element={<Legal k="privacy-policy" />} /><Route path="/terms" element={<Legal k="terms" />} />
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense></Layout>;
}
function Root() {
  const loc = useLocation();
  if (loc.pathname.startsWith('/admin')) return <Suspense fallback={<Loading label="Opening dashboard" />}><Routes><Route path="/admin/*" element={<Admin />} /></Routes></Suspense>;
  return <StoreProvider><Site /></StoreProvider>;
}
const Router = import.meta.env.VITE_STATIC === '1' ? MemoryRouter : BrowserRouter;
/* theme: saved choice, else the device setting */
try { const t = localStorage.getItem('jr_theme'); document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); } catch { document.documentElement.dataset.theme = 'dark'; }
createRoot(document.getElementById('root')!).render(<StrictMode><Router><Root /></Router></StrictMode>);
