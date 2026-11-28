"""Build the bundled row-run atlas from Natural Earth land and the Cliopatria ZIP.

Usage: python tools/prepare-geography.py LAND.geojson cliopatria.geojson.zip RIVERS.geojson
The build-time rasterizer uses Pillow. The game never contacts either source.
"""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw

WIDTH, HEIGHT = 176, 104
VIEWS = {
    "global": (-180, -58, 180, 83),
    "asia": (22, -13, 157, 73),
    "europe": (-26, 33, 44, 72),
    "china": (76, 16, 136, 54),
    "changping": (98, 25, 125, 43),
    "sanguo": (96, 18, 127, 43),
}
POLITIES = {
    "changping": (-260, ["Zhao", "Qin", "Wei", "Han", "Qi", "Chu", "Yan"]),
    "sanguo": (250, ["Shu Han", "Cao Wei", "Eastern Wu"]),
}


def paint(image, geometry, view, fill):
    west, south, east, north = view
    polygons = geometry["coordinates"]
    if geometry["type"] == "Polygon":
        polygons = [polygons]
    for rings in polygons:
        for i, ring in enumerate(rings):
            points = [((lon - west) / (east - west) * WIDTH * 3,
                       (north - lat) / (north - south) * HEIGHT * 3)
                      for lon, lat, *_ in ring]
            ImageDraw.Draw(image).polygon(points, fill=fill if i == 0 else 0)


def encode(image):
    rows = []
    for y in range(HEIGHT):
        previous = 0
        changes = []
        for x in range(WIDTH):
            value = image.getpixel((x * 3 + 1, y * 3 + 1))
            if value != previous:
                changes.extend([x, value])
            previous = value
        rows.append(changes)
    return rows


def main():
    land = json.loads(Path(sys.argv[1]).read_bytes())["features"]
    rivers = json.loads(Path(sys.argv[3]).read_bytes())["features"]
    historic = {key: {} for key in POLITIES}
    with ZipFile(sys.argv[2]) as archive, archive.open("cliopatria.geojson") as file:
        for row in file:
            if not row.startswith(b'{ "type": "Feature"'):
                continue
            feature = json.loads(row.strip().rstrip(b","))
            fields = feature["properties"]
            for key, (year, names) in POLITIES.items():
                if (fields["Name"] in names and fields["FromYear"] <= year <= fields["ToYear"]):
                    historic[key][fields["Name"]] = feature["geometry"]
    result = {}
    for key, view in VIEWS.items():
        terrain = Image.new("L", (3 * WIDTH, 3 * HEIGHT))
        for feature in land:
            paint(terrain, feature["geometry"], view, 1)
        image = terrain
        if key in POLITIES:
            image = Image.new("L", terrain.size)
            # Keep independent masks: overlaps are apportioned to the nearest polity core.
            names = POLITIES[key][1]
            capitals = ([(114.49,36.60),(108.71,34.35),(114.34,34.80),(113.74,34.40),
                         (118.30,36.82),(114.89,33.73),(116.35,39.90)] if key == "changping"
                        else [(104.06,30.67),(112.45,34.62),(118.79,32.06)])
            layers = []
            for name in names:
                layer = Image.new("L", terrain.size)
                paint(layer, historic[key][name], view, 1)
                layers.append(layer)
            west, south, east, north = view
            for y in range(HEIGHT):
                for x in range(WIDTH):
                    pixel = (3*x+1, 3*y+1)
                    if not terrain.getpixel(pixel):
                        continue
                    candidates = [i for i, layer in enumerate(layers) if layer.getpixel(pixel)]
                    lon = west + (x+.5)/WIDTH*(east-west)
                    lat = north - (y+.5)/HEIGHT*(north-south)
                    if candidates:
                        owner = min(candidates, key=lambda i: ((lon-capitals[i][0])*.8)**2+(lat-capitals[i][1])**2)
                        image.putpixel(pixel, owner+1)
            if key == "changping":
                # Approximate playable cores in the dated campaign, never an exact border reconstruction.
                cores = [(1,[(110.7,40.8),(112.6,41.1),(114.7,40.2),(115.1,39.3),(114.8,38.0),
                              (115.4,37.1),(114.9,36.3),(113.5,36.0),(112.9,35.6),(112.4,36.1),
                              (112.0,37.2),(111.3,38.4),(111.4,39.6)]),
                         (4,[(112.8,34.7),(113.5,34.8),(114.1,34.5),(114.0,33.8),
                              (113.0,33.65),(112.5,34.15)])]
                for owner, ring in cores:
                    patch = Image.new("L", terrain.size)
                    paint(patch, {"type":"Polygon","coordinates":[ring]}, view, 1)
                    for y in range(HEIGHT):
                        for x in range(WIDTH):
                            pixel = (3*x+1, 3*y+1)
                            if terrain.getpixel(pixel) and patch.getpixel(pixel):
                                image.putpixel(pixel, owner)
        coast = []
        for y in range(1, HEIGHT - 1):
            for x in range(1, WIDTH - 1):
                # Coastline mismatch between the two source atlases is about one strategy-map pixel.
                window = [terrain.getpixel((x * 3 + 1 + dx, y * 3 + 1 + dy))
                          for dx, dy in ((0, 0), (3, 0), (-3, 0), (0, 3), (0, -3))]
                if 0 < sum(window) < len(window):
                    coast.append(y * WIDTH + x)
        river_paths = []
        west, south, east, north = view
        for feature in rivers:
            geo = feature["geometry"]
            lines = geo["coordinates"] if geo["type"] == "MultiLineString" else [geo["coordinates"]]
            for line in lines:
                # Keep one vertex beyond each window crossing. The runtime clips courses
                # to the actual playable land, including the scenario's period boundaries.
                path = []
                for lon, lat, *_ in line:
                    point = [round((lon - west) / (east - west), 4),
                             round((north - lat) / (north - south), 4)]
                    if -.04 <= point[0] <= 1.04 and -.04 <= point[1] <= 1.04:
                        path.append(point)
                    elif path:
                        if len(path) >= 2:
                            river_paths.append(path)
                        path = []
                if len(path) >= 2:
                    river_paths.append(path)
        result[key] = {"bounds": view, "rows": encode(image), "coast": coast, "rivers": river_paths}
        if key in POLITIES:
            result[key]["land"] = encode(terrain)
    target = Path(__file__).resolve().parents[1] / "src" / "geography.ts"
    target.write_text("// Generated by tools/prepare-geography.py. See MAP-SOURCES.md.\n"
                      "export const atlas: Record<string, {bounds:number[]; rows:number[][];"
                      "land?:number[][]; coast:number[]; rivers:[number,number][][]}> = "
                      + json.dumps(result, separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
