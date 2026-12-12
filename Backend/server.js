import express from 'express';
import cors from 'cors';
import compression from 'compression';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'node:dns';
import net from 'node:net';
import connectDB from './config/db.js';
import healthRoutes from './routes/healthRoutes.js';
import userRoutes from './routes/userRoutes.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';
import productRoutes from './routes/productRoutes.js';
import materialCrudRoutes from './routes/materialRoutes.js';
import materialsRoutes from './routes/materials.js';
import debugRoutes from './routes/debug.js';
import homeDataRoutes from './routes/homeDataRoutes.js';
import pagesRoutes from './routes/pagesRoutes.js';
import formRoutes from './routes/formRoutes.js';
import embedRoutes from './routes/embedRoutes.js';
import testimonialRoutes from './routes/testimonialRoutes.js';
import waitlistRoutes from './routes/waitlistRoutes.js';
import clubSignupRoutes from './routes/clubSignupRoutes.js';
import consultationRoutes from './routes/consultationRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import chapterCommentRoutes from './routes/chapterCommentRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import teacherRoutes from './routes/teacherRoutes.js';
import pinterestRoutes from './routes/pinterestRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import courseRoutes from './routes/courseRoutes.js';
import courseInfoRoutes from './routes/courseInfoRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import couponRoutes from './routes/couponRoutes.js';
import subscriberRoutes from './routes/subscriberRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import Razorpay from 'razorpay';
import { v2 as cloudinary } from 'cloudinary';
import reviewRoutes from './routes/reviewRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import chapterRoutes from './routes/chapterRoutes.js';
import digitalDownloadRoutes from './routes/digitalDownloadRoutes.js';
import magazineRoutes from './routes/magazineRoutes.js';
import testEmailRoutes from './routes/testEmailRoutes.js';

dotenv.config();

// Log environment variables for debugging
("--- Environment Variables ---");
("PORT:", process.env.PORT);
("MONGO_URI:", process.env.MONGO_URI ? "Loaded" : "Missing");
("CLOUDINARY_CLOUD_NAME:", process.env.CLOUDINARY_CLOUD_NAME ? "Loaded" : "Missing");
("CLOUDINARY_API_KEY:", process.env.CLOUDINARY_API_KEY ? "Loaded" : "Missing");
("CLOUDINARY_API_SECRET:", process.env.CLOUDINARY_API_SECRET ? "Loaded" : "Missing");
("RAZORPAY_KEY_ID:", process.env.RAZORPAY_KEY_ID ? "Loaded" : "Missing");
("RAZORPAYSECRETKEY or RAZORPAY_KEY_SECRET:", (process.env.RAZORPAYSECRETKEY || process.env.RAZORPAY_KEY_SECRET) ? "Loaded" : "Missing");
("FIREBASE_SERVICE_ACCOUNT_PATH:", process.env.FIREBASE_SERVICE_ACCOUNT_PATH ? "Loaded" : "Missing");
("FIREBASE_SERVICE_ACCOUNT:", process.env.FIREBASE_SERVICE_ACCOUNT ? "Loaded" : "Missing");
("CORS_ORIGIN:", process.env.CORS_ORIGIN ? "Loaded" : "Missing");
("EMAIL_USER:", process.env.EMAIL_USER ? "Loaded" : "Missing");
("EMAIL_PASS:", process.env.EMAIL_PASS ? "Loaded" : "Missing");
("--------------------------");

// Cloudinary Configuration
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Connect to MongoDB
let isDbConnected = false;
const dbConn = await connectDB();
if (dbConn) {
  isDbConnected = true;
  try {
    const db = mongoose.connection.useDb('amritDB');
    const result = await db.collection('test').insertOne({ name: 'Natansh', status: 'connected' });
    ('Dummy document inserted into amritDB.test:', result.insertedId);
  } catch (err) {
    console.error('Failed to insert dummy document into amritDB.test:', err.message);
  }
} else {
  console.warn('⚠️ WARNING: MongoDB connection failed!');
  console.warn('⚠️ The server will start but API endpoints will return 503 until MongoDB is connected.');
  console.warn('⚠️ Please check your MONGO_URI in .env file and ensure MongoDB is running.');
}

const app = express();
app.set('isDbConnected', isDbConnected);

