import { lazy, Suspense, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import './styles/global.css';
import './styles/site.css';
import { StoreProvider } from './lib/store';
import Layout from './components/Layout';
import Home from './pages/Home';
import { Loading } from './components/ui';

const load = <T,>(f: () => Promise<T>) => f().catch(e => { try { if (!sessionStorage.getItem('jr_reloaded')) { sessionStorage.setItem('jr_reloaded', '1'); location.reload(); return new Promise<T>(() => {}); } } catch { /* ignore */ } throw e; });
window.addEventListener('load', () => setTimeout(() => { try { sessionStorage.removeItem('jr_reloaded'); } catch { /* ignore */ } }, 4000));
const S = lazy(() => load(() => import('./pages/Services').then(m => ({ default: m.ServicesPage }))));
const SD = lazy(() => load(() => import('./pages/Services').then(m => ({ default: m.ServiceDetail }))));
const P = lazy(() => load(() => import('./pages/Portfolio').then(m => ({ default: m.PortfolioPage }))));
const PD = lazy(() => load(() => import('./pages/Portfolio').then(m => ({ default: m.ProjectDetail }))));
const About = lazy(() => load(() => import('./pages/Info').then(m => ({ default: m.AboutPage }))));
const Faq = lazy(() => load(() => import('./pages/Info').then(m => ({ default: m.FaqPage }))));
const Legal = lazy(() => load(() => import('./pages/Info').then(m => ({ default: m.LegalPage }))));
const Form = lazy(() => load(() => import('./pages/Forms').then(m => ({ default: m.ProjectFormPage }))));
const Track = lazy(() => load(() => import('./pages/Forms').then(m => ({ default: m.TrackPage }))));
const Contact = lazy(() => load(() => import('./pages/Forms').then(m => ({ default: m.ContactPage }))));
const NotFound = lazy(() => load(() => import('./pages/NotFound')));
const Admin = lazy(() => load(() => import('./admin/AdminApp')));

const ToOrder = () => { const l = useLocation(); return <Navigate to={'/order' + l.search} replace />; };

function Site() {
  const fb = <div className="phd"><div className="wrap"><Loading /></div></div>;
  return <Layout><Suspense fallback={fb}><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/services" element={<S />} /><Route path="/services/:slug" element={<SD />} />
    <Route path="/portfolio" element={<P />} /><Route path="/portfolio/:slug" element={<PD />} />
    <Route path="/about" element={<About />} /><Route path="/faq" element={<Faq />} />
    <Route path="/order" element={<Form kind="order" />} />
    {/* removed extra pages — old links go to the nearest page */}
    <Route path="/request-quote" element={<ToOrder />} /><Route path="/basket" element={<Navigate to="/order" replace />} />
    <Route path="/process" element={<Navigate to="/about" replace />} /><Route path="/industries" element={<Navigate to="/services" replace />} />
    <Route path="/gallery" element={<Navigate to="/portfolio" replace />} /><Route path="/resources/*" element={<Navigate to="/faq" replace />} />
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
