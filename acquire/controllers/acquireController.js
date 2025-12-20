// controllers/acquireController.js
const { acquireData, getAcquireStatus } = require("../services/acquireService");

/**
 * GET /health
 * Comprueba que el servicio está levantado
 * 
 * Response 200:
 * {
 *   "status": "ok",
 *   "service": "acquire"
 * }
 */
function health(req, res) {
  res.status(200).json({
    status: "ok",
    service: "acquire"
  });
}

/**
 * GET /ready
 * Comprueba si el servicio está listo para procesar peticiones
 * 
 * Response 200:
 * {
 *   "ready": true,
 *   "message": "Acquire service ready"
 * }
 */
function ready(req, res) {
  const status = getAcquireStatus();
  res.status(200).json({
    ready: status.ready,
    message: status.message
  });
}

/**
 * POST /data
 * Endpoint principal para adquirir datos históricos y generar features
 * 
 * Request body (MVP):
 * {} - De momento no se usan parámetros
 * 
 * Response 201 (Created):
 * {
 *   "dataId": "6772c1f3e2a0b12345678901",
 *   "features": [120.5, 118.3, 115.2, 14, 2, 11, 19],
 *   "featureCount": 7,
 *   "scalerVersion": "v1",
 *   "createdAt": "2025-11-19T10:00:00.000Z"
 * }
 * 
 * Códigos de error:
 * - 502 Bad Gateway → Error en la API externa (respuesta inválida)
 * - 504 Gateway Timeout → La API externa no responde a tiempo
 * - 500 Internal Server Error → Error al procesar o guardar en MongoDB
 */
async function doAcquire(req, res) {
  try {
    console.log(`[${new Date().toISOString()}] POST /data - Iniciando adquisición`);
    
    // MVP: No se usan parámetros del body
    // En futuro: const { targetDate, filters } = req.body;
    
    // Usar fecha actual como target
    const target = new Date();

    // Llamar al servicio que implementa la lógica
    const result = await acquireData(target);

    // Validación final antes de enviar respuesta
    if (!result.dataId || !Array.isArray(result.features) || result.features.length !== 7) {
      throw new Error("Respuesta del servicio no cumple con el formato esperado");
    }

    // Responder con código 201 (Created) según contrato
    res.status(201).json({
      dataId: result.dataId,
      features: result.features,
      featureCount: result.featureCount,
      scalerVersion: result.scalerVersion,
      createdAt: result.createdAt
    });

    console.log(`[${new Date().toISOString()}] POST /data - ✓ Completado (dataId: ${result.dataId})`);

  } catch (err) {
    console.error(`[${new Date().toISOString()}] POST /data - ✗ Error:`, err.message);
    
    // Determinar código de estado HTTP según tipo de error
    let statusCode = err.statusCode || 500;
    let errorResponse = {
      error: "Error al procesar solicitud",
      message: err.message
    };

    // Mensajes específicos según tipo de error
    if (statusCode === 502) {
      errorResponse.error = "Bad Gateway";
      errorResponse.message = "Error en la API externa (respuesta inválida)";
    } else if (statusCode === 504) {
      errorResponse.error = "Gateway Timeout";
      errorResponse.message = "La API externa no responde a tiempo";
    } else if (statusCode === 500) {
      errorResponse.error = "Internal Server Error";
      errorResponse.message = err.message.includes('MongoDB') || err.message.includes('base de datos')
        ? "Error al procesar o guardar en MongoDB"
        : err.message;
    }

    res.status(statusCode).json(errorResponse);
  }
}

module.exports = {
  health,
  ready,
  doAcquire
};