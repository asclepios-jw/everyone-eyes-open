// 몇 장을 찍어야 모두 눈 뜬 사진이 나오나. 한 사람의 눈은 "뜸 ↔ 감음"을 오간다: 1분에 rate번, 한 번에 dur초
var Blink = (() => {
  // 한 장에서 한 사람이 눈을 뜨고 있을 확률. 셔터가 열린 동안(exp초) 깜박임이 걸치면 진다
  const open1 = (rate, dur = .25, exp = .008) => Math.max(0, 1 - rate / 60 * (dur + exp));
  // 멀찍이 떼어 찍은 k장 가운데 한 장이라도 모두 눈 뜰 확률(장마다 무관하다고 봄)
  const far = (n, k, rate) => 1 - (1 - open1(rate) ** n) ** k;
  const need = (n, p, rate) => { const a = open1(rate) ** n; return a >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - p) / Math.log(1 - a) - 1e-9)); };
  // 간격 gap초로 이어 찍을 때: 감김이 몇 장에 걸치는지까지 본다. 깜박임의 시작은 서로 겹치지 않는 무작위(다음 깜박임까지 지수분포)로 두고 모의한다
  const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const closed = (R, T, rate, dur = .25) => { const gapm = 60 / rate - dur, o = []; let t = R() < dur * rate / 60 ? -R() * dur : -Math.log(1 - R()) * gapm; while (t < T) { o.push([t, t + dur]); t += dur - Math.log(1 - R()) * gapm; } return o; };
  const burst = (n, kmax, gap, rate, runs = 4000, seed = 1, exp = .008) => {  // 결과[k] = k+1장까지 찍었을 때 성공 확률
    const R = rnd(seed), hit = new Float64Array(kmax); for (let r = 0; r < runs; r++) { const bad = new Uint8Array(kmax); for (let i = 0; i < n; i++) for (const [a, b] of closed(R, kmax * gap + exp, rate)) for (let j = Math.max(0, Math.ceil((a - exp) / gap)); j < kmax && j * gap < b; j++) bad[j] = 1; const f = bad.indexOf(0); if (f >= 0) for (let k = f; k < kmax; k++) hit[k]++; } return Array.from(hit, v => v / runs); };
  return { open1, far, need, burst, closed, rnd };
})();
if (typeof module !== 'undefined') module.exports = Blink;
