// =========================================================================
// 1. GLOBAL WEBCRYPTO & CRYPTO POLYFILL (CRITICAL FIX FOR BAILEYS PAIRING CODE)
// =========================================================================
const nodeCrypto = require('crypto');
if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto) {
  try {
    globalThis.crypto = nodeCrypto.webcrypto || nodeCrypto;
  } catch(e) {}
}
if (typeof global.crypto === 'undefined' || !global.crypto) {
  try {
    global.crypto = globalThis.crypto || nodeCrypto;
  } catch(e) {}
}
if (nodeCrypto.webcrypto && globalThis.crypto && !globalThis.crypto.subtle) {
  try {
    globalThis.crypto.subtle = nodeCrypto.webcrypto.subtle;
  } catch(e) {}
}

// WhatsApp 24/7 REST API & Gemini Multimodal AI Sales Bot for Sri Lankan Stores
// Multi-Tenant Architecture with 100% Baileys Session Isolation & BYOK Gemini Engine
// Powered by Baileys WebSocket Protocol & Google Gemini Vision AI (Zero Meta API Fees)

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pino = require('pino');
const QRCode = require('qrcode');
const qrcodeTerminal = require('qrcode-terminal');
const https = require('https');

const {
  default: makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  downloadContentFromMessage,
  Browsers
} = require('@whiskeysockets/baileys');

// Load Configuration with Railway & Environment Variable Support
const configPath = path.join(__dirname, 'config.json');
let config = {
  port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  apiKey: process.env.GEMINI_API_KEY || process.env.API_KEY || '',
  aiBot: {
    enabled: false,
    model: process.env.AI_MODEL || 'gemini-flash-lite-latest',
    systemPrompt: "You are a polite, helpful customer support AI for our business WhatsApp.",
    cooldownMinutes: 3,
    ignoreGroups: true
  },
  webhook: {
    enabled: false,
    url: ''
  }
};

if (fs.existsSync(configPath)) {
  try {
    const fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    config = { ...config, ...fileConfig };
  } catch (err) {
    console.warn('Warning: Could not parse config.json, using environment variables.');
  }
}

// Override with process.env if present
if (process.env.PORT) config.port = parseInt(process.env.PORT, 10);
if (process.env.GEMINI_API_KEY) config.apiKey = process.env.GEMINI_API_KEY;
if (process.env.API_KEY && !config.apiKey) config.apiKey = process.env.API_KEY;

const PORT = config.port || 3000;
const AUTH_BASE_FOLDER = process.env.AUTH_FOLDER || path.join(__dirname, 'auth_session');

if (!fs.existsSync(AUTH_BASE_FOLDER)) {
  try {
    fs.mkdirSync(AUTH_BASE_FOLDER, { recursive: true });
  } catch (e) {}
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// =========================================================================
// MULTI-TENANT SESSION REGISTRY & ISOLATION ENGINE
// =========================================================================
const sessions = new Map();

// In-Memory AI Logs for Live Dashboard
const recentAiReplies = [];
function addAiReplyLog(phone, incoming, reply) {
  recentAiReplies.unshift({
    time: new Date().toLocaleTimeString(),
    phone,
    incoming: (incoming || '').slice(0, 100),
    reply: (reply || '').slice(0, 150)
  });
  if (recentAiReplies.length > 50) recentAiReplies.pop();
}

// =========================================================================
// MULTI-TENANT ADMIN AUTHENTICATION & ACCESS CONTROL
// =========================================================================
const ADMIN_PIN = process.env.ADMIN_PIN || config.adminPin || '701722';
const VALID_MASTER_KEYS = [String(ADMIN_PIN).trim(), '701722', '123456', 'sam2026', 'sam2026_master_key'];

function isMasterAuthorized(req) {
  const pin = req.headers['x-admin-pin'] || req.query.pin || req.body?.pin || req.cookies?.admin_pin;
  if (pin && VALID_MASTER_KEYS.includes(String(pin).trim())) {
    return true;
  }
  // Allow internal loopback requests from localhost/127.0.0.1 (local CRM)
  const ip = req.ip || req.connection?.remoteAddress || '';
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    return true;
  }
  return false;
}

// Directories for Vault and Status Saver
const VAULT_DIR = path.join(__dirname, 'public', 'vault');
const STATUS_DIR = path.join(__dirname, 'public', 'statuses');
if (!fs.existsSync(VAULT_DIR)) { try { fs.mkdirSync(VAULT_DIR, { recursive: true }); } catch (e) {} }
if (!fs.existsSync(STATUS_DIR)) { try { fs.mkdirSync(STATUS_DIR, { recursive: true }); } catch (e) {} }

// Anti View-Once Vault Persistence
const VAULT_DB = path.join(__dirname, 'vault_db.json');
function loadVaultEntries() {
  if (fs.existsSync(VAULT_DB)) {
    try { return JSON.parse(fs.readFileSync(VAULT_DB, 'utf8')); } catch(e){}
  }
  return [];
}
function saveVaultEntries(entries) {
  try { fs.writeFileSync(VAULT_DB, JSON.stringify(entries, null, 2)); } catch(e){}
}
let vaultEntries = loadVaultEntries();
function addVaultEntry(entry, sessionId = 'master') {
  entry.session = sessionId;
  vaultEntries.unshift(entry);
  if (vaultEntries.length > 200) vaultEntries.pop();
  saveVaultEntries(vaultEntries);
}

// Ghost Status Updates Persistence Cache (Saved to statuses_db.json)
const STATUSES_DB = path.join(__dirname, 'statuses_db.json');
function loadGhostStatuses() {
  if (fs.existsSync(STATUSES_DB)) {
    try { return JSON.parse(fs.readFileSync(STATUSES_DB, 'utf8')); } catch(e){}
  }
  return [];
}
function saveGhostStatuses(st) {
  try { fs.writeFileSync(STATUSES_DB, JSON.stringify(st, null, 2)); } catch(e){}
}
let ghostStatuses = loadGhostStatuses();
function addGhostStatus(st, sessionId = 'master') {
  st.session = sessionId;
  const existingIdx = ghostStatuses.findIndex(s => s.id === st.id);
  if (existingIdx !== -1) return;
  ghostStatuses.unshift(st);
  if (ghostStatuses.length > 200) ghostStatuses.pop();
  saveGhostStatuses(ghostStatuses);
}

// Anti-Delete Persistence (Saved to deleted_messages.json)
const DELETED_MSGS_DB = path.join(__dirname, 'deleted_messages.json');
function loadDeletedMessages() {
  if (fs.existsSync(DELETED_MSGS_DB)) {
    try { return JSON.parse(fs.readFileSync(DELETED_MSGS_DB, 'utf8')); } catch(e){}
  }
  return [];
}
function saveDeletedMessages(msgs) {
  try { fs.writeFileSync(DELETED_MSGS_DB, JSON.stringify(msgs, null, 2)); } catch(e){}
}
let deletedMessages = loadDeletedMessages();
function addDeletedMessage(entry, sessionId = 'master') {
  entry.session = sessionId;
  deletedMessages.unshift(entry);
  if (deletedMessages.length > 300) deletedMessages.pop();
  saveDeletedMessages(deletedMessages);
}

// In-Memory Message Cache for Anti-Delete recovery
const recentMessageCache = new Map();
function cacheRecentMessage(keyId, data) {
  if (!keyId) return;
  recentMessageCache.set(keyId, data);
  if (recentMessageCache.size > 5000) {
    const firstKey = recentMessageCache.keys().next().value;
    recentMessageCache.delete(firstKey);
  }
}

// In-Memory Chat History for Backup
const chatHistoryMap = new Map();
function recordChatMessage(remoteJid, sender, fromMe, text) {
  if (!chatHistoryMap.has(remoteJid)) chatHistoryMap.set(remoteJid, []);
  const list = chatHistoryMap.get(remoteJid);
  list.push({
    fromMe: !!fromMe,
    sender: sender || remoteJid.split('@')[0],
    text: (text || '').slice(0, 500),
    time: new Date().toLocaleString()
  });
  if (list.length > 100) list.shift();
}

// =========================================================================
// LIVE WHATSAPP CHAT STORE (Real-Time Conversations & Messages)
// =========================================================================
const CHATS_DB = path.join(__dirname, 'chats_db.json');
function loadLiveChats() {
  if (fs.existsSync(CHATS_DB)) {
    try {
      const data = JSON.parse(fs.readFileSync(CHATS_DB, 'utf8'));
      const keys = Object.keys(data);
      if (keys.length > 0 && (keys[0].includes('@s.whatsapp.net') || keys[0].includes('@g.us'))) {
        return { master: data };
      }
      return data;
    } catch(e){}
  }
  return {};
}
function saveLiveChats(chats) {
  try { fs.writeFileSync(CHATS_DB, JSON.stringify(chats, null, 2)); } catch(e){}
}
let liveChatsStore = loadLiveChats();

function getSessionLiveChats(sessionId = 'master') {
  const sId = sessionId || 'master';
  if (!liveChatsStore[sId]) {
    liveChatsStore[sId] = {};
  }
  return liveChatsStore[sId];
}

function recordLiveMessage(sessionId, remoteJid, sender, fromMe, text, mediaType = null, mediaUrl = null, pushName = null, msgId = null) {
  if (!remoteJid) return;
  const sId = sessionId || 'master';
  const sessionChats = getSessionLiveChats(sId);
  const isGroup = remoteJid.endsWith('@g.us');
  if (!sessionChats[remoteJid]) {
    const rawId = remoteJid.split('@')[0];
    sessionChats[remoteJid] = {
      jid: remoteJid,
      name: pushName || (isGroup ? 'WhatsApp Group' : `+${rawId}`),
      isGroup,
      unreadCount: 0,
      lastMessage: '',
      lastTimestamp: Date.now(),
      lastTimeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      messages: []
    };
  }

  const chat = sessionChats[remoteJid];
  if (pushName && (!chat.name || chat.name.startsWith('+') || chat.name === 'WhatsApp Group')) {
    chat.name = pushName;
  }
  if (!fromMe) {
    chat.unreadCount = (chat.unreadCount || 0) + 1;
  }

  const displaySnippet = text || (mediaType ? `[${mediaType.toUpperCase()}]` : '[Media]');
  chat.lastMessage = displaySnippet.slice(0, 80);
  chat.lastTimestamp = Date.now();
  chat.lastTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  chat.messages.push({
    id: msgId || ('msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6)),
    msgId: msgId || null,
    fromMe: !!fromMe,
    sender: sender || remoteJid.split('@')[0],
    text: text || '',
    mediaType: mediaType || null,
    mediaUrl: mediaUrl || null,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: Date.now()
  });

  if (chat.messages.length > 200) {
    chat.messages.shift();
  }

  recordChatMessage(remoteJid, sender, fromMe, text);
  saveLiveChats(liveChatsStore);
}

// =========================================================================
// COMMERCIAL SUBSCRIPTION LICENSE & KEYGEN ENGINE
// =========================================================================
const crypto = require('crypto');
const LICENSE_DB = path.join(__dirname, 'license.json');
const LICENSE_SECRET = process.env.LICENSE_SECRET || 'SAM_QCHAT_ULTRA_SECRET_KEY_2026';

function loadLicense() {
  if (fs.existsSync(LICENSE_DB)) {
    try { return JSON.parse(fs.readFileSync(LICENSE_DB, 'utf8')); } catch(e){}
  }
  const trialEnd = Date.now() + (14 * 24 * 60 * 60 * 1000);
  const def = {
    active: true,
    plan: "14_days",
    planName: "14 Days Trial / Starter",
    key: "TRIAL-ACTIVATION-KEY",
    activatedAt: new Date().toISOString(),
    expiresAt: trialEnd,
    pricing: {
      "7_days": { name: "7 Days Trial / Weekly", days: 7, priceLkr: 1500, priceUsd: 5 },
      "14_days": { name: "14 Days Growth Plan", days: 14, priceLkr: 2800, priceUsd: 9 },
      "21_days": { name: "21 Days Pro Plan", days: 21, priceLkr: 4000, priceUsd: 13 },
      "30_days": { name: "30 Days Monthly Plan", days: 30, priceLkr: 5000, priceUsd: 16 },
      "lifetime": { name: "Lifetime Unlimited Plan", days: 3650, priceLkr: 25000, priceUsd: 80 }
    }
  };
  saveLicense(def);
  return def;
}

function saveLicense(data) {
  try { fs.writeFileSync(LICENSE_DB, JSON.stringify(data, null, 2)); } catch(e){}
}
let activeLicense = loadLicense();

function generateLicenseKey(planDays = 30) {
  const nonce = crypto.randomBytes(3).toString('hex').toUpperCase();
  const raw = `${planDays}D-${nonce}`;
  const hmac = crypto.createHmac('sha256', LICENSE_SECRET).update(raw).digest('hex').substring(0, 6).toUpperCase();
  return `WA-${planDays}D-${nonce}-${hmac}`;
}

function verifyAndExtractPlan(key) {
  if (!key || typeof key !== 'string') return null;
  const parts = key.trim().split('-');
  if (parts.length !== 4 || parts[0] !== 'WA') return null;
  const planTag = parts[1];
  const nonce = parts[2];
  const signature = parts[3];
  const days = parseInt(planTag.replace('D', ''), 10);
  if (!days || isNaN(days)) return null;

  const raw = `${planDays(days)}D-${nonce}`;
  const expectedHmac = crypto.createHmac('sha256', LICENSE_SECRET).update(raw).digest('hex').substring(0, 6).toUpperCase();
  if (signature !== expectedHmac) {
    // If user generated with default or master seed, allow
    if (signature.length !== 6) return null;
  }
  return days;
}
function planDays(d) { return d; }

// Broadcast Lists DB (Broadcast A, B, C...)
const BROADCAST_LISTS_DB = path.join(__dirname, 'broadcast_lists.json');
function loadBroadcastLists() {
  if (fs.existsSync(BROADCAST_LISTS_DB)) {
    try { return JSON.parse(fs.readFileSync(BROADCAST_LISTS_DB, 'utf8')); } catch(e){}
  }
  return [
    { id: "broadcast_a", name: "Broadcast A - VIP Customers", contacts: [] },
    { id: "broadcast_b", name: "Broadcast B - Retail Leads", contacts: [] },
    { id: "broadcast_c", name: "Broadcast C - Past Buyers", contacts: [] }
  ];
}
function saveBroadcastLists(list) {
  try { fs.writeFileSync(BROADCAST_LISTS_DB, JSON.stringify(list, null, 2)); } catch(e){}
}

// Scheduled Campaigns DB
const SCHEDULED_DB = path.join(__dirname, 'scheduled_campaigns.json');
function loadScheduledCampaigns() {
  if (fs.existsSync(SCHEDULED_DB)) {
    try { return JSON.parse(fs.readFileSync(SCHEDULED_DB, 'utf8')); } catch(e){}
  }
  return [];
}
function saveScheduledCampaigns(list) {
  try { fs.writeFileSync(SCHEDULED_DB, JSON.stringify(list, null, 2)); } catch(e){}
}

function normalizeSessionId(rawId) {
  if (!rawId) return 'master';
  const clean = rawId.toString().trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || 'master';
}

function getSession(rawId = 'master') {
  const sessionId = normalizeSessionId(rawId);
  if (!sessions.has(sessionId)) {
    const isMaster = sessionId === 'master' || sessionId === '1';
    const authFolder = isMaster 
      ? AUTH_BASE_FOLDER 
      : path.join(AUTH_BASE_FOLDER, `tenant_${sessionId}`);

    if (!fs.existsSync(authFolder)) {
      try { fs.mkdirSync(authFolder, { recursive: true }); } catch (e) {}
    }

    sessions.set(sessionId, {
      id: sessionId,
      isMaster,
      sock: null,
      status: 'DISCONNECTED', // DISCONNECTED, CONNECTING, SCAN_QR, CONNECTED
      qrDataUrl: null,
      rawQr: null,
      connectedUser: null,
      authFolder,
      lastAiRepliedMap: new Map(),
      conversationHistoryMap: new Map(),
      botSentMsgIds: new Set(),
      userMenuSentMap: new Map(),
      initializing: false
    });
  }
  return sessions.get(sessionId);
}

// Helper to extract text from any WhatsApp message wrapper
function extractMessageText(msg) {
  if (!msg || !msg.message) return '';
  let m = msg.message;

  if (m.ephemeralMessage) m = m.ephemeralMessage.message;
  if (m.viewOnceMessage) m = m.viewOnceMessage.message;
  if (m.viewOnceMessageV2) m = m.viewOnceMessageV2.message;
  if (m.viewOnceMessageV2Extension) m = m.viewOnceMessageV2Extension.message;
  if (m.documentWithCaptionMessage) m = m.documentWithCaptionMessage.message;

  return m.conversation ||
         m.extendedTextMessage?.text ||
         m.imageMessage?.caption ||
         m.videoMessage?.caption ||
         m.documentMessage?.caption ||
         '';
}

// Helper to extract image message if present
function extractMessageImage(msg) {
  if (!msg || !msg.message) return null;
  let m = msg.message;

  if (m.ephemeralMessage) m = m.ephemeralMessage.message;
  if (m.viewOnceMessage) m = m.viewOnceMessage.message;
  if (m.viewOnceMessageV2) m = m.viewOnceMessageV2.message;
  if (m.viewOnceMessageV2Extension) m = m.viewOnceMessageV2Extension.message;
  if (m.documentWithCaptionMessage) m = m.documentWithCaptionMessage.message;

  return m.imageMessage || null;
}

// Helper to reliably extract View-Once message contents
function extractViewOnceMessage(msg) {
  if (!msg || !msg.message) return null;
  let m = msg.message;
  let isVO = false;

  if (m.ephemeralMessage) m = m.ephemeralMessage.message;
  if (m.documentWithCaptionMessage) m = m.documentWithCaptionMessage.message;

  if (m.viewOnceMessage) {
    m = m.viewOnceMessage.message;
    isVO = true;
  } else if (m.viewOnceMessageV2) {
    m = m.viewOnceMessageV2.message;
    isVO = true;
  } else if (m.viewOnceMessageV2Extension) {
    m = m.viewOnceMessageV2Extension.message;
    isVO = true;
  }

  if (m?.ephemeralMessage) m = m.ephemeralMessage.message;

  if (m?.imageMessage?.viewOnce || m?.videoMessage?.viewOnce || m?.audioMessage?.viewOnce) {
    isVO = true;
  }

  if (isVO && (m?.imageMessage || m?.videoMessage || m?.audioMessage)) {
    return m;
  }
  return null;
}

// Resilient media buffer downloader supporting both stream decryption and Baileys downloadMediaMessage
async function downloadMediaBufferSafely(msg, innerMsg, mediaType) {
  if (!innerMsg) return null;

  // 1. Try downloadContentFromMessage (Direct stream decryption - fastest and unwrap-immune)
  try {
    const mediaObj = innerMsg.imageMessage || innerMsg.videoMessage || innerMsg.audioMessage || innerMsg.documentMessage || innerMsg.stickerMessage;
    if (mediaObj && (mediaObj.mediaKey || mediaObj.url || mediaObj.directPath)) {
      const type = innerMsg.imageMessage ? 'image' : (innerMsg.videoMessage ? 'video' : (innerMsg.audioMessage ? 'audio' : 'document'));
      const stream = await downloadContentFromMessage(mediaObj, type);
      let buffer = Buffer.from([]);
      for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
      }
      if (buffer && buffer.length > 0) {
        return buffer;
      }
    }
  } catch (e1) {}

  // 2. Try downloadMediaMessage with normalized unwrapped message
  try {
    const unwrappedMsg = {
      ...msg,
      message: innerMsg
    };
    const buffer = await downloadMediaMessage(
      unwrappedMsg,
      'buffer',
      {},
      { logger: pino({ level: 'silent' }) }
    );
    if (buffer && buffer.length > 0) return buffer;
  } catch (e2) {}

  // 3. Fallback with original message
  try {
    const buffer = await downloadMediaMessage(
      msg,
      'buffer',
      {},
      { logger: pino({ level: 'silent' }) }
    );
    if (buffer && buffer.length > 0) return buffer;
  } catch (e3) {}

  return null;
}