// ------------------------------------------------------------
// API Timing Logger: logs response time for CRUD API calls
// ------------------------------------------------------------
app.use((req, res, next) => {
  // Only log /api routes
  if (!req.originalUrl.startsWith('/api')) return next();

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      `[API] ${req.method} ${req.originalUrl} ${res.statusCode} - ${durationMs.toFixed(1)}ms`
    );
  });

  next();
});

// CORS Configuration
// CORS_ORIGIN accepts a comma-separated list (e.g. the public static site's
// domain plus the separate admin-app deployment's domain) so both can call
// this API without needing to share an origin.
const corsOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: corsOrigins.length <= 1 ? corsOrigins[0] : corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Gzip/Brotli compression for all responses
app.use(compression({
  level: 6,
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

// Security Headers (including fix for Cross-Origin-Opener-Policy)
app.use((req, res, next) => {
  // Fix for Cross-Origin-Opener-Policy error
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  // Content-Security-Policy for Firebase, Google APIs, Razorpay, HTML activities, etc.
  const csp = [
    "default-src 'self';",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://js.stripe.com https://checkout.razorpay.com https://res.cloudinary.com blob: data:;",
    "frame-src 'self' https://apis.google.com https://www.google.com https://js.stripe.com https://api.razorpay.com https://res.cloudinary.com blob: data:;",
    "connect-src 'self' " + (process.env.CORS_ORIGIN || "http://localhost:5173") + " http://localhost:" + (process.env.PORT || 5000) + " https://*.firebaseio.com wss://*.firebaseio.com https://www.googleapis.com https://res.cloudinary.com;",
    "font-src 'self' https: data:;",
    "img-src 'self' https: data: blob:;",
    "style-src 'self' 'unsafe-inline' https:;",
    "child-src 'self' blob: data:;"
  ].join(' ');

  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  next();
});

// Increase body parser limits for file uploads
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Handle request entity too large errors
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      message: 'Request entity too large. Please reduce file size or try again.',
    });
  }
  next(err);
});

// Serve static files from public folder
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '../src/public')));

// Mongoose Connection Events
mongoose.connection.on('connected', () => {
  app.set('isDbConnected', true);
  console.log('Mongoose event: connected');
});
mongoose.connection.on('disconnected', () => {
  app.set('isDbConnected', false);
  console.warn('Mongoose event: disconnected');
});
mongoose.connection.on('error', (err) => {
  app.set('isDbConnected', false);
  console.error('Mongoose event: error', err?.message || err);
});
mongoose.connection.on('connecting', () => {
  console.log('Mongoose event: connecting...');
});
mongoose.connection.on('reconnected', () => {
  console.log('Mongoose event: reconnected');
});

// Razorpay Integration
const hasRazorpayKeys =
  !!process.env.RAZORPAY_KEY_ID && !!(process.env.RAZORPAYSECRETKEY || process.env.RAZORPAY_KEY_SECRET);

let razorpayInstance = null;
if (hasRazorpayKeys) {
  try {
    razorpayInstance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAYSECRETKEY || process.env.RAZORPAY_KEY_SECRET,
    });
    ('Razorpay initialized');
  } catch (err) {
    console.warn('Failed to initialize Razorpay:', err?.message || err);
  }
} else {
  console.warn('Razorpay keys missing - Razorpay routes will be disabled');
}

app.post('/create-razorpay-order', async (req, res) => {
  if (!razorpayInstance) {
    return res.status(503).json({ message: 'Razorpay not configured' });
  }
  const { amount, currency } = req.body;
  const options = {
    amount: amount,
    currency: currency,
    receipt: 'receipt_order_74394',
  };
  try {
    const order = await razorpayInstance.orders.create(options);
    res.json(order);
  } catch (error) {
    res.status(500).send(error);
  }
});

// Stripe Payment Intent Route (using dynamic import)
let stripe = null;
if (process.env.STRIPESECRETKEY) {
  try {
    const { default: Stripe } = await import('stripe');
    stripe = Stripe(process.env.STRIPESECRETKEY);
    ('Stripe initialized');
  } catch (err) {
    console.warn('Failed to initialize Stripe:', err?.message || err);
  }
} else {
  console.warn('Stripe keys missing - Stripe routes will be disabled');
}

