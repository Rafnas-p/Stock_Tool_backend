import { Router } from 'express';
import { addSymbol, getWatchlist, removeSymbol } from '../controllers/watchlistController.js';
import { requireAuth } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/', getWatchlist);
r.post('/', addSymbol);
r.delete('/:symbol', removeSymbol);

export default r;
