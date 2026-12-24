/**
 * 箱根駅伝 タイム予測エンジン & 当日変更シミュレーター
 * - 10000m PB + 区間距離 + 獲得標高難易度 + コンディション + 山適性から区間タイムを算出
 * - 12/29区間エントリーや当日朝4名変更をシミュレーション可能（localStorage永続化）
 */

window.HakonePredictor = (function () {
  const STORAGE_KEY = "hakone103_rosters_v2";

  // 秒数を H:MM:SS または MM:SS にフォーマット
  function formatTime(totalSec, forceHours = false) {
    if (totalSec == null || isNaN(totalSec)) return "--:--";
    const sign = totalSec < 0 ? "-" : "";
    const abs = Math.round(Math.abs(totalSec));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (h > 0 || forceHours) {
      return `${sign}${h}:${pad(m)}:${pad(s)}`;
    }
    return `${sign}${m}:${pad(s)}`;
  }

  // "MM:SS" または "MM:SS.xx" または "H:MM:SS" を秒に変換
  function parseTimeToSec(str) {
    if (typeof str === "number") return str;
    if (!str || typeof str !== "string") return null;
    const clean = str.trim().replace(/[分]/g, ":").replace(/[秒]/g, "");
    const parts = clean.split(":").map((v) => parseFloat(v));
    if (parts.some((v) => isNaN(v))) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  // 各チームの初期ロースター（1区〜10区 + 補欠4名 = 14名モデル）を公式平均PB＆注目選手から自動生成
  function buildDefaultRosters() {
    const rosters = {};
    const { TEAMS } = window.HAKONE_DATA;

    // 区間別の相対的な選手配置オフセット（2区が最速エース、1・3・4・9区が準エース級など）
    const sectionPbOffset = {
      1: -10,
      2: -28,
      3: -12,
      4: -6,
      5: 0,
      6: +12,
      7: +6,
      8: +8,
      9: -8,
      10: +4
    };

    TEAMS.forEach((team) => {
      const base = team.avg10000mSec;
      const slots = {};

      // 注目選手を希望区間に優先配置
      (team.keyRunners || []).forEach((kr) => {
        if (kr.prefSec && !slots[kr.prefSec]) {
          const isPlaceholder = /枠|候補/.test(kr.name);
          slots[kr.prefSec] = {
            name: kr.name,
            grade: kr.grade,
            pb10000Sec: kr.pb10000Sec,
            note: kr.role,
            isRealRunner: !isPlaceholder,
            mountainSkill: kr.prefSec === 5 || kr.prefSec === 6 ? 1 : 0,
            condition: 0,
            isSwapped: false
          };
        }
      });

      // 残りの区間をチーム平均10000mベースで補完
      for (let secId = 1; secId <= 10; secId++) {
        if (!slots[secId]) {
          const estPb = Math.round(base + (sectionPbOffset[secId] || 0));
          slots[secId] = {
            name: `${team.shortName} ${secId}区候補`,
            grade: secId === 2 || secId === 9 ? 4 : secId === 5 || secId === 6 ? 3 : 3,
            pb10000Sec: estPb,
            note: "12/10チーム平均PB仮モデル",
            isRealRunner: false,
            mountainSkill: (secId === 5 || secId === 6) && team.mountainBonusSec <= -25 ? 1 : 0,
            condition: 0,
            isSwapped: false
          };
        }
      }

      // 補欠4名（当日変更シミュレーション用：エース温存枠1名＋主力3名）
      const reserves = [
        {
          id: "r1",
          name: `${team.shortName} 補欠エース`,
          grade: 4,
          pb10000Sec: Math.round(base - 24),
          note: "当日変更の切り札（2区/3区/5区投入想定）",
          mountainSkill: 1,
          condition: 1
        },
        {
          id: "r2",
          name: `${team.shortName} 補欠主力A`,
          grade: 3,
          pb10000Sec: Math.round(base - 10),
          note: "往路・復路エース区間対応",
          mountainSkill: 0,
          condition: 0
        },
        {
          id: "r3",
          name: `${team.shortName} 補欠山要員`,
          grade: 3,
          pb10000Sec: Math.round(base + 4),
          note: "5区・6区スペシャリスト候補",
          mountainSkill: 2,
          condition: 0
        },
        {
          id: "r4",
          name: `${team.shortName} 補欠ロード型`,
          grade: 2,
          pb10000Sec: Math.round(base + 6),
          note: "復路7〜10区の安定枠",
          mountainSkill: 0,
          condition: 0
        }
      ];

      rosters[team.id] = {
        slots,
        reserves,
        swapCount: 0
      };
    });

    return rosters;
  }

  function loadRosters() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.aoyama && parsed.aoyama.slots) {
          return parsed;
        }
      }
    } catch (e) {
      // ignore storage errors
    }
    return buildDefaultRosters();
  }

  function saveRosters(rosters) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rosters));
    } catch (e) {
      // ignore
    }
  }

  function resetRosters() {
    const fresh = buildDefaultRosters();
    saveRosters(fresh);
    return fresh;
  }

  /**
   * 1区間の予想タイム（秒）を算出
   * @param {Object} runner { pb10000Sec, mountainSkill, condition }
   * @param {Object} section SECTIONSの1要素
   * @param {Object} env { wind: 'calm'|'head'|'tail', temp: 'ideal'|'warm'|'cold' }
   * @param {Object} team TEAMSの1要素（山補正用）
   */
  function predictSectionSec(runner, section, env = { wind: "calm", temp: "ideal" }, team = null) {
    const pb10k = runner.pb10000Sec || 1730;
    // 10000mの1kmあたり秒数 → ハーフ〜23kmロード換算係数（エリート学生駅伝基準 1.036）
    const baseKmPace = (pb10k / 10) * 1.036;
    let sec = baseKmPace * section.distanceKm * section.difficultyFactor;

    // 山適性補正（5区・6区のみ大きく効く）
    if (section.id === 5 || section.id === 6) {
      const mSkill = runner.mountainSkill || 0; // -1:苦手, 0:標準, 1:得意, 2:山の神級
      sec -= mSkill * (section.id === 5 ? 55 : 42);
      if (team && team.mountainBonusSec) {
        sec += team.mountainBonusSec * 0.5;
      }
    }

    // 調子補正（-2〜+2: 1段階あたり約22秒）
    const cond = runner.condition || 0;
    sec -= cond * 22;

    // 環境補正（風・気温）
    if (env.wind === "head") {
      // 3区・8区（湘南海岸）・10区（ビル風）は向かい風の影響大
      sec += [3, 8, 10].includes(section.id) ? 45 : 20;
    } else if (env.wind === "tail") {
      sec -= [3, 8, 10].includes(section.id) ? 30 : 12;
    }

    if (env.temp === "warm") {
      // 昼前後の4・7・8・10区は暑さで消耗しやすい
      sec += [4, 7, 8, 10].includes(section.id) ? 30 : 10;
    } else if (env.temp === "cold") {
      // 5区・6区（箱根の山）は極寒・路面凍結リスク
      sec += [5, 6].includes(section.id) ? 35 : 5;
    }

    return Math.round(sec);
  }

  /**
   * 全21チームの往路・復路・総合予想タイムと順位を計算
   */
  function predictAllTeams(rosters, env = { wind: "calm", temp: "ideal" }) {
    const { TEAMS, SECTIONS } = window.HAKONE_DATA;
    const results = TEAMS.map((team) => {
      const roster = rosters[team.id];
      const sectionTimes = [];
      let outwardSec = 0;
      let returnSec = 0;

      SECTIONS.forEach((sec) => {
        const runner = roster.slots[sec.id];
        const predSec = predictSectionSec(runner, sec, env, team);
        sectionTimes.push({
          sectionId: sec.id,
          runnerName: runner.name,
          pb10000Sec: runner.pb10000Sec,
          predSec,
          isSwapped: !!runner.isSwapped
        });
        if (sec.leg === "outward") outwardSec += predSec;
        else returnSec += predSec;
      });

      return {
        team,
        sectionTimes,
        outwardSec,
        returnSec,
        totalSec: outwardSec + returnSec,
        swapCount: roster.swapCount || 0
      };
    });

    // 総合タイム昇順ソート（関東学生連合は参考順位も付与）
    results.sort((a, b) => a.totalSec - b.totalSec);

    let officialRank = 0;
    const leaderTotal = results[0].totalSec;
    const seedLineTeam = results.filter((r) => r.team.type !== "open")[9];
    const seedLineSec = seedLineTeam ? seedLineTeam.totalSec : leaderTotal;

    results.forEach((r, idx) => {
      r.displayOrder = idx + 1;
      if (r.team.type === "open") {
        r.officialRank = null;
        r.rankLabel = `OP(${idx + 1}位相当)`;
      } else {
        officialRank += 1;
        r.officialRank = officialRank;
        r.rankLabel = `${officialRank}位`;
      }
      r.diffLeaderSec = r.totalSec - leaderTotal;
      r.diffSeedSec = r.totalSec - seedLineSec;
    });

    return results;
  }

  return {
    formatTime,
    parseTimeToSec,
    buildDefaultRosters,
    loadRosters,
    saveRosters,
    resetRosters,
    predictSectionSec,
    predictAllTeams
  };
})();
