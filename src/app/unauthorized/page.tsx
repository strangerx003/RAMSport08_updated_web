import Link from "next/link";

export const metadata = { title: "Access not approved · RAMSport" };

export default async function UnauthorizedPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <main className="unauthorized-page"><section className="unauthorized-card"><p className="eyebrow">ACCESS NOT APPROVED</p><h1>This account does not have active RAMSport access.</h1><p>Check that you signed in with the exact email address approved by your administrator and that its access period has not expired. No RAMSport session was created and no project folder was accessed.</p>{email && <p>Signed-in email: <strong>{email}</strong></p>}<p>If this email is listed as active in the subscriber directory, ask the administrator to check that both screens use the same RAMSport server and database.</p><p>Contact the RAMSport administrator at <a href="mailto:rams.port905@gmail.com">rams.port905@gmail.com</a>.</p><Link className="primary-button" href="/login">Choose another account</Link></section></main>;
}
