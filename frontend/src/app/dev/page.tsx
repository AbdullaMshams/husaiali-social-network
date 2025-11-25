"use client";

import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import AppSidebar from "@/components/AppSidebar";

export default function DevPage() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-16 items-center gap-4 px-4 border-b">
          <SidebarTrigger className="mr-2  md:hidden" />
          <h1 className="text-xl font-bold">Sidebar Preview</h1>
        </header>

        <main className="p-6">
          <p className="text-gray-500">This area is for previewing your sidebar layout and styles.</p>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
