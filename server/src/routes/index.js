import { Router } from 'express';
import authRoutes from './authRoutes.js';
import stockRoutes from './stockRoutes.js';
import watchlistRoutes from './watchlistRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import intelligenceRoutes from './intelligenceRoutes.js';

const r = Router();

r.use('/auth', authRoutes);
r.use('/stocks', stockRoutes);
r.use('/watchlist', watchlistRoutes);
r.use('/dashboard', dashboardRoutes);
r.use('/intelligence', intelligenceRoutes);

export default r;
