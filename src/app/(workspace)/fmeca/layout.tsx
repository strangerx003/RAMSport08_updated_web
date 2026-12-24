import { requirePageModule } from "@/server/page-guard";

export default async function fmecaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("fmeca");
  return children;
}
