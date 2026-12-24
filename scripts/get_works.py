"""Download six public domain works from The Met's Open Access collection and embed small copies.

The pictures are stored inside a script file so that the page can read their pixels when opened
straight from a folder, where browsers block that for ordinary image files.

Usage: pip install pillow, then python3 scripts/get_works.py
"""
import base64
import io
import json
import pathlib
import urllib.parse
import urllib.request

from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "works.js"
API = "https://collectionapi.metmuseum.org/public/collection/v1/objects/"
WORKS = {  # object number: the short title shown on the page
    436535: "Wheat Field with Cypresses",
    45434: "Under the Wave off Kanagawa",
    437881: "Young Woman with a Water Pitcher",
    436819: "Mäda Primavesi",
    436947: "Boating",
    37353: "Ichikawa Ebizō IV as Takemura Sadanojō",
}


def fetch(url):
    request = urllib.request.Request(urllib.parse.quote(url, safe=":/?=&%"), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def trim(picture):
    """Cut off the black backdrop that some museum photographs include, so it is not mistaken for paint."""
    gray = picture.convert("L")
    width, height = gray.size
    dark = lambda box: sum(gray.crop(box).histogram()[:24]) >= 0.8 * (box[2] - box[0]) * (box[3] - box[1])  # noqa: E731
    left = next((x for x in range(width // 5) if not dark((x, 0, x + 1, height))), 0)
    right = next((x for x in range(width, width - width // 5, -1) if not dark((x - 1, 0, x, height))), width)
    top = next((y for y in range(height // 5) if not dark((0, y, width, y + 1))), 0)
    bottom = next((y for y in range(height, height - height // 5, -1) if not dark((0, y - 1, width, y))), height)
    if (left, top, right, bottom) == (0, 0, width, height):
        return picture
    inset = 5  # past the uneven canvas edge
    return picture.crop((left + inset, top + inset, right - inset, bottom - inset))


works = []
for number, title in WORKS.items():
    record = json.loads(fetch(f"{API}{number}"))
    if not record["isPublicDomain"]:
        raise SystemExit(f"{title} is not marked public domain")
    picture = Image.open(io.BytesIO(fetch(record["primaryImageSmall"]))).convert("RGB")
    picture = trim(picture)
    picture.thumbnail((760, 760))
    data = io.BytesIO()
    picture.save(data, "JPEG", quality=82, optimize=True)
    works.append({"title": title, "artist": record["artistDisplayName"], "date": record["objectDate"].replace("\u2013", " to "),
                  "medium": record["medium"], "link": record["objectURL"],
                  "src": "data:image/jpeg;base64," + base64.b64encode(data.getvalue()).decode()})
    print(title, "|", record["artistDisplayName"], "|", record["objectDate"], "|", record["creditLine"], "|", picture.size, len(data.getvalue()) // 1024, "KB")
HEAD = "/* Written by scripts/get_works.py. Public domain images from The Met's Open Access collection. */\n"
# The first painting loads with the page. The rest go in a second file, so they never hold it up.
more = [work.pop("src") for work in works[1:]]
OUT.write_text(HEAD + "window.WORKS = " + json.dumps(works, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
OUT.with_name("more.js").write_text(HEAD + "window.MORE = " + json.dumps(more, indent=1) + ";\n", encoding="utf-8")
