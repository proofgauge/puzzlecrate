"""Read the walls and answer paths from the public Maze Adventure PDF."""

from collections import defaultdict
from itertools import pairwise
from math import isclose
from re import fullmatch

import pymupdf


def printed_boards(page):
    # Assign each vector stroke to the nearest heading in the row above it.
    labels = {}
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                match = fullmatch(r"Maze #(\d+)", span["text"])
                if match:
                    x0, y0, x1, _ = span["bbox"]
                    labels[y0, (x0 + x1) / 2] = int(match[1])
    groups = defaultdict(list)
    if labels:
        for stroke in page.get_drawings():
            if stroke["type"] != "s":
                continue
            rect = stroke["rect"]
            center = (rect.x0 + rect.x1) / 2
            candidates = [key for key in labels if key[0] < rect.y0]
            key = min(candidates, key=lambda cell: (-cell[0], abs(cell[1] - center)))
            groups[key].append(stroke["items"])
    for key in sorted(labels):
        yield labels[key], groups[key]


def measure(board):
    """Normalize both a full-page puzzle and a miniature key to cell units."""
    walls = [line[0] for line in board if len(line) == 1]
    assert walls and all(kind == "l" for kind, _, _ in walls)
    left = min(a.x for _, a, _ in walls)
    top = min(a.y for _, a, _ in walls)
    unit = min(abs(b.x - a.x) + abs(b.y - a.y) for _, a, b in walls)

    def coord(point, inset=0):
        x = (point.x - left) / unit - inset
        y = (point.y - top) / unit - inset
        assert isclose(x, round(x), abs_tol=0.02) and isclose(y, round(y), abs_tol=0.02)
        return round(x), round(y)

    edges = set()
    for _, a, b in walls:
        x, y = coord(a)
        u, v = coord(b)
        assert (x == u and y < v) or (y == v and x < u)
        edges.update(((c, y), (c + 1, y)) for c in range(x, u))
        edges.update(((x, r), (x, r + 1)) for r in range(y, v))
    paths = [line for line in board if len(line) > 1]
    if not paths:
        return edges, []
    (line,) = paths
    # Omit just the stubs at the entry and exit. Each remaining point
    # is the center of one cell along the printed solution.
    assert all(k == "l" for k, _, _ in line)
    return edges, [coord(b, 0.5) for _, _, b in line[:-1]]


def check_route(walls, route):
    width = max(p[0] for _, p in walls)
    height = max(p[1] for _, p in walls)
    assert route and len(set(route)) == len(route)
    assert all(0 <= x < width and 0 <= y < height for x, y in route)
    assert route[0][1] == 0 and route[-1][1] == height - 1
    for row, opening in [(0, route[0][0]), (height, route[-1][0])]:
        gaps = [x for x in range(width) if ((x, row), (x + 1, row)) not in walls]
        assert gaps == [opening]
    for (x, y), (u, v) in pairwise(route):
        assert abs(x - u) + abs(y - v) == 1
        if x != u:
            boundary = max(x, u)
            assert ((boundary, y), (boundary, y + 1)) not in walls
        else:
            boundary = max(y, v)
            assert ((x, boundary), (x + 1, boundary)) not in walls


def verify_mazes(path, count):
    puzzles, keys = {}, {}
    with pymupdf.open(path) as doc:
        for page in doc:
            records = keys if "Solutions\n" in page.get_text() else puzzles
            for number, board in printed_boards(page):
                assert number not in records, f"Duplicate Maze #{number} on page {page.number + 1}"
                records[number] = measure(board)
    assert list(puzzles) == list(keys) == list(range(1, count + 1))
    for number, (walls, route) in keys.items():
        assert puzzles[number] == (walls, []), f"Wrong grid for Maze #{number}"
        check_route(walls, route)
    print(count, "printed mazes match the numbered solution walls and paths")