app.post('/create-payment-intent', async (req, res) => {
  if (!stripe) {
    return res.status(503).json({ message: 'Stripe not configured' });
  }
  const { amount, currency } = req.body;
  try {
    const paymentIntent = await stripe.paymentIntents.create({ amount, currency });
    res.send({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Cloudinary Signature Route
app.get('/api/cloudinary-signature', (req, res) => {
  const timestamp = Math.round(new Date().getTime() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    {
      timestamp: timestamp,
      upload_preset: 'casadeele_materials',
    },
    process.env.CLOUDINARY_API_SECRET
  );
  res.json({ timestamp, signature });
});

// ------------------------------------------------------------------------
// HTML Proxy Route - Serves HTML files with proper headers for iframe embedding.
// Hardened against SSRF (private/internal targets) and backed by a small
// in-memory cache so the same activity isn't re-fetched on every page view.
// ------------------------------------------------------------------------

// True if an IP address is private / loopback / link-local / unique-local —
// i.e. an internal target that must never be reachable through the proxy.
function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10) return true;                        // 10.0.0.0/8
    if (a === 127) return true;                       // 127.0.0.0/8 loopback
    if (a === 0) return true;                         // 0.0.0.0/8
    if (a === 169 && b === 254) return true;          // 169.254.0.0/16 link-local (cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true;          // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true;// 100.64.0.0/10 CGNAT
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;            // loopback / unspecified
  if (lower.startsWith('fe80')) return true;                    // link-local
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique-local
  // IPv4-mapped IPv6 (e.g. ::ffff:169.254.169.254)
  const v4 = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return isPrivateIp(v4[1]);
  return false;
}

// Validates the requested URL: must be http/https and must not resolve to a
// private/internal address. Returns { ok } or { ok:false, status, message }.
async function validateProxyTarget(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, message: 'Invalid URL' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, status: 400, message: 'Only http/https URLs are allowed' };
  }
  const host = parsed.hostname;
  // If the host is a literal IP, check it directly.
  if (net.isIP(host)) {
    if (isPrivateIp(host)) return { ok: false, status: 403, message: 'Target not allowed' };
    return { ok: true };
  }
  if (host.toLowerCase() === 'localhost') {
    return { ok: false, status: 403, message: 'Target not allowed' };
  }
  // Resolve the hostname and reject if ANY resolved address is private
  // (defends against hostnames that point at internal IPs).
  try {
    const addrs = await dns.promises.lookup(host, { all: true });
    if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) {
      return { ok: false, status: 403, message: 'Target not allowed' };
    }
  } catch {
    return { ok: false, status: 400, message: 'Could not resolve host' };
  }
  return { ok: true };
}

// Simple bounded in-memory cache of processed HTML, keyed by source URL.
const HTML_PROXY_CACHE = new Map();
const HTML_PROXY_TTL_MS = 60 * 60 * 1000; // 1 hour
const HTML_PROXY_MAX_ENTRIES = 50; // bounded to keep memory modest on small instances
const HTML_PROXY_FETCH_TIMEOUT_MS = 10000;

// Injected into proxied HTML: (1) a CSS reset that neutralizes viewport-height
// stretching on html/body so the auto-resize measures the TRUE content height
// (embeds that use `min-height:100vh`/`height:100vh` otherwise create an infinite
// growth loop with the iframe), (2) a narrow-screen safety net (uploaded activities
// are authored for desktop: fixed widths, flex rows, wide tables overflowed the
// chapter on phones — verified clean across all uploaded activities at 335px),
// and (3) a resize script that only reports a height
// when it actually changes.
const HTML_PROXY_RESIZE_SCRIPT = `<style id="__embed_resize_reset">html,body{min-height:0!important;height:auto!important}</style><style id="__embed_mobile_fixes">body{overflow-wrap:break-word}@media (max-width:640px){html,body{overflow-x:hidden!important}img,video,canvas,iframe{max-width:100%}table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}pre{white-space:pre-wrap}button{max-width:100%;white-space:normal}div,section,article,li,p,h1,h2,h3,h4,button,span,b,strong,em{min-width:0}.container,.main-content,main,section{max-width:100%}input,select,textarea{max-width:100%}.card-grid{grid-template-columns:minmax(0,1fr)!important}.culture-note li{display:block}.culture-note li img.flag-img{display:inline-block;margin-right:.5rem;vertical-align:-2px}}</style><script>(function(){var last=0;function m(){var b=document.body,d=document.documentElement;return Math.max(b?b.scrollHeight:0,d.scrollHeight,b?b.offsetHeight:0,d.offsetHeight);}function s(){var h=m();if(h&&h!==last){last=h;window.parent.postMessage({type:'iframeResize',height:h},'*');}}window.addEventListener('load',s);window.addEventListener('resize',s);if(document.body){new MutationObserver(s).observe(document.body,{childList:true,subtree:true,attributes:true});}setTimeout(s,300);setTimeout(s,1000);setTimeout(s,3000);})();</script>`;