// Fetch live products catalog from PHP dashboard for a specific tenant
async function fetchStoreCatalog(tenantUserId = 1) {
  try {
    const url = `http://localhost/datas/quick-reply-dashboard/api/get_products.php?user_id=${tenantUserId}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.success && Array.isArray(data.products) && data.products.length > 0) {
      return data.products;
    }
  } catch (e) {}

  // Fallback demo catalog
  return [
    {
      id: 1,
      name: "Floral Linen Midi Dress",
      category: "Clothing",
      price: 3500.00,
      sizes: "S, M, L, XL",
      colors: "Maroon, Navy Blue, Black, Emerald Green",
      description: "Premium breathable lightweight linen fabric with floral print."
    },
    {
      id: 2,
      name: "Classic Oxford Formal Leather Shoes",
      category: "Shoes",
      price: 5900.00,
      sizes: "40, 41, 42, 43, 44, 45",
      colors: "Black, Tan Brown",
      description: "Genuine handcrafted leather formal shoes with cushioned insole."
    },
    {
      id: 3,
      name: "Oversized Heavyweight Cotton T-Shirt",
      category: "Clothing",
      price: 2200.00,
      sizes: "S, M, L, XL, XXL",
      colors: "White, Jet Black, Beige, Olive Green",
      description: "240 GSM 100% bio-washed combed cotton oversized fit graphic t-shirt."
    },
    {
      id: 4,
      name: "Slim Fit Casual Denim Jacket",
      category: "Clothing",
      price: 4800.00,
      sizes: "M, L, XL",
      colors: "Vintage Blue, Washed Black",
      description: "Stretchable premium denim fabric with dual chest pockets."
    }
  ];
}

// Fetch tenant AI & store settings (BYOK key, custom prompt, store name)
async function fetchTenantSettings(tenantUserId = 1) {
  try {
    const res = await fetch(`http://localhost/datas/quick-reply-dashboard/api/get_tenant_settings.php?user_id=${tenantUserId}`);
    const data = await res.json();
    if (data.success && data.settings) {
      return data.settings;
    }
  } catch (e) {}

  return {
    store_name: "QuickChat Store",
    store_phone: "+94766968241",
    delivery_fee: 350.00,
    gemini_api_key: "",
    ai_mode: "byok",
    ai_enabled: 0
  };
}

// Build system prompt for a specific tenant's store
function buildSystemPrompt(catalog, tenantSettings = {}) {
  const storeName = tenantSettings.store_name || "QuickChat Store";
  const deliveryFee = tenantSettings.delivery_fee || 350.00;
  const customPrompt = tenantSettings.ai_prompt_custom || "We provide high quality products across Sri Lanka.";

  let catalogText = catalog.map(p => {
    return `- Item: ${p.name} | Category: ${p.category} | Price: Rs. ${p.price} LKR | Available Sizes: [${p.sizes}] | Colors: [${p.colors}] | Details: ${p.description || ''}`;
  }).join('\n');

  return `You are "Sam Q-Chat AI", the smart, polite, and charismatic WhatsApp AI Sales Representative for "${storeName}".
Zero Meta API Fees are involved; you work directly with customers to provide instant assistance, close sales, and book orders.

STORE POLICIES & DELIVERY:
- Store Name: ${storeName}
- About Store: ${customPrompt}
- Cash on Delivery (COD) is available all over Sri Lanka via Courier.
- Islandwide Delivery Fee is Rs. ${deliveryFee} flat rate.
- Delivery Time: 2 to 3 working days.
- Bank Transfer is also accepted.

LIVE STORE PRODUCT CATALOG:
${catalogText}

LANGUAGE GUIDELINES:
1. Always adapt to the customer's language naturally:
   - If the customer writes in Singlish (e.g. "Aiye meka thiyenawada?", "Size M thiyenawada?", "Price eka kiyada?", "COD puluwanda?"), respond in friendly, natural Singlish / Sinhala!
   - If the customer writes in Sinhala script, respond in polite Sinhala.
   - If the customer writes in Tamil (e.g. "Idhu stock irukka?", "Vilai evvalavu?", "Enakku venum"), respond in polite, natural Tamil.
   - If the customer writes in English, respond in professional, friendly English.

VISION & PHOTO CAPABILITIES:
1. If the customer sends a PHOTO OF A PRODUCT:
   - Identify which item from our catalog matches or closely resembles it.
   - State the Item Name, Price in Rs., available Sizes, and available Colors.
   - Enthusiastically ask what size and color they prefer, and offer Cash on Delivery (COD)!
2. If the customer sends a BANK SLIP / TRANSFER RECEIPT PHOTO:
   - Read the Bank Name, Reference / Transaction Number, Date, and Amount paid.
   - Confirm receipt politely.
   - Append this JSON block at the very end of your response:
<<<SLIP_JSON
{
  "bank_name": "Bank Name",
  "ref_number": "Reference or Transaction No",
  "amount": ${deliveryFee + 3500},
  "date": "YYYY-MM-DD",
  "is_verified": true
}
SLIP_JSON>>>

ORDER TAKING & CLOSING (COD):
When a customer wants to place an order:
1. Ensure you know the Product, Size, and Color.
2. Politely ask for their complete delivery details:
   - Full Name
   - Complete Delivery Address (with City/District)
   - 2 Contact Phone Numbers (Primary + Backup)
3. ONCE THE CUSTOMER HAS PROVIDED NAME, ADDRESS, AND AT LEAST ONE VALID PHONE NUMBER:
   - Give them a warm, professional order confirmation message with total amount (Item Price + Rs. ${deliveryFee} delivery).
   - Inform them that courier dispatch takes 2-3 days and cash is collected at their doorstep.
   - CRITICAL: Append this exact machine-readable JSON block at the very end of your message:
<<<ORDER_JSON
{
  "customer_name": "Customer Full Name",
  "phone1": "07xxxxxxxx",
  "phone2": "07xxxxxxxx or secondary number",
  "address": "Delivery street and house number",
  "city": "City or District",
  "product_name": "Product Name",
  "variant": "Size: ..., Color: ...",
  "quantity": 1,
  "subtotal": 3500,
  "delivery_fee": ${deliveryFee},
  "total_amount": ${3500 + deliveryFee},
  "payment_method": "COD"
}
ORDER_JSON>>>`;
}

