// ================================================
//  MyShop – Server completo (Express + Mongo + Stripe)
// ================================================

// ------------------------------
// 🔧 IMPORT & CONFIG
// ------------------------------
require("dotenv").config();   // 👈 carica variabili da .env

const express = require("express");
const path = require("path");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const { inviaEmail } = require("./mailer");     // nodemailer helper
const Utente = require("./models/utente");      // mongoose model
const Ordine = require("./models/ordine");      // mongoose model
const Prodotto = require("./models/prodotto");

const STRIPE_SECRET   = process.env.STRIPE_SECRET;
const ENDPOINT_SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const stripe          = require("stripe")(STRIPE_SECRET);

const app = express();
const PORT        = process.env.PORT || 4000;
const SALT_ROUNDS = 10;

// ------------------------------
// 🛡️ SECURITY & MIDDLEWARE
// ------------------------------
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.static(path.join(__dirname, "public")));
app.use(cookieParser());

// ⚠️ Stripe webhook vuole il body RAW
app.use("/webhook", bodyParser.raw({ type: "application/json" }));

// …poi il parser JSON per tutte le altre API
app.use(express.json());

// Sessione (in produzione: usa connect-mongo + cookie secure)
app.use(session({
  name: "sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production", // true solo in HTTPS
    maxAge: 1000 * 60 * 60 * 24 * 7 // 7 giorni
  }
}));

// Rate limit base
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120
});
app.use("/api/", apiLimiter);

// ------------------------------
// 🔐 AUTH MIDDLEWARE
// ------------------------------
function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: "Non autenticato" });
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.ruolo === "admin") {
    return next();
  }
  return res.status(403).json({ error: "Non autorizzato" });
}

// ------------------------------
// 🗄️ MONGODB
// ------------------------------
mongoose.connect(process.env.MONGODB_URI)
.then(() => {
  console.log("✅ Connesso a MongoDB Atlas");
})
.catch(err => {
  console.error("❌ Errore connessione MongoDB:", err);
});

// ================================
// 🛍️ PRODOTTI (MongoDB)
// ================================

// ===== SHOP: prodotti da MongoDB =====
app.get("/api/uomo", async (req, res) => {
  try {
    const prodotti = await Prodotto.find({ categoria: "uomo" }).sort({ createdAt: -1 });
    res.json(prodotti);
  } catch (e) {
    console.error("Errore get uomo:", e);
    res.status(500).json({ error: "Errore caricamento prodotti uomo" });
  }
});

app.get("/api/donna", async (req, res) => {
  try {
    const prodotti = await Prodotto.find({ categoria: "donna" }).sort({ createdAt: -1 });
    res.json(prodotti);
  } catch (e) {
    console.error("Errore get donna:", e);
    res.status(500).json({ error: "Errore caricamento prodotti donna" });
  }
});
// GET singolo prodotto per ID (Mongo)
app.get("/api/prodotti/:id", async (req, res) => {
  try {
    const prod = await Prodotto.findById(req.params.id);
    if (!prod) return res.status(404).json({ error: "Prodotto non trovato" });
    res.json(prod);
  } catch (e) {
    console.error("Errore get prodotto singolo:", e);
    res.status(400).json({ error: "ID non valido" });
  }
});
// Admin prodotti
app.get("/api/admin/prodotti", requireAdmin, async (req, res) => {
  try {
    const prodotti = await Prodotto.find().sort({ createdAt: -1 });
    res.json(prodotti);
  } catch (e) {
    console.error("Errore get prodotti:", e);
    res.status(500).json({ error: "Errore caricamento prodotti" });
  }
});

app.post("/api/admin/prodotti", requireAdmin, async (req, res) => {
  try {
    const { categoria, nome, prezzo, immagine, taglie } = req.body;

    if (!["uomo", "donna"].includes((categoria || "").toLowerCase())) {
      return res.status(400).json({ error: "Categoria invalida" });
    }
    if (!nome || prezzo === undefined) {
      return res.status(400).json({ error: "Nome e prezzo obbligatori" });
    }

const nuovo = new Prodotto({
  categoria: (categoria || "").toLowerCase(),   // ← così
  nome,
  prezzo: Number(prezzo),
  immagine: immagine || "",
  taglie: Array.isArray(taglie)
    ? taglie
    : String(taglie || "").split(",").map(s => s.trim()).filter(Boolean),
});

    const salvato = await nuovo.save();
    res.json({ success: true, prodotto: salvato });
  } catch (e) {
    console.error("Errore post prodotto:", e);
    res.status(500).json({ error: "Errore creazione prodotto" });
  }
});

