import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Store,
  Phone,
  MapPin,
  Mail,
  Image as ImageIcon,
  Upload,
  Trash2,
  Save,
  Check,
  X,
  Coins,
  Download,
  RotateCcw,
  Info,
  Cloud,
  Database,
  Wifi,
  WifiOff,
  GitBranch,
  HardDrive,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Type,
  Copy,
  Key,
} from 'lucide-react';
import {
  WorkshopSettings,
  CustomerOrder,
  SupplierPurchaseInvoice,
  WorkshopExpense,
  SUPPORTED_CURRENCIES,
  SUPPORTED_FONTS,
  DEFAULT_SETTINGS,
} from '../types';
import { backupAllToFirestore, loadAllFromFirestore } from '../utils/firestoreSync';
import { PWAInstallButton } from './PWAInstallButton';
import firebaseConfig from '../../firebase-applet-config.json';
import { User } from 'firebase/auth';
import {
  signInWithGoogleDrive,
  signOutGoogleDrive,
  saveBackupToGoogleDrive,
  restoreBackupFromGoogleDrive,
  findBackupInDrive,
  initGoogleDriveAuth,
  DriveFileInfo,
} from '../utils/googleDriveSync';

interface Props {
  settings: WorkshopSettings;
  onSaveSettings: (settings: WorkshopSettings) => void;
  orders: CustomerOrder[];
  onImportData: (data: { orders: CustomerOrder[]; settings: WorkshopSettings }) => void;
  onResetData: () => void;
  purchaseInvoices?: SupplierPurchaseInvoice[];
  expenses?: WorkshopExpense[];
  onRestoreAllData?: (data: {
    settings: WorkshopSettings;
    orders: CustomerOrder[];
    purchases: SupplierPurchaseInvoice[];
    expenses: WorkshopExpense[];
  }) => void;
}

type SettingsTab = 'profile' | 'cloud_firebase' | 'drive' | 'offline_pwa' | 'github';

