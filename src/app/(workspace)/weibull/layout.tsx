import { requirePageModule } from "@/server/page-guard";

export default async function weibullLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("weibull");
  return children;
}
