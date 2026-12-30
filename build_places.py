"""Every place in Pakistan (villages, towns, deserts, peaks, glaciers, dams...) from GeoNames, CC BY 4.0.
Writes places/top.json (the notable ones, and all districts) and places/<letter>.json (everything, loaded on search)."""
import json, pathlib, re, time, unicodedata, urllib.request, zipfile

ROOT = pathlib.Path(__file__).parent
ZIP = ROOT / "raw" / "geo" / "PK.zip"
PROVINCE = {"02": "Balochistan", "03": "Khyber Pakhtunkhwa", "04": "Punjab", "05": "Sindh", "06": "Azad Kashmir", "07": "Gilgit-Baltistan", "08": "Islamabad"}
FEATURES = {"T.DSRT": "desert", "T.PK": "peak", "T.MT": "mountain", "T.PASS": "pass", "T.VAL": "valley", "H.GLCR": "glacier", "H.LK": "lake", "H.RSV": "dam", "S.DAM": "dam", "L.PRK": "park"}
NOTABLE = {"district", "city", "town", "desert", "peak", "valley", "glacier", "dam", "park"}


# Large deserts GeoNames does not tag as deserts; centres are approximate.
EXTRA = [["Thar Desert", "Tharparkar, Sindh", 24.9, 70.2, "desert", 1], ["Cholistan Desert", "Bahawalpur, Punjab", 28.4, 71.5, "desert", 1],
         ["Kharan Desert", "Kharan, Balochistan", 28.2, 64.9, "desert", 1], ["Katpana Cold Desert", "Skardu, Gilgit-Baltistan", 35.31, 75.6, "desert", 1]]


def letter(name):
    first = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lstrip("'`‘’ ")[:1].lower()
    return first if "a" <= first <= "z" else "_"


def main():
    if not ZIP.exists() or time.time() - ZIP.stat().st_mtime > 90 * 86400:
        ZIP.parent.mkdir(parents=True, exist_ok=True)
        ZIP.write_bytes(urllib.request.urlopen("https://download.geonames.org/export/dump/PK.zip", timeout=120).read())
    rows = [line.split("\t") for line in zipfile.ZipFile(ZIP).read("PK.txt").decode("utf-8").splitlines()]
    district = {(r[10], r[11]): re.sub(r" District$", "", r[2]) for r in rows if r[7] == "ADM2"}
    # A district is measured at its main town: its geographic centre can be a glacier 3 km higher than anyone lives.
    seat = {}
    for r in rows:
        if r[6] == "P" and r[7] not in ("PPLQ", "PPLW", "PPLH"):
            rank = (r[7] in ("PPLC", "PPLA", "PPLA2"), int(r[14] or 0))
            if (r[10], r[11]) not in seat or rank > seat[(r[10], r[11])][0]:
                seat[(r[10], r[11])] = (rank, round(float(r[4]), 3), round(float(r[5]), 3))
    places = []
    for r in rows:
        name, lat, lon, code, population = r[2], round(float(r[4]), 3), round(float(r[5]), 3), f"{r[6]}.{r[7]}", int(r[14] or 0)
        if code == "A.ADM2":
            kind, name = "district", district[(r[10], r[11])]
            if (r[10], r[11]) in seat:
                lat, lon = seat[(r[10], r[11])][1:]
        elif r[6] == "P" and r[7] not in ("PPLQ", "PPLW", "PPLH"):
            kind = "city" if population >= 100_000 or r[7] in ("PPLC", "PPLA") else "town" if population > 0 or r[7].startswith("PPLA") else "village"
        elif code in FEATURES:
            kind = FEATURES[code]
        else:
            continue
        where = ", ".join(x for x in (district.get((r[10], r[11])) if kind != "district" else None, PROVINCE.get(r[10])) if x)
        places.append([name, where, lat, lon, kind, population])
    places += EXTRA
    places.sort(key=lambda p: (-p[5], p[0]))
    out = ROOT / "places"
    out.mkdir(exist_ok=True)
    save = lambda name, rows_: (out / f"{name}.json").write_text(json.dumps(rows_, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    save("top", [p for p in places if p[4] in NOTABLE])
    groups = {}
    for p in places:
        groups.setdefault(letter(p[0]), []).append(p)
    for key, group in groups.items():
        save(key, group)
    kinds = {}
    for p in places:
        kinds[p[4]] = kinds.get(p[4], 0) + 1
    print(len(places), "places", kinds)


if __name__ == "__main__":
    main()