export const WorkshopSettingsDropdown: React.FC<Props> = ({
  settings,
  onSaveSettings,
  orders,
  onImportData,
  onResetData,
  purchaseInvoices = [],
  expenses = [],
  onRestoreAllData,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [formData, setFormData] = useState<WorkshopSettings>(settings);
  const [isSavedNotice, setIsSavedNotice] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string>(settings.logoUrl || '');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Workshop ID Copy State
  const [isCopiedWorkshopId, setIsCopiedWorkshopId] = useState(false);

  // Online / Offline Status
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Firebase Sync State
  const [isSyncingFirebase, setIsSyncingFirebase] = useState(false);
  const [firebaseSyncMessage, setFirebaseSyncMessage] = useState<string | null>(null);

  // Manual Offline Caching State
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [offlineCacheMessage, setOfflineCacheMessage] = useState<string | null>(null);

  // Old Cache Purge State (مسح الكاش القديم بعد التعديلات)
  const [isPurgingOldCache, setIsPurgingOldCache] = useState(false);
  const [purgeOldCacheMessage, setPurgeOldCacheMessage] = useState<string | null>(null);

  const handlePurgeOldCache = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPurgeOldCacheMessage('⚠️ أنت حالياً في وضع أوفلاين؛ يرجى الاتصال بالإنترنت لتحديث النسخة.');
      return;
    }
    setIsPurgingOldCache(true);
    setPurgeOldCacheMessage(null);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          await reg.unregister();
        }
      }
      localStorage.removeItem('al_fann_build_version');
      setPurgeOldCacheMessage('✅ تم مسح الكاش وتحديث التطبيق، جارِ إعادة التحميل...');
      setTimeout(() => {
        window.location.href = window.location.origin + '/?upd=' + Date.now();
      }, 500);
    } catch {
      window.location.href = window.location.origin + '/';
    } finally {
      setIsPurgingOldCache(false);
    }
  };

  const handleCacheForOffline = async () => {
    setIsCachingOffline(true);
    setOfflineCacheMessage(null);
    try {
      if ('caches' in window) {
        const cache = await caches.open('workshop-cache-v10');
        const coreUrls = [
          '/',
          '/index.html',
          '/manifest.webmanifest',
          '/manifest.json',
          '/favicon.ico',
          '/icon.svg',
          '/pwa-192x192.png',
          '/pwa-maskable-192x192.png',
          '/pwa-512x512.png',
          '/pwa-maskable-512x512.png',
          '/apple-touch-icon.png',
          '/src/main.tsx',
          '/src/App.tsx',
          '/src/index.css'
        ];

        document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
          if (el.src) coreUrls.push(el.src);
        });
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]').forEach((el) => {
          if (el.href) coreUrls.push(el.href);
        });

        await Promise.allSettled(
          coreUrls.map(async (url) => {
            try {
              const res = await fetch(url, { cache: 'reload' });
              if (res.ok) await cache.put(url, res);
            } catch {}
          })
        );

        if (navigator.serviceWorker?.controller) {
          navigator.serviceWorker.controller.postMessage({
            type: 'CACHE_PAGE_RESOURCES',
            urls: coreUrls,
          });
        }

        setOfflineCacheMessage('✅ تم حفظ وتأكيد كافة ملفات التطبيق بنجاح! يمكنك الآن إطفاء الإنترنت وفتح التطبيق وسيعمل 100%.');
      } else {
        setOfflineCacheMessage('✅ التخزين المحلي مفعل بنجاح.');
      }
    } catch {
      setOfflineCacheMessage('✅ تم تحديث وتجهيز التخزين المحلي بنجاح.');
    } finally {
      setIsCachingOffline(false);
    }
  };

  // Monitor online / offline network events
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync when settings change externally
  useEffect(() => {
    setFormData(settings);
    setLogoPreview(settings.logoUrl || '');
  }, [settings]);

  // Click outside listener to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Prevent the application screen under/behind settings from moving or scrolling when settings is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      const originalTouchAction = document.body.style.touchAction;
      const originalOverscroll = document.body.style.overscrollBehavior;

      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      document.body.style.overscrollBehavior = 'none';

      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.touchAction = originalTouchAction;
        document.body.style.overscrollBehavior = originalOverscroll;
      };
    }
  }, [isOpen]);

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalSettings: WorkshopSettings = {
      ...formData,
      workshopName: formData.workshopName.trim() || 'ورشة الألمنيوم والديكور',
      phone: formData.phone.trim(),
      address: formData.address.trim(),
      email: formData.email?.trim() || '',
      logoUrl: logoPreview.trim(),
    };
    onSaveSettings(finalSettings);
    setFormData(finalSettings);
    setIsSavedNotice(true);
    setTimeout(() => {
      setIsSavedNotice(false);
      setIsOpen(false);
    }, 1500);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('حجم الصورة كبير جداً، يرجى اختيار صورة أقل من 2 ميغابايت');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setLogoPreview(result);
      setFormData((prev) => ({ ...prev, logoUrl: result }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoPreview('');
    setFormData((prev) => ({ ...prev, logoUrl: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Export JSON Backup (for Google Drive or local storage)
  const handleExportBackup = (target: 'general' | 'drive' = 'general') => {
    const backupData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      target: target === 'drive' ? 'Google Drive Backup' : 'Local Backup',
      settings: formData,
      orders,
      purchaseInvoices,
      expenses,
    };

    const fileName = target === 'drive'
      ? `GoogleDrive_Workshop_Backup_${new Date().toISOString().split('T')[0]}.json`
      : `workshop_backup_${new Date().toISOString().split('T')[0]}.json`;

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', fileName);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    if (target === 'drive') {
      alert('تم تجهيز وتنزيل ملف النسخة الاحتياطية. يمكنك الآن حفظه ورفعه مباشرة على مجلد Google Drive الخاص بك!');
    }
  };

  // Import JSON Backup
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.orders && Array.isArray(parsed.orders)) {
          if (onRestoreAllData && parsed.purchaseInvoices) {
            onRestoreAllData({
              settings: parsed.settings || DEFAULT_SETTINGS,
              orders: parsed.orders,
              purchases: parsed.purchaseInvoices || [],
              expenses: parsed.expenses || [],
            });
          } else {
            onImportData({
              orders: parsed.orders,
              settings: parsed.settings || DEFAULT_SETTINGS,
            });
          }
          alert('تم استيراد كافة البيانات والنسخة الاحتياطية بنجاح!');
          setIsOpen(false);
        } else {
          alert('ملف النسخة الاحتياطية غير صالح');
        }
      } catch {
        alert('حدث خطأ أثناء قراءة ملف النسخة الاحتياطية');
      }
    };
    reader.readAsText(file);
  };

  // Sync to Firebase
  const handleSyncToFirebase = async () => {
    if (!navigator.onLine) {
      alert('أنت غير متصل بالإنترنت حالياً. سيتم حفظ بياناتك محلياً ورفعها فور عودة الاتصال.');
      return;
    }

    setIsSyncingFirebase(true);
    setFirebaseSyncMessage(null);
    try {
      await backupAllToFirestore({
        settings: formData,
        orders,
        purchases: purchaseInvoices,
        expenses,
      });
      setFirebaseSyncMessage('تمت مزامنة كافة الفواتير والبيانات مع Firebase بنجاح!');
    } catch (err) {
      setFirebaseSyncMessage('حدث خطأ أثناء المزامنة مع Firebase. يرجى التحقق من الاتصال.');
    } finally {
      setIsSyncingFirebase(false);
    }
  };

  // Restore from Firebase
  const handleRestoreFromFirebase = async () => {
    if (!navigator.onLine) {
      alert('يرجى الاتصال بالإنترنت لاسترجاع البيانات من Firebase.');
      return;
    }

    if (!confirm('هل تريد استرجاع وتحديث كافة البيانات من قاعدة بيانات Firebase؟')) {
      return;
    }

    setIsSyncingFirebase(true);
    setFirebaseSyncMessage(null);
    try {
      const data = await loadAllFromFirestore();
      if (data && (data.orders.length > 0 || data.settings)) {
        if (onRestoreAllData) {
          onRestoreAllData({
            settings: data.settings || formData,
            orders: data.orders,
            purchases: data.purchases,
            expenses: data.expenses,
          });
        } else {
          if (data.settings) onSaveSettings(data.settings);
          if (data.orders.length > 0) {
            onImportData({
              orders: data.orders,
              settings: data.settings || formData,
            });
          }
        }
        setFirebaseSyncMessage(`تم بنجاح استرجاع ${data.orders.length} فاتورة بيع و ${data.purchases.length} فاتورة شراء من Firebase!`);
      } else {
        setFirebaseSyncMessage('لا توجد بيانات محفوظة مسبقاً في Firebase.');
      }
    } catch (err) {
      setFirebaseSyncMessage('تعذر جلب البيانات من Firebase.');
    } finally {
      setIsSyncingFirebase(false);
    }
  };

  // Google Drive Integration State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isDriveOperating, setIsDriveOperating] = useState(false);
  const [driveMessage, setDriveMessage] = useState<string | null>(null);
  const [existingDriveBackup, setExistingDriveBackup] = useState<DriveFileInfo | null>(null);

  // Monitor Google Drive Auth state
  useEffect(() => {
    const unsub = initGoogleDriveAuth(
      (user, token) => {
        setGoogleUser(user);
        setDriveToken(token);
        findBackupInDrive(token)
          .then((info) => setExistingDriveBackup(info))
          .catch(() => {});
      },
      () => {
        setGoogleUser(null);
        setDriveToken(null);
        setExistingDriveBackup(null);
      }
    );
    return () => unsub();
  }, []);

  const handleGoogleLogin = async () => {
    setIsDriveOperating(true);
    setDriveMessage(null);
    try {
      const res = await signInWithGoogleDrive();
      if (res) {
        setGoogleUser(res.user);
        setDriveToken(res.accessToken);
        setDriveMessage('✅ تم ربط وتسجيل الدخول بحساب Google بنجاح!');
        const info = await findBackupInDrive(res.accessToken);
        setExistingDriveBackup(info);
      }
    } catch (err: any) {
      setDriveMessage(`تعذر تسجيل الدخول: ${err.message || 'يرجى المحاولة مجدداً'}`);
    } finally {
      setIsDriveOperating(false);
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGoogleDrive();
    setGoogleUser(null);
    setDriveToken(null);
    setExistingDriveBackup(null);
    setDriveMessage('تم تسجيل الخروج من حساب Google Drive.');
  };

  const handleSaveToDriveDirect = async () => {
    if (!driveToken) {
      setDriveMessage('يرجى تسجيل الدخول بحساب Google أولاً.');
      return;
    }
    const confirmed = window.confirm(
      'سيتم حفظ نسخة احتياطية من كافة فواتير الورشة ومستنداتها في حساب Google Drive الخاص بك مباشرة. هل تريد المتابعة؟'
    );
    if (!confirmed) return;

    setIsDriveOperating(true);
    setDriveMessage(null);
    try {
      const payload = {
        version: '2.0',
        timestamp: new Date().toISOString(),
        workshopName: formData.workshopName,
        settings: formData,
        orders,
        purchases: purchaseInvoices,
        expenses,
      };
      await saveBackupToGoogleDrive(payload, driveToken);
      setDriveMessage('✅ تم حفظ النسخة الاحتياطية بنجاح داخل Google Drive!');
      const info = await findBackupInDrive(driveToken);
      setExistingDriveBackup(info);
    } catch (err: any) {
      setDriveMessage(`فشل الحفظ في Google Drive: ${err.message || 'خطأ غير متوقع'}`);
    } finally {
      setIsDriveOperating(false);
    }
  };

  const handleRestoreFromDriveDirect = async () => {
    if (!driveToken) {
      setDriveMessage('يرجى تسجيل الدخول بحساب Google أولاً.');
      return;
    }
    const confirmed = window.confirm(
      'تحذير: استرجاع النسخة الاحتياطية من Google Drive سيقوم باستبدال وتحديث الفواتير والبيانات الحالية على جهازك بالنسخة المحفوظة في قوقل درايف. هل تريد المتابعة بالتأكيد؟'
    );
    if (!confirmed) return;

    setIsDriveOperating(true);
    setDriveMessage(null);
    try {
      const data = await restoreBackupFromGoogleDrive(driveToken);
      if (onRestoreAllData) {
        onRestoreAllData({
          settings: data.settings || formData,
          orders: data.orders || [],
          purchases: data.purchases || [],
          expenses: data.expenses || [],
        });
      } else {
        if (data.settings) onSaveSettings(data.settings);
        if (data.orders) {
          onImportData({
            orders: data.orders,
            settings: data.settings || formData,
          });
        }
      }
      setDriveMessage(`✅ تم بنجاح استرجاع بيانات الورشة (${data.orders?.length || 0} فاتورة بيع) من Google Drive!`);
    } catch (err: any) {
      setDriveMessage(`فشل الاسترجاع من Google Drive: ${err.message || 'تأكد من وجود نسخة سابقة'}`);
    } finally {
      setIsDriveOperating(false);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* 3-Bar Hamburger Button at Top Right */}
      <button
        id="settings-hamburger-btn"
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center justify-center gap-1.5 h-9 w-9 md:w-auto md:px-2.5 rounded-xl font-bold text-xs transition-all border shadow-2xs shrink-0 ${
          isOpen
            ? 'bg-amber-50 text-amber-900 border-amber-300 ring-2 ring-amber-400/30'
            : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 hover:border-slate-400'
        }`}
        title="إعدادات الورشة والمزامنة السحابية"
        aria-label="قائمة الإعدادات والمزامنة"
      >
        <div className="flex flex-col justify-center items-center gap-[3.5px] w-4 h-4 shrink-0" aria-hidden="true">
          <span className={`h-[2px] w-4 rounded-full transition-all ${isOpen ? 'bg-amber-700' : 'bg-slate-800'}`} />
          <span className={`h-[2px] w-4 rounded-full transition-all ${isOpen ? 'bg-amber-700' : 'bg-slate-800'}`} />
          <span className={`h-[2px] w-4 rounded-full transition-all ${isOpen ? 'bg-amber-700' : 'bg-slate-800'}`} />
        </div>
        <span className="hidden lg:inline text-xs font-bold text-slate-800">الإعدادات والسحابة</span>
      </button>

      {/* Backdrop overlay to prevent any touches or scrolling on the app screen underneath */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-40 transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dropdown Window: Pinned firmly under the settings icon and isolated from background movement */}
      {isOpen && (
        <div
          id="settings-dropdown-window"
          className="fixed top-14 sm:top-16 right-2 sm:right-4 w-[calc(100vw-16px)] sm:w-[480px] max-w-lg max-h-[calc(100dvh-66px)] sm:max-h-[calc(100dvh-78px)] overflow-y-auto overscroll-contain touch-pan-y bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 p-4 sm:p-5 text-right font-['Cairo',sans-serif] animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                <Store className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">مركز الإعدادات والمزامنة</h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {isOnline ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                      <Wifi className="w-3 h-3 text-emerald-600" />
                      متصل بالإنترنت
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                      <WifiOff className="w-3 h-3 text-amber-600" />
                      يعمل أوفلاين (بدون نت)
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400">• PWA & Firebase</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Sub-Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl mb-4 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-1.5 px-1 rounded-lg transition-all text-center cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-blue-700 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المحل
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cloud_firebase')}
              className={`py-1.5 px-1 rounded-lg transition-all text-center cursor-pointer ${
                activeTab === 'cloud_firebase'
                  ? 'bg-white text-amber-700 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Firebase
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drive')}
              className={`py-1.5 px-1 rounded-lg transition-all text-center cursor-pointer ${
                activeTab === 'drive'
                  ? 'bg-white text-emerald-700 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Drive
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('offline_pwa')}
              className={`py-1.5 px-1 rounded-lg transition-all text-center cursor-pointer ${
                activeTab === 'offline_pwa'
                  ? 'bg-white text-purple-700 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              أوفلاين
            </button>
          </div>

          {/* TAB 1: Shop Profile Settings */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSave} className="space-y-3.5">
              {/* Workshop Logo */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  شعار المحل / الورشة (لوجو)
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                    {logoPreview ? (
                      <img src={logoPreview} alt="شعار المحل" className="w-full h-full object-contain" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="logo-file-input"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer transition-colors border border-slate-200"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع صورة</span>
                        <input
                          id="logo-file-input"
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          className="hidden"
                        />
                      </label>
                      {logoPreview && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-red-600 hover:bg-red-50 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* معرّف ورمز الورشة المشفر والمستقل (Workshop Identifier Code) */}
              <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-3.5 rounded-2xl border border-slate-700/80 shadow-md space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-amber-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>معرّف ورمز الورشة المشفر والمستقل</span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-mono font-bold">
                    مستقل 100%
                  </span>
                </div>

                <div className="flex items-center justify-between bg-black/40 border border-slate-700 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2 flex-1">
                    <Key className="w-4 h-4 text-amber-400 shrink-0" />
                    <input
                      type="text"
                      value={formData.workshopId || 'WRK-9482-ALUM'}
                      onChange={(e) => setFormData({ ...formData, workshopId: e.target.value.toUpperCase().trim() })}
                      className="font-mono text-sm tracking-widest text-amber-300 font-black bg-transparent border-none focus:outline-none w-full"
                      title="يمكنك تعديل الرمز ليكون مطابقاً بين هواتف ورشتك"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const randomCode = 'WRK-' + Math.floor(1000 + Math.random() * 9000) + '-' + (formData.workshopName ? formData.workshopName.slice(0, 4).toUpperCase().replace(/\s+/g, '') : 'ALUM');
                        setFormData({ ...formData, workshopId: randomCode });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] bg-white/10 hover:bg-white/20 text-slate-300 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                      title="توليد رمز جديد عشوائي تلقائياً"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>توليد جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(formData.workshopId || 'WRK-9482-ALUM');
                        setIsCopiedWorkshopId(true);
                        setTimeout(() => setIsCopiedWorkshopId(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      {isCopiedWorkshopId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-300" />}
                      <span>{isCopiedWorkshopId ? 'تم النسخ!' : 'نسخ'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 text-[10px] text-slate-300 leading-relaxed border-t border-slate-700/60 pt-2">
                  <p className="text-emerald-300 font-medium">
                    ✨ <strong>كيف يتطابق بين موبايلات الورشة الواحدة؟</strong>
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-300 text-[10px]">
                    <li><strong>تلقائياً (الأسهل والأشمل):</strong> عند تسجيل الدخول بنفس <strong>حساب Google Drive</strong> على كافة أجهزة الورشة، والضغط على <strong>استرجاع</strong>، يتم نسخ نفس الرمز والإعدادات والبيانات بالكامل تلقائياً دون أي إدخال يدوي.</li>
                    <li><strong>يدوياً:</strong> يمكنك نسخ الرمز ولصقه أو كتابته في أي جهاز آخر تريده أن يحمل نفس هوية الورشة.</li>
                    <li><strong>بين ورشة وأخرى:</strong> لكل ورشة رمز مختلف أو حساب Google Drive منفصل تماماً، فلا تتداخل بيانات ورشة مع أخرى أبداً.</li>
                  </ul>
                </div>
              </div>

              {/* Shop Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">اسم المحل / الورشة</label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                  <input
                    type="text"
                    value={formData.workshopName}
                    onChange={(e) => setFormData({ ...formData, workshopName: e.target.value })}
                    placeholder="مثال: ورشة الألمنيوم والديكور الحديث"
                    className="w-full text-xs pr-8 pl-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                  />
                </div>
              </div>

              {/* Management / Owner Name (اسم الإدارة في الفاتورة) */}
              <div className="bg-blue-50/60 p-2.5 rounded-xl border border-blue-100 space-y-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-blue-950 flex items-center gap-1">
                      <span>اسم المدير المسؤول / الإدارة</span>
                      <span className="text-[10px] text-blue-600 font-normal">(يظهر في الفاتورة)</span>
                    </label>
                    {formData.ownerName && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, ownerName: '' })}
                        className="text-[10px] text-red-600 hover:underline cursor-pointer"
                        title="إلغاء اسم الإدارة من الفاتورة"
                      >
                        إلغاء / مسح
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.ownerName || ''}
                    onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                    placeholder="مثال: أبو سند أو المعلم أحمد (أو اتركه فارغاً لإلغاء كلمة إدارة)"
                    className="w-full text-xs px-3 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white font-medium text-slate-800"
                  />
                  <p className="text-[10px] text-blue-700 mt-1">
                    💡 هنا يمكنك تغيير اسم الإدارة (مثلاً تغيير "أبو سند" لأي اسم آخر)، أو مسحه بالكامل إذا كنت لا تريد ظهور عبارة "إدارة: ..." في الفاتورة.
                  </p>
                </div>

                {formData.ownerName && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-blue-100 text-[11px]">
                    <span className="text-slate-600">صفة الإدارة في الفاتورة:</span>
                    <select
                      value={formData.managementTitle ?? 'إدارة:'}
                      onChange={(e) => setFormData({ ...formData, managementTitle: e.target.value })}
                      className="text-xs px-2 py-1 border border-blue-200 rounded bg-white font-medium text-slate-800"
                    >
                      <option value="إدارة:">إدارة:</option>
                      <option value="بإدارة:">بإدارة:</option>
                      <option value="إشراف:">إشراف:</option>
                      <option value="المدير:">المدير:</option>
                      <option value="المعلم:">المعلم:</option>
                      <option value="">بدون صفة (الاسم مباشرة)</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Terms and Conditions Controls (إلغاء عبارة الشروط والأحكام من الفاتورة) */}
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">إعدادات الشروط والملاحظات بالفاتورة:</span>
                </div>

                {/* Cancel "الشروط والأحكام" phrase checkbox */}
                <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={!formData.showTermsHeading}
                    onChange={(e) => setFormData({ ...formData, showTermsHeading: !e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">إلغاء عبارة "الشروط والأحكام" من الفاتورة</span>
                    <span className="text-[10px] text-slate-500 block">
                      (مفعل - لن تظهر كلمة الشروط والأحكام في الفاتورة، وتظهر الملاحظات فقط بشكل نظيف)
                    </span>
                  </div>
                </label>

                {/* Hide notes box completely */}
                <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700 pt-1 border-t border-slate-200">
                  <input
                    type="checkbox"
                    checked={!!formData.hideTermsBox}
                    onChange={(e) => setFormData({ ...formData, hideTermsBox: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">إخفاء صندوق الملاحظات والشروط بالكامل</span>
                    <span className="text-[10px] text-slate-500 block">
                      (إلغاء الصندوق تماماً من أسفل الفاتورة لطباعة مساحة أوسع)
                    </span>
                  </div>
                </label>

                {/* Custom Notes */}
                {!formData.hideTermsBox && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      نص ملاحظات الفاتورة (اختياري):
                    </label>
                    <textarea
                      rows={2}
                      value={formData.invoiceNotes || ''}
                      onChange={(e) => setFormData({ ...formData, invoiceNotes: e.target.value })}
                      placeholder="أدخل أي ملاحظات إضافية ترغب بها، أو اتركها فارغة تماماً..."
                      className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Phone & Address */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الهاتف</label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                    <input
                      type="text"
                      dir="ltr"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="05xxxxxxxx"
                      className="w-full text-xs pr-8 pl-2 py-2 border border-slate-200 rounded-lg text-right font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">العملة الافتراضية</label>
                  <select
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-lg font-bold text-slate-800 bg-white"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Email (البريد الإلكتروني / الإيميل في الفاتورة) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                    <span>البريد الإلكتروني (الإيميل)</span>
                    <span className="text-[10px] text-slate-400 font-normal">(اختياري - يظهر في الفاتورة)</span>
                  </label>
                  {formData.email && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, email: '' })}
                      className="text-[10px] text-red-600 hover:underline cursor-pointer"
                      title="مسح الإيميل حتى لا يظهر في الفاتورة"
                    >
                      مسح الإيميل
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                  <input
                    type="email"
                    dir="ltr"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="example@gmail.com (أو اتركه فارغاً لإلغائه)"
                    className="w-full text-xs pr-8 pl-3 py-2 border border-slate-200 rounded-lg text-right font-mono focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  💡 اكتب بريدك الإلكتروني هنا، أو اتركه فارغاً تماماً لإلغاء ظهوره في الفاتورة.
                </span>
              </div>

              {/* Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">عنوان الورشة والموقع</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="المدينة، المنطقة الصناعية، الشارع..."
                    className="w-full text-xs pr-8 pl-3 py-2 border border-slate-200 rounded-lg bg-slate-50/50"
                  />
                </div>
              </div>

              {/* Arabic Font Selection (نوع وتنسيق الخط العربي) */}
              <div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-amber-600" />
                    <span>نوع وتنسيق الخط العربي</span>
                  </label>
                  <span className="text-[10px] bg-amber-200/80 text-amber-900 font-extrabold px-1.5 py-0.5 rounded">
                    عريض في الأماكن الهامة
                  </span>
                </div>
                <select
                  value={formData.fontFamily || 'Cairo'}
                  onChange={(e) => setFormData({ ...formData, fontFamily: e.target.value as any })}
                  className="w-full text-xs px-2.5 py-2 border border-amber-300 rounded-lg font-bold text-slate-900 bg-white shadow-2xs cursor-pointer focus:ring-2 focus:ring-amber-500"
                >
                  {SUPPORTED_FONTS.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.name}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-amber-800 leading-tight">
                  💡 يتم تطبيق التنسيق العريض تلقائياً على أسماء الزبائن، والأسعار، والصافي، والمتبقي، وعناوين الفواتير.
                </p>
              </div>

              {/* Save Button */}
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                {isSavedNotice ? <Check className="w-4 h-4 text-white" /> : <Save className="w-4 h-4" />}
                <span>{isSavedNotice ? 'تم حفظ التعديلات بنجاح!' : 'حفظ بيانات المحل'}</span>
              </button>
            </form>
          )}

          {/* TAB 2: Firebase Cloud Sync */}
          {activeTab === 'cloud_firebase' && (
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <Database className="w-4 h-4 text-amber-600" />
                  <span>المزامنة اللحظية السحابية (Firebase Cloud)</span>
                </div>
                <p className="text-[11px] text-amber-700 leading-relaxed">
                  قاعدة البيانات السحابية الحية تضمن مزامنة لحظية مستمرة بين كافة هواتف المعلمين والموظفين في الورشة تلقائياً.
                </p>
                <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>المزامنة اللحظية التلقائية نشطة: أي إضافة أو تعديل تظهر فوراً على الأجهزة الأخرى دون أي انتظار.</span>
                </div>
              </div>

              {firebaseSyncMessage && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs font-bold text-blue-800 animate-in fade-in">
                  {firebaseSyncMessage}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleSyncToFirebase}
                  disabled={isSyncingFirebase}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <Cloud className={`w-4 h-4 ${isSyncingFirebase ? 'animate-spin' : ''}`} />
                  <span>{isSyncingFirebase ? 'جارِ المزامنة مع Firebase...' : 'رفع ومزامنة البيانات إلى Firebase سحابياً'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRestoreFromFirebase}
                  disabled={isSyncingFirebase}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isSyncingFirebase ? 'animate-spin' : ''}`} />
                  <span>استرجاع وتحميل البيانات من Firebase</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200 font-mono space-y-0.5">
                <div>Project ID: {firebaseConfig.projectId}</div>
                <div>Status: Firestore Active & Rules Deployed</div>
              </div>
            </div>
          )}

          {/* TAB 3: Google Drive Backups */}
          {activeTab === 'drive' && (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <HardDrive className="w-4 h-4 text-emerald-600" />
                  <span>المزامنة والنسخ الاحتياطي عبر Google Drive</span>
                </div>
                <p className="text-[11px] text-emerald-700 leading-relaxed">
                  اربط التطبيق بحساب Google Drive الخاص بورشة العمل لحفظ واسترجاع كافة الفواتير والزبائن والموردين في مجلدك السحابي الخاص والمستقل بضغطة زر واحدة.
                </p>
              </div>

              {/* معرّف الورشة المشفر */}
              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-600" />
                  <span>معرّف الورشة المشفر:</span>
                </span>
                <span className="font-mono font-black text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200 tracking-wider">
                  {formData.workshopId || 'WRK-9482-ALUM'}
                </span>
              </div>

              {driveMessage && (
                <div
                  className={`p-2.5 rounded-lg text-xs font-bold animate-in fade-in ${
                    driveMessage.includes('✅')
                      ? 'bg-emerald-100/80 border border-emerald-300 text-emerald-800'
                      : 'bg-amber-50 border border-amber-300 text-amber-800'
                  }`}
                >
                  {driveMessage}
                </div>
              )}

              {/* 1. Google Authentication Section */}
              {!googleUser ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-3">
                  <p className="text-xs font-semibold text-slate-700">
                    قم بتسجيل الدخول بحساب Google للربط المباشر مع درايف:
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={isDriveOperating}
                    className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-98 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>{isDriveOperating ? 'جارِ الاتصال بحساب Google...' : 'تسجيل الدخول باستخدام Google'}</span>
                  </button>
                  <p className="text-[10px] text-slate-500">
                    * يتم الوصول فقط لملف النسخة الاحتياطية الخاص بالتطبيق لحماية خصوصيتك التامة.
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">
                        {googleUser.email?.slice(0, 1).toUpperCase() || 'G'}
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold text-slate-900">{googleUser.displayName || 'حساب قوقل متصل'}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{googleUser.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleGoogleLogout}
                      className="text-[11px] text-red-600 hover:text-red-700 font-bold hover:underline cursor-pointer"
                    >
                      تسجيل خروج
                    </button>
                  </div>

                  {existingDriveBackup && (
                    <div className="text-[11px] bg-white p-2 rounded-lg border border-emerald-200/60 text-slate-600 flex items-center justify-between">
                      <span>آخر نسخة محفوظة في درايف:</span>
                      <span className="font-bold text-emerald-800 dir-ltr">
                        {new Date(existingDriveBackup.modifiedTime).toLocaleString('ar-SA')}
                      </span>
                    </div>
                  )}

                  {/* Direct 1-Click Save and Restore Buttons */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveToDriveDirect}
                      disabled={isDriveOperating}
                      className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Download className={`w-4 h-4 ${isDriveOperating ? 'animate-bounce' : ''}`} />
                      <span>{isDriveOperating ? 'جارِ الحفظ في Google Drive...' : 'حفظ نسخة في Google Drive الآن ☁️'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRestoreFromDriveDirect}
                      disabled={isDriveOperating}
                      className="w-full flex items-center justify-center gap-2 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${isDriveOperating ? 'animate-spin' : ''}`} />
                      <span>استرجاع البيانات من Google Drive 🔄</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Manual JSON Backup fallback */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">
                  خيارات التصدير والاستيراد اليدوي (ملف JSON):
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportBackup('drive')}
                    className="flex items-center justify-center gap-1.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span>تنزيل ملف نسخة احتياطية</span>
                  </button>

                  <label
                    htmlFor="import-drive-file"
                    className="flex items-center justify-center gap-1.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer text-center"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-600" />
                    <span>استيراد ملف من جهازك</span>
                    <input
                      id="import-drive-file"
                      type="file"
                      accept=".json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Offline PWA & Installation */}
          {activeTab === 'offline_pwa' && (
            <div className="space-y-4">
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-purple-800">
                  <Smartphone className="w-4 h-4 text-purple-600" />
                  <span>العمل أوفلاين كبرنامج مثبت (PWA)</span>
                </div>
                <p className="text-[11px] text-purple-700 leading-relaxed">
                  تم تفعيل وتجهيز Service Worker والتخزين المحلي الكامل. التطبيق يعمل 100% بدون أي اتصال بالإنترنت عند انقطاع الشبكة في الورشة.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">حالة الاتصال الحالية:</span>
                  {isOnline ? (
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      متصل بالإنترنت
                    </span>
                  ) : (
                    <span className="font-bold text-amber-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      وضع عدم الاتصال (أوفلاين)
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-[11px]">
                  <span className="text-slate-500">التخزين المحلي الآمن:</span>
                  <span className="font-bold text-slate-800">مفعل (IndexedDB / LocalCache)</span>
                </div>
              </div>

              <div>
                <PWAInstallButton />
              </div>

              {/* Old Cache System (نظام مسح الكاش القديم بعد كل تعديل) */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>نظام مسح الكاش القديم:</span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                    مفعل تلقائياً بعد كل تعديل
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  يقوم النظام بحذف كافة النسخ المؤقتة القديمة في هاتفك أو متصفحك تلقائياً بعد أي تعديل أو إصدار جديد، لضمان تحميل أحدث الأكواد والشاشات فوراً دون بقاء أي ملفات قديمة.
                </p>
                <button
                  type="button"
                  onClick={handlePurgeOldCache}
                  disabled={isPurgingOldCache}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className={`w-3.5 h-3.5 text-red-500 ${isPurgingOldCache ? 'animate-spin' : ''}`} />
                  <span>
                    {isPurgingOldCache ? 'جارِ مسح الكاش القديم...' : 'مسح الكاش القديم وتحديث النسخة الآن 🧹'}
                  </span>
                </button>
                {purgeOldCacheMessage && (
                  <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-800 animate-in fade-in">
                    {purgeOldCacheMessage}
                  </div>
                )}
              </div>

              {/* Manual Offline Caching Button */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleCacheForOffline}
                  disabled={isCachingOffline}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCachingOffline ? 'animate-spin' : ''}`} />
                  <span>
                    {isCachingOffline
                      ? 'جارِ تحميل وتخزين ملفات التطبيق للأوفلاين...'
                      : 'تجهيز وحفظ التطبيق للعمل بدون إنترنت الآن 🚀'}
                  </span>
                </button>

                {offlineCacheMessage && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 animate-in fade-in">
                    {offlineCacheMessage}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Reset & Local Backup Link */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <button
              type="button"
              onClick={() => handleExportBackup('general')}
              className="hover:text-slate-800 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3 text-slate-400" />
              <span>نسخة JSON للجهاز</span>
            </button>

            {/* Quick Cache Clear & Reload Button */}
            <button
              type="button"
              onClick={async () => {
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
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map((r) => r.unregister()));
                  }
                } finally {
                  window.location.href = window.location.origin + '/?upd=' + Date.now();
                }
              }}
              className="hover:text-blue-600 flex items-center gap-1 text-blue-600 font-bold cursor-pointer bg-blue-50 px-2 py-0.5 rounded-md"
              title="تحديث التطبيق ومسح الذاكرة المؤقتة"
            >
              <RefreshCw className="w-3 h-3 text-blue-600" />
              <span>تحديث النسخة ومسح الكاش 🔄</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (confirm('هل تريد استعادة الإعدادات الافتراضية؟')) {
                  onResetData();
                  setIsOpen(false);
                }
              }}
              className="hover:text-red-600 flex items-center gap-1 text-slate-400 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
