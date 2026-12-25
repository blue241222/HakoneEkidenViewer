/**
 * 箱根駅伝 2027 スマホ専用シンプル版コントローラ
 * - 既存データ（HAKONE_DATA / HakoneVisuals / HakonePredictor / localStorage）をPC版と100%共有
 * - 3ボトムタブ（コース / 選手・チーム / リアル）で1画面1用途に分離
 */
(function () {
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

  const RUNNER_SPRITES = [
    "assets/runner_f1.png?v=20261224n",
    "assets/runner_f2.png?v=20261224n"
  ];
  const spriteImgs = RUNNER_SPRITES.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });

  function gradeColor(g) {
    if (g >= 5.0) return "#c62828";
    if (g >= 2.0) return "#ef6c00";
    if (g <= -4.0) return "#1565c0";
    if (g <= -1.5) return "#0288d1";
    return "#2e7d32";
  }

  function gradeLabel(g) {
    if (g >= 5.0) return "激坂";
    if (g >= 2.0) return "上り";
    if (g <= -4.0) return "急下り";
    if (g <= -1.5) return "下り";
    return "平坦";
  }

  function runnerPinHtml(facingLeft, frameIdx) {
    return `<div class="ekiden-runner-pin ${facingLeft ? "is-left" : ""}">
      <span class="runner-pulse-ring"></span>
      <img src="${RUNNER_SPRITES[frameIdx % 2]}" class="runner-sprite-img" alt="" width="48" height="48">
    </div>`;
  }

  function addMergedRoutePolylines(layerGroup, pts) {
    if (pts.length < 2) return;
    L.polyline(pts.map((p) => [p.lat, p.lon]), {
      color: "#ffffff", weight: 7, opacity: 0.9, lineCap: "round", lineJoin: "round"
    }).addTo(layerGroup);

    let col = gradeColor(pts[0].grade);
    let coords = [[pts[0].lat, pts[0].lon]];
    for (let i = 0; i < pts.length - 1; i++) {
      const c = gradeColor(pts[i].grade);
      const nxt = [pts[i + 1].lat, pts[i + 1].lon];
      if (c === col) {
        coords.push(nxt);
      } else {
        L.polyline(coords, { color: col, weight: 4.5, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(layerGroup);
        col = c;
        coords = [[pts[i].lat, pts[i].lon], nxt];
      }
    }
    if (coords.length >= 2) {
      L.polyline(coords, { color: col, weight: 4.5, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(layerGroup);
    }
  }

  // =========================================================
  // TAB 1: コース（地図・高低差・景色・勝負所）
  // =========================================================
  const CourseView = (function () {
    let map = null;
    let tileLayer = null;
    let routeGroup = null;
    let markerGroup = null;
    let progressLine = null;
    let runnerMarker = null;

    let tileKey = "gsi_pale";
    let leg = "outward";
    let secFilter = "all";
    let pts = [];
    let highlights = [];
    let cursor = 0;
    let phase = 0;
    let simTimer = null;

    function init() {
      const el = document.getElementById("mc-map");
      if (!el || typeof L === "undefined") return;
      map = L.map("mc-map", { zoomControl: true }).setView([35.42, 139.42], 10);
      tileLayer = L.tileLayer(TILE_DEFS[tileKey].url, { attribution: TILE_DEFS[tileKey].attr, maxZoom: 18 }).addTo(map);
      routeGroup = L.layerGroup().addTo(map);
      markerGroup = L.layerGroup().addTo(map);

      document.querySelectorAll("[data-mc-leg]").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopSim();
          leg = btn.dataset.mcLeg;
          secFilter = "all";
          document.querySelectorAll("[data-mc-leg]").forEach((b) => b.classList.toggle("active", b === btn));
          renderPills();
          renderRoute();
        });
      });

      document.querySelectorAll("[data-mc-tile]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tileKey = btn.dataset.mcTile;
          document.querySelectorAll("[data-mc-tile]").forEach((b) => b.classList.toggle("active", b === btn));
          if (tileLayer) map.removeLayer(tileLayer);
          tileLayer = L.tileLayer(TILE_DEFS[tileKey].url, { attribution: TILE_DEFS[tileKey].attr, maxZoom: 18 }).addTo(map);
        });
      });

      const playBtn = document.getElementById("mc-play-btn");
      if (playBtn) playBtn.addEventListener("click", () => (simTimer ? stopSim() : startSim()));

      const slider = document.getElementById("mc-slider");
      if (slider) {
        slider.addEventListener("input", () => {
          stopSim();
          phase += 0.6;
          setCursor(parseInt(slider.value, 10) || 0, false);
        });
      }

      const canvas = document.getElementById("mc-elev-canvas");
      if (canvas) {
        const moveByX = (clientX) => {
          if (!pts.length) return;
          const r = canvas.getBoundingClientRect();
          const padL = 38, padR = 16;
          const ratio = Math.max(0, Math.min(1, (clientX - r.left - padL) / Math.max(1, r.width - padL - padR)));
          phase += 0.5;
          setCursor(Math.round(ratio * (pts.length - 1)), false);
        };
        canvas.addEventListener("click", (e) => { stopSim(); moveByX(e.clientX); });
        canvas.addEventListener("touchmove", (e) => {
          if (e.touches && e.touches[0]) { stopSim(); moveByX(e.touches[0].clientX); }
        }, { passive: true });
      }

      renderPills();
      renderRoute();
    }

    function renderPills() {
      const box = document.getElementById("mc-section-pills");
      if (!box) return;
      const secs = window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === leg);
      let html = `<button type="button" class="m-pill ${secFilter === "all" ? "active" : ""}" data-mc-sec="all">${leg === "outward" ? "往路全体" : "復路全体"}</button>`;
      secs.forEach((s) => {
        html += `<button type="button" class="m-pill ${String(secFilter) === String(s.id) ? "active" : ""}" data-mc-sec="${s.id}">${s.name} (${s.distanceKm}km)</button>`;
      });
      box.innerHTML = html;
      box.querySelectorAll("[data-mc-sec]").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopSim();
          secFilter = btn.dataset.mcSec;
          renderPills();
          renderRoute();
        });
      });
    }

    function facingLeftAt(idx) {
      if (!pts.length) return leg === "outward";
      const baseKm = pts[idx].km;
      let lo = idx, hi = idx;
      while (lo > 0 && baseKm - pts[lo].km < 0.08) lo--;
      while (hi < pts.length - 1 && pts[hi].km - baseKm < 0.08) hi++;
      const dLon = pts[hi].lon - pts[lo].lon;
      return Math.abs(dLon) < 1e-6 ? leg === "outward" : dLon < 0;
    }

    function renderRoute() {
      const { ROUTES, SECTIONS } = window.HAKONE_DATA;
      const full = ROUTES[leg];
      if (secFilter === "all") {
        pts = full;
        highlights = SECTIONS.filter((s) => s.leg === leg).flatMap((s) => s.highlights.map((h) => ({ ...h, secName: s.name })));
      } else {
        const sid = Number(secFilter);
        const sec = SECTIONS.find((s) => s.id === sid);
        pts = full.filter((p) => p.km >= sec.startKm && p.km <= sec.endKm);
        if (pts.length < 2) pts = full.filter((p) => p.sectionId === sid);
        highlights = sec ? sec.highlights.map((h) => ({ ...h, secName: sec.name })) : [];
      }

      routeGroup.clearLayers();
      markerGroup.clearLayers();
      addMergedRoutePolylines(routeGroup, pts);

      progressLine = L.polyline([[pts[0].lat, pts[0].lon]], {
        color: "#facc15", weight: 3.5, opacity: 0.95, dashArray: "7 5"
      }).addTo(routeGroup);

      // 中継所・勝負所ピン
      const seen = new Set();
      highlights.forEach((h) => {
        const k = `${h.km}-${h.name}`;
        if (seen.has(k)) return;
        seen.add(k);
        let best = pts[0], minD = Infinity;
        pts.forEach((p) => { const d = Math.abs(p.km - h.km); if (d < minD) { minD = d; best = p; } });
        const isRelay = /中継所|スタート|ゴール/.test(h.name);
        L.circleMarker([best.lat, best.lon], {
          radius: isRelay ? 6 : 4, fillColor: isRelay ? "#1d4ed8" : "#d97706",
          color: "#ffffff", weight: 2, fillOpacity: 1
        }).bindPopup(`<strong>${h.name}</strong><br>${h.secName} / ${h.km.toFixed(1)}km / 標高${h.elev}m`).addTo(markerGroup);
      });

      runnerMarker = L.marker([pts[0].lat, pts[0].lon], {
        zIndexOffset: 1000,
        icon: L.divIcon({ className: "ekiden-runner-divicon", html: runnerPinHtml(facingLeftAt(0), 0), iconSize: [52, 52], iconAnchor: [26, 46] })
      }).addTo(markerGroup);

      map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])), { padding: [20, 20] });

      const slider = document.getElementById("mc-slider");
      if (slider) { slider.min = 0; slider.max = Math.max(0, pts.length - 1); slider.value = 0; }

      renderHighlightsCard();
      setCursor(0, false);
    }

    function renderHighlightsCard() {
      const box = document.getElementById("mc-highlights-card");
      if (!box) return;
      const secs = window.HAKONE_DATA.SECTIONS;
      let headHtml = "";
      if (secFilter !== "all") {
        const s = secs.find((x) => x.id === Number(secFilter));
        if (s) {
          headHtml = `
            <div class="m-row-between m-mb6">
              <strong class="m-sec-title">${s.name}：${s.routeLabel}</strong>
              <span class="m-badge m-badge-blue">${s.distanceKm}km</span>
            </div>
            <div class="m-hint m-mb6">区間記録：<strong>${s.record.time}</strong>（${s.record.runner} / ${s.record.team}）｜獲得+${s.elevGainM}m / 最高${s.maxElevM}m</div>
          `;
        }
      } else {
        headHtml = `<div class="m-sec-title m-mb6">${leg === "outward" ? "往路" : "復路"}の主な見どころ（タップで地図移動）</div>`;
      }

      const items = highlights.slice(0, secFilter === "all" ? 8 : 10).map((h) => `
        <button type="button" class="m-hl-item" data-jump-km="${h.km}">
          <div>
            <div class="m-hl-name">${h.name}</div>
            <div class="m-hl-note">${h.note}</div>
          </div>
          <span class="m-hl-km">${h.km.toFixed(1)}km</span>
        </button>
      `).join("");

      box.innerHTML = `${headHtml}<div class="m-hl-list">${items}</div>`;
      box.querySelectorAll("[data-jump-km]").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopSim();
          const targetKm = parseFloat(btn.dataset.jumpKm);
          let bestIdx = 0, minD = Infinity;
          pts.forEach((p, i) => { const d = Math.abs(p.km - targetKm); if (d < minD) { minD = d; bestIdx = i; } });
          setCursor(bestIdx, true);
          document.getElementById("mc-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      });
    }

    function drawElev() {
      const canvas = document.getElementById("mc-elev-canvas");
      if (!canvas || !pts.length) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width);
      const h = Math.max(150, rect.height);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const padL = 38, padR = 16, padT = 46, padB = 22;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const minKm = pts[0].km, maxKm = pts[pts.length - 1].km;
      const spanKm = Math.max(0.1, maxKm - minKm);
      const rawMax = Math.max(...pts.map((p) => p.elev), 40);
      const maxE = rawMax > 150 ? Math.ceil(rawMax / 100) * 100 : Math.ceil(rawMax / 20) * 20;
      const xOf = (km) => padL + ((km - minKm) / spanKm) * plotW;
      const yOf = (ev) => padT + plotH - (ev / maxE) * plotH;

      if (window.HakoneVisuals?.drawElevationScenery) {
        window.HakoneVisuals.drawElevationScenery(ctx, padL, padT, plotW, plotH, leg, secFilter, drawElev);
      }

      // グリッド
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.font = "10px 'Meiryo UI', sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "right";
      for (let i = 0; i <= 3; i++) {
        const ev = Math.round((maxE * i) / 3);
        const y = yOf(ev);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillText(`${ev}m`, padL - 4, y + 3);
      }

      // 走破ハイライト
      if (cursor > 0) {
        ctx.beginPath();
        ctx.moveTo(xOf(pts[0].km), padT + plotH);
        for (let i = 0; i <= cursor; i++) ctx.lineTo(xOf(pts[i].km), yOf(pts[i].elev));
        ctx.lineTo(xOf(pts[cursor].km), padT + plotH);
        ctx.closePath();
        ctx.fillStyle = "rgba(220, 38, 38, 0.22)";
        ctx.fill();
      }

      // 勾配カラー線
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";
      let gCol = gradeColor(pts[0].grade);
      ctx.strokeStyle = gCol;
      ctx.beginPath();
      ctx.moveTo(xOf(pts[0].km), yOf(pts[0].elev));
      for (let i = 0; i < pts.length - 1; i++) {
        const c = gradeColor(pts[i].grade);
        const bx = xOf(pts[i + 1].km), by = yOf(pts[i + 1].elev);
        if (c === gCol) ctx.lineTo(bx, by);
        else { ctx.stroke(); gCol = c; ctx.strokeStyle = gCol; ctx.beginPath(); ctx.moveTo(xOf(pts[i].km), yOf(pts[i].elev)); ctx.lineTo(bx, by); }
      }
      ctx.stroke();

      // X軸ラベル
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      for (let i = 0; i <= 4; i++) {
        const kv = minKm + (spanKm * i) / 4;
        ctx.fillText(`${kv.toFixed(0)}km`, xOf(kv), h - 6);
      }

      // ランナー＆頭上吹き出し
      const pt = pts[cursor];
      if (pt) {
        const cx = xOf(pt.km), cy = yOf(pt.elev);
        ctx.strokeStyle = "rgba(220, 38, 38, 0.45)";
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + plotH); ctx.stroke();
        ctx.setLineDash([]);

        const img = spriteImgs[Math.floor(Math.abs(phase)) % 2];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, cx - 22, cy - 42, 44, 44);
        } else {
          ctx.fillStyle = "#dc2626";
          ctx.beginPath(); ctx.arc(cx, cy - 8, 6, 0, Math.PI * 2); ctx.fill();
        }

        const secId = secFilter !== "all" ? Number(secFilter) : pt.sectionId;
        const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === secId);
        const label = `${sec ? sec.name : ""} ${pt.km.toFixed(1)}km / ${pt.elev.toFixed(0)}m`;
        ctx.font = "bold 10.5px 'Meiryo UI', sans-serif";
        const tw = ctx.measureText(label).width + 12;
        const bx = Math.max(padL, Math.min(w - padR - tw, cx - tw / 2));
        const by = Math.max(3, cy - 62);
        ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
        ctx.beginPath(); ctx.roundRect(bx, by, tw, 18, 9); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, bx + tw / 2, by + 13);
      }
    }

    function setCursor(idx, panMap) {
      if (!pts.length) return;
      cursor = Math.max(0, Math.min(pts.length - 1, idx));
      const pt = pts[cursor];
      const slider = document.getElementById("mc-slider");
      if (slider) slider.value = cursor;
      if (progressLine) progressLine.setLatLngs(pts.slice(0, cursor + 1).map((p) => [p.lat, p.lon]));
      if (runnerMarker) {
        runnerMarker.setLatLng([pt.lat, pt.lon]);
        runnerMarker.setIcon(L.divIcon({
          className: "ekiden-runner-divicon",
          html: runnerPinHtml(facingLeftAt(cursor), Math.floor(Math.abs(phase)) % 2),
          iconSize: [52, 52], iconAnchor: [26, 46]
        }));
        if (panMap && map) map.panTo([pt.lat, pt.lon], { animate: false });
      }

      const activeSecId = secFilter !== "all" ? Number(secFilter) : pt.sectionId;
      const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === activeSecId);
      const secKm = sec ? Math.max(0, pt.km - sec.startKm) : pt.km;
      const ro = document.getElementById("mc-readout");
      if (ro) {
        ro.innerHTML = `
          <span class="m-chip">${sec ? sec.name : ""} ${secKm.toFixed(1)}km</span>
          <span class="m-chip">標高 ${pt.elev.toFixed(0)}m</span>
          <span class="m-chip" style="color:${gradeColor(pt.grade)};">勾配 ${pt.grade > 0 ? "+" : ""}${pt.grade.toFixed(1)}% (${gradeLabel(pt.grade)})</span>
        `;
      }

      const sceneEl = document.getElementById("mc-scene-card");
      if (sceneEl && window.HakoneVisuals?.getSceneForPoint) {
        const sc = window.HakoneVisuals.getSceneForPoint(leg, pt.km, secFilter !== "all" ? Number(secFilter) : null);
        if (sceneEl.dataset.key !== sc.badge) {
          sceneEl.dataset.key = sc.badge;
          sceneEl.innerHTML = `
            <div class="m-scene-img-wrap">
              <img src="${sc.image}" alt="${sc.title}" class="m-scene-img">
              <div class="m-scene-badge">${sc.badge}</div>
            </div>
            <div class="m-scene-body">
              <div class="m-scene-title">${sc.title}</div>
              <p class="m-scene-desc">${sc.atmosphere}</p>
            </div>
          `;
        }
      }

      drawElev();
    }

    function startSim() {
      if (!pts.length) return;
      if (cursor >= pts.length - 1) cursor = 0;
      const btn = document.getElementById("mc-play-btn");
      if (btn) btn.textContent = "⏸ 停止";
      const span = Math.max(1, pts[pts.length - 1].km - pts[0].km);
      const stepKm = Math.max(0.12, Math.min(0.5, span / 150));
      simTimer = setInterval(() => {
        const target = pts[cursor].km + stepKm;
        let next = cursor + 1;
        while (next < pts.length - 1 && pts[next].km < target) next++;
        phase += 0.9;
        if (next >= pts.length - 1) { setCursor(pts.length - 1, false); stopSim(); }
        else setCursor(next, false);
      }, 95);
    }

    function stopSim() {
      if (simTimer) { clearInterval(simTimer); simTimer = null; }
      const btn = document.getElementById("mc-play-btn");
      if (btn) btn.textContent = "▶ 走る";
    }

    function onShow() {
      if (map) { map.invalidateSize(); drawElev(); }
    }

    return { init, onShow, stopSim };
  })();

  // =========================================================
  // TAB 2: 選手・チーム（大学別オーダー＆全21校予想順位）
  // =========================================================
  const TeamsView = (function () {
    let rosters = null;
    let env = { wind: "calm", temp: "ideal" };
    let selectedTeamId = "aoyama";
    let subView = "roster"; // 'roster' | 'ranking'
    let editMode = false;

    function init() {
      rosters = window.HakonePredictor.loadRosters();

      document.querySelectorAll("[data-mt-sub]").forEach((btn) => {
        btn.addEventListener("click", () => {
          subView = btn.dataset.mtSub;
          updateSubView();
        });
      });

      const wSel = document.getElementById("mt-wind-select");
      const tSel = document.getElementById("mt-temp-select");
      if (wSel) wSel.addEventListener("change", () => { env.wind = wSel.value; renderAll(); });
      if (tSel) tSel.addEventListener("change", () => { env.temp = tSel.value; renderAll(); });

      const resetBtn = document.getElementById("mt-reset-btn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          rosters = window.HakonePredictor.resetRosters();
          renderAll();
        });
      }

      renderAll();
    }

    function updateSubView() {
      document.querySelectorAll("[data-mt-sub]").forEach((b) => b.classList.toggle("active", b.dataset.mtSub === subView));
      document.getElementById("mt-roster-view").hidden = subView !== "roster";
      document.getElementById("mt-ranking-view").hidden = subView !== "ranking";
    }

    function renderAll() {
      const results = window.HakonePredictor.predictAllTeams(rosters, env);
      renderTeamPills();
      renderSummaryAndSlots(results);
      renderRanking(results);
      updateSubView();
    }

    function renderTeamPills() {
      const box = document.getElementById("mt-team-pills");
      if (!box) return;
      box.innerHTML = window.HAKONE_DATA.TEAMS.map((t) => {
        const ico = window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(t.id, 15) : "";
        return `<button type="button" class="m-pill ${t.id === selectedTeamId ? "active" : ""}" data-mt-team="${t.id}">${ico}${t.shortName}</button>`;
      }).join("");
      box.querySelectorAll("[data-mt-team]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedTeamId = btn.dataset.mtTeam;
          renderAll();
        });
      });
    }

    function renderSummaryAndSlots(results) {
      const res = results.find((r) => r.team.id === selectedTeamId) || results[0];
      const team = res.team;
      const roster = rosters[team.id];
      const fmt = window.HakonePredictor.formatTime;
      const ico = window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(team.id, 20) : "";

      const sumEl = document.getElementById("mt-team-summary");
      if (sumEl) {
        sumEl.innerHTML = `
          <div class="m-team-head">
            <div class="m-team-name">${ico}${team.name}</div>
            <button type="button" id="mt-edit-toggle" class="m-mini-btn ${editMode ? "active" : ""}">${editMode ? "編集終了" : "✏️ 編集"}</button>
          </div>
          <div class="m-hint m-mb8">${team.styleTag} ｜ 1万m平均 <strong>${team.avg10000m}</strong> ｜ 当日変更 ${roster.swapCount || 0}/4名</div>
          <div class="m-stat-row">
            <div class="m-stat-box"><div class="m-stat-lbl">総合予想</div><div class="m-stat-val">${res.rankLabel} ${fmt(res.totalSec, true)}</div></div>
            <div class="m-stat-box"><div class="m-stat-lbl">往路</div><div class="m-stat-val">${fmt(res.outwardSec, true)}</div></div>
            <div class="m-stat-box"><div class="m-stat-lbl">復路</div><div class="m-stat-val">${fmt(res.returnSec, true)}</div></div>
          </div>
        `;
        document.getElementById("mt-edit-toggle")?.addEventListener("click", () => {
          editMode = !editMode;
          document.getElementById("mt-edit-bar").hidden = !editMode;
          renderAll();
        });
      }
      document.getElementById("mt-edit-bar").hidden = !editMode;

      const listEl = document.getElementById("mt-slots-list");
      if (!listEl) return;

      listEl.innerHTML = window.HAKONE_DATA.SECTIONS.map((sec) => {
        const slot = roster.slots[sec.id];
        const st = res.sectionTimes.find((x) => x.sectionId === sec.id);
        const badge = slot.isSwapped
          ? `<span class="m-badge m-badge-blue">当日変更</span>`
          : slot.isRealRunner
            ? `<span class="m-badge m-badge-green">実名(2026実績)</span>`
            : `<span class="m-badge m-badge-amber">仮枠(12/29前)</span>`;

        const reserveOpts = roster.reserves.map((rv) =>
          `<option value="${rv.id}">${rv.name} (${fmt(rv.pb10000Sec)})</option>`
        ).join("");

        const editHtml = editMode ? `
          <div class="m-slot-edit">
            <label class="m-field m-span2">
              <span>選手名</span>
              <input type="text" data-ed-name="${sec.id}" value="${slot.name}">
            </label>
            <label class="m-field">
              <span>1万m PB</span>
              <input type="text" data-ed-pb="${sec.id}" value="${fmt(slot.pb10000Sec)}">
            </label>
            <label class="m-field">
              <span>調子</span>
              <select data-ed-cond="${sec.id}">
                <option value="2" ${slot.condition === 2 ? "selected" : ""}>絶好調</option>
                <option value="1" ${slot.condition === 1 ? "selected" : ""}>好調</option>
                <option value="0" ${slot.condition === 0 ? "selected" : ""}>標準</option>
                <option value="-1" ${slot.condition === -1 ? "selected" : ""}>やや不安</option>
              </select>
            </label>
            <label class="m-field m-span2">
              <span>当日変更（補欠と交代）</span>
              <select data-ed-swap="${sec.id}" ${(roster.swapCount || 0) >= 4 && !slot.isSwapped ? "disabled" : ""}>
                <option value="">変更しない</option>
                ${reserveOpts}
              </select>
            </label>
          </div>
        ` : "";

        return `
          <div class="m-slot-card">
            <div class="m-slot-top">
              <span class="m-slot-sec">${sec.name}・${sec.distanceKm}km</span>
              <span class="m-slot-time">${fmt(st.predSec, true)}</span>
            </div>
            <div class="m-slot-runner">
              <span>${slot.name}</span>
              ${badge}
            </div>
            <div class="m-slot-meta">1万m PB: <strong>${fmt(slot.pb10000Sec)}</strong> ｜ ${slot.note || ""}</div>
            ${editHtml}
          </div>
        `;
      }).join("");

      if (editMode) {
        listEl.querySelectorAll("[data-ed-name]").forEach((inp) => {
          inp.addEventListener("change", () => {
            roster.slots[Number(inp.dataset.edName)].name = inp.value.trim() || "選手";
            window.HakonePredictor.saveRosters(rosters);
            renderAll();
          });
        });
        listEl.querySelectorAll("[data-ed-pb]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const s = window.HakonePredictor.parseTimeToSec(inp.value);
            if (s && s >= 1500 && s <= 2100) {
              roster.slots[Number(inp.dataset.edPb)].pb10000Sec = s;
              window.HakonePredictor.saveRosters(rosters);
              renderAll();
            }
          });
        });
        listEl.querySelectorAll("[data-ed-cond]").forEach((sel) => {
          sel.addEventListener("change", () => {
            roster.slots[Number(sel.dataset.edCond)].condition = parseInt(sel.value, 10) || 0;
            window.HakonePredictor.saveRosters(rosters);
            renderAll();
          });
        });
        listEl.querySelectorAll("[data-ed-swap]").forEach((sel) => {
          sel.addEventListener("change", () => {
            if (!sel.value) return;
            const secId = Number(sel.dataset.edSwap);
            const idx = roster.reserves.findIndex((r) => r.id === sel.value);
            if (idx === -1) return;
            const rv = roster.reserves[idx];
            const prev = roster.slots[secId];
            if (!prev.isSwapped) {
              if ((roster.swapCount || 0) >= 4) return;
              roster.swapCount = (roster.swapCount || 0) + 1;
            }
            roster.slots[secId] = {
              name: rv.name, grade: rv.grade, pb10000Sec: rv.pb10000Sec,
              note: rv.note, isRealRunner: false, mountainSkill: rv.mountainSkill,
              condition: rv.condition, isSwapped: true
            };
            roster.reserves.splice(idx, 1);
            window.HakonePredictor.saveRosters(rosters);
            renderAll();
          });
        });
      }
    }

    function renderRanking(results) {
      const box = document.getElementById("mt-ranking-list");
      if (!box) return;
      const fmt = window.HakonePredictor.formatTime;
      const top = results[0].totalSec;
      const htmlParts = [];
      results.forEach((r) => {
        const diff = r.totalSec - top;
        const ico = window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(r.team.id, 22) : "";
        let rowCls = "";
        let badgeCls = "";
        let badgeTxt = r.rankLabel;
        if (r.team.type === "open") {
          rowCls = "is-open";
          badgeCls = "rank-open";
          badgeTxt = "OP";
        } else if (r.officialRank === 1) {
          rowCls = "is-top3";
          badgeCls = "rank-1";
          badgeTxt = "🥇 1位";
        } else if (r.officialRank === 2) {
          rowCls = "is-top3";
          badgeCls = "rank-2";
          badgeTxt = "🥈 2位";
        } else if (r.officialRank === 3) {
          rowCls = "is-top3";
          badgeCls = "rank-3";
          badgeTxt = "🥉 3位";
        } else if (r.officialRank && r.officialRank <= 10) {
          rowCls = "is-seed";
          badgeCls = "rank-seed";
        }
        const subNote = r.team.type === "open"
          ? `${r.rankLabel.replace("OP(", "").replace(")", "")}｜往${fmt(r.outwardSec, true)} 復${fmt(r.returnSec, true)}`
          : `往${fmt(r.outwardSec, true)} / 復${fmt(r.returnSec, true)}`;
        htmlParts.push(`
          <button type="button" class="m-rank-row ${rowCls}" data-pick-team="${r.team.id}">
            <span class="m-rank-badge ${badgeCls}">${badgeTxt}</span>
            <span class="m-rank-ico">${ico}</span>
            <div class="m-rank-main">
              <div class="m-rank-name">${r.team.name}</div>
              <div class="m-rank-sub">${subNote}</div>
            </div>
            <div class="m-rank-right">
              <div class="m-rank-time">${fmt(r.totalSec, true)}</div>
              <div class="m-rank-diff ${diff === 0 ? "is-top" : ""}">${diff === 0 ? "TOP" : "+" + fmt(diff)}</div>
            </div>
          </button>
        `);
        if (r.officialRank === 10) {
          htmlParts.push(`<div class="m-seed-divider">▲ ここまでシード権（10位以内） ／ ▼ ここから予選会</div>`);
        }
      });
      box.innerHTML = htmlParts.join("");
      box.querySelectorAll("[data-pick-team]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedTeamId = btn.dataset.pickTeam;
          subView = "roster";
          renderAll();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    }

    return { init };
  })();

  // =========================================================
  // TAB 3: リアル（ライブ追跡 ＋ シード権＆通過タイム）
  // =========================================================
  const LiveView = (function () {
    const FAV_KEY = "hakone103_favorites_v1";
    const LIVE_KEY = "hakone103_live_splits_v1";
    const RT_KEY = "hakone103_rt_tracker_v1";

    let sub = "track"; // 'track' | 'board'
    let map = null;
    let routeGroup = null;
    let markerGroup = null;
    let runnerMarker = null;
    let mapLegDrawn = null;

    // ライブ追跡 state
    let rtState = {
      running: false, leg: "outward", sectionId: 2,
      cumKm: 29.5, basePaceSec: 178, speed: 1,
      simClockSec: 9 * 3600 + 15 * 60, followMap: true,
      weather: null, lastWeatherAt: 0
    };
    let rtTimer = null;
    let rtPhase = 0;

    // シード権＆通過 state
    let elevScope = "section"; // 'section' | 'leg'
    let favorites = ["aoyama", "kokugakuin", "waseda", "chuo", "komazawa"];
    let boardState = { leg: "outward", activeCheckpointIdx: 4, splits: {} };
    let replayTimer = null;
    let replaySec = 0;
    let replayMax = 19100;

    function init() {
      loadStates();
      initTrackControls();
      initBoardControls();

      document.querySelectorAll("[data-ml-sub]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sub = btn.dataset.mlSub;
          document.querySelectorAll("[data-ml-sub]").forEach((b) => b.classList.toggle("active", b === btn));
          document.getElementById("ml-track-view").hidden = sub !== "track";
          document.getElementById("ml-board-view").hidden = sub !== "board";
          if (sub === "track") ensureMap();
          else renderBoardAll();
        });
      });

      document.querySelectorAll("[data-ml-elev-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          elevScope = btn.dataset.mlElevScope;
          document.querySelectorAll("[data-ml-elev-scope]").forEach((b) => b.classList.toggle("active", b === btn));
          drawLiveElev();
        });
      });

      renderRtStatus();
    }

    function loadStates() {
      try {
        const f = localStorage.getItem(FAV_KEY);
        if (f) { const p = JSON.parse(f); if (Array.isArray(p) && p.length) favorites = p; }
        const l = localStorage.getItem(LIVE_KEY);
        if (l) { const p = JSON.parse(l); if (p && p.splits) boardState = p; }
        const r = localStorage.getItem(RT_KEY);
        if (r) {
          const p = JSON.parse(r);
          if (p && p.sectionId) {
            rtState.sectionId = p.sectionId;
            rtState.basePaceSec = p.basePaceSec || 178;
            rtState.speed = p.speed || 1;
          }
        }
      } catch (e) {}
      if (!boardState.splits || !Object.keys(boardState.splits).length) {
        boardState = {
          leg: "outward", activeCheckpointIdx: 4,
          splits: JSON.parse(JSON.stringify(window.HAKONE_DATA.DEMO_LIVE_PRESET.splits))
        };
      }
    }

    function ensureMap() {
      const el = document.getElementById("ml-map");
      if (!el || typeof L === "undefined") return;
      if (!map) {
        map = L.map("ml-map", { zoomControl: true }).setView([35.46, 139.62], 12);
        L.tileLayer(TILE_DEFS.gsi_pale.url, { attribution: TILE_DEFS.gsi_pale.attr, maxZoom: 18 }).addTo(map);
        routeGroup = L.layerGroup().addTo(map);
        markerGroup = L.layerGroup().addTo(map);
      }
      map.invalidateSize();
      syncLiveMap(true);
    }

    function pointAtKm(leg, km) {
      const arr = window.HAKONE_DATA.ROUTES[leg];
      let best = arr[0], minD = Infinity;
      for (let i = 0; i < arr.length; i++) {
        const d = Math.abs(arr[i].km - km);
        if (d < minD) { minD = d; best = arr[i]; }
      }
      return best;
    }

    function syncLiveMap(centerNow) {
      if (!map || !routeGroup) return;
      if (mapLegDrawn !== rtState.leg) {
        routeGroup.clearLayers();
        addMergedRoutePolylines(routeGroup, window.HAKONE_DATA.ROUTES[rtState.leg]);
        mapLegDrawn = rtState.leg;
      }
      const pt = pointAtKm(rtState.leg, rtState.cumKm);
      if (!runnerMarker) {
        runnerMarker = L.marker([pt.lat, pt.lon], {
          zIndexOffset: 1000,
          icon: L.divIcon({ className: "ekiden-runner-divicon", html: runnerPinHtml(rtState.leg === "outward", 0), iconSize: [52, 52], iconAnchor: [26, 46] })
        }).addTo(markerGroup);
      } else {
        runnerMarker.setLatLng([pt.lat, pt.lon]);
        runnerMarker.setIcon(L.divIcon({
          className: "ekiden-runner-divicon",
          html: runnerPinHtml(rtState.leg === "outward", Math.floor(rtPhase) % 2),
          iconSize: [52, 52], iconAnchor: [26, 46]
        }));
      }
      if (centerNow || rtState.followMap) {
        map.setView([pt.lat, pt.lon], Math.max(13, map.getZoom()), { animate: false });
      }
    }

    function initTrackControls() {
      const sel = document.getElementById("ml-rt-section");
      if (sel) {
        sel.innerHTML = window.HAKONE_DATA.SECTIONS.map((s) =>
          `<option value="${s.id}">${s.name}（${s.routeLabel} / ${s.distanceKm}km）</option>`
        ).join("");
        sel.value = String(rtState.sectionId);
        sel.addEventListener("change", () => {
          applyInputToState();
          syncLiveMap(true);
          renderRtStatus();
        });
      }
      document.getElementById("ml-rt-km")?.addEventListener("change", () => {
        applyInputToState();
        syncLiveMap(true);
        renderRtStatus();
      });
      document.getElementById("ml-rt-now")?.addEventListener("click", () => {
        const d = new Date();
        const v = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        const inp = document.getElementById("ml-rt-time");
        if (inp) inp.value = v;
      });
      document.getElementById("ml-rt-start")?.addEventListener("click", () => {
        if (rtState.running) stopRt();
        else startRt();
      });
      document.getElementById("ml-rt-follow")?.addEventListener("change", (e) => {
        rtState.followMap = e.target.checked;
      });
    }

    function applyInputToState() {
      const sid = Number(document.getElementById("ml-rt-section")?.value || 2);
      const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === sid) || window.HAKONE_DATA.SECTIONS[1];
      const secKm = Math.max(0, Math.min(sec.distanceKm, parseFloat(document.getElementById("ml-rt-km")?.value) || 0));
      const tStr = document.getElementById("ml-rt-time")?.value || "09:15";
      const [hh, mm] = tStr.split(":").map((n) => parseInt(n, 10) || 0);
      rtState.leg = sec.leg;
      rtState.sectionId = sec.id;
      rtState.cumKm = sec.startKm + secKm;
      rtState.simClockSec = hh * 3600 + mm * 60;
      rtState.basePaceSec = Number(document.getElementById("ml-rt-pace")?.value) || 178;
      rtState.speed = Number(document.getElementById("ml-rt-speed")?.value) || 1;
      try { localStorage.setItem(RT_KEY, JSON.stringify({ sectionId: rtState.sectionId, basePaceSec: rtState.basePaceSec, speed: rtState.speed })); } catch (e) {}
    }

    function startRt() {
      applyInputToState();
      rtState.running = true;
      const btn = document.getElementById("ml-rt-start");
      if (btn) btn.textContent = "⏸ ライブ追跡を停止";
      fetchPointWeather();
      syncLiveMap(true);
      renderRtStatus();

      rtTimer = setInterval(() => {
        const pt = pointAtKm(rtState.leg, rtState.cumKm);
        const effPace = Math.max(140, Math.min(260, rtState.basePaceSec + (pt.grade || 0) * 5.5));
        const dKm = rtState.speed / effPace;
        const maxKm = rtState.leg === "outward" ? 107.5 : 109.6;
        rtState.cumKm = Math.min(maxKm, rtState.cumKm + dKm);
        rtState.simClockSec = (rtState.simClockSec + rtState.speed) % 86400;
        rtPhase += 1;

        const curSec = window.HAKONE_DATA.SECTIONS.find((s) => s.leg === rtState.leg && rtState.cumKm < s.endKm) ||
          window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === rtState.leg).slice(-1)[0];
        if (curSec) rtState.sectionId = curSec.id;

        syncLiveMap(false);
        renderRtStatus();
        if (Date.now() - rtState.lastWeatherAt > 45000) fetchPointWeather();
        if (rtState.cumKm >= maxKm) stopRt();
      }, 1000);
    }

    function stopRt() {
      rtState.running = false;
      if (rtTimer) { clearInterval(rtTimer); rtTimer = null; }
      const btn = document.getElementById("ml-rt-start");
      if (btn) btn.textContent = "🔴 ライブ追跡スタート";
      renderRtStatus();
    }

    async function fetchPointWeather() {
      rtState.lastWeatherAt = Date.now();
      const pt = pointAtKm(rtState.leg, rtState.cumKm);
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pt.lat.toFixed(4)}&longitude=${pt.lon.toFixed(4)}&current=temperature_2m,wind_speed_10m&timezone=Asia%2FTokyo`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.current) {
          rtState.weather = `${data.current.temperature_2m.toFixed(1)}°C / 風 ${data.current.wind_speed_10m.toFixed(1)}km/h`;
          renderRtStatus();
        }
      } catch (e) {}
    }

    function fmtClock(sec) {
      const s = Math.floor(sec) % 86400;
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    }

    function drawLiveElev() {
      const canvas = document.getElementById("ml-elev-canvas");
      if (!canvas) return;
      const fullRoute = window.HAKONE_DATA.ROUTES[rtState.leg];
      const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === rtState.sectionId) || window.HAKONE_DATA.SECTIONS[0];
      let pts = elevScope === "section"
        ? fullRoute.filter((p) => p.km >= sec.startKm && p.km <= sec.endKm)
        : fullRoute;
      if (pts.length < 2) pts = fullRoute;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width || 330);
      const h = Math.max(150, rect.height || 165);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const padL = 38, padR = 16, padT = 46, padB = 22;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const minKm = pts[0].km, maxKm = pts[pts.length - 1].km;
      const spanKm = Math.max(0.1, maxKm - minKm);
      const rawMax = Math.max(...pts.map((p) => p.elev), 40);
      const maxE = rawMax > 150 ? Math.ceil(rawMax / 100) * 100 : Math.ceil(rawMax / 20) * 20;
      const xOf = (km) => padL + ((km - minKm) / spanKm) * plotW;
      const yOf = (ev) => padT + plotH - (ev / maxE) * plotH;

      if (window.HakoneVisuals?.drawElevationScenery) {
        window.HakoneVisuals.drawElevationScenery(ctx, padL, padT, plotW, plotH, rtState.leg, elevScope === "section" ? sec.id : null, drawLiveElev);
      }

      // グリッド
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.font = "10px 'Meiryo UI', sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "right";
      for (let i = 0; i <= 3; i++) {
        const ev = Math.round((maxE * i) / 3);
        const y = yOf(ev);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillText(`${ev}m`, padL - 4, y + 3);
      }

      // 現在インデックス
      let curIdx = 0, minD = Infinity;
      pts.forEach((p, i) => {
        const d = Math.abs(p.km - rtState.cumKm);
        if (d < minD) { minD = d; curIdx = i; }
      });

      // 走破済み赤塗りハイライト
      if (curIdx > 0) {
        ctx.beginPath();
        ctx.moveTo(xOf(pts[0].km), padT + plotH);
        for (let i = 0; i <= curIdx; i++) ctx.lineTo(xOf(pts[i].km), yOf(pts[i].elev));
        ctx.lineTo(xOf(pts[curIdx].km), padT + plotH);
        ctx.closePath();
        ctx.fillStyle = "rgba(220, 38, 38, 0.24)";
        ctx.fill();
      }

      // 勾配カラー線
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";
      let gCol = gradeColor(pts[0].grade);
      ctx.strokeStyle = gCol;
      ctx.beginPath();
      ctx.moveTo(xOf(pts[0].km), yOf(pts[0].elev));
      for (let i = 0; i < pts.length - 1; i++) {
        const c = gradeColor(pts[i].grade);
        const bx = xOf(pts[i + 1].km), by = yOf(pts[i + 1].elev);
        if (c === gCol) ctx.lineTo(bx, by);
        else { ctx.stroke(); gCol = c; ctx.strokeStyle = gCol; ctx.beginPath(); ctx.moveTo(xOf(pts[i].km), yOf(pts[i].elev)); ctx.lineTo(bx, by); }
      }
      ctx.stroke();

      // X軸ラベル
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      for (let i = 0; i <= 4; i++) {
        const kv = minKm + (spanKm * i) / 4;
        const disp = elevScope === "section" ? Math.max(0, kv - sec.startKm) : kv;
        ctx.fillText(`${disp.toFixed(0)}km`, xOf(kv), h - 6);
      }

      // ランナー＆頭上ミニ吹き出し
      const pt = pts[curIdx];
      if (pt) {
        const cx = xOf(pt.km), cy = yOf(pt.elev);
        ctx.strokeStyle = "rgba(220, 38, 38, 0.5)";
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + plotH); ctx.stroke();
        ctx.setLineDash([]);

        const img = spriteImgs[Math.floor(Math.abs(rtPhase)) % 2];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, cx - 22, cy - 42, 44, 44);
        } else {
          ctx.fillStyle = "#dc2626";
          ctx.beginPath(); ctx.arc(cx, cy - 8, 6, 0, Math.PI * 2); ctx.fill();
        }

        const secKm = Math.max(0, pt.km - sec.startKm);
        const label = `${sec.name} ${secKm.toFixed(1)}km / ${pt.elev.toFixed(0)}m`;
        ctx.font = "bold 10.5px 'Meiryo UI', sans-serif";
        const tw = ctx.measureText(label).width + 12;
        const bx = Math.max(padL, Math.min(w - padR - tw, cx - tw / 2));
        const by = Math.max(3, cy - 62);
        ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
        ctx.beginPath(); ctx.roundRect(bx, by, tw, 18, 9); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, bx + tw / 2, by + 13);
      }

      const ro = document.getElementById("ml-elev-readout");
      if (ro && pt) {
        ro.innerHTML = `
          <span class="m-chip">最高標高 ${Math.max(...pts.map((p) => p.elev)).toFixed(0)}m</span>
          <span class="m-chip" style="color:${gradeColor(pt.grade)};">現在勾配 ${pt.grade > 0 ? "+" : ""}${pt.grade.toFixed(1)}% (${gradeLabel(pt.grade)})</span>
          <span class="m-chip">${elevScope === "section" ? `${sec.name} 全長${sec.distanceKm}km` : (rtState.leg === "outward" ? "往路 107.5km" : "復路 109.6km")}</span>
        `;
      }
    }

    function renderRtStatus() {
      const box = document.getElementById("ml-rt-status");
      if (!box) return;
      const pt = pointAtKm(rtState.leg, rtState.cumKm);
      const sec = window.HAKONE_DATA.SECTIONS.find((s) => s.id === rtState.sectionId) || window.HAKONE_DATA.SECTIONS[0];
      const secKm = Math.max(0, rtState.cumKm - sec.startKm);
      const remRelayKm = Math.max(0, sec.endKm - rtState.cumKm);
      const effPace = Math.max(140, Math.min(260, rtState.basePaceSec + (pt.grade || 0) * 5.5));
      const relayEta = fmtClock(rtState.simClockSec + remRelayKm * effPace).slice(0, 5);
      const nextHl = sec.highlights.find((h) => h.km > rtState.cumKm + 0.05);

      box.innerHTML = `
        <div class="m-row-between m-mb6">
          <strong class="m-sec-title">${rtState.running ? "🔴 追跡中" : "⚪ 待機中"} ${sec.name} ${secKm.toFixed(2)}km</strong>
          <span class="m-chip">${fmtClock(rtState.simClockSec)}</span>
        </div>
        <div class="m-readout m-mb6">
          <span class="m-chip">標高 ${pt.elev.toFixed(0)}m</span>
          <span class="m-chip" style="color:${gradeColor(pt.grade)};">勾配 ${pt.grade > 0 ? "+" : ""}${pt.grade.toFixed(1)}%</span>
          <span class="m-chip">🌤 ${rtState.weather || "開始で取得"}</span>
        </div>
        <div class="m-hint">
          ${nextHl ? `次の見どころ：<strong>${nextHl.name}</strong>（あと ${(nextHl.km - rtState.cumKm).toFixed(1)}km）<br>` : ""}
          ${sec.cutoffPlace}まで あと <strong>${remRelayKm.toFixed(1)}km</strong>（到達予想 <strong>${relayEta}頃</strong>）
        </div>
      `;

      drawLiveElev();
    }

    // --- シード権＆通過タイム ---
    function saveBoard() {
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
        localStorage.setItem(LIVE_KEY, JSON.stringify(boardState));
      } catch (e) {}
    }

    function initBoardControls() {
      document.querySelectorAll("[data-mb-leg]").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopReplay();
          boardState.leg = btn.dataset.mbLeg;
          saveBoard();
          renderBoardAll();
        });
      });
      document.getElementById("mb-cp-select")?.addEventListener("change", (e) => {
        stopReplay();
        boardState.activeCheckpointIdx = parseInt(e.target.value, 10) || 0;
        saveBoard();
        renderBoardAll();
      });
      document.getElementById("mb-demo-btn")?.addEventListener("click", () => {
        stopReplay();
        boardState = {
          leg: "outward", activeCheckpointIdx: 4,
          splits: JSON.parse(JSON.stringify(window.HAKONE_DATA.DEMO_LIVE_PRESET.splits))
        };
        saveBoard();
        renderBoardAll();
      });
      document.getElementById("mb-clear-btn")?.addEventListener("click", () => {
        stopReplay();
        const splits = {};
        window.HAKONE_DATA.TEAMS.forEach((t) => { splits[t.id] = [null, null, null, null, null]; });
        boardState.splits = splits;
        saveBoard();
        renderBoardAll();
      });
      document.getElementById("mb-replay-btn")?.addEventListener("click", () => {
        if (replayTimer) stopReplay();
        else startReplay();
      });
      document.getElementById("mb-replay-slider")?.addEventListener("input", (e) => {
        stopReplay();
        replaySec = parseInt(e.target.value, 10) || 0;
        drawReplay();
      });
    }

    function getStandings(cpIdx) {
      const rows = window.HAKONE_DATA.TEAMS.map((team) => {
        const arr = boardState.splits[team.id] || [null, null, null, null, null];
        const sec = arr[cpIdx];
        return { team, sec: sec != null && !isNaN(sec) ? Number(sec) : null, splits: arr };
      });
      const entered = rows.filter((r) => r.sec != null).sort((a, b) => a.sec - b.sec);
      const empty = rows.filter((r) => r.sec == null);
      const leader = entered.length ? entered[0].sec : null;
      const offEntered = entered.filter((r) => r.team.type !== "open");
      const seed10 = offEntered.length >= 10 ? offEntered[9].sec : null;
      let rank = 0;
      entered.forEach((r, i) => {
        if (r.team.type === "open") { r.rankLabel = `OP(${i + 1})`; r.officialRank = null; }
        else { rank++; r.officialRank = rank; r.rankLabel = `${rank}位`; }
        r.diffLeader = leader != null ? r.sec - leader : null;
        r.diffSeed10 = seed10 != null ? r.sec - seed10 : null;
      });
      empty.forEach((r) => { r.rankLabel = "-"; r.officialRank = null; r.diffLeader = null; r.diffSeed10 = null; });
      return { rows: [...entered, ...empty], entered, offEntered, leader, seed10 };
    }

    function renderBoardAll() {
      const secs = window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === boardState.leg);
      document.querySelectorAll("[data-mb-leg]").forEach((b) => b.classList.toggle("active", b.dataset.mbLeg === boardState.leg));
      const cpSel = document.getElementById("mb-cp-select");
      if (cpSel) {
        cpSel.innerHTML = secs.map((s, i) => `<option value="${i}">${s.name}終了（${s.cutoffPlace}）</option>`).join("");
        cpSel.value = String(boardState.activeCheckpointIdx);
      }

      const cpIdx = boardState.activeCheckpointIdx;
      const st = getStandings(cpIdx);
      const fmt = window.HakonePredictor.formatTime;
      const curSec = secs[cpIdx];
      const cutSec = curSec.cutoffMin ? curSec.cutoffMin * 60 : null;

      // KPI
      const kpi = document.getElementById("mb-kpi-grid");
      if (kpi) {
        const top = st.entered[0];
        const s10 = st.offEntered[9];
        const s11 = st.offEntered[10];
        kpi.innerHTML = `
          <div class="m-kpi-card">
            <div><div class="m-hint">現在トップ</div><strong>${top ? `${top.team.shortName} ${fmt(top.sec, true)}` : "未入力"}</strong></div>
            <span class="m-badge m-badge-blue">${curSec.name}終了</span>
          </div>
          <div class="m-kpi-card is-green">
            <div><div class="m-hint">シード権（10位ボーダー）</div><strong>${s10 ? `${s10.team.shortName} +${fmt(s10.diffLeader)}` : "10校入力で算出"}</strong></div>
            <span class="m-hint">${s11 ? `11位 ${s11.team.shortName} (+${fmt(s11.sec - s10.sec)})` : ""}</span>
          </div>
          <div class="m-kpi-card is-amber">
            <div><div class="m-hint">繰り上げ目安</div><strong>${cutSec ? `先頭から${curSec.cutoffMin}分` : "復路一斉スタート(10分差)"}</strong></div>
          </div>
        `;
      }

      // 推し5校ピル
      const favBox = document.getElementById("mb-fav-pills");
      if (favBox) {
        favBox.innerHTML = window.HAKONE_DATA.TEAMS.map((t) => {
          const on = favorites.includes(t.id);
          return `<button type="button" class="m-pill ${on ? "fav-on" : ""}" data-mb-fav="${t.id}">${on ? "★ " : ""}${t.shortName}</button>`;
        }).join("");
        favBox.querySelectorAll("[data-mb-fav]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const id = btn.dataset.mbFav;
            if (favorites.includes(id)) { if (favorites.length > 1) favorites = favorites.filter((x) => x !== id); }
            else { if (favorites.length >= 5) favorites.shift(); favorites.push(id); }
            saveBoard();
            renderBoardAll();
          });
        });
      }

      // スライダー最大値
      const lastTimes = st.entered.map((r) => r.sec);
      replayMax = lastTimes.length ? Math.max(...lastTimes) : 19100;
      const sl = document.getElementById("mb-replay-slider");
      if (sl) { sl.max = replayMax; if (replaySec > replayMax || replaySec === 0) replaySec = Math.round(replayMax * 0.6); sl.value = replaySec; }
      drawReplay();

      // 通過入力リスト
      const list = document.getElementById("mb-standings-list");
      if (list) {
        list.innerHTML = st.rows.map((r) => {
          const ico = window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(r.team.id, 16) : "";
          let badge = `<span class="m-hint">未入力</span>`;
          if (r.sec != null) {
            if (cutSec && r.diffLeader >= cutSec) badge = `<span class="m-badge m-badge-red">繰り上げ</span>`;
            else if (r.officialRank && r.officialRank <= 10) badge = `<span class="m-badge m-badge-green">シード圏</span>`;
            else badge = `<span class="m-badge m-badge-amber">圏外</span>`;
          }
          return `
            <div class="m-split-row">
              <div style="min-width:0;">
                <div style="font-weight:800;display:flex;align-items:center;gap:4px;">
                  <span>${r.rankLabel}</span>${ico}<span>${r.team.shortName}</span> ${badge}
                </div>
                <div class="m-hint">${r.diffLeader != null ? (r.diffLeader === 0 ? "TOP" : `TOP +${fmt(r.diffLeader)}`) : "通過タイムを入力"}</div>
              </div>
              <input type="text" class="m-split-input" data-mb-split="${r.team.id}" value="${r.sec != null ? fmt(r.sec, true) : ""}" placeholder="H:MM:SS">
            </div>
          `;
        }).join("");

        list.querySelectorAll("[data-mb-split]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const id = inp.dataset.mbSplit;
            if (!boardState.splits[id]) boardState.splits[id] = [null, null, null, null, null];
            boardState.splits[id][cpIdx] = inp.value.trim() ? window.HakonePredictor.parseTimeToSec(inp.value) : null;
            saveBoard();
            renderBoardAll();
          });
        });
      }
    }

    function drawReplay() {
      const canvas = document.getElementById("mb-replay-canvas");
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width);
      const h = Math.max(150, rect.height);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const route = window.HAKONE_DATA.ROUTES[boardState.leg];
      const secs = window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === boardState.leg);
      const padL = 16, padR = 16, padT = 32, padB = 20;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const maxKm = route[route.length - 1].km;
      const maxE = 920;
      const xOf = (km) => padL + (km / maxKm) * plotW;
      const yOf = (ev) => padT + plotH - (ev / maxE) * plotH;

      if (window.HakoneVisuals?.drawElevationScenery) {
        window.HakoneVisuals.drawElevationScenery(ctx, padL, padT, plotW, plotH, boardState.leg, null, drawReplay);
      }

      ctx.beginPath();
      ctx.moveTo(xOf(0), padT + plotH);
      route.forEach((p) => ctx.lineTo(xOf(p.km), yOf(p.elev)));
      ctx.lineTo(xOf(maxKm), padT + plotH);
      ctx.closePath();
      ctx.fillStyle = "rgba(148, 163, 184, 0.2)";
      ctx.fill();
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.font = "10px 'Meiryo UI', sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      secs.forEach((s) => ctx.fillText(s.name, xOf((s.startKm + s.endKm) / 2), h - 5));

      const lbl = document.getElementById("mb-replay-time");
      if (lbl) lbl.textContent = window.HakonePredictor.formatTime(replaySec, true);

      // 推し5校ランナー位置
      favorites.forEach((tid, idx) => {
        const team = window.HAKONE_DATA.TEAMS.find((t) => t.id === tid);
        const splits = boardState.splits[tid] || [];
        const ptsT = [0];
        const ptsK = [0];
        secs.forEach((s, i) => {
          if (splits[i] != null && !isNaN(splits[i])) { ptsT.push(splits[i]); ptsK.push(s.endKm); }
        });
        if (ptsT.length < 2) return;
        let km = ptsK[ptsK.length - 1];
        for (let i = 0; i < ptsT.length - 1; i++) {
          if (replaySec <= ptsT[i + 1]) {
            const ratio = Math.max(0, Math.min(1, (replaySec - ptsT[i]) / Math.max(1, ptsT[i + 1] - ptsT[i])));
            km = ptsK[i] + (ptsK[i + 1] - ptsK[i]) * ratio;
            break;
          }
        }
        const pt = pointAtKm(boardState.leg, km);
        const cx = xOf(km), cy = yOf(pt.elev);
        ctx.strokeStyle = team.color;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(cx, cy + 1, 9, 3, 0, 0, Math.PI * 2); ctx.stroke();
        const spr = spriteImgs[Math.floor(replaySec / 120 + idx) % 2];
        if (spr && spr.complete && spr.naturalWidth > 0) {
          ctx.drawImage(spr, cx - 15, cy - 28, 30, 30);
        } else {
          ctx.fillStyle = team.color;
          ctx.beginPath(); ctx.arc(cx, cy - 6, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = team.color;
        ctx.font = "bold 10.5px 'Meiryo UI', sans-serif";
        ctx.fillText(team.shortName, cx, Math.max(12, cy - 30 - idx * 11));
      });
    }

    function startReplay() {
      if (replaySec >= replayMax) replaySec = 0;
      const btn = document.getElementById("mb-replay-btn");
      if (btn) btn.textContent = "⏸ 停止";
      replayTimer = setInterval(() => {
        replaySec += 120;
        const sl = document.getElementById("mb-replay-slider");
        if (sl) sl.value = replaySec;
        if (replaySec >= replayMax) { replaySec = replayMax; drawReplay(); stopReplay(); }
        else drawReplay();
      }, 90);
    }

    function stopReplay() {
      if (replayTimer) { clearInterval(replayTimer); replayTimer = null; }
      const btn = document.getElementById("mb-replay-btn");
      if (btn) btn.textContent = "▶ 並走";
    }

    function onShow() {
      if (sub === "track") { ensureMap(); drawLiveElev(); }
      else renderBoardAll();
    }

    return { init, onShow };
  })();

  // =========================================================
  // 記録・ルールモーダル & ボトムナビ制御
  // =========================================================
  function initModal() {
    const modal = document.getElementById("m-info-modal");
    document.getElementById("m-info-open-btn")?.addEventListener("click", () => { modal.hidden = false; });
    document.getElementById("m-info-close-btn")?.addEventListener("click", () => { modal.hidden = true; });
    modal?.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });

    const recBox = document.getElementById("m-records-list");
    if (recBox) {
      recBox.innerHTML = window.HAKONE_DATA.SECTIONS.map((s) => `
        <div class="m-rec-row">
          <div><strong>${s.name}</strong>（${s.distanceKm}km） ${s.record.runner}（${s.record.team}）</div>
          <strong>${s.record.time}</strong>
        </div>
      `).join("");
    }

    const ruleBox = document.getElementById("m-rules-list");
    if (ruleBox) {
      ruleBox.innerHTML = (window.HAKONE_DATA.GUIDE_RULES || []).map((r) => `
        <div class="m-rule-item"><strong>${r.title}</strong><div class="m-hint" style="margin-top:2px;">${r.body}</div></div>
      `).join("");
    }
  }

  function initBottomNav() {
    const btns = document.querySelectorAll("[data-m-tab]");
    const panels = document.querySelectorAll("[data-m-panel]");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.mTab;
        btns.forEach((b) => b.classList.toggle("active", b === btn));
        panels.forEach((p) => p.classList.toggle("active", p.dataset.mPanel === target));
        window.scrollTo({ top: 0 });
        if (target === "course") CourseView.onShow();
        if (target === "live") LiveView.onShow();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initBottomNav();
    initModal();
    CourseView.init();
    TeamsView.init();
    LiveView.init();
  });
})();
