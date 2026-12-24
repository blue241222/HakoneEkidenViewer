/**
 * 第103回東京箱根間往復大学駅伝競走（2027年1月2日・3日）公式事実データ
 *
 * 【データ利用・免責】
 * - 関東学生陸上競技連盟（関東学連）公式公開のコース要項・中継所・距離・繰り上げ規則、
 *   および第102回大会までの公式記録・第103回出場校（全21チーム）・10000m上位10人平均タイム等の
 *   「事実データ（数値・名称）」のみを構造化しています。
 * - 公式サイト等への自動スクレイピングや、写真・ロゴ・記事本文の転載は一切行いません。
 */

window.HAKONE_DATA = (function () {
  const EVENT_META = {
    edition: 103,
    year: 2027,
    name: "第103回 東京箱根間往復大学駅伝競走",
    shortName: "第103回 箱根駅伝 2027",
    outwardStartISO: "2027-01-02T08:00:00+09:00",
    returnStartISO: "2027-01-03T08:00:00+09:00",
    totalDistanceKm: 217.1,
    outwardDistanceKm: 107.5,
    returnDistanceKm: 109.6,
    records: {
      overall: { time: "10:37:34", sec: 38254, team: "青山学院大学", edition: "第102回 (2026)" },
      outward: { time: "5:18:08", sec: 19088, team: "青山学院大学", edition: "第102回 (2026)" },
      returnLeg: { time: "5:19:26", sec: 19166, team: "青山学院大学", edition: "第102回 (2026)" }
    }
  };

  // データの鮮度・出典（画面上で「いつの情報か」を常時明示するため）
  const DATA_FRESHNESS = {
    updatedAt: "2026年12月24日時点",
    teamEntries: "第103回チームエントリー（2026年12月10日 関東学連発表・全21チーム / 10000m上位10人平均）",
    sectionLineup: "12月29日の公式区間エントリー発表前のため、2026年度公式実績のある実名注目選手＋チーム平均PB仮モデルで構成（全枠編集可）",
    records: "第102回大会（2026年1月）終了時点の公式大会記録・区間記録",
    liveDemo: "第102回大会（2026年1月）の上位展開をもとにした参考サンプル（当日は実タイムを入力）"
  };

  // 外部地図タイルがブロックされた環境でも必ず地形・位置関係が分かる自前ベースマップ（関東〜相模湾〜箱根）
  const BASEMAP_SHAPES = {
    // 海域（東京湾・相模湾）の簡易ポリゴン
    seaPolygons: [
      // 東京湾
      [
        [35.65, 139.77], [35.60, 139.76], [35.53, 139.74], [35.46, 139.65],
        [35.40, 139.64], [35.34, 139.65], [35.25, 139.70], [35.15, 139.72],
        [35.15, 140.05], [35.70, 140.05], [35.65, 139.77]
      ],
      // 相模湾
      [
        [35.12, 139.62], [35.22, 139.58], [35.31, 139.53], [35.315, 139.47],
        [35.313, 139.35], [35.303, 139.31], [35.275, 139.22], [35.245, 139.15],
        [35.18, 139.13], [35.10, 139.10], [35.02, 139.08], [35.02, 139.65],
        [35.12, 139.62]
      ]
    ],
    // 芦ノ湖
    lakeAshinoko: [
      [35.242, 139.000], [35.236, 139.012], [35.218, 139.016], [35.203, 139.026],
      [35.190, 139.024], [35.189, 139.015], [35.205, 139.002], [35.225, 138.995],
      [35.242, 139.000]
    ],
    // 地形・都市ラベル
    areaLabels: [
      { lat: 35.69, lon: 139.76, text: "東京・大手町", kind: "city" },
      { lat: 35.53, lon: 139.70, text: "川崎・鶴見", kind: "city" },
      { lat: 35.46, lon: 139.62, text: "横浜", kind: "city" },
      { lat: 35.39, lon: 139.52, text: "戸塚", kind: "city" },
      { lat: 35.34, lon: 139.48, text: "藤沢", kind: "city" },
      { lat: 35.32, lon: 139.35, text: "平塚・茅ヶ崎", kind: "city" },
      { lat: 35.26, lon: 139.16, text: "小田原", kind: "city" },
      { lat: 35.23, lon: 139.07, text: "箱根湯本・小涌園", kind: "city" },
      { lat: 35.20, lon: 139.01, text: "芦ノ湖", kind: "water" },
      { lat: 35.22, lon: 139.38, text: "相模湾", kind: "water" },
      { lat: 35.50, lon: 139.84, text: "東京湾", kind: "water" }
    ]
  };

  // 全10区間の公式データ・区間記録（第102回大会終了時点）・勝負所・補正係数
  const SECTIONS = [
    {
      id: 1,
      leg: "outward",
      name: "1区",
      routeLabel: "大手町 → 鶴見",
      distanceKm: 21.3,
      startKm: 0.0,
      endKm: 21.3,
      cutoffMin: 10,
      cutoffPlace: "鶴見中継所",
      waterStations: ["給水なし"],
      elevGainM: 45,
      elevLossM: 48,
      maxElevM: 22,
      difficultyFactor: 1.005, // けん制・集団走と六郷橋のアップダウン
      record: { time: "1:00:28", sec: 3628, runner: "青木 瑠郁", team: "國學院大學", edition: "第102回 (2026)" },
      summary: "序盤は牽制し合う集団走になりやすく、17km過ぎの六郷橋の上り下りで一気にスパート合戦が始まる高速スピード区間。",
      highlights: [
        { km: 0.0, name: "大手町・読売新聞ビル前（スタート）", elev: 6, note: "8:00一斉スタート。新年の幕開け。" },
        { km: 7.5, name: "品川駅前", elev: 5, note: "第一京浜へ。ここまでは集団で脚を溜める展開が多い。" },
        { km: 15.2, name: "蒲田付近", elev: 4, note: "集団のペースがじわじわ上がり、脱落者が出始める。" },
        { km: 18.0, name: "六郷橋（多摩川）", elev: 18, note: "1区最大の勝負所。橋の上りで仕掛けが決まりやすい。" },
        { km: 21.3, name: "鶴見中継所", elev: 4, note: "先頭通過から10分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "東京・大手町", lat: 35.6869, lon: 139.7652 }
    },
    {
      id: 2,
      leg: "outward",
      name: "2区",
      routeLabel: "鶴見 → 戸塚",
      distanceKm: 23.1,
      startKm: 21.3,
      endKm: 44.4,
      cutoffMin: 10,
      cutoffPlace: "戸塚中継所",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 175,
      elevLossM: 120,
      maxElevM: 64,
      difficultyFactor: 1.028, // 権太坂＋ラスト3km戸塚の壁
      record: { time: "1:05:09", sec: 3909, runner: "キムタイ", team: "城西大学", edition: "第102回 (2026)" },
      summary: "各校エースと留学生が集う「花の2区」。13kmからの権太坂、そしてラスト3kmに待つ高低差約40mの「戸塚の壁」が明暗を分ける。",
      highlights: [
        { km: 21.3, name: "鶴見中継所", elev: 4, note: "エース区間の幕開け。" },
        { km: 29.5, name: "横浜駅前", elev: 4, note: "8.2km定点。ここで先頭との差とペース配分が見える。" },
        { km: 34.5, name: "権太坂（上り口〜頂上）", elev: 46, note: "約1.5km続く名物坂。ここから本格的なサバイバル。" },
        { km: 41.4, name: "戸塚の壁（ラスト3km）", elev: 62, note: "2区最大の難所。脚が止まると一気に30秒以上失う。" },
        { km: 44.4, name: "戸塚中継所", elev: 55, note: "先頭通過から10分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "横浜", lat: 35.4658, lon: 139.6223 }
    },
    {
      id: 3,
      leg: "outward",
      name: "3区",
      routeLabel: "戸塚 → 平塚",
      distanceKm: 21.4,
      startKm: 44.4,
      endKm: 65.8,
      cutoffMin: 15,
      cutoffPlace: "平塚中継所",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 55,
      elevLossM: 105,
      maxElevM: 55,
      difficultyFactor: 0.992, // 前半下り基調の高速区間（ただし湘南の風に注意）
      record: { time: "59:25", sec: 3565, runner: "イェゴン・ヴィンセント", team: "東京国際大学", edition: "第96回 (2020)" },
      summary: "前半は遊行寺の坂を一気に下る超高速コース。後半は富士山と相模湾を望む国道134号線に出るため、湘南の海風が最大の敵になる。",
      highlights: [
        { km: 44.4, name: "戸塚中継所", elev: 55, note: "序盤は下り基調でハイペースになりやすい。" },
        { km: 51.8, name: "遊行寺の坂（下り）", elev: 14, note: "復路8区では難所となる急坂を一気に駆け下りる。" },
        { km: 55.0, name: "浜須賀（国道134号合流）", elev: 7, note: "海沿いへ。向かい風だと一気に消耗戦になる。" },
        { km: 61.5, name: "湘南大橋（相模川）", elev: 12, note: "強風の通り道。残り4kmの粘り所。" },
        { km: 65.8, name: "平塚中継所", elev: 6, note: "先頭通過から15分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "茅ヶ崎・平塚", lat: 35.3193, lon: 139.3547 }
    },
    {
      id: 4,
      leg: "outward",
      name: "4区",
      routeLabel: "平塚 → 小田原",
      distanceKm: 20.9,
      startKm: 65.8,
      endKm: 86.7,
      cutoffMin: 15,
      cutoffPlace: "小田原中継所",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 135,
      elevLossM: 105,
      maxElevM: 42,
      difficultyFactor: 1.012, // 細かいアップダウンと終盤のダラダラ上り
      record: { time: "1:00:00", sec: 3600, runner: "イェゴン・ヴィンセント", team: "東京国際大学", edition: "第99回 (2023)" },
      summary: "準エース区間。大磯〜二宮の細かなアップダウンに加え、小田原市街を抜けて風祭の中継所へ向かう終盤はじわじわと上り続ける。",
      highlights: [
        { km: 65.8, name: "平塚中継所", elev: 6, note: "5区山登りへ良い位置で繋ぐ重要区間。" },
        { km: 72.5, name: "大磯〜二宮の起伏", elev: 20, note: "細かいアップダウンが続きリズムを崩しやすい。" },
        { km: 80.5, name: "酒匂橋", elev: 12, note: "残り6km。ここから箱根の山が目の前に迫る。" },
        { km: 86.7, name: "小田原中継所（風祭）", elev: 38, note: "先頭通過から15分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "小田原", lat: 35.2562, lon: 139.1552 }
    },
    {
      id: 5,
      leg: "outward",
      name: "5区",
      routeLabel: "小田原 → 箱根町",
      distanceKm: 20.8,
      startKm: 86.7,
      endKm: 107.5,
      cutoffMin: null,
      cutoffPlace: "箱根町・芦ノ湖（往路ゴール）",
      waterStations: ["7.1km地点", "15.8km地点"],
      elevGainM: 864,
      elevLossM: 175,
      maxElevM: 874,
      difficultyFactor: 1.155, // 天下分け目の山登り（標高差836m・最高点874m）
      record: { time: "1:07:16", sec: 4036, runner: "黒田 朝日", team: "青山学院大学", edition: "第102回 (2026)" },
      summary: "箱根駅伝最大のハイライト「山上り」。標高38mから国道1号最高点874mまで一気に駆け上がり、往路優勝とシード戦線を劇的に動かす。",
      highlights: [
        { km: 86.7, name: "小田原中継所", elev: 38, note: "山のスペシャリストが出発。" },
        { km: 90.2, name: "函嶺洞門（箱根湯本先）", elev: 118, note: "ここから本格的な急勾配が始まる。" },
        { km: 93.8, name: "大平台のヘアピンカーブ", elev: 335, note: "最大勾配級の難所。観客の歓声が響く名物カーブ。" },
        { km: 97.6, name: "小涌園前", elev: 615, note: "11km付近。気温が一気に下がり、低体温や痙攣に注意。" },
        { km: 102.5, name: "国道1号最高点（芦之湯）", elev: 874, note: "標高874m！ここからは芦ノ湖へ約4.5kmの急な下り。" },
        { km: 107.5, name: "箱根町・芦ノ湖（往路ゴール）", elev: 725, note: "往路フィニッシュ！10分以上の差がついたチームは翌朝一斉スタート。" }
      ],
      weatherPoint: { name: "箱根・芦ノ湖", lat: 35.1912, lon: 139.0267 }
    },
    {
      id: 6,
      leg: "return",
      name: "6区",
      routeLabel: "箱根町 → 小田原",
      distanceKm: 20.8,
      startKm: 0.0,
      endKm: 20.8,
      cutoffMin: 20,
      cutoffPlace: "小田原中継所",
      waterStations: ["給水なし"],
      elevGainM: 165,
      elevLossM: 860,
      maxElevM: 874,
      difficultyFactor: 0.968, // 山下りの超高速区間（ラスト3km平坦の脚残しが鍵）
      record: { time: "56:47", sec: 3407, runner: "野村 昭夢", team: "青山学院大学", edition: "第101回 (2025)" },
      summary: "氷点下近い早朝の芦ノ湖から8:00スタート（10分以上の差は8:10一斉スタート）。最初の4.5kmを上った後、標高差840mを時速20km超で駆け下りる特殊区間。",
      highlights: [
        { km: 0.0, name: "箱根町・芦ノ湖（復路スタート）", elev: 725, note: "8:00往路優勝校から時差スタート。" },
        { km: 4.8, name: "国道1号最高点（芦之湯）", elev: 874, note: "ここまで150mの上り。ここから一気に山下りへ！" },
        { km: 9.8, name: "小涌園前", elev: 615, note: "下りのスピードに乗る区間。ブレーキをかけすぎない技術が問われる。" },
        { km: 13.7, name: "大平台のヘアピンカーブ", elev: 335, note: "急カーブの連続。太ももへのダメージが蓄積。" },
        { km: 17.5, name: "函嶺洞門〜箱根湯本", elev: 118, note: "下りが終わりラスト3kmの平坦。ここで脚が動くかが勝負。" },
        { km: 20.8, name: "小田原中継所", elev: 28, note: "復路は先頭から20分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "箱根・芦ノ湖", lat: 35.1912, lon: 139.0267 }
    },
    {
      id: 7,
      leg: "return",
      name: "7区",
      routeLabel: "小田原 → 平塚",
      distanceKm: 21.3,
      startKm: 20.8,
      endKm: 42.1,
      cutoffMin: 20,
      cutoffPlace: "平塚中継所",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 105,
      elevLossM: 127,
      maxElevM: 35,
      difficultyFactor: 1.002, // 寒暖差と二宮〜大磯のアップダウン
      record: { time: "1:00:43", sec: 3643, runner: "佐藤 圭汰", team: "駒澤大学", edition: "第101回 (2025)" },
      summary: "朝の冷え込みから太陽が昇り急激に気温が上がるため、寒暖差への対応力がカギ。二宮・大磯の細かいアップダウンで差がつきやすい。",
      highlights: [
        { km: 20.8, name: "小田原中継所", elev: 28, note: "6区の勢いを繋ぐ復路のつなぎ＆攻め区間。" },
        { km: 27.5, name: "酒匂橋", elev: 12, note: "海沿いへ出て視界が開ける。" },
        { km: 35.0, name: "二宮〜大磯の起伏", elev: 22, note: "日差しが強くなり体温調整が難しくなる。" },
        { km: 42.1, name: "平塚中継所", elev: 6, note: "先頭通過から20分で繰り上げスタート。" }
      ],
      weatherPoint: { name: "小田原", lat: 35.2562, lon: 139.1552 }
    },
    {
      id: 8,
      leg: "return",
      name: "8区",
      routeLabel: "平塚 → 戸塚",
      distanceKm: 21.4,
      startKm: 42.1,
      endKm: 63.5,
      cutoffMin: 20,
      cutoffPlace: "戸塚中継所",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 120,
      elevLossM: 71,
      maxElevM: 55,
      difficultyFactor: 1.024, // 15kmからの遊行寺の坂＋気温上昇
      record: { time: "1:03:45", sec: 3825, runner: "塩出 翔太", team: "青山学院大学", edition: "第102回 (2026)" },
      summary: "前半は海沿いの平坦コースだが、15km過ぎに待ち受ける「遊行寺の坂」から戸塚中継所までの上りが極めてタフ。復路の隠れた勝負区間。",
      highlights: [
        { km: 42.1, name: "平塚中継所", elev: 6, note: "湘南海岸沿いを東へ進む。" },
        { km: 52.8, name: "浜須賀（内陸へ左折）", elev: 7, note: "海沿いを離れ、藤沢市街へ向かう。" },
        { km: 57.5, name: "遊行寺の坂（上り）", elev: 42, note: "8区最大の難所！約1kmで一気に30m上る急坂。" },
        { km: 63.5, name: "戸塚中継所", elev: 55, note: "先頭通過から20分で繰り上げスタート。シード争いが激化。" }
      ],
      weatherPoint: { name: "茅ヶ崎・平塚", lat: 35.3193, lon: 139.3547 }
    },
    {
      id: 9,
      leg: "return",
      name: "9区",
      routeLabel: "戸塚 → 鶴見",
      distanceKm: 23.1,
      startKm: 63.5,
      endKm: 86.6,
      cutoffMin: 20,
      cutoffPlace: "鶴見中継所",
      waterStations: ["10km付近", "14.4km付近"],
      elevGainM: 85,
      elevLossM: 136,
      maxElevM: 60,
      difficultyFactor: 1.008, // 復路最長23.1km、下り基調だが後半の消耗戦
      record: { time: "1:07:15", sec: 4035, runner: "中村 唯翔", team: "青山学院大学", edition: "第98回 (2022)" },
      summary: "「復路のエース区間」。最長23.1kmで、前半は権太坂を一気に下るハイペース展開。横浜駅前以降の平坦10kmでの粘りが優勝・シード・鶴見繰り上げを決める。",
      highlights: [
        { km: 63.5, name: "戸塚中継所", elev: 55, note: "復路最長23.1km。前半のオーバーペースに注意。" },
        { km: 72.8, name: "権太坂（下り）", elev: 20, note: "一気に駆け下りるため脚への衝撃が大きい。" },
        { km: 78.4, name: "横浜駅前", elev: 4, note: "残り8km。シード権争い＆鶴見繰り上げラインのドラマが生まれる。" },
        { km: 86.6, name: "鶴見中継所", elev: 4, note: "先頭通過から20分で繰り上げ。涙の繰り上げドラマの舞台。" }
      ],
      weatherPoint: { name: "横浜", lat: 35.4658, lon: 139.6223 }
    },
    {
      id: 10,
      leg: "return",
      name: "10区",
      routeLabel: "鶴見 → (日本橋) → 大手町",
      distanceKm: 23.0,
      startKm: 86.6,
      endKm: 109.6,
      cutoffMin: null,
      cutoffPlace: "大手町・読売新聞ビル前（総合ゴール）",
      waterStations: ["10km付近", "15km付近"],
      elevGainM: 50,
      elevLossM: 48,
      maxElevM: 22,
      difficultyFactor: 1.010, // 23.0kmの長丁場＋ビル風・正午前の気温上昇
      record: { time: "1:07:31", sec: 4051, runner: "佐藤 圭汰", team: "駒澤大学", edition: "第102回 (2026)" },
      summary: "アンカー23.0km。ほぼ平坦だが昼前の気温上昇と都心のビル風が体力を奪う。日本橋を左折して大手町へ向かう終盤、総合優勝とシード権10位争いの決着がつく。",
      highlights: [
        { km: 86.6, name: "鶴見中継所", elev: 4, note: "アンカーへ最後のタスキリレー。" },
        { km: 90.0, name: "六郷橋（多摩川）", elev: 18, note: "東京都内へ突入。" },
        { km: 100.5, name: "品川駅前", elev: 5, note: "残り約9km。シード権ボーダーの攻防が白熱。" },
        { km: 106.5, name: "新橋〜日本橋", elev: 5, note: "ビル風と大観衆の中、最後のスパート。" },
        { km: 109.6, name: "大手町・読売新聞ビル前（ゴール）", elev: 6, note: "217.1kmのフィニッシュ！10位以内が来年のシード権を獲得。" }
      ],
      weatherPoint: { name: "東京・大手町", lat: 35.6869, lon: 139.7652 }
    }
  ];

  // 実道路沿いの主要ウェイポイント（往路：大手町〜箱根町 107.5km）
  // 各点: [km, lat, lon, elevM, label(optional), sectionId]
  const OUTWARD_WAYPOINTS = [
    // 1区 (0.0 - 21.3km)
    [0.0, 35.6869, 139.7652, 6, "大手町スタート", 1],
    [1.8, 35.6762, 139.7634, 5, "銀座・有楽町", 1],
    [3.5, 35.6664, 139.7582, 5, "新橋", 1],
    [5.6, 35.6478, 139.7478, 5, "田町", 1],
    [7.5, 35.6284, 139.7387, 6, "品川駅前", 1],
    [10.0, 35.6062, 139.7393, 6, "鈴ヶ森", 1],
    [12.8, 35.5822, 139.7346, 5, "大森海岸", 1],
    [15.2, 35.5625, 139.7235, 4, "蒲田", 1],
    [17.5, 35.5446, 139.7138, 8, "六郷橋手前", 1],
    [18.0, 35.5398, 139.7108, 18, "六郷橋", 1],
    [19.2, 35.5305, 139.7015, 5, "川崎", 1],
    [21.3, 35.5122, 139.6836, 4, "鶴見中継所", 1],
    // 2区 (21.3 - 44.4km)
    [23.5, 35.4956, 139.6698, 4, "生麦", 2],
    [26.2, 35.4792, 139.6442, 4, "東神奈川", 2],
    [29.5, 35.4658, 139.6223, 4, "横浜駅前", 2],
    [32.2, 35.4465, 139.5998, 8, "保土ヶ谷", 2],
    [33.8, 35.4418, 139.5852, 22, "権太坂上り口", 2],
    [35.2, 35.4375, 139.5735, 46, "権太坂頂上", 2],
    [37.2, 35.4258, 139.5612, 26, "品濃町", 2],
    [39.8, 35.4052, 139.5415, 22, "不動坂", 2],
    [41.4, 35.3948, 139.5275, 25, "戸塚の壁入口", 2],
    [43.0, 35.3882, 139.5125, 58, "戸塚の壁頂上付近", 2],
    [44.4, 35.3818, 139.5015, 55, "戸塚中継所", 2],
    // 3区 (44.4 - 65.8km)
    [47.0, 35.3672, 139.4932, 48, "原宿交差点", 3],
    [49.8, 35.3515, 139.4882, 36, "影取", 3],
    [51.8, 35.3442, 139.4872, 14, "遊行寺の坂下", 3],
    [53.4, 35.3358, 139.4828, 10, "藤沢橋", 3],
    [55.0, 35.3212, 139.4425, 7, "浜須賀（R134）", 3],
    [58.2, 35.3185, 139.4065, 7, "茅ヶ崎海岸", 3],
    [61.5, 35.3178, 139.3698, 12, "湘南大橋", 3],
    [63.8, 35.3182, 139.3545, 7, "花水川橋手前", 3],
    [65.8, 35.3168, 139.3325, 6, "平塚中継所", 3],
    // 4区 (65.8 - 86.7km)
    [69.0, 35.3088, 139.3105, 14, "大磯", 4],
    [72.5, 35.2985, 139.2768, 22, "国府本郷", 4],
    [75.5, 35.2965, 139.2535, 15, "二宮", 4],
    [78.5, 35.2802, 139.2165, 18, "国府津", 4],
    [80.8, 35.2712, 139.1882, 12, "酒匂橋", 4],
    [83.5, 35.2528, 139.1582, 16, "小田原市民会館前", 4],
    [85.2, 35.2468, 139.1398, 24, "板橋", 4],
    [86.7, 35.2435, 139.1245, 38, "小田原中継所(風祭)", 4],
    // 5区 (86.7 - 107.5km)
    [88.8, 35.2335, 139.1042, 95, "箱根湯本", 5],
    [90.2, 35.2315, 139.0928, 118, "函嶺洞門", 5],
    [91.8, 35.2338, 139.0802, 205, "塔ノ沢", 5],
    [93.8, 35.2368, 139.0715, 335, "大平台ヘアピン", 5],
    [95.8, 35.2435, 139.0608, 465, "宮ノ下", 5],
    [97.6, 35.2412, 139.0512, 615, "小涌園前", 5],
    [99.5, 35.2355, 139.0445, 725, "恵明学園前", 5],
    [101.2, 35.2268, 139.0432, 815, "芦之湯手前", 5],
    [102.5, 35.2195, 139.0408, 874, "国道1号最高点(874m)", 5],
    [104.2, 35.2078, 139.0355, 795, "下り区間(精進池)", 5],
    [105.8, 35.2015, 139.0298, 730, "元箱根", 5],
    [107.5, 35.1912, 139.0267, 725, "箱根町・芦ノ湖ゴール", 5]
  ];

  // 復路ウェイポイントを往路の逆順＋復路固有調整（日本橋経由23.0km等）で自動生成
  function buildReturnWaypoints() {
    const rev = [...OUTWARD_WAYPOINTS].reverse();
    const totalOut = 107.5;
    const pts = rev.map((p) => {
      const distFromHakone = +(totalOut - p[0]).toFixed(2);
      // 復路は109.6km（10区が日本橋経由で+1.7km、7区+0.4km）なので緩やかにマッピング
      let km = distFromHakone;
      let secId = 6;
      if (distFromHakone <= 20.8) {
        km = distFromHakone;
        secId = 6;
      } else if (distFromHakone <= 41.7) {
        // 7区: 20.8 -> 42.1 (21.3km)
        km = 20.8 + ((distFromHakone - 20.8) / (41.7 - 20.8)) * 21.3;
        secId = 7;
      } else if (distFromHakone <= 63.1) {
        // 8区: 42.1 -> 63.5 (21.4km)
        km = 42.1 + ((distFromHakone - 41.7) / (63.1 - 41.7)) * 21.4;
        secId = 8;
      } else if (distFromHakone <= 86.2) {
        // 9区: 63.5 -> 86.6 (23.1km)
        km = 63.5 + ((distFromHakone - 63.1) / (86.2 - 63.1)) * 23.1;
        secId = 9;
      } else {
        // 10区: 86.6 -> 109.6 (23.0km)
        km = 86.6 + ((distFromHakone - 86.2) / (107.5 - 86.2)) * 23.0;
        secId = 10;
      }
      return [+km.toFixed(2), p[1], p[2], p[3], p[4], secId];
    });
    // 10区終盤に日本橋経由ポイントを追加
    pts[pts.length - 1][0] = 109.6;
    pts[pts.length - 1][4] = "大手町フィニッシュ";
    return pts;
  }

  // ウェイポイント間を細かく補間して滑らかな高低差グラフ＆地図スライダー用配列を生成
  function interpolateRoute(waypoints, stepKm = 0.25) {
    const result = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const dKm = b[0] - a[0];
      const steps = Math.max(1, Math.round(dKm / stepKm));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const km = +(a[0] + dKm * t).toFixed(2);
        const lat = +(a[1] + (b[1] - a[1]) * t).toFixed(5);
        const lon = +(a[2] + (b[2] - a[2]) * t).toFixed(5);
        const elev = +(a[3] + (b[3] - a[3]) * t).toFixed(1);
        const grade = dKm > 0 ? +(((b[3] - a[3]) / (dKm * 1000)) * 100).toFixed(2) : 0;
        result.push({
          km,
          lat,
          lon,
          elev,
          grade,
          label: s === 0 ? a[4] : "",
          sectionId: a[5]
        });
      }
    }
    const last = waypoints[waypoints.length - 1];
    result.push({
      km: last[0],
      lat: last[1],
      lon: last[2],
      elev: last[3],
      grade: 0,
      label: last[4],
      sectionId: last[5]
    });
    return result;
  }

  function unpackRealRoute(arr) {
    return arr.map((p) => ({
      km: p[0],
      lat: p[1],
      lon: p[2],
      elev: p[3],
      grade: p[4],
      label: "",
      sectionId: p[5]
    }));
  }

  const RETURN_WAYPOINTS = buildReturnWaypoints();
  const ROUTES =
    window.HAKONE_REAL_ROUTES_PACKED &&
    Array.isArray(window.HAKONE_REAL_ROUTES_PACKED.outward) &&
    Array.isArray(window.HAKONE_REAL_ROUTES_PACKED.return)
      ? {
          outward: unpackRealRoute(window.HAKONE_REAL_ROUTES_PACKED.outward),
          return: unpackRealRoute(window.HAKONE_REAL_ROUTES_PACKED.return)
        }
      : {
          outward: interpolateRoute(OUTWARD_WAYPOINTS, 0.25),
          return: interpolateRoute(RETURN_WAYPOINTS, 0.25)
        };

  // 第103回箱根駅伝 出場21チーム（シード10校＋予選会通過10校＋関東学生連合）
  // 10000m上位10人平均タイム（エントリー時点・秒換算併用）、前回順位、タスキカラー
  // ※各校の区間配置は12/29区間エントリー発表前の「PBベース標準モデル」＋注目選手（実在公式記録あり）で構成。
  //   ユーザーは画面上で全選手名・PB・区間入れ替え（当日変更）を自由に編集できます。
  const TEAMS = [
    {
      id: "aoyama",
      no: 1,
      name: "青山学院大学",
      shortName: "青学大",
      type: "seed",
      prevRank: 1,
      appearances: "19年連続 32回目",
      color: "#008952", // フレッシュグリーン
      avg10000m: "28:09.86",
      avg10000mSec: 1689.86,
      styleTag: "総合力・山強",
      mountainBonusSec: -45, // 5区・6区の伝統的な強さ
      keyRunners: [
        { name: "石川 浩輝", grade: 2, pb10000Sec: 1705, role: "6区候補(前回1年最速)", prefSec: 6 },
        { name: "椙山 一颯", grade: 2, pb10000Sec: 1680, role: "全日本1区区間賞", prefSec: 1 },
        { name: "エース枠A", grade: 4, pb10000Sec: 1665, role: "2区・主力候補", prefSec: 2 },
        { name: "山登り候補", grade: 3, pb10000Sec: 1692, role: "5区候補", prefSec: 5 }
      ]
    },
    {
      id: "kokugakuin",
      no: 2,
      name: "國學院大學",
      shortName: "國學院",
      type: "seed",
      prevRank: 2,
      appearances: "11年連続 20回目",
      color: "#5b2c83", // 紫
      avg10000m: "28:25.74",
      avg10000mSec: 1705.74,
      styleTag: "往路先行・駅伝巧者",
      mountainBonusSec: -20,
      keyRunners: [
        { name: "飯國 新太", grade: 3, pb10000Sec: 1688, role: "全日本4区区間賞", prefSec: 4 },
        { name: "吉田 蔵之介", grade: 4, pb10000Sec: 1690, role: "全日本6区区間賞", prefSec: 7 },
        { name: "エース枠A", grade: 4, pb10000Sec: 1672, role: "2区・主力候補", prefSec: 2 },
        { name: "山登り候補", grade: 3, pb10000Sec: 1705, role: "5区候補", prefSec: 5 }
      ]
    },
    {
      id: "juntendo",
      no: 3,
      name: "順天堂大学",
      shortName: "順大",
      type: "seed",
      prevRank: 3,
      appearances: "16年連続 68回目",
      color: "#1e4d9b", // 青×白×赤
      avg10000m: "28:37.13",
      avg10000mSec: 1717.13,
      styleTag: "スピード・総合バランス",
      mountainBonusSec: -10,
      keyRunners: [
        { name: "吉岡 大翔", grade: 4, pb10000Sec: 1678, role: "日本IC 10000m 2位", prefSec: 2 },
        { name: "井上 朋哉", grade: 2, pb10000Sec: 1698, role: "日本IC 5000m 3位", prefSec: 1 },
        { name: "川口 峻太朗", grade: 3, pb10000Sec: 1705, role: "スピード主力", prefSec: 3 },
        { name: "山登り候補", grade: 3, pb10000Sec: 1718, role: "5区候補", prefSec: 5 }
      ]
    },
    {
      id: "waseda",
      no: 4,
      name: "早稲田大学",
      shortName: "早大",
      type: "seed",
      prevRank: 4,
      appearances: "51年連続 96回目",
      color: "#8e1728", // 臙脂
      avg10000m: "29:05.62",
      avg10000mSec: 1745.62,
      styleTag: "エース爆発力・山強",
      mountainBonusSec: -55, // 工藤慎作ら山の強み＆駅伝本番の強さ
      keyRunners: [
        { name: "山口 竣平", grade: 3, pb10000Sec: 1679, role: "日本IC 10000m優勝", prefSec: 2 },
        { name: "工藤 慎作", grade: 4, pb10000Sec: 1682, role: "山の名探偵・5区大本命", prefSec: 5 },
        { name: "鈴木 琉胤", grade: 2, pb10000Sec: 1675, role: "全日本5区区間賞", prefSec: 3 },
        { name: "吉倉 ナヤブ直希", grade: 3, pb10000Sec: 1693, role: "日本IC 10000m 3位", prefSec: 1 }
      ]
    },
    {
      id: "chuo",
      no: 5,
      name: "中央大学",
      shortName: "中大",
      type: "seed",
      prevRank: 5,
      appearances: "10年連続 100回目",
      color: "#c8102e", // 真紅
      avg10000m: "28:01.99",
      avg10000mSec: 1681.99, // 出場校トップの10000m平均！
      styleTag: "トラック最強・超高速",
      mountainBonusSec: -15,
      keyRunners: [
        { name: "岡田 開成", grade: 3, pb10000Sec: 1668, role: "関東IC 5000m優勝", prefSec: 2 },
        { name: "並川 颯太", grade: 3, pb10000Sec: 1690, role: "6区経験(前回2年最速)", prefSec: 6 },
        { name: "佐藤 大介", grade: 3, pb10000Sec: 1682, role: "関東ICハーフ2位", prefSec: 3 },
        { name: "本間 颯", grade: 4, pb10000Sec: 1670, role: "主力エース", prefSec: 1 }
      ]
    },
    {
      id: "komazawa",
      no: 6,
      name: "駒澤大学",
      shortName: "駒大",
      type: "seed",
      prevRank: 6,
      appearances: "61年連続 61回目",
      color: "#6a1b9a", // 藤色
      avg10000m: "28:37.62",
      avg10000mSec: 1717.62,
      styleTag: "往路復路バランス・勝負強さ",
      mountainBonusSec: -20,
      keyRunners: [
        { name: "鈴木 大翔", grade: 2, pb10000Sec: 1692, role: "出雲1区区間賞", prefSec: 1 },
        { name: "エース枠A", grade: 4, pb10000Sec: 1675, role: "2区・主力候補", prefSec: 2 },
        { name: "主力枠B", grade: 3, pb10000Sec: 1698, role: "3区・主力候補", prefSec: 3 },
        { name: "山登り候補", grade: 3, pb10000Sec: 1712, role: "5区候補", prefSec: 5 }
      ]
    },
    {
      id: "josai",
      no: 7,
      name: "城西大学",
      shortName: "城西大",
      type: "seed",
      prevRank: 7,
      appearances: "5年連続 21回目",
      color: "#e6b422", // イエロー
      avg10000m: "28:48.94",
      avg10000mSec: 1728.94,
      styleTag: "往路攻撃型・山強",
      mountainBonusSec: -25,
      keyRunners: [
        { name: "エース枠A", grade: 4, pb10000Sec: 1685, role: "2区候補", prefSec: 2 },
        { name: "山登り候補", grade: 3, pb10000Sec: 1710, role: "5区候補", prefSec: 5 }
      ]
    },
    {
      id: "soka",
      no: 8,
      name: "創価大学",
      shortName: "創価大",
      type: "seed",
      prevRank: 8,
      appearances: "8年連続 10回目",
      color: "#005bac", // トリコロール青
      avg10000m: "28:29.77",
      avg10000mSec: 1709.77,
      styleTag: "安定感・6区強",
      mountainBonusSec: -30,
      keyRunners: [
        { name: "小池 莉希", grade: 4, pb10000Sec: 1688, role: "前回6区56分48秒(3年最速)", prefSec: 6 },
        { name: "スティーブン・ムチーニ", grade: 4, pb10000Sec: 1658, role: "2区エース候補", prefSec: 2 },
        { name: "山口 翔輝", grade: 3, pb10000Sec: 1695, role: "関東ICハーフ2部優勝", prefSec: 3 }
      ]
    },
    {
      id: "teikyo",
      no: 9,
      name: "帝京大学",
      shortName: "帝京大",
      type: "seed",
      prevRank: 9,
      appearances: "20年連続 28回目",
      color: "#c62828", // ファイヤーレッド
      avg10000m: "28:35.66",
      avg10000mSec: 1715.66,
      styleTag: "復路追い上げ・粘り",
      mountainBonusSec: -10,
      keyRunners: [
        { name: "楠岡 由浩", grade: 4, pb10000Sec: 1682, role: "全日本2区区間賞", prefSec: 2 },
        { name: "浅川 侑大", grade: 4, pb10000Sec: 1698, role: "関東ICハーフ上位", prefSec: 9 }
      ]
    },
    {
      id: "nihon",
      no: 10,
      name: "日本大学",
      shortName: "日大",
      type: "seed",
      prevRank: 10,
      appearances: "4年連続 93回目",
      color: "#d81b60", // 桜色
      avg10000m: "28:31.50",
      avg10000mSec: 1711.50,
      styleTag: "大砲エース＋堅実",
      mountainBonusSec: 0,
      keyRunners: [
        { name: "シャドラック・キップケメイ", grade: 4, pb10000Sec: 1652, role: "関東IC1万m優勝・2区大砲", prefSec: 2 }
      ]
    },
    // 予選会通過10校
    {
      id: "toyo",
      no: 11,
      name: "東洋大学",
      shortName: "東洋大",
      type: "qualifier",
      prevRank: 14,
      qualRank: 1,
      appearances: "25年連続 85回目",
      color: "#1a237e", // 鉄紺
      avg10000m: "28:51.42",
      avg10000mSec: 1731.42,
      styleTag: "予選1位・伝統の鉄紺",
      mountainBonusSec: -15,
      keyRunners: [
        { name: "宮崎 優", grade: 3, pb10000Sec: 1688, role: "予選会日本人トップ(個人4位)", prefSec: 2 }
      ]
    },
    {
      id: "chuogakuin",
      no: 12,
      name: "中央学院大学",
      shortName: "中央学",
      type: "qualifier",
      prevRank: 11,
      qualRank: 2,
      appearances: "4年連続 26回目",
      color: "#4a148c", // 紫×黄
      avg10000m: "29:01.10",
      avg10000mSec: 1741.10,
      styleTag: "予選2位・ロード強",
      mountainBonusSec: -5,
      keyRunners: []
    },
    {
      id: "tokai",
      no: 13,
      name: "東海大学",
      shortName: "東海大",
      type: "qualifier",
      prevRank: 12,
      qualRank: 3,
      appearances: "2年連続 53回目",
      color: "#0277bd", // 東海ブルー
      avg10000m: "28:46.21",
      avg10000mSec: 1726.21,
      styleTag: "予選3位・急上昇",
      mountainBonusSec: -5,
      keyRunners: [
        { name: "中野 純平", grade: 2, pb10000Sec: 1699, role: "関東IC1万m3位・ハーフ3位", prefSec: 2 }
      ]
    },
    {
      id: "senshu",
      no: 14,
      name: "専修大学",
      shortName: "専大",
      type: "qualifier",
      prevRank: null,
      qualRank: 4,
      appearances: "2年ぶり 73回目",
      color: "#2e7d32", // 深緑
      avg10000m: "28:50.04",
      avg10000mSec: 1730.04,
      styleTag: "予選4位・復帰勢い",
      mountainBonusSec: 0,
      keyRunners: []
    },
    {
      id: "nodai",
      no: 15,
      name: "東京農業大学",
      shortName: "東農大",
      type: "qualifier",
      prevRank: 18,
      qualRank: 5,
      appearances: "2年連続 72回目",
      color: "#33691e", // 松葉緑
      avg10000m: "29:03.42",
      avg10000mSec: 1743.42,
      styleTag: "予選5位・大根踊り",
      mountainBonusSec: 0,
      keyRunners: []
    },
    {
      id: "yamanashi",
      no: 16,
      name: "山梨学院大学",
      shortName: "山梨学",
      type: "qualifier",
      prevRank: 17,
      qualRank: 6,
      appearances: "7年連続 40回目",
      color: "#003366", // プルシアンブルー
      avg10000m: "28:52.47",
      avg10000mSec: 1732.47,
      styleTag: "予選6位・留学生大砲",
      mountainBonusSec: 0,
      keyRunners: [
        { name: "ブライアン・キピエゴ", grade: 4, pb10000Sec: 1648, role: "予選会個人1位(1:00:48)", prefSec: 2 }
      ]
    },
    {
      id: "daito",
      no: 17,
      name: "大東文化大学",
      shortName: "大東大",
      type: "qualifier",
      prevRank: 19,
      qualRank: 7,
      appearances: "5年連続 55回目",
      color: "#00695c", // ライトグリーン
      avg10000m: "28:36.46",
      avg10000mSec: 1716.46,
      styleTag: "予選7位・1万m高水準",
      mountainBonusSec: 0,
      keyRunners: []
    },
    {
      id: "kanagawa",
      no: 18,
      name: "神奈川大学",
      shortName: "神大",
      type: "qualifier",
      prevRank: 13,
      qualRank: 8,
      appearances: "4年連続 57回目",
      color: "#1565c0", // プラウドブルー
      avg10000m: "29:02.32",
      avg10000mSec: 1742.32,
      styleTag: "予選8位・地元神奈川",
      mountainBonusSec: 0,
      keyRunners: []
    },
    {
      id: "nittai",
      no: 19,
      name: "日本体育大学",
      shortName: "日体大",
      type: "qualifier",
      prevRank: 15,
      qualRank: 9,
      appearances: "79年連続 79回目",
      color: "#0d47a1", // 白×青
      avg10000m: "28:56.08",
      avg10000mSec: 1736.08,
      styleTag: "予選9位・79年連続出場",
      mountainBonusSec: -5,
      keyRunners: []
    },
    {
      id: "hosei",
      no: 20,
      name: "法政大学",
      shortName: "法大",
      type: "qualifier",
      prevRank: null,
      qualRank: 10,
      appearances: "2年ぶり 86回目",
      color: "#ef6c00", // オレンジ
      avg10000m: "28:52.91",
      avg10000mSec: 1732.91,
      styleTag: "予選10位・オレンジの勢い",
      mountainBonusSec: -5,
      keyRunners: []
    },
    {
      id: "gakuren",
      no: 21,
      name: "関東学生連合",
      shortName: "学連",
      type: "open",
      prevRank: null,
      qualRank: null,
      appearances: "オープン参加",
      color: "#546e7a", // 白×グレー
      avg10000m: "28:43.90",
      avg10000mSec: 1723.90,
      styleTag: "オープン参加・10位相当目標",
      mountainBonusSec: 15,
      keyRunners: []
    }
  ];

  // 第102回大会（2026年）の上位校＋ボーダー校の参考通過タイム（観戦ボードのデモ・動作体験用）
  // ユーザーは当日リアルタイムにこの数値を上書き・クリアして使える
  const DEMO_LIVE_PRESET = {
    label: "第102回(2026) 上位展開サンプル",
    description: "観戦ボードの動作確認・リプレイ体験用の参考データです（当日実タイムに自由に変更可能）。",
    leg: "outward",
    completedSections: 5,
    // 各チームの往路1〜5区累積秒（青学 5:18:08 = 19088s 基準）
    splits: {
      aoyama:     [3662, 7640, 11340, 15052, 19088],
      waseda:     [3648, 7612, 11315, 15025, 19106],
      chuo:       [3635, 7608, 11300, 15035, 19165],
      kokugakuin: [3628, 7620, 11330, 15058, 19202],
      komazawa:   [3655, 7650, 11385, 15110, 19285],
      juntendo:   [3658, 7660, 11395, 15125, 19309],
      soka:       [3660, 7668, 11412, 15165, 19442],
      josai:      [3665, 7574, 11360, 15145, 19460],
      nihon:      [3670, 7655, 11430, 15210, 19500],
      tokai:      [3682, 7710, 11480, 15265, 19570],
      chuogakuin: [3685, 7725, 11495, 15280, 19582],
      toyo:       [3692, 7740, 11525, 15325, 19660],
      teikyo:     [3710, 7780, 11590, 15410, 19825],
      daito:      [3725, 7820, 11665, 15515, 19950],
      yamanashi:  [3740, 7840, 11710, 15590, 20055],
      kanagawa:   [3715, 7805, 11640, 15485, 19910],
      nittai:     [3720, 7815, 11655, 15505, 19935],
      senshu:     [3735, 7855, 11730, 15620, 20090],
      nodai:      [3755, 7895, 11790, 15710, 20180],
      hosei:      [3730, 7845, 11705, 15580, 20030],
      gakuren:    [3728, 7830, 11695, 15560, 19995]
    }
  };

  // 観戦ガイド用ルール＆豆知識
  const GUIDE_RULES = [
    {
      title: "当日変更ルール（最大4名・1日最大4名まで）",
      badge: "戦略の肝",
      body: "12月29日に区間エントリー（1区〜10区＋補欠6名）が発表されますが、往路・復路それぞれの当日朝（スタート1時間10分前）に、補欠選手との交代が認められています。往路・復路合わせて最大4名まで変更可能。主力エースをあえて補欠に登録し、当日朝に2区・5区などへ投入する駆け引きが見どころです。"
    },
    {
      title: "繰り上げスタート（白タスキのドラマ）",
      badge: "最重要ルール",
      body: "先頭チームの中継所通過から一定時間内に到着できないチームは、タスキを待たずに次区間のランナーが一斉スタートします。往路は鶴見・戸塚が「10分」、平塚・小田原が「15分」。復路は小田原・平塚・戸塚・鶴見のすべてが「20分」。また復路スタート（箱根町）では、往路優勝校と10分以上差がついたチームは8:10に一斉スタートとなります。"
    },
    {
      title: "シード権（総合10位以内）",
      badge: "もう一つの優勝争い",
      body: "総合順位で10位以内に入った大学は、翌年大会の予選会が免除され本大会出場権（シード権）を獲得します。10位と11位では翌年のチーム作りが大きく変わるため、9区・10区のシード権争いは優勝争い以上に白熱します。"
    },
    {
      title: "関東学生連合（オープン参加）",
      badge: "選抜チーム",
      body: "予選会で敗退した大学の中から個人成績上位者（1校1名）で編成されるチームです。オープン参加のため総合順位・シード権の対象外（参考記録扱い）ですが、各校の意地を背負って「10位相当以内」を目指して走ります。"
    },
    {
      title: "給水地点のルール",
      badge: "観戦豆知識",
      body: "1区と6区は距離や気温の関係で給水なし。その他の区間は各2ヶ所（10km付近・15km付近、5区は7.1km・15.8km、9区は10km・14.4km）で、チームメイトによる手渡し給水が行われます。給水係との一瞬のやり取りも名場面の一つです。"
    }
  ];

  return {
    EVENT_META,
    DATA_FRESHNESS,
    BASEMAP_SHAPES,
    SECTIONS,
    ROUTES,
    TEAMS,
    DEMO_LIVE_PRESET,
    GUIDE_RULES
  };
})();
