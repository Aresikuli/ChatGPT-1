"use strict";
(() => {
  const form = $("#submission");
  const student = $("#student");
  const schoolClass = $("#schoolClass");
  const recipient = $("#recipient").textContent.trim();
  const status = $("#deliveryStatus");
  const preview = $("#mailText");
  const campaign = "[URLO-2026-27]";
  // Set only after the school approves the competition notice and opens submissions.
  const noticeURL = "";
  if (!noticeURL.startsWith("https://")) return;
  $("#pendingNotice").hidden = true;
  $("#schoolNotice a").href = noticeURL;
  $("#schoolNotice").hidden = form.hidden = false;
  let suggestedName = "";

  function message() {
    const title = $("#titleText").value.trim();
    const name = student.value.trim();
    const group = schoolClass.value.trim().toUpperCase();
    const subject = campaign + " Candidatura";
    const body = [
      "Nome: " + name,
      "Classe: " + group,
      "Titolo: " + title,
      "Firma: " + $("#author").value.trim(),
      "Edizione: " + $('#editions [aria-pressed="true"]').textContent.trim(),
      "Carattere: " + $("#typeface").value,
      "Allineamento: " + $("#alignment").value,
      "Crediti: " + ($("#credits").checked ? "Si" : "No"),
      "Modello: urlo-1",
      "",
      "Testo:",
      $("#poem").value.trim(),
      "",
      "--- Fine poesia ---",
    ].join("\n");
    return { subject, body };
  }

  function update() {
    if (student.value === suggestedName) {
      suggestedName = $("#author").value.trim();
      student.value = suggestedName;
    }
    const { subject, body } = message();
    preview.value = "A: " + recipient + "\nOggetto: " + subject + "\n\n" + body;
    status.textContent = "";
  }
  $(".studio").addEventListener("input", update);
  $(".studio").addEventListener("click", event => {
    if (event.target.closest("[data-art], #surprise")) update();
  });
  $("#delivery").addEventListener("toggle", update);
  update();

  function base64(text) {
    return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
  }
  function wrap(data) {
    return data.match(/.{1,76}/g).join("\r\n");
  }
  function downloadDraft(subject, body) {
    const data = [
      "X-Unsent: 1",
      "To: " + recipient,
      "Subject: " + subject,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      wrap(base64(body.replaceAll("\n", "\r\n"))),
      "",
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], { type: "message/rfc822" }));
    link.download = "poesia.eml";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if ($("#save").disabled) {
      status.textContent = $("#status").textContent || "Controlla i versi prima dell’invio.";
      return;
    }
    const { subject, body } = message();
    if (event.submitter === $("#webmail")) {
      update();
      try {
        await navigator.clipboard.writeText(preview.value);
        status.textContent = "Modello copiato. Incollalo nella webmail e verifica destinatario e oggetto.";
      } catch {
        preview.select();
        status.textContent = "Copia il testo selezionato e incollalo nella webmail.";
      }
      return;
    }
    try {
      downloadDraft(subject, body);
      status.textContent = "Apri poesia.eml e premi Invia per completare la consegna.";
    } catch {
      status.textContent = "Impossibile creare la bozza. Usa la procedura per la webmail.";
    }
  };
})();
