import { requirePageModule } from "@/server/page-guard";

export default async function milstd217fLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageModule("mil-std-217f");
  return children;
}
