import axios from 'axios';

/** Heuristic summary; optional OpenAI when OPENAI_API_KEY is set (legal API use). */
export async function buildAiSummary({ symbol, meta, candles }) {
  const last = candles?.at(-1);
  const first = candles?.[0];
  const periodChg =
    last?.close && first?.close ? ((last.close - first.close) / first.close) * 100 : null;

  const rsiHint =
    periodChg != null
      ? periodChg > 5
        ? 'Momentum has been strong over this window; consider mean-reversion risk.'
        : periodChg < -5
          ? 'Price declined materially; watch for stabilization or further breakdown.'
          : 'Price action has been relatively balanced in this range.'
      : 'Insufficient data for momentum commentary.';

  const base = {
    symbol,
    headline: `${meta?.shortName || symbol} — quick read`,
    bullets: [
      rsiHint,
      meta?.regularMarketVolume
        ? `Liquidity context: reported volume is part of the broader tape; verify against your broker.`
        : `Volume and session data come from the upstream market data feed.`,
      `This summary is informational only, not investment advice.`,
    ],
    source: 'heuristic',
  };

  const key = process.env.OPENAI_API_KEY;
  if (!key || !process.env.OPENAI_MODEL) {
    return base;
  }

  try {
    const prompt = `Summarize the stock ${symbol} (${meta?.shortName || ''}) in 3 short bullet points for a retail investor. Period move ~ ${periodChg?.toFixed?.(2) ?? 'n/a'}%. No investment advice disclaimers inside bullets; add one line disclaimer at end.`;

    const { data } = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are a concise financial editor.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 220,
      },
      {
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        timeout: 25000,
      }
    );
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) return base;
    return {
      symbol,
      headline: `${meta?.shortName || symbol} — AI summary`,
      text,
      source: 'openai',
    };
  } catch {
    return base;
  }
}
