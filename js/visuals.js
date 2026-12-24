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

  // 地点（往路・復路＋km）に応じた景色イラスト・雰囲気・中継の見どころ
  function getSceneForPoint(leg, km) {
    // 往路 (0..107.5km) / 復路 (0..109.6km) の地域判定
    const isTokyoArea = (leg === "outward" && km < 21.3) || (leg === "return" && km >= 86.6);
    const isYokohamaArea = (leg === "outward" && km >= 21.3 && km < 44.4) || (leg === "return" && km >= 63.5 && km < 86.6);
    const isShonanArea = (leg === "outward" && km >= 44.4 && km < 86.7) || (leg === "return" && km >= 20.8 && km < 63.5);

    if (isTokyoArea) {
      return {
        image: "assets/scenes/scene_otemachi.jpg?v=20261224d",
        badge: leg === "outward" ? "🏙️ 1区：新春の東京・大手町〜鶴見" : "🏁 10区：都心の大観衆・大手町フィニッシュ",
        title: leg === "outward" ? "凛とした冬の東京、午前8時の号砲" : "日本橋から大手町へ、歓喜と涙のゴール",
        atmosphere:
          leg === "outward"
            ? "ビルの谷間を抜ける冷たい朝風の中、21チームの選手が肩を並べて一斉スタート。小旗を振る沿道の声援と、六郷橋でのスパート合戦が新春の幕を開けます。"
            : "正午前の日差しと都心のビル風を受けながら、217.1kmの最終決戦へ。大手町ゴール前で待つチームメイトの元へ、総合優勝とシード権を懸けた最後のスパート。"
      };
    }

    if (isYokohamaArea) {
      return {
        image: "assets/scenes/scene_otemachi.jpg?v=20261224d",
        badge: leg === "outward" ? "🔥 2区：花の2区・横浜〜権太坂〜戸塚の壁" : "🔥 9区：復路のエース区間・戸塚〜横浜〜鶴見",
        title: leg === "outward" ? "エースたちが火花を散らす横浜・権太坂" : "シード権と鶴見繰り上げのドラマ",
        atmosphere:
          leg === "outward"
            ? "横浜駅前の大歓声を背に、名物「権太坂」からラスト3kmの「戸塚の壁」へ。各校のエースと留学生が次々と順位を塗り替える、往路最大の激戦区です。"
            : "復路最長23.1km。権太坂を一気に駆け下りた後、横浜〜鶴見の平坦路で粘り比べ。鶴見中継所の20分繰り上げラインを巡る緊迫の中継が展開されます。"
      };
    }

    if (isShonanArea) {
      return {
        image: "assets/scenes/scene_shonan.jpg?v=20261224d",
        badge: leg === "outward" ? "🌊 3〜4区：湘南海岸・国道134号と富士山" : "🌊 7〜8区：相模湾の潮風と遊行寺の坂",
        title: "青い相模湾と、真正面にそびえる雪化粧の富士山",
        atmosphere:
          leg === "outward"
            ? "松並木を抜けると視界が一気に開け、左手に輝く相模湾、正面に雄大な富士山が迫る箱根駅伝屈指の絶景ロード。海風が向かい風か追い風かでレース展開が一変します。"
            : "朝日が昇り気温が急上昇する湘南・大磯エリア。8区15km過ぎに待つ「遊行寺の坂」は、復路の順位を大きく揺さぶる隠れた難所です。"
      };
    }

    // 5区・6区（箱根の山・芦ノ湖）
    const isAshinoko = (leg === "outward" && km >= 103.5) || (leg === "return" && km <= 3.5);
    if (isAshinoko) {
      return {
        image: "assets/scenes/hero_hakone.jpg?v=20261224d",
        badge: leg === "outward" ? "⛩️ 5区フィニッシュ：箱根・芦ノ湖" : "⛩️ 6区スタート：氷点下の芦ノ湖",
        title: leg === "outward" ? "赤い鳥居と芦ノ湖、往路優勝の歓喜" : "白い息が舞う午前8時、山下り号砲",
        atmosphere:
          leg === "outward"
            ? "標高874mの最高点を越え、杉並木と芦ノ湖の赤い鳥居を望みながら一気にゴールへ。山を制したヒーローが往路優勝のテープを切ります。"
            : "氷点下近い早朝の芦ノ湖から8:00時差スタート（10分以上差は8:10一斉スタート）。最初の4.8kmを上り切ると、時速20km超の山下りが幕を開けます。"
      };
    }

    return {
      image: "assets/scenes/scene_hakone5.jpg?v=20261224e",
      badge: leg === "outward" ? "⛰️ 5区：天下分け目の山上り（標高差864m）" : "⚡ 6区：時速20km超の山下り",
      title: leg === "outward" ? "大平台ヘアピン〜国道1号最高点874mへ" : "急カーブを攻め抜く箱根のダウンヒル",
      atmosphere:
        leg === "outward"
          ? "箱根湯本から一気に急勾配へ。大平台のヘアピンカーブを埋め尽くす大観衆の拍手と、小涌園先の厳しい寒さ。ドラマが生まれる「山の神」の舞台です。"
          : "大平台の連続カーブを駆け下り、箱根湯本から小田原までのラスト3km平坦路で脚が動くかが勝負。復路の流れを一気に引き寄せる特殊区間です。"
    };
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
