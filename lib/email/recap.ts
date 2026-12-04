// The message a new employee receives once their account is approved.
export interface Recap {
  firstName: string;
  identifier: string;
  workEmail: string | null;
  jobTitle: string | null;
  startDate: string;
  software: string[];
  permissions: string[];
  equipment: string[];
  manager: string | null;
  link: string;
}

const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function accessRecap(r: Recap) {
  const date = r.startDate.split("-").reverse().join("/");
  const facts = [
    ["Votre identifiant de connexion", r.identifier],
    ["Adresse professionnelle", r.workEmail ?? "à venir"],
    ["Poste", r.jobTitle ?? "—"],
    ["Date d’arrivée", date],
    ["Manager", r.manager ?? "—"],
    ["Logiciels", r.software.join(", ") || "—"],
    ["Droits d’accès", r.permissions.join(", ") || "—"],
    ["Équipement", r.equipment.join(", ") || "—"],
  ];
  const steps = [
    "Choisissez votre mot de passe avec le lien ci-dessous (valable une durée limitée).",
    "Connectez-vous et vérifiez vos informations.",
    "Cochez chaque étape de votre arrivée dans votre espace.",
  ];
  const note = "Si le lien a expiré, demandez à un administrateur de le renvoyer. Personne ne vous demandera votre mot de passe.";
  return {
    subject: "Votre accès et vos prochaines étapes",
    text: [
      `Bonjour ${r.firstName},`,
      "",
      "Votre compte a été approuvé.",
      "",
      ...facts.map(([k, v]) => `${k} : ${v}`),
      "",
      "Prochaines étapes :",
      ...steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      `Choisir mon mot de passe : ${r.link}`,
      "",
      note,
    ].join("\n"),
    html: [
      `<p>Bonjour ${escapeHtml(r.firstName)},</p><p>Votre compte a été approuvé.</p>`,
      `<ul>${facts.map(([k, v]) => `<li><strong>${escapeHtml(k)} :</strong> ${escapeHtml(v)}</li>`).join("")}</ul>`,
      `<p>Prochaines étapes :</p><ol>${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`,
      `<p><a href="${escapeHtml(r.link)}">Choisir mon mot de passe</a></p><p>${escapeHtml(note)}</p>`,
    ].join(""),
  };
}
