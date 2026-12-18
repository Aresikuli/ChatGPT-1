"""Ricostruzione locale con lo stesso renderer e gli stessi font del laboratorio."""
import base64
from pathlib import Path


def render(row, executable=None):
    from playwright.sync_api import sync_playwright

    html = Path(__file__).resolve().parents[1] / "urlo" / "urlo-generazione.html"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=executable)
        try:
            page = browser.new_page(reduced_motion="reduce")
            page.route("**/*", lambda route: route.abort())
            page.set_content(html.read_text(encoding="utf8"))
            page.wait_for_function("document.fonts.status === 'loaded' && window.printArtReady")
            return base64.b64decode(page.evaluate("""row => {
              for (const [id, key] of Object.entries({
                titleText:'Titolo', poem:'Testo', author:'Firma', typeface:'Carattere', alignment:'Allineamento'
              })) document.getElementById(id).value = row[key];
              document.getElementById('credits').checked = row.Crediti === 'Si';
              Array.from(document.querySelectorAll('[data-art]')).find(b => b.textContent.trim() === row.Edizione).click();
              if (document.getElementById('save').disabled) throw Error("Testo non impaginabile");
              return document.getElementById('card').toDataURL().split(',')[1];
            }""", row))
        finally:
            browser.close()