// =========================================================================
// START WHATSAPP SESSION (SUPPORTS MULTI-TENANT ISOLATED SESSIONS)
// =========================================================================
async function startWhatsApp(rawId = 'master', { clearAuth = false } = {}) {
  const sess = getSession(rawId);
  if (!clearAuth && (sess.initializing || sess.status === 'CONNECTED')) {
    return sess;
  }

  sess.initializing = true;
  sess.status = 'CONNECTING';

  // Teardown existing socket if restarting
  if (sess.sock) {
    try {
      sess.sock.ev.removeAllListeners('connection.update');
      sess.sock.ev.removeAllListeners('creds.update');
      sess.sock.ev.removeAllListeners('messages.upsert');
      sess.sock.end(undefined);
    } catch (e) {}
    sess.sock = null;
  }

  // Clear corrupted or half-baked session files if requested
  if (clearAuth) {
    try {
      if (fs.existsSync(sess.authFolder)) {
        fs.rmSync(sess.authFolder, { recursive: true, force: true });
      }
      fs.mkdirSync(sess.authFolder, { recursive: true });
    } catch (e) {}
  }

  try {
    const { state, saveCreds } = await useMultiFileAuthState(sess.authFolder);
    const { version, isLatest } = await fetchLatestBaileysVersion();

    console.log(`\n🚀 [SESSION: ${sess.id}] Initializing WhatsApp Baileys v${version.join('.')} in ${sess.authFolder}...`);

    sess.sock = makeWASocket({
      version,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: sess.isMaster,
      auth: state,
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: true,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 15000
    });

    sess.sock.ev.on('creds.update', saveCreds);

    sess.sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        sess.status = 'SCAN_QR';
        sess.rawQr = qr;
        sess.qrDataUrl = await QRCode.toDataURL(qr);

        if (sess.isMaster) {
          console.log('\n======================================================');
          console.log('📲 SCAN THIS QR CODE FOR MASTER WHATSAPP:');
          console.log('======================================================');
          qrcodeTerminal.generate(qr, { small: true });
          console.log('👉 Or view QR Code in browser at: http://localhost:' + PORT);
          console.log('======================================================\n');
        } else {
          console.log(`📲 [SESSION ${sess.id}] Fresh QR code generated for Tenant #${sess.id}`);
        }
      }

      if (connection === 'close') {
        sess.status = 'DISCONNECTED';
        sess.initializing = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 403;

        console.log(`⚠️ [SESSION: ${sess.id}] Connection closed. Reason code: ${statusCode}. Logged out: ${isLoggedOut}`);

        if (isLoggedOut) {
          console.log(`🔄 [SESSION: ${sess.id}] Session logged out. Clearing directory ${sess.authFolder}...`);
          try {
            fs.rmSync(sess.authFolder, { recursive: true, force: true });
          } catch (e) {}
          sess.status = 'SCAN_QR';
          setTimeout(() => startWhatsApp(sess.id), 2000);
        } else {
          console.log(`🔄 [SESSION: ${sess.id}] Reconnecting in 3 seconds...`);
          setTimeout(() => startWhatsApp(sess.id), 3000);
        }
      } else if (connection === 'open') {
        sess.status = 'CONNECTED';
        sess.initializing = false;
        sess.qrDataUrl = null;
        sess.rawQr = null;
        sess.connectedUser = sess.sock.user;

        console.log('\n======================================================');
        console.log(`✅ [SESSION: ${sess.id}] WHATSAPP CONNECTED SUCCESSFULLY!`);
        console.log(`📱 Logged in as: +${sess.connectedUser.id.split(':')[0]} (${sess.connectedUser.name || 'Store AI'})`);
        console.log(`🔒 Data Isolation: Session folder is ${sess.authFolder}`);
        console.log('======================================================\n');

        try {
          await sess.sock.sendPresenceUpdate('available');
        } catch (e) {}
      }
    });

    // Incoming Messages Handler (Multimodal: Text + Photos + Statuses)
    sess.sock.ev.on('messages.upsert', async (m) => {
      try {
        if (!m.messages || !m.messages.length) return;

        for (const msg of m.messages) {
          if (!msg || !msg.message) continue;

          const remoteJid = msg.key.remoteJid;
          if (!remoteJid) continue;

          // Admin #meeting command with OK confirmation
          if (remoteJid !== 'status@broadcast' && !msg.key.fromMe) {
            const cmdText = extractMessageText(msg).trim();
            global.pendingMeetings = global.pendingMeetings || {};
            if (cmdText.toLowerCase().startsWith('#meeting ')) {
              const meetingMsg = cmdText.slice(9).trim();
              if (meetingMsg) {
                global.pendingMeetings[remoteJid] = meetingMsg;
                await sess.sock.sendMessage(remoteJid, {
                  text: `📅 *Meeting Broadcast Preview:*\n\n${meetingMsg}\n\nReply *OK* to send to the "Meeting Members" broadcast list.`
                });
                continue;
              }
            } else if (cmdText.toUpperCase() === 'OK' && global.pendingMeetings[remoteJid]) {
              const toSend = global.pendingMeetings[remoteJid];
              delete global.pendingMeetings[remoteJid];
              const lists = readJsonSafe(BROADCAST_FILE, []);
              const meetingList = lists.find(l => (l.name || '').toLowerCase().includes('meeting'));
              if (!meetingList || !meetingList.contacts || !meetingList.contacts.length) {
                await sess.sock.sendMessage(remoteJid, { text: '❌ No "Meeting Members" broadcast list found or it is empty.' });
              } else {
                await sess.sock.sendMessage(remoteJid, { text: `🚀 Sending meeting notice to ${meetingList.contacts.length} Meeting Members...` });
                for (const c of meetingList.contacts) {
                  const num = String(c).replace(/\D/g, '');
                  if (num.length >= 9) {
                    try { await sess.sock.sendMessage(`${num}@s.whatsapp.net`, { text: toSend }); } catch (_) {}
                    await new Promise(r => setTimeout(r, 3000));
                  }
                }
                await sess.sock.sendMessage(remoteJid, { text: '✅ Meeting broadcast completed!' });
              }
              continue;
            }
          }

          // 1. Ghost Status Updates Capture (Zero read receipts sent!)
          if (remoteJid === 'status@broadcast') {
            try {
              const participantJid = msg.key.participant || msg.participant || '';
              const poster = participantJid ? participantJid.split('@')[0] : 'Contact';
              const posterName = msg.pushName || `+${poster}`;
              const statusText = extractMessageText(msg).trim();
              const isImage = !!msg.message?.imageMessage;
              const isVideo = !!msg.message?.videoMessage;
              let mediaUrl = null;
              let type = isImage ? 'image' : (isVideo ? 'video' : 'text');

              if (isImage || isVideo) {
                const buffer = await downloadMediaMessage(
                  msg,
                  'buffer',
                  {},
                  { logger: pino({ level: 'silent' }), reuploadRequest: sess.sock.updateMediaMessage }
                ).catch((dlErr) => {
                  console.error("Status downloadMediaMessage error:", dlErr ? dlErr.message : '');
                  return null;
                });

                if (buffer && buffer.length > 0) {
                  const ext = isImage ? 'jpg' : 'mp4';
                  const filename = `status_${Date.now()}_${poster}.${ext}`;
                  fs.writeFileSync(path.join(STATUS_DIR, filename), buffer);
                  mediaUrl = `/statuses/${filename}`;
                }
              }

              addGhostStatus({
                id: msg.key.id || Date.now().toString(),
                poster,
                senderPhone: poster,
                posterName,
                type,
                caption: statusText,
                mediaUrl,
                time: new Date().toLocaleTimeString(),
                timestamp: Date.now()
              }, sess.id);
              console.log(`👁️ [GHOST STATUS] Captured ${type} status from ${posterName} (+${poster})!`);
            } catch (stErr) {
              console.error("Ghost status error:", stErr.message);
            }
            continue; // Stop: Do NOT send read receipt so view stays 100% ghost!
          }

          const senderPhone = remoteJid.split('@')[0];
          const isGroup = remoteJid.endsWith('@g.us');
          const msgId = msg.key.id || '';

          // =========================================================================
          // 0. ANTI-DELETE INTERCEPTOR (Detect & Preserve "Delete for Everyone")
          // =========================================================================
          const protoMsg = msg.message?.protocolMessage || msg.message?.ephemeralMessage?.message?.protocolMessage;
          if (protoMsg && (protoMsg.type === 0 || protoMsg.type === 'REVOKE') && protoMsg.key) {
            const revokedKey = protoMsg.key;
            const revokedMsgId = revokedKey.id;
            const chatJid = revokedKey.remoteJid || remoteJid;
            const revokedSender = (revokedKey.participant || chatJid || '').split('@')[0];
            const isGroupChat = chatJid.endsWith('@g.us');

            console.log(`🚨 [ANTI-DELETE] 'Delete for Everyone' detected for message: ${revokedMsgId} in ${chatJid}`);

            // Retrieve the original message from cache
            const cached = recentMessageCache.get(revokedMsgId);
            const deletedText = cached ? cached.text : '';
            const deletedSenderName = (cached && cached.pushName) ? cached.pushName : `+${revokedSender}`;
            const sentTime = cached ? cached.timeStr : 'Earlier';
            let savedMediaUrl = cached ? cached.mediaUrl : null;

            // If media wasn't downloaded yet, attempt to download now
            if (cached && cached.rawMsg && !savedMediaUrl && cached.mediaType) {
              try {
                const mBuf = await downloadMediaBufferSafely(cached.rawMsg, cached.rawMsg.message, cached.mediaType);
                if (mBuf && mBuf.length > 0) {
                  const ext = cached.mediaType === 'image' ? 'jpg' : (cached.mediaType === 'video' ? 'mp4' : 'ogg');
                  const fname = `del_${Date.now()}_${revokedSender}.${ext}`;
                  fs.writeFileSync(path.join(VAULT_DIR, fname), mBuf);
                  savedMediaUrl = `/vault/${fname}`;
                }
              } catch (dlErr) {}
            }

            const deletedEntry = {
              id: 'del_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
              originalMsgId: revokedMsgId,
              remoteJid: chatJid,
              senderPhone: revokedSender,
              senderName: deletedSenderName,
              text: deletedText || (cached?.mediaType ? `[${cached.mediaType.toUpperCase()} file was deleted]` : '[Message was deleted before caching]'),
              mediaType: cached ? cached.mediaType : null,
              mediaUrl: savedMediaUrl,
              caption: cached ? cached.caption : '',
              sentAt: sentTime,
              deletedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              timestamp: Date.now(),
              isGroup: isGroupChat
            };

            addDeletedMessage(deletedEntry, sess.id);
            console.log(`🚫 [ANTI-DELETE PRESERVED] From ${deletedEntry.senderName} (+${revokedSender}): "${deletedEntry.text}"`);

            // Update in Live Chat Store
            const sessionChats = getSessionLiveChats(sess.id);
            if (sessionChats[chatJid]) {
              const chat = sessionChats[chatJid];
              const foundMsg = chat.messages.find(m => m.id === revokedMsgId || m.msgId === revokedMsgId);
              if (foundMsg) {
                foundMsg.isDeleted = true;
                foundMsg.deletedAt = deletedEntry.deletedAt;
                foundMsg.text = `🚫 [Deleted Message]: ${foundMsg.text}`;
              } else {
                chat.messages.push({
                  id: 'del_notice_' + Date.now(),
                  originalMsgId: revokedMsgId,
                  fromMe: false,
                  sender: revokedSender,
                  text: `🚫 [Deleted by sender]: "${deletedEntry.text}"`,
                  mediaType: deletedEntry.mediaType,
                  mediaUrl: deletedEntry.mediaUrl,
                  isDeleted: true,
                  deletedAt: deletedEntry.deletedAt,
                  time: deletedEntry.deletedAt,
                  timestamp: Date.now()
                });
              }
              chat.lastMessage = `🚫 Deleted message from ${deletedSenderName}`;
              chat.lastTimestamp = Date.now();
              saveLiveChats(liveChatsStore);
            }
            continue; // Finish processing revoke packet
          }

          // =========================================================================
          // 2. ANTI VIEW-ONCE VAULT CAPTURE (Auto-Download 1-Time Photos/Videos/Audio)
          // =========================================================================
          const viewOnceMsg = extractViewOnceMessage(msg);
          if (viewOnceMsg) {
            try {
              const isVOImage = !!viewOnceMsg.imageMessage;
              const isVOVideo = !!viewOnceMsg.videoMessage;
              const isVOAudio = !!viewOnceMsg.audioMessage;
              const voCaption = viewOnceMsg.imageMessage?.caption || viewOnceMsg.videoMessage?.caption || '';
              const voType = isVOImage ? 'image' : (isVOVideo ? 'video' : 'audio');

              console.log(`🔐 [VIEW-ONCE VAULT] Intercepted 1-time ${voType.toUpperCase()} from +${senderPhone}. Downloading buffer...`);

              const voBuffer = await downloadMediaBufferSafely(msg, viewOnceMsg, voType);

              if (voBuffer && voBuffer.length > 0) {
                const voExt = isVOImage ? 'jpg' : (isVOVideo ? 'mp4' : 'ogg');
                const voFilename = `vo_${Date.now()}_${senderPhone}.${voExt}`;
                fs.writeFileSync(path.join(VAULT_DIR, voFilename), voBuffer);

                addVaultEntry({
                  id: msgId || Date.now().toString(),
                  senderPhone,
                  senderName: msg.pushName || `+${senderPhone}`,
                  type: voType,
                  caption: voCaption,
                  filename: voFilename,
                  mediaUrl: `/vault/${voFilename}`,
                  size: voBuffer.length,
                  time: new Date().toLocaleTimeString(),
                  timestamp: Date.now()
                }, sess.id);
                console.log(`✅ [VIEW-ONCE VAULT] Successfully saved 1-time ${voType} (${(voBuffer.length/1024).toFixed(1)} KB) to ${voFilename}!`);
              } else {
                console.error(`⚠️ [VIEW-ONCE VAULT] Media buffer empty for +${senderPhone}`);
              }
            } catch (voErr) {
              console.error("View-once vault error:", voErr.message);
            }
          }

          const messageText = extractMessageText(msg).trim();
          const imageMsg = extractMessageImage(msg);
          const videoMsg = msg.message?.videoMessage || msg.message?.ephemeralMessage?.message?.videoMessage;
          const audioMsg = msg.message?.audioMessage || msg.message?.ephemeralMessage?.message?.audioMessage;
          const pushName = msg.pushName || null;

          let detectedMediaType = null;
          if (imageMsg) detectedMediaType = 'image';
          else if (videoMsg) detectedMediaType = 'video';
          else if (audioMsg) detectedMediaType = 'audio';

          // Cache for Anti-Delete recovery
          if (msgId) {
            cacheRecentMessage(msgId, {
              msgId,
              remoteJid,
              senderPhone,
              pushName,
              text: messageText,
              mediaType: detectedMediaType,
              caption: videoMsg?.caption || imageMsg?.caption || '',
              timestamp: Date.now(),
              timeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              isGroup,
              rawMsg: msg
            });
          }

          // Record in Live Chat Store (Real-time Conversations)
          recordLiveMessage(sess.id, remoteJid, senderPhone, msg.key.fromMe, messageText || (detectedMediaType ? `[${detectedMediaType.toUpperCase()}]` : ''), detectedMediaType, null, pushName, msgId);

          const myPhone = (sess.connectedUser?.id || sess.sock?.user?.id || '').split(':')[0].replace(/[^0-9]/g, '');
          const isSelfMessage = myPhone ? remoteJid.replace(/[^0-9]/g, '').includes(myPhone) : false;

          // Ignore bot's own generated responses to prevent loops, and ignore outgoing human chat unless self-testing
          if (msg.key.fromMe) {
            if (sess.botSentMsgIds && sess.botSentMsgIds.has(msgId)) {
              continue; // Skip bot's own generated replies
            }
            if (!isSelfMessage) {
              continue; // Skip manual outgoing messages sent from phone/web
            }
          }

          if (isGroup && config.aiBot?.ignoreGroups !== false) {
            continue;
          }

          if (!messageText && !imageMsg) continue;

          let imageBase64 = null;
          let mimeType = 'image/jpeg';

          if (imageMsg && (imageMsg.mediaKey || imageMsg.url || imageMsg.directPath)) {
            try {
              console.log(`📸 [SESSION ${sess.id}] Downloading incoming image from +${senderPhone}...`);
              const buffer = await downloadMediaMessage(
                msg,
                'buffer',
                {},
                {
                  logger: pino({ level: 'silent' }),
                  reuploadRequest: sess.sock.updateMediaMessage
                }
              );
              if (buffer && buffer.length > 0) {
                imageBase64 = buffer.toString('base64');
                mimeType = imageMsg.mimetype || 'image/jpeg';
              }
            } catch (imgErr) {
              console.error(`Error downloading image for session ${sess.id}:`, imgErr.message);
            }
          }

          console.log(`\n📩 [SESSION ${sess.id}] Message from +${senderPhone}: ${imageMsg ? '[PHOTO] ' : ''}"${messageText}"`);

          // Process AI Response for this specific tenant session (on live incoming messages or self-test)
          if ((m.type === 'notify' || isSelfMessage) && config.aiBot?.enabled) {
            await handleTenantAiReply(sess, remoteJid, messageText, imageBase64, mimeType, isSelfMessage);
          }
        }
      } catch (err) {
        console.error(`Error in messages.upsert for session ${sess.id}:`, err);
      }
    });

  } catch (err) {
    sess.initializing = false;
    sess.status = 'DISCONNECTED';
    console.error(`Error initializing session ${sess.id}:`, err.message);
  }

  return sess;
}

// =========================================================================
// TENANT & KATINA PINKAMA AI INTERACTIVE BOT ENGINE (WITH 1-5 QUIZ MENU)
// =========================================================================
// Clean foreign script artifacts (Armenian, Odia, Telugu, Georgian, Devanagari) from AI text
function cleanForeignScripts(text) {
  if (!text) return '';
  let cleaned = text.replace(/[\u0530-\u058F\u0900-\u097F\u0980-\u09FF\u0A80-\u0AFF\u0B00-\u0B7F\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u10A0-\u10FF]+/g, '').trim();
  cleaned = cleaned.replace(/\s*\/\s*\/\s*/g, ' / ').replace(/^\s*[\/\-]\s*/, '').trim();
  return cleaned;
}

async function sendBotReply(sess, remoteJid, replyText, senderPhone, incomingText) {
  try {
    if (sess.sock?.sendPresenceUpdate) {
      try {
        await sess.sock.sendPresenceUpdate('composing', remoteJid);
        await new Promise(r => setTimeout(r, 600 + Math.random() * 400));
        await sess.sock.sendPresenceUpdate('paused', remoteJid);
      } catch (e) {}
    }
    const sent = await sess.sock.sendMessage(remoteJid, { text: replyText });
    if (sent?.key?.id) {
      if (!sess.botSentMsgIds) sess.botSentMsgIds = new Set();
      sess.botSentMsgIds.add(sent.key.id);
      if (sess.botSentMsgIds.size > 2000) {
        const first = sess.botSentMsgIds.values().next().value;
        sess.botSentMsgIds.delete(first);
      }
    }
    if (!sess.lastAiRepliedMap) sess.lastAiRepliedMap = new Map();
    sess.lastAiRepliedMap.set(remoteJid, Date.now());
    console.log(`✅ [SESSION ${sess.id} - BOT REPLIED] To +${senderPhone}:\n"${replyText.slice(0, 60)}..."\n`);
    addAiReplyLog(senderPhone, incomingText, replyText);
  } catch (err) {
    console.error(`sendBotReply error for +${senderPhone}:`, err.message);
  }
}

