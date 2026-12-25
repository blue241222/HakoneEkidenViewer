/**
 * 当日観戦ライブダッシュボード & 高低差並走リプレイ
 * - 推し大学ピン留め（最大5校）
 * - 各中継所通過タイム（またはトップ差）の簡単入力 / 第102回サンプル読込
 * - シード権（10位ボーダー）との差・繰り上げスタートまでの残り時間をリアルタイム算出
 * - 入力済み通過タイムをもとに、高低差コース上を各大学が並走・追い抜きするリプレイ再生
 */

window.HakoneLiveBoard = (function () {
  const FAV_KEY = "hakone103_favorites_v1";
  const LIVE_KEY = "hakone103_live_splits_v1";

  let favorites = ["aoyama", "kokugakuin", "waseda", "chuo", "komazawa"];
  let liveState = {
    leg: "outward", // 'outward' (1..5) | 'return' (6..10)
    activeCheckpointIdx: 4, // 0..4 (1区..5区 or 6区..10区)
    splits: {} // teamId -> [sec1, sec2, sec3, sec4, sec5] (累積秒)
  };

  let replayTimer = null;
  let replayProgressSec = 0;
  let replayMaxSec = 19100;

  function init() {
    loadState();
    bindEvents();
    renderAll();
  }

  function loadState() {
    try {
      const f = localStorage.getItem(FAV_KEY);
      if (f) {
        const parsed = JSON.parse(f);
        if (Array.isArray(parsed) && parsed.length) favorites = parsed;
      }
      const l = localStorage.getItem(LIVE_KEY);
      if (l) {
        const parsed = JSON.parse(l);
        if (parsed && parsed.splits) {
          liveState = parsed;
          return;
        }
      }
    } catch (e) {
      // ignore
    }
    // 初回は第102回サンプルデータをロードしてすぐ体験できるようにする
    applyDemoPreset(false);
  }

  function saveState() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
      localStorage.setItem(LIVE_KEY, JSON.stringify(liveState));
    } catch (e) {
      // ignore
    }
  }

  function applyDemoPreset(shouldRender = true) {
    const preset = window.HAKONE_DATA.DEMO_LIVE_PRESET;
    liveState = {
      leg: "outward",
      activeCheckpointIdx: 4,
      splits: JSON.parse(JSON.stringify(preset.splits))
    };
    saveState();
    if (shouldRender) {
      stopReplay();
      renderAll();
    }
  }

  function clearSplits() {
    const splits = {};
    window.HAKONE_DATA.TEAMS.forEach((t) => {
      splits[t.id] = [null, null, null, null, null];
    });
    liveState.splits = splits;
    saveState();
    stopReplay();
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll("[data-live-leg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopReplay();
        liveState.leg = btn.dataset.liveLeg;
        saveState();
        renderAll();
      });
    });

    const cpSelect = document.getElementById("live-checkpoint-select");
    if (cpSelect) {
      cpSelect.addEventListener("change", () => {
        stopReplay();
        liveState.activeCheckpointIdx = parseInt(cpSelect.value, 10) || 0;
        saveState();
        renderAll();
      });
    }

    const demoBtn = document.getElementById("live-load-demo-btn");
    if (demoBtn) demoBtn.addEventListener("click", () => applyDemoPreset(true));

    const clearBtn = document.getElementById("live-clear-btn");
    if (clearBtn) clearBtn.addEventListener("click", () => clearSplits());

    const replayBtn = document.getElementById("live-replay-play-btn");
    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        if (replayTimer) stopReplay();
        else startReplay();
      });
    }

    const replaySlider = document.getElementById("live-replay-slider");
    if (replaySlider) {
      replaySlider.addEventListener("input", () => {
        stopReplay();
        replayProgressSec = parseInt(replaySlider.value, 10) || 0;
        drawReplayCanvas();
      });
    }
  }

  function getLegSections() {
    return window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === liveState.leg);
  }

  function getStandings(cpIdx) {
    const { TEAMS } = window.HAKONE_DATA;
    const rows = TEAMS.map((team) => {
      const arr = liveState.splits[team.id] || [null, null, null, null, null];
      const sec = arr[cpIdx];
      return { team, sec: sec != null && !isNaN(sec) ? Number(sec) : null, splits: arr };
    });

    const entered = rows.filter((r) => r.sec != null).sort((a, b) => a.sec - b.sec);
    const empty = rows.filter((r) => r.sec == null);

    const leaderSec = entered.length ? entered[0].sec : null;
    const officialEntered = entered.filter((r) => r.team.type !== "open");
    const seed10Sec = officialEntered.length >= 10 ? officialEntered[9].sec : null;

    let offRank = 0;
    entered.forEach((r, idx) => {
      r.order = idx + 1;
      if (r.team.type === "open") {
        r.rankLabel = `OP(${idx + 1}相当)`;
        r.officialRank = null;
      } else {
        offRank += 1;
        r.officialRank = offRank;
        r.rankLabel = `${offRank}位`;
      }
      r.diffLeader = leaderSec != null ? r.sec - leaderSec : null;
      r.diffSeed = seed10Sec != null ? r.sec - seed10Sec : null;
    });

    return { entered, empty, leaderSec, seed10Sec };
  }

  function renderAll() {
    document.querySelectorAll("[data-live-leg]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.liveLeg === liveState.leg);
    });

    const legSecs = getLegSections();
    const cpSelect = document.getElementById("live-checkpoint-select");
    if (cpSelect) {
      cpSelect.innerHTML = legSecs
        .map(
          (s, i) =>
            `<option value="${i}" ${i === liveState.activeCheckpointIdx ? "selected" : ""}>${s.name}終了（${s.cutoffPlace}）</option>`
        )
        .join("");
    }

    renderFavoritePills();
    renderBorderAlerts(legSecs);
    renderLiveTable(legSecs);
    setupReplayBounds();
    drawReplayCanvas();
  }

  function renderFavoritePills() {
    const el = document.getElementById("favorite-team-pills");
    if (!el) return;
    el.innerHTML = window.HAKONE_DATA.TEAMS.map((t) => {
      const isFav = favorites.includes(t.id);
      return `<button type="button" class="fav-pill ${isFav ? "active" : ""}" data-fav-id="${t.id}" style="${
        isFav ? `background:${t.color};border-color:${t.color};color:#fff;` : ""
      }">${t.shortName}</button>`;
    }).join("");

    el.querySelectorAll("[data-fav-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.favId;
        if (favorites.includes(id)) {
          if (favorites.length > 1) favorites = favorites.filter((x) => x !== id);
        } else {
          if (favorites.length >= 5) favorites.shift();
          favorites.push(id);
        }
        saveState();
        renderAll();
      });
    });
  }

  function renderBorderAlerts(legSecs) {
    const el = document.getElementById("live-border-cards");
    if (!el) return;
    const secInfo = legSecs[liveState.activeCheckpointIdx] || legSecs[0];
    const { entered, leaderSec, seed10Sec } = getStandings(liveState.activeCheckpointIdx);
    const fmt = window.HakonePredictor.formatTime;

    if (!entered.length) {
      el.innerHTML = `<div class="alert-box">通過タイムが未入力です。「サンプル読込」を押すか、下の表にテレビ速報の通過タイムを入力してください。</div>`;
      return;
    }

    const leader = entered[0];
    const official = entered.filter((r) => r.team.type !== "open");
    const rank10 = official[9];
    const rank11 = official[10];
    const cutoffSec = secInfo.cutoffMin ? secInfo.cutoffMin * 60 : null;
    const dangerTeams = cutoffSec
      ? entered.filter((r) => r.diffLeader != null && r.diffLeader >= cutoffSec - 180)
      : [];

    el.innerHTML = `
      <div class="kpi-card kpi-blue">
        <div class="kpi-label">現在トップ（${secInfo.name}終了）</div>
        <div class="kpi-value">${leader.team.shortName} <small>${fmt(leader.sec, true)}</small></div>
        <div class="kpi-sub">2位との差：${entered[1] ? `+${fmt(entered[1].diffLeader)}` : "--"}</div>
      </div>
      <div class="kpi-card kpi-green">
        <div class="kpi-label">シード権（10位ボーダー）</div>
        <div class="kpi-value">${rank10 ? `${rank10.team.shortName}` : "--"} <small>${rank10 ? `+${fmt(rank10.diffLeader)}` : ""}</small></div>
        <div class="kpi-sub">11位 ${rank11 ? `${rank11.team.shortName} (+${fmt(rank11.sec - rank10.sec)}差)` : "算出待ち"}</div>
      </div>
      <div class="kpi-card ${dangerTeams.length ? "kpi-red" : "kpi-amber"}">
        <div class="kpi-label">繰り上げライン（${secInfo.cutoffMin ? `先頭+${secInfo.cutoffMin}分` : "ゴール区間"}）</div>
        <div class="kpi-value">${cutoffSec ? `${dangerTeams.length}校が警戒圏` : "一斉スタート判定(10分差)"}</div>
        <div class="kpi-sub">${
          cutoffSec
            ? dangerTeams.length
              ? dangerTeams.slice(0, 3).map((d) => `${d.team.shortName}(+${fmt(d.diffLeader)})`).join(" / ")
              : "現在、繰り上げ3分圏内のチームなし"
            : `${entered.filter((r) => r.diffLeader >= 600).length}校が10分以上差（復路8:10一斉スタート）`
        }</div>
      </div>
    `;
  }

  function renderLiveTable(legSecs) {
    const tbody = document.getElementById("live-standings-body");
    if (!tbody) return;
    const cpIdx = liveState.activeCheckpointIdx;
    const secInfo = legSecs[cpIdx] || legSecs[0];
    const cutoffSec = secInfo.cutoffMin ? secInfo.cutoffMin * 60 : 600;
    const { entered, empty } = getStandings(cpIdx);
    const fmt = window.HakonePredictor.formatTime;

    const allRows = [...entered, ...empty];
    tbody.innerHTML = allRows
      .map((r) => {
        const isFav = favorites.includes(r.team.id);
        const isSeedBorder = r.officialRank === 10;
        const isDanger = r.diffLeader != null && r.diffLeader >= cutoffSec;
        const isWarn = r.diffLeader != null && !isDanger && r.diffLeader >= cutoffSec - 180;

        let statusBadge = "";
        if (r.sec == null) statusBadge = `<span class="mini-tag tag-gray">未入力</span>`;
        else if (r.team.type === "open") statusBadge = `<span class="mini-tag tag-gray">OP</span>`;
        else if (isDanger) statusBadge = `<span class="mini-tag tag-red">${secInfo.cutoffMin ? "繰り上げ圏" : "一斉ST"}</span>`;
        else if (isWarn) statusBadge = `<span class="mini-tag tag-amber">警戒</span>`;
        else if (r.officialRank <= 10) statusBadge = `<span class="mini-tag tag-green">シード圏</span>`;
        else statusBadge = `<span class="mini-tag tag-slate">シード外</span>`;

        return `
          <tr class="${isFav ? "row-fav" : ""} ${isSeedBorder ? "row-seed-border" : ""}">
            <td class="num-cell"><strong>${r.sec != null ? r.rankLabel : "-"}</strong></td>
            <td>
              ${window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(r.team.id, 18) : `<span class="team-dot" style="background:${r.team.color};"></span>`}
              <strong>${r.team.shortName}</strong>
              ${isFav ? '<span class="star-mark" title="推しチーム">★</span>' : ""}
            </td>
            <td>
              <input type="text" class="time-input" data-live-input="${r.team.id}"
                value="${r.sec != null ? fmt(r.sec, true) : ""}"
                placeholder="例 5:18:08" aria-label="${r.team.shortName}の通過タイム">
            </td>
            <td class="num-cell">${r.diffLeader != null ? (r.diffLeader === 0 ? "TOP" : `+${fmt(r.diffLeader)}`) : "-"}</td>
            <td class="num-cell">${r.diffSeed != null ? (r.diffSeed === 0 ? "±0:00" : `${r.diffSeed > 0 ? "+" : "-"}${fmt(Math.abs(r.diffSeed))}`) : "-"}</td>
            <td>${statusBadge}</td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-live-input]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const teamId = inp.dataset.liveInput;
        const sec = window.HakonePredictor.parseTimeToSec(inp.value);
        if (!liveState.splits[teamId]) liveState.splits[teamId] = [null, null, null, null, null];
        liveState.splits[teamId][cpIdx] = sec;
        saveState();
        renderAll();
      });
    });
  }

  function setupReplayBounds() {
    const { entered } = getStandings(liveState.activeCheckpointIdx);
    replayMaxSec = entered.length ? entered[0].sec : 19088;
    const slider = document.getElementById("live-replay-slider");
    if (slider) {
      slider.min = 0;
      slider.max = replayMaxSec;
      if (replayProgressSec > replayMaxSec || replayProgressSec === 0) {
        replayProgressSec = replayMaxSec;
      }
      slider.value = replayProgressSec;
    }
  }

  // 指定経過秒における各チームの走行距離（km）を補間計算
  function getTeamKmAtTime(teamId, elapsedSec, legSecs) {
    const arr = liveState.splits[teamId];
    if (!arr || !arr.some((v) => v != null)) return null;

    let prevSec = 0;
    let prevKm = 0;
    for (let i = 0; i < legSecs.length; i++) {
      const sp = arr[i];
      const endKm = legSecs[i].endKm;
      if (sp == null) break;
      if (elapsedSec <= sp) {
        const ratio = Math.max(0, Math.min(1, (elapsedSec - prevSec) / Math.max(1, sp - prevSec)));
        return prevKm + (endKm - prevKm) * ratio;
      }
      prevSec = sp;
      prevKm = endKm;
    }
    return prevKm;
  }

  function drawReplayCanvas() {
    const canvas = document.getElementById("live-replay-canvas");
    if (!canvas) return;
    const route = window.HAKONE_DATA.ROUTES[liveState.leg];
    const legSecs = getLegSections();

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, rect.width);
    const h = Math.max(180, rect.height);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const padLeft = 38;
    const padRight = 18;
    const padTop = 26;
    const padBottom = 24;
    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;

    const maxKm = route[route.length - 1].km;
    const maxElev = 900;
    const xOf = (km) => padLeft + (km / maxKm) * plotW;
    const yOf = (elev) => padTop + plotH - (elev / maxElev) * plotH;

    if (window.HakoneVisuals && window.HakoneVisuals.drawElevationScenery) {
      window.HakoneVisuals.drawElevationScenery(ctx, padLeft, padTop, plotW, plotH, liveState.leg, null, drawReplayCanvas);
    }

    // 中継所縦線
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.font = "10px 'Meiryo UI', sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    legSecs.forEach((s) => {
      const x = xOf(s.endKm);
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + plotH);
      ctx.stroke();
      ctx.fillText(s.name, xOf((s.startKm + s.endKm) / 2), h - 7);
    });

    // 高低差シルエット
    ctx.beginPath();
    ctx.moveTo(xOf(0), padTop + plotH);
    route.forEach((p) => ctx.lineTo(xOf(p.km), yOf(p.elev)));
    ctx.lineTo(xOf(maxKm), padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.fill();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 推しチーム（最大5校）をコース上にプロット
    const runnersToPlot = favorites
      .map((tid) => {
        const team = window.HAKONE_DATA.TEAMS.find((t) => t.id === tid);
        const km = getTeamKmAtTime(tid, replayProgressSec, legSecs);
        if (!team || km == null) return null;
        // 標高補間
        const pt = route.find((p) => p.km >= km) || route[route.length - 1];
        return { team, km, elev: pt.elev };
      })
      .filter(Boolean)
      .sort((a, b) => a.km - b.km);

    const placedLabels = [];
    const phase = replayProgressSec / 180;
    runnersToPlot.forEach((r, idx) => {
      const cx = xOf(r.km);
      const cy = yOf(r.elev);
      if (window.HakoneMapElevation && window.HakoneMapElevation.drawCanvasRunner) {
        window.HakoneMapElevation.drawCanvasRunner(ctx, cx, cy, r.team.color, "#ffffff", phase + idx * 1.1, 0.85, false);
      }

      // 近接X座標のラベルと重ならないよう段をずらす
      let lane = 0;
      while (placedLabels.some((p) => Math.abs(p.x - cx) < 42 && p.lane === lane) && lane < 5) {
        lane++;
      }
      placedLabels.push({ x: cx, lane });
      const labelY = Math.max(12, Math.min(cy - 26 - lane * 13, padTop + plotH - 18));
      ctx.fillStyle = r.team.color;
      ctx.font = "bold 11px 'Meiryo UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(r.team.shortName, cx, labelY);
    });

    const timeLabel = document.getElementById("live-replay-time");
    if (timeLabel) {
      timeLabel.textContent = `経過 ${window.HakonePredictor.formatTime(replayProgressSec, true)}`;
    }
  }

  function startReplay() {
    if (replayProgressSec >= replayMaxSec) replayProgressSec = 0;
    const btn = document.getElementById("live-replay-play-btn");
    if (btn) btn.textContent = "⏸ 停止";
    replayTimer = setInterval(() => {
      replayProgressSec += 140; // 1ティック140秒進行
      if (replayProgressSec >= replayMaxSec) {
        replayProgressSec = replayMaxSec;
        stopReplay();
      }
      const slider = document.getElementById("live-replay-slider");
      if (slider) slider.value = replayProgressSec;
      drawReplayCanvas();
    }, 60);
  }

  function stopReplay() {
    if (replayTimer) {
      clearInterval(replayTimer);
      replayTimer = null;
    }
    const btn = document.getElementById("live-replay-play-btn");
    if (btn) btn.textContent = "▶ 並走再生";
  }

  return {
    init,
    redraw: drawReplayCanvas
  };
})();
