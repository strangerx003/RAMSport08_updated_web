import { requirePageAdmin } from "@/server/page-guard";

export default async function TrackerLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageAdmin();
  return children;
}