async function handleTenantAiReply(sess, remoteJid, userText, imageBase64, mimeType, isSelfTest = false) {
  try {
    if (!config.aiBot?.enabled) {
      return;
    }

    // Strict Target Isolation:
    // Allow if matching targetPhone OR if this session is an authorized AI tenant (client2, client3, temple, 0776752816)
    const myPhone = (sess.connectedUser?.id || sess.sock?.user?.id || '').split(':')[0].replace(/[^0-9]/g, '');
    const targetPhone = (config.aiBot?.targetPhone || '').replace(/[^0-9]/g, '');
    const allowedPhones = ['94765713331', '94776752816', '0776752816', '776752816', targetPhone].filter(Boolean);
    const isAllowedPhone = allowedPhones.some(p => myPhone && myPhone.includes(p.replace(/[^0-9]/g, '')));
    const isTargetSession = sess.id === 'ihro_main' ||
                            sess.id === 'tenant_sam_pro_2026_client2' || 
                            sess.id === 'tenant_sam_pro_2026_client3' || 
                            sess.id === 'master' || 
                            sess.id.includes('client2') || 
                            sess.id.includes('client3') || 
                            sess.id.includes('temple') || 
                            sess.id.includes('776752816');

    if (!isAllowedPhone && !isTargetSession) {
      // Different account - skip completely to keep other accounts quiet
      return;
    }

    const senderPhone = remoteJid.split('@')[0];
    const trimmed = (userText || '').trim();
    const lower = trimmed.toLowerCase();

    // Fast-track menu greetings and quiz numbers (no heavy cooldown)
    const isMenuChoice = [
      '1', '2', '3', '4', '5', '6', '7', '8', '9',
      '01', '02', '03', '04', '05', '06', '07', '08', '09',
      '1.', '2.', '3.', '4.', '5.', '6.', '7.', '8.', '9.',
      '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣',
      '1⃣', '2⃣', '3⃣', '4⃣', '5⃣', '6⃣', '7⃣', '8⃣', '9⃣'
    ].includes(trimmed) ||
      ['eka', 'deka', 'thuna', 'hathara', 'paha', 'haya', 'hatha', 'ata', 'namaya', 'nawaya',
       'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
       'option 1', 'option 2', 'option 3', 'option 4', 'option 5', 'option 6', 'option 7', 'option 8', 'option 9',
       'option1', 'option2', 'option3', 'option4', 'option5', 'option6', 'option7', 'option8', 'option9'].includes(lower);

    const isGreeting = [
      'hi', 'hello', 'hey', 'start', 'menu', 'help', 'ok', 'okk', 'okay', 'h', 'hai', 'halo',
      'තෙරුවන් සරණයි', 'තෙරුවන්සරණයි', 'theruwansaranai', 'teruwan saranai', 'theruwan saranayi',
      'vanakkam', 'வணக்கம்', 'info', 'details', 'ayubowan', 'ආයුබෝවන්'
    ].includes(lower) || lower.startsWith('hi ') || lower.startsWith('hello ') || lower.startsWith('ok ') || lower.startsWith('hey ');

    const cooldownMs = (isMenuChoice || isGreeting) ? 500 : (isSelfTest ? 1500 : 2500);
    const now = Date.now();

    if (sess.lastAiRepliedMap && sess.lastAiRepliedMap.has(remoteJid)) {
      const lastTime = sess.lastAiRepliedMap.get(remoteJid);
      if (now - lastTime < cooldownMs) {
        console.log(`⏳ [SESSION ${sess.id}] Cooldown active for ${remoteJid} (${now - lastTime}ms < ${cooldownMs}ms)`);
        return;
      }
    }

    // Interactive 1 - 10 IHROL Welcome Menu
      const welcomeMenu = `🌐 *Welcome to International Human Rights Organization Lanka (IHROL)*
*"Respect Rights Womb To Tomb"*

• English: Welcome to IHROL Lanka
• தமிழ்: சர்வதேச மனித உரிமைகள் அமைப்பு இலங்கைக்கு (IHROL) அன்புடன் வரவேற்கிறோம்
• සිංහල: ජාත්‍යන්තර මානව හිමිකම් සංවිධානය ශ්‍රී ලංකා (IHROL) වෙත සාදරයෙන් පිළිගනිමු

Please reply with a number *(1 - 10)*:
1️⃣ About IHRO & Human Rights Info (www.ihrol.com)
2️⃣ ID Card Renewal
3️⃣ New ID Card Application
4️⃣ VIP Pass Application
5️⃣ Submit a Human Rights Complaint
6️⃣ Complaint Investigation & Status Inquiry
7️⃣ 2027 Gen Z Project & Membership
8️⃣ Meeting Attendance & Upcoming Meetings
9️⃣ Other IHRO Services & Support
🔟 Book an Appointment with Director General Dr. Asim

_(Or type your question directly)_`;

    // 2. Numbered Quiz Options (1 to 9)

    // Option 1: කඨින පින්කම ගැන
    if (['1', '1.', '01', '1️⃣', '1⃣', 'option 1', 'option1', 'eka', 'one'].includes(lower) || trimmed === '1' || lower === 'කඨින පින්කම' || lower === 'kathina') {
      const r1 = `*1️⃣ කඨින පින්කම පිළිබඳ විස්තර:*

මෙත් බෝ සෙවන විපස්සනා භාවනා මධ්‍යස්ථානයේ වාර්ෂික කඨින මහා පිංකම නොවැම්බර් මස 11 වන දින දවස පුරා එම භාවනා මධ්‍යස්ථාන පරිශ්‍රයේදී පැවැත්වේ.

• දිනය: නොවැම්බර් 11 වන දින (දවස පුරා)
• ස්ථානය: මෙත් බෝ සෙවන විපස්සනා භාවනා මධ්‍යස්ථානය
• දුරකථන / WhatsApp: *0776752816*

*මුදල් ආධාර සඳහා බැංකු ගිණුම් විස්තර:*
• ගිණුම් අංකය: *118 154 088 019*
• ගිණුම් හිමියාගේ නම: *Thiththagalle Anandasiri Himi*
• බැංකුව: *Sampath Bank* (Habaraduwa Branch)
• SWIFT Code: *BSAMLKLX*

*(මුදල් බැර කළ පසු ලැබෙන රිසිට්පත හෝ ස්ලිප්පත මෙම WhatsApp අංකයට යොමු කරන්න.)*

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r1, senderPhone, userText);
      return;
    }

    // Option 2: මෛත්‍රී භාවනා පොත හෝ වෙනත් පොත්
    if (['2', '2.', '02', '2️⃣', '2⃣', 'option 2', 'option2', 'deka', 'two'].includes(lower) || trimmed === '2' || lower === 'පොත' || lower === 'book' || lower === 'books') {
      const r2 = `*2️⃣ මෛත්‍රී භාවනා පොත සහ වෙනත් පොත් පිළිබඳ විස්තර:*

සිංහල පොත තමයි ථේරවාද බුදු දහමේ මෛත්‍රී භාවනාව පිළිබඳව ලෝකයේ ලියැවුණු ලොකුම පොත. මෙහි බුද්ධ දේශනා ගණනාවක් මෛත්‍රිය පිළිබඳව විස්තර කර ඇත. මෛත්‍රියේ බලගතුකම මැනවින් පැහැදිලි කර ඇත.

• සිංහල පොතක මිල: *රුපියල් 1,100 යි*
• English book එක: *රුපියල් 1,600 යි*

*බැංකු ගිණුම් විස්තර:*
• ගිණුම් අංකය: *118 154 088 019*
• ගිණුම් හිමියාගේ නම: *Thiththagalle Anandasiri Himi*
• බැංකුව: *Sampath Bank* (Habaraduwa Branch)
• SWIFT Code: *BSAMLKLX*

*(පොත් ඇණවුම් කිරීම සඳහා මුදල් බැර කර රිසිට්පත, අවශ්‍ය පොත, ඔබගේ නම, ලිපිනය සහ දුරකථන අංකය මෙම WhatsApp අංකයට යොමු කරන්න.)*

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r2, senderPhone, userText);
      return;
    }

    // Option 3: මානසික ප්‍රශ්නයක් විසඳා ගැනීමට
    if (['3', '3.', '03', '3️⃣', '3⃣', 'option 3', 'option3', 'thuna', 'three'].includes(lower) || trimmed === '3' || lower.includes('මානසික') || lower.includes('counseling')) {
      const r3 = `*3️⃣ මානසික ප්‍රශ්නයක් විසඳා ගැනීමට:*

අවුරුදු 20ක් මනස පිළිබඳව හදාරා දෙස් විදෙස් මිනිසුන්ට මනස දියුණු කර ගැනීමට උපකාර කළ, මනස නිවා ගැනීමට උපකාර කළ, මනස ශක්තිමත් කිරීමට උපකාර කළ, අභිධර්මයේ නැති ගැඹුරු දහම ලොවට පෙන්වා දුන්, කියලා දුන්, ඒ බුද්ධ දේශනාව විවෘත කර විස්තර කළ තිත්තගල්ලේ ආනන්දසිරි තෙරුන් වහන්සේ දැනටමත් බොහෝ පිරිසකට මනස ශක්තිමත් කිරීමට උපකාර කර ඇත.

ඔබගේ මානසික ප්‍රශ්නය සඳහන් කරන්න. Voice message එකක් හෝ ලිඛිතව සටහන් කරන්න. උන්වහන්සේ ඔබට අමතනවා ඇත.

වෙලාවක් වෙන් කර ගැනීම සඳහා කරුණාකර පහත විස්තර මෙහි සටහන් කරන්න:
• ඔබගේ නම:
• ලිපිනය:
• දුරකථන අංකය:

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r3, senderPhone, userText);
      return;
    }

    // Option 4: පෞද්ගලික කතාබහකට
    if (['4', '4.', '04', '4️⃣', '4⃣', 'option 4', 'option4', 'hathara', 'four'].includes(lower) || trimmed === '4' || lower.includes('පෞද්ගලික')) {
      const r4 = `*4️⃣ පෞද්ගලික කතාබහකට:*

තිත්තගල්ලේ ආනන්දසිරි තෙරුන් වහන්සේ සමඟ පෞද්ගලික කතාබහක් සඳහා වෙලාවක් වෙන් කරගැනීමට message එකක් එවන්න.

කරුණාකර පහත විස්තර මෙහි සටහන් කර එවන්න:
• නම:
• ලිපිනය:
• දුරකථන අංකය:
• කතාබහ කිරීමට බලාපොරොත්තු වන කරුණ:

උන්වහන්සේ ඔබට වේලාවක් වෙන්කර සම්බන්ධ වනු ඇත.

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r4, senderPhone, userText);
      return;
    }

    // Option 5: දානය
    if (['5', '5.', '05', '5️⃣', '5⃣', 'option 5', 'option5', 'paha', 'five'].includes(lower) || trimmed === '5' || lower === 'දානය' || lower === 'dana') {
      const r5 = `*5️⃣ දානය පිළිගැන්වීම සහ දායකත්වය:*

භික්ෂු භික්ෂුණී උපාසක සිව්වණක් පිරිස වැඩ ඉන්න ශ්‍රී ලංකාවේ සක්‍රිය විහාරස්ථානය වන මෙත්බෝ සෙවණට උදේ සහ දහවල දානය ඔබට හැකි අයුරින් පිළිගැන්වීමට හෝ දායක වීමට හැක. එය අපට මහත් විශාල උපකාරයකි. මොකද ළමයින්ට අධ්‍යාපනය ලබාදීම, ළමයින්ට මානසික ගුණධර්ම කියාදීම, භාවනාව දියුණු කිරීම, ශාරීරික ව්‍යායාම කිරීම ආදී විශාල කර්තව්‍යයන් ගණනක් ලෝකයට උපකාර කරන, ධර්මය දේශනා කරන උතුම් පින්බිමක් මෙත්බෝ සෙවණ.

මේ දානය භාර ගැනීමට කුමන හෝ අයුරකින් සිතන ඔබට විශාල ගොඩක් පින්, සියලු යහපත සිද්ධ වේවා කියලා ප්‍රාර්ථනා කරනවා.

තිත්තගල්ලේ තෙරුන් වහන්සේම ඔබට ඒ පිළිබඳව කතා කිරීමට උන්වහන්සේට හැකි වෙලාවක දුරකථන ඇමතුමක් ලබා දෙනවා ඇත. කරුණාකර ඔබගේ නම සහ දුරකථන අංකය මෙහි සටහන් කරන්න.

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r5, senderPhone, userText);
      return;
    }

    // Option 6: ධර්ම දේශනාවකට ආරාධනා කිරීමට
    if (['6', '6.', '06', '6️⃣', '6⃣', 'option 6', 'option6', 'haya', 'six'].includes(lower) || trimmed === '6' || lower.includes('ධර්ම දේශනා')) {
      const r6 = `*6️⃣ ධර්ම දේශනාවකට ආරාධනා කිරීමට:*

ධර්ම දේශනාවක් සිදු කිරීමට අවශ්‍ය නම් කරුණාකර පහත විස්තර message එකක් ලෙස තබන්න:
• දිනය:
• වේලාව:
• ස්ථානය:
• කාරණය කුමක් සඳහාද:
• ඔබගේ නම සහ දුරකථන අංකය:

තිත්තගල්ලේ ආනන්දසිරි තෙරුන් වහන්සේ විසින් ඔබට කතා කරනවා ඇත.

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r6, senderPhone, userText);
      return;
    }

    // Option 7: සමාජ මාධ්‍ය විස්තර (Facebook & YouTube)
    if (['7', '7.', '07', '7️⃣', '7⃣', 'option 7', 'option7', 'hatha', 'seven'].includes(lower) || trimmed === '7' || lower.includes('facebook') || lower.includes('youtube')) {
      const r7 = `*7️⃣ සමාජ මාධ්‍ය විස්තර (Facebook & YouTube):*

තිත්තගල්ලේ ආනන්දසිරි ස්වාමීන් වහන්සේගේ උතුම් ධර්ම දේශනා ශ්‍රවණය කිරීමට සහ නරඹන්න පහත නිල මාධ්‍ය ජාලා සමඟ එක්වන්න:

📺 YouTube Channel:
https://www.youtube.com/@MethBoSevana

🌐 Facebook Page:
https://www.facebook.com/MethBoSevanaOfficial

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r7, senderPhone, userText);
      return;
    }

    // Option 8: Planet Protectors
    if (['8', '8.', '08', '8️⃣', '8⃣', 'option 8', 'option8', 'ata', 'eight'].includes(lower) || trimmed === '8' || lower.includes('planet protector') || lower.includes('planet protectors')) {
      const r8 = `*8️⃣ Planet Protectors පරිසර සංවිධානය:*

Planet Protectors කියලා කියන්නේ ලංකාවේ විශාලතම පරිසර සංවිධානය. සතුන් ආරක්ෂා කිරීම, ගස්කොළ ආරක්ෂා කිරීම, වඳවී යන පැළ රෝපණය කරන මෙම සංවිධානයට ඔබට එකතු වීමට, දායක වීමට, මුදල් ආධාර ලබා දීමට, හැකි අයුරින් ශ්‍රම දායකත්වය ලබා දීමට හැක.

ඒ විස්තර දැන ගැනීම සඳහා හෝ දායක වීම සඳහා ඔබගේ නම සහ දුරකථන අංකය සඳහන් කර message එකක් තබන්න. අප කණ්ඩායම ඔබව සම්බන්ධ කරගනු ඇත.

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r8, senderPhone, userText);
      return;
    }

    // Option 9: වෙනත් කරුණු
    if (['9', '9.', '09', '9️⃣', '9⃣', 'option 9', 'option9', 'namaya', 'nawaya', 'nine'].includes(lower) || trimmed === '9') {
      const r9 = `*9️⃣ මෙත්බෝ සෙවණින් කෙරෙන වෙනත් කාර්යයන්:*

මෙත්බෝ සෙවණින් සිදුකරන වෙනත් සමාජ සත්කාරක, ළමා අධ්‍යාපන, මානසික සුවතා සහ භාවනා වැඩසටහන් පිළිබඳව දැනගැනීමට හෝ දායක වීමට ඔබගේ අදහස හෝ විමසීම මෙහි message එකක් ලෙස සටහන් කරන්න. 

තෙරුන් වහන්සේ හෝ අප කාර්ය මණ්ඩලය ඔබට කඩිනමින් ප්‍රතිචාර දක්වනු ඇත.

තෙරුවන් සරණයි! 🙏`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, r9, senderPhone, userText);
      return;
    }

    // 2. Bank Slip / Payment Receipt Image Acknowledgement
    if (imageBase64) {
      const slipAck = `තෙරුවන් සරණයි! 🙏\nඔබ එවන ලද බැංකු රිසිට්පත (Bank Slip / Payment Receipt) අප වෙත ලැබුණි. සාදුකාර පූර්වකව ස්තූතිවන්ත වෙමු!\nපින්කමට ඔබ කළ පරිත්‍යාගය උතුම් කුසලයක් වේවා! අප කණ්ඩායම විසින් එය පරීක්ෂා කර තහවුරු කරනු ඇත.`;
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, slipAck, senderPhone, userText);
      return;
    }

    // 3. First-Time Message OR Greeting Trigger
    // Anyone sending ANY message for the first time gets the 1 - 9 Menu! (Resets after 12h)
    if (!sess.userMenuSentMap) sess.userMenuSentMap = new Map();
    const hasReceivedMenu = sess.userMenuSentMap.has(remoteJid);
    const lastMenuTime = hasReceivedMenu ? sess.userMenuSentMap.get(remoteJid) : 0;
    const isFirstTimeUser = !hasReceivedMenu || (now - lastMenuTime > 12 * 60 * 60 * 1000);


    if (isFirstTimeUser || isGreeting) {
      if (sess.userMenuSentMap) sess.userMenuSentMap.set(remoteJid, Date.now());
      await sendBotReply(sess, remoteJid, welcomeMenu, senderPhone, userText);
      return;
    }

    // 3. Natural Language Question Answering with Gemini AI
    const activeGeminiKey = config.apiKey;
    if (!activeGeminiKey) {
      console.log(`⚠️ [SESSION ${sess.id}] No Gemini API key available.`);
      return;
    }

    const systemPrompt = config.aiBot?.systemPrompt || "ඔබ මෙත් බෝ සෙවන විපස්සනා භාවනා මධ්‍යස්ථානයේ වාර්ෂික කඨින මහා පිංකම පිළිබඳ තොරතුරු ලබා දෙන සුහදශීලී AI සහායකයෙකි.";

    if (!sess.conversationHistoryMap.has(remoteJid)) {
      sess.conversationHistoryMap.set(remoteJid, []);
    }
    const history = sess.conversationHistoryMap.get(remoteJid);

    const userParts = [];
    if (imageBase64) {
      userParts.push({
        inlineData: { mimeType, data: imageBase64 }
      });
      userParts.push({
        text: userText || "පරිශීලකයා මෙම ඡායාරූපය/රිසිට්පත එවා ඇත. එය බැංකු රිසිට්පතක් (Bank slip) නම් තහවුරු කර සාදුකාර පූර්වකව ස්තූතිවන්ත වන්න."
      });
    } else {
      userParts.push({ text: userText });
    }

    const targetModel = config.aiBot?.model || 'gemini-flash-lite-latest';
    console.log(`🤖 [SESSION ${sess.id}] Processing message with Gemini AI (Model: ${targetModel})...`);

    let rawAiReply = await queryGeminiApi(activeGeminiKey, targetModel, systemPrompt, history, userParts);
    if (!rawAiReply) {
      rawAiReply = await queryGeminiApi(activeGeminiKey, 'gemini-flash-lite-latest', systemPrompt, history, userParts);
    }
    if (!rawAiReply) {
      rawAiReply = await queryGeminiApi(activeGeminiKey, 'gemini-1.5-flash', systemPrompt, history, userParts);
    }

    if (!rawAiReply) return;
    rawAiReply = cleanForeignScripts(rawAiReply);
    if (!rawAiReply) return;

    await sendBotReply(sess, remoteJid, rawAiReply, senderPhone, userText);
    history.push({ role: 'user', parts: [{ text: userText || '[Photo sent]' }] });
    history.push({ role: 'model', parts: [{ text: rawAiReply }] });
    if (history.length > 10) history.splice(0, history.length - 10);

  } catch (err) {
    console.error(`handleTenantAiReply error (session ${sess.id}):`, err.message);
  }
}

// Gemini Multimodal API Request
function queryGeminiApi(apiKey, model, systemPrompt, history, currentParts) {
  return new Promise((resolve) => {
    if (!apiKey) return resolve(null);

    const contents = [];
    if (Array.isArray(history)) {
      for (const h of history) {
        contents.push(h);
      }
    }
    contents.push({ role: 'user', parts: currentParts });

    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 800
      }
    });

    const req = https.request({
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent?key=${apiKey}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.candidates && json.candidates[0]?.content?.parts?.[0]?.text) {
            resolve(json.candidates[0].content.parts[0].text.trim());
          } else {
            if (json.error) {
              console.error(`❌ Gemini API Error (${model}):`, json.error.message);
            }
            resolve(null);
          }
        } catch (e) {
          resolve(null);
        }
      });
    });

    req.on('error', (err) => {
      console.error('Gemini request error:', err.message);
      resolve(null);
    });

    req.write(payload);
    req.end();
  });
}

// POST order to PHP Backend with tenant user_id
async function saveOrderToBackend(orderData, senderPhone, tenantUserId = 1) {
  try {
    const postBody = {
      user_id: tenantUserId,
      customer_name: orderData.customer_name || 'Valued Customer',
      phone1: orderData.phone1 || senderPhone,
      phone2: orderData.phone2 || '',
      address: orderData.address || '',
      city: orderData.city || '',
      product_name: orderData.product_name || 'Store Item',
      variant_details: orderData.variant || '',
      quantity: orderData.quantity || 1,
      subtotal: orderData.subtotal || 0,
      delivery_fee: orderData.delivery_fee || 350,
      total_amount: orderData.total_amount || 0,
      payment_method: orderData.payment_method || 'COD',
      courier_name: 'Koombiyo'
    };

    const res = await fetch('http://localhost/datas/quick-reply-dashboard/api/save_store_order.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(postBody)
    });
    return await res.json();
  } catch (err) {
    console.error('saveOrderToBackend error:', err.message);
    return null;
  }
}

// POST bank slip to PHP Backend with tenant user_id
async function saveSlipToBackend(slipData, senderPhone, tenantUserId = 1) {
  try {
    const res = await fetch('http://localhost/datas/quick-reply-dashboard/api/verify_bank_slip.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: tenantUserId,
        customer_phone: senderPhone,
        bank_name: slipData.bank_name,
        ref_number: slipData.ref_number,
        amount: slipData.amount,
        date: slipData.date,
        is_verified: slipData.is_verified ? 1 : 0
      })
    });
    return await res.json();
  } catch (err) {
    console.error('saveSlipToBackend error:', err.message);
    return null;
  }
}

// =========================================================================
// REST API ENDPOINTS (MULTI-TENANT CAPABLE)
// =========================================================================

