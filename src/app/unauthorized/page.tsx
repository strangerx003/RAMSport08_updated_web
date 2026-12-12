import Link from "next/link";

export const metadata = { title: "Access not approved · RAMSport" };

export default async function UnauthorizedPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <main className="unauthorized-page"><section className="unauthorized-card"><p className="eyebrow">ACCESS NOT APPROVED</p><h1>This Google account is not connected to RAMSport.</h1><p>The selected account is not currently approved for RAMSport. No RAMSport session was created and no project folder was accessed.</p>{email && <p>Selected account: <strong>{email}</strong></p>}<p>Contact the RAMSport administrator at <a href="mailto:rams.port905@gmail.com">rams.port905@gmail.com</a>.</p><Link className="primary-button" href="/login">Choose another account</Link></section></main>;
}
