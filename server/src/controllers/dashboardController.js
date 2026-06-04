import { getIndicesSnapshot, getMovers } from '../services/dashboardService.js';

export async function dashboard(req, res, next) {
  try {
    const [indices, movers] = await Promise.all([
      getIndicesSnapshot(),
      getMovers(),
    ]);
    res.json({ success: true, data: { indices, ...movers } });
  } catch (e) {
    next(e);
  }
}