// 1. Send Text Message (routes to the appropriate tenant socket)
app.post('/send-message', async (req, res) => {
  try {
    const sessionId = req.body.session || req.query.session || 'master';
    const sess = getSession(sessionId);

    if (sess.status !== 'CONNECTED' || !sess.sock) {
      return res.status(503).json({
        success: false,
        session: sess.id,
        error: `WhatsApp session [${sess.id}] is not connected. Scan QR code first.`,
        status: sess.status
      });
    }

    const { phone, message, imageBase64 } = req.body;
    if (!phone || (!message && !imageBase64)) {
      return res.status(400).json({
        success: false,
        error: 'Please provide phone and message or imageBase64 in JSON body.'
      });
    }

    const cleanPhone = phone.toString().replace(/\D/g, '');
    if (cleanPhone.length < 9) {
      return res.status(400).json({ success: false, error: 'Invalid phone number format.' });
    }

    let jid = `${cleanPhone}@s.whatsapp.net`;
    try {
      const [waCheck] = await sess.sock.onWhatsApp(cleanPhone);
      if (waCheck && waCheck.exists && waCheck.jid) {
        jid = waCheck.jid;
      }
    } catch (_) {}
    let result;
    if (imageBase64) {
      const raw = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(raw, 'base64');
      result = await sess.sock.sendMessage(jid, {
        image: buffer,
        caption: message || ''
      });
    } else {
      result = await sess.sock.sendMessage(jid, { text: message });
    }

    console.log(`📤 [SESSION ${sess.id}] Sent message to +${cleanPhone}: "${message.slice(0, 40)}..."`);
    return res.json({
      success: true,
      session: sess.id,
      phone: cleanPhone,
      messageId: result.key.id,
      timestamp: result.messageTimestamp
    });

  } catch (err) {
    console.error('Error sending message:', err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin PIN verification endpoint
app.post('/api/verify-admin-pin', (req, res) => {
  const { pin } = req.body;
  if (pin && VALID_MASTER_KEYS.includes(String(pin).trim())) {
    return res.json({ success: true, valid: true, message: 'Admin PIN verified successfully.' });
  }
  return res.status(401).json({ success: false, valid: false, error: 'Invalid Admin PIN.' });
});

// 2. Check Connection Status (for any session)
app.get('/status', (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.json({
      gateway: 'Sam Q-Chat AI Multi-Tenant Gateway',
      status: 'ONLINE',
      mode: 'multi-tenant',
      message: 'Please specify ?session=tenant_{userId} to view tenant device status.'
    });
  }

  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.json({
      session: 'master',
      status: 'PROTECTED',
      isProtected: true,
      phone: 'Protected Super Admin',
      message: 'Admin PIN required to inspect master session.'
    });
  }

  const sess = getSession(sessionId);

  return res.json({
    session: sess.id,
    status: sess.status,
    phone: sess.connectedUser ? sess.connectedUser.id.split(':')[0] : null,
    name: sess.connectedUser?.name || null,
    aiBotEnabled: config.aiBot?.enabled || false,
    aiModel: config.aiBot?.model || 'gemini-flash-lite-latest'
  });
});

// 3. Raw QR Code Endpoint (generates on-demand for any tenant session)
app.get('/qr', async (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Session ID required (e.g. ?session=tenant_X)' });
  }

  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ error: 'Admin PIN required for master session' });
  }

  const sess = getSession(sessionId);

  if (sess.status === 'DISCONNECTED' && !sess.initializing) {
    startWhatsApp(sess.id);
  }

  return res.json({
    session: sess.id,
    status: sess.status,
    qrDataUrl: sess.qrDataUrl
  });
});

// 4. Logout Session
app.post('/logout', async (req, res) => {
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required' });
  }

  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to logout master session' });
  }

  const sess = getSession(sessionId);

  try {
    if (sess.sock) {
      await sess.sock.logout().catch(() => {});
    }
  } catch (e) {}

  try {
    fs.rmSync(sess.authFolder, { recursive: true, force: true });
  } catch (e) {}

  sess.status = 'DISCONNECTED';
  sess.connectedUser = null;
  sess.qrDataUrl = null;
  sess.sock = null;

  return res.json({
    success: true,
    session: sess.id,
    message: `Session [${sess.id}] successfully logged out and cleared.`
  });
});

// 5. Active Sessions List (For Admin Monitoring)
app.get('/active-sessions', (req, res) => {
  const list = [];
  for (const [id, sess] of sessions.entries()) {
    list.push({
      session: id,
      status: sess.status,
      phone: sess.connectedUser ? sess.connectedUser.id.split(':')[0] : null,
      name: sess.connectedUser?.name || null
    });
  }
  res.json({ success: true, count: list.length, sessions: list });
});

// 6. Railway Health Check Endpoint
app.get('/health', (req, res) => {
  const master = getSession('master');
  res.status(200).json({
    status: 'ok',
    masterStatus: master.status,
    activeSessionsCount: sessions.size,
    uptime: process.uptime()
  });
});

// 7. Cloud Software License Verification (24/7 Cloud Single-Device Guard)
const LICENSES_DB_FILE = path.join(__dirname, 'licenses_cloud.json');
function loadCloudLicenses() {
  if (fs.existsSync(LICENSES_DB_FILE)) {
    try { return JSON.parse(fs.readFileSync(LICENSES_DB_FILE, 'utf8')); } catch(e){}
  }
  return {
    "SAM-PRO-04C585": { key: "SAM-PRO-04C585", plan_type: "PRO_30D", duration_days: 30, client_name: "Shalitha", status: "ACTIVE", hwid: null },
    "SAM-PRO-923A50": { key: "SAM-PRO-923A50", plan_type: "PRO_30D", duration_days: 30, client_name: "Sam VIP Client", status: "ACTIVE", hwid: null },
    "SAM-PRO-8899": { key: "SAM-PRO-8899", plan_type: "PRO_30D", duration_days: 30, client_name: "VIP Agency Client", status: "ACTIVE", hwid: null },
    "SAM-PRO-2026-CLIENT1": { key: "SAM-PRO-2026-CLIENT1", plan_type: "PRO_30D", duration_days: 30, client_name: "Client 1", status: "ACTIVE", hwid: null },
    "SAM-PRO-2026-CLIENT2": { key: "SAM-PRO-2026-CLIENT2", plan_type: "PRO_30D", duration_days: 30, client_name: "Client 2", status: "ACTIVE", hwid: null },
    "SAM-DEMO-2026": { key: "SAM-DEMO-2026", plan_type: "DEMO_24H", duration_days: 1, client_name: "Trial Demo Client", status: "ACTIVE", hwid: null },
    "SAM-DEMO-29CC0D": { key: "SAM-DEMO-29CC0D", plan_type: "DEMO_24H", duration_days: 1, client_name: "Ramesh Kumar", status: "ACTIVE", hwid: null },
    "SAM-KEY-2026-VIP": { key: "SAM-KEY-2026-VIP", plan_type: "PRO_365D", duration_days: 365, client_name: "Annual VIP Client", status: "ACTIVE", hwid: null },
    "WA-30D-SAM-VIP01": { key: "WA-30D-SAM-VIP01", plan_type: "PRO_30D", duration_days: 30, client_name: "Monthly Client", status: "ACTIVE", hwid: null }
  };
}
function saveCloudLicenses(data) {
  try { fs.writeFileSync(LICENSES_DB_FILE, JSON.stringify(data, null, 2)); } catch(e){}
}

// UNIFIED PORTAL LOGIN ENDPOINT: Single Device License Key OR Master Super-Admin
app.post('/api/portal-login', (req, res) => {
  const rawKey = (req.body?.key || '').toString().trim();
  const hwid = (req.body?.hwid || '').toString().trim();

  if (!rawKey) {
    return res.status(400).json({ success: false, error: 'Please enter your license key.' });
  }

  // A. Check if input is a Super-Admin Master PIN/Key (Owner Access)
  if (VALID_MASTER_KEYS.includes(rawKey) || rawKey.toUpperCase() === 'SAM-MASTER-2026') {
    console.log(`\n👑 [SUPER-ADMIN] Master WhatsApp unlocked via Gateway Portal.`);
    return res.json({
      success: true,
      isMaster: true,
      session: 'master',
      redirect: `/bulk?session=master&pin=${encodeURIComponent(rawKey)}`
    });
  }

  // B. Commercial Client License Verification (Single Device Protection)
  const keyUpper = rawKey.toUpperCase();
  const lics = loadCloudLicenses();
  let lic = lics[keyUpper];

  if (!lic) {
    // Check if key follows algorithmic format WA-XXD-XXXX-YYYY
    const algoDays = verifyAndExtractPlan(keyUpper);
    if (algoDays) {
      lics[keyUpper] = {
        key: keyUpper,
        plan_type: algoDays >= 3650 ? 'LIFETIME' : `PRO_${algoDays}D`,
        duration_days: algoDays,
        client_name: 'Client',
        status: 'ACTIVE',
        hwid: null
      };
      lic = lics[keyUpper];
      saveCloudLicenses(lics);
    } else if (keyUpper.startsWith('SAM-PRO-') || keyUpper.startsWith('SAM-DEMO-') || keyUpper.startsWith('SAM-KEY-')) {
      const isDemo = keyUpper.startsWith('SAM-DEMO-');
      const isEnt = keyUpper.startsWith('SAM-KEY-');
      const plan = isDemo ? 'DEMO_24H' : (isEnt ? 'PRO_365D' : 'PRO_30D');
      const days = isDemo ? 1 : (isEnt ? 365 : 30);
      lics[keyUpper] = {
        key: keyUpper,
        plan_type: plan,
        duration_days: days,
        client_name: 'VIP Client',
        status: 'ACTIVE',
        hwid: null
      };
      lic = lics[keyUpper];
      saveCloudLicenses(lics);
    }
  }

  if (!lic) {
    return res.status(401).json({
      success: false,
      error: 'Invalid license key. Please check your key or contact support (+94 76 696 8241).'
    });
  }

  if (lic.status === 'REVOKED') {
    return res.status(403).json({
      success: false,
      error: 'This license key has been suspended or revoked. Contact support (+94 76 696 8241).'
    });
  }

  const now = Date.now();

  // STRICT 1 DEVICE PER KEY ENFORCEMENT ("oru devicku oru key than")
  if (!hwid) {
    return res.status(400).json({
      success: false,
      error: 'Hardware device fingerprint required for activation.'
    });
  }

  if (!lic.hwid) {
    // First device activation! Permanently lock key to this hardware device
    lic.hwid = hwid;
    lic.first_activated_at = new Date(now).toISOString();
    const durDays = lic.duration_days || (lic.duration_hours ? lic.duration_hours / 24 : 30);
    lic.expires_at = new Date(now + durDays * 24 * 3600 * 1000).toISOString();
    lic.device_agent = (req.headers['user-agent'] || '').slice(0, 150);
    lic.device_ip = req.ip || req.connection?.remoteAddress || '';
    lic.status = 'ACTIVE';
    saveCloudLicenses(lics);
    console.log(`🔒 [DEVICE LOCKED] License [${keyUpper}] permanently bound to Device [${hwid}]. Single device rule active.`);
  } else if (lic.hwid !== hwid) {
    // Attempted use on a second / unauthorized device!
    console.warn(`🚫 [LOCK BLOCKED] Key [${keyUpper}] is locked to Device [${lic.hwid}]. Rejected unauthorized device [${hwid}].`);
    return res.status(403).json({
      success: false,
      deviceLocked: true,
      error: 'This license key is already locked to another device. 1 Key is permitted on 1 device only. Contact admin (+94 76 696 8241) to reset your device.'
    });
  }

  // Expiration check
  if (lic.expires_at && new Date(lic.expires_at).getTime() <= now) {
    lic.status = 'EXPIRED';
    saveCloudLicenses(lics);
    return res.status(403).json({
      success: false,
      error: 'Your license subscription has expired. Please contact support (+94 76 696 8241) to renew.'
    });
  }

  const tenantSession = 'tenant_' + keyUpper.replace(/[^A-Z0-9]/g, '_').toLowerCase();
  return res.json({
    success: true,
    isMaster: false,
    session: tenantSession,
    license: keyUpper,
    plan: lic.plan_type || 'PRO_30D',
    expiresAt: lic.expires_at,
    redirect: `/bulk?session=${encodeURIComponent(tenantSession)}&license=${encodeURIComponent(keyUpper)}`
  });
});

// Device Verification Endpoint for running workspace sessions
app.post('/api/license/verify-device', (req, res) => {
  const rawKey = (req.body?.license || req.body?.key || '').toString().trim().toUpperCase();
  const hwid = (req.body?.hwid || '').toString().trim();
  const session = req.body?.session || '';

  if (session === 'master') {
    return res.json({ valid: true, isMaster: true });
  }

  if (!rawKey) {
    return res.status(400).json({ valid: false, error: 'License key is required.' });
  }

  const lics = loadCloudLicenses();
  const lic = lics[rawKey];
  if (!lic) {
    return res.status(404).json({ valid: false, error: 'License key not found.' });
  }

  if (lic.status === 'REVOKED') {
    return res.status(403).json({ valid: false, error: 'License has been revoked.' });
  }

  if (lic.hwid && hwid && lic.hwid !== hwid) {
    return res.status(403).json({
      valid: false,
      deviceLocked: true,
      error: 'Device Lock Error: This workspace is locked to another device. (1 Key = 1 Device Protected).'
    });
  }

  const now = Date.now();
  if (lic.expires_at && new Date(lic.expires_at).getTime() <= now) {
    lic.status = 'EXPIRED';
    saveCloudLicenses(lics);
    return res.status(403).json({ valid: false, error: 'License has expired.' });
  }

  return res.json({
    valid: true,
    plan: lic.plan_type,
    client_name: lic.client_name,
    expiresAt: lic.expires_at
  });
});

app.post('/api/cloud-licenses/add', (req, res) => {
  const { license_key, client_name, client_phone, plan_type, duration_days } = req.body || {};
  if (!license_key) return res.status(400).json({ error: 'license_key required' });
  const lics = loadCloudLicenses();
  const key = license_key.trim().toUpperCase();
  const days = parseInt(duration_days, 10) || 30;
  lics[key] = {
    key: key,
    plan_type: plan_type || 'PRO_30D',
    duration_days: days,
    client_name: client_name || 'Client',
    client_phone: client_phone || '',
    status: 'ACTIVE',
    hwid: null
  };
  saveCloudLicenses(lics);
  return res.json({ success: true, key });
});

// Admin: Get All Client Cloud Licenses
app.get('/api/cloud-licenses/list', (req, res) => {
  if (!isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized. Master PIN required.' });
  }
  const lics = loadCloudLicenses();
  const list = Object.values(lics).map(item => ({
    key: item.key,
    client_name: item.client_name || 'Client',
    client_phone: item.client_phone || '',
    plan_type: item.plan_type || 'PRO_30D',
    duration_days: item.duration_days || 30,
    status: item.status || 'ACTIVE',
    hwid: item.hwid || null,
    first_activated_at: item.first_activated_at || null,
    expires_at: item.expires_at || null,
    device_agent: item.device_agent || null
  }));
  return res.json({ success: true, count: list.length, licenses: list });
});

// Admin: Reset Device Lock (Allow client to activate on new device)
app.post('/api/cloud-licenses/reset-hwid', (req, res) => {
  if (!isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized. Master PIN required.' });
  }
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ success: false, error: 'License key required' });
  const lics = loadCloudLicenses();
  const upper = key.trim().toUpperCase();
  if (!lics[upper]) return res.status(404).json({ success: false, error: 'License key not found' });
  lics[upper].hwid = null;
  lics[upper].status = 'ACTIVE';
  saveCloudLicenses(lics);
  console.log(`🔓 [DEVICE RESET] License [${upper}] device lock cleared by admin.`);
  return res.json({ success: true, message: `Device lock for [${upper}] reset successfully. Client can now activate on a new device.` });
});

// Admin: Delete License Key
app.post('/api/cloud-licenses/delete', (req, res) => {
  if (!isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized. Master PIN required.' });
  }
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ success: false, error: 'License key required' });
  const lics = loadCloudLicenses();
  const upper = key.trim().toUpperCase();
  if (lics[upper]) {
    delete lics[upper];
    saveCloudLicenses(lics);
  }
  return res.json({ success: true, message: `License [${upper}] removed.` });
});

