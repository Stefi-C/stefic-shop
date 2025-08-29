const mongoose = require("mongoose");

const ordineSchema = new mongoose.Schema({
  utenteEmail: { 
    type: String, 
    required: true, 
    trim: true, 
    lowercase: true 
  },
  prodotti: [
    {
      id: { type: Number, required: true },
      nome: { type: String, required: true },
      prezzo: { type: Number, required: true },
      taglia: { type: String, default: "Taglia unica" },
      quantita: { type: Number, default: 1, min: 1 },
      immagine: { type: String, default: "" }
    }
  ],
  totale: { type: Number, required: true },

  // 🔹 Nuovo: indirizzo di spedizione
  indirizzo: {
    nome: String,
    indirizzo: String,
    citta: String,
    cap: String,
    nazione: String
  },

  // 🔹 Nuovo: stato dell’ordine
  stato: {
    type: String,
    default: "in corso", // altri stati: "spedito", "annullato", "rimborsato"
    enum: ["in corso", "spedito", "annullato", "rimborsato"]
  },

  data: { type: Date, default: Date.now }
});

// Crea l'indice per ricerche rapide per utente
ordineSchema.index({ utenteEmail: 1, data: -1 });

module.exports = mongoose.model("Ordine", ordineSchema);