import Watchlist from '../models/Watchlist.js';

export async function getWatchlist(req, res, next) {
  try {
    let doc = await Watchlist.findOne({ user: req.userId });
    if (!doc) {
      doc = await Watchlist.create({ user: req.userId, symbols: [] });
    }
    res.json({ success: true, data: { symbols: doc.symbols } });
  } catch (e) {
    next(e);
  }
}

export async function addSymbol(req, res, next) {
  try {
    const { symbol } = req.body || {};
    if (!symbol || typeof symbol !== 'string') {
      return res.status(400).json({ success: false, message: 'symbol required' });
    }
    const s = symbol.trim().toUpperCase();
    let doc = await Watchlist.findOne({ user: req.userId });
    if (!doc) doc = await Watchlist.create({ user: req.userId, symbols: [] });
    if (!doc.symbols.includes(s)) {
      doc.symbols.push(s);
      await doc.save();
    }
    res.json({ success: true, data: { symbols: doc.symbols } });
  } catch (e) {
    next(e);
  }
}

export async function removeSymbol(req, res, next) {
  try {
    const { symbol } = req.params;
    if (!symbol) {
      return res.status(400).json({ success: false, message: 'symbol required' });
    }
    const s = decodeURIComponent(symbol).trim().toUpperCase();
    const doc = await Watchlist.findOne({ user: req.userId });
    if (!doc) {
      return res.json({ success: true, data: { symbols: [] } });
    }
    doc.symbols = doc.symbols.filter((x) => x !== s);
    await doc.save();
    res.json({ success: true, data: { symbols: doc.symbols } });
  } catch (e) {
    next(e);
  }
}
