import { useState, useMemo } from 'react';

// Topics Data Base following the precise Explanation Framework
const LEARNING_TOPICS = [
  // ── CATEGORY 1: MARKET BASICS ──
  {
    id: 'moves-prices',
    title: 'What Moves Stock Prices?',
    category: 'MARKET BASICS',
    difficulty: 'Beginner',
    timeframe: 'All timeframes',
    whatIsIt: 'Stock prices are moved by the interaction of supply and demand. Every trade requires a buyer and a seller agreeing on a price. If there are more aggressive buyers (demand) than sellers (supply), price moves up. If there are more aggressive sellers than buyers, price moves down.',
    whyItMatters: 'Understanding that prices move due to order imbalances—not magical math formulas or predictions—helps you focus on tracking where institutional interest is positioned.',
    howProsUseIt: 'Professionals track "order flow" and watch where aggressive institutional participants enter (sweeping the book) vs where passive limit orders defend blocks of shares.',
    beginnerMistakes: 'Believing that a stock price has to go up because "it has fallen too much" or because of a news article. Price only moves when actual cash orders create a supply/demand imbalance.',
    realExample: 'If a stock is trading at ₹1,000, and institutional funds want to buy 100,000 shares but only 10,000 shares are offered at ₹1,000, the buyers must sweep higher offers (₹1,001, ₹1,002) to fill their order, pushing the price up.',
    whenItFails: 'In ultra-low liquidity conditions, tiny orders can cause massive, erratic price moves that do not represent genuine institutional demand.',
    bestCombinations: 'Relative Volume (RVOL) + Bid/Ask Spread tracking.',
    keyTakeaway: 'Price movement is a pure auction process. Treat price as a map of supply and demand imbalances, not a certain mathematical prediction.'
  },
  {
    id: 'bid-ask-liquidity',
    title: 'Bid, Ask, & Liquidity Pockets',
    category: 'MARKET BASICS',
    difficulty: 'Beginner',
    timeframe: 'Intraday & Daily',
    whatIsIt: 'The Bid is the highest price a buyer is willing to pay. The Ask is the lowest price a seller is willing to accept. Liquidity represents how easily shares can be bought or sold without causing major price slippage. "Liquidity pockets" are clusters of limit orders resting at key technical levels.',
    whyItMatters: 'If you trade an asset with poor liquidity, your entry and exit prices will suffer from massive slippage, ruining your risk/reward ratio.',
    howProsUseIt: 'Professionals place limit orders within active liquidity pockets to get optimal fills and avoid chasing market orders during high volatility spikes.',
    beginnerMistakes: 'Using market orders during high-volatility events (like earnings) on low-volume stocks, leading to executions far away from expected price levels.',
    realExample: 'A stock has a bid of ₹150.00 and ask of ₹150.10. An institutional block sweeps the order book up to ₹152.00 because there is poor liquidity in between. A retail trader using a market buy order gets filled at ₹152.00 instead of ₹150.10.',
    whenItFails: 'During flash crashes or macro news shocks, liquidity pockets can instantly disappear ("thin book"), leading to massive bid-ask spreads.',
    bestCombinations: 'Relative Volume (RVOL) + ATR Volatility Bounds.',
    keyTakeaway: 'Always trade highly liquid assets. Liquidity is your insurance policy; without it, disciplined risk management is impossible.'
  },

  // ── CATEGORY 2: TREND & MARKET STRUCTURE ──
  {
    id: 'market-structure-highs-lows',
    title: 'Higher Highs & Higher Lows',
    category: 'TREND & MARKET STRUCTURE',
    difficulty: 'Beginner',
    timeframe: 'Daily / 15 Min / 5 Min',
    whatIsIt: 'Market structure is the visual footprint of trend continuation. A bullish trend is characterized by a series of Higher Highs (HH) and Higher Lows (HL). A bearish trend is defined by Lower Highs (LH) and Lower Lows (LL). Consolidation represents overlapping horizontal ranges.',
    whyItMatters: 'Trading in alignment with the active market structure is the simplest way to put structural probabilities in your favor. Chasing breakouts when structure is broken leads to high-risk traps.',
    howProsUseIt: 'Professionals mark active structure swing lows. They scale in long positions near Higher Lows (HL) with stop losses anchored strictly below the prior structural low.',
    beginnerMistakes: 'Trying to buy a stock that is in a structural downtrend (making lower lows) under the assumption that "it has bottomed out".',
    realExample: 'Nifty climbs from ₹22,000 to ₹22,200 (HH), pulls back to ₹22,100 (HL), then sweeps to ₹22,300 (new HH). The structural bias remains bullish as long as the prior HL of ₹22,100 is defended.',
    whenItFails: 'During range-bound regime shifts. Price will repeatedly break local structure highs and lows only to reverse, trapping breakout traders.',
    bestCombinations: '9 EMA / 20 EMA Stacking + VWAP Reference.',
    keyTakeaway: 'Trend alignment is risk management. Never fight active structural flows; wait for a confirmed swing change before deploying capital.'
  },
  {
    id: 'breakouts-vs-fakeouts',
    title: 'Breakouts vs. Fake Breakouts',
    category: 'TREND & MARKET STRUCTURE',
    difficulty: 'Intermediate',
    timeframe: 'Daily / 15 Min / 5 Min',
    whatIsIt: 'A breakout occurs when price moves beyond a defined support or resistance level with volume sponsorship. A fake breakout (or "trap") occurs when price breaches the level momentarily, trapping late breakout buyers, and instantly reverses back into the range.',
    whyItMatters: 'Fake breakouts are a primary source of losses for retail momentum traders. Recognizing institutional participation vs low-volume retail chasing is critical.',
    howProsUseIt: 'Professionals wait for a high-volume candle close above resistance, followed by a successful retest of that level as new support, before executing entries.',
    beginnerMistakes: 'Chasing the exact candle that is breaking out without waiting for volume confirmation, buying at the absolute peak of exhaustion.',
    realExample: 'Stock X consolidates between ₹500 and ₹520. Price shoots to ₹522 on low relative volume. Retail traders buy aggressively. Big players unload inventory, pushing price back to ₹510, trapping the late buyers.',
    whenItFails: 'In highly choppy, range-bound regimes, breakout strategies fail more than 70% of the time due to lack of trend sponsorship.',
    bestCombinations: 'Relative Volume (RVOL) + ATR Volatility + VWAP.',
    keyTakeaway: 'Real breakouts require institutional volume sponsorship. If volume is flat, assume every breakout is a trap until proven otherwise.'
  },

  // ── CATEGORY 3: MOVING AVERAGES ──
  {
    id: 'ema-stacking-crossovers',
    title: 'EMA Stacking & Trend Confirmation',
    category: 'MOVING AVERAGES',
    difficulty: 'Intermediate',
    timeframe: 'All timeframes',
    whatIsIt: 'EMA (Exponential Moving Average) places higher weight on recent price action. "EMA Stacking" occurs when multiple EMAs (typically 9, 20, 50, and 200) line up sequentially (9 > 20 > 50 > 200 for long setups), confirming structural momentum alignment.',
    whyItMatters: 'Stacked EMAs act as dynamic support and resistance zones, indicating that momentum across multiple horizons is moving in sync.',
    howProsUseIt: 'Professionals buy pullbacks to the dynamic 20 EMA zone when EMAs are perfectly stacked. Stops are placed below the 50 EMA to allow structural breathing room.',
    beginnerMistakes: 'Trading crossovers blindly in sideways regimes, which results in repeated whipsaw losses as the averages cross back and forth.',
    realExample: 'Stock Y has its 9 EMA above the 20 EMA, which is above the 50 EMA. Price pulls back to the 20 EMA, finds buying support, and bounces. This represents a high-probability pullback continuation setup.',
    whenItFails: 'When the market shifts into a range-bound regime, averages flatten out and act as magnetism zones rather than dynamic support.',
    bestCombinations: 'RSI Momentum + Volume Z-Score.',
    keyTakeaway: 'EMAs are momentum-tracking tools. Use them to identify strong trend alignment, never as entry triggers in choppy conditions.'
  },

  // ── CATEGORY 4: VWAP & VOLUME ──
  {
    id: 'vwap-rejection-acceptance',
    title: 'VWAP Rejection & Acceptance',
    category: 'VWAP & VOLUME',
    difficulty: 'Advanced',
    timeframe: 'Intraday (1 Min / 5 Min)',
    whatIsIt: 'VWAP (Volume Weighted Average Price) represents the average price paid based on both volume and price. "VWAP Acceptance" occurs when price holds above VWAP, indicating institutional buyers control inventory. "VWAP Rejection" occurs when price attempts to test VWAP but is aggressively sold down.',
    whyItMatters: 'VWAP is the single most important intraday indicator because institutions use it to evaluate their execution quality. Price relative to VWAP dictates who controls the day\'s auction.',
    howProsUseIt: 'Professionals only take long positions when price is accepting the zone above VWAP. If price aggressively rejects VWAP from below, they look for short entries.',
    beginnerMistakes: 'Trying to buy a stock that is trading deep below VWAP, expecting a mean-reversion bounce, while institutions are actively distributing inventory.',
    realExample: 'A stock opens with massive volume and climbs above VWAP (₹450). It pulls back to ₹451 and consolidates, refusing to break below VWAP. This "acceptance" indicates strong institutional bid sponsorship.',
    whenItFails: 'Near market close or during low-volume lunchtime chop, where VWAP acts as a neutral axis with overlapping price spikes.',
    bestCombinations: 'EMA 20/50 + Relative Volume (RVOL).',
    keyTakeaway: 'Treat VWAP as the ultimate intraday line of demarcation. Long setups are valid above it; short setups dominate below it.'
  },

  // ── CATEGORY 5: MOMENTUM & INDICATORS ──
  {
    id: 'rsi-divergence',
    title: 'RSI Divergence & Extreme Exhaustion',
    category: 'MOMENTUM & INDICATORS',
    difficulty: 'Advanced',
    timeframe: 'Daily / 15 Min',
    whatIsIt: 'RSI (Relative Strength Index) measures the speed and change of price movements. Divergence occurs when price makes a new high/low but the RSI fails to confirm it, indicating momentum exhaustion.',
    whyItMatters: 'RSI divergences warn traders that the active trend is losing structural fuel and is highly vulnerable to a sharp reversal or consolidation sweep.',
    howProsUseIt: 'Professionals look for bearish RSI divergence near major resistance zones to trim long positions or execute tight invalidation short setups.',
    beginnerMistakes: 'Shorting immediately when RSI crosses 70 ("overbought") or buying when it hits 30 ("oversold"). Strong trends can stay oversold/overbought for weeks.',
    realExample: 'Stock Z hits a new swing high of ₹820 (previous high ₹800), but RSI drops to 62 (previous high was 75). This bearish divergence suggests momentum is slowing despite the higher price print.',
    whenItFails: 'In highly explosive, volume-supported momentum breakouts where indicators are overridden by persistent institutional buyers.',
    bestCombinations: 'ATR Volatility Bands + Support / Resistance sweeps.',
    keyTakeaway: 'RSI is a momentum health meter. Divergences warn of trend exhaustion; never use them as isolated signals without structural level alignment.'
  }
];

