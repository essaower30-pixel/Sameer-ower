import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Share2,
  Check,
  Briefcase,
  MessageSquare,
  FileDown,
  Image as ImageIcon,
  AlertTriangle,
  Save,
  PhoneCall,
  Loader2,
  Download,
  Send,
  ExternalLink,
  Copy,
} from 'lucide-react';
import {
  copyToClipboard,
  copyImageBlobToClipboard,
  openWhatsApp,
  detectPhoneCountry,
  DetectedPhoneInfo,
} from '../utils/shareUtils';
import { downloadBlobFile, shareFileWithStatus } from '../utils/pdfExport';

export type ShareFormatMode = 'image' | 'pdf' | 'text' | 'all';

interface Props {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  defaultPhone?: string;
  countryCode?: string;
  allowEmptyPhone?: boolean;
  messageText: string;
  initialMode?: ShareFormatMode;
  onClose: () => void;
  onUpdatePhone?: (phone: string) => void;
  onSendAsText?: (phoneOverride?: string, appType?: 'standard' | 'business') => void;
  onSendAsImage?: (phoneOverride?: string, appType?: 'standard' | 'business') => void;
  onSendAsPdf?: (phoneOverride?: string, appType?: 'standard' | 'business') => void;
  onGenerateImageFile?: () => Promise<File | null>;
  onGeneratePdfFile?: () => Promise<File | null>;
  onDownloadPdf?: () => void;
  onSharePdf?: (phoneOverride?: string, appType?: 'standard' | 'business') => void;
  onShareImage?: (phoneOverride?: string, appType?: 'standard' | 'business') => void;
  onShareImageFile?: () => void;
  onDownloadImage?: () => void;
}

