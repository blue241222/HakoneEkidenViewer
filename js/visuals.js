/**
 * 箱根駅伝 雰囲気・景観・伝統タスキSVGビジュアルモジュール
 * - 各大学の伝統タスキ配色をオリジナルSVGアイコンで再現（公式ロゴ転載なし）
 * - コース現在地点に連動する景色イラスト・沿道の様子・中継見どころを提供
 * - 高低差グラフ背景に大手町ビル群・湘南の海・富士山・箱根の鳥居シルエットを描画
 */

window.HakoneVisuals = (function () {
  // 全21チームの伝統タスキ配色パターン（main, stripe, border）
  const TASUKI_STYLES = {
    aoyama:     { main: "#008952", stripe: "#4ade80", border: "#065f46", label: "フレッシュグリーン" },
    kokugakuin: { main: "#5b2c83", stripe: "#e9d5ff", border: "#3b0764", label: "紫" },
    juntendo:   { main: "#1e4d9b", stripe: "#dc2626", border: "#1e3a8a", label: "青・白・赤" },
    waseda:     { main: "#8e1728", stripe: "#ffffff", border: "#5c0b16", label: "臙脂" },
    chuo:       { main: "#c8102e", stripe: "#ffffff", border: "#881337", label: "真紅" },
    komazawa:   { main: "#7e22ce", stripe: "#d8b4fe", border: "#581c87", label: "藤色" },
    josai:      { main: "#eab308", stripe: "#1e3a8a", border: "#a16207", label: "イエロー" },
    soka:       { main: "#005bac", stripe: "#eab308", border: "#dc2626", label: "トリコロール" },
    teikyo:     { main: "#c62828", stripe: "#ffffff", border: "#7f1d1d", label: "ファイヤーレッド" },
    nihon:      { main: "#ec4899", stripe: "#fbcfe8", border: "#be185d", label: "桜色" },
    toyo:       { main: "#1e2952", stripe: "#60a5fa", border: "#0f172a", label: "鉄紺" },
    chuogakuin: { main: "#5e35b1", stripe: "#facc15", border: "#311b92", label: "紫×黄" },
    tokai:      { main: "#0284c7", stripe: "#bae6fd", border: "#0369a1", label: "東海ブルー" },
    senshu:     { main: "#15803d", stripe: "#dc2626", border: "#14532d", label: "深緑" },
    nodai:      { main: "#365314", stripe: "#bef264", border: "#1a2e05", label: "松葉緑" },
    yamanashi:  { main: "#003366", stripe: "#93c5fd", border: "#001f3f", label: "プルシアンブルー" },
    daito:      { main: "#10b981", stripe: "#ffffff", border: "#047857", label: "ライトグリーン" },
    kanagawa:   { main: "#1d4ed8", stripe: "#ffffff", border: "#1e3a8a", label: "プラウドブルー" },
    nittai:     { main: "#f8fafc", stripe: "#1d4ed8", border: "#1e3a8a", label: "白×青" },
    hosei:      { main: "#f97316", stripe: "#1e3a8a", border: "#c2410c", label: "オレンジ" },
    gakuren:    { main: "#f1f5f9", stripe: "#334155", border: "#64748b", label: "白×紺" }
  };

  // 斜め掛けタスキSVGアイコンを生成（テーブル・推し選択・ヘッダーリボン共通）
  function renderTasukiIcon(teamId, size = 18) {
    const st = TASUKI_STYLES[teamId] || { main: "#1d4ed8", stripe: "#ffffff", border: "#1e3a8a" };
    return `<svg class="tasuki-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:middle;margin-right:4px;flex-shrink:0;">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#ffffff" stroke="${st.border}" stroke-width="1.4"/>
      <polygon points="4,2 10,2 22,14 22,20" fill="${st.main}"/>
      <line x1="6" y1="2" x2="22" y2="18" stroke="${st.stripe}" stroke-width="2.2"/>
    </svg>`;
  }

  // 全10区間それぞれの固有景色イラスト・雰囲気・中継の見どころ
  const SECTION_SCENES = {
    1: {
      image: "assets/scenes/scene_otemachi.jpg?v=20261224k",
      badge: "🏙️ 1区：大手町スタート → 鶴見（21.3km）",
      title: "凛とした冬の東京、午前8時の号砲",
      atmosphere: "ビルの谷間を抜ける冷たい朝風の中、21チームが一斉スタート。序盤の牽制合戦から18km地点・六郷橋の上り下りで一気にスパートが炸裂します。"
    },
    2: {
      image: "assets/scenes/scene_sec2.jpg?v=20261224k",
      badge: "🔥 2区：花の2区・権太坂 → 戸塚の壁（23.1km）",
      title: "各校エースが激突する権太坂と戸塚の壁",
      atmosphere: "横浜駅前の大歓声を背に、名物「権太坂」からラスト3kmの高低差40m「戸塚の壁」へ。エースと留学生が次々と順位を塗り替える往路最大の激戦区。"
    },
    3: {
      image: "assets/scenes/scene_shonan.jpg?v=20261224k",
      badge: "🌊 3区：湘南海岸・国道134号と富士山（21.4km）",
      title: "輝く相模湾と、真正面に迫る雪化粧の富士山",
      atmosphere: "遊行寺の坂を一気に駆け下りて松並木を抜けると、左手に青い相模湾、正面に富士山が広がる絶景ロード。湘南の海風が勝負の行方を左右します。"
    },
    4: {
      image: "assets/scenes/scene_sec4.jpg?v=20261224k",
      badge: "⛰️ 4区：平塚 → 酒匂橋 → 小田原（20.9km）",
      title: "箱根の山々を正面に見据える準エース区間",
      atmosphere: "大磯・二宮の細かい起伏を抜け、酒匂橋を渡ると箱根の山が目の前に迫ります。5区「山上り」へ良い位置でタスキを繋ぐ重要な勝負区間です。"
    },
    5: {
      image: "assets/scenes/scene_hakone5.jpg?v=20261224k",
      badge: "🏔️ 5区：天下分け目の山上り・大平台ヘアピン（20.8km）",
      title: "標高差864m！大平台から国道1号最高点874mへ",
      atmosphere: "箱根湯本から一気に急勾配へ。大平台ヘアピンカーブの大観衆の拍手と、小涌園先の厳しい寒さ。「山の神」が往路優勝とシード戦線を劇的に動かします。"
    },
    6: {
      image: "assets/scenes/hero_hakone.jpg?v=20261224k",
      badge: "⛩️ 6区：芦ノ湖スタート → 小田原・山下り（20.8km）",
      title: "氷点下の芦ノ湖と赤い鳥居、時速20km超の山下り",
      atmosphere: "白い息が舞う早朝8時の芦ノ湖から号砲。最初の4.8kmを上り切ると、標高差840mを一気に駆け下りる特殊区間。ラスト3km平坦の脚残しがカギです。"
    },
    7: {
      image: "assets/scenes/scene_sec7.jpg?v=20261224k",
      badge: "🌅 7区：小田原 → 二宮・大磯の朝日ロード（21.3km）",
      title: "相模湾から昇る朝日と急激な寒暖差との闘い",
      atmosphere: "早朝の冷え込みから太陽が昇り一気に気温が上昇。二宮・大磯の細かいアップダウンが続き、リズムを保ちながら復路の勢いを繋ぐ区間です。"
    },
    8: {
      image: "assets/scenes/scene_sec8.jpg?v=20261224k",
      badge: "🏯 8区：平塚 → 遊行寺の坂 → 戸塚（21.4km）",
      title: "15km過ぎに待つ復路の難所「遊行寺の坂」",
      atmosphere: "湘南海岸の平坦路から内陸へ入ると、藤沢・遊行寺の急坂がランナーの脚を奪います。戸塚中継所までの上りでシード権争いが一気に激化します。"
    },
    9: {
      image: "assets/scenes/scene_sec9.jpg?v=20261224k",
      badge: "⚡ 9区：戸塚 → 横浜駅前 → 鶴見（23.1km）",
      title: "復路のエース区間、横浜大観衆と鶴見のドラマ",
      atmosphere: "復路最長23.1km。権太坂を下り切った後の横浜駅前〜鶴見の平坦10kmは消耗戦。シード権争いと鶴見中継所の20分繰り上げラインが最大の注目点です。"
    },
    10: {
      image: "assets/scenes/scene_sec10.jpg?v=20261224k",
      badge: "🏁 10区：鶴見 → 日本橋 → 大手町ゴール（23.0km）",
      title: "217.1kmの決着、歓喜と涙の大手町フィニッシュ",
      atmosphere: "正午前の日差しと都心のビル風を受け、日本橋を左折して大手町へ。待ち受けるチームメイトの元へ、総合優勝とシード権を懸けた最後のスパート。"
    }
  };

  // 地点（往路・復路＋km、または明示的なsectionId）に応じた区間固有の景色イラスト・雰囲気を返す
  function getSceneForPoint(leg, km, explicitSectionId = null) {
    if (explicitSectionId && SECTION_SCENES[Number(explicitSectionId)]) {
      return SECTION_SCENES[Number(explicitSectionId)];
    }
    const secs = window.HAKONE_DATA.SECTIONS.filter((s) => s.leg === leg);
    let sec = secs[secs.length - 1];
    for (let i = 0; i < secs.length; i++) {
      if (km < secs[i].endKm || i === secs.length - 1) {
        sec = secs[i];
        break;
      }
    }
    return SECTION_SCENES[sec.id] || SECTION_SCENES[1];
  }

  // 高低差Canvasの背景に薄く景観シルエット（ビル街・富士山＆海・箱根の山＆鳥居）を描画
  function drawElevationScenery(ctx, padLeft, padTop, plotW, plotH, leg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, plotW, plotH);
    ctx.clip();

    const baseY = padTop + plotH;
    const isOut = leg === "outward";

    // 空の淡いグラデーション（新春の朝）
    const sky = ctx.createLinearGradient(0, padTop, 0, baseY);
    sky.addColorStop(0, "rgba(219, 234, 254, 0.42)");
    sky.addColorStop(0.65, "rgba(255, 247, 237, 0.25)");
    sky.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sky;
    ctx.fillRect(padLeft, padTop, plotW, plotH);

    // 1. 富士山シルエット（中央〜やや箱根寄り）
    const fujiX = padLeft + plotW * (isOut ? 0.62 : 0.38);
    const fujiW = Math.min(130, plotW * 0.26);
    const fujiH = Math.min(68, plotH * 0.56);
    ctx.fillStyle = "rgba(147, 197, 253, 0.32)";
    ctx.beginPath();
    ctx.moveTo(fujiX - fujiW / 2, baseY);
    ctx.quadraticCurveTo(fujiX - fujiW * 0.14, baseY - fujiH * 0.65, fujiX - fujiW * 0.08, baseY - fujiH);
    ctx.lineTo(fujiX + fujiW * 0.08, baseY - fujiH);
    ctx.quadraticCurveTo(fujiX + fujiW * 0.14, baseY - fujiH * 0.65, fujiX + fujiW / 2, baseY);
    ctx.closePath();
    ctx.fill();

    // 富士山の雪化粧
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.beginPath();
    ctx.moveTo(fujiX - fujiW * 0.08, baseY - fujiH);
    ctx.lineTo(fujiX + fujiW * 0.08, baseY - fujiH);
    ctx.lineTo(fujiX + fujiW * 0.19, baseY - fujiH * 0.66);
    ctx.lineTo(fujiX + fujiW * 0.06, baseY - fujiH * 0.74);
    ctx.lineTo(fujiX, baseY - fujiH * 0.64);
    ctx.lineTo(fujiX - fujiW * 0.07, baseY - fujiH * 0.74);
    ctx.lineTo(fujiX - fujiW * 0.19, baseY - fujiH * 0.66);
    ctx.closePath();
    ctx.fill();

    // 2. 大手町ビル群シルエット（往路左端 / 復路右端）
    const cityX = isOut ? padLeft + 8 : padLeft + plotW - 62;
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    const bldgs = [
      [0, 32, 10], [12, 46, 12], [26, 28, 9], [37, 38, 11], [50, 24, 8]
    ];
    bldgs.forEach(([dx, bh, bw]) => {
      ctx.fillRect(cityX + dx, baseY - bh, bw, bh);
    });

    // 3. 芦ノ湖の赤い鳥居ワンポイント（往路右端 / 復路左端）
    const toriiX = isOut ? padLeft + plotW - 22 : padLeft + 22;
    const toriiY = baseY - 2;
    ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toriiX - 7, toriiY - 14);
    ctx.lineTo(toriiX + 7, toriiY - 14);
    ctx.moveTo(toriiX - 5, toriiY - 10);
    ctx.lineTo(toriiX + 5, toriiY - 10);
    ctx.moveTo(toriiX - 4, toriiY - 14);
    ctx.lineTo(toriiX - 4, toriiY);
    ctx.moveTo(toriiX + 4, toriiY - 14);
    ctx.lineTo(toriiX + 4, toriiY);
    ctx.stroke();

    ctx.restore();
  }

  return {
    TASUKI_STYLES,
    renderTasukiIcon,
    getSceneForPoint,
    drawElevationScenery
  };
})();
