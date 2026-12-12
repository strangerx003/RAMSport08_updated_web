import Link from "next/link";

export const metadata = { title: "Terms of service · RAMSport" };

export default function TermsPage() {
  return (
    <main className="unauthorized-page">
      <section className="unauthorized-card" style={{ maxWidth: 720 }}>
        <p className="eyebrow">TERMS OF SERVICE</p>
        <h1>Terms for using RAMSport.</h1>
        <p>Access to RAMSport is granted to approved subscribers only. By signing in you agree to use the workspace lawfully and to keep your account credentials secure.</p>
        <p>RAMSport is provided for reliability engineering, maintenance and lifecycle analysis work. You are responsible for the accuracy of the data you enter and for keeping independent backups of important information.</p>
        <p>Cloud storage is provided through your own Google Drive or Microsoft OneDrive account. Your use of those services is also governed by their respective terms.</p>
        <p>RAMSport may suspend or withdraw access if these terms are breached. The service is provided on an "as is" basis without warranties, to the extent permitted by law.</p>
        <p>Questions about these terms can be sent to <a href="mailto:rams.port905@gmail.com">rams.port905@gmail.com</a>.</p>
        <Link className="primary-button" href="/">Back to RAMSport</Link>
      </section>
    </main>
  );
}
