// migrate-prodotti.js
const mongoose = require("mongoose");
const fs = require("fs").promises;
const path = require("path");
const Prodotto = require("./models/prodotto");

const MONGO_URI = "mongodb+srv://cristinistif000:Stif1503@cluster0.nqnwyyz.mongodb.net/myshop?retryWrites=true&w=majority&appName=Cluster0";

async function migrate() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ Connesso a MongoDB");

    const DATA_DIR = path.join(__dirname, "public", "data");
    const FILE_UOMO = path.join(DATA_DIR, "uomo.json");
    const FILE_DONNA = path.join(DATA_DIR, "donna.json");

    // leggi JSON
    const uomo = JSON.parse(await fs.readFile(FILE_UOMO, "utf8"));
    const donna = JSON.parse(await fs.readFile(FILE_DONNA, "utf8"));

    // svuota la collezione prodotti (così eviti duplicati)
    await Prodotto.deleteMany({});
    console.log("🗑️ Prodotti precedenti eliminati");

    // prepara prodotti
    const prodotti = [
      ...uomo.map(p => ({ ...p, categoria: "uomo" })),
      ...donna.map(p => ({ ...p, categoria: "donna" })),
    ];

    // salva in MongoDB
    await Prodotto.insertMany(prodotti);
    console.log(`✅ Importati ${prodotti.length} prodotti in MongoDB`);

    process.exit(0);
  } catch (err) {
    console.error("❌ Errore migrazione:", err);
    process.exit(1);
  }
}

migrate();