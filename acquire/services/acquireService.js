// services/acquireService.js
const AcquireData = require('../models/AcquireData');

const KUNNA_URL = "https://openapi.kunna.es/data/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3NjM2NDEwNjB9.ixb4O5Jgk-e_oPMSsycpD7A_iGVqIl4Ijl2a_kLrT94";
const ALIAS = "6339651";

let serviceReady = true;

function getAcquireStatus() {
  return {
    ready: serviceReady,
    message: serviceReady ? "Acquire service ready" : "Acquire service not ready"
  };
}

async function fetchKunna(timeStart, timeEnd) {
  const url = KUNNA_URL;
  const headers = {
    "Content-Type": "application/json"
  };
  
  const body = {
    time_start: timeStart.toISOString(),
    time_end: timeEnd.toISOString(),
    filters: [
      { filter: "name", values: ["1d"] },
      { filter: "alias", values: [ALIAS] }
    ],
    limit: 100,
    count: false,
    order: "DESC"
  };

  console.log("[ACQUIRE] Fetching Kunna:", {
    timeStart: timeStart.toISOString(),
    timeEnd: timeEnd.toISOString()
  });

  const response = await fetch(url, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(`KUNNA_BAD_STATUS:${response.status}`);
  }

  const json = await response.json();
  const result = json.result;

  if (!result || !Array.isArray(result.columns) || !Array.isArray(result.values)) {
    throw new Error("KUNNA_INVALID_RESULT");
  }

  console.log("[ACQUIRE] Kunna response OK:", {
    columns: result.columns.length,
    rows: result.values.length
  });

  return result;
}

function calculateTimeRange(targetDate) {
  const target = new Date(targetDate);
  const hour = target.getHours();

  let predictionDate;
  if (hour >= 23) {
    predictionDate = new Date(target);
    predictionDate.setDate(predictionDate.getDate() + 1);
    predictionDate.setHours(0, 0, 0, 0);
  } else {
    predictionDate = new Date(target);
  }

  const timeEnd = new Date(predictionDate);
  timeEnd.setDate(timeEnd.getDate() - 1);
  timeEnd.setHours(23, 59, 59, 999);

  const timeStart = new Date(timeEnd);
  timeStart.setDate(timeStart.getDate() - 3);
  timeStart.setHours(0, 0, 0, 0);

  return {
    timeStart,
    timeEnd,
    predictionDate
  };
}

function processKunnaData(kunnaData) {
  const { columns, values } = kunnaData;
  
  const processed = values.map(row => {
    const obj = {};
    columns.forEach((col, idx) => {
      obj[col] = row[idx];
    });
    return obj;
  });

  console.log("[ACQUIRE] Processed data sample:", processed.slice(0, 2));
  return processed;
}

/**
 * Extrae features del array de datos procesados
 * DEBE DEVOLVER UN ARRAY DE 7 NÚMEROS: [consumo_t, consumo_t-1, consumo_t-2, hora, dia_semana, mes, dia_mes]
 */
function extractFeatures(processedData, predictionDate) {
  console.log("[ACQUIRE] Extracting features...");
  console.log("[ACQUIRE] Processed data count:", processedData.length);
  
  if (!processedData || processedData.length === 0) {
    console.warn("[ACQUIRE] No hay datos, devolviendo array de ceros");
    return [0, 0, 0, 0, 0, 0, 0];
  }

  // Extraer valores numéricos (buscar campo 'value' o similar)
  const values = processedData
    .map(row => {
      // Intentar varios nombres de campo comunes
      const val = row.value || row.consumption || row.power || row.energy;
      return parseFloat(val);
    })
    .filter(v => !isNaN(v));

  console.log("[ACQUIRE] Valores extraídos:", values.length);
  console.log("[ACQUIRE] Primeros valores:", values.slice(0, 5));

  if (values.length === 0) {
    console.warn("[ACQUIRE] No se pudieron extraer valores numéricos");
    return [0, 0, 0, 0, 0, 0, 0];
  }

  // Consumos: últimos 3 valores (t, t-1, t-2)
  const consumo_t = values[values.length - 1] || 0;
  const consumo_t_1 = values[values.length - 2] || 0;
  const consumo_t_2 = values[values.length - 3] || 0;

  // Extraer características temporales de predictionDate
  const hora = predictionDate.getHours();
  const dia_semana = predictionDate.getDay(); // 0=Domingo, 1=Lunes, ..., 6=Sábado
  const mes = predictionDate.getMonth() + 1; // 1-12
  const dia_mes = predictionDate.getDate(); // 1-31

  const features = [
    consumo_t,
    consumo_t_1,
    consumo_t_2,
    hora,
    dia_semana,
    mes,
    dia_mes
  ];

  console.log("[ACQUIRE] Features generadas:", features);
  console.log("[ACQUIRE] Features breakdown:");
  console.log("  - consumo_t:", consumo_t);
  console.log("  - consumo_t-1:", consumo_t_1);
  console.log("  - consumo_t-2:", consumo_t_2);
  console.log("  - hora:", hora);
  console.log("  - dia_semana:", dia_semana);
  console.log("  - mes:", mes);
  console.log("  - dia_mes:", dia_mes);

  // VALIDACIÓN CRÍTICA: asegurar que son 7 números
  if (features.length !== 7) {
    throw new Error(`Features debe tener 7 elementos, tiene ${features.length}`);
  }

  for (let i = 0; i < features.length; i++) {
    if (typeof features[i] !== 'number' || isNaN(features[i])) {
      throw new Error(`Feature ${i} no es un número válido: ${features[i]}`);
    }
  }

  return features;
}

