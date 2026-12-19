// Anonymous outcome rows only. Do not collect names, URLs or typed answers.
export function summarize(attempts) {
  const savings = [];
  let abandoned = 0, incorrect = 0, assistedByFacilitator = 0;
  for (const row of attempts) {
    if (row.outcome === 'abandoned') { abandoned++; continue; }
    if (row.outcome === 'incorrect') { incorrect++; continue; }
    if (row.outcome === 'helped') { assistedByFacilitator++; continue; }
    if (row.outcome !== 'correct' || ![row.manual, row.assisted].every(t => Number.isFinite(t) && t > 0)) {
      throw Error('Expected positive paired completion times');
    }
    savings.push(100 * (row.manual - row.assisted) / row.manual);
  }
  savings.sort((a, b) => a - b);
  const n = savings.length;
  const median = n ? (savings[Math.floor((n - 1) / 2)] + savings[Math.floor(n / 2)]) / 2 : null;
  return { paired: n, abandoned, incorrect, assistedByFacilitator, medianSavingPercent: median };
}
