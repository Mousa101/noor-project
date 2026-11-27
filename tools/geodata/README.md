# tools/geodata

Builds the offline city list the mobile app bundles (`mobile/src/assets/data/cities.json`) for manual location, naming a GPS position on the device, and per-city time zones (D-14, ADR-029).

**Source:** [GeoNames](https://www.geonames.org/) dumps, licensed **CC BY 4.0**. The app must show the attribution "GeoNames (geonames.org), CC BY 4.0" (exported as `GEONAMES_ATTRIBUTION` in `mobile/src/features/location/cities.ts`) on its about/licences page.

## Rebuild
```bash
mkdir -p /tmp/geonames && cd /tmp/geonames
curl -O https://download.geonames.org/export/dump/cities15000.zip
curl -O https://download.geonames.org/export/dump/alternateNamesV2.zip   # ~200 MB, ~790 MB unzipped
curl -O https://download.geonames.org/export/dump/countryInfo.txt
unzip -o cities15000.zip && unzip -o alternateNamesV2.zip alternateNamesV2.txt
cd -
node tools/geodata/build-cities.mjs /tmp/geonames
```
No dependencies (Node ≥ 22). Takes about 20 s.

## What it keeps
- Every place in `cities15000` (population ≥ 15,000; about 34,000 places), sorted by population.
- Arabic name: GeoNames alternate name in `ar`, preferring names flagged preferred, then non-short; colloquial and historic names are dropped. About a quarter of the places have one; the rest show the English name.
- Coordinates rounded to 0.001° (about 100 m), the IANA time zone, country code, population.
- Arabic and English country names.

## Changes made to the GeoNames data (CC BY requires stating them)
- **Palestine is named (ADR-030):** every place GeoNames assigns to `IL` is labelled `PS`, and the country name is "فلسطين" / "Palestine". Set in `COUNTRY_CODE_OVERRIDES` / `COUNTRY_NAME_OVERRIDES`.
- Coordinates rounded; one Arabic name chosen per place.

Names are GeoNames data, shown as published. They are not edited by hand.
