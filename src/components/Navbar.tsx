import React, { useState } from 'react';
import {
  Wrench,
  Coins,
  Wallet,
  Users,
  Truck,
  QrCode,
  TrendingUp,
  X,
  RefreshCw,
  Phone,
} from 'lucide-react';
import {
  WorkshopSettings,
  CustomerOrder,
  SupplierPurchaseInvoice,
  WorkshopExpense,
  SUPPORTED_CURRENCIES,
  MeasurementUnit,
} from '../types';
import { WorkshopSettingsDropdown } from './WorkshopSettingsDropdown';
import { PWAInstallButton } from './PWAInstallButton';
import { AppQRCodeCard } from './AppQRCodeCard';

export type ActiveNavTab = 'orders' | 'suppliers' | 'finances' | 'dual_currency' | 'calculator';

interface Props {
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;
  onNewOrder?: () => void;
  onNewPurchaseInvoice?: () => void;
  settings: WorkshopSettings;
  onSaveSettings: (settings: WorkshopSettings) => void;
  orders: CustomerOrder[];
  purchaseInvoices?: SupplierPurchaseInvoice[];
  expenses?: WorkshopExpense[];
  onImportData: (data: { orders: CustomerOrder[]; settings: WorkshopSettings }) => void;
  onResetData: () => void;
  onRestoreAllData?: (data: {
    settings: WorkshopSettings;
    orders: CustomerOrder[];
    purchases: SupplierPurchaseInvoice[];
    expenses: WorkshopExpense[];
  }) => void;
  onCurrencyChange: (currency: string) => void;
  onDefaultUnitChange: (unit: MeasurementUnit) => void;
}

export const forceUpdateApp = async () => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    window.location.href = window.location.origin + '/';
    return;
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.unregister();
      }
    }
    localStorage.removeItem('al_fann_build_version');
  } catch (e) {
    console.debug('Cache wipe note:', e);
  }
  // Always navigate to root '/' with cache buster so non-root subpaths never trigger server 404
  window.location.href = window.location.origin + '/?v=' + Date.now();
};

