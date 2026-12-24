import { requirePageModule } from "@/server/page-guard";

export default async function ftaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("fta");
  return children;
}
