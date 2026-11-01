import express from 'express';
import cors from 'cors';
import smartGloveRoutes from './modules/smart-glove/smartGloveRoutes.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Health check route
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'OmniSign Shared Backend API' });
  });

  // Component 02 Smart Glove API Routes
  app.use('/api/smart-glove', smartGloveRoutes);

  return app;
}