// server.js
// Entry point del servicio PREDICT
require("dotenv").config();
const express = require("express");
const path = require("path");
const mongoose = require("mongoose"); 
const predictRoutes = require("./routes/predictRoutes");
const { initModel } = require("./services/tfModelService");

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MONGO_URI || "mongodb://mongo:27017/predict_db"; 

const app = express();
app.use(express.json());

// Servir la carpeta del modelo TFJS (model/model.json + pesos)
const modelDir = path.resolve(__dirname, "model");
app.use("/model", express.static(modelDir));

// Rutas del servicio PREDICT
app.use("/", predictRoutes);

// ========== AÑADIDO: Función de inicio ==========
async function startServer() {
  try {
    // 1. Conectar a MongoDB
    console.log("[PREDICT] Conectando a MongoDB...");
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    console.log("[PREDICT] ✓ MongoDB conectado");

    // 2. Iniciar servidor Express
    const server = app.listen(PORT, () => {
      const serverUrl = `http://localhost:${PORT}`;
      console.log("\n" + "=".repeat(60));
      console.log("  PREDICT SERVICE - RUNNING");
      console.log("=".repeat(60));
      console.log(`  Puerto:          ${PORT}`);
      console.log(`  URL Local:       ${serverUrl}`);
      console.log(`  MongoDB:         ${MONGO_URI}`);
      console.log("─".repeat(60));
      console.log("  Endpoints disponibles:");
      console.log(`    GET  /health   → Health check`);
      console.log(`    GET  /ready    → Readiness check`);
      console.log(`    POST /predict  → Hacer predicción`);
      console.log("=".repeat(60) + "\n");
    });

    // 3. Cargar modelo TensorFlow
    const serverUrl = `http://localhost:${PORT}`;
    await initModel(serverUrl);

  } catch (err) {
    console.error("\n" + "=".repeat(60));
    console.error("  ERROR AL INICIAR EL SERVIDOR");
    console.error("=".repeat(60));
    console.error("  Mensaje:", err.message);
    console.error("─".repeat(60));
    console.error("  Posibles causas:");
    console.error("    • MongoDB no está corriendo");
    console.error("    • La URI de MongoDB es incorrecta");
    console.error("    • Error al cargar el modelo TensorFlow");
    console.error("=".repeat(60) + "\n");
    process.exit(1);
  }
}

// Manejo de señales de cierre
process.on('SIGINT', async () => {
  console.log("\n\nCerrando servidor gracefully...");
  try {
    await mongoose.connection.close();
    console.log("✓ Conexión a MongoDB cerrada");
  } catch (err) {
    console.error("Error al cerrar MongoDB:", err.message);
  }
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log("\n\nRecibida señal SIGTERM, cerrando...");
  try {
    await mongoose.connection.close();
    console.log("✓ Conexión a MongoDB cerrada");
  } catch (err) {
    console.error("Error al cerrar MongoDB:", err.message);
  }
  process.exit(0);
});

// Iniciar el servidor
startServer();