/**
 * 箱根駅伝 リアルタイム追跡モード（時刻＆km入力 → 周辺情報を取得しながらリアル進行）
 * - テレビ中継の「時刻」と「区間・km」を入力すると、勾配連動ペースで1秒ごとに自動進行
 * - 進行に合わせて地図・高低差・景色カード・次の名所/中継所予想時刻・現在地ピンポイント気象(Open-Meteo)を更新
 * - 入力時刻と現在時刻が近い（±2時間以内）場合は実時計同期、離れた時間帯のお試し時は入力時刻から1秒ずつ進行
 */

window.HakoneRealtimeTracker = (function () {
  const STORAGE_KEY = "hakone103_rt_tracker_v1";

  let timer = null;
  let running = false;
  let state = {
    sectionId: 2,
    sectionKm: 8.2,
    baseTimeStr: "09:15", // HH:MM
    paceSecPerKm: 178, // 2:58/km
    speedMultiplier: 1, // 1=リアル, 10=10倍速テスト, 60=60倍速テスト
    followMap: true,
    anchorEpochMs: null, // 開始した実時刻
    currentTotalKm: 29.5,
    currentClockSec: 9 * 3600 + 15 * 60,
    syncMode: "virtual" // 'real_clock' | 'virtual'
  };

  let lastWeatherKm = -999;
  let currentSpotWeather = null;

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, "0");
  }

  function formatClock(secOfDay) {
    const s = ((Math.round(secOfDay) % 86400) + 86400) % 86400;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  }

  function formatDuration(sec) {
    const abs = Math.max(0, Math.round(sec));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    if (h > 0) return `${h}時間${pad2(m)}分`;
    if (m > 0) return `${m}分${pad2(s)}秒`;
    return `${s}秒`;
  }

  function parseHHMMToSec(str) {
    if (!str) return 8 * 3600;
    const m = String(str).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return 8 * 3600;
    return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0);
  }

  function getNowSecOfDay() {
    const now = new Date();
    return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  }

  function getWindDirLabel(deg) {
    if (deg == null || isNaN(deg)) return "";
    const dirs = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
    return dirs[Math.round(((deg % 3600) / 45)) % 8] + "風";
  }

  // 勾配に応じた実効ペース（秒/km）を計算
  function getEffectivePaceSec(basePaceSec, grade) {
    let factor = 1.0;
    if (grade >= 5.0) factor = 1.18;
    else if (grade >= 2.0) factor = 1.08;
    else if (grade <= -4.0) factor = 0.91;
    else if (grade <= -1.5) factor = 0.96;
    return basePaceSec * factor;
  }

  function getSectionById(id) {
    return window.HAKONE_DATA.SECTIONS.find((s) => s.id === Number(id)) || window.HAKONE_DATA.SECTIONS[0];
  }

  function getSectionByTotalKm(leg, totalKm) {
    const secs = window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === leg);
    for (let i = 0; i < secs.length; i++) {
      if (totalKm <= secs[i].endKm || i === secs.length - 1) return secs[i];
    }
    return secs[0];
  }

  function getPointAtKm(leg, totalKm) {
    const route = window.HAKONE_DATA.ROUTES[leg] || [];
    if (!route.length) return null;
    let best = route[0];
    let minDiff = Infinity;
    for (let i = 0; i < route.length; i++) {
      const d = Math.abs(route[i].km - totalKm);
      if (d < minDiff) {
        minDiff = d;
        best = route[i];
      }
    }
    return best;
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sectionId: state.sectionId,
          sectionKm: state.sectionKm,
          baseTimeStr: state.baseTimeStr,
          paceSecPerKm: state.paceSecPerKm,
          speedMultiplier: state.speedMultiplier,
          followMap: state.followMap
        })
      );
    } catch (e) {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.sectionId) {
          state = { ...state, ...parsed };
        }
      }
    } catch (e) {
      // ignore
    }
  }

  function init() {
    loadState();
    const secSel = document.getElementById("rt-section-select");
    if (!secSel) return;

    secSel.innerHTML = window.HAKONE_DATA.SECTIONS.map(
      (s) =>
        `<option value="${s.id}" ${s.id === state.sectionId ? "selected" : ""}>${s.name}（${s.routeLabel} / ${s.distanceKm}km）</option>`
    ).join("");

    const kmInput = document.getElementById("rt-km-input");
    const timeInput = document.getElementById("rt-time-input");
    const paceSel = document.getElementById("rt-pace-select");
    const speedSel = document.getElementById("rt-speed-select");
    const followChk = document.getElementById("rt-follow-check");

    if (kmInput) kmInput.value = state.sectionKm;
    if (timeInput) timeInput.value = state.baseTimeStr;
    if (paceSel) paceSel.value = String(state.paceSecPerKm);
    if (speedSel) speedSel.value = String(state.speedMultiplier);
    if (followChk) followChk.checked = state.followMap;

    const nowBtn = document.getElementById("rt-now-btn");
    if (nowBtn) {
      nowBtn.addEventListener("click", () => {
        const now = new Date();
        const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
        if (timeInput) timeInput.value = hhmm;
        state.baseTimeStr = hhmm;
        saveState();
      });
    }

    const startBtn = document.getElementById("rt-start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        if (running) stopTracking();
        else startTracking();
      });
    }

    if (secSel) {
      secSel.addEventListener("change", () => {
        const sec = getSectionById(secSel.value);
        if (kmInput && parseFloat(kmInput.value) > sec.distanceKm) {
          kmInput.value = "0.0";
        }
      });
    }

    if (speedSel) {
      speedSel.addEventListener("change", () => {
        state.speedMultiplier = parseFloat(speedSel.value) || 1;
        saveState();
      });
    }

    if (followChk) {
      followChk.addEventListener("change", () => {
        state.followMap = followChk.checked;
        saveState();
      });
    }
  }

  function startTracking() {
    const secSel = document.getElementById("rt-section-select");
    const kmInput = document.getElementById("rt-km-input");
    const timeInput = document.getElementById("rt-time-input");
    const paceSel = document.getElementById("rt-pace-select");
    const speedSel = document.getElementById("rt-speed-select");
    const followChk = document.getElementById("rt-follow-check");

    const sec = getSectionById(secSel ? secSel.value : 2);
    const secKm = Math.max(0, Math.min(sec.distanceKm, parseFloat(kmInput ? kmInput.value : 0) || 0));
    const baseTimeStr = (timeInput && timeInput.value) || "09:15";
    const paceSec = parseInt(paceSel ? paceSel.value : "178", 10) || 178;
    const speedMult = parseFloat(speedSel ? speedSel.value : "1") || 1;

    state.sectionId = sec.id;
    state.sectionKm = secKm;
    state.baseTimeStr = baseTimeStr;
    state.paceSecPerKm = paceSec;
    state.speedMultiplier = speedMult;
    state.followMap = followChk ? followChk.checked : true;
    saveState();

    const baseSec = parseHHMMToSec(baseTimeStr);
    const nowSec = getNowSecOfDay();
    const diffSec = nowSec - baseSec;

    // 入力時刻が現在時刻の2時間以内なら「実時計同期」、それ以外は入力時刻から進行
    let initialTotalKm = sec.startKm + secKm;
    let initialClockSec = baseSec;
    if (speedMult === 1 && diffSec >= 0 && diffSec <= 7200) {
      state.syncMode = "real_clock";
      initialTotalKm = Math.min(
        sec.leg === "outward" ? 107.5 : 109.6,
        initialTotalKm + diffSec / paceSec
      );
      initialClockSec = nowSec;
    } else {
      state.syncMode = "virtual";
    }

    state.currentTotalKm = initialTotalKm;
    state.currentClockSec = initialClockSec;
    lastWeatherKm = -999;
    currentSpotWeather = null;
    running = true;

    const btn = document.getElementById("rt-start-btn");
    if (btn) {
      btn.textContent = "⏹ 追跡を停止";
      btn.classList.add("rt-active-btn");
    }

    tick(0);
    timer = setInterval(() => tick(1), 1000);
  }

  function stopTracking() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    const btn = document.getElementById("rt-start-btn");
    if (btn) {
      btn.textContent = "🔴 リアル追跡スタート";
      btn.classList.remove("rt-active-btn");
    }
    const sec = getSectionById(state.sectionId);
    if (window.HakoneMapElevation && window.HakoneMapElevation.syncToKm) {
      window.HakoneMapElevation.syncToKm(sec.leg, state.currentTotalKm, {
        panMap: false,
        running: false,
        phaseStep: 0
      });
    }
  }

  function tick(dtRealSec) {
    const baseSecObj = getSectionById(state.sectionId);
    const leg = baseSecObj.leg;
    const maxKm = leg === "outward" ? 107.5 : 109.6;

    const ptBefore = getPointAtKm(leg, state.currentTotalKm);
    const grade = ptBefore ? ptBefore.grade : 0;
    const effPaceSec = getEffectivePaceSec(state.paceSecPerKm, grade);

    const dtSimSec = dtRealSec * state.speedMultiplier;
    state.currentClockSec += dtSimSec;
    state.currentTotalKm = Math.min(maxKm, state.currentTotalKm + dtSimSec / effPaceSec);

    // 地図・高低差・景色カード・ランナーを同期更新
    const pt = window.HakoneMapElevation
      ? window.HakoneMapElevation.syncToKm(leg, state.currentTotalKm, {
          panMap: state.followMap,
          running: true,
          phaseStep: 0.7
        })
      : ptBefore;

    // 3km移動ごとに現在座標のピンポイント気象を取得
    if (pt && Math.abs(state.currentTotalKm - lastWeatherKm) >= 3.0) {
      lastWeatherKm = state.currentTotalKm;
      fetchSpotWeather(pt.lat, pt.lon);
    }

    renderStatus(leg, pt, effPaceSec);

    if (state.currentTotalKm >= maxKm) {
      stopTracking();
    }
  }

  async function fetchSpotWeather(lat, lon) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,wind_direction_10m&timezone=Asia%2FTokyo`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.current) {
        currentSpotWeather = {
          temp: data.current.temperature_2m,
          wind: data.current.wind_speed_10m,
          dir: getWindDirLabel(data.current.wind_direction_10m)
        };
      }
    } catch (e) {
      // ignore offline
    }
  }

  function renderStatus(leg, pt, effPaceSec) {
    const el = document.getElementById("rt-live-status");
    if (!el || !pt) return;

    const curSec = getSectionByTotalKm(leg, state.currentTotalKm);
    const secKm = Math.max(0, state.currentTotalKm - curSec.startKm);
    const remToRelayKm = Math.max(0, curSec.endKm - state.currentTotalKm);
    const remToRelaySec = remToRelayKm * effPaceSec;
    const etaRelayStr = formatClock(state.currentClockSec + remToRelaySec).slice(0, 5);

    // 次の名物ポイント（highlightsから現在kmより先の最初）
    const nextHl = (curSec.highlights || []).find((h) => h.km > state.currentTotalKm + 0.05);
    const nextHlText = nextHl
      ? `<strong>${nextHl.name}</strong> まであと <strong>${(nextHl.km - state.currentTotalKm).toFixed(1)}km</strong>（約${formatDuration(
          (nextHl.km - state.currentTotalKm) * effPaceSec
        )} / ${formatClock(state.currentClockSec + (nextHl.km - state.currentTotalKm) * effPaceSec).slice(0, 5)}頃）`
      : `<strong>${curSec.cutoffPlace}</strong> へフィニッシュ間近！`;

    const paceStr = window.HakonePredictor.formatTime(effPaceSec);
    const weatherHtml = currentSpotWeather
      ? `🌡 現在地気象：<strong>${currentSpotWeather.temp}°C</strong> / ${currentSpotWeather.dir} ${currentSpotWeather.wind}km/h`
      : `🌡 現在地気象：取得中...`;

    const modeBadge =
      state.syncMode === "real_clock"
        ? `<span class="mini-tag tag-green">実時計同期中</span>`
        : `<span class="mini-tag tag-blue">時刻指定進行 (${state.speedMultiplier}x)</span>`;

    el.classList.add("active");
    el.innerHTML = `
      <div class="rt-status-top">
        <span class="rt-live-dot"></span>
        <strong>${formatClock(state.currentClockSec)}</strong>
        <span>${curSec.name} <strong>${secKm.toFixed(2)}km</strong>（通算 ${state.currentTotalKm.toFixed(2)}km）</span>
        ${modeBadge}
      </div>
      <div class="rt-status-grid">
        <div class="rt-stat-box">
          <div class="rt-stat-lbl">次の見どころ・勝負所</div>
          <div class="rt-stat-val">${nextHlText}</div>
        </div>
        <div class="rt-stat-box">
          <div class="rt-stat-lbl">次の中継所／ゴール予想</div>
          <div class="rt-stat-val"><strong>${curSec.cutoffPlace}</strong> まであと <strong>${remToRelayKm.toFixed(1)}km</strong>（${etaRelayStr}頃）</div>
        </div>
        <div class="rt-stat-box">
          <div class="rt-stat-lbl">現在地の勾配＆推定ペース</div>
          <div class="rt-stat-val">標高 <strong>${pt.elev.toFixed(0)}m</strong> / 勾配 <strong>${pt.grade > 0 ? "+" : ""}${pt.grade.toFixed(1)}%</strong> / <strong>${paceStr}/km</strong></div>
        </div>
        <div class="rt-stat-box">
          <div class="rt-stat-lbl">周辺ライブ気象（現在座標）</div>
          <div class="rt-stat-val">${weatherHtml}</div>
        </div>
      </div>
    `;
  }

  return {
    init,
    startTracking,
    stopTracking
  };
})();
