import type { ReactNode } from "react";
import { InteractiveGridBackground } from "../ui";

export interface AppShellProps {
  titleBar: ReactNode;
  spatialDock: ReactNode;
  statusBar: ReactNode;
  inspectionDrawer?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  titleBar,
  spatialDock,
  statusBar,
  inspectionDrawer,
  children,
}: AppShellProps) {
  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--niti-canvas)] text-[var(--niti-text-primary)]">
      <div aria-hidden="true" className="niti-anodized-noise fixed inset-0 z-0" />
      <InteractiveGridBackground intensity="subtle" />
      {titleBar}
      <main className="niti-scrollbar relative z-[1] flex min-h-0 flex-1 flex-col overflow-y-auto bg-[image:var(--niti-ambient-glow)]">
        <div className="niti-workspace-stack mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-6 px-6 pt-3 pb-28 sm:px-8">
          {children}
        </div>
      </main>
      {spatialDock}
      {inspectionDrawer}
      {statusBar}
    </div>
  );
}
