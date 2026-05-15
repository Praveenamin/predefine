import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import 'express-async-errors';
import { PORT, MONGO_URI, ORIGIN, LOG_LEVEL, NODE_ENV } from './config.js';
import authRouter from './routes/auth.js';
import repliesRouter from './routes/replies.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: ORIGIN }));
app.use(express.json({ limit: '10kb' }));
app.use(morgan(LOG_LEVEL));

app.use('/api/auth', authRouter);
app.use('/api/replies', repliesRouter);

app.get('/api/health', (req, res) => res.json({ status: 'ok', env: NODE_ENV }));
app.use(errorHandler);

const start = async () => {
  try {
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`Backend listening on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

start();
