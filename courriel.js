// Envoi des courriels par Gmail (mot de passe d'application, voir README)
const nodemailer = require("nodemailer");
const { PLATS } = require("./public/js/catalogue");

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
const COURRIEL_RESTAURANT = process.env.COURRIEL_RESTAURANT || GMAIL_USER;

const transport =
  GMAIL_USER && GMAIL_APP_PASSWORD
    ? nodemailer.createTransport({
        service: "gmail",
        auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      })
    : null;

if (!transport) console.warn("Courriels désactivés : GMAIL_USER ou GMAIL_APP_PASSWORD manquant");

const prix = (montant) => new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(montant);
const echapper = (texte) =>
  String(texte).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// renvoie true si le courriel est parti, false sinon (sans lancer d'erreur)
async function envoyer(options) {
  if (!transport) return false;
  try {
    await transport.sendMail({ from: `"QuébeChine" <${GMAIL_USER}>`, ...options });
    return true;
  } catch (err) {
    console.error(`Échec de l'envoi du courriel « ${options.subject} » :`, err.message);
    return false;
  }
}

function resumeCommande(commande) {
  const lignes = commande.lignes.map(({ id, qte }) => {
    const plat = PLATS.find((p) => p.id === id);
    return `${qte} × ${plat.nom} — ${prix(plat.prix * qte)}`;
  });
  const taxes = commande.taxes.map((t) => `${t.nom} : ${prix(t.montant)}`);
  return [...lignes, "", `Sous-total : ${prix(commande.sousTotal)}`, ...taxes, `Total : ${prix(commande.total)}`].join("\n");
}

function detailsClient({ nom, courriel, telephone, date, invites, mode, notes }) {
  return [
    `Nom : ${nom}`,
    `Courriel : ${courriel}`,
    `Téléphone : ${telephone}`,
    `Date de l'événement : ${date}`,
    `Invités : ${invites || "non précisé"}`,
    `Réception : ${mode}`,
    `Précisions : ${notes || "aucune"}`,
  ].join("\n");
}

// texte brut + la même chose en HTML échappé, pour que les clients courriel l'affichent bien
const enHTML = (texte) => `<pre style="font-family:inherit;white-space:pre-wrap">${echapper(texte)}</pre>`;

// au restaurant : c'est cet envoi qui compte
function courrielCommande(commande) {
  const { client } = commande;
  const contenu = `Nouvelle commande ${commande.numero}\n\n${detailsClient(client)}\n\n${resumeCommande(commande)}`;
  return envoyer({
    to: COURRIEL_RESTAURANT,
    replyTo: client.courriel,
    subject: `Nouvelle commande ${commande.numero} : ${prix(commande.total)}`,
    text: contenu,
    html: enHTML(contenu),
  });
}

// au client, une fois la commande reçue
function courrielConfirmation(commande) {
  const { client } = commande;
  const contenu =
    `Bonjour ${client.nom},\n\nMerci pour votre commande ${commande.numero}. ` +
    `Nous vous contacterons sous peu pour confirmer les détails.\n\n` +
    `${resumeCommande(commande)}\n\nDate de l'événement : ${client.date} (${client.mode})\n\n` +
    `QuébeChine · 514 885-9312`;
  return envoyer({
    to: client.courriel,
    replyTo: COURRIEL_RESTAURANT,
    subject: `Votre commande QuébeChine ${commande.numero}`,
    text: contenu,
    html: enHTML(contenu),
  });
}

function courrielContact(demande) {
  const texte = [
    `Nom : ${demande.nom}`,
    `Courriel : ${demande.courriel}`,
    `Date de l'événement : ${demande.date || "non précisée"}`,
    `Invités : ${demande.invites || "non précisé"}`,
    "",
    demande.message,
  ].join("\n");
  return envoyer({
    to: COURRIEL_RESTAURANT,
    replyTo: demande.courriel,
    subject: `Demande de contact de ${demande.nom}`,
    text: texte,
    html: enHTML(texte),
  });
}

module.exports = { courrielCommande, courrielConfirmation, courrielContact };