export default function Learning() {
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activeTopic, setActiveTopic] = useState(LEARNING_TOPICS[0]);

  // Categories list
  const categories = ['ALL', 'MARKET BASICS', 'TREND & MARKET STRUCTURE', 'MOVING AVERAGES', 'VWAP & VOLUME', 'MOMENTUM & INDICATORS'];

  // Filtered topics list
  const filteredTopics = useMemo(() => {
    if (selectedCategory === 'ALL') return LEARNING_TOPICS;
    return LEARNING_TOPICS.filter(t => t.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-8">
      {/* ── Page Header ── */}
      <div className="glass rounded-3xl border border-white/10 bg-gradient-to-br from-slate-950 via-slate-900 to-black p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <svg className="w-48 h-48 text-groww-accent2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </div>
        
        <div className="space-y-2 max-w-2xl">
          <span className="inline-block rounded-lg bg-groww-accent2/25 border border-groww-accent2/35 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-groww-accent">
            ANTIGRAVITY AI Learning Engine
          </span>
          <h1 className="text-3xl font-black text-white uppercase tracking-tight">Institutional Trading Education</h1>
          <p className="text-xs leading-relaxed text-slate-400">
            A professional learning module teaching financial market structures, probability thinking, and risk management. No hype, no get-rich-quick claims—pure analytical decision support tools.
          </p>
        </div>

        {/* Global Warning Bar */}
        <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-2 text-[11px] text-rose-300 font-mono">
          <span className="font-bold text-white uppercase">Strict Educational Axiom:</span> Trading is strictly probability-based. No single indicator, average, or breakout setup guarantees a positive outcome. Indicators are decision-support aids, not crystal balls.
        </div>
      </div>

      {/* ── Main Layout ── */}
      <div className="grid gap-6 lg:grid-cols-4">
        {/* SIDEBAR: Categories & Topics Selector */}
        <div className="space-y-4 lg:col-span-1">
          {/* Category Tabs */}
          <div className="rounded-2xl border border-white/5 bg-slate-900/40 p-3 space-y-1 backdrop-blur-md">
            <p className="px-2 pb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">Categories</p>
            <div className="flex flex-wrap gap-1 lg:flex-col">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    // Select first topic in category
                    const found = LEARNING_TOPICS.find(t => cat === 'ALL' || t.category === cat);
                    if (found) setActiveTopic(found);
                  }}
                  className={`rounded-xl px-3 py-2 text-left text-xs font-bold uppercase tracking-wider transition ${
                    selectedCategory === cat
                      ? 'bg-groww-accent2 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {cat === 'ALL' ? 'Show All' : cat.replace('TREND & ', '')}
                </button>
              ))}
            </div>
          </div>

          {/* Topics List */}
          <div className="rounded-2xl border border-white/5 bg-slate-900/40 p-3 space-y-1.5 backdrop-blur-md max-h-[350px] overflow-auto scroll-thin">
            <p className="px-2 pb-1 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">Selected Topics</p>
            {filteredTopics.map((topic) => (
              <button
                key={topic.id}
                onClick={() => setActiveTopic(topic)}
                className={`w-full rounded-xl px-3 py-2 text-left transition border text-xs ${
                  activeTopic.id === topic.id
                    ? 'border-groww-accent2 bg-groww-accent2/10 text-white font-bold'
                    : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <div className="flex justify-between items-center mb-0.5">
                  <span className="text-[8px] font-extrabold uppercase text-slate-500">{topic.category}</span>
                  <span className={`text-[8px] font-bold px-1.5 py-0.2 rounded ${
                    topic.difficulty === 'Beginner' ? 'bg-emerald-500/10 text-emerald-400' :
                    topic.difficulty === 'Intermediate' ? 'bg-amber-500/10 text-amber-400' :
                    'bg-rose-500/10 text-rose-400'
                  }`}>{topic.difficulty}</span>
                </div>
                <p className="truncate font-semibold">{topic.title}</p>
              </button>
            ))}
          </div>
        </div>

        {/* MAIN PANEL: Interactive Reader Panel */}
        <div className="lg:col-span-3">
          {activeTopic ? (
            <div className="space-y-6">
              {/* Heading Panel */}
              <div className="glass rounded-2xl border border-white/5 bg-slate-900/45 p-5 shadow-lg backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-4 mb-4">
                  <div>
                    <span className="text-[10px] font-black text-groww-accent uppercase tracking-wider block mb-1">
                      {activeTopic.category}
                    </span>
                    <h2 className="text-xl font-black text-white uppercase tracking-tight">{activeTopic.title}</h2>
                  </div>

                  <div className="flex gap-2">
                    <span className="rounded-lg bg-black/40 border border-white/5 px-2.5 py-1 text-[10px] font-black uppercase text-slate-400">
                      Difficulty: <strong className="text-white">{activeTopic.difficulty}</strong>
                    </span>
                    <span className="rounded-lg bg-black/40 border border-white/5 px-2.5 py-1 text-[10px] font-black uppercase text-slate-400">
                      Timeframe: <strong className="text-white">{activeTopic.timeframe}</strong>
                    </span>
                  </div>
                </div>

                {/* Framework Reader Blocks */}
                <div className="space-y-5">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 block mb-1.5">WHAT IS IT?</span>
                    <p className="text-xs leading-relaxed text-slate-300 bg-black/35 p-3 rounded-xl border border-white/5">
                      {activeTopic.whatIsIt}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/5 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400">WHY IT MATTERS</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.whyItMatters}</p>
                    </div>
                    <div className="rounded-xl border border-blue-500/10 bg-blue-500/5 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-blue-400">HOW PROFESSIONALS USE IT</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.howProsUseIt}</p>
                    </div>
                  </div>

                  {/* SVG Conceptual Diagram */}
                  {activeTopic.id === 'market-structure-highs-lows' && (
                    <div className="rounded-xl bg-black/50 border border-white/5 p-4 flex flex-col items-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 self-start mb-3">Interactive Structural Diagram</span>
                      <svg className="w-full max-w-md h-32 text-emerald-400" viewBox="0 0 400 120">
                        {/* Bullish structure path */}
                        <path d="M 20 100 L 80 40 L 120 70 L 190 20 L 230 50 L 310 10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="1 1" />
                        
                        {/* Higher Low (HL) Points */}
                        <circle cx="120" cy="70" r="5" className="fill-emerald-500" />
                        <text x="120" y="85" textAnchor="middle" className="text-[10px] font-mono font-bold fill-emerald-300">HL (Defense)</text>
                        
                        <circle cx="230" cy="50" r="5" className="fill-emerald-500" />
                        <text x="230" y="65" textAnchor="middle" className="text-[10px] font-mono font-bold fill-emerald-300">HL (Defense)</text>

                        {/* Higher High (HH) Points */}
                        <circle cx="80" cy="40" r="5" className="fill-blue-500" />
                        <text x="80" y="25" textAnchor="middle" className="text-[10px] font-mono font-bold fill-blue-300">HH</text>

                        <circle cx="190" cy="20" r="5" className="fill-blue-500" />
                        <text x="190" y="8" textAnchor="middle" className="text-[10px] font-mono font-bold fill-blue-300">HH</text>

                        <line x1="20" y1="100" x2="380" y2="100" className="stroke-slate-700" strokeWidth="1" />
                      </svg>
                      <p className="text-[9px] text-slate-500 mt-2">Bullish continuation requires price to build consecutive HH and HL points. Setup invalidates if HL is breached.</p>
                    </div>
                  )}

                  {activeTopic.id === 'breakouts-vs-fakeouts' && (
                    <div className="rounded-xl bg-black/50 border border-white/5 p-4 flex flex-col items-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 self-start mb-3">Breakout (Sponsorship) vs Fake Breakout (Liquidity Trap)</span>
                      <svg className="w-full max-w-md h-32" viewBox="0 0 400 120">
                        {/* Resistance line */}
                        <line x1="20" y1="40" x2="380" y2="40" className="stroke-rose-500/50" strokeWidth="1.5" strokeDasharray="3 3" />
                        <text x="35" y="32" className="text-[9px] font-mono font-bold fill-rose-300">RESISTANCE</text>

                        {/* Path 1: Fakeout */}
                        <path d="M 30 100 L 70 60 L 100 80 L 140 32 L 155 70 L 180 105" fill="none" className="stroke-rose-400" strokeWidth="2" />
                        <text x="160" y="115" textAnchor="middle" className="text-[9px] font-mono font-bold fill-rose-400">FAKEOUT TRAP</text>
                        
                        {/* Path 2: Breakout with Retest */}
                        <path d="M 210 100 L 240 70 L 270 85 L 310 25 L 330 40 L 380 10" fill="none" className="stroke-emerald-400" strokeWidth="2" />
                        <circle cx="330" cy="40" r="4.5" className="fill-emerald-500" />
                        <text x="330" y="55" textAnchor="middle" className="text-[9px] font-mono font-bold fill-emerald-300">RETEST (VALID ENTRY)</text>
                      </svg>
                      <p className="text-[9px] text-slate-500 mt-2">Fakeout breaches resistance only to trap late buyers. Valid breakouts retest resistance, transforming it to dynamic support.</p>
                    </div>
                  )}

                  {/* Beginner Mistakes & Examples */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-rose-500/10 bg-rose-500/5 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-rose-400">COMMON BEGINNER MISTAKES</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.beginnerMistakes}</p>
                    </div>
                    <div className="rounded-xl border border-slate-500/10 bg-slate-800/40 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">REAL MARKET EXAMPLE</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.realExample}</p>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-amber-500/10 bg-amber-500/5 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400">WHEN IT FAILS (LIMITS)</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.whenItFails}</p>
                    </div>
                    <div className="rounded-xl border border-cyan-500/10 bg-cyan-500/5 p-4 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-cyan-400">BEST SYSTEM CONFLUENCE</span>
                      <p className="text-xs leading-relaxed text-slate-300">{activeTopic.bestCombinations}</p>
                    </div>
                  </div>

                  {/* Key Takeaway Card */}
                  <div className="rounded-xl border border-blue-500/25 bg-blue-950/20 p-4">
                    <span className="text-[9px] font-black uppercase tracking-wider text-blue-400 block mb-1">KEY TAKEAWAY</span>
                    <p className="text-xs font-bold text-white font-mono leading-relaxed">
                      💡 {activeTopic.keyTakeaway}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-96 flex-col items-center justify-center text-center text-slate-500">
              <p>No active topic loaded.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