app.put("/api/admin/prodotti/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, prezzo, immagine, taglie, categoria } = req.body;

    const aggiornato = await Prodotto.findByIdAndUpdate(
      id,
      {
        ...(nome !== undefined && { nome }),
        ...(prezzo !== undefined && { prezzo: Number(prezzo) }),
        ...(immagine !== undefined && { immagine }),
        ...(taglie !== undefined && {
          taglie: Array.isArray(taglie)
            ? taglie
            : String(taglie || "")
                .split(",")
                .map(s => s.trim())
                .filter(Boolean),
        }),
        ...(categoria !== undefined && { categoria }),
      },
      { new: true, runValidators: true }
    );

    if (!aggiornato) return res.status(404).json({ error: "Prodotto non trovato" });

    res.json({ success: true, prodotto: aggiornato });
  } catch (e) {
    console.error("Errore put prodotto:", e);
    res.status(500).json({ error: "Errore aggiornamento prodotto" });
  }
});

app.delete("/api/admin/prodotti/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const eliminato = await Prodotto.findByIdAndDelete(id);
    if (!eliminato) return res.status(404).json({ error: "Prodotto non trovato" });
    res.json({ success: true });
  } catch (e) {
    console.error("Errore delete prodotto:", e);
    res.status(500).json({ error: "Errore eliminazione prodotto" });
  }
});
// ------------------------------
// 👤 AUTH: REGISTRAZIONE & LOGIN (sessioni)
// ------------------------------
app.post("/api/register", async (req, res) => {
  try {
    const { nome, cognome, telefono, email, password } = req.body;

    const utenteEsistente = await Utente.findOne({ email });
    if (utenteEsistente) {
      return res.status(400).json({ success: false, message: "E-Mail ist bereits registriert" });
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const nuovoUtente = new Utente({
      nome, cognome, telefono, email,
      password: hashedPassword,
      ruolo: "utente"
    });

    const u = await nuovoUtente.save();

    // opzionale: login automatico post-registrazione
    req.session.user = {
      _id: u._id.toString(),
      email: u.email,
      ruolo: u.ruolo,
      nome: u.nome,
      cognome: u.cognome,
      telefono: u.telefono
    };

    res.json({
      success: true,
      utente: req.session.user
    });
  } catch (err) {
    console.error("❌ Fehler bei der Registrierung:", err);
    res.status(500).json({ success: false, message: "Interner Fehler bei der Registrierung" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const utente = await Utente.findOne({ email });
    if (!utente) {
      return res.status(401).json({ success: false, message: "Benutzer nicht gefunden" });
    }

    const match = await bcrypt.compare(password, utente.password);
    if (!match) {
      return res.status(401).json({ success: false, message: "Falsches Passwort" });
    }

    req.session.user = {
      _id: utente._id.toString(),
      email: utente.email,
      ruolo: utente.ruolo,
      nome: utente.nome,
      cognome: utente.cognome,
      telefono: utente.telefono
    };

    res.json({ success: true, utente: req.session.user });
  } catch (err) {
    console.error("❌ Fehler beim Login:", err);
    res.status(500).json({ success: false, message: "Interner Fehler beim Login" });
  }
});

app.get("/api/auth/me", (req, res) => {
  if (req.session && req.session.user) {
    return res.json({ authenticated: true, utente: req.session.user });
  }
  return res.json({ authenticated: false });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("sid");
    res.json({ success: true });
  });
});

// ------------------------------
// 💳 CHECKOUT STRIPE (creazione sessione)
// ------------------------------
app.post("/api/checkout", async (req, res) => {
  try {
    const { items, email, indirizzo } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ error: "Carrello vuoto" });
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: email || undefined,
      metadata: {
        cart: JSON.stringify(items.map(p => ({
          id: p.id,
          nome: p.nome,
          prezzo: p.prezzo,
          taglia: p.taglia || "Taglia unica",
          quantita: p.quantita || 1,
          immagine: p.immagine || ""
        }))),
        indirizzo: JSON.stringify(indirizzo || {})
      },
      line_items: items.map(item => ({
        price_data: {
          currency: "eur",
          product_data: { name: `${item.nome} (${item.taglia || "Taglia unica"})` },
          unit_amount: Math.round(item.prezzo * 100)
        },
        quantity: item.quantita || 1
      })),
      success_url: "http://localhost:4000/success",
      cancel_url: "http://localhost:4000/cart"
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error("❌ Errore creazione sessione Stripe:", err);
    res.status(500).json({ error: "Errore creazione sessione di pagamento" });
  }
});

