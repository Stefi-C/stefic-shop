// ===================================================
// MyShop - common.js (unico file client)
// ===================================================
document.addEventListener("DOMContentLoaded", () => {
  const pathname = window.location.pathname;

  // ===================================================
  // 🔐 Allinea localStorage con la sessione server
  // ===================================================
  fetch("/api/auth/me", { credentials: "same-origin" })
    .then(res => res.json())
    .then(me => {
      if (me?.authenticated && me?.utente) {
        localStorage.setItem("utente", JSON.stringify(me.utente));
      } else {
        localStorage.removeItem("utente");
      }
    })
    .catch(() => localStorage.removeItem("utente"))
    .finally(() => {
      initNavbarAndUI();
      mountPages();
    });

// ===================================================
// 🌍 NAVBAR + OVERLAY
// ===================================================
function initNavbarAndUI() {
  const navbarEl = document.getElementById("navbar");
  if (!navbarEl) return;

  navbarEl.innerHTML = `
    <nav class="navbar">
      <div class="navbar-logo"><a href="/"><h1>MyShop</h1></a></div>

      <!-- Burger menu destro -->
      <button class="burger" id="burger" aria-label="Menü öffnen" aria-expanded="false">&#9776;</button>

      <ul class="navbar-links" id="navbarLinks" aria-hidden="true">
        <li><a href="/shop-uomo">Herrenmode</a></li>
        <li><a href="/shop-donna">Damenmode</a></li>
        <li><a href="/wishlist">Wunschliste</a></li>
        <li><a href="/cart">Warenkorb</a></li>
      </ul>
    </nav>
    <div id="toast" class="toast" aria-live="polite"></div>
  `;

  // Overlay unico per menu/drawer
  let overlay = document.querySelector(".nav-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "nav-overlay";
    document.body.appendChild(overlay);
  }

  const burger = document.getElementById("burger");
  const menu   = document.getElementById("navbarLinks");

  // se esiste una funzione globale closeCategorieDrawer usala, altrimenti no-op
  const closeCategorieDrawer =
    (typeof window.closeCategorieDrawer === "function")
      ? window.closeCategorieDrawer
      : () => {};

  const openMenu = () => {
    menu.classList.add("active");
    menu.setAttribute("aria-hidden", "false");
    burger.classList.add("open");
    burger.setAttribute("aria-expanded", "true");
    burger.innerHTML = "&times;";
    overlay.classList.add("active");
    document.body.classList.add("no-scroll");
  };

  const closeMenu = () => {
    menu.classList.remove("active");
    menu.setAttribute("aria-hidden", "true");
    burger.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    burger.innerHTML = "&#9776;";
    overlay.classList.remove("active");
    document.body.classList.remove("no-scroll");
  };

  const toggleMenu = () =>
    (menu.classList.contains("active") ? closeMenu() : openMenu());

  // Listener base
  burger.addEventListener("click", (e) => {
    e.stopPropagation(); // evita che il click arrivi al document
    toggleMenu();
  });

  // Chiudi clic su overlay
  overlay.addEventListener("click", () => {
    closeMenu();
    closeCategorieDrawer();
  });

  // Chiudi cliccando su link del menu
  menu.querySelectorAll("a")?.forEach(a =>
    a.addEventListener("click", closeMenu)
  );

  // Chiudi cliccando FUORI dal menu (qualsiasi punto della pagina)
  const onOutsideClickMenu = (e) => {
    if (!menu.classList.contains("active")) return;
    // se il click è dentro il menu o sul burger → non chiudere
    if (menu.contains(e.target) || burger.contains(e.target)) return;
    closeMenu();
  };
  document.addEventListener("click", onOutsideClickMenu, true);
  document.addEventListener("touchstart", onOutsideClickMenu, true);

  // ESC chiude il menu
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("active")) closeMenu();
  });

  // Previeni la chiusura quando clicchi DENTRO il menu
  menu.addEventListener("click", (e) => e.stopPropagation(), true);

  // Link dinamici login/admin
  const utente = (function safeGet() {
    try { return JSON.parse(localStorage.getItem("utente")); } catch { return null; }
  })();

  if (utente) {
    if (utente.ruolo === "admin") {
      menu.insertAdjacentHTML("beforeend", `<li><a href="/admin">Admin</a></li>`);
    }
    menu.insertAdjacentHTML("beforeend", `<li><a href="/profilo">Profil</a></li>`);
    menu.insertAdjacentHTML("beforeend", `<li><a href="#" id="logoutBtn">Abmelden</a></li>`);
    document.getElementById("logoutBtn")?.addEventListener("click", doLogout);
  } else {
    menu.insertAdjacentHTML("beforeend", `<li><a href="/login">Anmelden</a></li>`);
  }

  // Monta toggle/drawer categorie quando serve (se la funzione esiste)
  const path = window.location.pathname || "";
  if ((path.includes("shop-uomo") || path.includes("shop-donna")) &&
      typeof window.setupCategorieDrawer === "function") {
    window.setupCategorieDrawer(); // definita altrove nel file
  }
}
  // ===================================================
  // 🔔 Toast
  // ===================================================
  window.mostraToast = function (msg, durata = 3000) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), durata);
  };

  // ===================================================
  // ❤️ Wishlist + 🛒 Carrello (helpers)
  // ===================================================
  function aggiungiAWishlist(prodotto) {
    const lista = safeGetLocalJSON("wishlist", []);
    const esiste = lista.find(p => p.id === prodotto.id && p.taglia === prodotto.taglia);
    if (!esiste) {
      lista.push(prodotto);
      localStorage.setItem("wishlist", JSON.stringify(lista));
      mostraToast("❤️ Zur Wunschliste hinzugefügt");
    } else {
      mostraToast("⚠️ Bereits in der Wunschliste");
    }
  }
  function aggiungiACarrello(prodotto) {
    const lista = safeGetLocalJSON("cart", []);
    lista.push(prodotto);
    localStorage.setItem("cart", JSON.stringify(lista));
    mostraToast("🛒 Zum Warenkorb hinzugefügt");
  }

  // Renderer identico per wishlist/cart
  function mostraListaStorage(key, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const lista = safeGetLocalJSON(key, []);
    container.innerHTML = "";

    if (!lista.length) {
      container.innerHTML = "<p>Die Liste ist leer.</p>";
      return;
    }

    const isCart   = key === "cart";
    const itemCls  = isCart ? "cart-item" : "wishlist-item";
    const infoCls  = isCart ? "cart-info" : "wishlist-info";
    const btnsCls  = isCart ? "cart-buttons" : "wishlist-buttons";

    lista.forEach((p, index) => {
      const prezzo = (Number(p.prezzo) || 0).toFixed(2);
      const taglia = p.taglia ? `<p>Größe: ${p.taglia}</p>` : "";
      const actionHTML = isCart
        ? `<a href="/product?id=${encodeURIComponent(p.id)}" class="btn-small">🔎 Details</a>
           <button class="btn-small danger" data-remove="${index}">❌ Entfernen</button>`
        : `<button class="btn-small" data-move="${index}">🛒 In den Warenkorb</button>
           <button class="btn-small danger" data-remove="${index}">❌ Entfernen</button>`;

      const el = document.createElement("div");
      el.className = itemCls;
      el.innerHTML = `
        <img src="${p.immagine}" alt="${p.nome}">
        <div class="${infoCls}">
          <h3>${p.nome}</h3>
          <p>€ ${prezzo}</p>
          ${taglia}
        </div>
        <div class="${btnsCls}">
          ${actionHTML}
        </div>
      `;
      container.appendChild(el);
    });

    // Rimuovi
    container.querySelectorAll("[data-remove]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.remove);
        lista.splice(idx, 1);
        localStorage.setItem(key, JSON.stringify(lista));
        mostraListaStorage(key, containerId);
        mostraToast("❌ Entfernt");
      });
    });

    // Sposta da wishlist a cart
    if (!isCart) {
      container.querySelectorAll("[data-move]").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.move);
          const entry = lista[idx];
          const cart = safeGetLocalJSON("cart", []);
          cart.push(entry);
          localStorage.setItem("cart", JSON.stringify(cart));
          mostraToast("🛒 Zum Warenkorb hinzugefügt");
        });
      });
    }
  }