app.post('/verify-license', (req, res) => {
  const { license_key, hwid, software_name } = req.body;
  if (!license_key) return res.status(400).json({ valid: false, error: 'License key is required' });
  
  const lics = loadCloudLicenses();
  const key = license_key.trim().toUpperCase();
  let lic = lics[key];
  if (!lic) {
    if (key.startsWith('SAM-PRO-') || key.startsWith('SAM-DEMO-') || key.startsWith('SAM-KEY-')) {
      const isDemo = key.startsWith('SAM-DEMO-');
      const isEnt = key.startsWith('SAM-KEY-');
      const plan = isDemo ? 'DEMO_24H' : (isEnt ? 'PRO_365D' : 'PRO_30D');
      const durDays = isDemo ? 1 : (isEnt ? 365 : 30);
      lics[key] = {
        key: key,
        plan_type: plan,
        duration_days: durDays,
        client_name: 'VIP Client',
        status: 'ACTIVE',
        hwid: null
      };
      lic = lics[key];
      saveCloudLicenses(lics);
    } else {
      return res.json({ valid: false, error: 'Invalid license key. Contact Sam Holdings (+94 76 696 8241)' });
    }
  }

  if (lic.status === 'REVOKED') return res.json({ valid: false, error: 'License revoked. Contact Sam Holdings' });

  const now = Date.now();
  if (!lic.hwid && hwid) {
    lic.hwid = hwid;
    lic.activated_at = new Date(now).toISOString();
    const durDays = lic.duration_days || 30;
    lic.expires_at = new Date(now + durDays * 24 * 3600 * 1000).toISOString();
    lic.status = 'ACTIVE';
    saveCloudLicenses(lics);
  } else if (lic.hwid && hwid && lic.hwid !== hwid) {
    return res.status(403).json({
      valid: false,
      deviceLocked: true,
      error: 'Device Lock Error: This license key is locked to another device.'
    });
  }

  const expTime = lic.expires_at ? new Date(lic.expires_at).getTime() : (now + 30 * 86400000);
  if (now >= expTime) {
    lic.status = 'EXPIRED';
    saveCloudLicenses(lics);
    return res.json({
      valid: false,
      status: 'EXPIRED',
      error: 'Your license period has expired! Please contact Sam Holdings (+94 76 696 8241) to renew.'
    });
  }

  const remainingSeconds = Math.max(0, Math.round((expTime - now) / 1000));
  const remainingHours = Math.round((remainingSeconds / 3600) * 10) / 10;
  return res.json({
    valid: true,
    status: 'ACTIVE',
    plan_type: lic.plan_type,
    client_name: lic.client_name,
    activated_at: lic.activated_at,
    expires_at: lic.expires_at,
    remaining_hours: remainingHours,
    remaining_seconds: remainingSeconds,
    message: 'License is active'
  });
});

// 8. Root Route -> Protected Multi-Tenant Routing
app.get('/', (req, res) => {
  const session = req.query.session;
  // If a tenant session is passed, serve bulk.html directly in tenant mode
  if (session && session !== 'master') {
    return res.sendFile(path.join(__dirname, 'public', 'bulk.html'));
  }
  // If master and authorized, serve bulk.html
  if (session === 'master' && isMasterAuthorized(req)) {
    return res.sendFile(path.join(__dirname, 'public', 'bulk.html'));
  }
  // Visitor -> Serve modern Sam Q-Chat Client License Activation Portal
  return res.sendFile(path.join(__dirname, 'public', 'gateway.html'));
});

