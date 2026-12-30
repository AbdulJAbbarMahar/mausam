"""Learn what Pakistan's airports actually saw, all year, from what the forecast had said a day earlier.
Fog is learned hour by hour (the road check uses it); rain, thunderstorm, dust, thick haze and 40 C heat day by day.
A model is kept only if it beats reading the forecast directly, on months it had not learned from.
Writes models.json.  Run: python train.py"""
import concurrent.futures, csv, datetime as dt, http.client, json, pathlib, time, urllib.request
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

ROOT = pathlib.Path(__file__).parent
RAW = ROOT / "raw" / "year"
AIRPORTS = {"OPLA": (31.52, 74.40), "OPST": (32.54, 74.36), "OPFA": (31.37, 72.99), "OPMT": (30.20, 71.42), "OPIS": (33.55, 72.83),
            "OPPS": (33.99, 71.51), "OPKC": (24.91, 67.16), "OPNH": (26.22, 68.39), "OPSK": (27.72, 68.79)}
VARS = ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "wind_speed_10m", "wind_gusts_10m", "precipitation",
        "cloud_cover", "pressure_msl", "cape"]
FIRST_DAY = dt.date(2024, 1, 1)  # the day-ahead forecast archive starts here
MIN_REPORTS = 12                 # a day with fewer airport reports than this cannot say "it did not happen"


def download(path, url, finished):
    """A finished year never changes; the running one is fetched again after a day."""
    if path.exists() and path.stat().st_size > 2000 and (finished or time.time() - path.stat().st_mtime < 86400):
        return path.read_text()
    for attempt in range(12):  # the airport server refuses about one connection in three
        try:
            data = urllib.request.urlopen(url, timeout=90).read()
            path.write_bytes(data)
            print("  got", path.name, flush=True)
            return data.decode()
        except (OSError, http.client.HTTPException) as error:
            print("  retry", path.name, error, flush=True)
            time.sleep(70 if "429" in str(error) else 5)
    return path.read_text() if path.exists() and path.stat().st_size > 2000 else None


def fetch():
    """Returns {(airport, hour): (forecast values, airport report)} from 2024 to yesterday."""
    today = dt.date.today()
    last = today - dt.timedelta(days=1)
    wanted = []
    for year in range(FIRST_DAY.year, last.year + 1):
        a, b = max(dt.date(year, 1, 1), FIRST_DAY), min(dt.date(year, 12, 31), last)
        finished, end = b < today - dt.timedelta(days=7), b + dt.timedelta(days=1)
        for code, (lat, lon) in AIRPORTS.items():
            wanted.append((code, "seen", RAW / f"{code}_{year}.csv",
                           f"https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station={code}&data=vsby&data=wxcodes&data=tmpf"
                           f"&year1={a.year}&month1={a.month}&day1={a.day}&year2={end.year}&month2={end.month}&day2={end.day}"
                           "&tz=Asia/Karachi&format=onlycomma&latlon=no", finished))
            for quarter in range(4):  # a whole year in one request is too slow for the forecast server, which hangs up
                c = dt.date(year, 3 * quarter + 1, 1)
                d = min(dt.date(year + (quarter == 3), (3 * quarter + 3) % 12 + 1, 1) - dt.timedelta(days=1), last)
                if c > last:
                    continue
                wanted.append((code, "forecast", RAW / f"m_{code}_{year}q{quarter + 1}.json",
                               f"https://previous-runs-api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
                               f"&hourly={','.join(v + '_previous_day1' for v in VARS)}&start_date={c}&end_date={d}&timezone=Asia/Karachi",
                               d < today - dt.timedelta(days=7)))
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        texts = list(pool.map(lambda w: download(*w[2:]), wanted))
    forecast, seen = {}, {}
    for (code, kind, path, *_), text in zip(wanted, texts):
        if text is None:
            print("  missing", path.name)
        elif kind == "forecast":
            h = json.loads(text)["hourly"]
            for i, t in enumerate(h["time"]):
                forecast[code, t] = [h[v + "_previous_day1"][i] for v in VARS]
        else:
            for r in csv.DictReader(text.splitlines()):
                key = code, r["valid"][:13].replace(" ", "T") + ":00"
                s = seen.setdefault(key, {"vis": None, "codes": "", "temp": None})
                if r.get("vsby") not in (None, "", "M"):
                    s["vis"] = min(float(r["vsby"]), 99 if s["vis"] is None else s["vis"])
                if r.get("tmpf") not in (None, "", "M"):
                    s["temp"] = max((float(r["tmpf"]) - 32) / 1.8, -99 if s["temp"] is None else s["temp"])
                if r.get("wxcodes") not in (None, "", "M"):
                    s["codes"] += " " + r["wxcodes"]
    return forecast, seen