// ------------------------------
// 🔔 STRIPE WEBHOOK – salva ordine + email conferma
// ------------------------------
app.post("/webhook", async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, ENDPOINT_SECRET);
  } catch (err) {
    console.error("❌ Errore Webhook:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    try {
      const cart = JSON.parse(session.metadata.cart || "[]");
      const indirizzo = JSON.parse(session.metadata.indirizzo || "{}");

      const ordine = new Ordine({
        utenteEmail: session.customer_email || "ospite",
        prodotti: cart,
        totale: (session.amount_total || 0) / 100,
        indirizzo,
        stato: "accettato" // pipeline: accettato → in_corso → spedito → acquistato (consegnato) | rifiutato
      });

      await ordine.save();
      console.log("✅ Ordine salvato per:", session.customer_email);

      if (session.customer_email) {
        const htmlEmail = `
          <h2>Danke für Ihre Bestellung bei MyShop!</h2>
          <p>Wir haben Ihre Bestellung erhalten. Hier ist die Zusammenfassung:</p>
          <ul>
            ${cart.map(p => `<li>${p.nome} (${p.taglia}) x ${p.quantita || 1} – €${Number(p.prezzo).toFixed(2)}</li>`).join("")}
          </ul>
          <p><strong>Gesamt:</strong> €${((session.amount_total || 0) / 100).toFixed(2)}</p>
          <p>Wir informieren Sie per E-Mail, sobald Ihre Bestellung versendet wird.</p>
        `;
        await inviaEmail(session.customer_email, "Bestellung erhalten – MyShop", htmlEmail);
      }
    } catch (err) {
      console.error("❌ Errore salvataggio ordine:", err);
    }
  }

  res.status(200).send();
});

// ------------------------------
// 📦 ORDINI: API
// ------------------------------

// Utente: ordini per email (protezione base: owner o admin)
app.get("/api/ordini/:email", requireAuth, async (req, res) => {
  try {
    const reqEmail = req.params.email;
    const me = req.session.user;

    if (me.ruolo !== "admin" && me.email !== reqEmail) {
      return res.status(403).json({ error: "Non autorizzato" });
    }

    const ordini = await Ordine.find({ utenteEmail: reqEmail }).sort({ createdAt: -1, data: -1 });
    res.json(ordini);
  } catch (err) {
    console.error("❌ Errore recupero ordini utente:", err);
    res.status(500).json({ error: "Errore nel recupero ordini" });
  }
});

// Admin: elenco completo
app.get("/api/ordini", requireAdmin, async (req, res) => {
  try {
    const ordini = await Ordine.find().sort({ createdAt: -1, data: -1 });
    res.json(ordini);
  } catch (err) {
    console.error("❌ Errore nel recupero ordini per admin:", err);
    res.status(500).json({ error: "Errore recupero ordini" });
  }
});

