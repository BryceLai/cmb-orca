"""Build the CMB Kimi ZIP from verified local vendor downloads."""

import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vendor_dir", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()
    script_dir = Path(__file__).resolve().parent
    output_dir = args.output_dir.resolve()
    if output_dir.is_relative_to(script_dir.parents[3]):
        parser.error("Write the vendor bundle outside the Git worktree.")

    manifest = json.loads((script_dir / "manifest.json").read_text(encoding="utf-8"))
    assets = [manifest["kimi"], manifest["gitForWindows"], manifest["kimiLicense"]]
    for asset in assets:
        path = args.vendor_dir / asset["file"]
        if not path.is_file() or sha256(path) != asset["sha256"]:
            parser.error(f"Missing or SHA-256 mismatch: {path}")

    name = f"cmb-kimi-code-{manifest['kimi']['version']}-{manifest['platform']}.zip"
    output_dir.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output_dir) as staging:
        archive = Path(staging) / name
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
            for filename in ["Install-Kimi.ps1", "manifest.json", "README.md"]:
                bundle.write(script_dir / filename, filename)
            for asset in assets:
                bundle.write(args.vendor_dir / asset["file"], asset["file"])
        digest = archive.with_suffix(".zip.sha256")
        digest.write_text(f"{sha256(archive)}  {name}\n", encoding="ascii")
        archive.replace(output_dir / name)
        digest.replace(output_dir / digest.name)

    print(output_dir / name)


if __name__ == "__main__":
    main()
