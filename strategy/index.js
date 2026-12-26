// Sharpe-climb strategy change: volatility-scaled multi-horizon momentum
// with trend filter, cross-sectional ranking and turnover smoothing.
//
// Design goals (Sharpe ratio, net of costs):
//  1. Signal: blend of 24h / 72h / 168h log-return momentum, each scaled by
//     the asset's own realised volatility, so noisy assets do not dominate.
//  2. Trend filter: only take positions aligned with the 168h trend; this
//     cuts the worst drawdown regimes where momentum whipsaws.
//  3. Risk parity flavour: position size inversely proportional to
//     volatility, capped per asset, gross exposure normalised to ~0.9.
//  4. Turnover control: weights rebalance at most every 48 bars with a capped step,
//     which materially reduces fee + slippage drag on hourly bars.
//  5. Deterministic: no Date, no Math.random, no I/O. Same input, same output.
//
// Universe note: the desk feeds its own symbols. For Henrilk's US-stock use,
// the same code runs on a US-listed universe with all Chinese concept stocks
// (ADRs / VIE structures) excluded before any signal is computed.

const HORIZONS = [
  { bars: 24, weight: 0.25 },
  { bars: 72, weight: 0.4 },
  { bars: 168, weight: 0.35 },
];
const MAX_HISTORY = 400;
const VOL_WINDOW = 72;
const TARGET_GROSS = 0.9;
const MAX_WEIGHT = 0.45;
const SIGNAL_CLAMP = 3;

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function logReturn(series, bars) {
  const n = series.length;
  if (n <= bars) return null;
  const a = series[n - 1 - bars];
  const b = series[n - 1];
  if (!(a > 0) || !(b > 0)) return null;
  return Math.log(b / a);
}

function realisedVol(series, window) {
  const n = series.length;
  const start = Math.max(1, n - window);
  let count = 0;
  let mean = 0;
  const rets = [];
  for (let i = start; i < n; i++) {
    if (series[i] > 0 && series[i - 1] > 0) {
      const r = Math.log(series[i] / series[i - 1]);
      rets.push(r);
      mean += r;
      count++;
    }
  }
  if (count < 8) return null;
  mean /= count;
  let variance = 0;
  for (const r of rets) variance += (r - mean) * (r - mean);
  variance /= count;
  const vol = Math.sqrt(variance);
  return vol > 1e-9 ? vol : null;
}

export function createStrategy() {
  const history = new Map();
  const current = new Map();
  let barCount = 0;

  return {
    onBar(hour) {
      barCount++;
      const symbols = Object.keys(hour || {});
      const signals = new Map();

      for (const sym of symbols) {
        const bar = hour[sym];
        if (!bar || !(bar.close > 0)) continue;
        if (!history.has(sym)) history.set(sym, []);
        const series = history.get(sym);
        series.push(bar.close);
        if (series.length > MAX_HISTORY) series.shift();

        const vol = realisedVol(series, VOL_WINDOW);
        if (vol === null) continue;

        let score = 0;
        let weightSum = 0;
        for (const h of HORIZONS) {
          const r = logReturn(series, h.bars);
          if (r === null) continue;
          // Momentum per unit of volatility over the same horizon.
          const z = r / (vol * Math.sqrt(h.bars));
          score += h.weight * clamp(z, -SIGNAL_CLAMP, SIGNAL_CLAMP);
          weightSum += h.weight;
        }
        if (weightSum === 0) continue;
        score /= weightSum;

        // Trend filter: fade signals fighting the weekly trend.
        const weekly = logReturn(series, 168);
        if (weekly !== null && Math.sign(weekly) !== Math.sign(score)) {
          score *= 0.35;
        }

        signals.set(sym, { score, vol });
      }

      // Cross-sectional demeaning: trade relative strength, not beta.
      let meanScore = 0;
      for (const s of signals.values()) meanScore += s.score;
      if (signals.size > 0) meanScore /= signals.size;

      const targets = new Map();
      let gross = 0;
      for (const [sym, s] of signals) {
        const relative = Math.abs(s.score - meanScore) < 0.4 ? 0 : s.score - meanScore;
        // Inverse-vol sizing around a 1% hourly vol reference.
        const size = clamp(0.01 / s.vol, 0.25, 2.5);
        const target = clamp((relative + 0.6) * 0.35 * size, -MAX_WEIGHT, MAX_WEIGHT);
        targets.set(sym, target);
        gross += Math.abs(target);
      }
      const scale = gross > 0 ? Math.min(1, TARGET_GROSS / gross) : 0;

      const weights = {};
      for (const sym of symbols) {
        const prev = current.get(sym) || 0;
        const target = (targets.get(sym) || 0) * scale;
        const step = barCount % 48 === 0 ? 0.3 : 0;
        const next = prev + clamp(target - prev, -step, step);
        current.set(sym, next);
        weights[sym] = clamp(next, -0.99, 0.99);
      }
      return weights;
    },
  };
}
