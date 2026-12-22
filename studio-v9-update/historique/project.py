"""
ISAQUITO SMART CHORDS
Outil local de vérification, lancement et archivage.

Python 3.10 ou supérieur recommandé.
Aucune dépendance externe.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

from functools import partial
from http.server import SimpleHTTPRequestHandler
from http.server import ThreadingHTTPServer
from pathlib import Path


PROJECT_NAME = "isaquito-smart-chords"

ROOT = Path(__file__).resolve().parent

REQUIRED_FILES = (
    "package.json",
    "dsp.mjs",
    "test.mjs",
    "index.html",
    "project.py",
    "file-analysis.mjs",
    "file-worker.mjs",
    "file-player.mjs",
    "file-player.css",
    "test-file.mjs",
    "update_v02.py",
)


class ProjectError(Exception):
    """Erreur contrôlée de configuration du projet."""


def print_header() -> None:
    print()
    print("=" * 56)
    print("              ISAQUITO SMART CHORDS")
    print("=" * 56)
    print()


def verify_python() -> None:
    if sys.version_info < (3, 10):
        raise ProjectError(
            "Python 3.10 ou supérieur est requis."
        )


def verify_files() -> None:
    print("Vérification des fichiers :")
    print()

    errors = []

    for filename in REQUIRED_FILES:
        path = ROOT / filename

        if not path.is_file():
            errors.append(
                f"Fichier absent : {filename}"
            )

            print(f"  [ABSENT] {filename}")
            continue

        size = path.stat().st_size

        if size == 0:
            errors.append(
                f"Fichier vide : {filename}"
            )

            print(f"  [VIDE]   {filename}")
            continue

        try:
            path.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError:
            errors.append(
                f"Encodage UTF-8 invalide : {filename}"
            )

            print(f"  [UTF8]   {filename}")
            continue

        print(
            f"  [OK]     {filename:<18} {size:>10} octets"
        )

    print()

    if errors:
        raise ProjectError("\n".join(errors))


def verify_package_json() -> None:
    package_path = ROOT / "package.json"

    try:
        data = json.loads(
            package_path.read_text(
                encoding="utf-8-sig"
            )
        )
    except json.JSONDecodeError as error:
        raise ProjectError(
            f"package.json invalide : {error}"
        ) from error

    if not isinstance(data, dict):
        raise ProjectError(
            "package.json doit contenir un objet JSON."
        )

    if data.get("name") != PROJECT_NAME:
        raise ProjectError(
            "Nom de projet incorrect dans package.json."
        )

    if data.get("type") != "module":
        raise ProjectError(
            'package.json doit contenir "type": "module".'
        )

    scripts = data.get("scripts")

    if not isinstance(scripts, dict):
        raise ProjectError(
            "Les scripts npm sont absents."
        )

    for name in (
        "start",
        "test",
        "zip",
    ):
        if name not in scripts:
            raise ProjectError(
                f"Script npm manquant : {name}"
            )

    print("[OK] Configuration package.json")
    print(f"[OK] Version : {data.get('version', 'inconnue')}")


def verify_node_syntax(
    require_node: bool = False
) -> None:
    node_path = shutil.which("node")

    if node_path is None:
        if require_node:
            raise ProjectError(
                "Node.js est nécessaire pour cette vérification."
            )

        print(
            "[INFO] Node.js absent : "
            "vérification JavaScript non exécutée."
        )

        return

    version = subprocess.run(
        [node_path, "--version"],
        capture_output=True,
        text=True,
        check=False,
    )

    if version.returncode != 0:
        raise ProjectError(
            "Impossible d'exécuter Node.js."
        )

    print(
        f"[OK] Node.js : {version.stdout.strip()}"
    )

    match = re.match(
        r"v?(\d+)",
        version.stdout.strip(),
    )

    if not match or int(match.group(1)) < 20:
        raise ProjectError(
            "Node.js 20 ou supérieur est recommandé "
            "et requis par cette configuration."
        )

    for filename in (
        "dsp.mjs",
        "test.mjs",
        "file-analysis.mjs",
        "file-worker.mjs",
        "file-player.mjs",
        "test-file.mjs",
    ):
        path = ROOT / filename

        result = subprocess.run(
            [
                node_path,
                "--check",
                str(path),
            ],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )

        if result.returncode != 0:
            raise ProjectError(
                f"Erreur de syntaxe dans {filename}\n"
                f"{result.stderr.strip()}"
            )

        print(
            f"[OK] Syntaxe JavaScript : {filename}"
        )

    html = (ROOT / "index.html").read_text(
        encoding="utf-8-sig"
    )

    scripts = re.findall(
        r'<script\s+type=["\']module["\']\s*>(.*?)</script>',
        html,
        flags=re.IGNORECASE | re.DOTALL,
    )

    if not scripts:
        raise ProjectError(
            "Aucun module JavaScript intégré "
            "dans index.html."
        )

    for index, source in enumerate(scripts, start=1):
        result = subprocess.run(
            [
                node_path,
                "--input-type=module",
                "--check",
            ],
            input=source,
            cwd=ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=False,
        )

        if result.returncode != 0:
            raise ProjectError(
                "Erreur de syntaxe JavaScript "
                f"dans index.html, module {index}\n"
                f"{result.stderr.strip()}"
            )

        print(
            "[OK] Syntaxe JavaScript intégrée "
            f"dans index.html, module {index}"
        )


def verify_project(
    require_node: bool = False
) -> None:
    verify_python()
    verify_files()
    verify_package_json()
    verify_node_syntax(require_node=require_node)

    print()
    print("Vérification structurelle terminée.")
    print(
        "Cette vérification ne remplace pas "
        "les tests de reconnaissance audio."
    )
    print()


class IsaquitoHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
    }

    def end_headers(self) -> None:
        self.send_header(
            "Cache-Control",
            "no-store",
        )

        self.send_header(
            "X-Content-Type-Options",
            "nosniff",
        )

        self.send_header(
            "Permissions-Policy",
            "microphone=(self)",
        )

        super().end_headers()


class IsaquitoServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve(port: int) -> None:
    verify_python()
    verify_files()
    verify_package_json()

    if port < 1 or port > 65535:
        raise ProjectError(
            "Le port doit être compris entre 1 et 65535."
        )

    host = "127.0.0.1"

    handler = partial(
        IsaquitoHandler,
        directory=str(ROOT),
    )

    try:
        server = IsaquitoServer(
            (host, port),
            handler,
        )
    except OSError as error:
        raise ProjectError(
            f"Impossible de démarrer le serveur "
            f"sur le port {port}.\n"
            f"{error}"
        ) from error

    print()
    print("Serveur local démarré.")
    print()
    print(f"  http://localhost:{port}")
    print(f"  http://127.0.0.1:{port}")
    print()
    print("Le serveur est limité à cet ordinateur.")
    print("Arrêt du serveur : CTRL+C")
    print()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
        print("Arrêt demandé.")
    finally:
        server.server_close()

    print("Serveur arrêté.")


def calculate_sha256(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file:
        while True:
            block = file.read(1024 * 1024)

            if not block:
                break

            digest.update(block)

    return digest.hexdigest()


def create_zip() -> None:
    verify_project()

    destination = ROOT.parent / f"{PROJECT_NAME}.zip"

    print("Création de l'archive :")
    print()

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            prefix=f"{PROJECT_NAME}-",
            suffix=".zip",
            dir=ROOT.parent,
            delete=False,
        ) as temporary:
            temporary_path = Path(
                temporary.name
            )

        with zipfile.ZipFile(
            temporary_path,
            mode="w",
            compression=zipfile.ZIP_DEFLATED,
            compresslevel=9,
        ) as archive:
            for filename in REQUIRED_FILES:
                path = ROOT / filename

                archive_name = (
                    f"{PROJECT_NAME}/{filename}"
                )

                archive.write(
                    path,
                    arcname=archive_name,
                )

                print(
                    f"  [AJOUT] {archive_name}"
                )

        expected_names = {
            f"{PROJECT_NAME}/{filename}"
            for filename in REQUIRED_FILES
        }

        with zipfile.ZipFile(
            temporary_path,
            mode="r",
        ) as archive:
            corrupted = archive.testzip()

            if corrupted is not None:
                raise ProjectError(
                    "Archive corrompue : "
                    f"{corrupted}"
                )

            actual_names = set(
                archive.namelist()
            )

            if actual_names != expected_names:
                raise ProjectError(
                    "Le contenu de l'archive est incorrect."
                )

            for filename in REQUIRED_FILES:
                archive_name = (
                    f"{PROJECT_NAME}/{filename}"
                )

                original = (
                    ROOT / filename
                ).read_bytes()

                archived = archive.read(
                    archive_name
                )

                if original != archived:
                    raise ProjectError(
                        "Différence entre le fichier original "
                        f"et son archive : {filename}"
                    )

        os.replace(
            temporary_path,
            destination,
        )

        temporary_path = None

    finally:
        if (
            temporary_path is not None
            and temporary_path.exists()
        ):
            temporary_path.unlink()

    checksum = calculate_sha256(destination)

    print()
    print("[OK] Archive créée.")
    print("[OK] Intégrité ZIP vérifiée.")
    print("[OK] Les fichiers de livraison sont identiques aux originaux.")
    print()
    print(f"Fichier : {destination}")
    print(f"Taille  : {destination.stat().st_size} octets")
    print(f"SHA-256 : {checksum}")
    print()
    print(
        "La création du ZIP ne certifie pas "
        "la réussite des tests DSP."
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "ISAQUITO SMART CHORDS : "
            "vérification, serveur et ZIP."
        )
    )

    commands = parser.add_subparsers(
        dest="command",
        required=True,
    )

    check_parser = commands.add_parser(
        "check",
        help="Vérifier les fichiers et leur syntaxe.",
    )

    check_parser.add_argument(
        "--require-node",
        action="store_true",
        help="Échouer si Node.js n'est pas installé.",
    )

    serve_parser = commands.add_parser(
        "serve",
        help="Démarrer le serveur local.",
    )

    serve_parser.add_argument(
        "--port",
        type=int,
        default=8080,
        help="Port HTTP local, 8080 par défaut.",
    )

    commands.add_parser(
        "zip",
        help="Créer isaquito-smart-chords.zip.",
    )

    return parser


def main() -> int:
    parser = build_parser()
    arguments = parser.parse_args()

    print_header()

    try:
        if arguments.command == "check":
            verify_project(
                require_node=arguments.require_node
            )

        elif arguments.command == "serve":
            serve(arguments.port)

        elif arguments.command == "zip":
            create_zip()

        else:
            parser.error(
                "Commande inconnue."
            )

        return 0

    except (
        ProjectError,
        OSError,
        zipfile.BadZipFile,
    ) as error:
        print()
        print("[ERREUR]")
        print(error)
        print()

        return 1


if __name__ == "__main__":
    raise SystemExit(main())
