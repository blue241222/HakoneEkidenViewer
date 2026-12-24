/**
 * 箱根駅伝 観戦セカンドスクリーンアプリ メインコントローラ
 * - 4タブ切替（マップ＆高低差 / タイム予測＆当日変更 / 当日観戦ボード / ガイド）
 * - 第103回大会スタートまでのカウントダウン
 * - タイム予測UI・当日変更シミュレーター・選手PB編集
 */

(function () {
  let rosters = null;
  let selectedTeamId = "aoyama";
  let env = { wind: "calm", temp: "ideal" };

  function init() {
    rosters = window.HakonePredictor.loadRosters();

    initTabs();
    initCountdown();
    initTasukiRibbon();
    initPredictorUI();
    initGuideUI();

    window.HakoneMapElevation.init();
    if (window.HakoneRealtimeTracker) window.HakoneRealtimeTracker.init();
    window.HakoneLiveBoard.init();
  }

  // 全21校 伝統タスキリボン帯（クリックでその大学のタイム予測へジャンプ）
  function initTasukiRibbon() {
    const el = document.getElementById("tasuki-ribbon-list");
    if (!el || !window.HakoneVisuals) return;
    el.innerHTML = window.HAKONE_DATA.TEAMS.map(
      (t) => `
      <button type="button" class="tasuki-chip" data-jump-team="${t.id}" title="${t.name}のタイム予測を見る">
        ${window.HakoneVisuals.renderTasukiIcon(t.id, 16)}<span>${t.shortName}</span>
      </button>`
    ).join("");

    el.querySelectorAll("[data-jump-team]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedTeamId = btn.dataset.jumpTeam;
        const sel = document.getElementById("pred-team-select");
        if (sel) sel.value = selectedTeamId;
        renderPredictor();
        const predTabBtn = document.querySelector('[data-tab-target="predict"]');
        if (predTabBtn) predTabBtn.click();
      });
    });
  }

  // タブ切替
  function initTabs() {
    const btns = document.querySelectorAll("[data-tab-target]");
    const panels = document.querySelectorAll("[data-tab-panel]");

    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tabTarget;
        btns.forEach((b) => b.classList.toggle("active", b.dataset.tabTarget === target));
        panels.forEach((p) => p.classList.toggle("active", p.dataset.tabPanel === target));

        if (target === "map") {
          window.HakoneMapElevation.invalidateMap();
        } else if (target === "live") {
          setTimeout(() => window.HakoneLiveBoard.redraw(), 40);
        }
      });
    });
  }

  // 第103回往路スタート（2027-01-02 08:00 JST）カウントダウン
  function initCountdown() {
    const el = document.getElementById("header-countdown");
    if (!el) return;
    const targetMs = new Date(window.HAKONE_DATA.EVENT_META.outwardStartISO).getTime();

    const update = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        el.textContent = "第103回 開催中 / 終了";
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      el.textContent = `往路スタートまで あと${d}日${h}時間${m}分`;
    };
    update();
    setInterval(update, 30000);
  }

  // タイム予測 & 当日変更シミュレーターUI
  function initPredictorUI() {
    const teamSelect = document.getElementById("pred-team-select");
    if (teamSelect) {
      teamSelect.innerHTML = window.HAKONE_DATA.TEAMS.map(
        (t) =>
          `<option value="${t.id}" ${t.id === selectedTeamId ? "selected" : ""}>${t.no}. ${t.name}（1万m平均 ${t.avg10000m}）</option>`
      ).join("");
      teamSelect.addEventListener("change", () => {
        selectedTeamId = teamSelect.value;
        renderPredictor();
      });
    }

    const windSelect = document.getElementById("pred-wind-select");
    if (windSelect) {
      windSelect.addEventListener("change", () => {
        env.wind = windSelect.value;
        renderPredictor();
      });
    }

    const tempSelect = document.getElementById("pred-temp-select");
    if (tempSelect) {
      tempSelect.addEventListener("change", () => {
        env.temp = tempSelect.value;
        renderPredictor();
      });
    }

    const resetBtn = document.getElementById("pred-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        rosters = window.HakonePredictor.resetRosters();
        renderPredictor();
      });
    }

    renderPredictor();
  }

  function renderPredictor() {
    const allResults = window.HakonePredictor.predictAllTeams(rosters, env);
    renderPredictionRanking(allResults);
    renderTeamEditor(allResults);
  }

  function renderPredictionRanking(allResults) {
    const tbody = document.getElementById("pred-ranking-body");
    if (!tbody) return;
    const fmt = window.HakonePredictor.formatTime;

    tbody.innerHTML = allResults
      .map((r) => {
        const isSelected = r.team.id === selectedTeamId;
        const isSeedBorder = r.officialRank === 10;
        return `
          <tr class="${isSelected ? "row-selected" : ""} ${isSeedBorder ? "row-seed-border" : ""}" data-pick-team="${r.team.id}" style="cursor:pointer;">
            <td class="num-cell"><strong>${r.rankLabel}</strong></td>
            <td>
              ${window.HakoneVisuals ? window.HakoneVisuals.renderTasukiIcon(r.team.id, 18) : `<span class="team-dot" style="background:${r.team.color};"></span>`}
              <strong>${r.team.shortName}</strong>
              ${r.swapCount > 0 ? `<span class="mini-tag tag-blue">変更${r.swapCount}</span>` : ""}
            </td>
            <td class="num-cell">${r.team.avg10000m}</td>
            <td class="num-cell">${fmt(r.outwardSec, true)}</td>
            <td class="num-cell">${fmt(r.returnSec, true)}</td>
            <td class="num-cell"><strong>${fmt(r.totalSec, true)}</strong></td>
            <td class="num-cell">${r.diffLeaderSec === 0 ? "TOP" : `+${fmt(r.diffLeaderSec)}`}</td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-pick-team]").forEach((tr) => {
      tr.addEventListener("click", () => {
        selectedTeamId = tr.dataset.pickTeam;
        const sel = document.getElementById("pred-team-select");
        if (sel) sel.value = selectedTeamId;
        renderPredictor();
      });
    });
  }

  function renderTeamEditor(allResults) {
    const teamResult = allResults.find((r) => r.team.id === selectedTeamId);
    if (!teamResult) return;
    const roster = rosters[selectedTeamId];
    const fmt = window.HakonePredictor.formatTime;

    // サマリーヘッダー
    const summaryEl = document.getElementById("pred-team-summary");
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="team-banner" style="border-left: 5px solid ${teamResult.team.color};">
          <div>
            <h3>${teamResult.team.name} <span class="mini-tag tag-slate">${teamResult.team.styleTag}</span></h3>
            <p class="muted">予想総合：<strong>${teamResult.rankLabel} / ${fmt(teamResult.totalSec, true)}</strong>（往路 ${fmt(teamResult.outwardSec, true)}・復路 ${fmt(teamResult.returnSec, true)}）</p>
          </div>
          <div class="swap-counter">
            当日変更：<strong>${roster.swapCount} / 4名</strong>
          </div>
        </div>
      `;
    }

    // 1区〜10区オーダー編集テーブル
    const slotsBody = document.getElementById("pred-slots-body");
    if (slotsBody) {
      slotsBody.innerHTML = window.HAKONE_DATA.SECTIONS.map((sec) => {
        const runner = roster.slots[sec.id];
        const predSec = window.HakonePredictor.predictSectionSec(runner, sec, env, teamResult.team);
        const reserveOptions = roster.reserves
          .map((res) => `<option value="${res.id}">${res.name} (${fmt(res.pb10000Sec)})</option>`)
          .join("");

        const srcBadge = runner.isSwapped
          ? `<span class="mini-tag tag-blue">当日変更</span>`
          : runner.isRealRunner
            ? `<span class="mini-tag tag-green">実名(2026実績)</span>`
            : `<span class="mini-tag tag-amber">仮枠(12/29前)</span>`;

        return `
          <tr class="${runner.isSwapped ? "row-swapped" : ""}">
            <td><strong>${sec.name}</strong><br><small class="muted">${sec.distanceKm}km</small></td>
            <td>
              <input type="text" class="name-input" data-edit-name="${sec.id}" value="${runner.name}" aria-label="${sec.name}選手名">
              <div class="muted" style="font-size:11px;margin-top:2px;">${srcBadge} ${runner.note || ""}</div>
            </td>
            <td>
              <input type="text" class="pb-input" data-edit-pb="${sec.id}" value="${fmt(runner.pb10000Sec)}" aria-label="${sec.name}10000mPB">
            </td>
            <td>
              <select class="cond-select" data-edit-cond="${sec.id}" aria-label="${sec.name}調子">
                <option value="2" ${runner.condition === 2 ? "selected" : ""}>絶好調</option>
                <option value="1" ${runner.condition === 1 ? "selected" : ""}>好調</option>
                <option value="0" ${!runner.condition ? "selected" : ""}>標準</option>
                <option value="-1" ${runner.condition === -1 ? "selected" : ""}>やや不安</option>
              </select>
            </td>
            <td class="num-cell"><strong>${fmt(predSec, true)}</strong></td>
            <td>
              <div class="swap-cell">
                <select class="swap-select" data-swap-select="${sec.id}" aria-label="${sec.name}補欠交代">
                  <option value="">補欠と交代...</option>
                  ${reserveOptions}
                </select>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      // 選手名変更
      slotsBody.querySelectorAll("[data-edit-name]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const secId = parseInt(inp.dataset.editName, 10);
          roster.slots[secId].name = inp.value.trim() || `${teamResult.team.shortName} ${secId}区`;
          window.HakonePredictor.saveRosters(rosters);
          renderPredictor();
        });
      });

      // PB変更
      slotsBody.querySelectorAll("[data-edit-pb]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const secId = parseInt(inp.dataset.editPb, 10);
          const sec = window.HakonePredictor.parseTimeToSec(inp.value);
          if (sec && sec >= 1500 && sec <= 2100) {
            roster.slots[secId].pb10000Sec = Math.round(sec);
            window.HakonePredictor.saveRosters(rosters);
            renderPredictor();
          } else {
            inp.value = fmt(roster.slots[secId].pb10000Sec);
          }
        });
      });

      // 調子変更
      slotsBody.querySelectorAll("[data-edit-cond]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const secId = parseInt(sel.dataset.editCond, 10);
          roster.slots[secId].condition = parseInt(sel.value, 10) || 0;
          window.HakonePredictor.saveRosters(rosters);
          renderPredictor();
        });
      });

      // 当日変更（補欠投入）
      slotsBody.querySelectorAll("[data-swap-select]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const resId = sel.value;
          if (!resId) return;
          const secId = parseInt(sel.dataset.swapSelect, 10);
          const resIdx = roster.reserves.findIndex((x) => x.id === resId);
          if (resIdx === -1) return;

          if (roster.swapCount >= 4 && !roster.slots[secId].isSwapped) {
            alert("当日変更は往路・復路合わせて最大4名までです。リセットするか交代済み枠を変更してください。");
            sel.value = "";
            return;
          }

          const currentRunner = roster.slots[secId];
          const incoming = roster.reserves[resIdx];

          // スワップ実行
          roster.slots[secId] = {
            name: incoming.name,
            grade: incoming.grade,
            pb10000Sec: incoming.pb10000Sec,
            note: "当日変更で投入",
            mountainSkill: incoming.mountainSkill || 0,
            condition: incoming.condition || 0,
            isSwapped: true
          };
          roster.reserves[resIdx] = {
            id: incoming.id,
            name: currentRunner.name,
            grade: currentRunner.grade,
            pb10000Sec: currentRunner.pb10000Sec,
            note: "交代で補欠へ",
            mountainSkill: currentRunner.mountainSkill || 0,
            condition: currentRunner.condition || 0
          };
          if (!currentRunner.isSwapped) {
            roster.swapCount += 1;
          }
          window.HakonePredictor.saveRosters(rosters);
          renderPredictor();
        });
      });
    }
  }

  // ガイド＆歴代区間記録UI
  function initGuideUI() {
    const recordsBody = document.getElementById("guide-records-body");
    if (recordsBody) {
      recordsBody.innerHTML = window.HAKONE_DATA.SECTIONS.map(
        (s) => `
        <tr>
          <td><strong>${s.name}</strong></td>
          <td>${s.routeLabel}</td>
          <td class="num-cell">${s.distanceKm}km</td>
          <td class="num-cell"><strong>${s.record.time}</strong></td>
          <td>${s.record.runner}（${s.record.team}）</td>
          <td class="muted">${s.record.edition}</td>
        </tr>
      `
      ).join("");
    }

    const rulesList = document.getElementById("guide-rules-list");
    if (rulesList) {
      rulesList.innerHTML = window.HAKONE_DATA.GUIDE_RULES.map(
        (r) => `
        <article class="rule-card">
          <div class="rule-head">
            <h4>${r.title}</h4>
            <span class="mini-tag tag-blue">${r.badge}</span>
          </div>
          <p>${r.body}</p>
        </article>
      `
      ).join("");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
