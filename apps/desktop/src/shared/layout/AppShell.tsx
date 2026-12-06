import type { ReactNode } from "react";

export interface AppShellProps {
  titleBar: ReactNode;
  navRail: ReactNode;
  statusBar: ReactNode;
  inspectionDrawer?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  titleBar,
  navRail,
  statusBar,
  inspectionDrawer,
  children,
}: AppShellProps) {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--niti-canvas)] text-[var(--niti-text-primary)]">
      {titleBar}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {navRail}
        <main className="niti-scrollbar flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="niti-workspace-stack mx-auto flex w-full max-w-[1300px] flex-1 flex-col gap-4 p-4 sm:p-6">
            {children}
          </div>
        </main>
        {inspectionDrawer}
      </div>
      {statusBar}
    </div>
  );
}
