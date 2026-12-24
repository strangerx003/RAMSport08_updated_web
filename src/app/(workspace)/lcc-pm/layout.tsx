import { requirePageModule } from "@/server/page-guard";

export default async function lccpmLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("lcc-pm");
  return children;
}