// ===================================================
// 🛍️ Shop: caricamento prodotti + Drawer categorie
// ===================================================

// Helper robusto per leggere la categoria del prodotto
function getProdCategory(p) {
  if (!p) return "";
  if (typeof p.categoria === "string") return p.categoria;
  return (p.category || p.tipo || "").toString();
}

// Carica e renderizza le card dei prodotti, con filtro opzionale
window.caricaProdotti = function caricaProdotti(endpoint, containerId, categoria = "Alle") {
  const container = document.getElementById(containerId);
  if (!container) return;

  fetch(`/api/${endpoint}`)
    .then(r => r.json())
    .then(prodotti => {
      container.innerHTML = "";

      if (categoria && categoria !== "Alle") {
        prodotti = prodotti.filter(p => (getProdCategory(p) || "").toLowerCase() === categoria.toLowerCase());
      }

      if (!Array.isArray(prodotti) || prodotti.length === 0) {
        container.innerHTML = "<p>Keine Produkte für diese Kategorie gefunden.</p>";
        return;
      }

      prodotti.forEach(p => {
        const pid = p._id || p.id;
        const prezzoNum = Number(p.prezzo) || 0;
        const taglieArr = Array.isArray(p.taglie)
          ? p.taglie
          : (p.taglie ? String(p.taglie).split(",").map(s => s.trim()).filter(Boolean) : []);

        const card = document.createElement("div");
        card.className = "card";
        card.innerHTML = `
          <img src="${p.immagine}" alt="${p.nome}" class="prodotto-link" style="cursor:pointer">
          <h3>${p.nome}</h3>
          <p class="prezzo">€ ${prezzoNum.toFixed(2)}</p>
          <select id="taglia-${pid}">
            <option value="">Größe wählen</option>
            ${taglieArr.map(t => `<option value="${t}">${t}</option>`).join("")}
          </select>
          <div class="card-buttons">
            <button class="wishlist-btn">❤️</button>
            <button class="cart-btn">🛒</button>
          </div>
        `;
        container.appendChild(card);

        // click immagine → dettaglio prodotto
        card.querySelector(".prodotto-link").addEventListener("click", () => {
          window.location.href = `/product?id=${encodeURIComponent(pid)}`;
        });

        // azioni
        card.querySelector(".wishlist-btn").addEventListener("click", () => {
          const taglia = document.getElementById(`taglia-${pid}`).value;
          if (!taglia) return mostraToast("⚠️ Bitte Größe wählen");
          aggiungiAWishlist({ ...p, id: pid, prezzo: prezzoNum, taglia });
        });

        card.querySelector(".cart-btn").addEventListener("click", () => {
          const taglia = document.getElementById(`taglia-${pid}`).value;
          if (!taglia) return mostraToast("⚠️ Bitte Größe wählen");
          aggiungiACarrello({ ...p, id: pid, prezzo: prezzoNum, taglia });
        });
      });
    })
    .catch(() => {
      container.innerHTML = "<p>Fehler beim Laden der Produkte.</p>";
    });
};