def yearly_wave(when):
    season = 2 * np.pi * (when.timetuple().tm_yday + 10) / 365.25  # near zero at the winter solstice
    return [np.sin(season), np.cos(season)]


def hour_features(temp, rh, dew, wind, when):
    """The same list, in the same order, as fogChance() in core.js."""
    hour = 2 * np.pi * when.hour / 24
    spread = temp - dew
    return [temp, rh, spread, min(spread, 3), wind, min(wind, 6), np.sin(hour), np.cos(hour), np.sin(2 * hour), np.cos(2 * hour), *yearly_wave(when)]


def day_features(hours, when):
    """hours: 24 rows in the order of VARS. The same list, in the same order, as dayFeatures() in core.js."""
    temp, rh, dew, wind, gust, rain, cloud, pressure, cape = np.array(hours, float).T
    return [temp.max(), temp.min(), rh.mean(), rh.max(), rh.min(), dew.mean(), wind.mean(), wind.min(), wind.max(), gust.max(),
            np.log1p(rain.sum()), np.log1p(rain.max()), cloud.mean(), pressure.mean(), np.log1p(cape.max()), *yearly_wave(when)]


NAMES = ["tmax", "tmin", "rh_mean", "rh_max", "rh_min", "dew", "wind_mean", "wind_min", "wind_max", "gust", "rain_total", "rain_peak",
         "cloud", "pressure", "cape", "sin", "cos"]
RAINY = ("RA", "DZ", "SH")
DUSTY = ("DS", "SS", "DU", "SA", "PO")


def said(codes, words):
    """True when a report says it was happening at the airport itself ("VC" means only nearby)."""
    return any(w in c for c in codes.split() if not c.startswith("VC") for w in words)


# For each question: how a day's reports answer it, and the plain reading of the forecast it has to beat.
HAZARDS = {
    "rain": (lambda day: any(said(s["codes"], RAINY) for s in day), lambda f: f[NAMES.index("rain_total")]),
    "storm": (lambda day: any("TS" in s["codes"] for s in day), lambda f: f[NAMES.index("cape")]),
    "dust": (lambda day: any(said(s["codes"], DUSTY) for s in day), lambda f: f[NAMES.index("gust")]),
    "haze": (lambda day: any(s["vis"] is not None and s["vis"] < 1.25 for s in day), lambda f: f[NAMES.index("rh_max")] - f[NAMES.index("wind_mean")]),
    "hot": (lambda day: any(s["temp"] is not None and s["temp"] >= 40 for s in day), lambda f: f[NAMES.index("tmax")]),
}


def day_rows(forecast, seen):
    days = sorted({(code, t[:10]) for code, t in forecast})
    X, reports, month = [], [], []
    for code, date in days:
        hours = [forecast.get((code, f"{date}T{h:02d}:00")) for h in range(24)]
        day = [seen[code, f"{date}T{h:02d}:00"] for h in range(24) if (code, f"{date}T{h:02d}:00") in seen]
        if len(day) < MIN_REPORTS or any(h is None or None in h for h in hours):
            continue
        X.append(day_features(hours, dt.date.fromisoformat(date)))
        reports.append(day)
        month.append(date[:7])
    return np.array(X), reports, np.array(month)


def fit(X, y):
    mean, scale = X.mean(0), X.std(0) + 1e-9
    model = LogisticRegression(C=0.5, max_iter=5000).fit((X - mean) / scale, y)
    return mean, scale, model, lambda Z: model.predict_proba((Z - mean) / scale)[:, 1]


def unseen(X, y, month):
    """Every month is scored by a model that never saw that month at any airport."""
    p = np.full(len(y), np.nan)
    for a, b in GroupKFold(8).split(X, y, month):
        p[b] = fit(X[a], y[a])[3](X[b])
    return p


def bands(p, y, catch):
    """"High": the chance where warnings are most useful. "Some": low enough to catch most real events."""
    cuts = np.linspace(0.02, 0.8, 157)
    high = float(cuts[int(np.argmax([2 * ((p >= c) & y).sum() / max(1, (p >= c).sum() + y.sum()) for c in cuts]))])
    some = min(high, float(np.quantile(p[y], 1 - catch)))
    part = {"high": p >= high, "some": (p >= some) & (p < high), "low": p < some}
    return high, some, {k: {"share": round(float(v.mean()), 3), "happened": round(float(y[v].mean()), 3) if v.any() else None} for k, v in part.items()}


