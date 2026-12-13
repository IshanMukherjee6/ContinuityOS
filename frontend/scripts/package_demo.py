"""Run after npm run build:demo to package the static site for Amplify."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    frontend = Path(__file__).resolve().parents[1]
    site = frontend / "dist-demo"
    output = frontend.parent / "ContinuityOS-Demo-Fixed.zip"
    if not (site / "index.html").is_file() or not (site / "assets").is_dir():
        raise SystemExit("Missing demo build. Run npm --prefix frontend run build:demo first.")

    with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
        for path in sorted(site.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(site).as_posix())

    # Windows ZIP readers can silently normalize backslashes in .filename.
    with ZipFile(output) as archive:
        names = [entry.orig_filename for entry in archive.infolist()]
        if "index.html" not in names or any("\\" in name for name in names):
            raise SystemExit("Invalid static site paths in ZIP.")
    print(output)


if __name__ == "__main__":
    main()