function setHtmlProxyHeaders(res) {
  // Remove restrictive CSP from middleware — proxied HTML must load its own resources
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Frame-Options', 'ALLOWALL');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=3600');
}

app.get('/api/html-proxy', async (req, res) => {
  try {
    const { url } = req.query;

    if (!url || typeof url !== 'string') {
      return res.status(400).json({ message: 'URL parameter is required' });
    }

    // Serve from cache when fresh — avoids re-fetching the same activity per view.
    const cached = HTML_PROXY_CACHE.get(url);
    if (cached && Date.now() < cached.expiresAt) {
      setHtmlProxyHeaders(res);
      return res.send(cached.content);
    }

    // SSRF protection: validate scheme + reject private/internal targets.
    const check = await validateProxyTarget(url);
    if (!check.ok) {
      return res.status(check.status).json({ message: check.message });
    }

    // Fetch the HTML content from the provided URL (with a timeout so a slow
    // upstream can't tie up the event loop indefinitely).
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HTML_PROXY_FETCH_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      return res.status(response.status).json({ message: 'Failed to fetch HTML content' });
    }

    let htmlContent = await response.text();

    // Inject auto-resize script so parent iframe can match content height (no scroll)
    if (htmlContent.includes('</body>')) {
      htmlContent = htmlContent.replace('</body>', HTML_PROXY_RESIZE_SCRIPT + '</body>');
    } else {
      htmlContent += HTML_PROXY_RESIZE_SCRIPT;
    }

    // Store in the bounded cache (evict oldest entry when full).
    if (HTML_PROXY_CACHE.size >= HTML_PROXY_MAX_ENTRIES) {
      const oldestKey = HTML_PROXY_CACHE.keys().next().value;
      if (oldestKey !== undefined) HTML_PROXY_CACHE.delete(oldestKey);
    }
    HTML_PROXY_CACHE.set(url, { content: htmlContent, expiresAt: Date.now() + HTML_PROXY_TTL_MS });

    setHtmlProxyHeaders(res);
    res.send(htmlContent);
  } catch (error) {
    console.error('HTML Proxy Error:', error?.message || error);
    res.status(500).json({ message: 'Failed to proxy HTML content' });
  }
});

// API Cache-Control headers
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') {
    // Admin requests: never cache
    if (req.query.all === 'true') {
      res.set('Cache-Control', 'no-store');
    } else {
      // Public GET: short cache, always revalidate with server
      res.set('Cache-Control', 'no-cache');
    }
  } else {
    // Mutations (POST, PUT, PATCH, DELETE): never cache
    res.set('Cache-Control', 'no-store');
  }
  next();
});

// Routes
app.use('/', healthRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/materials', materialCrudRoutes);
app.use('/api/debug', debugRoutes);
app.use('/api/home-data', homeDataRoutes);
app.use('/api/pages', pagesRoutes);
app.use('/api/forms', formRoutes);
app.use('/api/embeds', embedRoutes);
app.use('/api/chapters', chapterRoutes);
app.use('/api/testimonials', testimonialRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/club-signups', clubSignupRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/chapter-comments', chapterCommentRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/pinterest', pinterestRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/course-info', courseInfoRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/subscribers', subscriberRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/digital-downloads', digitalDownloadRoutes);
app.use('/api/magazines', magazineRoutes);
app.use('/api', testEmailRoutes);

// Error Handlers
app.use(notFound);
app.use(errorHandler);

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// Start Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  (`🚀 Server running on port ${PORT}`);
});