export const WhatsAppShareModal: React.FC<Props> = ({
  isOpen,
  title,
  subtitle,
  defaultPhone = '',
  countryCode = '+963',
  allowEmptyPhone = false,
  messageText,
  initialMode = 'image',
  onClose,
  onUpdatePhone,
  onSendAsText,
  onSendAsImage,
  onSendAsPdf,
  onGenerateImageFile,
  onGeneratePdfFile,
  onShareImage,
  onSharePdf,
}) => {
  const [phone, setPhone] = useState(defaultPhone || '');
  const [selectedCountryCode, setSelectedCountryCode] = useState(countryCode || '+963');
  const [copied, setCopied] = useState(false);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);
  const [phoneWarning, setPhoneWarning] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'image' | 'pdf' | 'text'>(
    initialMode === 'pdf' ? 'pdf' : initialMode === 'text' ? 'text' : 'image'
  );
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [readyFileState, setReadyFileState] = useState<{
    file: File;
    kind: 'image' | 'pdf';
    targetApp: 'business' | 'standard';
    canNativeShare: boolean;
    previewUrl?: string;
  } | null>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhone(defaultPhone || '');
  }, [defaultPhone]);

  useEffect(() => {
    if (countryCode) {
      setSelectedCountryCode(countryCode);
    }
  }, [countryCode]);

  useEffect(() => {
    return () => {
      if (readyFileState?.previewUrl) {
        URL.revokeObjectURL(readyFileState.previewUrl);
      }
    };
  }, [readyFileState]);

  if (!isOpen) return null;

  const phoneInfo: DetectedPhoneInfo = detectPhoneCountry(phone, selectedCountryCode);

  const handleCopyText = async () => {
    const success = await copyToClipboard(messageText);
    if (success) {
      setCopied(true);
      setShareSuccess('تم نسخ نص الفاتورة إلى الحافظة بنجاح!');
      setTimeout(() => {
        setCopied(false);
        setShareSuccess(null);
      }, 2500);
    }
  };

  const handleSavePhone = () => {
    const trimmed = phone.trim();
    if (!trimmed) {
      setPhoneWarning('يرجى إدخال رقم الهاتف أولاً قبل الحفظ');
      setTimeout(() => setPhoneWarning(null), 3000);
      return;
    }
    if (onUpdatePhone) {
      onUpdatePhone(trimmed);
      setShareSuccess('✅ تم حفظ رقم الهاتف في الفاتورة بنجاح!');
      setPhoneWarning(null);
      setTimeout(() => setShareSuccess(null), 3500);
    }
  };

  const validatePhoneBeforeSend = (forFileShare = false): boolean => {
    const trimmed = phone.trim();
    if (forFileShare && allowEmptyPhone && !trimmed) {
      return true;
    }
    if (!trimmed || !phoneInfo.isValid) {
      if (forFileShare && !trimmed) {
        // Allow generating & sharing file via native Share sheet even without pre-saved phone
        return true;
      }
      setPhoneWarning('⚠️ يرجى إدخال رقم هاتف الزبون الصحيح!');
      phoneInputRef.current?.focus();
      setTimeout(() => setPhoneWarning(null), 4000);
      return false;
    }

    if (trimmed !== defaultPhone && onUpdatePhone) {
      onUpdatePhone(trimmed);
    }
    return true;
  };

  const handleFileShareFlow = async (
    file: File,
    kind: 'image' | 'pdf',
    type: 'business' | 'standard'
  ) => {
    const appLabel = type === 'business' ? 'واتساب للأعمال' : 'واتساب العادي';
    const fileLabel = kind === 'image' ? 'صورة الكشف' : 'ملف PDF';
    const caption = subtitle || title;

    if (readyFileState?.previewUrl) {
      URL.revokeObjectURL(readyFileState.previewUrl);
    }

    const status = await shareFileWithStatus(file, title, caption);

    if (status === 'shared') {
      setReadyFileState(null);
      setShareSuccess(`✅ تم إرسال ${fileLabel} عبر ${appLabel} بنجاح!`);
      setTimeout(() => setShareSuccess(null), 5000);
      return;
    }

    if (status === 'aborted') {
      return;
    }

    // Either 'not_allowed' (gesture expired after rendering) or 'unsupported' (desktop/iframe)
    const previewUrl = kind === 'image' ? URL.createObjectURL(file) : undefined;
    if (status === 'unsupported') {
      downloadBlobFile(file);
      if (kind === 'image') {
        await copyImageBlobToClipboard(file);
      }
      setShareSuccess(
        `💾 تم تحميل ${fileLabel} على جهازك${
          kind === 'image' ? ' ونسخها للحافظة' : ''
        }. افتح ${appLabel} وأرفق الملف مباشرة.`
      );
    } else {
      setShareSuccess(
        `⚡ تم تجهيز ${fileLabel}! اضغط زر «إرسال الملف الآن» أدناه لفتح المشاركة الفورية.`
      );
    }

    setReadyFileState({
      file,
      kind,
      targetApp: type,
      canNativeShare: status === 'not_allowed',
      previewUrl,
    });
  };

  // 1. Send Invoice Image (كصورة)
  const handleSendImage = async (type: 'business' | 'standard') => {
    if (!validatePhoneBeforeSend(true)) return;
    const trimmed = phone.trim();
    const appLabel = type === 'business' ? 'واتساب للأعمال' : 'واتساب العادي';

    setIsProcessing(`image_${type}`);
    setReadyFileState(null);
    try {
      if (onGenerateImageFile) {
        setShareSuccess(`⚡ جاري توليد صورة الكشف بجودة عالية...`);
        const file = await onGenerateImageFile();
        if (!file) {
          setPhoneWarning('تعذر توليد صورة الكشف، يرجى المحاولة مرة أخرى.');
          return;
        }
        await handleFileShareFlow(file, 'image', type);
        return;
      }

      const handler = onSendAsImage || onShareImage;
      if (handler) {
        setShareSuccess(`⚡ جاري تجهيز صورة الفاتورة وإرسالها عبر ${appLabel}...`);
        await handler(trimmed, type);
      } else {
        setPhoneWarning('تصدير الصورة غير متاح من هذه الشاشة.');
      }
    } catch (err) {
      console.error('Image share error:', err);
      setPhoneWarning('حدث خطأ أثناء تجهيز الصورة، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsProcessing(null);
    }
  };

  // 2. Send Invoice PDF (كملف مستند)
  const handleSendPdf = async (type: 'business' | 'standard') => {
    if (!validatePhoneBeforeSend(true)) return;
    const trimmed = phone.trim();
    const appLabel = type === 'business' ? 'واتساب للأعمال' : 'واتساب العادي';

    setIsProcessing(`pdf_${type}`);
    setReadyFileState(null);
    try {
      if (onGeneratePdfFile) {
        setShareSuccess(`⚡ جاري توليد ملف PDF رسمي بحجم A4...`);
        const file = await onGeneratePdfFile();
        if (!file) {
          setPhoneWarning('تعذر توليد ملف PDF، يرجى المحاولة مرة أخرى.');
          return;
        }
        await handleFileShareFlow(file, 'pdf', type);
        return;
      }

      const handler = onSendAsPdf || onSharePdf;
      if (handler) {
        setShareSuccess(`⚡ جاري تجهيز ملف PDF وإرساله عبر ${appLabel}...`);
        await handler(trimmed, type);
      } else {
        setPhoneWarning('تصدير PDF غير متاح من هذه الشاشة.');
      }
    } catch (err) {
      console.error('PDF share error:', err);
      setPhoneWarning('حدث خطأ أثناء تجهيز ملف PDF، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsProcessing(null);
    }
  };

  const handleInstantRetryNativeShare = async () => {
    if (!readyFileState) return;
    const status = await shareFileWithStatus(readyFileState.file, title, subtitle || title);
    if (status === 'shared') {
      setShareSuccess('✅ تم إرسال الملف بنجاح!');
      setReadyFileState(null);
    } else if (status === 'unsupported' || status === 'not_allowed') {
      downloadBlobFile(readyFileState.file);
      if (readyFileState.kind === 'image') {
        await copyImageBlobToClipboard(readyFileState.file);
      }
      setShareSuccess('💾 تم حفظ الملف على جهازك؛ يمكنك إرفاقه في محادثة واتساب مباشرة.');
    }
  };

  // 3. Send as plain text (كمستند نصي)
  const handleSendText = (type: 'business' | 'standard') => {
    if (!validatePhoneBeforeSend(false)) return;
    const trimmed = phone.trim();
    const appLabel = type === 'business' ? 'واتساب للأعمال' : 'واتساب العادي';

    setIsProcessing(`text_${type}`);
    try {
      if (onSendAsText) {
        onSendAsText(trimmed, type);
      } else {
        openWhatsApp({
          phone: trimmed,
          text: messageText,
          type,
          countryCode: selectedCountryCode,
        });
      }
      setShareSuccess(`⚡ تم فتح محادثة الزبون في ${appLabel} مع نص الفاتورة!`);
      setTimeout(() => setShareSuccess(null), 4000);
    } finally {
      setIsProcessing(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto font-['Cairo',sans-serif]">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-right my-auto">
        
        {/* Modal Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white shrink-0">
              <Share2 className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base font-bold">{title}</h3>
              {subtitle && <p className="text-xs text-emerald-200">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Notifications */}
          {shareSuccess && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 animate-in fade-in duration-200 font-bold">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{shareSuccess}</span>
            </div>
          )}

          {phoneWarning && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 animate-in shake duration-200 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{phoneWarning}</span>
            </div>
          )}

          {/* Customer Phone Input */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                <span>رقم هاتف الزبون:</span>
              </label>

              {phoneInfo.isValid ? (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span>{phoneInfo.flag}</span>
                  <span dir="ltr">{phoneInfo.formattedDisplay}</span>
                </span>
              ) : (
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                  ⚠️ غير مسجل
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  ref={phoneInputRef}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="مثال: 0940376348"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-mono text-left focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden transition-all font-bold text-slate-900"
                />
              </div>

              {onUpdatePhone && phone.trim() && (
                <button
                  type="button"
                  onClick={handleSavePhone}
                  className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1 shadow-2xs"
                  title="حفظ الرقم في الفاتورة"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  <span>حفظ</span>
                </button>
              )}
            </div>

            {/* Country Shortcuts */}
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {[
                { code: '+963', label: '🇸🇾 سوريا' },
                { code: '+970', label: '🇵🇸 فلسطين' },
                { code: '+962', label: '🇯🇴 الأردن' },
                { code: '+966', label: '🇸🇦 السعودية' },
                { code: '+961', label: '🇱🇧 لبنان' },
                { code: '+90', label: '🇹🇷 تركيا' },
              ].map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setSelectedCountryCode(c.code)}
                  className={`text-[10px] px-2 py-1 rounded-md font-bold transition-all cursor-pointer border ${
                    selectedCountryCode === c.code
                      ? 'bg-emerald-600 text-white border-emerald-700 font-bold'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Type Selector (صورة | ملف PDF | نص) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">اختر طريقة إرسال الفاتورة:</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('image')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'image'
                    ? 'bg-purple-600 text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>1. كصورة 🖼️</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pdf')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'pdf'
                    ? 'bg-indigo-600 text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <FileDown className="w-4 h-4" />
                <span>2. كملف PDF 📄</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('text')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'text'
                    ? 'bg-emerald-600 text-white shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>3. كنص 💬</span>
              </button>
            </div>
          </div>

          {/* OPTION 1: AS IMAGE */}
          {activeTab === 'image' && (
            <div className="bg-purple-50/70 border-2 border-purple-500/80 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-purple-700 text-white flex items-center justify-center shadow-xs">
                  <ImageIcon className="w-5 h-5 text-purple-200" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-purple-950">إرسال الفاتورة كصورة حقيقية</h4>
                  <p className="text-[11px] text-purple-800">
                    يتم توليد صورة الفاتورة فوراً وإرسالها عبر إحدى نسختي واتساب
                  </p>
                </div>
              </div>

              {/* Action Buttons for Image */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendImage('business')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-purple-50 active:bg-purple-100 border-2 border-purple-600 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-700 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'image_business' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Briefcase className="w-5 h-5 text-purple-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب للأعمال</div>
                    <div className="text-[11px] text-purple-700 font-bold">إرسال كصورة عبر Business ⚡</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendImage('standard')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-fuchsia-50 active:bg-fuchsia-100 border-2 border-fuchsia-600 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-fuchsia-700 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'image_standard' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <MessageSquare className="w-5 h-5 text-fuchsia-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب العادي</div>
                    <div className="text-[11px] text-fuchsia-700 font-bold">إرسال كصورة عبر WhatsApp ⚡</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* OPTION 2: AS PDF FILE */}
          {activeTab === 'pdf' && (
            <div className="bg-indigo-50/70 border-2 border-indigo-500/80 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-700 text-white flex items-center justify-center shadow-xs">
                  <FileDown className="w-5 h-5 text-indigo-200" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-indigo-950">إرسال الفاتورة كملف مستند PDF</h4>
                  <p className="text-[11px] text-indigo-800">
                    يتم توليد ملف PDF رسمي بحجم A4 وإرساله كملف مرفق عبر واتساب
                  </p>
                </div>
              </div>

              {/* Action Buttons for PDF */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendPdf('business')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-indigo-50 active:bg-indigo-100 border-2 border-indigo-600 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'pdf_business' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Briefcase className="w-5 h-5 text-indigo-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب للأعمال</div>
                    <div className="text-[11px] text-indigo-700 font-bold">إرسال كملف عبر Business ⚡</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendPdf('standard')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-blue-50 active:bg-blue-100 border-2 border-blue-600 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'pdf_standard' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <MessageSquare className="w-5 h-5 text-blue-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب العادي</div>
                    <div className="text-[11px] text-blue-700 font-bold">إرسال كملف عبر WhatsApp ⚡</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* OPTION 3: AS PLAIN TEXT */}
          {activeTab === 'text' && (
            <div className="bg-emerald-50/70 border-2 border-emerald-500/80 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-xs">
                    <MessageSquare className="w-5 h-5 text-emerald-200" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-emerald-950">إرسال الفاتورة كنص مكتوب</h4>
                    <p className="text-[11px] text-emerald-800">
                      يفتح محادثة الزبون برقم هاتفه مباشرة مع كتابة تفاصيل الفاتورة
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="text-xs px-2.5 py-1 bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 rounded-lg font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-emerald-700" />}
                  <span>{copied ? 'تم النسخ!' : 'نسخ النص'}</span>
                </button>
              </div>

              {/* Action Buttons for Text */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendText('business')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-teal-50 active:bg-teal-100 border-2 border-teal-600 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'text_business' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Briefcase className="w-5 h-5 text-teal-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب للأعمال</div>
                    <div className="text-[11px] text-teal-700 font-bold">إرسال النص عبر Business ⚡</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isProcessing !== null}
                  onClick={() => handleSendText('standard')}
                  className="flex items-center gap-3 p-3 bg-white hover:bg-emerald-50 active:bg-emerald-100 border-2 border-emerald-500 rounded-xl text-right transition-all cursor-pointer shadow-xs hover:shadow-md disabled:opacity-60"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    {isProcessing === 'text_standard' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <MessageSquare className="w-5 h-5 text-emerald-100" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-slate-900">واتساب العادي</div>
                    <div className="text-[11px] text-emerald-700 font-bold">إرسال النص عبر WhatsApp ⚡</div>
                  </div>
                </button>
              </div>
            </div>
          )}
          {/* READY FILE ACTION CARD (1-Tap Native Share / Download / Open Chat to Attach) */}
          {readyFileState && (
            <div className="bg-slate-900 text-white rounded-2xl p-4 border border-slate-700 space-y-3 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black text-emerald-300">
                  {readyFileState.kind === 'image' ? '🖼️ صورة الكشف جاهزة الآن' : '📄 ملف PDF جاهز الآن'}
                </div>
                <span className="text-[10px] text-slate-400 font-mono truncate max-w-[180px]">
                  {readyFileState.file.name}
                </span>
              </div>

              {readyFileState.previewUrl && (
                <div className="bg-white rounded-xl p-1.5 max-h-40 overflow-hidden flex items-center justify-center">
                  <img
                    src={readyFileState.previewUrl}
                    alt="معاينة الكشف"
                    className="max-h-36 object-contain rounded"
                  />
                </div>
              )}

              <div className="space-y-2">
                {readyFileState.canNativeShare && (
                  <button
                    type="button"
                    onClick={handleInstantRetryNativeShare}
                    className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>اضغط هنا لإرسال الملف فوراً عبر واتساب ⚡</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => downloadBlobFile(readyFileState.file)}
                    className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                    <span>حفظ الملف بالجهاز</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openWhatsApp({
                        phone: phone.trim(),
                        text: `مرفق ${readyFileState.kind === 'image' ? 'صورة' : 'ملف PDF'} ${subtitle || title}`,
                        type: readyFileState.targetApp,
                        countryCode: selectedCountryCode,
                      })
                    }
                    className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      فتح {readyFileState.targetApp === 'business' ? 'واتساب للأعمال' : 'واتساب'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          <span className="text-[11px] text-slate-500 font-bold">
            يدعم الإرسال المباشر لنسختي واتساب ⚡
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
