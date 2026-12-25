import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();
dotenv.config({ path: '.env.local', override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'sweetpot-products' });
});

// Load public Firebase Web API key from firebase-applet-config.json for ID token verification
let firebaseWebApiKey = '';
try {
  const candidates = [
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  const cfgPath = candidates.find((p) => fs.existsSync(p));
  if (cfgPath) {
    const parsedCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    firebaseWebApiKey = parsedCfg.apiKey || '';
  }
} catch {
  firebaseWebApiKey = '';
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'bmwbhargava@gmail.com').trim().toLowerCase();

function getSupabaseServerConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

async function verifyAdminRequest(req: Request, res: Response): Promise<boolean> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }
  if (!firebaseWebApiKey) {
    res.status(503).json({ error: 'Firebase configuration missing on server.' });
    return false;
  }
  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired sign-in token.' });
      return false;
    }
    const data = await verifyRes.json() as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const account = data.users?.[0];
    if (!account?.email || !account.emailVerified || account.email.toLowerCase() !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'Administrator access required.' });
      return false;
    }
    return true;
  } catch (err) {
    console.error('Admin token verification failed:', err);
    res.status(502).json({ error: 'Unable to verify administrator identity.' });
    return false;
  }
}

// Public integration readiness flags (booleans only — never expose secrets)
app.get('/api/config/public', (_req: Request, res: Response) => {
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
  const whatsappApiConfigured = Boolean(
    process.env.WHATSAPP_BUSINESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
  const mapsConfigured = Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
  const supabaseAdminConfigured = Boolean(getSupabaseServerConfig());
  res.json({
    razorpayConfigured,
    razorpayKeyId: razorpayConfigured ? process.env.RAZORPAY_KEY_ID : null,
    whatsappApiConfigured,
    mapsConfigured,
    supabaseAdminConfigured,
    whatsappNumber: process.env.WHATSAPP_BUSINESS_NUMBER || '919008271889',
  });
});

// ---- Protected Supabase Admin Bookings Endpoints ----
const supabaseOrderPatchSchema = z.object({
  customer_name: z.string().min(1).max(120).optional(),
  customer_phone: z.string().min(7).max(20).optional(),
  customer_email: z.string().max(160).nullable().optional(),
  address: z.string().min(4).max(500).optional(),
  pin_code: z.string().regex(/^[0-9]{6}$/).optional(),
  area_name: z.string().max(100).optional(),
  delivery_date: z.string().max(40).nullable().optional(),
  time_slot: z.string().max(60).nullable().optional(),
  delivery_charge: z.number().min(0).max(100000).optional(),
  discount: z.number().min(0).max(100000).optional(),
  total: z.number().min(0).max(10000000).optional(),
  payment_status: z.enum(['pending', 'cod', 'verification_pending', 'paid', 'refunded', 'failed']).optional(),
  status: z.enum(['pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled']).optional(),
  notes: z.string().max(400).nullable().optional(),
});

const uuidSchema = z.string().uuid();

app.get('/api/admin/supabase/orders', async (req: Request, res: Response) => {
  if (!(await verifyAdminRequest(req, res))) return;
  const sb = getSupabaseServerConfig();
  if (!sb) {
    res.status(503).json({
      configured: false,
      error: 'Add SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets to read and manage Supabase bookings from the dashboard.',
      orders: [],
    });
    return;
  }
  try {
    const sbRes = await fetch(`${sb.url}/rest/v1/orders?select=*&order=created_at.desc&limit=200`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    });
    const data = await sbRes.json();
    if (!sbRes.ok) {
      res.status(sbRes.status).json({ error: 'Supabase query failed.', details: data });
      return;
    }
    res.json({ configured: true, orders: Array.isArray(data) ? data : [] });
  } catch (err) {
    console.error('Supabase admin GET orders error:', err);
    res.status(502).json({ error: 'Unable to reach Supabase.' });
  }
});

app.patch('/api/admin/supabase/orders/:id', async (req: Request, res: Response) => {
  if (!(await verifyAdminRequest(req, res))) return;
  const sb = getSupabaseServerConfig();
  if (!sb) {
    res.status(503).json({ configured: false, error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });
    return;
  }
  const idCheck = uuidSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid Supabase order ID.' });
    return;
  }
  const parsed = supabaseOrderPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order update payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const sbRes = await fetch(`${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(idCheck.data)}`, {
      method: 'PATCH',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(parsed.data),
    });
    const data = await sbRes.json();
    if (!sbRes.ok) {
      res.status(sbRes.status).json({ error: 'Failed to update Supabase order.', details: data });
      return;
    }
    res.json({ ok: true, order: Array.isArray(data) ? data[0] : data });
  } catch (err) {
    console.error('Supabase admin PATCH order error:', err);
    res.status(502).json({ error: 'Unable to reach Supabase.' });
  }
});

