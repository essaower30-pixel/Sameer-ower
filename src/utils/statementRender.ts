import {
  CustomerOrder,
  SupplierPurchaseInvoice,
  WorkshopExpense,
  WorkshopSettings,
  CATEGORY_LABELS,
} from '../types';
import { formatCurrency, getOrderPayments } from './calculator';

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds an offscreen Arabic RTL A4 invoice/statement DOM node for CustomerOrder
 * so OrderCard can export crisp PNG images and PDFs directly without navigating away.
 */
export function buildCustomerInvoiceHtmlElement(
  order: CustomerOrder,
  settings: Partial<WorkshopSettings>,
  defaultCurrency: string
): { element: HTMLElement; cleanup: () => void } {
  const currency = order.currency || defaultCurrency || '$';
  const payments = getOrderPayments(order);
  const workshopName = settings.workshopName || 'ورشة الألمنيوم والديكور';
  const dateStr = new Date(order.createdAt).toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.top = '0';
  wrapper.style.left = '0';
  wrapper.style.width = '820px';
  wrapper.style.opacity = '0';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.zIndex = '-99999';
  wrapper.style.direction = 'rtl';
  wrapper.style.fontFamily = "'Cairo', 'Tajawal', sans-serif";

  const itemsRows = order.items
    .map((item, idx) => {
      const catLabel = CATEGORY_LABELS[item.category]?.title || item.category;
      const sizeText =
        item.category === 'kitchens'
          ? `${item.unit === 'cm' ? (item.width / 100).toFixed(1) : item.width} متر جر`
          : `${item.width} × ${item.height} ${item.unit === 'cm' ? 'سم' : 'م'} (${item.totalArea} م²)`;
      const unitLabel = item.category === 'kitchens' ? 'متر جر' : 'قطعة';
      return `
        <tr style="border-bottom:1px solid #e2e8f0; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="padding:10px 8px; text-align:center; font-weight:700; color:#475569;">${idx + 1}</td>
          <td style="padding:10px 8px; text-align:right;">
            <div style="font-weight:800; color:#0f172a; font-size:13px;">${escapeHtml(item.name)}</div>
            <div style="font-size:11px; color:#64748b; margin-top:2px;">${escapeHtml(catLabel)}${
        item.additionalName ? ` • ${escapeHtml(item.additionalName)}` : ''
      }</div>
          </td>
          <td style="padding:10px 8px; text-align:center; font-size:12px; color:#334155; font-weight:600;">${escapeHtml(sizeText)}</td>
          <td style="padding:10px 8px; text-align:center; font-weight:700; color:#0f172a;">${item.quantity} ${unitLabel}</td>
          <td style="padding:10px 8px; text-align:left; font-weight:800; color:#0f172a; font-family:monospace;">${escapeHtml(
            formatCurrency(item.totalPrice, currency)
          )}</td>
        </tr>
      `;
    })
    .join('');

  const paymentsSection =
    payments.length > 0
      ? `
      <div style="margin-top:14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px;">
        <div style="font-size:12px; font-weight:800; color:#0f172a; margin-bottom:8px;">سجل الدفعات المسددة (${payments.length}):</div>
        <div style="display:flex; flex-direction:column; gap:4px;">
          ${payments
            .map(
              (p, i) => `
              <div style="display:flex; justify-content:space-between; font-size:11px; color:#334155; border-bottom:1px dashed #e2e8f0; padding-bottom:4px;">
                <span>${i + 1}. ${escapeHtml(p.note || 'دفعة مالية')} ${
                  p.date ? `(${new Date(p.date).toLocaleDateString('ar-EG')})` : ''
                }</span>
                <span style="font-weight:800; color:#047857; font-family:monospace;">+${escapeHtml(
                  formatCurrency(p.amount, currency)
                )}</span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  wrapper.innerHTML = `
    <div style="width:820px; background:#ffffff; padding:32px; box-sizing:border-box; color:#0f172a; direction:rtl;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #0f172a; padding-bottom:18px; margin-bottom:20px;">
        <div style="display:flex; align-items:center; gap:14px;">
          ${
            settings.logoUrl
              ? `<img src="${escapeHtml(settings.logoUrl)}" alt="" style="width:60px; height:60px; object-fit:contain; border-radius:10px; border:1px solid #e2e8f0; padding:4px; background:#fff;" />`
              : ''
          }
          <div>
            <h1 style="margin:0; font-size:22px; font-weight:900; color:#0f172a;">${escapeHtml(workshopName)}</h1>
            ${
              settings.ownerName
                ? `<div style="font-size:12px; color:#475569; font-weight:600; margin-top:2px;">بإشراف: ${escapeHtml(settings.ownerName)}</div>`
                : ''
            }
            <div style="font-size:11px; color:#64748b; margin-top:3px;">
              ${settings.address ? escapeHtml(settings.address) : ''}${
    settings.address && settings.phone ? ' • ' : ''
  }${settings.phone ? `هاتف: <span dir="ltr">${escapeHtml(settings.phone)}</span>` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:left; background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:12px 16px; min-width:210px;">
          <div style="font-size:15px; font-weight:900; color:#1e40af; margin-bottom:4px;">
            ${order.status === 'quotation' ? 'عرض سعر رسمي' : 'فاتورة / كشف حساب'}
          </div>
          <div style="font-size:12px; font-weight:700; color:#0f172a; font-family:monospace;">رقم: ${escapeHtml(order.orderNumber)}</div>
          <div style="font-size:11px; color:#64748b; margin-top:2px;">التاريخ: ${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:12px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:12px; padding:14px; margin-bottom:20px; font-size:12px;">
        <div>
          <div style="font-size:10px; color:#64748b; font-weight:700;">اسم الزبون</div>
          <div style="font-weight:800; color:#0f172a; margin-top:2px;">${escapeHtml(order.customerName || 'زبون')}</div>
        </div>
        <div>
          <div style="font-size:10px; color:#64748b; font-weight:700;">رقم الهاتف</div>
          <div style="font-weight:700; color:#0f172a; margin-top:2px; font-family:monospace;" dir="ltr">${escapeHtml(
            order.customerPhone || '—'
          )}</div>
        </div>
        <div>
          <div style="font-size:10px; color:#64748b; font-weight:700;">العنوان</div>
          <div style="font-weight:600; color:#334155; margin-top:2px;">${escapeHtml(order.customerAddress || '—')}</div>
        </div>
        <div>
          <div style="font-size:10px; color:#64748b; font-weight:700;">تاريخ التسليم</div>
          <div style="font-weight:700; color:#0f172a; margin-top:2px;">${escapeHtml(order.deliveryDate || 'حسب الاتفاق')}</div>
        </div>
      </div>

      <table style="width:100%; border-collapse:collapse; border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; font-size:12px;">
        <thead>
          <tr style="background:#0f172a; color:#ffffff;">
            <th style="padding:10px 8px; text-align:center; width:40px;">#</th>
            <th style="padding:10px 8px; text-align:right;">البيان والتفصيل</th>
            <th style="padding:10px 8px; text-align:center;">المقاس / المساحة</th>
            <th style="padding:10px 8px; text-align:center;">الكمية</th>
            <th style="padding:10px 8px; text-align:left;">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:20px; margin-top:20px;">
        <div style="flex:1;">
          ${
            order.notes
              ? `<div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:12px; font-size:12px; color:#78350f;">
                  <strong>ملاحظات:</strong> ${escapeHtml(order.notes)}
                </div>`
              : ''
          }
          ${paymentsSection}
        </div>

        <div style="width:280px; background:#f8fafc; border:2px solid #0f172a; border-radius:12px; padding:14px; font-size:12px;">
          <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span style="color:#475569;">المجموع الإجمالي:</span>
            <span style="font-weight:700; font-family:monospace;">${escapeHtml(formatCurrency(order.subtotal, currency))}</span>
          </div>
          ${
            order.discount > 0
              ? `<div style="display:flex; justify-content:space-between; margin-bottom:6px; color:#be123c;">
                  <span>الخصم:</span>
                  <span style="font-weight:700; font-family:monospace;">-${escapeHtml(
                    formatCurrency(order.discount, currency)
                  )}</span>
                </div>`
              : ''
          }
          <div style="display:flex; justify-content:space-between; padding-top:8px; border-top:1px solid #cbd5e1; margin-bottom:6px; font-size:14px; font-weight:900; color:#0f172a;">
            <span>الصافي المطلوب:</span>
            <span style="font-family:monospace;">${escapeHtml(formatCurrency(order.finalSellingPrice, currency))}</span>
          </div>
          <div style="display:flex; justify-content:space-between; margin-bottom:6px; color:#047857; font-weight:700;">
            <span>المقبوض (الدفعات):</span>
            <span style="font-family:monospace;">${escapeHtml(formatCurrency(order.deposit, currency))}</span>
          </div>
          <div style="display:flex; justify-content:space-between; padding-top:8px; border-top:2px solid #0f172a; font-size:14px; font-weight:900; color:${
            order.remainingBalance > 0 ? '#b91c1c' : '#047857'
          };">
            <span>المتبقي:</span>
            <span style="font-family:monospace;">${escapeHtml(formatCurrency(order.remainingBalance, currency))}</span>
          </div>
        </div>
      </div>

      ${
        order.customerSignature || order.workshopSignature
          ? `
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:24px; margin-top:24px; padding-top:16px; border-top:1px dashed #cbd5e1; text-align:center; font-size:12px;">
          <div>
            <div style="font-weight:700; color:#475569; margin-bottom:6px;">توقيع الزبون</div>
            ${
              order.customerSignature
                ? `<img src="${escapeHtml(order.customerSignature)}" alt="" style="height:56px; margin:0 auto; object-fit:contain;" />`
                : '<div style="height:40px;"></div>'
            }
          </div>
          <div>
            <div style="font-weight:700; color:#475569; margin-bottom:6px;">ختم وتوقيع الورشة</div>
            ${
              order.workshopSignature
                ? `<img src="${escapeHtml(order.workshopSignature)}" alt="" style="height:56px; margin:0 auto; object-fit:contain;" />`
                : '<div style="height:40px;"></div>'
            }
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  document.body.appendChild(wrapper);
  const target = wrapper.firstElementChild as HTMLElement;

  return {
    element: target,
    cleanup: () => {
      wrapper.remove();
    },
  };
}

