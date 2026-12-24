/**
 * 箱根駅伝 コースマップ（Leaflet）＋ 高低差グラフ（Canvas）双方向連動モジュール
 * - 外部タイル（OpenStreetMap / 国土地理院）＋ オフラインでも必ず表示される関東・箱根ベースマップ内蔵
 * - タイル読み込み失敗時は自動フォールバックし、真っ灰表示を防止
 * - 地図上・高低差グラフ上ともに「タスキ掛けの走る駅伝ランナー」を表示（○マーカー廃止）
 */

window.HakoneMapElevation = (function () {
  let map = null;
  let currentTileLayer = null;
  let baseVectorLayer = null;
  let routeLayerGroup = null;
  let markerLayerGroup = null;
  let runnerMarker = null;

  const IS_STATIC_PUBLIC_HOST =
    window.location.protocol === "file:" ||
    /(github\.io|pages\.dev|workers\.dev|vercel\.app|netlify\.app)$/i.test(window.location.hostname);

  const TILE_DEFS = {
    gsi_pale: {
      url: IS_STATIC_PUBLIC_HOST
        ? "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
        : "tiles/gsi_pale/{z}/{x}/{y}.png",
      attr: "&copy; 国土地理院"
    },
    gsi_photo: {
      url: IS_STATIC_PUBLIC_HOST
        ? "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg"
        : "tiles/gsi_photo/{z}/{x}/{y}.jpg",
      attr: "&copy; 国土地理院"
    },
    osm: {
      url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      attr: "&copy; OpenStreetMap contributors"
    }
  };

  let currentTileKey = "gsi_pale";
  let currentLeg = "outward"; // 'outward' | 'return'
  let currentSectionFilter = "all"; // 'all' | 1..10
  let activePoints = [];
  let activeHighlights = [];

  let cursorIndex = 0;
  let simTimer = null;
  let simSpeed = 1;
  let simPhase = 0;

  function getGradeColor(grade) {
    if (grade >= 5.0) return "#c62828"; // 激坂（赤）
    if (grade >= 2.0) return "#ef6c00"; // 上り（オレンジ）
    if (grade <= -4.0) return "#1565c0"; // 急下り（濃い青）
    if (grade <= -1.5) return "#0288d1"; // 下り（水色）
    return "#2e7d32"; // 平坦（緑）
  }

  function getGradeLabel(grade) {
    if (grade >= 5.0) return "激坂（上り）";
    if (grade >= 2.0) return "上り坂";
    if (grade <= -4.0) return "急下り";
    if (grade <= -1.5) return "下り坂";
    return "平坦";
  }

  // タスキを掛けた走る駅伝ランナーのSVG文字列を生成
  function buildRunnerSvg(jerseyColor = "#dc2626", tasukiColor = "#facc15", facingLeft = false, running = false) {
    const flip = facingLeft ? ' transform="scale(-1,1)" style="transform-origin:center;"' : "";
    return `
      <div class="ekiden-runner-pin ${running ? "is-running" : ""}" aria-hidden="true">
        <svg viewBox="0 0 36 36" width="34" height="34" xmlns="http://www.w3.org/2000/svg">
          <g${flip}>
            <ellipse cx="18" cy="33" rx="9" ry="2.5" fill="rgba(15,23,42,0.28)"/>
            <path d="M16 22 L10 27 L6 26" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M19 22 L24 27 L27 31" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M17 14 L11 16 L9 20" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M16 12 L22 13 L20 22 L14 21 Z" fill="${jerseyColor}" stroke="#ffffff" stroke-width="1"/>
            <line x1="16" y1="13" x2="21" y2="21" stroke="${tasukiColor}" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M20 14 L25 16 L28 13" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <circle cx="21" cy="7.5" r="4.2" fill="#fed7aa" stroke="#0f172a" stroke-width="1"/>
            <path d="M17 6.8 Q21 5.5 25 6.8" stroke="${jerseyColor}" stroke-width="1.8" fill="none"/>
          </g>
        </svg>
      </div>
    `;
  }

  // Canvas上にタスキ掛けの走る駅伝ランナーを描画（高低差グラフ・並走リプレイ共通）
  function drawCanvasRunner(ctx, x, y, color = "#dc2626", tasuki = "#facc15", phase = 0, scale = 1.0, facingLeft = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facingLeft ? -scale : scale, scale);

    const swing = Math.sin(phase) * 4.5;
    const bounce = Math.abs(Math.cos(phase)) * 1.8;
    ctx.translate(0, -bounce);

    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 7, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(-1, -10);
    ctx.lineTo(-4 - swing * 0.7, -5);
    ctx.lineTo(-7 - swing, -2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(4 + swing * 0.7, -5);
    ctx.lineTo(6 + swing, -1);
    ctx.stroke();

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-1, -17);
    ctx.lineTo(-5 + swing * 0.5, -14);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2.5, -19);
    ctx.lineTo(3.5, -18.5);
    ctx.lineTo(2, -10);
    ctx.lineTo(-3.5, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = tasuki;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-2.2, -18.5);
    ctx.lineTo(2.4, -10.5);
    ctx.stroke();

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2, -17);
    ctx.lineTo(6 - swing * 0.5, -15);
    ctx.stroke();

    ctx.fillStyle = "#fed7aa";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(2.5, -23.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-0.8, -24.5);
    ctx.lineTo(5.8, -24.5);
    ctx.stroke();

    ctx.restore();
  }

  function init() {
    const mapEl = document.getElementById("hakone-map");
    if (!mapEl || typeof L === "undefined") return;

    // MarathonViewerOSS と完全に同じシンプルな Leaflet 初期化方式
    const tileCfg = TILE_DEFS[currentTileKey];
    map = L.map("hakone-map", { zoomControl: true }).setView([35.42, 139.42], 10);
    currentTileLayer = L.tileLayer(tileCfg.url, { attribution: tileCfg.attr, maxZoom: 18 }).addTo(map);
    routeLayerGroup = L.layerGroup().addTo(map);
    markerLayerGroup = L.layerGroup().addTo(map);

    bindControls();
    renderView();
    fetchLiveWeather();
  }

  function switchMapTile(tileKey) {
    if (!TILE_DEFS[tileKey] || !map) return;
    currentTileKey = tileKey;
    const cfg = TILE_DEFS[tileKey];

    document.querySelectorAll("#map-tile-buttons [data-tile]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tile === tileKey);
    });

    if (currentTileLayer) {
      map.removeLayer(currentTileLayer);
    }
    currentTileLayer = L.tileLayer(cfg.url, { attribution: cfg.attr, maxZoom: 18 }).addTo(map);
  }

  function bindControls() {
    // 往路・復路切替
    document.querySelectorAll("[data-leg-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopSim();
        currentLeg = btn.dataset.legBtn;
        currentSectionFilter = "all";
        updateLegButtons();
        renderSectionPills();
        renderView();
      });
    });

    // 地図タイル切替（MarathonViewerOSS 同一方式：淡色地図 / 航空写真 / OSM）
    document.querySelectorAll("#map-tile-buttons [data-tile]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchMapTile(btn.dataset.tile);
      });
    });

    // 走行シミュレーターボタン
    const playBtn = document.getElementById("sim-play-btn");
    if (playBtn) {
      playBtn.addEventListener("click", () => {
        if (simTimer) stopSim();
        else startSim();
      });
    }

    const speedSelect = document.getElementById("sim-speed-select");
    if (speedSelect) {
      speedSelect.addEventListener("change", () => {
        simSpeed = parseFloat(speedSelect.value) || 1;
      });
    }

    // 距離スライダー
    const slider = document.getElementById("course-km-slider");
    if (slider) {
      slider.addEventListener("input", () => {
        stopSim();
        const idx = parseInt(slider.value, 10) || 0;
        simPhase += 0.6;
        setCursor(idx, false);
      });
    }

    // Canvasホバー／タッチ連動
    const canvas = document.getElementById("elevation-canvas");
    if (canvas) {
      const handlePointer = (clientX) => {
        if (!activePoints.length) return;
        const rect = canvas.getBoundingClientRect();
        const padLeft = 42;
        const padRight = 24;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left - padLeft) / Math.max(1, rect.width - padLeft - padRight)));
        const idx = Math.round(ratio * (activePoints.length - 1));
        simPhase += 0.45;
        setCursor(idx, false);
      };
      canvas.addEventListener("mousemove", (e) => {
        if (simTimer) return;
        handlePointer(e.clientX);
      });
      canvas.addEventListener("click", (e) => {
        stopSim();
        handlePointer(e.clientX);
      });
      canvas.addEventListener("touchmove", (e) => {
        if (e.touches && e.touches[0]) {
          stopSim();
          handlePointer(e.touches[0].clientX);
        }
      }, { passive: true });
    }

    window.addEventListener("resize", () => {
      drawElevationCanvas();
      if (map) map.invalidateSize();
    });

    updateLegButtons();
    renderSectionPills();
  }

  function updateLegButtons() {
    document.querySelectorAll("[data-leg-btn]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.legBtn === currentLeg);
    });
  }

  function renderSectionPills() {
    const container = document.getElementById("section-filter-pills");
    if (!container) return;
    const { SECTIONS } = window.HAKONE_DATA;
    const legSections = SECTIONS.filter((s) => s.leg === currentLeg);

    let html = `<button type="button" class="pill-btn ${currentSectionFilter === "all" ? "active" : ""}" data-sec-filter="all">${currentLeg === "outward" ? "往路全体 (107.5km)" : "復路全体 (109.6km)"}</button>`;
    legSections.forEach((s) => {
      html += `<button type="button" class="pill-btn ${String(currentSectionFilter) === String(s.id) ? "active" : ""}" data-sec-filter="${s.id}">${s.name} (${s.distanceKm}km)</button>`;
    });
    container.innerHTML = html;

    container.querySelectorAll("[data-sec-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopSim();
        currentSectionFilter = btn.dataset.secFilter;
        renderSectionPills();
        renderView();
      });
    });
  }

  function renderView() {
    const { ROUTES, SECTIONS } = window.HAKONE_DATA;
    const fullRoute = ROUTES[currentLeg];

    if (currentSectionFilter === "all") {
      activePoints = fullRoute;
      activeHighlights = SECTIONS.filter((s) => s.leg === currentLeg).flatMap((s) =>
        s.highlights.map((h) => ({ ...h, sectionName: s.name }))
      );
    } else {
      const secId = parseInt(currentSectionFilter, 10);
      const sec = SECTIONS.find((s) => s.id === secId);
      activePoints = fullRoute.filter((p) => p.km >= sec.startKm && p.km <= sec.endKm);
      if (activePoints.length < 2) activePoints = fullRoute.filter((p) => p.sectionId === secId);
      activeHighlights = sec ? sec.highlights.map((h) => ({ ...h, sectionName: sec.name })) : [];
    }

    cursorIndex = 0;
    const slider = document.getElementById("course-km-slider");
    if (slider) {
      slider.min = 0;
      slider.max = Math.max(0, activePoints.length - 1);
      slider.value = 0;
    }

    drawMapRoute();
    drawElevationCanvas();
    renderSectionDetailCard();
    setCursor(0, false);
  }

  function updateRunnerMarkerIcon() {
    if (!runnerMarker) return;
    // 往路は大手町(北東)→箱根(南西)なので左向き、復路は右向き
    const facingLeft = currentLeg === "outward";
    runnerMarker.setIcon(
      L.divIcon({
        className: "ekiden-runner-divicon",
        html: buildRunnerSvg("#dc2626", "#facc15", facingLeft, !!simTimer),
        iconSize: [36, 36],
        iconAnchor: [18, 32]
      })
    );
  }

  function drawMapRoute() {
    if (!map || !routeLayerGroup) return;
    routeLayerGroup.clearLayers();
    markerLayerGroup.clearLayers();

    if (activePoints.length < 2) return;

    // 視認性を高める白フチ線
    L.polyline(
      activePoints.map((p) => [p.lat, p.lon]),
      { color: "#ffffff", weight: 8, opacity: 0.9 }
    ).addTo(routeLayerGroup);

    // 勾配ごとにセグメント色分けしてポリライン描画
    for (let i = 0; i < activePoints.length - 1; i++) {
      const a = activePoints[i];
      const b = activePoints[i + 1];
      L.polyline(
        [
          [a.lat, a.lon],
          [b.lat, b.lon]
        ],
        {
          color: getGradeColor(a.grade),
          weight: 5,
          opacity: 0.95
        }
      ).addTo(routeLayerGroup);
    }

    // 勝負所・中継所ピンを配置
    const seen = new Set();
    activeHighlights.forEach((h) => {
      const key = `${h.km}-${h.name}`;
      if (seen.has(key)) return;
      seen.add(key);

      let nearest = activePoints[0];
      let minDiff = Infinity;
      activePoints.forEach((p) => {
        const d = Math.abs(p.km - h.km);
        if (d < minDiff) {
          minDiff = d;
          nearest = p;
        }
      });

      const isRelay = h.name.includes("中継所") || h.name.includes("スタート") || h.name.includes("ゴール");
      const marker = L.circleMarker([nearest.lat, nearest.lon], {
        radius: isRelay ? 6.5 : 4.5,
        fillColor: isRelay ? "#1d4ed8" : "#d97706",
        color: "#ffffff",
        weight: 2,
        fillOpacity: 1
      }).addTo(markerLayerGroup);

      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.45;">
          <strong>${h.name}</strong><br>
          <span style="color:#475569;">${h.sectionName} / ${h.km.toFixed(1)}km地点 / 標高 ${h.elev}m</span><br>
          <div style="margin-top:4px;">${h.note}</div>
        </div>`
      );
    });

    // タスキ掛けの走る駅伝ランナーアイコン（○ではなくSVGランナー）
    const startPt = activePoints[0];
    runnerMarker = L.marker([startPt.lat, startPt.lon], {
      zIndexOffset: 1000,
      icon: L.divIcon({
        className: "ekiden-runner-divicon",
        html: buildRunnerSvg("#dc2626", "#facc15", currentLeg === "outward", false),
        iconSize: [36, 36],
        iconAnchor: [18, 32]
      })
    }).addTo(markerLayerGroup);

    const bounds = L.latLngBounds(activePoints.map((p) => [p.lat, p.lon]));
    map.fitBounds(bounds, { padding: [26, 26] });
  }

  function drawElevationCanvas() {
    const canvas = document.getElementById("elevation-canvas");
    if (!canvas || !activePoints.length) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, rect.width);
    const h = Math.max(165, rect.height);

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, w, h);

    const padLeft = 42;
    const padRight = 24;
    const padTop = 32; // ランナーアイコンが頭切れしないよう余白を確保
    const padBottom = 26;
    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;

    const minKm = activePoints[0].km;
    const maxKm = activePoints[activePoints.length - 1].km;
    const spanKm = Math.max(0.1, maxKm - minKm);

    const elevs = activePoints.map((p) => p.elev);
    const minElev = 0;
    const rawMax = Math.max(...elevs, 40);
    const maxElev = rawMax > 150 ? Math.ceil(rawMax / 100) * 100 : Math.ceil(rawMax / 20) * 20;

    const xOf = (km) => padLeft + ((km - minKm) / spanKm) * plotW;
    const yOf = (elev) => padTop + plotH - ((elev - minElev) / (maxElev - minElev)) * plotH;

    // 景観シルエット（富士山・大手町ビル群・芦ノ湖鳥居）
    if (window.HakoneVisuals && window.HakoneVisuals.drawElevationScenery) {
      window.HakoneVisuals.drawElevationScenery(ctx, padLeft, padTop, plotW, plotH, currentLeg);
    }

    // 背景グリッド（標高）
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.font = "11px 'Meiryo UI', sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";

    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const eVal = Math.round(minElev + ((maxElev - minElev) * i) / yTicks);
      const y = yOf(eVal);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(w - padRight, y);
      ctx.stroke();
      ctx.fillText(`${eVal}m`, padLeft - 6, y + 4);
    }

    // 塗りつぶしエリア
    ctx.beginPath();
    ctx.moveTo(xOf(activePoints[0].km), padTop + plotH);
    activePoints.forEach((p) => ctx.lineTo(xOf(p.km), yOf(p.elev)));
    ctx.lineTo(xOf(activePoints[activePoints.length - 1].km), padTop + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    grad.addColorStop(0, "rgba(37, 99, 235, 0.25)");
    grad.addColorStop(1, "rgba(37, 99, 235, 0.03)");
    ctx.fillStyle = grad;
    ctx.fill();

    // 勾配カラー線
    ctx.lineWidth = 2.5;
    for (let i = 0; i < activePoints.length - 1; i++) {
      const a = activePoints[i];
      const b = activePoints[i + 1];
      ctx.strokeStyle = getGradeColor(a.grade);
      ctx.beginPath();
      ctx.moveTo(xOf(a.km), yOf(a.elev));
      ctx.lineTo(xOf(b.km), yOf(b.elev));
      ctx.stroke();
    }

    // X軸ラベル（距離）
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const kmVal = minKm + (spanKm * i) / xTicks;
      const x = xOf(kmVal);
      ctx.fillText(`${kmVal.toFixed(0)}km`, x, h - 7);
    }

    // 現在カーソル位置：点線＋走る駅伝ランナー描画
    const pt = activePoints[cursorIndex];
    if (pt) {
      const cx = xOf(pt.km);
      const cy = yOf(pt.elev);
      ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padTop);
      ctx.lineTo(cx, padTop + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      drawCanvasRunner(ctx, cx, cy, "#dc2626", "#facc15", simPhase, 1.0, false);
    }
  }

  function setCursor(index, panMap = false) {
    if (!activePoints.length) return;
    cursorIndex = Math.max(0, Math.min(activePoints.length - 1, index));
    const pt = activePoints[cursorIndex];

    const slider = document.getElementById("course-km-slider");
    if (slider) slider.value = cursorIndex;

    if (runnerMarker) {
      runnerMarker.setLatLng([pt.lat, pt.lon]);
      if (panMap && map) map.panTo([pt.lat, pt.lon], { animate: false });
    }

    const activeSecId = currentSectionFilter !== "all" ? Number(currentSectionFilter) : pt.sectionId;
    const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === activeSecId);
    const secKm = sec ? Math.max(0, pt.km - sec.startKm) : pt.km;
    const estPaceSec = 178;
    const elapsedSec = Math.round(pt.km * estPaceSec);
    const startBase = 8 * 3600;

    const readout = document.getElementById("elevation-readout");
    if (readout) {
      readout.innerHTML = `
        <span class="readout-chip"><strong>${sec ? sec.name : ""}</strong>（区間 ${secKm.toFixed(1)}km / 通算 ${pt.km.toFixed(1)}km）</span>
        <span class="readout-chip">標高 <strong>${pt.elev.toFixed(0)}m</strong></span>
        <span class="readout-chip" style="color:${getGradeColor(pt.grade)};">勾配 <strong>${pt.grade > 0 ? "+" : ""}${pt.grade.toFixed(1)}%</strong>（${getGradeLabel(pt.grade)}）</span>
        <span class="readout-chip">先頭目安時刻 <strong>${window.HakonePredictor.formatTime(startBase + elapsedSec, true).replace(/:\d{2}$/, "")}頃</strong></span>
      `;
    }

    // 地点連動の景色・雰囲気カードを更新
    const sceneEl = document.getElementById("live-scene-card");
    if (sceneEl && window.HakoneVisuals && window.HakoneVisuals.getSceneForPoint) {
      const sc = window.HakoneVisuals.getSceneForPoint(
        currentLeg,
        pt.km,
        currentSectionFilter !== "all" ? Number(currentSectionFilter) : null
      );
      if (sceneEl.dataset.sceneKey !== sc.badge) {
        sceneEl.dataset.sceneKey = sc.badge;
        sceneEl.innerHTML = `
          <div class="scene-thumb-wrap">
            <img src="${sc.image}" alt="${sc.title}" class="scene-thumb-img">
            <span class="scene-badge">${sc.badge}</span>
          </div>
          <div class="scene-body">
            <div class="scene-title">${sc.title}</div>
            <p class="scene-desc">${sc.atmosphere}</p>
          </div>
        `;
      }
    }

    drawElevationCanvas();
  }

  function startSim() {
    if (!activePoints.length) return;
    if (cursorIndex >= activePoints.length - 1) cursorIndex = 0;
    const btn = document.getElementById("sim-play-btn");
    if (btn) btn.textContent = "⏸ 停止";
    simTimer = setInterval(() => {
      const step = Math.max(1, Math.round(simSpeed * 2));
      simPhase += 0.75 * simSpeed;
      if (cursorIndex + step >= activePoints.length - 1) {
        setCursor(activePoints.length - 1, false);
        stopSim();
      } else {
        setCursor(cursorIndex + step, false);
      }
    }, 80);
    updateRunnerMarkerIcon();
  }

  function stopSim() {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = null;
    }
    const btn = document.getElementById("sim-play-btn");
    if (btn) btn.textContent = "▶ 走る";
    updateRunnerMarkerIcon();
  }

  function renderSectionDetailCard() {
    const el = document.getElementById("section-info-panel");
    if (!el) return;
    const { SECTIONS, EVENT_META } = window.HAKONE_DATA;

    if (currentSectionFilter === "all") {
      const legSecs = SECTIONS.filter((s) => s.leg === currentLeg);
      const rec = currentLeg === "outward" ? EVENT_META.records.outward : EVENT_META.records.returnLeg;
      el.innerHTML = `
        <div class="sec-card-header">
          <div>
            <h3>${currentLeg === "outward" ? "往路（1〜5区）全107.5km" : "復路（6〜10区）全109.6km"}</h3>
            <p class="muted">大会記録：<strong>${rec.time}</strong>（${rec.team}・${rec.edition}）</p>
          </div>
          <span class="badge badge-blue">区間ボタンで拡大表示</span>
        </div>
        <div class="sec-summary-grid">
          ${legSecs
            .map(
              (s) => `
            <div class="mini-sec-card" data-jump-sec="${s.id}">
              <div class="mini-sec-top">
                <strong>${s.name}</strong>
                <span>${s.distanceKm}km</span>
              </div>
              <div class="mini-sec-route">${s.routeLabel}</div>
              <div class="mini-sec-rec">区間記録：${s.record.time} (${s.record.runner})</div>
              <div class="mini-sec-meta">獲得標高 +${s.elevGainM}m / 最高 ${s.maxElevM}m</div>
            </div>`
            )
            .join("")}
        </div>
      `;
      el.querySelectorAll("[data-jump-sec]").forEach((card) => {
        card.addEventListener("click", () => {
          stopSim();
          currentSectionFilter = card.dataset.jumpSec;
          renderSectionPills();
          renderView();
        });
      });
    } else {
      const sec = SECTIONS.find((s) => String(s.id) === String(currentSectionFilter));
      if (!sec) return;
      el.innerHTML = `
        <div class="sec-card-header">
          <div>
            <h3>${sec.name}：${sec.routeLabel}（${sec.distanceKm}km）</h3>
            <p class="muted">区間記録：<strong>${sec.record.time}</strong>（${sec.record.runner}・${sec.record.team} / ${sec.record.edition}）</p>
          </div>
          <span class="badge ${sec.cutoffMin ? "badge-amber" : "badge-green"}">
            ${sec.cutoffMin ? `${sec.cutoffPlace} 繰り上げ${sec.cutoffMin}分` : sec.cutoffPlace}
          </span>
        </div>
        <p class="sec-desc">${sec.summary}</p>
        <div class="sec-stats-row">
          <div><span class="stat-lbl">獲得標高</span><strong>+${sec.elevGainM}m</strong></div>
          <div><span class="stat-lbl">下り合計</span><strong>-${sec.elevLossM}m</strong></div>
          <div><span class="stat-lbl">最高標高</span><strong>${sec.maxElevM}m</strong></div>
          <div><span class="stat-lbl">給水地点</span><strong>${sec.waterStations.join(" / ")}</strong></div>
        </div>
        <div class="highlights-list">
          <div class="highlights-title">勝負所・注目ポイント（クリックで地図移動）</div>
          ${sec.highlights
            .map(
              (h) => `
            <button type="button" class="highlight-item" data-jump-km="${h.km}">
              <span class="hl-km">${h.km.toFixed(1)}km</span>
              <span class="hl-name">${h.name} <small>(標高${h.elev}m)</small></span>
              <span class="hl-note">${h.note}</span>
            </button>`
            )
            .join("")}
        </div>
      `;

      el.querySelectorAll("[data-jump-km]").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopSim();
          const targetKm = parseFloat(btn.dataset.jumpKm);
          let bestIdx = 0;
          let bestDiff = Infinity;
          activePoints.forEach((p, idx) => {
            const d = Math.abs(p.km - targetKm);
            if (d < bestDiff) {
              bestDiff = d;
              bestIdx = idx;
            }
          });
          setCursor(bestIdx, true);
        });
      });
    }
  }

  async function fetchLiveWeather() {
    const el = document.getElementById("weather-strip");
    if (!el) return;
    const spots = [
      { name: "大手町", lat: 35.6869, lon: 139.7652 },
      { name: "平塚(湘南)", lat: 35.3193, lon: 139.3547 },
      { name: "箱根・芦ノ湖", lat: 35.1912, lon: 139.0267 }
    ];

    try {
      const results = await Promise.all(
        spots.map(async (s) => {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=temperature_2m,wind_speed_10m&timezone=Asia%2FTokyo`;
          const res = await fetch(url);
          if (!res.ok) throw new Error("weather fetch failed");
          const data = await res.json();
          return {
            name: s.name,
            temp: data.current?.temperature_2m,
            wind: data.current?.wind_speed_10m
          };
        })
      );
      el.innerHTML = results
        .map(
          (w) =>
            `<span class="weather-chip">🌤 ${w.name}: <strong>${w.temp}°C</strong> / 風 ${w.wind}km/h</span>`
        )
        .join("");
    } catch (e) {
      el.innerHTML = `<span class="weather-chip">🌤 沿道気象：オフライン表示（平年目安：大手町 5°C / 湘南 8°C / 箱根芦ノ湖 0°C）</span>`;
    }
  }

  function invalidateMap() {
    if (map) {
      setTimeout(() => {
        map.invalidateSize();
        drawElevationCanvas();
      }, 60);
    }
  }

  // リアル追跡モジュールから任意の往路/復路・通算kmへランナーと地図・景色を同期移動
  function syncToKm(leg, totalKm, opts = {}) {
    stopSim();
    const needLegSwitch = currentLeg !== leg;
    if (needLegSwitch) {
      currentLeg = leg;
      currentSectionFilter = "all";
      updateLegButtons();
      renderSectionPills();
      renderView();
    } else if (currentSectionFilter !== "all") {
      // 区間絞り込み中に対象区間外へ進んだら全体表示または新区間へ自動切替
      const sec = window.HAKONE_DATA.SECTIONS.find((s) => String(s.id) === String(currentSectionFilter));
      if (!sec || totalKm < sec.startKm || totalKm > sec.endKm) {
        currentSectionFilter = "all";
        renderSectionPills();
        renderView();
      }
    }

    if (!activePoints.length) return null;

    // 最寄りポイントを探索
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < activePoints.length; i++) {
      const d = Math.abs(activePoints[i].km - totalKm);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = i;
      }
    }

    simPhase += opts.phaseStep || 0.5;
    setCursor(bestIdx, !!opts.panMap);
    if (runnerMarker && opts.running !== undefined) {
      const facingLeft = currentLeg === "outward";
      runnerMarker.setIcon(
        L.divIcon({
          className: "ekiden-runner-divicon",
          html: buildRunnerSvg("#dc2626", "#facc15", facingLeft, !!opts.running),
          iconSize: [36, 36],
          iconAnchor: [18, 32]
        })
      );
    }
    return activePoints[bestIdx];
  }

  return {
    init,
    invalidateMap,
    drawCanvasRunner,
    syncToKm
  };
})();