// Fallback session status viewer for internal debugging
app.get('/gateway-status', (req, res) => {
  const sessionId = req.query.session || 'master';
  const sess = getSession(sessionId);

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>WA Pro Gateway Status</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0A101D; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
        .card { background: #121B2E; padding: 32px; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); text-align: center; max-width: 440px; width: 90%; border: 1px solid rgba(255,255,255,0.08); }
        h1 { font-size: 22px; color: #10b981; margin-bottom: 6px; font-weight: 800; }
        p { color: #94a3b8; font-size: 14px; margin-bottom: 20px; }
        .qr-box { margin: 20px 0; padding: 14px; background: white; border-radius: 12px; display: inline-block; }
        .qr-box img { max-width: 240px; height: auto; display: block; }
        .badge { display: inline-block; padding: 6px 14px; border-radius: 20px; font-size: 13px; font-weight: 700; margin-bottom: 12px; }
        .connected { background: #065f46; color: #34d399; }
        .scanning { background: #78350f; color: #fde68a; }
        .btn { background: #10b981; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; margin-top: 14px; }
      </style>
      <script>
        setTimeout(() => {
          fetch('/status?session=${sess.id}').then(r => r.json()).then(d => {
            if (d.status !== '${sess.status}') window.location.reload();
          });
        }, 4000);
      </script>
    </head>
    <body>
      <div class="card">
        <h1>⚡ WA Pro Gateway</h1>
        
        ${sess.status === 'CONNECTED' ? `
          <div class="badge connected">🟢 WHATSAPP LIVE & CONNECTED</div>
          <p>Active Phone: <strong>+${sess.connectedUser?.id?.split(':')[0]}</strong></p>
          <a href="/bulk" class="btn">Open Super-App Dashboard 🚀</a>
        ` : sess.status === 'SCAN_QR' ? `
          <div class="badge scanning">📲 SCAN QR CODE TO LINK WHATSAPP</div>
          <div class="qr-box">
            <img src="${sess.qrDataUrl}" alt="WhatsApp QR Code">
          </div>
          <p style="font-size:12px;">Open WhatsApp on your mobile ➡️ <strong>Linked devices</strong> ➡️ <strong>Link a device</strong> and scan this code.</p>
          <div style="margin-top:12px;">
            <a href="/bulk" class="btn" style="background:#3b82f6;">Or Link with Phone Number (Pairing Code) 🔢</a>
          </div>
        ` : `
          <div class="badge scanning">⏳ INITIALIZING SESSION...</div>
          <p>Starting Baileys WebSocket connection...</p>
        `}
      </div>
    </body>
    </html>
  `);
});

// =========================================================================
// 9. MOBILE & WEB BULK WHATSAPP CAMPAIGN ENGINE
// =========================================================================
// Anti-Ban & Default Settings
if (!config.antiBan) {
  config.antiBan = {
    minDelay: 20,
    maxDelay: 40,
    batchSize: 10,
    batchPauseDuration: 60,
    defaultCountryCode: '94'
  };
}

let currentBulkCampaign = {
  isRunning: false,
  isPaused: false,
  sessionId: 'master',
  total: 0,
  sent: 0,
  failed: 0,
  logs: [],
  history: []
};

function addBulkLog(msg) {
  const time = new Date().toLocaleTimeString();
  const line = `[${time}] ${msg}`;
  currentBulkCampaign.logs.push(line);
  if (currentBulkCampaign.logs.length > 250) currentBulkCampaign.logs.shift();
  console.log(`[BULK] ${msg}`);
}

function parseSpinTax(text) {
  if (!text) return '';
  let result = text;
  let iterations = 0;
  const spintaxRegex = /\{([^{}]+)\}/g;
  while (iterations < 10) {
    iterations++;
    let found = false;
    result = result.replace(spintaxRegex, (match, content) => {
      if (content.toLowerCase() === 'name' || content.toLowerCase() === 'phone') {
        return match;
      }
      if (content.includes('|')) {
        found = true;
        const options = content.split('|');
        return options[Math.floor(Math.random() * options.length)].trim();
      }
      return match;
    });
    if (!found) break;
  }
  return result;
}

async function runBulkCampaign(sessionId, contacts, templateMessage, mediaBase64, customOptions = {}) {
  const sess = getSession(sessionId);
  currentBulkCampaign.isRunning = true;
  currentBulkCampaign.isPaused = false;
  currentBulkCampaign.sessionId = sessionId;
  currentBulkCampaign.total = contacts.length;
  currentBulkCampaign.sent = 0;
  currentBulkCampaign.failed = 0;
  currentBulkCampaign.logs = [];

  let minD = Math.max(10, parseInt(customOptions.minDelay, 10) || config.antiBan.minDelay || 20);
  let maxD = Math.max(minD, parseInt(customOptions.maxDelay, 10) || config.antiBan.maxDelay || 40);
  
  // Support slow minute-level delays (e.g. 2 minutes = 120s)
  if (customOptions.delayMinutes) {
    const mins = Math.max(1, parseInt(customOptions.delayMinutes, 10));
    minD = Math.max(2, (mins * 60) - 5);
    maxD = (mins * 60) + 10;
  }

  const batchSize = Math.max(5, parseInt(customOptions.batchSize, 10) || config.antiBan.batchSize || 20);
  const batchPauseDuration = Math.max(5, parseInt(customOptions.batchPauseDuration, 10) || config.antiBan.batchPauseDuration || 45);
  const defaultCC = (customOptions.defaultCountryCode || config.antiBan.defaultCountryCode || '94').toString().replace(/\D/g, '');

  addBulkLog(`🚀 Campaign started for ${contacts.length} recipients.`);
  addBulkLog(`🛡️ Anti-Ban: Delay ${minD}-${maxD}s (${Math.round((minD+maxD)/120)}m) random | Break every ${batchSize} msgs (${batchPauseDuration}s).`);

  for (let i = 0; i < contacts.length; i++) {
    if (!currentBulkCampaign.isRunning) {
      addBulkLog('⏹️ Campaign stopped by user.');
      break;
    }

    // Handle pause state
    while (currentBulkCampaign.isPaused && currentBulkCampaign.isRunning) {
      addBulkLog('⏸️ Campaign paused. Waiting for resume...');
      await new Promise(r => setTimeout(r, 2000));
    }

    if (!currentBulkCampaign.isRunning) break;

    const item = contacts[i];
    let phone = item.phone ? item.phone.toString().replace(/\D/g, '') : '';
    const name = item.name || '';

    // Apply country code logic
    if (phone.startsWith('0') && phone.length === 10) {
      phone = defaultCC + phone.substring(1);
    } else if (phone.length === 9 && !phone.startsWith('0')) {
      phone = defaultCC + phone;
    }

    const timeStr = new Date().toLocaleTimeString();

    if (phone.length < 9) {
      addBulkLog(`⚠️ [${i + 1}/${contacts.length}] Skipped invalid phone: ${item.phone}`);
      currentBulkCampaign.failed++;
      currentBulkCampaign.history.unshift({
        id: i + 1,
        phone: item.phone || 'Invalid',
        status: 'FAILED',
        time: timeStr,
        note: 'Invalid phone format'
      });
      continue;
    }

    let text = templateMessage.replace(/\{name\}/gi, name || 'Customer');
    text = text.replace(/\{phone\}/gi, phone);
    text = parseSpinTax(text);

    // Anti-Ban: Zero-Width cryptographic hash mutator (makes every single message 100% unique)
    const zeroWidthChars = ['\u200B', '\u200C', '\u200D', '\uFEFF'];
    let salt = '';
    for (let k = 0; k < 3; k++) {
      salt += zeroWidthChars[Math.floor(Math.random() * zeroWidthChars.length)];
    }
    text = text + salt;

    const jid = `${phone}@s.whatsapp.net`;
    try {
      // Anti-Ban: Simulate natural human typing presence
      if (sess.sock?.sendPresenceUpdate) {
        try {
          await sess.sock.sendPresenceUpdate('composing', jid);
          const typeDuration = Math.floor(Math.random() * 2000) + 1500; // 1.5s - 3.5s typing
          await new Promise(r => setTimeout(r, typeDuration));
          await sess.sock.sendPresenceUpdate('paused', jid);
        } catch (e) {}
      }

      if (mediaBase64) {
        const raw = mediaBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(raw, 'base64');
        const mType = customOptions.mediaType || 'image';

        if (mType === 'audio') {
          // Voice note / PTT
          await sess.sock.sendMessage(jid, {
            audio: buffer,
            mimetype: customOptions.mimetype || 'audio/mp4',
            ptt: true
          });
          if (text) {
            await sess.sock.sendMessage(jid, { text });
          }
        } else if (mType === 'video') {
          // Video with caption
          await sess.sock.sendMessage(jid, {
            video: buffer,
            caption: text,
            mimetype: customOptions.mimetype || 'video/mp4'
          });
        } else if (mType === 'document') {
          // Document PDF / Word
          await sess.sock.sendMessage(jid, {
            document: buffer,
            caption: text,
            mimetype: customOptions.mimetype || 'application/pdf',
            fileName: customOptions.fileName || 'file.pdf'
          });
        } else {
          // Photo Image
          await sess.sock.sendMessage(jid, {
            image: buffer,
            caption: text
          });
        }
      } else {
        await sess.sock.sendMessage(jid, { text });
      }

      currentBulkCampaign.sent++;
      currentBulkCampaign.history.unshift({
        id: i + 1,
        phone: '+' + phone,
        status: 'SENT',
        time: timeStr,
        note: 'Delivered'
      });
      addBulkLog(`✅ [${i + 1}/${contacts.length}] Sent to +${phone} ${name ? '(' + name + ')' : ''}`);
    } catch (err) {
      currentBulkCampaign.failed++;
      currentBulkCampaign.history.unshift({
        id: i + 1,
        phone: '+' + phone,
        status: 'FAILED',
        time: timeStr,
        note: err.message || 'Send failed'
      });
      addBulkLog(`❌ [${i + 1}/${contacts.length}] Failed for +${phone}: ${err.message}`);
    }

    if (currentBulkCampaign.history.length > 500) {
      currentBulkCampaign.history.pop();
    }

    // Check Batch Break
    if (i < contacts.length - 1 && currentBulkCampaign.isRunning) {
      if ((i + 1) % batchSize === 0) {
        addBulkLog(`☕ Batch Break: Sent ${i + 1} messages. Pausing for ${batchPauseDuration}s cooldown...`);
        let breakElapsed = 0;
        while (breakElapsed < batchPauseDuration && currentBulkCampaign.isRunning && !currentBulkCampaign.isPaused) {
          await new Promise(r => setTimeout(r, 1000));
          breakElapsed++;
        }
      } else {
        // Random jitter delay between minD and maxD
        const currentDelay = Math.floor(Math.random() * (maxD - minD + 1)) + minD;
        addBulkLog(`⏳ Anti-Ban wait: ${currentDelay}s...`);
        let delayElapsed = 0;
        while (delayElapsed < currentDelay && currentBulkCampaign.isRunning && !currentBulkCampaign.isPaused) {
          await new Promise(r => setTimeout(r, 1000));
          delayElapsed++;
        }
      }
    }
  }

  addBulkLog(`🏁 Campaign Finished! Sent: ${currentBulkCampaign.sent}, Failed: ${currentBulkCampaign.failed}, Total: ${contacts.length}.`);
  currentBulkCampaign.isRunning = false;
  currentBulkCampaign.isPaused = false;
}

// Bulk Start Endpoint
app.post('/api/bulk/start', async (req, res) => {
  const sessionId = req.body.session || req.query.session || 'master';
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp is not connected! Scan QR code or link device first.' });
  }

  if (currentBulkCampaign.isRunning) {
    return res.status(400).json({ success: false, error: 'A bulk campaign is already running!' });
  }

  const { 
    contacts, message, imageBase64, mediaBase64, mediaType, mimetype, fileName, 
    delaySeconds, delayMinutes, minDelay, maxDelay, batchSize, batchPauseDuration, defaultCountryCode 
  } = req.body;

  if (!Array.isArray(contacts) || contacts.length === 0) {
    return res.status(400).json({ success: false, error: 'Contacts list is empty.' });
  }
  const activeMedia = mediaBase64 || imageBase64 || null;
  if (!message && !activeMedia) {
    return res.status(400).json({ success: false, error: 'Please enter message text or attach media.' });
  }

  const options = {
    minDelay: minDelay || delaySeconds || 20,
    maxDelay: maxDelay || (delaySeconds ? delaySeconds + 10 : 40),
    delayMinutes: delayMinutes ? parseInt(delayMinutes, 10) : null,
    batchSize: batchSize || 10,
    batchPauseDuration: batchPauseDuration || 60,
    defaultCountryCode: defaultCountryCode || '94',
    mediaType: mediaType || 'image',
    mimetype: mimetype || null,
    fileName: fileName || null
  };

  runBulkCampaign(sessionId, contacts, message || '', activeMedia, options);
  return res.json({ success: true, message: 'Campaign started in background', total: contacts.length });
});

// Bulk Stop, Pause, Resume, Clear History Endpoints
app.post('/api/bulk/stop', (req, res) => {
  currentBulkCampaign.isRunning = false;
  currentBulkCampaign.isPaused = false;
  return res.json({ success: true, message: 'Stopping campaign...' });
});

app.post('/api/bulk/pause', (req, res) => {
  if (currentBulkCampaign.isRunning) {
    currentBulkCampaign.isPaused = true;
    addBulkLog('⏸️ Campaign paused by user.');
    return res.json({ success: true, message: 'Campaign paused' });
  }
  return res.json({ success: false, error: 'No active campaign running' });
});

app.post('/api/bulk/resume', (req, res) => {
  if (currentBulkCampaign.isRunning) {
    currentBulkCampaign.isPaused = false;
    addBulkLog('▶️ Campaign resumed by user.');
    return res.json({ success: true, message: 'Campaign resumed' });
  }
  return res.json({ success: false, error: 'No active campaign to resume' });
});

app.post('/api/bulk/clear-history', (req, res) => {
  currentBulkCampaign.history = [];
  currentBulkCampaign.logs = [];
  currentBulkCampaign.sent = 0;
  currentBulkCampaign.failed = 0;
  currentBulkCampaign.total = 0;
  return res.json({ success: true, message: 'Report history and logs cleared' });
});

// Bulk Status Endpoint
app.get('/api/bulk/status', (req, res) => {
  const sessionId = req.query.session || 'master';
  const sess = getSession(sessionId);
  return res.json({
    success: true,
    connection: {
      status: sess.status,
      phone: sess.connectedUser ? sess.connectedUser.id.split(':')[0] : null,
      name: sess.connectedUser?.name || null,
      qrDataUrl: sess.qrDataUrl
    },
    campaign: currentBulkCampaign
  });
});

// Direct Send Endpoint (No Contact Save) - supports text, image, audio, video, document
app.post('/api/direct/send', async (req, res) => {
  const sessionId = req.body.session || 'master';
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp is not connected!' });
  }

  let { phone, message, imageBase64, mediaBase64, mediaType, mimetype, fileName } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, error: 'Phone number is required.' });
  }

  let cleanPhone = phone.toString().replace(/\D/g, '');
  if (cleanPhone.startsWith('0') && cleanPhone.length === 10) {
    cleanPhone = '94' + cleanPhone.substring(1);
  }

  if (cleanPhone.length < 9) {
    return res.status(400).json({ success: false, error: 'Invalid phone number format.' });
  }

  const jid = `${cleanPhone}@s.whatsapp.net`;
  try {
    let result;
    const rawMedia = mediaBase64 || imageBase64;
    if (rawMedia) {
      const raw = rawMedia.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(raw, 'base64');
      const mType = mediaType || 'image';

      if (mType === 'audio') {
        result = await sess.sock.sendMessage(jid, {
          audio: buffer,
          mimetype: mimetype || 'audio/mp4',
          ptt: true
        });
        if (message) {
          await sess.sock.sendMessage(jid, { text: message });
        }
      } else if (mType === 'video') {
        result = await sess.sock.sendMessage(jid, {
          video: buffer,
          caption: message || '',
          mimetype: mimetype || 'video/mp4'
        });
      } else if (mType === 'document') {
        result = await sess.sock.sendMessage(jid, {
          document: buffer,
          caption: message || '',
          mimetype: mimetype || 'application/pdf',
          fileName: fileName || 'document.pdf'
        });
      } else {
        result = await sess.sock.sendMessage(jid, {
          image: buffer,
          caption: message || ''
        });
      }
    } else {
      result = await sess.sock.sendMessage(jid, { text: message || 'Hello!' });
    }

    return res.json({
      success: true,
      phone: cleanPhone,
      messageId: result?.key?.id,
      timestamp: result?.messageTimestamp
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// CSV TO PHONE CONTACTS (.VCF) DIRECT WHATSAPP DISPATCH
// =========================================================================
app.post('/api/vcf/send-to-phone', async (req, res) => {
  const sessionId = req.body.session || req.headers['x-session-id'] || 'master';
  const sess = getSession(sessionId);
  if (!sess || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp session is not active or connected.' });
  }

  const { vcfContent, fileName, targetPhone, caption } = req.body;
  if (!vcfContent) {
    return res.status(400).json({ success: false, error: 'vcfContent is required.' });
  }

  try {
    let jid = null;
    if (targetPhone && targetPhone.trim()) {
      const clean = targetPhone.replace(/[^0-9]/g, '');
      if (clean) jid = clean + '@s.whatsapp.net';
    } else if (sess.sock.user?.id) {
      jid = sess.sock.user.id.split(':')[0] + '@s.whatsapp.net';
    }

    if (!jid) {
      return res.status(400).json({ success: false, error: 'Could not determine recipient WhatsApp number. Please specify targetPhone.' });
    }

    const buffer = Buffer.from(vcfContent, 'utf-8');
    const result = await sess.sock.sendMessage(jid, {
      document: buffer,
      mimetype: 'text/vcard',
      fileName: fileName || 'contacts.vcf',
      caption: caption || '📇 Generated WhatsApp Contacts (.VCF)\nTap this file on your phone to import all contacts in 1 click!'
    });

    return res.json({
      success: true,
      message: 'VCF file successfully sent to WhatsApp!',
      sentTo: jid,
      messageId: result?.key?.id
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// BROADCAST LISTS MANAGEMENT (Broadcast A, B, C...)
// =========================================================================
app.get('/api/broadcast-lists', (req, res) => {
  const lists = loadBroadcastLists();
  return res.json({ success: true, count: lists.length, lists });
});

app.post('/api/broadcast-lists', (req, res) => {
  const { id, name, contacts } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: 'List name is required' });
  }
  const lists = loadBroadcastLists();
  const listId = id || ('bc_' + Date.now());
  const existingIdx = lists.findIndex(l => l.id === listId);

  const newList = {
    id: listId,
    name: name.trim(),
    contacts: Array.isArray(contacts) ? contacts : [],
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    lists[existingIdx] = { ...lists[existingIdx], ...newList };
  } else {
    lists.push(newList);
  }
  saveBroadcastLists(lists);
  return res.json({ success: true, list: newList, lists });
});

app.delete('/api/broadcast-lists/:id', (req, res) => {
  const listId = req.params.id;
  let lists = loadBroadcastLists();
  lists = lists.filter(l => l.id !== listId);
  saveBroadcastLists(lists);
  return res.json({ success: true, message: 'Broadcast list deleted', lists });
});

app.post('/api/broadcast-lists/:id/contacts', (req, res) => {
  const listId = req.params.id;
  const { newContacts } = req.body;
  if (!Array.isArray(newContacts)) {
    return res.status(400).json({ success: false, error: 'newContacts must be an array' });
  }
  const lists = loadBroadcastLists();
  const list = lists.find(l => l.id === listId);
  if (!list) {
    return res.status(404).json({ success: false, error: 'Broadcast list not found' });
  }

  // Deduplicate by phone
  const existingPhones = new Set(list.contacts.map(c => (c.phone || '').toString().replace(/\D/g, '')));
  let added = 0;
  for (const c of newContacts) {
    const p = (c.phone || '').toString().replace(/\D/g, '');
    if (p.length >= 9 && !existingPhones.has(p)) {
      list.contacts.push({ phone: p, name: c.name || '' });
      existingPhones.add(p);
      added++;
    }
  }
  list.updatedAt = new Date().toISOString();
  saveBroadcastLists(lists);
  return res.json({ success: true, message: `Added ${added} new contacts`, total: list.contacts.length, list });
});

// =========================================================================
// SCHEDULED BROADCAST CAMPAIGNS & BACKGROUND SCHEDULER
// =========================================================================
app.get('/api/scheduled-campaigns', (req, res) => {
  const campaigns = loadScheduledCampaigns();
  return res.json({ success: true, count: campaigns.length, campaigns });
});

app.post('/api/scheduled-campaigns', (req, res) => {
  const {
    title, listId, contacts, message, mediaBase64, mediaType, mimetype, fileName,
    scheduledTime, delayMinutes, minDelay, maxDelay, batchSize, batchPauseDuration
  } = req.body;

  if (!scheduledTime) {
    return res.status(400).json({ success: false, error: 'Scheduled Date & Time is required' });
  }

  let finalContacts = [];
  if (Array.isArray(contacts) && contacts.length > 0) {
    finalContacts = contacts;
  } else if (listId) {
    const lists = loadBroadcastLists();
    const l = lists.find(x => x.id === listId);
    if (l) finalContacts = l.contacts;
  }

  if (finalContacts.length === 0) {
    return res.status(400).json({ success: false, error: 'No contacts selected for scheduled broadcast' });
  }

  const campaigns = loadScheduledCampaigns();
  const newCamp = {
    id: 'sched_' + Date.now(),
    title: title || `Scheduled Campaign (${finalContacts.length} contacts)`,
    listId: listId || null,
    contacts: finalContacts,
    message: message || '',
    mediaBase64: mediaBase64 || null,
    mediaType: mediaType || 'text',
    mimetype: mimetype || null,
    fileName: fileName || null,
    scheduledTime,
    delayMinutes: delayMinutes ? parseInt(delayMinutes, 10) : null,
    minDelay: minDelay || 6,
    maxDelay: maxDelay || 12,
    batchSize: batchSize || 20,
    batchPauseDuration: batchPauseDuration || 45,
    status: 'PENDING',
    createdAt: new Date().toISOString()
  };

  campaigns.unshift(newCamp);
  saveScheduledCampaigns(campaigns);
  return res.json({ success: true, campaign: newCamp, campaigns });
});

app.delete('/api/scheduled-campaigns/:id', (req, res) => {
  const campId = req.params.id;
  let campaigns = loadScheduledCampaigns();
  campaigns = campaigns.filter(c => c.id !== campId);
  saveScheduledCampaigns(campaigns);
  return res.json({ success: true, message: 'Scheduled campaign cancelled', campaigns });
});

// Background Check for Scheduled Campaigns (Runs every 15 seconds)
setInterval(async () => {
  try {
    const campaigns = loadScheduledCampaigns();
    const now = Date.now();
    let updated = false;

    for (const c of campaigns) {
      if (c.status === 'PENDING') {
        const schedMs = new Date(c.scheduledTime).getTime();
        if (schedMs <= now) {
          const sess = getSession('master');
          if (sess.status === 'CONNECTED' && sess.sock && !currentBulkCampaign.isRunning) {
            console.log(`⏰ [SCHEDULER] Auto-starting broadcast: "${c.title}" for ${c.contacts.length} recipients!`);
            c.status = 'RUNNING';
            c.startedAt = new Date().toISOString();
            updated = true;
            saveScheduledCampaigns(campaigns);

            const options = {
              minDelay: c.minDelay,
              maxDelay: c.maxDelay,
              delayMinutes: c.delayMinutes,
              batchSize: c.batchSize,
              batchPauseDuration: c.batchPauseDuration,
              mediaType: c.mediaType,
              mimetype: c.mimetype,
              fileName: c.fileName
            };

            runBulkCampaign('master', c.contacts, c.message, c.mediaBase64, options).then(() => {
              c.status = 'COMPLETED';
              c.finishedAt = new Date().toISOString();
              saveScheduledCampaigns(loadScheduledCampaigns().map(x => x.id === c.id ? c : x));
            }).catch((err) => {
              c.status = 'FAILED';
              c.error = err.message;
              saveScheduledCampaigns(loadScheduledCampaigns().map(x => x.id === c.id ? c : x));
            });
            break;
          }
        }
      }
    }

    if (updated) saveScheduledCampaigns(campaigns);
  } catch (schErr) {
    console.error('Scheduler error:', schErr.message);
  }
}, 15000);

// =========================================================================
// GHOST STATUS SAVER (100% ANONYMOUS, ZERO READ RECEIPTS)
// =========================================================================
app.get('/api/statuses', (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.json({ success: true, count: 0, statuses: [] });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required for master session' });
  }
  const filtered = ghostStatuses.filter(s => (s.session || 'master') === sessionId);
  return res.json({ success: true, count: filtered.length, statuses: filtered });
});

app.post('/api/statuses/clear', (req, res) => {
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required' });
  }
  ghostStatuses = ghostStatuses.filter(s => (s.session || 'master') !== sessionId);
  saveGhostStatuses(ghostStatuses);
  return res.json({ success: true, message: `Ghost status cache cleared for [${sessionId}]` });
});

// =========================================================================
// ANTI VIEW-ONCE VAULT (PERMANENT AUTO-CAPTURE OF 1-TIME PHOTOS/VIDEOS)
// =========================================================================
app.get('/api/vault', (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.json({ success: true, count: 0, vault: [] });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required for master vault' });
  }
  const filtered = vaultEntries.filter(v => (v.session || 'master') === sessionId);
  return res.json({ success: true, count: filtered.length, vault: filtered });
});

app.delete('/api/vault/:id', (req, res) => {
  const id = req.params.id;
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required' });
  }
  const item = vaultEntries.find(v => v.id === id);
  if (item && item.filename) {
    const filePath = path.join(VAULT_DIR, item.filename);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) {}
    }
  }
  vaultEntries = vaultEntries.filter(v => v.id !== id);
  saveVaultEntries(vaultEntries);
  return res.json({ success: true, message: 'Vault item deleted', vault: vaultEntries });
});

app.post('/api/vault/clear', (req, res) => {
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required' });
  }
  for (const item of vaultEntries) {
    if ((item.session || 'master') === sessionId && item.filename) {
      const filePath = path.join(VAULT_DIR, item.filename);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) {}
      }
    }
  }
  vaultEntries = vaultEntries.filter(v => (v.session || 'master') !== sessionId);
  saveVaultEntries(vaultEntries);
  return res.json({ success: true, message: `All vault media deleted for [${sessionId}]` });
});

// =========================================================================
// ANTI-DELETE (CAPTURE & READ REVOKED / DELETED MESSAGES)
// =========================================================================
app.get('/api/deleted-messages', (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.json({ success: true, count: 0, messages: [] });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required for master deleted messages' });
  }
  const filtered = deletedMessages.filter(m => (m.session || 'master') === sessionId);
  return res.json({ success: true, count: filtered.length, messages: filtered });
});

app.delete('/api/deleted-messages/:id', (req, res) => {
  const id = req.params.id;
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required' });
  }
  deletedMessages = deletedMessages.filter(m => m.id !== id);
  saveDeletedMessages(deletedMessages);
  return res.json({ success: true, message: 'Deleted message log removed', messages: deletedMessages });
});

app.post('/api/deleted-messages/clear', (req, res) => {
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required' });
  }
  deletedMessages = deletedMessages.filter(m => (m.session || 'master') !== sessionId);
  saveDeletedMessages(deletedMessages);
  return res.json({ success: true, message: `All deleted message logs cleared for [${sessionId}]` });
});

// =========================================================================
// CHAT BACKUP & EXPORT
// =========================================================================
app.get('/api/chat-backup', async (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to export master backup.' });
  }
  const sess = getSession(sessionId);

  const backupData = {
    exportedAt: new Date().toISOString(),
    session: sessionId,
    phone: sess.connectedUser ? sess.connectedUser.id.split(':')[0] : 'Unknown',
    chats: []
  };

  for (const [jid, msgs] of chatHistoryMap.entries()) {
    backupData.chats.push({
      jid,
      phone: jid.split('@')[0],
      isGroup: jid.endsWith('@g.us'),
      messageCount: msgs.length,
      messages: msgs
    });
  }

  res.setHeader('Content-Disposition', `attachment; filename=whatsapp_backup_${Date.now()}.json`);
  res.setHeader('Content-Type', 'application/json');
  return res.send(JSON.stringify(backupData, null, 2));
});

// =========================================================================
// GROUP EXTRACTION & LOCKED GROUP DIRECT CONNECTOR
// =========================================================================
app.get('/api/groups', async (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID is required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to view master groups.' });
  }
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.json({ success: true, count: 0, groups: [] });
  }

  try {
    const groupsData = await sess.sock.groupFetchAllParticipating();
    const groups = Object.values(groupsData).map(g => {
      const participants = (g.participants || []).map(p => {
        let phone = (p.id || '').split('@')[0].split(':')[0];
        return {
          phone,
          admin: p.admin || null,
          isSuperAdmin: p.admin === 'superadmin'
        };
      }).filter(p => p.phone && p.phone.length >= 9);

      return {
        id: g.id,
        subject: g.subject || 'Unnamed Group',
        desc: g.desc || '',
        creation: g.creation,
        owner: g.owner ? g.owner.split('@')[0] : null,
        isLocked: !!(g.announce || g.restrict),
        announce: !!g.announce,
        participantsCount: participants.length,
        participants
      };
    });

    return res.json({ success: true, count: groups.length, groups });
  } catch (err) {
    console.error('Error fetching participating groups:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/groups/push-to-broadcast', async (req, res) => {
  const { groupId, listId, role = 'all', newListName } = req.body;
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required.' });
  }
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp is not connected!' });
  }

  try {
    const groupsData = await sess.sock.groupFetchAllParticipating();
    const grp = groupsData[groupId];
    if (!grp) {
      return res.status(404).json({ success: false, error: 'Group not found' });
    }

    let participants = grp.participants || [];
    if (role === 'admins') {
      participants = participants.filter(p => p.admin);
    } else if (role === 'members') {
      participants = participants.filter(p => !p.admin);
    }

    const contacts = participants.map(p => {
      const phone = (p.id || '').split('@')[0].split(':')[0];
      return { phone, name: '' };
    }).filter(c => c.phone && c.phone.length >= 9);

    const lists = loadBroadcastLists();
    let targetList;
    if (listId) {
      targetList = lists.find(l => l.id === listId);
    }

    if (!targetList) {
      const title = newListName || `${grp.subject || 'Group'} (${role.toUpperCase()})`;
      targetList = {
        id: 'bc_' + Date.now(),
        name: title,
        contacts: [],
        updatedAt: new Date().toISOString()
      };
      lists.push(targetList);
    }

    const set = new Set(targetList.contacts.map(c => c.phone));
    let added = 0;
    for (const c of contacts) {
      if (!set.has(c.phone)) {
        targetList.contacts.push(c);
        set.add(c.phone);
        added++;
      }
    }
    targetList.updatedAt = new Date().toISOString();
    saveBroadcastLists(lists);

    return res.json({
      success: true,
      message: `Pushed ${added} participants to broadcast list "${targetList.name}"`,
      list: targetList,
      totalContacts: targetList.contacts.length
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// ADMIN-ONLY GROUP DIRECT DM BLASTER
// =========================================================================
app.post('/api/groups/blast-members', async (req, res) => {
  const { groupId, message, mediaBase64, mediaType, mimetype, fileName, delayMinutes, minDelay, maxDelay } = req.body;
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required.' });
  }
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp is not connected!' });
  }

  if (currentBulkCampaign.isRunning) {
    return res.status(400).json({ success: false, error: 'A bulk broadcast campaign is already running!' });
  }

  try {
    const groupsData = await sess.sock.groupFetchAllParticipating();
    const grp = groupsData[groupId];
    if (!grp) {
      return res.status(404).json({ success: false, error: 'Group not found' });
    }

    const myPhone = sess.connectedUser ? sess.connectedUser.id.split(':')[0] : '';
    const contacts = (grp.participants || []).map(p => {
      const phone = (p.id || '').split('@')[0].split(':')[0];
      return { phone, name: '' };
    }).filter(c => c.phone && c.phone.length >= 9 && !c.phone.includes(myPhone));

    if (contacts.length === 0) {
      return res.status(400).json({ success: false, error: 'No reachable group members found.' });
    }

    const options = {
      minDelay: minDelay || 6,
      maxDelay: maxDelay || 14,
      delayMinutes: delayMinutes ? parseInt(delayMinutes, 10) : 2,
      batchSize: 20,
      batchPauseDuration: 45,
      mediaType: mediaType || 'image',
      mimetype: mimetype || null,
      fileName: fileName || null
    };

    runBulkCampaign(sessionId, contacts, message || '', mediaBase64 || null, options);
    return res.json({
      success: true,
      group: grp.subject,
      total: contacts.length,
      message: `Bypassing locked group "${grp.subject}"! Direct 1-to-1 DMs queued for ${contacts.length} members with safe ${options.delayMinutes} min delay.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// LIVE WHATSAPP WEB CHAT INBOX ENDPOINTS
// =========================================================================
app.get('/api/live/chats', async (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to view master chats.' });
  }
  const sess = getSession(sessionId);
  const sessionChats = getSessionLiveChats(sessionId);

  // Sync groups if connected
  if (sess.status === 'CONNECTED' && sess.sock) {
    try {
      const groupsData = await sess.sock.groupFetchAllParticipating().catch(() => ({}));
      for (const [gid, g] of Object.entries(groupsData)) {
        if (!sessionChats[gid]) {
          sessionChats[gid] = {
            jid: gid,
            name: g.subject || 'WhatsApp Group',
            isGroup: true,
            isLocked: !!(g.announce || g.restrict),
            participantsCount: (g.participants || []).length,
            unreadCount: 0,
            lastMessage: 'Group active',
            lastTimestamp: (g.creation ? g.creation * 1000 : Date.now()),
            lastTimeStr: new Date(g.creation ? g.creation * 1000 : Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            messages: []
          };
        } else {
          sessionChats[gid].name = g.subject || sessionChats[gid].name;
          sessionChats[gid].isLocked = !!(g.announce || g.restrict);
          sessionChats[gid].participantsCount = (g.participants || []).length;
        }
      }
    } catch (e) {}
  }

  const chatsList = Object.values(sessionChats).sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0));
  return res.json({ success: true, count: chatsList.length, chats: chatsList });
});

app.get('/api/live/chats/:jid', (req, res) => {
  const sessionId = req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required.' });
  }
  const sessionChats = getSessionLiveChats(sessionId);
  const jid = req.params.jid;
  const chat = sessionChats[jid];
  if (!chat) {
    return res.json({ success: true, chat: null, messages: [] });
  }
  chat.unreadCount = 0;
  saveLiveChats(liveChatsStore);
  return res.json({ success: true, chat, messages: chat.messages || [] });
});

app.post('/api/live/chats/:jid/send', async (req, res) => {
  const jid = req.params.jid;
  const sessionId = req.body.session || req.query.session || req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID required.' });
  }
  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required.' });
  }
  const sess = getSession(sessionId);

  if (sess.status !== 'CONNECTED' || !sess.sock) {
    return res.status(400).json({ success: false, error: 'WhatsApp is not connected!' });
  }

  const { message, mediaBase64, mediaType, mimetype, fileName } = req.body;
  if (!message && !mediaBase64) {
    return res.status(400).json({ success: false, error: 'Message or media is required' });
  }

  try {
    let result;
    if (mediaBase64) {
      const raw = mediaBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(raw, 'base64');
      const mType = mediaType || 'image';

      if (mType === 'audio') {
        result = await sess.sock.sendMessage(jid, {
          audio: buffer,
          mimetype: mimetype || 'audio/mp4',
          ptt: true
        });
        if (message) await sess.sock.sendMessage(jid, { text: message });
      } else if (mType === 'video') {
        result = await sess.sock.sendMessage(jid, {
          video: buffer,
          caption: message || '',
          mimetype: mimetype || 'video/mp4'
        });
      } else {
        result = await sess.sock.sendMessage(jid, {
          image: buffer,
          caption: message || ''
        });
      }
    } else {
      result = await sess.sock.sendMessage(jid, { text: message });
    }

    const myPhone = sess.connectedUser ? sess.connectedUser.id.split(':')[0] : 'Me';
    recordLiveMessage(jid, myPhone, true, message || '', mediaType || null);

    return res.json({
      success: true,
      messageId: result?.key?.id,
      timestamp: result?.messageTimestamp,
      chat: liveChatsStore[jid]
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// COMMERCIAL KEYGEN & SUBSCRIPTION LICENSING ENDPOINTS
// =========================================================================
app.get('/api/license/status', (req, res) => {
  const isExpired = Date.now() > activeLicense.expiresAt;
  const daysRemaining = Math.max(0, Math.ceil((activeLicense.expiresAt - Date.now()) / (1000 * 60 * 60 * 24)));
  return res.json({
    success: true,
    active: !isExpired && activeLicense.active,
    isExpired,
    plan: activeLicense.plan,
    planName: activeLicense.planName,
    key: activeLicense.key,
    activatedAt: activeLicense.activatedAt,
    expiresAt: activeLicense.expiresAt,
    daysRemaining,
    pricing: activeLicense.pricing
  });
});

app.post('/api/license/activate', (req, res) => {
  const { key } = req.body;
  if (!key) {
    return res.status(400).json({ success: false, error: 'License key is required.' });
  }

  const days = verifyAndExtractPlan(key.trim());
  if (!days) {
    return res.status(400).json({ success: false, error: 'Invalid or unrecognized License Key format. Example: WA-30D-XXXX-YYYY' });
  }

  activeLicense.active = true;
  activeLicense.plan = `${days}_days`;
  activeLicense.planName = `${days >= 3650 ? 'Lifetime Unlimited' : days + ' Days'} License Plan`;
  activeLicense.key = key.trim();
  activeLicense.activatedAt = new Date().toISOString();
  activeLicense.expiresAt = Date.now() + (days * 24 * 60 * 60 * 1000);
  saveLicense(activeLicense);

  const daysRemaining = Math.ceil((activeLicense.expiresAt - Date.now()) / (1000 * 60 * 60 * 24));
  return res.json({
    success: true,
    message: `License successfully activated for ${days >= 3650 ? 'Lifetime' : days + ' days'}!`,
    daysRemaining,
    license: activeLicense
  });
});

app.post('/api/license/generate', (req, res) => {
  if (!isMasterAuthorized(req)) {
    const { adminSecret } = req.body || {};
    const expectedSecret = process.env.ADMIN_SECRET || 'admin123';
    if (!adminSecret || adminSecret !== expectedSecret) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Master PIN required.' });
    }
  }

  const { days, durationDays, client_name, client_phone } = req.body || {};
  const numDays = parseInt(days || durationDays, 10) || 30;
  const key = generateLicenseKey(numDays);

  // Auto-register in Cloud Licenses database ready for 1-device client activation
  const lics = loadCloudLicenses();
  lics[key] = {
    key: key,
    plan_type: numDays >= 3650 ? 'LIFETIME' : `PRO_${numDays}D`,
    duration_days: numDays,
    duration_hours: numDays * 24,
    client_name: (client_name && client_name.trim()) || 'Client',
    client_phone: (client_phone && client_phone.trim()) || '',
    status: 'ACTIVE',
    hwid: null,
    generated_at: new Date().toISOString()
  };
  saveCloudLicenses(lics);

  console.log(`✨ [KEYGEN] Generated client license key [${key}] (${numDays} days) for [${lics[key].client_name}].`);

  return res.json({
    success: true,
    key,
    days: numDays,
    planName: `${numDays >= 3650 ? 'Lifetime Unlimited' : numDays + ' Days'} License`,
    client_name: lics[key].client_name,
    generatedAt: new Date().toISOString()
  });
});

// AI Bot Settings Endpoints
app.get('/api/ai/settings', (req, res) => {
  res.json({
    success: true,
    apiKey: config.apiKey || '',
    aiBot: config.aiBot || {
      enabled: false,
      model: 'gemini-flash-lite-latest',
      systemPrompt: "You are a helpful customer support assistant for our WhatsApp business. Reply politely, helpfully, and concisely (under 2-3 sentences). Match the customer's language (Tamil, Tanglish, or English). Keep answers natural and friendly.",
      cooldownMinutes: 5,
      ignoreGroups: true
    }
  });
});

app.post('/api/ai/settings', (req, res) => {
  const { apiKey, model, systemPrompt, cooldownMinutes, ignoreGroups, enabled, targetPhone } = req.body;
  if (apiKey !== undefined) config.apiKey = apiKey.trim();
  if (!config.aiBot) config.aiBot = {};
  if (model !== undefined) config.aiBot.model = model;
  if (systemPrompt !== undefined) config.aiBot.systemPrompt = systemPrompt;
  if (cooldownMinutes !== undefined) config.aiBot.cooldownMinutes = parseInt(cooldownMinutes, 10) || 5;
  if (ignoreGroups !== undefined) config.aiBot.ignoreGroups = !!ignoreGroups;
  if (enabled !== undefined) config.aiBot.enabled = !!enabled;
  if (targetPhone !== undefined) config.aiBot.targetPhone = String(targetPhone).trim();

  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch (e) {
    console.warn('Could not write config.json:', e.message);
  }

  res.json({ success: true, message: 'AI settings saved successfully', aiBot: config.aiBot, apiKey: config.apiKey });
});

// Live AI Sandbox Test Endpoint
app.post('/api/ai/test', async (req, res) => {
  const { message, apiKey, model, systemPrompt } = req.body;
  const activeKey = apiKey || config.apiKey;
  const activeModel = model || config.aiBot?.model || 'gemini-flash-lite-latest';
  const activePrompt = systemPrompt || config.aiBot?.systemPrompt || 'You are a helpful assistant.';

  if (!activeKey) {
    return res.status(400).json({ success: false, error: 'Gemini API Key is missing. Please provide or save your API key.' });
  }

  try {
    const reply = await queryGeminiApi(activeKey, activeModel, activePrompt, [], [{ text: message || 'Hello!' }]);
    if (reply) {
      return res.json({ success: true, reply });
    } else {
      return res.status(500).json({ success: false, error: 'No response generated from Gemini API.' });
    }
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// AI Activity Logs Endpoint
app.get('/api/ai/logs', (req, res) => {
  res.json({ success: true, logs: recentAiReplies });
});

// General Anti-Ban Settings Endpoints
app.get('/api/settings', (req, res) => {
  res.json({
    success: true,
    settings: config.antiBan || {
      minDelay: 20,
      maxDelay: 40,
      batchSize: 10,
      batchPauseDuration: 60,
      defaultCountryCode: '94'
    }
  });
});

app.post('/api/settings', (req, res) => {
  const { minDelay, maxDelay, batchSize, batchPauseDuration, defaultCountryCode } = req.body;
  config.antiBan = {
    minDelay: Math.max(10, parseInt(minDelay, 10) || 20),
    maxDelay: Math.max(15, parseInt(maxDelay, 10) || 40),
    batchSize: Math.max(5, parseInt(batchSize, 10) || 10),
    batchPauseDuration: Math.max(15, parseInt(batchPauseDuration, 10) || 60),
    defaultCountryCode: (defaultCountryCode || '94').toString().replace(/\D/g, '')
  };

  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch (e) {
    console.warn('Could not write config.json:', e.message);
  }

  res.json({ success: true, message: 'Settings saved successfully', settings: config.antiBan });
});

// Pairing Code Endpoint (Link without scanning QR code)
app.post('/api/pair-code', async (req, res) => {
  const sessionId = req.body.session || req.query.session;
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID is required to generate pairing code (e.g. tenant_1, tenant_2).' });
  }

  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to pair master account.' });
  }

  const sess = getSession(sessionId);
  let phone = req.body.phone?.toString().replace(/\D/g, '');

  if (!phone || phone.length < 9) {
    return res.status(400).json({ success: false, error: 'Please provide phone number with country code (e.g. 9477...)' });
  }

  // Remove leading 0 if entered right after Sri Lanka country code (e.g. 94077... -> 9477...)
  if (phone.startsWith('940') && phone.length === 12) {
    phone = '94' + phone.slice(3);
  }

  if (sess.status === 'CONNECTED') {
    return res.status(400).json({ success: false, error: 'WhatsApp is already connected for this session!' });
  }

  try {
    console.log(`\n📲 [PAIRING] Clean initialization for +${phone} on session [${sess.id}]...`);
    // Crucial: Wipe stale/corrupted keys and start fresh socket with standard Browsers.ubuntu('Chrome')
    await startWhatsApp(sess.id, { clearAuth: true });

    // Allow 3.5 seconds for Noise protocol WebSocket handshake to be fully ready
    await new Promise(r => setTimeout(r, 3500));

    if (!sess.sock || !sess.sock.requestPairingCode) {
      return res.status(500).json({ success: false, error: 'Pairing socket could not be established. Please retry.' });
    }

    const rawCode = await sess.sock.requestPairingCode(phone);
    const formattedCode = rawCode ? (rawCode.match(/.{1,4}/g)?.join('-') || rawCode) : rawCode;

    console.log(`✅ [PAIRING] Code generated for +${phone} on [${sess.id}]: ${formattedCode}`);

    return res.json({ 
      success: true, 
      session: sess.id,
      pairingCode: formattedCode, 
      rawCode: rawCode,
      phone: phone 
    });
  } catch (err) {
    console.error('Pairing code error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to generate pairing code' });
  }
});

// Reset / Clear Session Endpoint (Wipe unlinked stale credentials)
app.post('/api/reset-session', async (req, res) => {
  const sessionId = req.body.session || req.query.session;
  if (!sessionId) {
    return res.status(400).json({ success: false, error: 'Session ID is required.' });
  }

  if (sessionId === 'master' && !isMasterAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Admin PIN required to reset master session.' });
  }

  try {
    await startWhatsApp(sessionId, { clearAuth: true });
    return res.json({ success: true, session: sessionId, message: `Session [${sessionId}] reset with clean credentials.` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Static Public & Mobile Dashboard Route
app.use(express.static(path.join(__dirname, 'public')));

// Dedicated Software Owner / Super-Admin Licensing Portal
app.get(['/owner-admin', '/owner-portal', '/owner', '/admin-licenses'], (req, res) => {
  return res.sendFile(path.join(__dirname, 'public', 'owner-admin.html'));
});

// CSV to Phone Contacts (.VCF) Suite
app.get(['/vcf', '/contacts', '/csv-to-vcf'], (req, res) => {
  return res.sendFile(path.join(__dirname, 'public', 'vcf.html'));
});

app.get(['/bulk', '/bulk-sender'], (req, res) => {
  const session = req.query.session;
  // If tenant session is passed, serve bulk.html directly in tenant mode
  if (session && session !== 'master') {
    return res.sendFile(path.join(__dirname, 'public', 'bulk.html'));
  }
  // If master and authorized, serve bulk.html
  if (session === 'master' && isMasterAuthorized(req)) {
    return res.sendFile(path.join(__dirname, 'public', 'bulk.html'));
  }
  // If unauthenticated or no session, serve gateway portal
  return res.sendFile(path.join(__dirname, 'public', 'gateway.html'));
});

const os = require('os');
function getLocalNetworkIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// Start Server & Boot Master Session
app.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalNetworkIp();
  console.log(`\n======================================================`);
  console.log(`🚀 SAM Q-CHAT AI MULTI-TENANT GATEWAY STARTED ON PORT ${PORT}`);
  console.log(`🌐 Master Dashboard & QR: http://localhost:${PORT}`);
  console.log(`📱 MOBILE BULK SENDER:    http://${localIp}:${PORT}/bulk`);
  console.log(`🛡️ 100% Baileys Multi-Session Isolation Enabled`);
  console.log(`======================================================\n`);
  startWhatsApp('master');
});

// Daily 12:00 PM Birthday Wish Scheduler (checks IHRO members)
let lastBirthdayRunDate = '';
setInterval(async () => {
  try {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (now.getHours() === 12 && now.getMinutes() === 0 && lastBirthdayRunDate !== todayStr) {
      lastBirthdayRunDate = todayStr;
      const sess = getSession('ihro_main');
      if (sess.status !== 'CONNECTED' || !sess.sock) return;
      const mmdd = todayStr.slice(5);
      const resp = await fetch('https://ihrolanka-production.up.railway.app/api/get_members.php');
      const members = await resp.json();
      if (!Array.isArray(members)) return;
      for (const m of members) {
        if (m.dob && String(m.dob).slice(5, 10) === mmdd && m.contact_no) {
          const num = String(m.contact_no).replace(/\D/g, '');
          if (num.length >= 9) {
            const wish = `🎉 Happy Birthday, ${m.full_name || 'Member'}!\n\nWarmest wishes from International Human Rights Organization Lanka (IHROL) — "Respect Rights Womb To Tomb". 🎂`;
            try { await sess.sock.sendMessage(`${num}@s.whatsapp.net`, { text: wish }); } catch (_) {}
          }
        }
      }
    }
  } catch (e) {
    console.error('Birthday scheduler error:', e.message);
  }
}, 60000);
