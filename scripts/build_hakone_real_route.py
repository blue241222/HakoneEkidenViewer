#!/usr/bin/env python3
"""
箱根駅伝（往路107.5km・復路109.6km）の公式ルートに沿った
OSRM実道路ポリライン ＋ 国土地理院DEM標高データ生成スクリプト。

- 自動車専用道（高速・バイパス）を避け、実際の駅伝コースである一般国道
  （国道15号・国道1号・国道467号・国道134号・国道1号箱根湯本〜大平台〜最高点874m〜芦ノ湖、
   および10区は日本橋経由）を通る高精度ウェイポイントでOSRMルーティングを実行。
- 国土地理院の標高PNGタイル（dem5a_png / dem_png）で全ポイントの実標高を取得。
- 出力: data/hakone_route_real.js
"""
import json
import math
import os
import sys
import time
import urllib.request

# MarathonViewerOSS の GSIElevationFetcher を再利用
sys.path.insert(0, "/home/antigravity/blue241222/MarathonViewerOSS/scripts")
from enrich_gsi_elevation import GSIElevationFetcher


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def fetch_osrm_segment(waypoints):
    """waypoints: list of (lat, lon) -> list of (lat, lon) along real roads"""
    coords_str = ";".join(f"{lon:.6f},{lat:.6f}" for lat, lon in waypoints)
    url = (
        f"https://router.project-osrm.org/route/v1/driving/{coords_str}"
        "?overview=full&geometries=geojson"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "HakoneEkidenRouteBuilder/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if data.get("code") != "Ok" or not data.get("routes"):
        raise RuntimeError(f"OSRM error: {data.get('code')}")
    route = data["routes"][0]
    pts = [(c[1], c[0]) for c in route["geometry"]["coordinates"]]
    dist_km = route["distance"] / 1000.0
    return pts, dist_km


def resample_section(pts, start_km, official_len_km, section_id, step_km=0.14):
    """実道路ポリラインを等間隔リサンプリングしつつ、公式区間距離へ正確に正規化"""
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + haversine_km(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]))
    raw_total = cum[-1] or 1.0

    out = []
    n_steps = max(20, int(round(official_len_km / step_km)))
    j = 0
    for s in range(n_steps + 1):
        target_raw = (s / n_steps) * raw_total
        while j < len(cum) - 2 and cum[j + 1] < target_raw:
            j += 1
        seg_len = cum[j + 1] - cum[j]
        t = (target_raw - cum[j]) / seg_len if seg_len > 1e-9 else 0.0
        lat = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t
        lon = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
        km = start_km + (s / n_steps) * official_len_km
        out.append({
            "km": round(km, 3),
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "sectionId": section_id,
        })
    return out, raw_total


# 往路 1区〜5区（公式中継所実座標＋最小限の国道経由地でUターン迂回を防止）
OUTWARD_SECTIONS = [
    # 1区 (21.3km): 大手町 → 田町(R15) → 六郷橋(R15) → 鶴見中継所(鶴見市場 R15)
    (1, 0.0, 21.3, [
        (35.6869, 139.7652),  # 大手町 読売新聞ビル前
        (35.6476, 139.7484),  # 田町(R15)
        (35.5396, 139.7107),  # 六郷橋(R15)
        (35.5186, 139.6878),  # 鶴見中継所(鶴見市場 R15)
    ]),
    # 2区 (23.1km): 鶴見中継所 → 東神奈川 → 保土ヶ谷橋(R1) → 権太坂(R1) → 戸塚(R1) → 戸塚中継所(R1)
    (2, 21.3, 23.1, [
        (35.5186, 139.6878),  # 鶴見中継所
        (35.4792, 139.6355),  # 東神奈川(R15)
        (35.4465, 139.5995),  # 保土ヶ谷橋(R1)
        (35.4368, 139.5720),  # 権太坂(R1)
        (35.3970, 139.5320),  # 戸塚駅西側(R1)
        (35.3837, 139.5037),  # 戸塚中継所(R1)
    ]),
    # 3区 (21.4km): 戸塚中継所 → 遊行寺 → 浜須賀(R134) → 茅ヶ崎 → 平塚中継所(R134)
    (3, 44.4, 21.4, [
        (35.3837, 139.5037),  # 戸塚中継所
        (35.3446, 139.4876),  # 遊行寺の坂下
        (35.3229, 139.4296),  # 浜須賀(R134)
        (35.3168, 139.3324),  # 平塚中継所(唐ケ原 R134)
    ]),
    # 4区 (20.9km): 平塚中継所 → 大磯(R1) → 二宮(R1) → 酒匂橋(R1) → 小田原中継所(風祭・鈴廣前 R1)
    (4, 65.8, 20.9, [
        (35.3168, 139.3324),  # 平塚中継所
        (35.3082, 139.3106),  # 大磯(R1)
        (35.2966, 139.2535),  # 二宮(R1)
        (35.2712, 139.1882),  # 酒匂橋(R1)
        (35.2459, 139.1298),  # 小田原中継所(風祭・鈴廣前 R1)
    ]),
    # 5区 (20.8km): 小田原中継所(風祭) → 箱根湯本 → 大平台ヘアピン → 小涌園 → 最高点874m → 芦ノ湖ゴール
    (5, 86.7, 20.8, [
        (35.2459, 139.1298),  # 小田原中継所(風祭・鈴廣前)
        (35.2332, 139.1035),  # 箱根湯本駅(R1)
        (35.2386, 139.0738),  # 大平台ヘアピン(R1)
        (35.2414, 139.0512),  # 小涌園前(R1)
        (35.2194, 139.0407),  # 国道1号最高点(874m)
        (35.1894, 139.0249),  # 箱根町・芦ノ湖(箱根駅伝ミュージアム前)
    ]),
]