/**
 * Builds an offscreen Arabic RTL A4 financial statement DOM node for FinancesPage
 */
export function buildFinancialStatementHtmlElement({
  reportType,
  settings,
  orders,
  expenses,
  purchaseInvoices,
  currency,
  exchangeRate,
}: {
  reportType: 'profit_loss' | 'dual_currency' | 'sales_report' | 'purchases_report' | 'expenses' | 'overview';
  settings: WorkshopSettings;
  orders: CustomerOrder[];
  expenses: WorkshopExpense[];
  purchaseInvoices: SupplierPurchaseInvoice[];
  currency: string;
  exchangeRate: number;
}): { element: HTMLElement; cleanup: () => void } {
  const dateStr = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const totalSales = orders.reduce((s, o) => s + (o.finalSellingPrice || 0), 0);
  const totalReceived = orders.reduce((s, o) => s + (o.deposit || 0), 0);
  const totalReceivables = orders.reduce((s, o) => s + (o.remainingBalance || 0), 0);
  const totalPurchases = purchaseInvoices.reduce((s, p) => s + (p.totalAmount || 0), 0);
  const totalPurchasesPaid = purchaseInvoices.reduce((s, p) => s + (p.paidAmount || 0), 0);
  const totalPurchasesRemaining = purchaseInvoices.reduce((s, p) => s + (p.remainingAmount || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const netProfit = totalSales - totalPurchases - totalExpenses;

  const titles: Record<string, string> = {
    profit_loss: 'كشف حساب الأرباح والخسائر',
    dual_currency: 'كشف حساب العملتين ($ ول.س)',
    sales_report: 'كشف حساب المبيعات والزبائن',
    purchases_report: 'كشف حساب المشتريات والموردين',
    expenses: 'كشف المصاريف التشغيلية',
    overview: 'الكشف المالي الشامل للورشة',
  };

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.top = '0';
  wrapper.style.left = '0';
  wrapper.style.width = '820px';
  wrapper.style.opacity = '0';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.zIndex = '-99999';
  wrapper.style.direction = 'rtl';
  wrapper.style.fontFamily = "'Cairo', 'Tajawal', sans-serif";

  wrapper.innerHTML = `
    <div style="width:820px; background:#ffffff; padding:32px; box-sizing:border-box; color:#0f172a; direction:rtl;">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #0f172a; padding-bottom:16px; margin-bottom:22px;">
        <div>
          <h1 style="margin:0; font-size:22px; font-weight:900; color:#0f172a;">${escapeHtml(settings.workshopName)}</h1>
          <div style="font-size:12px; color:#475569; margin-top:4px;">${escapeHtml(titles[reportType] || 'كشف مالي')}</div>
        </div>
        <div style="text-align:left; font-size:12px; color:#475569;">
          <div style="font-weight:800; color:#0f172a;">التاريخ: ${escapeHtml(dateStr)}</div>
          ${settings.ownerName ? `<div>إشراف: ${escapeHtml(settings.ownerName)}</div>` : ''}
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:14px; margin-bottom:20px;">
        <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:16px;">
          <div style="font-size:12px; color:#166534; font-weight:700;">إجمالي المبيعات (${orders.length} طلبات)</div>
          <div style="font-size:20px; font-weight:900; color:#14532d; margin-top:4px; font-family:monospace;">${escapeHtml(
            formatCurrency(totalSales, currency)
          )}</div>
          <div style="font-size:11px; color:#15803d; margin-top:4px;">المقبوض: ${escapeHtml(
            formatCurrency(totalReceived, currency)
          )} • المتبقي عند الزبائن: ${escapeHtml(formatCurrency(totalReceivables, currency))}</div>
        </div>

        <div style="background:#fff7ed; border:1px solid #fed7aa; border-radius:12px; padding:16px;">
          <div style="font-size:12px; color:#9a3412; font-weight:700;">إجمالي المشتريات (${purchaseInvoices.length} فواتير)</div>
          <div style="font-size:20px; font-weight:900; color:#7c2d12; margin-top:4px; font-family:monospace;">${escapeHtml(
            formatCurrency(totalPurchases, currency)
          )}</div>
          <div style="font-size:11px; color:#c2410c; margin-top:4px;">المسدد: ${escapeHtml(
            formatCurrency(totalPurchasesPaid, currency)
          )} • المتبقي للموردين: ${escapeHtml(formatCurrency(totalPurchasesRemaining, currency))}</div>
        </div>

        <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:12px; padding:16px;">
          <div style="font-size:12px; color:#991b1b; font-weight:700;">المصاريف التشغيلية (${expenses.length} بنود)</div>
          <div style="font-size:20px; font-weight:900; color:#7f1d1d; margin-top:4px; font-family:monospace;">${escapeHtml(
            formatCurrency(totalExpenses, currency)
          )}</div>
        </div>

        <div style="background:#eff6ff; border:2px solid #1d4ed8; border-radius:12px; padding:16px;">
          <div style="font-size:12px; color:#1e40af; font-weight:700;">صافي الربح التقديري</div>
          <div style="font-size:22px; font-weight:900; color:#1e3a8a; margin-top:4px; font-family:monospace;">${escapeHtml(
            formatCurrency(netProfit, currency)
          )}</div>
          <div style="font-size:11px; color:#2563eb; margin-top:4px;">سعر الصرف: 1$ = ${exchangeRate.toLocaleString()} ل.س</div>
        </div>
      </div>

      <div style="border-top:1px dashed #cbd5e1; padding-top:12px; font-size:11px; color:#64748b; text-align:center;">
        تم إصدار هذا الكشف آلياً عبر نظام إدارة ${escapeHtml(settings.workshopName)}
      </div>
    </div>
  `;

  document.body.appendChild(wrapper);
  const target = wrapper.firstElementChild as HTMLElement;

  return {
    element: target,
    cleanup: () => {
      wrapper.remove();
    },
  };
}
