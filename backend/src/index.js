import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import 'express-async-errors';
import { PORT, MONGO_URI, NODE_ENV, LOG_LEVEL, CORS_ORIGINS } from './config.js';
import Reply from './models/Reply.js';
import authRouter from './routes/auth.js';
import repliesRouter from './routes/replies.js';
import usersRouter from './routes/users.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(helmet());

// CORS: only browser origins on the CORS_ORIGINS allowlist are reflected.
// Requests with no Origin header (curl, health checks, server-to-server)
// are allowed since they are not subject to the browser same-origin policy.
const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (CORS_ORIGINS.includes(origin)) return callback(null, true);
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10kb' }));
app.use(morgan(LOG_LEVEL));

app.use('/api/auth', authRouter);
app.use('/api/replies', repliesRouter);
app.use('/api/users', usersRouter);

app.get('/api/health', (req, res) => res.json({ status: 'ok', env: NODE_ENV }));
app.use(errorHandler);

const start = async () => {
  try {
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to MongoDB');
    // Reconcile indexes with the schema: drops the old unweighted text
    // index and builds the new weighted one (one text index per collection).
    try {
      await Reply.syncIndexes();
      console.log('Reply indexes synced');
    } catch (e) {
      console.error('Index sync failed (continuing):', e.message);
    }
    app.listen(PORT, () => {
      console.log(`Backend listening on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

start();
