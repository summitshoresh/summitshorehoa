import { LEGAL_PATHS } from "@/lib/legal";
import { INVITATION_BANNER } from "./invitation-banner";

const BANNER_ID = "banner";
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

type Person = { fullName: string; link: string };

const MEMBER = {
  subject: "You're invited to the Summit Shores HOA portal",
  preview: "Create your password to join your neighbors and the board online.",
  headline: "Your place is ready.",
  intro: "You have been invited to the private Summit Shores HOA portal, where homeowners and the board stay in touch.",
  features: [
    { color: "#b0691c", title: "Announcements", text: "News and notices from your association." },
    { color: "#2f7d6d", title: "Community calendar", text: "Meetings, maintenance and events in one place." },
    { color: "#1b365d", title: "Private messages", text: "Write to neighbors and the board, and share files." },
  ],
  note: "",
};
/** For the association's president, who becomes an admin once they have joined. */
const PRESIDENT: typeof MEMBER = {
  subject: "Your President's invitation to the Summit Shores HOA portal",
  preview: "Create your password to lead Summit Shores online.",
  headline: "President of Summit Shores.",
  intro: "The Summit Shores HOA portal is ready for you. It is the private place where you, the board and homeowners stay in touch, and where you will help run the association online.",
  features: [
    { color: "#b0691c", title: "Speak to the community", text: "Write, review and publish announcements for homeowners." },
    { color: "#2f7d6d", title: "Set the calendar", text: "Schedule meetings, maintenance and community events." },
    { color: "#1b365d", title: "Look after members", text: "Invite homeowners and board members, and manage their accounts." },
  ],
  note: "Your administrator access will be turned on after you join.",
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";

const legalLinks = (link: string) =>
  [[LEGAL_PATHS.agreement, "User agreement"], [LEGAL_PATHS.privacy, "Privacy policy"]]
    .map(([path, label]) => `<a href="${escapeHtml(new URL(path, link).href)}" style="color:#566476;text-decoration:underline">${label}</a>`)
    .join(" &nbsp;&nbsp; ");

/** Built from tables and inline styles, which is what email apps, including Outlook, display reliably. */
export function invitationEmail({ fullName, email, link, president }: Person & { email: string; president?: boolean }) {
  const copy = president ? PRESIDENT : MEMBER;
  const [name, address, url] = [fullName, email, link].map(escapeHtml);
  return {
    subject: copy.subject,
    text: `Welcome, ${fullName}. ${copy.headline}

${copy.intro}

${copy.features.map((item) => `- ${item.title}: ${item.text}`).join("\n")}
${copy.note && `\n${copy.note}\n`}
You will sign in as: ${email}

Create your password:
${link}

This link is only for you. It works once and expires in 7 days.

This mailbox is not monitored, so please do not reply. If you were not expecting this invitation, you can ignore it.
User agreement: ${new URL(LEGAL_PATHS.agreement, link).href}
Privacy policy: ${new URL(LEGAL_PATHS.privacy, link).href}
`,
    html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Your invitation to the Summit Shores HOA portal</title>
<style>@media (max-width:480px){.pad{padding-left:24px!important;padding-right:24px!important}.title{font-size:29px!important}}</style></head>
<body style="margin:0;padding:0;background:#e9eef4">
<div style="display:none;max-height:0;overflow:hidden">${copy.preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef4"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:${SANS};color:#1b2a3d">
<tr><td align="center" bgcolor="#10233f" style="background:#10233f;padding:26px 24px 14px;font-family:${SERIF};font-size:21px;font-weight:bold;color:#ffffff">Summit Shores HOA</td></tr>
<tr><td bgcolor="#10233f" style="background:#10233f;font-size:0;line-height:0"><img src="cid:${BANNER_ID}" width="600" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td class="pad" style="padding:40px 48px 0">
<h1 class="title" style="margin:0;font-family:${SERIF};font-size:36px;line-height:1.2;color:#14294a">Welcome, ${name}.<br>${copy.headline}</h1>
<p style="margin:18px 0 0;font-size:17px;line-height:1.6;color:#3c4b5f">${copy.intro}</p>
</td></tr>
<tr><td class="pad" style="padding:28px 48px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${copy.features.map((item) => `
<tr><td width="4" bgcolor="${item.color}" style="width:4px;background:${item.color};border-radius:4px;font-size:0">&nbsp;</td><td style="padding:3px 0 3px 16px;font-size:15px;line-height:1.5;color:#566476"><strong style="font-size:16px;color:#1b2a3d">${item.title}</strong><br>${item.text}</td></tr>
<tr><td colspan="2" height="14" style="height:14px;font-size:0;line-height:0">&nbsp;</td></tr>`).join("")}
</table>${copy.note && `<p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:#3c4b5f">${copy.note}</p>`}</td></tr>
<tr><td class="pad" align="center" style="padding:22px 48px 0">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#1b365d" style="background:#1b365d;border-radius:8px"><a href="${url}" style="display:inline-block;padding:17px 40px;font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">Create your password</a></td></tr></table>
<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#566476">You will sign in as <strong style="color:#1b2a3d;word-break:break-all">${address}</strong></p>
</td></tr>
<tr><td class="pad" style="padding:32px 48px 40px">
<p style="margin:0;padding-top:24px;border-top:1px solid #dde3ea;font-size:14px;line-height:1.6;color:#566476">This link is only for you. It works once and expires in 7 days. If the button does not work, copy this address into your browser:<br><a href="${url}" style="color:#1b365d;word-break:break-all">${url}</a></p>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td align="center" style="padding:24px 24px 0;font-family:${SANS};font-size:13px;line-height:1.7;color:#566476">This mailbox is not monitored, so please do not reply.<br>If you were not expecting this invitation, you can ignore it.<br>${legalLinks(link)}</td></tr></table>
</td></tr></table></body></html>`,
    attachments: [{ filename: "summit-shores.png", content: INVITATION_BANNER, contentType: "image/png", contentId: BANNER_ID }],
  };
}

/** Uses the portal's navy, like the sign-in pages its link leads to. */
export function passwordResetEmail({ fullName, email, link }: Person & { email: string }) {
  const [name, address, url] = [fullName, email, link].map(escapeHtml);
  return {
    subject: "Reset your Summit Shores HOA password",
    text: `Hello ${fullName},

We received a request to reset the password for your Homeowner Portal account, ${email}.

Reset your password:
${link}

This link works once and expires in one hour.

If you did not ask for this, you can ignore this email and your password will stay the same.

This mailbox is not monitored, so please do not reply.
User agreement: ${new URL(LEGAL_PATHS.agreement, link).href}
Privacy policy: ${new URL(LEGAL_PATHS.privacy, link).href}
`,
    html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Reset your Summit Shores HOA password</title>
<style>@media (max-width:480px){.pad{padding-left:24px!important;padding-right:24px!important}.title{font-size:26px!important}}</style></head>
<body style="margin:0;padding:0;background:#e9eef4">
<div style="display:none;max-height:0;overflow:hidden">Choose a new password. This link expires in one hour.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef4"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:${SANS};color:#1b2a3d">
<tr><td align="center" bgcolor="#10233f" style="background:#10233f;padding:32px 24px;color:#ffffff"><span style="font-size:28px;line-height:1.3;font-weight:bold">Homeowner Portal</span><br><span style="font-size:16px;line-height:1.6">Summit Shores HOA</span></td></tr>
<tr><td class="pad" style="padding:40px 48px 0">
<h1 class="title" style="margin:0;font-size:30px;line-height:1.25;color:#1b2a3d">Reset your password</h1>
<p style="margin:20px 0 0;font-size:16px;line-height:1.6;color:#3c4b5f">Hello ${name},</p>
<p style="margin:12px 0 0;font-size:16px;line-height:1.6;color:#3c4b5f">We received a request to reset the password for your account, <strong style="color:#1b2a3d;word-break:break-word">${address}</strong>. Use the button below to choose a new one.</p>
</td></tr>
<tr><td class="pad" align="center" style="padding:30px 48px 0">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#1b365d" style="background:#1b365d;border-radius:8px"><a href="${url}" style="display:inline-block;padding:17px 40px;font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">Reset your password</a></td></tr></table>
<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#566476">This link works once and expires in one hour.</p>
</td></tr>
<tr><td class="pad" style="padding:32px 48px 40px">
<p style="margin:0;padding-top:24px;border-top:1px solid #dde3ea;font-size:14px;line-height:1.6;color:#566476"><strong style="color:#1b2a3d">Did not ask for this?</strong> You can ignore this email and your password will stay the same.</p>
<p style="margin:14px 0 0;font-size:14px;line-height:1.6;color:#566476">If the button does not work, copy this address into your browser:<br><a href="${url}" style="color:#1b365d;word-break:break-all">${url}</a></p>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td align="center" style="padding:24px 24px 0;font-family:${SANS};font-size:13px;line-height:1.7;color:#566476">This mailbox is not monitored, so please do not reply.<br>${legalLinks(link)}</td></tr></table>
</td></tr></table></body></html>`,
  };
}
