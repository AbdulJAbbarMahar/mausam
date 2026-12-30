# Mausam: Pakistan weather, climate and safety

A free web app, no account and no server, for every place in Pakistan: what it is like outside, what to do about it, what drives the weather and how the climate is changing. It also works for any town in the world.

**It is not an official warning service.** Follow PMD, NDMA and the Motorway Police.

## What it shows

| Tab | What you get |
|---|---|
| Home | Animated weather in plain words, what to do about air, rain, road, heat and sun, official Met Department warnings for your place, motorway closures, chances of rain, thunder, dust and haze, 24 hours, 15 days |
| Map | Every district now: temperature, rain, air quality, wind |
| Road | Live closures and fog notices from the Motorway Police, fog risk along eight main roads or between any two places, visibility measured at airports |
| Why | What drives the weather: western storms, jet stream, mountains, Siberian cold, seas, smoke and dust from neighbours, incoming river water, El Niño, Indian Ocean Dipole, North Atlantic Oscillation |
| Rivers | 11 points on the Indus system against usual, next 30 days, trend since 1997 |
| Rain / Climate | Recent rain against normal, monsoon totals, heat and cold trends, outlook to 2050 |
| World | Disaster alerts, sea temperature, world temperature, CO₂, sea level, emissions |
| Help | Emergency numbers, what to do, how to put the app on a phone, how far to trust the chances |

Search finds 158,000 villages, towns, deserts, peaks, glaciers, lakes and dams (GeoNames).

## On a phone

Open the site and choose "Add to Home screen" (Android Chrome: ⋮ menu; iPhone Safari: Share). No app store, no account.

**Android widget** (time, date, weather; tap the date for your calendar): [download mausam-widget.apk](https://github.com/AbdulJAbbarMahar/mausam/releases/download/widget/mausam-widget.apk), open it, allow the install, choose a place and press "Add widget to home screen". The code is in `widget/`; `.github/workflows/widget.yml` builds it and tries it on an emulator. It does not update itself: to take a newer one, uninstall it first.

## Other apps, and what is different here

Pakistan already has [Pak Weather](https://play.google.com/store/apps/details?id=com.pmd.kissan) (Met Department, three-day forecast), [NDMA Disaster Alert](https://play.google.com/store/apps/details?id=com.mobileapp.ndmaalert), motorway condition apps, [Madadgar](https://play.google.com/store/apps/details?id=pk.madadgar.balochistan) and [OutdoorAdvisor](https://apps.apple.com/us/app/outdooradvisor-aqi-smog/id6763982833) (iPhone, with paid extras). Mausam is free with no ads and no account, runs on any phone, covers any village for 15 days, puts official warnings and motorway status next to plain advice, and publishes how often its own estimates are right. It does **not** send phone notifications, which several of those do.

## Staying up to date

- Weather, air, official warnings (Met Department), motorway status (Motorway Police), rivers, seas, disasters, earthquakes, emissions and world climate figures are read live by the app.
- `.github/workflows/update.yml` runs every day once the site is on GitHub Pages: it rebuilds `data.json` (river normals, ocean indices and their link to Pakistan's rain), refreshes the place list every 90 days, retrains the models on Mondays, runs the tests and publishes. It commits nothing. If a source is down, the last good figures are kept.
- GitHub pauses schedules in repositories with no activity for 60 days. The job re-enables itself, which is reported to prevent that; it is not guaranteed. The app warns when its saved figures are more than 45 days old.

## What the drivers list is based on

NDMA seasonal outlooks ([October 2026](https://ndma.gov.pk/storage/dews/October2026/6abf2f5c9f71d.pdf)) and research on cold-season rain over High Mountain Asia ([npj Climate and Atmospheric Science, 2022](https://nature.com/articles/s41612-022-00282-2)). The status lines on the Why screen are simple rules of thumb, not forecasts.

## Run it

```
python -m http.server 8000
```

Open http://localhost:8000.

## The learned chances (the data science part)

For nine Pakistani airports the app pairs what was **forecast a day earlier** with what the airport **actually reported** afterwards, all year since January 2024. A logistic regression then answers one question each: fog in this hour, and rain, thunderstorm, blowing dust or very poor visibility on this day. Every month is scored by a model that never saw that month at any airport. A question is kept only if it beats reading the forecast directly.

| Question | Ranking skill (AUC, 0.5 = guessing) | Forecast read directly | Real events warned of | "Watch out" came true | "Unlikely" but happened |
|---|---|---|---|---|---|
| Fog, in a given hour | 0.87 | 0.83 | 90% | 43% | 0% |
| Rain that day | 0.89 | 0.85 | 80% | 57% | 5% |
| Thunderstorm | 0.90 | 0.80 | 80% | 58% | 5% |
| Blowing dust | 0.88 | 0.77 | 80% | 32% | 1% |
| Very poor visibility | 0.82 | 0.72 | 80% | 66% | 14% |

Learned from 182,148 airport hours and 7,701 airport days. Fog is scored on November to February only, so that easy summer hours do not flatter it. 40 °C heat was tried and left out: the ordinary forecast already answers it (0.984 against 0.987). These figures are from the first run; the current ones are in `models.json` and on the Help tab.

The High and Some limits were chosen on the same scored days, so the shares are slightly optimistic. The airports are mostly in the plains: in the mountains, deserts and on the coast treat the chances with more caution. "Unlikely" never means impossible.

```
pip install numpy scikit-learn
python train.py          # downloads, trains, tests, writes models.json
node build.mjs           # refreshes data.json (rivers, seas, warming, ocean indices)
python build_places.py   # refreshes the place list
node test.mjs            # checks, including a replay of known floods and heatwaves
```

## What it cannot do

- **Predict floods.** The river model (GloFAS) ranks 2010 as the worst year on the lower Indus but misses the 2022 floods, which came mostly from extreme rain over Sindh, and it can be several times too low. It does not know what dams release.
- **Decide whether a road is open.** It shows what the Motorway Police publish; if their feed is down it says so. A trip between two places is measured along a straight line, not the road.
- **Send notifications.** It shows warnings when opened; there is no server to push them.
- **Forecast weather reliably beyond about a week.** The seasonal outlook is only a rough lean.
- **Replace ground monitors.** Air quality here is a global model and often reads far lower than monitors in smog cities.
- **Predict earthquakes, cloudbursts or glacier lake bursts.**
- **See what India releases from dams,** or glacier mass, or dam levels: there is no free live feed.
- Long histories count heavily against Open-Meteo's free allowance; when it runs out the Rain and Climate tabs switch to NASA POWER, which starts in 1981.

## Data

[Open-Meteo](https://open-meteo.com/en/licence) (CC BY 4.0; free for non-commercial use), serving Copernicus ERA5, CAMS, GloFAS and CMIP6; [NASA POWER](https://power.larc.nasa.gov/); [GeoNames](https://www.geonames.org/) (CC BY 4.0); [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) (airport reports); [Pakistan Meteorological Department](https://cap-sources.s3.amazonaws.com/pk-pmd-en/rss.xml) warnings (public domain feed); [National Highways and Motorway Police](https://130.nhmp.gov.pk/travel-advisory) road status; [GDACS](https://www.gdacs.org/); USGS; NOAA (CPC, GML, NCEI, STAR); World Bank; [PSMSL](https://psmsl.org/) station 204 (Karachi).
