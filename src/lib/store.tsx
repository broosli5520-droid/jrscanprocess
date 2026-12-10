import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';

export interface Svc { id: number; slug: string; title: string; category_id: number | null; summary: string; price_from: number | null; hero_media_id: number | null; verified: number; sort: number }
export interface Boot { settings: Record<string, any>; services: Svc[]; categories: { id: number; name: string }[] }
export interface BasketItem { uid: string; service: string; title: string; quantity: number; width_mm?: string; height_mm?: string; material?: string; finish?: string; specs: Record<string, string>; notes?: string }

interface Store { boot: Boot | null; basket: BasketItem[]; setBasket: (b: BasketItem[]) => void; addItem: (i: Omit<BasketItem, 'uid'>) => void; wa: (text?: string) => string | null }
const Ctx = createContext<Store>(null!);
const KEY = 'jr_basket_v1';

export function StoreProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [basket, setB] = useState<BasketItem[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } });
  useEffect(() => { api<Boot>('/api/public/bootstrap').then(b => { if (!b || !b.settings || !Array.isArray(b.services) || !Array.isArray(b.categories)) throw new Error('Invalid bootstrap response'); setBoot(b); }).catch(() => setBoot({ settings: {}, services: [], categories: [] })); }, []);
  useEffect(() => { // apply brand colours from the dashboard
    const c = boot?.settings?.brand?.colors; if (!c) return; const r = document.documentElement.style;
    for (const k of ['accent', 'sky']) { const v = (c as any)[k]; if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) r.setProperty(`--${k}`, v); } // only brand accents are editable; base colours belong to the theme
  }, [boot]);
  const v = useMemo<Store>(() => {
    const setBasket = (b: BasketItem[]) => { setB(b); try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* storage unavailable */ } };
    return {
      boot, basket, setBasket,
      addItem: i => setBasket([...basket, { ...i, uid: Math.random().toString(36).slice(2, 9) }]),
      wa: (text?: string) => { const n = String(boot?.settings?.whatsapp?.number || '').replace(/\D/g, ''); if (!n) return null; return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`; },
    };
  }, [boot, basket]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx);
