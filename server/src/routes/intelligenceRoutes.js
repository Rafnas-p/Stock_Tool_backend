import { Router } from 'express';
import {
  intelligenceFull,
  intelligenceSectors,
  intelligenceRush,
  intelligenceReversals,
} from '../controllers/intelligenceController.js';

const r = Router();

r.get('/', intelligenceFull);
r.get('/sectors', intelligenceSectors);
r.get('/rush', intelligenceRush);
r.get('/reversals', intelligenceReversals);

export default r;
