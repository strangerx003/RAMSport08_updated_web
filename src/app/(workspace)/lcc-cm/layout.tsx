import { requirePageModule } from "@/server/page-guard";

export default async function lcccmLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("lcc-cm");
  return children;
}