def pack(mean, scale, model, high, some):
    return {"mean": mean.round(5).tolist(), "scale": scale.round(5).tolist(), "coef": model.coef_[0].round(5).tolist(),
            "intercept": round(float(model.intercept_[0]), 5), "high": round(high, 4), "some": round(some, 4)}


def fog_model(forecast, seen):
    X, y, month = [], [], []
    for (code, t), values in forecast.items():
        s = seen.get((code, t))
        if s and s["vis"] is not None and None not in values[:4]:
            X.append(hour_features(*values[:4], dt.datetime.fromisoformat(t)))
            y.append(s["vis"] < 0.62)  # 1 km, the usual definition of fog
            month.append(t[:7])
    X, y, month = np.array(X), np.array(y), np.array(month)
    p = unseen(X, y, month)
    high, some, table = bands(p, y, 0.9)
    winter = np.isin([m[5:] for m in month], ["11", "12", "01", "02"])  # scored where fog happens; summer hours would flatter it
    mean, scale, model, chance = fit(X, y)
    example = [8.0, 96, 7.4, 3.0, "2025-12-25T05:00"]
    return {**pack(mean, scale, model, high, some),
            "report": {"hours": len(y), "foggy": round(float(y.mean()), 3), "auc": round(float(roc_auc_score(y[winter], p[winter])), 3),
                       "simple": round(float(roc_auc_score(y[winter], X[winter, 1])), 3),
                       "caught": round(float((y & (p >= some)).sum() / y.sum()), 3), "bands": table},
            "example": {"input": example, "chance": round(float(chance(np.array([hour_features(*example[:4], dt.datetime(2025, 12, 25, 5))]))[0]), 4)}}


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    forecast, seen = fetch()
    X, reports, month = day_rows(forecast, seen)
    old = json.loads((ROOT / "models.json").read_text()) if (ROOT / "models.json").exists() else {}
    if len(X) < 4000:
        print(f"Too little data ({len(X)} airport days); keeping the models already in models.json")
        return
    fog = fog_model(forecast, seen)
    if fog["report"]["auc"] < old.get("fog", {}).get("report", {}).get("auc", 0) - 0.03:
        print("New fog model is clearly worse; keeping all old models. Look into it.")
        return
    days, dropped = {}, {}
    for name, (happened, plain) in HAZARDS.items():
        y = np.array([happened(r) for r in reports])
        if y.sum() < 120:
            dropped[name] = f"only {int(y.sum())} days with it"
            continue
        p = unseen(X, y, month)
        auc, simple = float(roc_auc_score(y, p)), float(roc_auc_score(y, [plain(f) for f in X]))
        if auc < max(0.7, simple + 0.005):
            dropped[name] = f"score {auc:.3f} is no better than the forecast itself ({simple:.3f})"
            continue
        high, some, table = bands(p, y, 0.8)
        mean, scale, model, _ = fit(X, y)
        days[name] = {**pack(mean, scale, model, high, some),
                      "report": {"days": len(y), "happened": int(y.sum()), "auc": round(auc, 3), "simple": round(simple, 3),
                                 "caught": round(float((y & (p >= some)).sum() / y.sum()), 3), "bands": table}}
    # one worked example so test.mjs can confirm the app computes the same numbers as this script
    hours = [[20 + h % 12, 60, 12, 5 + h % 3, 15, 0.1 * (h == 15), 40, 1005, 300 + h] for h in range(24)]
    f = np.array(day_features(hours, dt.date(2025, 7, 20)))
    example = {"date": "2025-07-20", "hours": hours, "chance": {
        k: round(float(1 / (1 + np.exp(-(m["intercept"] + np.dot((f - m["mean"]) / m["scale"], m["coef"]))))), 4) for k, m in days.items()}}
    out = {"trained": dt.date.today().isoformat(), "airports": {k: list(v) for k, v in AIRPORTS.items()},
           "fog": fog, "days": days, "dropped": dropped, "example": example}
    (ROOT / "models.json").write_text(json.dumps(out))
    print(json.dumps({"fog": fog["report"], "days": {k: m["report"] for k, m in days.items()}, "dropped": dropped}, indent=1))


if __name__ == "__main__":
    main()
