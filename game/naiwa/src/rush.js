// 狂飙表用的数（FIXUI）。game.js 的 snapshot 和多人 seatview.js 的 snapshot 都调它；只读规则，不改。单位 km/h。
//   规则（config.js rush、logic.js topSpeed）：极速 = (限速 × topMul + extra × min(1, 狂飙秒 / fullSec)) × 车况系数；加成从狂飙秒 > 0 起连续生效，没有门槛
export function rushSnap(p) {
  const R = CONFIG.rush, K = CONFIG.kmhPerMs, lim = Drive.limitAt(p.z), k = Math.min(1, p.heat / R.fullSec);
  const top = Drive.topSpeed(p), f = top / (lim * R.topMul + R.extra * k);   // f = 车况系数（dmgFactor，规则没导出，这样反推）
  return { heat: p.heat, full: R.fullSec, tiers: Math.floor(R.fullSec / R.tierSec), tier: Drive.heatTier(p),
    topKmh: top * K, baseKmh: lim * R.topMul * f * K, maxKmh: (lim * R.topMul + R.extra) * f * K, limKmh: Math.min(lim, top) * K,
    drop: p.heat > 0 && p.vPts === 0 && p.lawfulT > R.grace, holdLeft: p.heat > 0 && p.vPts === 0 ? Math.max(0, R.grace - p.lawfulT) : null };
}
