"""Rebuild the UnderCover database from data/: uv run -m backend.seed"""

from backend.db import build, db_path


def main() -> None:
    """Build a fresh database and say what it holds."""
    path = db_path()
    counts = build(path)
    summary = ", ".join(f"{count} {name}" for name, count in counts.items())
    print(f"Built {path.name}: {summary}")


if __name__ == "__main__":
    main()
