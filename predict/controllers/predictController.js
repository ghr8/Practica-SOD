// controllers/predictController.js
const { getModelInfo, predict } = require("../services/tfModelService");
const Prediction = require("../models/Prediction"); // ← AÑADIDO

function health(req, res) {
  res.json({
    status: "ok",
    service: "predict"
  });
}

function ready(req, res) {
  const info = getModelInfo();
  if (!info.ready) {
    return res.status(503).json({
      ready: false,
      modelVersion: info.modelVersion,
      message: "Model is still loading"
    });
  }
  res.json({
    ready: true,
    modelVersion: info.modelVersion
  });
}

async function doPredict(req, res) {
  const start = Date.now();
  try {
    const info = getModelInfo();
    if (!info.ready) {
      return res.status(503).json({
        error: "Model not ready",
        ready: false
      });
    }

    const { features, meta } = req.body;
    
    if (!features) {
      return res.status(400).json({ error: "Missing features" });
    }

    if (!meta || typeof meta !== "object") {
      return res.status(400).json({ error: "Missing meta object" });
    }

    const { featureCount, dataId } = meta; // ← MODIFICADO: extraer dataId
    
    if (featureCount !== info.inputDim) {
      return res.status(400).json({
        error: `featureCount must be ${info.inputDim}, received ${featureCount}`
      });
    }

    if (!Array.isArray(features) || features.length !== info.inputDim) {
      return res.status(400).json({
        error: `features must be an array of ${info.inputDim} numbers`
      });
    }

    // Hacer la predicción
    const predictionValue = await predict(features);
    const latencyMs = Date.now() - start;
    const timestamp = new Date();

    // ========== AÑADIDO: Guardar en MongoDB ==========
    let predictionId = null;
    try {
      const predictionDoc = new Prediction({
        dataId: dataId || "unknown",
        features: features,
        prediction: predictionValue,
        latencyMs: latencyMs,
        modelVersion: info.modelVersion,
        timestamp: timestamp
      });
      
      const saved = await predictionDoc.save();
      predictionId = saved._id.toString();
      
      console.log(`[PREDICT] ✓ Guardado en MongoDB: ${predictionId}`);
    } catch (saveErr) {
      console.error("[PREDICT] ⚠️  Error al guardar en MongoDB:", saveErr.message);
      // No fallar la petición si falla el guardado
    }
    // ================================================

    res.status(201).json({
      predictionId: predictionId, // ← MODIFICADO: ya no es null
      prediction: predictionValue,
      timestamp: timestamp.toISOString(),
      latencyMs
    });

  } catch (err) {
    console.error("[PREDICT] Error en /predict:", err);
    res.status(500).json({ error: "Internal error" });
  }
}

module.exports = {
  health,
  ready,
  doPredict
};