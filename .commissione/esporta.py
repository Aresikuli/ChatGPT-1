"""Esporta le candidature dalla casella della Commissione (Python 3.11+)."""
import argparse
import os
import secrets
import sqlite3
import tempfile
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from datetime import datetime
from email import policy
from email.parser import BytesParser
from getpass import getpass
import imaplib
import json
from pathlib import Path
import re
import ssl
import sys

ACCOUNT = "rmadelaide-docenti-commissionecultura@mail.scuole.vda.it"
TAG = "[URLO-2026-27]"


OPTIONS = {
    "Edizione": ("Avorio", "Notte", "Cremisi"),
    "Carattere": ("Corsivo", "Bodoni", "Manrope"),
    "Allineamento": ("center", "left", "right"),
    "Crediti": ("Si", "No"),
    "Modello": ("urlo-1",),
}


def parse_message(raw, uid):
    mail = BytesParser(policy=policy.default).parsebytes(raw)
    subject = str(mail.get("Subject", ""))
    if TAG not in subject.upper():
        return None
    part = mail.get_body(preferencelist=("plain",))
    body = part.get_content().replace("\r", "") if part else ""
    fields, marker, verses = body.partition("\nTesto:")
    text, end, _ = verses.rpartition("--- Fine poesia ---")
    row = {"ID": secrets.token_hex(8), "UID": uid, "Data": str(mail.get("Date", "")),
           "Mittente": str(mail.get("From", ""))}
    for key in ("Classe", "Nome", "Titolo", "Firma", *OPTIONS):
        field = re.search(r"^" + key + r":[ \t]*(.*)$", fields, re.M)
        row[key] = field[1].strip() if field else ""
    row["Testo"] = (text if end else verses if marker else body).strip()
    issues = [key for key in ("Nome", "Classe", "Testo") if not row[key]]
    if not marker or not end or subject.upper().startswith(("RE:", "FWD:", "R:", "I:")):
        issues.append("modello")
    row["Verifica"] = ", ".join(issues)
    row["Grafica"] = "completa" if all(row[k] in values for k, values in OPTIONS.items()) else "incompleta"
    return row


def checked(response):
    status, data = response
    if status != "OK":
        raise RuntimeError("Operazione IMAP rifiutata. Verifica cartella e autorizzazioni.")
    return data


def download(client, folder):
    if not folder:
        # Gmail's All Mail also includes archived entries.
        for line in checked(client.list()):
            if line and re.search(rb"\\All[ )]", line):
                folder = line.split(b' "/" ', 1)[-1].decode("ascii").strip('"')
                break
    folder = folder or "INBOX"
    print("Cartella selezionata:", folder)
    checked(client.select('"' + folder.replace('"', '\\"') + '"', readonly=True))
    ids = checked(client.uid("SEARCH", None, "SUBJECT", '"URLO-2026-27"'))[0].split()
    rows = []
    for uid in ids:
        data = checked(client.uid("FETCH", uid, "(BODY.PEEK[])"))
        raw = next((item[1] for item in data if isinstance(item, tuple)), None)
        if not raw:
            raise RuntimeError("Messaggio non disponibile, UID " + uid.decode())
        row = parse_message(raw, uid.decode())
        if row:
            rows.append(row)
    return rows


def cipher(password, salt):
    kdf = Scrypt(salt=salt, length=32, n=2**17, r=8, p=1)
    return AESGCM(kdf.derive(password.encode("utf8")))


def seal(payload, password, kind):
    salt, nonce = os.urandom(16), os.urandom(12)
    header = b"URLO1" + kind + salt + nonce
    return header + cipher(password, salt).encrypt(nonce, payload, header)


def unlock(data, password, kind):
    if len(data) < 50 or not data.startswith(b"URLO1" + kind):
        raise ValueError("Formato o tipo di archivio errato.")
    return cipher(password, data[6:22]).decrypt(data[22:34], data[34:], data[:34])


def encode(rows):
    return json.dumps(rows, ensure_ascii=False, indent=2).encode("utf8")


