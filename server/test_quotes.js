import { yahooQuotes } from './src/services/yahooService.js';

async function test() {
  console.log("Testing yahooQuotes...");
  try {
    const quotes = await yahooQuotes(['RELIANCE.NS', 'TCS.NS']);
    console.log("Quotes result:", JSON.stringify(quotes, null, 2));
  } catch (e) {
    console.error("Error:", e);
  }
}
test();
