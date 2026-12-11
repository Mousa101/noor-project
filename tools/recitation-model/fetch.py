"""Downloads the pinned sources of the recitation model (ADR-040) into an empty folder and checks every file's
SHA-256 against sources.json. Standard library only.

    python -I tools/recitation-model/fetch.py <empty-folder>
"""
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("usage: fetch.py <empty-folder>")
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        sys.exit(f"{out} is not empty: use a new, empty folder for every download")
    sources = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
    for item in sources["files"]:
        url = item["url"].format(**sources)
        target = out / item["name"]
        print(f"GET {url}")
        req = urllib.request.Request(url, headers={"User-Agent": "noor-tools"})
        with urllib.request.urlopen(req) as res, target.open("wb") as f:
            while chunk := res.read(1 << 20):
                f.write(chunk)
        actual = sha256(target)
        if actual != item["sha256"]:
            sys.exit(f"{item['name']}: SHA-256 {actual} does not match {item['sha256']}")
        print(f"  ok {item['name']} {target.stat().st_size} bytes")
    print("all sources verified")


if __name__ == "__main__":
    main()
