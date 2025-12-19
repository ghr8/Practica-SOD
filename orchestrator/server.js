// server.js - Orchestrator
const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

const ACQUIRE_URL = process.env.ACQUIRE_URL || "http://localhost:3003";
const PREDICT_URL = process.env.PREDICT_URL || "http://localhost:3002";

// Middlewares
app.use(cors());
app.use(express.json());

// Logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ============================================
// HEALTH CHECK
// ============================================
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "orchestrator"
  });
});

// ============================================
// ENDPOINT PRINCIPAL: /run
// ============================================
app.post("/run", async (req, res) => {
  try {
    console.log("[ORCHESTRATOR] Iniciando flujo /run...");
    
    // PASO 1: Llamar a Acquire
    console.log("[ORCHESTRATOR] → Llamando a Acquire:", `${ACQUIRE_URL}/data`);
    
    const acquireResponse = await fetch(`${ACQUIRE_URL}/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });

    if (!acquireResponse.ok) {
      const errorText = await acquireResponse.text();
      console.error("[ORCHESTRATOR] ✗ Acquire falló:", acquireResponse.status, errorText);
      return res.status(502).json({
        error: "Bad gateway: error from Acquire service",
        details: `Acquire returned ${acquireResponse.status}`,
        timestamp: new Date().toISOString()
      });
    }

    const acquireData = await acquireResponse.json();
    console.log("[ORCHESTRATOR] ✓ Acquire OK:", {
      dataId: acquireData.dataId,
      featureCount: acquireData.featureCount
    });

    // Validar que tenemos dataId y features
    if (!acquireData.dataId || !acquireData.features) {
      console.error("[ORCHESTRATOR] ✗ Formato inválido de Acquire");
      return res.status(502).json({
        error: "Bad gateway: invalid response from Acquire",
        timestamp: new Date().toISOString()
      });
    }

    // ========== CAMBIO CRÍTICO ==========
    // Features ya viene como array de números desde Acquire
    // [consumo_t, consumo_t-1, consumo_t-2, hora, dia_semana, mes, dia_mes]
    const featuresArray = acquireData.features;
    
    console.log("[ORCHESTRATOR] Features recibidas:", featuresArray);

    // Validar que es un array de 7 números
    if (!Array.isArray(featuresArray)) {
      console.error("[ORCHESTRATOR] ✗ Features no es un array");
      return res.status(502).json({
        error: "Bad gateway: features must be an array",
        timestamp: new Date().toISOString()
      });
    }

    if (featuresArray.length !== 7) {
      console.error("[ORCHESTRATOR] ✗ Features debe tener 7 elementos, tiene:", featuresArray.length);
      return res.status(502).json({
        error: "Bad gateway: features must have 7 elements",
        received: featuresArray.length,
        timestamp: new Date().toISOString()
      });
    }

    // Validar que todos los valores son números válidos
    if (featuresArray.some(val => typeof val !== 'number' || !isFinite(val))) {
      console.error("[ORCHESTRATOR] ✗ Features contienen valores no numéricos");
      return res.status(502).json({
        error: "Bad gateway: invalid feature values from Acquire",
        timestamp: new Date().toISOString()
      });
    }

    // PASO 2: Llamar a Predict
    console.log("[ORCHESTRATOR] → Llamando a Predict:", `${PREDICT_URL}/predict`);
    
    const predictResponse = await fetch(`${PREDICT_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        features: featuresArray,
        meta: {
          featureCount: 7,
          dataId: acquireData.dataId,
          source: "orchestrator"
        }
      })
    });

    if (!predictResponse.ok) {
      const errorText = await predictResponse.text();
      console.error("[ORCHESTRATOR] ✗ Predict falló:", predictResponse.status, errorText);
      return res.status(502).json({
        error: "Bad gateway: error from Predict service",
        details: `Predict returned ${predictResponse.status}`,
        timestamp: new Date().toISOString()
      });
    }

    const predictData = await predictResponse.json();
    console.log("[ORCHESTRATOR] ✓ Predict OK:", {
      predictionId: predictData.predictionId,
      prediction: predictData.prediction
    });

    // PASO 3: Devolver resultado según contrato
    console.log("[ORCHESTRATOR] ✓ Flujo completado exitosamente");
    
    res.status(200).json({
      dataId: acquireData.dataId,
      predictionId: predictData.predictionId,
      prediction: predictData.prediction,
      timestamp: predictData.timestamp || new Date().toISOString()
    });

  } catch (error) {
    console.error("[ORCHESTRATOR] ✗ Error inesperado:", error);
    
    res.status(500).json({
      error: "Internal server error",
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// ============================================
// RUTA RAÍZ
// ============================================
app.get("/", (req, res) => {
  res.json({
    service: "orchestrator",
    version: "1.0.0",
    status: "running",
    endpoints: {
      health: "GET /health",
      run: "POST /run"
    },
    connections: {
      acquire: ACQUIRE_URL,
      predict: PREDICT_URL
    }
  });
});

// ============================================
// 404 Handler
// ============================================
app.use((req, res) => {
  res.status(404).json({
    error: "Not Found",
    path: req.path
  });
});

// ============================================
// INICIAR SERVIDOR
// ============================================
app.listen(PORT, () => {
  console.log("===========================================");
  console.log(`ORCHESTRATOR SERVICE`);
  console.log(`Server running on port ${PORT}`);
  console.log(`URL: http://localhost:${PORT}`);
  console.log(`Acquire: ${ACQUIRE_URL}`);
  console.log(`Predict: ${PREDICT_URL}`);
  console.log("===========================================");
});

module.exports = app;