def archive(rows, master, review, parent):
    if master == review or min(len(master), len(review)) < 16:
        raise ValueError("Servono due password diverse di almeno 16 caratteri.")
    db = sqlite3.connect(":memory:")
    try:
        # Keep the table in memory until the entire snapshot has been encrypted.
        columns = list(rows[0])
        db.execute("CREATE TABLE poesie (" + ", ".join(f'"{c}" TEXT' for c in columns) + ", PRIMARY KEY(ID))")
        marks = ", ".join("?" for _ in columns)
        db.executemany(f"INSERT INTO poesie VALUES ({marks})", [tuple(row[c] for c in columns) for row in rows])
        db.commit()
        full = seal(db.serialize(), master, b"D")
    finally:
        db.close()
    selected = [{k: row[k] for k in ("ID", "Titolo", "Testo")} for row in rows if not row["Verifica"]]
    limited = seal(encode(selected), review, b"A")
    folder = parent / datetime.now().strftime("Poesie-%Y%m%d-%H%M%S-%f")
    with tempfile.TemporaryDirectory(dir=parent) as tmp:
        for name, data in [("archivio.sqlite.enc", full), ("analisi.json.enc", limited)]:
            (Path(tmp) / name).write_bytes(data)
        Path(tmp).rename(folder)
    print(f"{len(rows)} candidature, {len(selected)} per la revisione. Cartella {folder}")
    return folder


def read_rows(path, password):
    if path.name == "analisi.json.enc":
        return json.loads(unlock(path.read_bytes(), password, b"A"))
    db = sqlite3.connect(":memory:")
    try:
        db.deserialize(unlock(path.read_bytes(), password, b"D"))
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute("SELECT * FROM poesie ORDER BY Classe, Nome")]
    finally:
        db.close()


def new_secret(label):
    value = getpass(f"Nuova password per {label} (almeno 16 caratteri): ")
    if len(value) < 16 or value != getpass("Ripeti password: "):
        raise ValueError("Password troppo corta o conferma diversa.")
    return value


def review_text(rows):
    # Explicit, per-poem review prevents accidental release of an entire class.
    approved = []
    for row in rows:
        print(encode(row).decode())
        if input("Includere titolo e versi dopo verifica dei dati personali? [s/N] ").strip().lower() == "s":
            approved.append(row)
    if approved:
        save_local("analisi-", ".json", encode(approved))


def save_local(prefix, suffix, data):
    with tempfile.NamedTemporaryFile(dir=Path.home(), prefix=prefix, suffix=suffix, delete=False) as file:
        file.write(data)
    print("Copia in chiaro:", file.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cartella", help="Cartella IMAP, per esempio INBOX")
    parser.add_argument("--server", help="Server IMAP SSL confermato dalla scuola")
    parser.add_argument("--apri", type=Path, help="Percorso del file cifrato")
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--analisi", action="store_true", help="Rivedi e salva i testi approvati in JSON")
    actions.add_argument("--png", metavar="ID", help="Ricrea una cartolina dall’archivio completo")
    parser.add_argument("--eml", type=Path, help="Cartella locale con le candidature .eml")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        parser.error("Esegui lo script da un terminale interattivo.")
    if args.apri:
        rows = read_rows(args.apri, getpass("Password del file: "))
        if args.analisi:
            if args.apri.name != "analisi.json.enc":
                parser.error("Per l’analisi usa analisi.json.enc.")
            review_text(rows)
        elif args.png:
            from cartolina import render
            row = next((r for r in rows if r["ID"] == args.png), None)
            if not row or row.get("Grafica") != "completa":
                parser.error("Controlla ID e impostazioni grafiche nell’archivio completo.")
            save_local("cartolina-", ".png", render(row))
        else:
            print(encode(rows).decode())
        return
    if args.analisi or args.png or bool(args.eml) == bool(args.server):
        parser.error("Usa --apri per leggere, --eml oppure --server per importare.")
    if args.eml:
        rows = []
        for i, path in enumerate(sorted(args.eml.glob("*"))):
            if path.suffix.lower() == ".eml" and path.is_file() and not path.is_symlink():
                row = parse_message(path.read_bytes(), str(i))
                if row:
                    rows.append(row)
    else:
        print("Accesso a", ACCOUNT, "su", args.server)
        with imaplib.IMAP4_SSL(args.server, ssl_context=ssl.create_default_context(), timeout=45) as client:
            checked(client.login(ACCOUNT, getpass("Password per app della casella: ")))
            rows = download(client, args.cartella)
    if rows:
        archive(rows, new_secret("archivio"), new_secret("analisi"), Path.home())
    else:
        print("Nessuna candidatura con il codice", TAG)


if __name__ == "__main__":
    try:
        main()
    except InvalidTag:
        raise SystemExit("Password errata o file alterato.")
    except (OSError, imaplib.IMAP4.error, RuntimeError, ValueError, sqlite3.Error) as error:
        raise SystemExit(f"Operazione interrotta. {error}")
