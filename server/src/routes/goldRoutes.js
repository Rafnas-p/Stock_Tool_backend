import { Router } from 'express';
import { getGoldPrice, getGoldCandles } from '../services/goldService.js';
import { getGoldNews } from '../services/newsService.js';

const router = Router();

/** GET /api/gold/price — live XAUUSD quote */
router.get('/price', async (req, res, next) => {
  try {
    const data = await getGoldPrice();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/** GET /api/gold/candles?tf=H1 — OHLCV candles */
router.get('/candles', async (req, res, next) => {
  try {
    const { tf = 'H1' } = req.query;
    const allowed = ['M1','M5','M15','M30','H1','H4','D1'];
    if (!allowed.includes(tf)) {
      return res.status(400).json({ error: `Invalid tf. Use one of: ${allowed.join(', ')}` });
    }
    const candles = await getGoldCandles(tf);
    res.json({ tf, count: candles.length, candles });
  } catch (err) {
    next(err);
  }
});

/** GET /api/gold/news — latest gold news */
router.get('/news', async (req, res, next) => {
  try {
    const articles = await getGoldNews();
    res.json({ count: articles.length, articles });
  } catch (err) {
    next(err);
  }
});

export default router;
