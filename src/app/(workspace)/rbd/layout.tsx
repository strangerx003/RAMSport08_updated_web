import { requirePageModule } from "@/server/page-guard";

export default async function rbdLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("rbd");
  return children;
}
