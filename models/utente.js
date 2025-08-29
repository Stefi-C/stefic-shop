const mongoose = require("mongoose");

const utenteSchema = new mongoose.Schema(
  {
    nome: { type: String, required: true, trim: true },
    cognome: { type: String, trim: true, default: "" },
    telefono: { type: String, trim: true, default: "" },
    email: {
      type: String,
      required: true,
      unique: true,   // 👈 basta questo, crea già l’indice unico
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 6 },
    ruolo: {
      type: String,
      enum: ["utente", "admin"],
      default: "utente",
    },
  },
  {
    timestamps: true,
  }
);

// ❌ RIMOSSO utenteSchema.index({ email: 1 });

module.exports = mongoose.model("Utente", utenteSchema);