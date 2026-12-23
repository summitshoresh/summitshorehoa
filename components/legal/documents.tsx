import { TERMS_DATE } from "@/lib/legal";

/*
 * These describe how the portal works today. If a feature or provider changes, update
 * the text and TERMS_VERSION in lib/legal.ts together.
 */
function Legal({ sections }: { sections: { title: string; text: string[]; list?: string[] }[] }) {
  return (
    <div className="space-y-6 leading-relaxed">
      <p className="text-sm text-muted-foreground">Effective {TERMS_DATE}</p>
      {sections.map(({ title, text, list }) => (
        <section key={title} className="space-y-2">
          <h3 className="font-heading text-lg font-semibold">{title}</h3>
          {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          {list && <ul className="list-disc space-y-1 pl-5">{list.map((item) => <li key={item}>{item}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

export const UserAgreement = () => (
  <Legal sections={[
    { title: "About this agreement", text: ["This agreement covers your use of the Summit Shores HOA portal, a private website for homeowners and board members. By creating an account you agree to it. It does not replace or change the association's governing documents."] },
    { title: "Your account", text: ["Access is by invitation only, and your account is for you alone."], list: [
      "Keep your password private and do not share your account.",
      "Do not pass on your invitation link.",
      "Tell an administrator if you think someone else has used your account.",
    ] },
    { title: "Using the portal respectfully", text: ["Please treat other members as neighbors. You agree not to:"], list: [
      "harass, threaten, impersonate or discriminate against anyone;",
      "send advertising, spam or bulk messages;",
      "share files that are illegal, harmful or that you have no right to share;",
      "try to reach information, accounts or features you have not been given access to.",
    ] },
    { title: "Private community information", text: ["Announcements, documents, events and messages in the portal are meant for members. Do not publish them or share them outside the community unless you have permission."] },
    { title: "What you send", text: ["You are responsible for the messages and files you send. They stay yours. You allow the portal to store them and show them to the people you send them to, so that it can work."] },
    { title: "Reported messages", text: ["Anyone in a conversation can report a message. Administrators can then read the reported message and may remove it."] },
    { title: "Losing access", text: ["Administrators can deactivate an account, for example when someone leaves the community or breaks this agreement. Records may be kept after an account is deactivated."] },
    { title: "Emergencies and availability", text: ["The portal is not an emergency service. In an emergency, contact your local emergency services first. The portal may sometimes be unavailable, and notifications may be delayed."] },
    { title: "Changes and questions", text: ["This agreement may be updated, and the date at the top shows the current version. Questions can be sent to a board member through the portal."] },
  ]} />
);

export const PrivacyPolicy = () => (
  <Legal sections={[
    { title: "What is collected", text: ["The portal stores what it needs to run:"], list: [
      "your name, email address, role and unit, and a profile photo if you add one;",
      "messages, drafts and files you create, and requests you submit;",
      "your notifications and what you have read;",
      "a record of administrative actions and of emails the portal sent you;",
      "sign-in information, such as when you last signed in, and the date you accepted these terms.",
    ] },
    { title: "How it is used", text: ["Your information is used to run the portal, let members and the board communicate, keep accounts secure and send you emails about your account. The portal does not show advertising and does not sell your information."] },
    { title: "Who can see it", text: ["Access depends on a person's role:"], list: [
      "All members can see your name, role and profile photo.",
      "Administrators can see your email address, unit, account details and requests. Board members can see these for homeowners whose requests are assigned to them.",
      "Private messages are visible in the portal only to the people in the conversation. If a message is reported, administrators can read that message.",
      "The people who maintain the portal's database can technically access stored information, including messages, when needed to keep it running or secure. Messages are not end-to-end encrypted.",
    ] },
    { title: "Services that process it", text: ["The portal relies on outside companies to operate. Supabase stores the database, accounts and files in the United States. Resend delivers the portal's emails. The company that hosts the website processes the visits to it."] },
    { title: "Cookies", text: ["The portal uses only the cookies needed to keep you signed in. It does not use advertising or analytics cookies."] },
    { title: "How it is protected", text: ["Connections to the online portal are encrypted, access rules are enforced in the database, and files are private. No system is perfectly secure, so avoid sending passwords, bank details or similar information in messages."] },
    { title: "How long it is kept", text: ["Information is kept while your account is active. After an account is deactivated, the association may keep records it needs. Moving a message to Trash hides it from you only and does not erase it."] },
    { title: "Your choices", text: ["You can change your name, photo and password on your profile. Ask an administrator to see, correct or delete other information about you. Some records may need to be kept."] },
    { title: "Changes and questions", text: ["This policy may be updated, and the date at the top shows the current version. Questions can be sent to a board member through the portal."] },
  ]} />
);