// Admin: aggiorna stato ordine (accettato, in_corso, spedito, acquistato, rifiutato)
app.put("/api/ordini/:id/stato", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { stato } = req.body;

  try {
    await Ordine.findByIdAndUpdate(id, { stato });
    const ordine = await Ordine.findById(id);

    if (ordine?.utenteEmail) {
      if (stato === "spedito") {
        await inviaEmail(
          ordine.utenteEmail,
          "Ihre Bestellung wurde versendet – MyShop",
          `<h2>🚚 Ihre Bestellung ist unterwegs!</h2><p>Wir haben Ihre Bestellung versendet.</p>`
        );
      } else if (stato === "acquistato") {
        await inviaEmail(
          ordine.utenteEmail,
          "Bestellung zugestellt – MyShop",
          `<h2>🎉 Viel Freude mit Ihrem Einkauf!</h2><p>Ihre Bestellung wurde zugestellt.</p>`
        );
      } else if (stato === "rifiutato") {
        await inviaEmail(
          ordine.utenteEmail,
          "Bestellung abgelehnt – MyShop",
          `<h2>❗ Bestellung abgelehnt</h2><p>Ihre Bestellung wurde storniert. Bei Fragen kontaktieren Sie uns bitte.</p>`
        );
      }
    }

    res.json({ success: true });
  } catch (err) {
    console.error("❌ Errore aggiornamento stato ordine:", err);
    res.status(500).json({ error: "Errore aggiornamento stato" });
  }
});
// Utente: conferma ricezione (da "spedito" -> "acquistato")
app.put("/api/ordini/:id/conferma-ricezione", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const me = req.session.user;

    const ordine = await Ordine.findById(id);
    if (!ordine) return res.status(404).json({ error: "Ordine non trovato" });

    // solo proprietario o admin
    if (me.ruolo !== "admin" && ordine.utenteEmail !== me.email) {
      return res.status(403).json({ error: "Non autorizzato" });
    }

    // consentito solo se attualmente "spedito"
    if (ordine.stato !== "spedito") {
      return res.status(400).json({ error: "Lo stato non consente la conferma di ricezione" });
    }

    ordine.stato = "acquistato";
    await ordine.save();

    // opzionale: email di conferma all'utente
    try {
      if (ordine.utenteEmail) {
        await inviaEmail(
          ordine.utenteEmail,
          "Zustellung bestätigt – MyShop",
          `<h2>📬 Vielen Dank!</h2><p>Sie haben den Empfang Ihrer Bestellung bestätigt.</p>`
        );
      }
    } catch (_) {}

    res.json({ success: true });
  } catch (e) {
    console.error("❌ conferma-ricezione:", e);
    res.status(500).json({ error: "Errore conferma ricezione" });
  }
});
// Utente: conferma ricezione (da "spedito" -> "acquistato")
app.put("/api/ordini/:id/conferma-ricezione", requireAuth, async (req, res) => {
  try {
    const me = req.session.user;            // utente loggato
    const ordine = await Ordine.findById(req.params.id);
    if (!ordine) return res.status(404).json({ error: "Ordine non trovato" });

    // Solo il proprietario dell'ordine o un admin
    if (me.ruolo !== "admin" && ordine.utenteEmail !== me.email) {
      return res.status(403).json({ error: "Non autorizzato" });
    }

    // Consenti la conferma solo se è già "spedito"
    if (ordine.stato !== "spedito") {
      return res.status(400).json({ error: "Lo stato non è confermabile ora" });
    }

    ordine.stato = "acquistato";
    await ordine.save();
    res.json({ success: true });
  } catch (err) {
    console.error("❌ Errore conferma ricezione:", err);
    res.status(500).json({ error: "Errore interno" });
  }
});
// ------------------------------
// 👥 UTENTI: API Admin
// ------------------------------
app.get("/api/utenti", requireAdmin, async (req, res) => {
  try {
    const utenti = await Utente.find({}, "nome cognome email telefono ruolo _id").sort({ _id: -1 });
    res.json(utenti);
  } catch (err) {
    console.error("❌ Errore recupero utenti:", err);
    res.status(500).json({ error: "Errore nel recupero utenti" });
  }
});

app.put("/api/utenti/:id/ruolo", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { ruolo } = req.body;

    if (!["utente", "admin"].includes(ruolo)) {
      return res.status(400).json({ error: "Ruolo non valido" });
    }

    const utenteAggiornato = await Utente.findByIdAndUpdate(
      id,
      { ruolo },
      { new: true, runValidators: true }
    ).select("-password");

    if (!utenteAggiornato) {
      return res.status(404).json({ error: "Utente non trovato" });
    }

    res.json({ success: true, utente: utenteAggiornato });
  } catch (err) {
    console.error("❌ Errore aggiornamento ruolo utente:", err);
    res.status(500).json({ error: "Errore aggiornamento ruolo utente" });
  }
});

// ------------------------------
// 📄 PAGINE HTML (views/*)
// ------------------------------
const serveHTML = (file) => (req, res) => res.sendFile(path.join(__dirname, "views", file));

app.get("/", serveHTML("index.html"));
app.get("/shop-uomo", serveHTML("shop-uomo.html"));
app.get("/shop-donna", serveHTML("shop-donna.html"));
app.get("/product", serveHTML("product.html"));
app.get("/wishlist", serveHTML("wishlist.html"));
app.get("/cart", serveHTML("cart.html"));
app.get("/kontakt", serveHTML("kontakt.html"));
app.get("/login", serveHTML("login.html"));
app.get("/register", serveHTML("register.html"));
app.get("/profilo", serveHTML("profilo.html"));
app.get("/success", serveHTML("success.html"));
app.get("/cancel", serveHTML("cancel.html"));
app.get("/checkout", serveHTML("checkout.html"));

// Admin page guard (lascia aperto se setti ADMIN_OPEN=1)
app.get("/admin", (req, res, next) => {
  if (process.env.ADMIN_OPEN === "1") return next(); // per test
  if (!(req.session && req.session.user && req.session.user.ruolo === "admin")) {
    return res.redirect("/"); // oppure res.status(403).send("Forbidden")
  }
  next();
}, serveHTML("admin.html"));

// ------------------------------
// ❌ 404
// ------------------------------
app.use((req, res) => {
  res.status(404).json({ error: "❌ Pagina non trovata", route: req.originalUrl });
});

// ------------------------------
// ▶️ AVVIO SERVER
// ------------------------------
app.listen(PORT, () => {
  console.log(`✅ Server avviato su http://localhost:${PORT}`);
});