// Real-time HK Transport Department + Telegram live traffic feed with 90s Vercel Edge CDN cache
// Zero external dependencies, $0/month even at scale (s-maxage=90 shares 1 upstream fetch across all users)

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; TodayRouteHK/1.0)" };

const CORRIDOR_KWS = {
  tolo: ["吐露港", "粉嶺公路", "新田公路", "元洲仔", "科學園", "馬料水", "大埔公路沙田段", "康樂園", "白石角", "沙田馬場"],
  tailam_shingmun: ["大欖隧道", "青朗公路", "屯門公路", "汀九橋", "城門隧道", "象鼻山路"],
  tailam_taiporoad: ["大欖隧道", "青朗公路", "汀九橋", "呈祥道", "大埔道", "琵琶山", "沙田嶺"],
  tmr_taiporoad: ["元朗公路", "屯門公路", "深井", "汀九", "荃灣路", "呈祥道", "大埔道", "琵琶山", "沙田嶺"],
};
const IGNORE_NON_HIGHWAY = ["郊野公園", "大棠山道", "大棠", "紅葉"];
const CLEARED = ["已解封", "已清理", "恢復正常", "重開", "回復正常"];
const ACC = ["交通意外", "意外", "撞車", "相撞", "翻側", "碰撞"];
const CLOSURE = ["封閉", "快線", "慢線", "中線", "全線", "部分行車線"];

