"""Esporta le candidature dalla casella della Commissione (Python 3.10+)."""
import argparse
import csv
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


def parse_message(raw, uid):
    mail = BytesParser(policy=policy.default).parsebytes(raw)
    subject = str(mail.get("Subject", ""))
    if TAG not in subject.upper():
        return None
    part = mail.get_body(preferencelist=("plain",))
    body = part.get_content().replace("\r", "") if part else ""
    fields, marker, verses = body.partition("\nTesto:")
    text = verses.rsplit("--- Fine poesia ---", 1)[0].strip() if marker else body.strip()
    row = {"UID": uid, "Data": str(mail.get("Date", "")), "Mittente": str(mail.get("From", ""))}
    for key in ("Classe", "Nome", "Titolo"):
        field = re.search(r"^" + key + r":[ \t]*(.*)$", fields, re.M)
        row[key] = field[1].strip() if field else ""
    row["Testo"] = text
    row["PNG"] = "Sì" if any(p.get_content_type() == "image/png" for p in mail.walk()) else "No"
    issues = [key for key in ("Nome", "Classe", "Titolo", "Testo") if not row[key]]
    if row["PNG"] == "No":
        issues.append("PNG")
    if not marker or "--- Fine poesia ---" not in verses:
        issues.append("modello")
    row["Da verificare"] = ", ".join(issues)
    row["Oggetto"] = subject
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


def safe_cell(value):
    # Avoid spreadsheet formulas in untrusted fields. JSON preserves the original.
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


def export(rows, parent):
    rows.sort(key=lambda row: (row["Classe"].casefold(), row["Nome"].casefold(), row["Titolo"].casefold()))
    destination = parent / datetime.now().strftime("Poesie-%Y%m%d-%H%M%S-%f")
    destination.mkdir(mode=0o700)
    (destination / "poesie.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf8")
    with (destination / "poesie.csv").open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.writer(out, delimiter=";")
        writer.writerow(rows[0].keys())
        writer.writerows([safe_cell(v) for v in row.values()] for row in rows)
    print(f"{len(rows)} candidature esportate in {destination}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cartella", help="Cartella IMAP, per esempio INBOX")
    parser.add_argument("--server", default="imap.gmail.com", help="Server IMAP SSL della scuola")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        raise SystemExit("Esegui lo script da un terminale interattivo.")
    print("Accesso a", ACCOUNT, "su", args.server)
    with imaplib.IMAP4_SSL(args.server, ssl_context=ssl.create_default_context(), timeout=45) as client:
        checked(client.login(ACCOUNT, getpass("Password per app della casella: ")))
        rows = download(client, args.cartella)
    if rows:
        export(rows, Path.home())
    else:
        print("Nessuna candidatura con il codice", TAG)


if __name__ == "__main__":
    try:
        main()
    except (OSError, imaplib.IMAP4.error, RuntimeError, ValueError) as error:
        raise SystemExit(f"Esportazione interrotta. {error}")
