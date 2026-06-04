import {
  getMarketIntelligence,
  getSectorRotation,
  getRushAlert,
  getReversalAlert,
} from '../services/marketIntelligence.js';

export async function intelligenceFull(req, res, next) {
  try {
    const data = await getMarketIntelligence();
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function intelligenceSectors(req, res, next) {
  try {
    const data = await getSectorRotation();
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function intelligenceRush(req, res, next) {
  try {
    const data = await getRushAlert();
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function intelligenceReversals(req, res, next) {
  try {
    const data = await getReversalAlert();
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}