const ROUTE_SEGMENTS = {
  tolo: [
    { id: "santin", label: "新田公路", roads: ["新田公路"], dir_yl_to_tw: ["N"], dir_tw_to_yl: ["S"] },
    { id: "fanling", label: "粉嶺公路", roads: ["粉嶺公路"], exclude: ["粉嶺繞道"], dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
    { id: "tolo_main", label: "吐露港公路", roads: ["吐露港公路"], dir_yl_to_tw: ["S"], dir_tw_to_yl: ["N"] },
    { id: "shatin_tpr", label: "沙田大埔道", roads: ["大埔公路沙田段", "大埔公路-沙田段"], dir_yl_to_tw: ["S", "W"], dir_tw_to_yl: ["N"] },
  ],
  tailam_shingmun: [
    { id: "tailam", label: "青朗／大欖", roads: ["青朗公路"], dir_yl_to_tw: ["S"], dir_tw_to_yl: ["N"] },
    { id: "tingkau_tmr", label: "汀九／屯公", roads: ["屯門公路"], min_lng: 114.071, dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
    { id: "cheungpeishan", label: "象鼻山路", roads: ["象鼻山路"], dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
    { id: "shingmun", label: "城隧／大圍", roads: ["城門隧道公路", "城門隧道"], dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
  ],
  tailam_taiporoad: [
    { id: "tailam", label: "青朗／大欖", roads: ["青朗公路"], dir_yl_to_tw: ["S"], dir_tw_to_yl: ["N"] },
    { id: "tingkau_tmr", label: "汀九／屯公", roads: ["屯門公路"], min_lng: 114.071, dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
    { id: "tsuenwan_rd", label: "荃灣路", roads: ["荃灣路"], dir_yl_to_tw: ["S"], dir_tw_to_yl: ["N"] },
    { id: "chingcheung", label: "呈祥道", roads: ["呈祥道"], exclude: ["龍翔道"], dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
  ],
  tmr_taiporoad: [
    { id: "yl_hwy", label: "元朗公路", roads: ["元朗公路"], max_lng: 114.035, dir_yl_to_tw: ["W"], dir_tw_to_yl: ["E"] },
    { id: "tmr_full", label: "屯門公路", roads: ["屯門公路"], dir_yl_to_tw: ["S", "E"], dir_tw_to_yl: ["N", "W"] },
    { id: "tsuenwan_rd", label: "荃灣路", roads: ["荃灣路"], dir_yl_to_tw: ["S"], dir_tw_to_yl: ["N"] },
    { id: "chingcheung", label: "呈祥道", roads: ["呈祥道"], exclude: ["龍翔道"], dir_yl_to_tw: ["E"], dir_tw_to_yl: ["W"] },
  ],
};

const BASELINES = {
  tolo: {
    min: 31, urban_min: 8.5,
    seg_cfg: { santin: [7.5, 82], fanling: [9.0, 84], tolo_main: [9.5, 84], shatin_tpr: [4.5, 62] },
  },
  tailam_shingmun: {
    min: 34, urban_min: 8.0,
    seg_cfg: { tailam: [9.5, 78], tingkau_tmr: [4.5, 68], cheungpeishan: [3.5, 60], shingmun: [6.5, 68] },
  },
  tailam_taiporoad: {
    min: 35, urban_min: 8.5,
    seg_cfg: { tailam: [9.5, 78], tingkau_tmr: [4.5, 68], tsuenwan_rd: [5.5, 70], chingcheung: [5.5, 60] },
  },
  tmr_taiporoad: {
    min: 43, urban_min: 9.0,
    seg_cfg: { yl_hwy: [7.0, 78], tmr_full: [15.5, 72], tsuenwan_rd: [5.5, 70], chingcheung: [5.5, 60] },
  },
};

const CURATED_CAM_DETECTORS = {
  SW113F: ["TDS90069", "TDS90070"],
  BC101F: ["TDS90077", "TDS90076"],
  BC102F: ["TDS90081", "TDS90083"],
  FH104F: ["TDS90089", "TDS90090", "TDS90091"],
  FH706F: ["AID09156", "AID09155"],
  ST701F: ["TDS90002", "TDS90001"],
  AID90009: ["AID90009"],
  TDS90010: ["TDS90010"],
  ST112F: ["TDS90010", "AID09112"],
  TDS30006: ["TDS30006"],
  TDS30002: ["TDS30002"],
  AID03201: ["AID03201"],
  TR105F: ["TDS91004", "TDS91005", "TDS91006"],
  TR101F: ["AID09102", "AID09101"],
  AID09104: ["AID09104"],
  AID09109: ["AID09109"],
  AID09110: ["AID09110"],
  AID09112: ["AID09112"],
  TW120F: ["AID05202", "AID05203"],
  AID05207: ["AID05207"],
  AID07201: ["AID07201"],
  K802F: ["AID07205"],
  SW112F: ["TDS91051", "TDS91052"],
  SW109F: ["TDS91044", "TDS91045"],
  SW108F: ["TDS91043", "TDS91042"],
  TDS91041: ["TDS91041"],
  TR706F: ["TDS91038"],
  TR119F: ["TDS91030", "TDS91031"],
  TR116F: ["TDS91020", "TDS91021", "TDS91022"],
  TR107F: ["TDS91009", "TDS91010", "TDS91011"],
};

let catalogCache = null;
let catalogFetchedAt = 0;

function hktParts(nowMs) {
  const hkt = new Date(nowMs + 8 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const y = hkt.getUTCFullYear();
  const mo = pad(hkt.getUTCMonth() + 1);
  const d = pad(hkt.getUTCDate());
  const h = pad(hkt.getUTCHours());
  const mi = pad(hkt.getUTCMinutes());
  const s = pad(hkt.getUTCSeconds());
  return {
    iso: `${y}-${mo}-${d}T${h}:${mi}:${s}+08:00`,
    hm: `${h}:${mi}`,
    hour: hkt.getUTCHours(),
    minute: hkt.getUTCMinutes(),
    dow: hkt.getUTCDay(), // 0=Sun, 6=Sat
  };
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function classify(txt) {
  const hasAcc = ACC.some((w) => txt.includes(w));
  if (IGNORE_NON_HIGHWAY.some((w) => txt.includes(w)) && !hasAcc) {
    return { corridors: [], is_cleared: false, is_accident: false, severity: "low" };
  }
  const corridors = Object.entries(CORRIDOR_KWS)
    .filter(([, kws]) => kws.some((w) => txt.includes(w)))
    .map(([cid]) => cid);
  const is_cleared = CLEARED.some((w) => txt.includes(w));
  const hasCl = CLOSURE.some((w) => txt.includes(w));
  let severity = "low";
  if (is_cleared) severity = "low";
  else if (hasAcc && (hasCl || txt.includes("龍尾"))) severity = "high";
  else if (hasAcc || txt.includes("壞車") || txt.includes("擠塞") || txt.includes("車龍") || txt.includes("行車緩慢") || hasCl) severity = "medium";
  return { corridors, is_cleared, is_accident: hasAcc, severity };
}

function parseTdDateMs(raw) {
  const m = String(raw || "").trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+(AM|PM)\s+(\d{1,2}):(\d{2}):(\d{2})$/i);
  if (!m) return null;
  let [, y, mo, d, ap, h, mi, s] = m;
  let hr = Number(h);
  if (ap.toUpperCase() === "PM" && hr !== 12) hr += 12;
  if (ap.toUpperCase() === "AM" && hr === 12) hr = 0;
  // Treat as HKT (+08:00)
  return Date.UTC(Number(y), Number(mo) - 1, Number(d), hr - 8, Number(mi), Number(s));
}

async function fetchText(url, timeoutMs = 8500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: HEADERS, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

async function getCatalog() {
  if (catalogCache && Date.now() - catalogFetchedAt < 6 * 3600 * 1000) return catalogCache;
  try {
    const txt = await fetchText("https://f00147kelvin.github.io/tolo-traffic-pwa/hk-catalog.json", 6000);
    const parsed = JSON.parse(txt);
    if (parsed && Array.isArray(parsed.detectors)) {
      catalogCache = parsed;
      catalogFetchedAt = Date.now();
    }
  } catch {
    // non-fatal; all_speeds still works for all custom routes
  }
  return catalogCache;
}

function parseSpeedsXml(xml) {
  const latest = {};
  const detRe = /<detector>([\s\S]*?)<\/detector>/g;
  let m;
  while ((m = detRe.exec(xml)) !== null) {
    const blk = m[1];
    const idM = blk.match(/<detector_id>\s*([^<\s]+)\s*<\/detector_id>/);
    if (!idM) continue;
    const did = idM[1];
    const laneRe = /<lane>([\s\S]*?)<\/lane>/g;
    let lm;
    let sum = 0;
    let cnt = 0;
    while ((lm = laneRe.exec(blk)) !== null) {
      const lb = lm[1];
      if (!/<valid>\s*Y\s*<\/valid>/i.test(lb)) continue;
      const spM = lb.match(/<speed>\s*([0-9.]+)\s*<\/speed>/);
      if (!spM) continue;
      const sp = Number(spM[1]);
      if (sp >= 1 && sp <= 130) {
        sum += sp;
        cnt += 1;
      }
    }
    if (cnt > 0) latest[did] = sum / cnt;
  }
  return latest;
}

function parseTdNews(xml, nowMs) {
  const out = [];
  const msgRe = /<message>([\s\S]*?)<\/message>/g;
  let m;
  while ((m = msgRe.exec(xml)) !== null) {
    const blk = m[1];
    const tcM = blk.match(/<ChinText>([\s\S]*?)<\/ChinText>/) || blk.match(/<ChinShort>([\s\S]*?)<\/ChinShort>/);
    if (!tcM) continue;
    const txt = decodeEntities(tcM[1]).trim();
    if (!txt) continue;
    const cls = classify(txt);
    if (!cls.corridors.length && cls.severity === "low" && !cls.is_accident) continue;
    const dtM = blk.match(/<ReferenceDate>([\s\S]*?)<\/ReferenceDate>/);
    const rawDt = dtM ? decodeEntities(dtM[1]).trim() : "";
    const dtMs = parseTdDateMs(rawDt);
    const elapsed = dtMs != null ? Math.max(0, Math.floor((nowMs - dtMs) / 60000)) : null;
    const tdisp = dtMs != null ? hktParts(dtMs).hm : rawDt;
    out.push({
      source: "運輸署特別交通消息",
      text: txt,
      time_display: tdisp,
      elapsed_minutes: elapsed,
      ...cls,
    });
  }
  return out;
}

function parseTelegram(htmlTxt, nowMs) {
  const out = [];
  const blocks = htmlTxt.split('<div class="tgme_widget_message_wrap').slice(1).slice(-35);
  for (const blk of blocks) {
    const tm = blk.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!tm) continue;
    const clean = decodeEntities(tm[1].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim();
    if (!clean) continue;
    const cls = classify(clean);
    if (!cls.corridors.length && cls.severity === "low" && !cls.is_accident) continue;
    const dtM = blk.match(/<time[^>]+datetime="([^"]+)"/);
    let elapsed = null;
    let tdisp = "";
    if (dtM) {
      const dtMs = Date.parse(dtM[1]);
      if (!Number.isNaN(dtMs)) {
        elapsed = Math.max(0, Math.floor((nowMs - dtMs) / 60000));
        if (elapsed > 180) continue;
        tdisp = hktParts(dtMs).hm;
      }
    }
    out.push({
      source: "Telegram @HK_Traffic_News",
      text: clean.slice(0, 260),
      time_display: tdisp,
      elapsed_minutes: elapsed,
      ...cls,
    });
  }
  return out;
}

function segSortKey(segId, lat, lng, bound) {
  if (segId === "santin") return [0, lat];
  if (["fanling", "tingkau_tmr", "cheungpeishan", "shingmun", "chingcheung"].includes(segId)) return [0, lng];
  if (["tolo_main", "shatin_tpr", "tailam", "tsuenwan_rd"].includes(segId)) return [0, -lat];
  if (segId === "yl_hwy") return [0, -lng];
  if (segId === "tmr_full") return bound === "S" ? [0, -lat] : [1, lng];
  return [0, lng];
}

function computeRouteSpeeds(latestDetSpeed, catalog, hkt) {
  const routeSpeeds = {};
  if (!catalog || !Array.isArray(catalog.detectors)) return routeSpeeds;

  const segSamples = {};
  for (const [cid, segs] of Object.entries(ROUTE_SEGMENTS)) {
    segSamples[cid] = {};
    for (const seg of segs) segSamples[cid][seg.id] = { yl_to_tw: [], tw_to_yl: [] };
  }

  for (const row of catalog.detectors) {
    const [did, roadTc, bound, lat, lng, isCctv] = row;
    const sp = latestDetSpeed[did];
    if (sp == null) continue;
    for (const [cid, segs] of Object.entries(ROUTE_SEGMENTS)) {
      for (const seg of segs) {
        if (!seg.roads.some((r) => roadTc.includes(r))) continue;
        if (seg.exclude && seg.exclude.some((ex) => roadTc.includes(ex))) continue;
        if (seg.min_lng != null && lng && lng < seg.min_lng) continue;
        if (seg.max_lng != null && lng && lng > seg.max_lng) continue;
        if (seg.dir_yl_to_tw.includes(bound)) segSamples[cid][seg.id].yl_to_tw.push([sp, roadTc, did, lat, lng, bound, isCctv]);
        if (seg.dir_tw_to_yl.includes(bound)) segSamples[cid][seg.id].tw_to_yl.push([sp, roadTc, did, lat, lng, bound, isCctv]);
      }
    }
  }

  const hktHm = hkt.hour * 60 + hkt.minute;
  const isWeekend = hkt.dow === 0 || hkt.dow === 6;
  const isPeak = (hktHm >= 450 && hktHm <= 570) || (hktHm >= 1050 && hktHm <= 1200) || (isWeekend && hktHm >= 720 && hktHm <= 1200);
  const urbanMult = isPeak ? 1.25 : 1.05;

  function summarize(cid, dirKey) {
    const cfg = BASELINES[cid];
    const segOut = [];
    const allVals = [];
    const allRaw = [];
    const slowCameras = [];
    const seenSlow = new Set();

    for (const seg of ROUTE_SEGMENTS[cid]) {
      const chosen = segSamples[cid][seg.id][dirKey];
      if (chosen.length) {
        const avgS = Math.round(chosen.reduce((a, x) => a + x[0], 0) / chosen.length);
        segOut.push({ id: seg.id, label: seg.label, kmh: avgS, count: chosen.length });
        for (const x of chosen) {
          allVals.push(x[0]);
          allRaw.push(x);
        }
        if (dirKey === "yl_to_tw") {
          const ordered = [...chosen].sort((a, b) => {
            const ka = segSortKey(seg.id, a[3], a[4], a[5]);
            const kb = segSortKey(seg.id, b[3], b[4], b[5]);
            return ka[0] - kb[0] || ka[1] - kb[1];
          });
          for (const [spVal, rTc, did, , , , isCctv] of ordered) {
            const kmhI = Math.round(spVal);
            if (kmhI <= 48 && !seenSlow.has(did) && isCctv) {
              seenSlow.add(did);
              slowCameras.push({ key: did, label: rTc, kmh: kmhI, cls: kmhI <= 25 ? "bad" : "warn" });
            }
          }
        }
      } else {
        segOut.push({ id: seg.id, label: seg.label, kmh: null, count: 0 });
      }
    }
    if (!allVals.length) return null;
    const avgKmh = Math.round(allVals.reduce((a, b) => a + b, 0) / allVals.length);
    const sortedRaw = [...allRaw].sort((a, b) => a[0] - b[0]);
    const p10Idx = Math.max(0, Math.floor(sortedRaw.length * 0.1));
    const bSpeed = Math.round(sortedRaw[p10Idx][0]);
    const bRoad = sortedRaw[p10Idx][1];
    const loSpeed = sortedRaw[0][0];
    const loRoad = sortedRaw[0][1];
    const hiSpeed = sortedRaw[sortedRaw.length - 1][0];
    const hiRoad = sortedRaw[sortedRaw.length - 1][1];

    let segTotalMin = cfg.urban_min * urbanMult;
    for (const segItem of segOut) {
      const [kmLen, freeV] = cfg.seg_cfg[segItem.id] || [6.0, 68.0];
      const spV = segItem.kmh != null ? Number(segItem.kmh) : freeV;
      const effV = Math.max(12.0, Math.min(freeV, spV));
      segTotalMin += (kmLen / effV) * 60.0;
    }
    let estMin = Math.round(segTotalMin);
    if (bSpeed <= 22) estMin += 8;
    else if (bSpeed <= 35) estMin += 4;
    else if (Math.round(loSpeed) <= 48) estMin += 2;

    return {
      avg_kmh: avgKmh,
      min_kmh: bSpeed,
      bottleneck_road: bRoad,
      lowest_kmh: Math.round(loSpeed),
      lowest_road: loRoad,
      highest_kmh: Math.round(hiSpeed),
      highest_road: hiRoad,
      detector_count: allRaw.length,
      live_min: estMin,
      extra_min: Math.max(0, estMin - cfg.min),
      eta_source: "segment_model",
      segments: segOut,
      slow_cameras: slowCameras,
    };
  }

  for (const cid of Object.keys(ROUTE_SEGMENTS)) {
    routeSpeeds[cid] = {
      yl_to_tw: summarize(cid, "yl_to_tw"),
      tw_to_yl: summarize(cid, "tw_to_yl"),
    };
  }
  return routeSpeeds;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();

  const nowMs = Date.now();
  const hkt = hktParts(nowMs);

  const [speedRes, tdRes, tgRes, catalog] = await Promise.allSettled([
    fetchText("https://resource.data.one.gov.hk/td/traffic-detectors/rawSpeedVol-all.xml", 9000),
    fetchText("https://www.td.gov.hk/tc/special_news/trafficnews.xml", 7000),
    fetchText("https://t.me/s/HK_Traffic_News", 6000),
    getCatalog(),
  ]);

  let speeds_ok = false;
  let latestDetSpeed = {};
  if (speedRes.status === "fulfilled" && speedRes.value) {
    latestDetSpeed = parseSpeedsXml(speedRes.value);
    speeds_ok = Object.keys(latestDetSpeed).length > 50;
  }

  let td_ok = false;
  let incidents = [];
  if (tdRes.status === "fulfilled" && tdRes.value) {
    td_ok = true;
    incidents.push(...parseTdNews(tdRes.value, nowMs));
  }

  let tg_ok = false;
  if (tgRes.status === "fulfilled" && tgRes.value) {
    tg_ok = true;
    incidents.push(...parseTelegram(tgRes.value, nowMs));
  }

  const camera_speeds = {};
  for (const [camKey, detIds] of Object.entries(CURATED_CAM_DETECTORS)) {
    const vals = detIds.map((d) => latestDetSpeed[d]).filter((v) => v != null);
    if (vals.length) camera_speeds[camKey] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  const all_speeds = {};
  for (const [did, sp] of Object.entries(latestDetSpeed)) {
    all_speeds[did] = Math.round(sp);
  }

  const catObj = catalog.status === "fulfilled" ? catalog.value : null;
  const route_speeds = speeds_ok ? computeRouteSpeeds(latestDetSpeed, catObj, hkt) : {};

  // Cache 90s at Vercel Edge CDN + 60s stale-while-revalidate => always <=2 min fresh, $0/month!
  res.setHeader("Cache-Control", speeds_ok ? "public, s-maxage=90, stale-while-revalidate=60" : "no-store");
  res.status(speeds_ok ? 200 : 503).json({
    updated_at: hkt.iso,
    updated_at_display: hkt.hm,
    source: "vercel_live",
    td_ok,
    tg_ok,
    speeds_ok,
    incidents,
    route_speeds,
    camera_speeds,
    all_speeds,
  });
}
