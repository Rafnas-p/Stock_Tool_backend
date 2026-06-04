import { Router } from 'express';
import { analysis, detail, history, search, scenarios } from '../controllers/stockController.js';

const r = Router();
r.get('/search', search);
r.get('/:symbol/analysis', analysis);
r.get('/:symbol/scenarios', scenarios);
r.get('/:symbol/history', history);
r.get('/:symbol', detail);

export default r;
