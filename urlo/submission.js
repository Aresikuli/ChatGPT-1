"use strict";
(() => {
  const form = $("#submission");
  const student = $("#student");
  const schoolClass = $("#schoolClass");
  const recipient = $("#recipient").textContent.trim();
  const status = $("#deliveryStatus");
  const preview = $("#mailText");
  const campaign = "[URLO-2026-27]";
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

  const attach = $("#attach");
  function syncAttachment() {
    $("#pngState").textContent = attach.checked ? "Attivo · inclusa nella bozza .eml" : "Disattivato · solo testo";
    $("#draft").textContent = attach.checked ? "Scarica bozza con PNG (.eml)" : "Scarica bozza solo testo";
    $("#manualPng").hidden = !attach.checked;
  }
  attach.onchange = syncAttachment;
  window.addEventListener("pageshow", syncAttachment);
  syncAttachment();
  $("#getPng").onclick = () => {
    $("#save").click();
    status.textContent = $("#status").textContent;
  };

  function base64(text) {
    return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
  }
  function wrap(data) {
    return data.match(/.{1,76}/g).join("\r\n");
  }
  function downloadDraft(subject, body) {
    const boundary = "=_urlo_cartolina";
    const parts = [
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      wrap(base64(body.replaceAll("\n", "\r\n"))),
    ];
    if (attach.checked) {
      const png = $("#card").toDataURL("image/png");
      if (!png.startsWith("data:image/png;base64,")) throw new Error("PNG non disponibile");
      parts.unshift('Content-Type: multipart/mixed; boundary="' + boundary + '"', "", "--" + boundary);
      parts.push("--" + boundary,
        'Content-Type: image/png; name="poesia.png"',
        'Content-Disposition: attachment; filename="poesia.png"',
        "Content-Transfer-Encoding: base64", "",
        wrap(png.split(",")[1]), "--" + boundary + "--");
    }
    const data = [
      "X-Unsent: 1",
      "To: " + recipient,
      "Subject: " + subject,
      "MIME-Version: 1.0",
      ...parts,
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
  form.onsubmit = (event) => {
    event.preventDefault();
    prepare(event.submitter || $("#draft"));
  };
  async function prepare(button) {
    if ($("#save").disabled) {
      status.textContent = $("#status").textContent || "Controlla i versi prima dell’invio.";
      return;
    }
    const { subject, body } = message();
    const reminder = attach.checked ? " Ricorda di allegare il PNG con la graffetta." : "";
    if (button === $("#nativeMail")) {
      location.href = "mailto:" + recipient + "?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(body.replaceAll("\n", "\r\n"));
      status.textContent = "Se la posta non si apre, usa le altre opzioni di invio." + reminder;
      return;
    }
    if (button === $("#composeGmail")) {
      const url = new URL("https://mail.google.com/mail/");
      url.search = new URLSearchParams({ view: "cm", fs: "1", to: recipient, su: subject, body });
      window.open(url.href, "_blank", "noopener,noreferrer");
      status.textContent = "Se Gmail non si apre, usa la bozza email o copia il modello." + reminder;
      return;
    }
    if (button === $("#webmail")) {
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