// Drawer categorie laterale (unico modo di filtrare, desktop + mobile)
window.setupCategorieDrawer = function setupCategorieDrawer() {
  // evita doppie istanze
  if (document.querySelector(".cat-toggle")) return;

  // Determina set di categorie per pagina
  const isUomo  = location.pathname.includes("shop-uomo");
  const isDonna = location.pathname.includes("shop-donna");

  // Se non siamo in una pagina shop, esci
  if (!isUomo && !isDonna) return;

  const CATEGORIE = isDonna
    ? ["Alle","Kleider","Jacken","Röcke","Hosen","T-Shirts","Blusen","Tops"]
    : ["Alle","Anzüge","Jacken","Hemden","Hosen","Shorts","T-Shirts"];

  // Toggle button (burger "Kategorien")
  const toggle = document.createElement("button");
  toggle.className = "cat-toggle";
  toggle.type = "button";
  toggle.textContent = "Kategorien";
  document.body.appendChild(toggle);

  // Drawer a sinistra con i bottoni categoria
  const drawer = document.createElement("aside");
  drawer.className = "cat-drawer";
  drawer.innerHTML = `
   
    <div class="categorie-bar">
      ${CATEGORIE.map(c => `<button type="button" data-categoria="${c}">${c}</button>`).join("")}
    </div>
  `;
  document.body.appendChild(drawer);

  // Usa l'overlay della navbar (se non esiste, crealo)
  let overlay = document.querySelector(".nav-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "nav-overlay";
    document.body.appendChild(overlay);
  }

  // utilità apertura/chiusura
  const open = () => {
    drawer.classList.add("active");
    overlay.classList.add("active");
    toggle.classList.add("open");    // la X la gestisce il CSS .cat-toggle.open::before
    document.documentElement.classList.add("no-scroll");
  };
  const close = () => {
    drawer.classList.remove("active");
    overlay.classList.remove("active");
    toggle.classList.remove("open");
    document.documentElement.classList.remove("no-scroll");
  };

  toggle.addEventListener("click", () => {
    if (drawer.classList.contains("active")) close(); else open();
  });
  overlay.addEventListener("click", close);

  // click su una categoria → filtra, chiudi e scroll top
  drawer.querySelectorAll(".categorie-bar button").forEach(btn => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.categoria;
      if (isUomo) {
        caricaProdotti("uomo", "prodottiUomo", cat);
      } else if (isDonna) {
        caricaProdotti("donna", "prodottiDonna", cat);
      }
      close();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  // Chiudi cliccando fuori dal drawer (qualunque punto della pagina)
function onOutsideClick(e) {
  // se il drawer non è aperto, ignora
  if (!drawer.classList.contains("active")) return;
  // se il click è dentro al drawer o sul bottone toggle, non chiudere
  if (drawer.contains(e.target) || toggle.contains(e.target)) return;
  close();
}

// cattura click/touch ovunque nella pagina
document.addEventListener("click", onOutsideClick, true);
document.addEventListener("touchstart", onOutsideClick, true);

// opzionale: ESC chiude
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && drawer.classList.contains("active")) close();
});