app.delete('/api/admin/supabase/orders/:id', async (req: Request, res: Response) => {
  if (!(await verifyAdminRequest(req, res))) return;
  const sb = getSupabaseServerConfig();
  if (!sb) {
    res.status(503).json({ configured: false, error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });
    return;
  }
  const idCheck = uuidSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid Supabase order ID.' });
    return;
  }
  try {
    const sbRes = await fetch(`${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(idCheck.data)}`, {
      method: 'DELETE',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    });
    if (!sbRes.ok) {
      const errData = await sbRes.json().catch(() => ({}));
      res.status(sbRes.status).json({ error: 'Failed to delete Supabase order.', details: errData });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Supabase admin DELETE order error:', err);
    res.status(502).json({ error: 'Unable to reach Supabase.' });
  }
});

// Razorpay order creation (strictly server-side — never fakes a payment)
const createOrderSchema = z.object({
  amountInRupees: z.number().positive().max(1000000),
  receipt: z.string().min(1).max(40).regex(/^[a-zA-Z0-9_\-]+$/),
  customerName: z.string().min(1).max(120).optional(),
  customerPhone: z.string().max(20).optional(),
});

app.post('/api/payments/razorpay/create-order', async (req: Request, res: Response) => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    res.status(503).json({
      error: 'Razorpay credentials are not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to accept online payments, or choose Cash on Delivery.',
      configured: false,
    });
    return;
  }

  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment order request.', details: parsed.error.flatten() });
    return;
  }

  try {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const amountInPaise = Math.round(parsed.data.amountInRupees * 100);
    const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt: parsed.data.receipt,
        notes: {
          customerName: parsed.data.customerName || '',
          customerPhone: parsed.data.customerPhone || '',
        },
      }),
    });
    const data = await rzRes.json() as Record<string, unknown>;
    if (!rzRes.ok) {
      res.status(rzRes.status).json({ error: 'Razorpay order creation failed.', details: data });
      return;
    }
    res.json({ order: data, keyId });
  } catch (err) {
    console.error('Razorpay create-order error:', err);
    res.status(502).json({ error: 'Unable to reach Razorpay API.' });
  }
});

// Razorpay HMAC-SHA256 signature verification
const verifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

app.post('/api/payments/razorpay/verify', (req: Request, res: Response) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) {
    res.status(503).json({ verified: false, error: 'Razorpay secret is not configured.' });
    return;
  }
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ verified: false, error: 'Invalid verification payload.' });
    return;
  }
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(razorpay_signature, 'utf8');
  const valid = expectedBuf.length === receivedBuf.length && crypto.timingSafeEqual(expectedBuf, receivedBuf);

  if (!valid) {
    res.status(400).json({ verified: false, error: 'Invalid Razorpay payment signature.' });
    return;
  }

  res.json({
    verified: true,
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });
});

// Official WhatsApp Business Cloud API notification (graceful fallback to wa.me URL)
const whatsappSchema = z.object({
  toPhone: z.string().min(10).max(20),
  message: z.string().min(1).max(2000),
});

app.post('/api/whatsapp/notify', async (req: Request, res: Response) => {
  const parsed = whatsappSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid WhatsApp payload.' });
    return;
  }
  const digits = parsed.data.toPhone.replace(/[^\d]/g, '');
  const formattedPhone = digits.length === 10 ? `91${digits}` : digits;
  const fallbackNumber = (process.env.WHATSAPP_BUSINESS_NUMBER || '919008271889').replace(/[^\d]/g, '');
  const whatsappUrl = `https://wa.me/${fallbackNumber}?text=${encodeURIComponent(parsed.data.message)}`;

  const token = process.env.WHATSAPP_BUSINESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneId) {
    res.json({ sent: false, configured: false, whatsappUrl });
    return;
  }

  try {
    const waRes = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: { body: parsed.data.message },
      }),
    });
    const waData = await waRes.json() as Record<string, unknown>;
    if (!waRes.ok) {
      res.status(502).json({ sent: false, configured: true, whatsappUrl, error: waData });
      return;
    }
    res.json({ sent: true, configured: true, whatsappUrl });
  } catch (err) {
    console.error('WhatsApp Business API error:', err);
    res.status(502).json({ sent: false, configured: true, whatsappUrl });
  }
});

// Server-side Geocoding proxy (avoids browser CORS trap)
const geocodeSchema = z.object({
  address: z.string().min(3).max(240),
});

app.post('/api/maps/geocode', async (req: Request, res: Response) => {
  const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({ error: 'Google Maps API key not configured.' });
    return;
  }
  const parsed = geocodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid address query.' });
    return;
  }
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(parsed.data.address)}&region=IN&key=${encodeURIComponent(apiKey)}`;
    const geoRes = await fetch(url);
    if (geoRes.status === 429) {
      res.status(429).json({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Google Maps quota reached.' } });
      return;
    }
    const geoData = await geoRes.json() as { status?: string; results?: unknown[] };
    if (geoData.status === 'OVER_QUERY_LIMIT') {
      res.status(429).json({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Google Maps quota reached.' } });
      return;
    }
    res.json(geoData);
  } catch (err) {
    console.error('Geocoding proxy error:', err);
    res.status(502).json({ error: 'Failed to geocode address.' });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const publicDir = path.resolve(distPath, '..');
    const staticRoot = path.basename(distPath) === 'dist' ? distPath : path.resolve(publicDir, 'dist');
    app.use(express.static(staticRoot));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticRoot, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sweetpot Products server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
