import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const defaultDir = path.join(rootDir, 'demo-repo');
const demoDir = existsSync(defaultDir)
  ? mkdtempSync(path.join(os.tmpdir(), 'difforder-demo-'))
  : defaultDir;
mkdirSync(demoDir, { recursive: true });

function write(relPath, content) {
  const full = path.join(demoDir, relPath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function git(...args) {
  execFileSync('git', args, { cwd: demoDir, stdio: 'ignore' });
}

git('init', '-b', 'main');
git('config', 'user.email', 'demo@difforder.dev');
git('config', 'user.name', 'Demo Author');

// Base codebase on main
write(
  'tsconfig.json',
  JSON.stringify(
    {
      compilerOptions: {
        baseUrl: '.',
        paths: { '@/*': ['src/*'] }
      }
    },
    null,
    2
  ) + '\n'
);

write(
  'package.json',
  JSON.stringify({ name: 'acme-commerce', version: '1.0.0', type: 'module' }, null, 2) + '\n'
);

write('package-lock.json', JSON.stringify({ name: 'acme-commerce', lockfileVersion: 3 }, null, 2) + '\n');

write(
  'src/types/billing.ts',
  `export type Currency = 'USD' | 'EUR' | 'BRL';

export interface LineItem {
  sku: string;
  unitCents: number;
  qty: number;
}

export interface CheckoutSummary {
  subtotalCents: number;
  totalCents: number;
  currency: Currency;
}
`
);

write(
  'src/core/money.ts',
  `import type { Currency } from '@/types/billing';

export function roundCents(amount: number): number {
  return Math.max(0, Math.round(amount));
}

export function formatMoney(cents: number, currency: Currency): string {
  return \`\${currency} \${(cents / 100).toFixed(2)}\`;
}
`
);

write(
  'src/core/pricing.ts',
  `import type { CheckoutSummary, Currency, LineItem } from '@/types/billing';
import { roundCents } from '@/core/money';

export function calculateSummary(items: LineItem[], currency: Currency): CheckoutSummary {
  const subtotalCents = roundCents(
    items.reduce((sum, item) => sum + item.unitCents * item.qty, 0)
  );
  return { subtotalCents, totalCents: subtotalCents, currency };
}
`
);

write(
  'src/services/checkout.service.ts',
  `import type { Currency, LineItem } from '@/types/billing';
import { calculateSummary } from '@/core/pricing';

export async function createCheckout(items: LineItem[], currency: Currency) {
  const summary = calculateSummary(items, currency);
  return { ok: true, summary };
}
`
);

write(
  'src/api/checkout.route.ts',
  `import { createCheckout } from '@/services/checkout.service';

export async function handleCheckoutRequest() {
  return createCheckout([], 'USD');
}
`
);

write(
  'src/components/CheckoutPanel.tsx',
  `import { formatMoney } from '@/core/money';
import { createCheckout } from '@/services/checkout.service';

export async function CheckoutPanel() {
  const res = await createCheckout([], 'USD');
  return formatMoney(res.summary.totalCents, res.summary.currency);
}
`
);

// Untouched files that create a realistic Blast Radius!
write(
  'src/pages/InvoicePdfPage.tsx',
  `import { calculateSummary } from '@/core/pricing';
import { formatMoney } from '@/core/money';

export function renderInvoice() {
  const s = calculateSummary([], 'USD');
  return formatMoney(s.totalCents, s.currency);
}
`
);

write(
  'src/workers/StripeWebhookWorker.ts',
  `import { createCheckout } from '@/services/checkout.service';

export async function onStripeEvent() {
  return createCheckout([], 'USD');
}
`
);

write(
  'src/pages/AdminRevenueDashboard.tsx',
  `import { formatMoney } from '@/core/money';
import { renderInvoice } from '@/pages/InvoicePdfPage';

export function AdminRevenueDashboard() {
  return [renderInvoice(), formatMoney(5000, 'USD')];
}
`
);

git('add', '-A');
git('commit', '-m', 'chore: initial commerce app');

// Create a rich feature PR branch touching 10 files (with tons of alphabetical inversions!)
git('checkout', '-b', 'feat/coupons-and-tax');

write(
  'src/types/billing.ts',
  `export type Currency = 'USD' | 'EUR' | 'BRL';

export interface Coupon {
  code: string;
  percentOff: number;
  maxDiscountCents?: number;
}

export interface LineItem {
  sku: string;
  unitCents: number;
  qty: number;
  taxable?: boolean;
}

export interface CheckoutSummary {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  currency: Currency;
}
`
);

write(
  'src/core/money.ts',
  `import type { Currency } from '@/types/billing';

export function roundCents(amount: number): number {
  return Math.max(0, Math.round(amount));
}

export function applyPercentage(cents: number, pct: number): number {
  const clamped = Math.min(100, Math.max(0, pct));
  return roundCents((cents * clamped) / 100);
}

// Renamed from formatMoney -> formatCurrency (intentionally triggers a real breaking-export alert on untouched InvoicePdfPage.tsx!)
export function formatCurrency(cents: number, currency: Currency): string {
  return \`\${currency} \${(cents / 100).toFixed(2)}\`;
}
`
);

write(
  'src/core/coupons.ts',
  `import type { Coupon } from '@/types/billing';
import { applyPercentage } from '@/core/money';

export function computeDiscount(subtotalCents: number, coupon?: Coupon): number {
  if (!coupon) return 0;
  const raw = applyPercentage(subtotalCents, coupon.percentOff);
  return coupon.maxDiscountCents !== undefined
    ? Math.min(raw, coupon.maxDiscountCents)
    : raw;
}
`
);

write(
  'src/core/tax.ts',
  `import type { LineItem } from '@/types/billing';
import { applyPercentage } from '@/core/money';

export function computeTax(items: LineItem[], taxRatePct: number): number {
  const taxableBase = items
    .filter((i) => i.taxable !== false)
    .reduce((sum, i) => sum + i.unitCents * i.qty, 0);
  return applyPercentage(taxableBase, taxRatePct);
}
`
);

write(
  'src/core/pricing.ts',
  `import type { CheckoutSummary, Coupon, Currency, LineItem } from '@/types/billing';
import { computeDiscount } from '@/core/coupons';
import { roundCents } from '@/core/money';
import { computeTax } from '@/core/tax';

export function calculateSummary(
  items: LineItem[],
  currency: Currency,
  coupon?: Coupon,
  taxRatePct = 0
): CheckoutSummary {
  const subtotalCents = roundCents(
    items.reduce((sum, item) => sum + item.unitCents * item.qty, 0)
  );
  const discountCents = computeDiscount(subtotalCents, coupon);
  const taxCents = computeTax(items, taxRatePct);
  const totalCents = roundCents(subtotalCents - discountCents + taxCents);
  return { subtotalCents, discountCents, taxCents, totalCents, currency };
}
`
);

write(
  'src/services/checkout.service.ts',
  `import type { Coupon, Currency, LineItem } from '@/types/billing';
import { calculateSummary } from '@/core/pricing';

export async function createCheckout(
  items: LineItem[],
  currency: Currency,
  coupon?: Coupon,
  taxRatePct = 8.5
) {
  const summary = calculateSummary(items, currency, coupon, taxRatePct);
  return { ok: true, summary };
}
`
);

write(
  'src/api/checkout.route.ts',
  `import type { Coupon } from '@/types/billing';
import { createCheckout } from '@/services/checkout.service';

export async function handleCheckoutRequest(coupon?: Coupon) {
  return createCheckout([{ sku: 'PRO-YEAR', unitCents: 12000, qty: 1 }], 'USD', coupon);
}
`
);

write(
  'src/components/CheckoutPanel.tsx',
  `import type { Coupon } from '@/types/billing';
import { formatCurrency } from '@/core/money';
import { createCheckout } from '@/services/checkout.service';

export async function CheckoutPanel(coupon?: Coupon) {
  const res = await createCheckout([{ sku: 'PRO-YEAR', unitCents: 12000, qty: 1 }], 'USD', coupon);
  return {
    subtotal: formatCurrency(res.summary.subtotalCents, res.summary.currency),
    discount: formatCurrency(res.summary.discountCents, res.summary.currency),
    total: formatCurrency(res.summary.totalCents, res.summary.currency)
  };
}
`
);

write(
  'tests/checkout.test.ts',
  `import { createCheckout } from '@/services/checkout.service';

export async function testCheckoutWithCoupon() {
  const res = await createCheckout(
    [{ sku: 'PRO-YEAR', unitCents: 10000, qty: 1 }],
    'USD',
    { code: 'LAUNCH20', percentOff: 20 }
  );
  if (res.summary.discountCents !== 2000) throw new Error('Expected 20% discount');
}
`
);

write(
  'package-lock.json',
  JSON.stringify({ name: 'acme-commerce', lockfileVersion: 3, packages: { '': { version: '1.1.0' } } }, null, 2) + '\n'
);

git('add', '-A');
git('commit', '-m', 'feat(checkout): support promo coupons and tax calculation');

console.log(`Created demo repository at: ${demoDir}\n`);

// Run difforder directly against the demo repo and generate the interactive HTML tour!
const cliPath = path.join(rootDir, 'dist', 'cli.js');
const htmlPath = path.join(demoDir, 'review-tour.html');

execFileSync(process.execPath, [cliPath, 'main...HEAD', '--cwd', demoDir], {
  stdio: 'inherit'
});
execFileSync(process.execPath, [cliPath, 'main...HEAD', '--cwd', demoDir, '--html', htmlPath], {
  stdio: 'inherit'
});
console.log(`\nOpen the interactive walkthrough in your browser:\n  ${htmlPath}`);