/**
 * Persiste datos en MongoDB
 */
async function persistData(data) {
  try {
    const acquireData = new AcquireData(data);
    const saved = await acquireData.save();
    console.log("[ACQUIRE] Datos guardados en MongoDB:", saved._id);
    return saved;
  } catch (error) {
    console.error("[ACQUIRE] Error guardando en MongoDB:", error);
    throw new Error(`MongoDB save failed: ${error.message}`);
  }
}

async function acquireData(targetDate) {
  try {
    console.log("\n========================================");
    console.log("[ACQUIRE] Iniciando adquisición de datos");
    console.log("========================================");
    
    // 1. Calcular rango de tiempo
    const { timeStart, timeEnd, predictionDate } = calculateTimeRange(targetDate);
    
    console.log("[ACQUIRE] Target date:", targetDate.toISOString());
    console.log("[ACQUIRE] Prediction date:", predictionDate.toISOString());
    console.log("[ACQUIRE] Time range:", {
      start: timeStart.toISOString(),
      end: timeEnd.toISOString()
    });

    // 2. Obtener datos de Kunna
    const kunnaData = await fetchKunna(timeStart, timeEnd);
    
    console.log("[ACQUIRE] Datos obtenidos de Kunna:", {
      columns: kunnaData.columns,
      rowCount: kunnaData.values.length
    });

    // 3. Procesar datos
    const processedData = processKunnaData(kunnaData);

    // 4. Extraer features para el modelo (ARRAY de 7 números)
    const features = extractFeatures(processedData, predictionDate);

    // VALIDACIÓN FINAL antes de guardar
    if (!Array.isArray(features)) {
      throw new Error("Features debe ser un array");
    }

    if (features.length !== 7) {
      throw new Error(`Features debe tener 7 elementos, tiene ${features.length}`);
    }

    // 5. Guardar en MongoDB
    const saved = await persistData({
      targetDate,
      predictionDate,
      timeRange: {
        start: timeStart,
        end: timeEnd
      },
      rawData: processedData,
      features
    });

    console.log("[ACQUIRE] ✓ Proceso completado exitosamente");
    console.log("[ACQUIRE] DataId:", saved._id.toString());

    // 6. Devolver respuesta según especificación del contrato
    const response = {
      dataId: saved._id.toString(),
      features: features, // Array de 7 números
      featureCount: 7,
      scalerVersion: "v1",
      createdAt: saved.createdAt || new Date().toISOString()
    };

    console.log("[ACQUIRE] Response:", JSON.stringify(response, null, 2));
    console.log("========================================\n");

    return response;

  } catch (error) {
    console.error("\n========================================");
    console.error("[ACQUIRE] ✗ ERROR:", error.message);
    console.error("========================================\n");
    
    // Determinar tipo de error para códigos HTTP apropiados
    if (error.message.includes('KUNNA_BAD_STATUS')) {
      error.statusCode = 502; // Bad Gateway
    } else if (error.message.includes('KUNNA_TIMEOUT')) {
      error.statusCode = 504; // Gateway Timeout
    } else if (error.message.includes('MongoDB')) {
      error.statusCode = 500; // Internal Server Error
    } else {
      error.statusCode = 500;
    }
    
    throw error;
  }
}

module.exports = {
  getAcquireStatus,
  acquireData,
  fetchKunna,
  calculateTimeRange
};