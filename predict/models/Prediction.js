// models/Prediction.js
const mongoose = require('mongoose');

const predictionSchema = new mongoose.Schema({
  dataId: {
    type: String,
    required: true,
    index: true
  },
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
  prediction: {
    type: Number,
    required: true
  },
  latencyMs: {
    type: Number,
    required: true
  },
  modelVersion: {
    type: String,
    default: 'v1.0'
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Índice compuesto para búsquedas eficientes
predictionSchema.index({ dataId: 1, timestamp: -1 });

module.exports = mongoose.model('Prediction', predictionSchema);