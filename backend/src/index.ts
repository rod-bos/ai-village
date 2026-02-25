import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Rota de teste
app.get('/ping', (_req, res) => {
  res.json({ 
    ok: true, 
    message: 'Backend tá vivo!' 
  });
});

app.listen(PORT, () => {
  console.log(`🏰 Backend rodando em http://localhost:${PORT}`);
});
