// models/prodotto.js
const mongoose = require("mongoose");

const ProdottoSchema = new mongoose.Schema(
  {
    nome:      { type: String, required: true, trim: true },
    prezzo:    { type: Number, required: true, min: 0 },
    immagine:  { type: String, default: "" },
    taglie:    { type: [String], default: [] },
    categoria: { type: String, enum: ["uomo", "donna"], required: true },

    // opzionale: per collegare prodotti importati dai vecchi JSON
    legacyId:  { type: Number, index: true }
  },
  { timestamps: true } // createdAt / updatedAt
);

// ricerche più veloci per categoria+nome
ProdottoSchema.index({ categoria: 1, nome: 1 });

module.exports = mongoose.model("Prodotto", ProdottoSchema);