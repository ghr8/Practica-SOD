// server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const acquireRoutes = require("./routes/acquireRoutes");

const app = express();
const PORT = process.env.PORT || 3003; // Puerto interno del contenedor
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/acquire_db";

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Rutas - Montadas directamente sin prefijo /api para cumplir con el contrato
// Base: http://acquire:3001
// GET /health
// POST /data
app.use("/", acquireRoutes);

// Ruta raíz - Info del servicio
app.get("/", (req, res) => {
  res.json({
    service: "acquire",
    version: "1.0.0",
    status: "running",
    description: "Servicio de adquisición de datos para predicción de consumo energético",
    endpoints: {
      health: "GET /health - Health check del servicio",
      ready: "GET /ready - Readiness check del servicio",
      acquire: "POST /data - Adquiere datos y genera features para el modelo"
    },
    contract: {
      features_order: [
        "consumo_t",
        "consumo_t-1", 
        "consumo_t-2",
        "hora",
        "dia_semana",
        "mes",
        "dia_mes"
      ],
      feature_count: 7,
      scaler_version: "v1"
    }
  });
});

// Manejo de errores 404
app.use((req, res) => {
  res.status(404).json({
    error: "Not Found",
    path: req.path,
    message: "El endpoint solicitado no existe"
  });
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error("[SERVER ERROR]", err);
  res.status(err.statusCode || 500).json({
    error: "Internal Server Error",
    message: err.message
  });
});

/**
 * Función para iniciar el servidor
 */
async function startServer() {
  try {
    // Conectar a MongoDB con opciones recomendadas
    console.log("Conectando a MongoDB...");
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    console.log("✓ MongoDB conectado exitosamente");
    
    // Iniciar servidor Express
    app.listen(PORT, () => {
      console.log("\n" + "=".repeat(60));
      console.log("  ACQUIRE SERVICE - RUNNING");
      console.log("=".repeat(60));
      console.log(`  Puerto:          ${PORT}`);
      console.log(`  URL Local:       http://localhost:${PORT}`);
      console.log(`  MongoDB:         ${MONGODB_URI}`);
      console.log("─".repeat(60));
      console.log("  Endpoints disponibles:");
      console.log(`    GET  /health    → Health check`);
      console.log(`    GET  /ready     → Readiness check`);
      console.log(`    POST /data      → Adquirir datos y generar features`);
      console.log("=".repeat(60) + "\n");
    });
  } catch (error) {
    console.error("\n" + "=".repeat(60));
    console.error("  ERROR AL INICIAR EL SERVIDOR");
    console.error("=".repeat(60));
    console.error("  Mensaje:", error.message);
    console.error("─".repeat(60));
    console.error("  Posibles causas:");
    console.error("    • MongoDB no está corriendo");
    console.error("    • La URI de MongoDB es incorrecta");
    console.error("    • El puerto", PORT, "ya está en uso");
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

// Manejo de errores no capturados
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Iniciar el servidor
startServer();

module.exports = app;