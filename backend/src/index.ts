
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import chatRouter from './routes/chat';
import campaignsRouter from './routes/campaigns';
import segmentsRouter from './routes/segments';
import receiptsRouter from './routes/receipts';
import customersRouter from './routes/customers';
import ingestRouter from './routes/ingest';
import aiRouter from './routes/ai';
import { requireAuth } from './middleware/auth';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3001', 10);

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'xeno-backend' }));

// Google OAuth gate — receipts (server-to-server) and ingest (API-key) are exempt
app.use(requireAuth);

app.use('/api/chat', chatRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/api/segments', segmentsRouter);
app.use('/api/receipts', receiptsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/ingest', ingestRouter);
app.use('/api/ai', aiRouter);

app.listen(PORT, () => console.log(`[backend] Running on port ${PORT}`));
