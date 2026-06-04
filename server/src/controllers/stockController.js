import { getHistory, getStockQuote, searchStocks } from '../services/stockService.js';
import { finnhubCompanyNews } from '../services/finnhubService.js';
import { normalizeYahooSymbol } from '../utils/symbol.js';
import { emaSeries, rsiSeries, macdSeries } from '../utils/indicators.js';
import { buildAiSummary } from '../services/aiSummaryService.js';
import { getAiAnalysis } from '../services/analysis/analysisEngine.js';
import { runScenarioEngine } from '../services/scenarioEngine.js';
import { buildIntradayIndicatorBundle } from '../services/intradayIndicatorBundle.js';
import { enrichNewsWithSentiment } from '../utils/sentiment.js';
import { isIndianCashSessionOpen, istMinutesSinceMidnight } from '../utils/marketTime.js';

export async function search(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 1) {
      return res.json({ success: true, data: [] });
    }
    const data = await searchStocks(q);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
}

export async function detail(req, res, next) {
  try {
    const symbol = normalizeYahooSymbol(req.params.symbol);
    const data = await getStockQuote(symbol);
    res.json({ success: true, data });
  } catch (e) {
    e.status = e.status || 502;
    next(e);
  }
}

export async function history(req, res, next) {
  try {
    const symbol = normalizeYahooSymbol(req.params.symbol);
    const range = String(req.query.range || '1M').toUpperCase();
    const allowed = ['1D', '1W', '1M', '1Y', '5Y'];
    const uiRange = allowed.includes(range) ? range : '1M';
    const { candles, meta } = await getHistory(symbol, uiRange);

    const include = String(req.query.indicators || '') === '1';
    let indicators = null;
    let intraday = null;
    if (include && candles.length) {
      const closes = candles.map((c) => c.close);
      indicators = {
        rsi: rsiSeries(closes, 14),
        ema20: emaSeries(closes, 20),
        macd: macdSeries(closes),
      };
      intraday = buildIntradayIndicatorBundle(candles);
    }

    const newsRaw = await finnhubCompanyNews(symbol, 10);
    const newsSent = enrichNewsWithSentiment(newsRaw);
    const summary = await buildAiSummary({ symbol, meta, candles, quoteChange: null });

    res.json({
      success: true,
      data: {
        range: uiRange,
        meta,
        candles,
        indicators,
        intraday,
        news: newsSent.items,
        newsSentiment: newsSent.aggregate,
        session: {
          indianCashOpen: isIndianCashSessionOpen(),
          istMinutes: istMinutesSinceMidnight(),
        },
        aiSummary: summary,
      },
    });
  } catch (e) {
    e.status = e.status || 502;
    next(e);
  }
}

export async function analysis(req, res, next) {
  try {
    const symbol = normalizeYahooSymbol(req.params.symbol);
    const range = String(req.query.range || '1W').toUpperCase();
    const data = await getAiAnalysis(symbol, range);
    res.json({ success: true, data });
  } catch (e) {
    e.status = e.status || 502;
    next(e);
  }
}

export async function scenarios(req, res, next) {
  try {
    const symbol = normalizeYahooSymbol(req.params.symbol);
    const data = await runScenarioEngine(symbol);
    res.json({ success: true, data });
  } catch (e) {
    e.status = e.status || 502;
    next(e);
  }
}
