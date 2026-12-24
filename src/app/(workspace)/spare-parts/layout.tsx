import { requirePageModule } from "@/server/page-guard";

export default async function sparepartsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("spare-parts");
  return children;
}
