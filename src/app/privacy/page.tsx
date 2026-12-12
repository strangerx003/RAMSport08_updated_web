import Link from "next/link";

export const metadata = { title: "Privacy policy · RAMSport" };

export default function PrivacyPage() {
  return (
    <main className="unauthorized-page">
      <section className="unauthorized-card" style={{ maxWidth: 720 }}>
        <p className="eyebrow">PRIVACY POLICY</p>
        <h1>How RAMSport handles your data.</h1>
        <p>RAMSport stores the account details, projects, documents and reliability engineering data you create in the workspace. Files you choose to keep in the cloud are stored in a <strong>RAMSport</strong> folder inside your own Google Drive or Microsoft OneDrive; RAMSport accesses only that folder.</p>
        <p>Contact form enquiries are sent to the RAMSport administrator by email so we can reply to you. We do not sell personal data or share it with third parties for advertising.</p>
        <p>Google and Microsoft sign-in tokens are encrypted at rest and used only to read and write your RAMSport folder. You can revoke access at any time from your Google or Microsoft account settings, or ask the administrator to remove your access.</p>
        <p>To request access to, correction of, or deletion of your data, email <a href="mailto:rams.port905@gmail.com">rams.port905@gmail.com</a>.</p>
        <Link className="primary-button" href="/">Back to RAMSport</Link>
      </section>
    </main>
  );
}
