import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import npcRoutes from './routes/npcs';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

app.get('/ping', (_req, res) => {
  res.json({ ok: true, message: 'Backend is alive!' });
});

app.use('/npcs', npcRoutes);

app.listen(PORT, () => {
  console.log(`🏰 Backend running at http://localhost:${PORT}`);
  console.log(`🤖 AI Provider: ${process.env.AI_PROVIDER || 'placeholder'}`);
});