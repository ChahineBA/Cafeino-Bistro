"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, BellRing, Check, TriangleAlert, X } from 'lucide-react';
import { useStockAlerts } from '@/hooks/useStock';
import { describeAlert, formatStockQuantity } from '@/lib/stock';
import { StockAlert } from '@/types';

// Each time an item drops to its alert level is a separate alert (low_since changes),
// so a popup is shown once per drop and again after a restock runs out.
const SEEN_KEY = 'cafeino.stockAlertsSeen';
const alertKey = (a: StockAlert) => `${a._id}:${a.low_since ?? ''}`;
const POPUP_SECONDS = 15;

const noSubscribe = () => () => {};

const loadSeen = (): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

/** Admin header bell: low-stock count, a list on click, and a popup when something runs low. */
export function StockAlertBell() {
  const { data: alerts = [] } = useStockAlerts();
  // The Stock page lists low items itself, so no popup there.
  const onStockPage = usePathname() === '/admin/stock';
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>(loadSeen);
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The popup is drawn on <body>: the header blur would otherwise pin 'fixed' to the header.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);

  const markAllSeen = useCallback((keys: string[]) => {
    setSeen(keys);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(keys));
    } catch {
      // Private mode or full storage: the popup may just show again next time.
    }
  }, []);

  const currentKeys = alerts.map(alertKey);
  const fresh = alerts.filter((a) => !seen.includes(alertKey(a)));
  const freshKey = fresh.map(alertKey).join(',');
  const currentKeysJoined = currentKeys.join(',');

  // Hide the popup by itself after a while; the bell keeps showing the count.
  useEffect(() => {
    if (!freshKey) return;
    const timer = setTimeout(() => markAllSeen(currentKeysJoined.split(',')), POPUP_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [freshKey, currentKeysJoined, markAllSeen]);

  // Close the list when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    markAllSeen(currentKeys);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={toggle}
        aria-label={alerts.length ? `${alerts.length} stock alert${alerts.length > 1 ? 's' : ''}` : 'No stock alerts'}
        title="Stock alerts"
        className="relative p-3 rounded-xl hover:bg-white/50 transition-colors"
      >
        {alerts.length > 0 ? <BellRing className="w-5 h-5 text-[#C17817]" /> : <Bell className="w-5 h-5 text-[#6B6B63]" />}
        {alerts.length > 0 && (
          <motion.span
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="absolute top-1 right-1 min-w-5 h-5 px-1 bg-red-500 text-white text-[11px] font-bold rounded-full flex items-center justify-center"
          >
            {alerts.length}
          </motion.span>
        )}
      </motion.button>

      {/* List */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            className="absolute right-0 top-full mt-2 w-80 z-50 bg-white rounded-2xl shadow-2xl border border-[#E8E8E5] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E8E8E5]">
              <p className="font-bold text-[#1A1614]">Stock alerts</p>
            </div>
            {alerts.length === 0 ? (
              <div className="px-5 py-6 text-center text-sm text-[#6B6B63]">
                <Check className="w-6 h-6 mx-auto mb-2 text-green-500" />
                Everything is above its alert level.
              </div>
            ) : (
              <ul className="max-h-80 overflow-y-auto divide-y divide-[#F0F0EE]">
                {alerts.map((a) => (
                  <li key={a._id} className="px-5 py-3 flex items-start gap-3">
                    <TriangleAlert className={`w-4 h-4 mt-0.5 flex-shrink-0 ${a.quantity <= 0 ? 'text-red-500' : 'text-amber-500'}`} />
                    <div className="text-sm">
                      <p className="font-semibold text-[#1A1614]">{a.name}</p>
                      <p className={a.quantity <= 0 ? 'text-red-600' : 'text-[#6B6B63]'}>
                        {describeAlert(a)} · alert at {formatStockQuantity(a.alert_threshold, a.unit)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/admin/stock"
              onClick={() => setOpen(false)}
              className="block px-5 py-3 text-center text-sm font-bold text-[#C17817] bg-[#FAFAF8] hover:bg-[#F5F5F3]"
            >
              Open Stock
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popup when something newly runs low */}
      {inBrowser && createPortal(
        <AnimatePresence>
          {fresh.length > 0 && !open && !onStockPage && (
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              role="alert"
              className="fixed bottom-6 right-6 z-[60] w-80 bg-white rounded-2xl shadow-2xl border-2 border-amber-300 overflow-hidden"
            >
              <div className="flex items-start gap-3 p-4">
                <div className="p-2 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 shadow">
                  <TriangleAlert className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1 text-sm">
                  <p className="font-bold text-[#1A1614] mb-1">
                    {fresh.length === 1 ? 'Running low' : `${fresh.length} items running low`}
                  </p>
                  <ul className="space-y-0.5 text-[#6B6B63]">
                    {fresh.slice(0, 4).map((a) => (
                      <li key={a._id}>
                        <span className="font-semibold text-[#1A1614]">{a.name}</span>: {describeAlert(a)}
                      </li>
                    ))}
                    {fresh.length > 4 && <li>and {fresh.length - 4} more</li>}
                  </ul>
                  <Link
                    href="/admin/stock"
                    onClick={() => markAllSeen(currentKeys)}
                    className="inline-block mt-2 font-bold text-[#C17817] hover:underline"
                  >
                    Open Stock
                  </Link>
                </div>
                <button
                  onClick={() => markAllSeen(currentKeys)}
                  aria-label="Dismiss"
                  className="p-1 rounded-lg hover:bg-[#F5F5F3]"
                >
                  <X className="w-4 h-4 text-[#6B6B63]" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
