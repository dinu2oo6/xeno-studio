import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import sendRouter from './routes/send';
import controlRouter from './routes/control';
import './workers/deliver';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3002', 10);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'channel-service' }));
app.use('/send', sendRouter);
app.use('/control', controlRouter);

app.listen(PORT, () => {
  console.log(`[channel-service] Running on port ${PORT}`);
});
