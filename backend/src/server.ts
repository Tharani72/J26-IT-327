import { createApp } from './app.js';
import dotenv from 'dotenv';
dotenv.config();

const app = createApp();
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 OmniSign Shared Backend running at http://localhost:${PORT}`);
  console.log(`🧤 Component 02 Glove API: http://localhost:${PORT}/api/smart-glove/status`);
});