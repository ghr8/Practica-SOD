// models/AcquireData.js
const mongoose = require('mongoose');

const acquireDataSchema = new mongoose.Schema({
  targetDate: { 
    type: Date, 
    required: true 
  },
  predictionDate: { 
    type: Date, 
    required: true 
  },
  timeRange: {
    start: { type: Date, required: true },
    end: { type: Date, required: true }
  },
  rawData: [Object],
  // CRÍTICO: features debe ser un Array de Numbers, no Object
  features: {
    type: [Number],
    required: true,
    validate: {
      validator: function(arr) {
        return arr.length === 7;
      },
      message: 'Features debe contener exactamente 7 números'
    }
  },
  scalerVersion: {
    type: String,
    default: 'v1'
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

// Índices para búsquedas eficientes
acquireDataSchema.index({ predictionDate: 1 });
acquireDataSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AcquireData', acquireDataSchema);