// evita che i click dentro il drawer “escano” e lo chiudano
drawer.addEventListener("click", (e) => e.stopPropagation(), true);
};

// Inizializzazioni per le pagine shop (chiama SOLO qui, NON dentro initNavbarAndUI)
if (window.location.pathname.includes("shop-uomo")) {
  caricaProdotti("uomo", "prodottiUomo", "Alle");
  setupCategorieDrawer();
}
if (window.location.pathname.includes("shop-donna")) {
  caricaProdotti("donna", "prodottiDonna", "Alle");
  setupCategorieDrawer();
}
  // ===================================================
  // 🧾 Pagina prodotto singolo
  // ===================================================
  function mountPages() {
    const pathname = window.location.pathname;

    if (pathname.includes("wishlist")) mostraListaStorage("wishlist", "wishlistContainer");
    if (pathname.includes("cart"))     mostraListaStorage("cart", "cartContainer");

    if (pathname.includes("shop-uomo")) {
      caricaProdotti("uomo", "prodottiUomo");
    }
    if (pathname.includes("shop-donna")) {
      caricaProdotti("donna", "prodottiDonna");
    }

    // Cart → checkout
    if (pathname.includes("cart")) {
      document.getElementById("checkoutBtn")?.addEventListener("click", () => {
        const cart = safeGetLocalJSON("cart", []);
        if (!cart.length) return mostraToast("⚠️ Il carrello è vuoto");
        window.location.href = "/checkout";
      });
    }

    // Prodotto
    if (pathname.includes("product")) {
      const params   = new URLSearchParams(location.search);
      const id       = params.get("id");
      const imageBox = document.getElementById("productImage");
      const nameEl   = document.getElementById("productName");
      const priceEl  = document.getElementById("productPrice");
      const selectEl = document.getElementById("taglia");
      const btnCart  = document.getElementById("btnCarrello");
      const btnWish  = document.getElementById("btnWishlist");

      (async () => {
        if (!id) { mostraToast("❌ Prodotto non specificato"); return; }
        try {
          const res = await fetch(`/api/prodotti/${encodeURIComponent(id)}`);
          if (!res.ok) throw new Error("404");
          const p = await res.json();

          if (imageBox) imageBox.innerHTML = `<img src="${p.immagine || "/images/placeholder.png"}" alt="${p.nome || "Prodotto"}">`;
          if (nameEl)   nameEl.textContent  = p.nome || "Prodotto";
          if (priceEl)  priceEl.textContent = `€ ${(Number(p.prezzo)||0).toFixed(2)}`;

          const taglieArr = Array.isArray(p.taglie)
            ? p.taglie
            : (p.taglie ? String(p.taglie).split(",").map(s => s.trim()).filter(Boolean) : []);

          if (selectEl) {
            selectEl.innerHTML = `<option disabled selected>Wähle eine Größe</option>` +
              taglieArr.map(t => `<option value="${t}">${t}</option>`).join("");
          }

          btnWish && (btnWish.onclick = () => {
            const taglia = selectEl?.value || "";
            if (!taglia) return mostraToast("⚠️ Bitte Größe wählen");
            aggiungiAWishlist({ ...p, id: p._id || p.id, taglia, prezzo: Number(p.prezzo)||0 });
          });

          btnCart && (btnCart.onclick = () => {
            const taglia = selectEl?.value || "";
            if (!taglia) return mostraToast("⚠️ Bitte Größe wählen");
            aggiungiACarrello({ ...p, id: p._id || p.id, taglia, prezzo: Number(p.prezzo)||0 });
          });
        } catch {
          mostraToast("❌ Prodotto non trovato");
        }
      })();
    }

    // Checkout (identico alla tua logica precedente)
    if (pathname.includes("checkout")) {
      const cart = safeGetLocalJSON("cart", []);
      const utente = safeGetLocalJSON("utente", {});
      const riepilogo = document.getElementById("riepilogoProdotti");
      const costoSpedizione = document.getElementById("costoSpedizione");
      const totaleOrdine = document.getElementById("totaleOrdine");
      const formIndirizzo = document.getElementById("formIndirizzo");
      const usaAltroIndirizzo = document.getElementById("usaAltroIndirizzo");
      const indirizzoBox = document.getElementById("indirizzoSalvato");
      const testoIndirizzo = document.getElementById("testoIndirizzoSalvato");

      let subtotal = 0;
      riepilogo && (riepilogo.innerHTML = "");
      cart.forEach(p => {
        subtotal += Number(p.prezzo) || 0;
        riepilogo && (riepilogo.innerHTML += `<p>${p.nome} - € ${(Number(p.prezzo)||0).toFixed(2)}</p>`);
      });

      function aggiornaTotale(nazione = "germania") {
        let spedizione = 5;
        if (nazione === "rostock") spedizione = 4;
        else if (nazione === "estero") spedizione = 25;
        costoSpedizione && (costoSpedizione.textContent = spedizione.toFixed(2));
        totaleOrdine && (totaleOrdine.textContent = (subtotal + spedizione).toFixed(2));
      }

      function mostraIndirizzoSalvato() {
        if (utente?.indirizzoSpedizione) {
          const { nome, indirizzo, citta, cap, nazione } = utente.indirizzoSpedizione;
          testoIndirizzo && (testoIndirizzo.innerText = `${nome}, ${indirizzo}, ${cap} ${citta}, ${nazione}`);
          indirizzoBox && (indirizzoBox.style.display = "block");
          aggiornaTotale(nazione);
        } else {
          indirizzoBox && (indirizzoBox.style.display = "none");
        }
      }

      if (utente?.indirizzoSpedizione) {
        const { nome, indirizzo, citta, cap, nazione } = utente.indirizzoSpedizione;
        setValue("nomeCompleto", nome);
        setValue("indirizzo", indirizzo);
        setValue("citta", citta);
        setValue("cap", cap);
        setValue("nazione", nazione);
        formIndirizzo && (formIndirizzo.style.display = "none");
      }
      mostraIndirizzoSalvato();

      usaAltroIndirizzo?.addEventListener("change", (e) => {
        formIndirizzo && (formIndirizzo.style.display = e.target.checked ? "block" : "none");
      });

      document.getElementById("salvaIndirizzoBtn")?.addEventListener("click", () => {
        const nome = getValue("nomeCompleto");
        const indirizzo = getValue("indirizzo");
        const citta = getValue("citta");
        const cap = getValue("cap");
        const nazione = getSelectValue("nazione");
        if (!nome || !indirizzo || !citta || !cap) return mostraToast("⚠️ Bitte alle Felder ausfüllen, bevor Sie speichern");
        if (!utente) return mostraToast("⚠️ Zum Speichern der Adresse musst du eingeloggt sein");

        utente.indirizzoSpedizione = { nome, indirizzo, citta, cap, nazione };
        localStorage.setItem("utente", JSON.stringify(utente));
        mostraIndirizzoSalvato();
        mostraToast("✅ Adresse erfolgreich gespeichert");
        formIndirizzo && (formIndirizzo.style.display = "none");
        usaAltroIndirizzo && (usaAltroIndirizzo.checked = false);
      });

      document.getElementById("eliminaIndirizzoSalvato")?.addEventListener("click", () => {
        if (utente?.indirizzoSpedizione) delete utente.indirizzoSpedizione;
        localStorage.setItem("utente", JSON.stringify(utente));
        indirizzoBox && (indirizzoBox.style.display = "none");
        formIndirizzo && (formIndirizzo.style.display = "block");
        mostraToast("ℹ️ Adresse entfernt");
      });

      document.getElementById("btnProcediPagamento")?.addEventListener("click", async () => {
        let nome, indirizzo, citta, cap, nazione;
        if (usaAltroIndirizzo?.checked || !utente?.indirizzoSpedizione) {
          nome = getValue("nomeCompleto");
          indirizzo = getValue("indirizzo");
          citta = getValue("citta");
          cap = getValue("cap");
          nazione = getSelectValue("nazione");
          if (!nome || !indirizzo || !citta || !cap) return mostraToast("⚠️ Bitte alle Felder ausfüllen");
        } else {
          ({ nome, indirizzo, citta, cap, nazione } = utente.indirizzoSpedizione);
        }

        const email = utente?.email || "ospite";
        const indirizzoObj = { nome, indirizzo, citta, cap, nazione };

        try {
          const res = await fetch("/api/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: cart, email, indirizzo: indirizzoObj })
          });
          const data = await res.json();
          if (data.url) {
            localStorage.setItem("checkoutData", JSON.stringify(indirizzoObj));
            window.location.href = data.url;
          } else {
            mostraToast("❌ Fehler beim Bezahlvorgang");
          }
        } catch {
          mostraToast("❌ Fehler beim Bezahlvorgang");
        }
      });

      document.getElementById("nazione")?.addEventListener("change", () => {
        aggiornaTotale(getSelectValue("nazione"));
      });

      aggiornaTotale();
    }

    // Register
    if (pathname.includes("register")) {
      const form = document.getElementById("registerForm");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nome = getValue("nome");
        const cognome = getValue("cognome");
        const telefono = getValue("telefono");
        const email = getValue("email");
        const password = getValue("password");
        const confermaPassword = getValue("confermaPassword");
        if (!nome || !cognome || !telefono || !email || !password || !confermaPassword) {
          return mostraToast("⚠️ Bitte füllen Sie alle Felder aus");
        }
        if (password !== confermaPassword) return mostraToast("❌ Die Passwörter stimmen nicht überein");

        try {
          const res = await fetch("/api/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nome, cognome, telefono, email, password })
          });
          const data = await res.json();
          if (!res.ok || !data.success || !data.utente) {
            return mostraToast(data.message || "❌ Registrierung fehlgeschlagen");
          }
          localStorage.setItem("utente", JSON.stringify(data.utente));
          mostraToast("✅ Registrierung erfolgreich");
          setTimeout(() => { window.location.href = "/"; }, 1000);
        } catch {
          mostraToast("❌ Fehler bei der Registrierung");
        }
      });
    }

    // Login
    if (pathname.includes("login")) {
      const form = document.getElementById("loginForm");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = getValue("username");
        const password = getValue("password");
        if (!email || !password) return mostraToast("⚠️ Bitte E-Mail und Passwort eingeben");

        try {
          const res = await fetch("/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (!res.ok || !data.success || !data.utente) {
            return mostraToast(data.message || "❌ Login fehlgeschlagen");
          }
          localStorage.setItem("utente", JSON.stringify(data.utente));
          mostraToast("✅ Login erfolgreich");
          setTimeout(() => { window.location.href = "/"; }, 800);
        } catch {
          mostraToast("❌ Fehler beim Login");
        }
      });
    }

    // Footer (sempre)
    const footer = document.createElement("footer");
    footer.innerHTML = `
      <div class="footer-container">
        <div class="footer-col">
          <h4>MyShop</h4>
          <p>Italienische Mode mit europäischem Stil</p>
        </div>
        <div class="footer-col">
          <h4>Rechtliches</h4>
          <ul>
            <li><a href="/termini">Allgemeine Geschäftsbedingungen (AGB)</a></li>
            <li><a href="/privacy">Datenschutzerklärung</a></li>
            <li><a href="/cookie">Cookie-Richtlinie</a></li>
            <li><a href="/recesso">Widerrufsrecht</a></li>
            <li><a href="/impressum">Impressum</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Informationen</h4>
          <ul>
            <li><a href="/chi-siamo">Über uns</a></li>
            <li><a href="/contatti">Kontakt</a></li>
            <li><a href="/faq">FAQ</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Sichere Zahlungen</h4>
          <img src="/images/payments.png" alt="Zahlungsmethoden" style="width: 100px; margin-top: 0.5rem;" />
          <p style="margin-top: 0.5rem;">SSL & Stripe schützen jede Transaktion</p>
        </div>
      </div>
      <p class="footer-copy">&copy; 2025 MyShop – Alle Rechte vorbehalten</p>
    `;
    document.body.appendChild(footer);
  }

  // ===================================================
  // 🔧 Utilità
  // ===================================================
  function doLogout(e) {
    e?.preventDefault?.();
    (async () => {
      try {
        await fetch("/api/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }});
      } catch {}
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
      mostraToast?.("👋 Abmeldung erfolgreich");
      setTimeout(() => window.location.href = "/", 600);
    })();
  }
  function safeGetLocalJSON(key, def = null) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : def; }
    catch { return def; }
  }
  function setValue(id, val) { const el = document.getElementById(id); if (el) el.value = val; }
  function getValue(id) { return (document.getElementById(id)?.value || "").trim(); }
  function getSelectValue(id) { const el = document.getElementById(id); return el ? el.value : ""; }
});