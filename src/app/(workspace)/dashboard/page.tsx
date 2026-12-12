import AppShell from "@/components/layout/AppShell";
import FileManager from "@/components/files/FileManager";
import DashboardStatus from "@/components/dashboard/DashboardStatus";

export default function Dashboard() {
  return <AppShell title="Files" hideHeader>
    <DashboardStatus/>
    <FileManager/>
  </AppShell>;
}