# 復路 6区〜10区（6〜9区は往路逆走、10区は鶴見→品川→銀座→日本橋→大手町）
RETURN_SECTIONS = [
    (6, 0.0, 20.8, list(reversed(OUTWARD_SECTIONS[4][3]))),
    (7, 20.8, 21.3, list(reversed(OUTWARD_SECTIONS[3][3]))),
    (8, 42.1, 21.4, list(reversed(OUTWARD_SECTIONS[2][3]))),
    (9, 63.5, 23.1, list(reversed(OUTWARD_SECTIONS[1][3]))),
    # 10区 (23.0km): 鶴見中継所 → 蒲田 → 品川 → 銀座四丁目 → 日本橋 → 大手町ゴール
    (10, 86.6, 23.0, [
        (35.5186, 139.6878),  # 鶴見中継所(R15)
        (35.5612, 139.7230),  # 蒲田(R15)
        (35.6285, 139.7393),  # 品川駅前(R15)
        (35.6714, 139.7650),  # 銀座四丁目(中央通り)
        (35.6838, 139.7745),  # 日本橋(中央通り)
        (35.6869, 139.7652),  # 大手町・読売新聞ビル前(ゴール)
    ]),
]


def build_leg(sections, fetcher):
    all_pts = []
    for sec_id, start_km, official_km, wps in sections:
        pts, osrm_km = fetch_osrm_segment(wps)
        resampled, raw_km = resample_section(pts, start_km, official_km, sec_id, step_km=0.14)
        print(f"  {sec_id}区: 公式 {official_km:.1f}km / OSRM実測 {osrm_km:.2f}km (差 {osrm_km - official_km:+.2f}km) -> {len(resampled)}点")
        if all_pts:
            resampled = resampled[1:]  # 重複継ぎ目を除去
        all_pts.extend(resampled)
        time.sleep(0.35)

    # 国土地理院DEM標高を全点に付与
    last_valid = 5.0
    for p in all_pts:
        elev = fetcher.get_elevation(p["lat"], p["lon"])
        if elev is None or math.isnan(elev):
            elev = last_valid
        else:
            last_valid = elev
        p["elev"] = round(elev, 1)

    # 標高の微小ノイズを3点移動平均で平滑化し、勾配(%)を計算
    smoothed = []
    n = len(all_pts)
    for i in range(n):
        vals = [all_pts[k]["elev"] for k in range(max(0, i - 1), min(n, i + 2))]
        smoothed.append(round(sum(vals) / len(vals), 1))
    for i in range(n):
        all_pts[i]["elev"] = smoothed[i]

    for i in range(n):
        j = min(n - 1, i + 1)
        k = max(0, i - 1)
        dkm = all_pts[j]["km"] - all_pts[k]["km"]
        de = all_pts[j]["elev"] - all_pts[k]["elev"]
        grade = (de / (dkm * 1000.0)) * 100.0 if dkm > 0.01 else 0.0
        all_pts[i]["grade"] = round(max(-15.0, min(15.0, grade)), 2)

    return all_pts


def main():
    fetcher = GSIElevationFetcher()
    print("=== 往路 (1〜5区) OSRM実道路＋国土地理院DEM標高 生成 ===")
    outward = build_leg(OUTWARD_SECTIONS, fetcher)
    print("=== 復路 (6〜10区) OSRM実道路＋国土地理院DEM標高 生成 ===")
    ret = build_leg(RETURN_SECTIONS, fetcher)

    print(f"国土地理院DEMタイル取得枚数: {fetcher.tile_requests}")
    max_elev_5 = max(p["elev"] for p in outward if p["sectionId"] == 5)
    print(f"往路総点数: {len(outward)} / 復路総点数: {len(ret)} / 5区最高標高(DEM実測): {max_elev_5}m")

    # コンパクト配列形式でJS書き出し（ファイルサイズを軽量に保つ）
    def pack(pts):
        return [[p["km"], p["lat"], p["lon"], p["elev"], p["grade"], p["sectionId"]] for p in pts]

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "hakone_route_real.js")
    payload = {
        "source": "OSRM real-road routing + GSI DEM5A/DEM10B elevation tiles",
        "outward": pack(outward),
        "return": pack(ret),
    }
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("// Auto-generated by scripts/build_hakone_real_route.py\n")
        f.write("window.HAKONE_REAL_ROUTES_PACKED = ")
        json.dump(payload, f, separators=(",", ":"))
        f.write(";\n")
    print(f"書き出し完了: {out_path} ({os.path.getsize(out_path) // 1024} KB)")


if __name__ == "__main__":
    main()