export const Navbar: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  settings,
  onSaveSettings,
  orders,
  purchaseInvoices = [],
  expenses = [],
  onImportData,
  onResetData,
  onRestoreAllData,
  onCurrencyChange,
  onDefaultUnitChange,
}) => {
  const [showQRModal, setShowQRModal] = useState(false);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs no-print w-full">
      {/* Top Workshop Identity Banner: Workshop Name & Mobile Number (Always visible on Mobile & Desktop) */}
      <div className="bg-gradient-to-l from-slate-900 via-slate-800 to-slate-900 text-white border-b border-slate-700/80">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-8 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.workshopName}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg object-contain bg-white p-0.5 shadow-xs shrink-0"
              />
            ) : (
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-700/90 border border-slate-600 flex items-center justify-center shrink-0">
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
              </div>
            )}
            <div className="min-w-0 flex items-center gap-2 flex-wrap">
              <h1 className="font-black text-white text-xs sm:text-sm leading-tight truncate">
                {settings.workshopName}
              </h1>
              {settings.ownerName && (
                <span className="hidden md:inline text-[11px] text-slate-300 font-medium truncate">
                  • {settings.ownerName}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {settings.phone ? (
              <a
                href={`tel:${settings.phone}`}
                dir="ltr"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] sm:text-xs font-mono font-bold transition-colors"
                title="رقم هاتف الورشة"
              >
                <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>{settings.phone}</span>
              </a>
            ) : (
              <span className="text-[10px] text-slate-400 hidden sm:inline">
                ألمنيوم • أكرديون • زيبرا • شتر
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-1.5 sm:px-4 lg:px-8">
        <div className="flex items-center justify-between h-12 sm:h-14 gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
          {/* 1. Right Side: Settings 3-Dashes */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* 3-Bar Hamburger Settings Button */}
            <WorkshopSettingsDropdown
              settings={settings}
              onSaveSettings={onSaveSettings}
              orders={orders}
              purchaseInvoices={purchaseInvoices}
              expenses={expenses}
              onImportData={onImportData}
              onResetData={onResetData}
              onRestoreAllData={onRestoreAllData}
            />
          </div>

          {/* 2. Main Navigation Tabs: الزبائن (بيع) | الموردين (شراء) | الأرباح والميزانية */}
          {/* Designed to fit 100% on any mobile screen without horizontal scrolling */}
          <nav className="flex items-center gap-0.5 sm:gap-1 bg-slate-100/90 p-0.5 sm:p-1 rounded-xl shrink-0">
            {/* 1. الزبائن (فواتير البيع وحساب المقايسة) */}
            <button
              id="nav-tab-orders"
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 md:px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all ${
                activeTab === 'orders'
                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/60 font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="الزبائن - فواتير البيع"
            >
              <Users
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  activeTab === 'orders' ? 'text-blue-600' : 'text-slate-500'
                }`}
              />
              <span>الزبائن</span>
              <span className="hidden md:inline text-[11px] font-medium text-slate-400">
                (فواتير البيع)
              </span>
            </button>

            {/* 2. الموردين (فواتير الشراء والخامات) */}
            <button
              id="nav-tab-suppliers"
              type="button"
              onClick={() => setActiveTab('suppliers')}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 md:px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all ${
                activeTab === 'suppliers'
                  ? 'bg-white text-amber-700 shadow-xs ring-1 ring-slate-200/60 font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="الموردين - فواتير الشراء ومستلزمات الورشة"
            >
              <Truck
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  activeTab === 'suppliers' ? 'text-amber-600' : 'text-slate-500'
                }`}
              />
              <span>الموردين</span>
              <span className="hidden md:inline text-[11px] font-medium text-slate-400">
                (فواتير الشراء)
              </span>
            </button>

            {/* 3. الأرباح والخسائر والميزانية (الحسابات والمالية) */}
            <button
              id="nav-tab-finances"
              type="button"
              onClick={() => setActiveTab('finances')}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all ${
                activeTab === 'finances' || activeTab === 'dual_currency'
                  ? 'bg-white text-purple-700 shadow-xs ring-1 ring-slate-200/60 font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="قائمة الأرباح والخسائر وحسابات العملتين والميزانية"
            >
              <TrendingUp
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  activeTab === 'finances' || activeTab === 'dual_currency' ? 'text-purple-600' : 'text-slate-500'
                }`}
              />
              <span className="hidden sm:inline">الأرباح والخسائر</span>
              <span className="sm:hidden">الأرباح والخسائر</span>
            </button>
          </nav>

          {/* 3. Left Side: Action Buttons & Currency/Unit Toggles */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Quick App QR Code & Barcode Button */}
            <button
              type="button"
              onClick={() => setShowQRModal(true)}
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] sm:text-xs font-bold transition border border-indigo-200/80 shadow-2xs cursor-pointer active:scale-95"
              title="رابط وباركود التطبيق للمحل (QR Code)"
            >
              <QrCode className="w-3.5 h-3.5 text-indigo-600" />
              <span>الباركود</span>
            </button>

            {/* PWA Install Button (أوفلاين) */}
            <PWAInstallButton />

            {/* Currency Quick Switcher (أيقونة صغيرة وقائمة منسدلة أنيقة) */}
            <div
              className="flex items-center bg-slate-100 hover:bg-slate-200/70 rounded-lg px-1.5 py-0.5 border border-slate-200 transition-colors"
              title="تغيير العملة الرئيسية"
            >
              <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <select
                value={settings.currency}
                onChange={(e) => onCurrencyChange(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 pr-1 pl-1 py-1 appearance-none cursor-pointer focus:outline-hidden"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Unit Switcher (سم / م) (visible on md+) */}
            <div
              className="hidden md:flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs"
              title="وحدة القياس"
            >
              <button
                type="button"
                onClick={() => onDefaultUnitChange('cm')}
                className={`px-1.5 py-0.5 rounded text-xs font-bold transition-all ${
                  settings.defaultUnit === 'cm'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                سم
              </button>
              <button
                type="button"
                onClick={() => onDefaultUnitChange('m')}
                className={`px-1.5 py-0.5 rounded text-xs font-bold transition-all ${
                  settings.defaultUnit === 'm'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                م
              </button>
            </div>

            {/* Real-time Cloud Sync Badge */}
            <div
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold"
              title="مزامنة لحظية مباشرة عبر جميع أجهزة الورشة"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>متزامن لحظياً</span>
            </div>

            {/* Quick Update Button on desktop */}
            <button
              type="button"
              onClick={forceUpdateApp}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold transition active:scale-95 cursor-pointer"
              title="تحديث التطبيق ومسح الكاش"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
              <span>تحديث 🔄</span>
            </button>
          </div>
        </div>
      </div>

      {/* Slim Quick Actions Sub-bar for Mobile (< lg) */}
      <div className="lg:hidden flex items-center justify-between px-2.5 py-1 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-600 font-medium gap-1.5">
        <span className="text-[10px] text-slate-500 font-bold truncate">
          {activeTab === 'orders'
            ? 'سجل فواتير البيع'
            : activeTab === 'suppliers'
            ? 'فواتير الشراء والتوريد'
            : 'الأرباح والميزانية'}
        </span>

        {/* Action Buttons for Mobile */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold"
            title="مزامنة لحظية مباشرة عبر الأجهزة"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>متزامن</span>
          </div>

          <button
            type="button"
            onClick={forceUpdateApp}
            className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-bold shadow-2xs active:scale-95 transition cursor-pointer"
            title="تحديث التطبيق للنسخة الأخيرة ومسح الكاش"
          >
            <RefreshCw className="w-3 h-3" />
            <span>تحديث 🔄</span>
          </button>

          <button
            type="button"
            onClick={() => setShowQRModal(true)}
            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[10px] font-bold shadow-2xs active:scale-95 transition cursor-pointer"
            title="عرض رابط وباركود التطبيق للمحل"
          >
            <QrCode className="w-3 h-3" />
            <span>الباركود 📲</span>
          </button>
        </div>
      </div>

      {/* Quick App QR Code / Barcode Modal */}
      {showQRModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto bg-slate-900 rounded-2xl shadow-2xl border border-slate-700 p-1">
            <button
              type="button"
              onClick={() => setShowQRModal(false)}
              className="absolute top-4 left-4 p-2 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition cursor-pointer z-10 shadow-md border border-slate-700"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
            <AppQRCodeCard
              appUrl={settings.appUrl}
              onUrlChange={(newUrl) => onSaveSettings({ ...settings, appUrl: newUrl })}
              workshopName={settings.workshopName}
              ownerName={settings.ownerName}
              phone={settings.phone}
              isCompact={false}
            />
          </div>
        </div>
      )}
    </header>
  );
};
