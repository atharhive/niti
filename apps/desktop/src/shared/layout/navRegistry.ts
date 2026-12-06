import {
  Activity,
  FileCheck2,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { SHORTCUT_CHORDS, type ShortcutSection } from "../../lib/shortcuts";

export type NavSectionId = ShortcutSection;

export interface NavItem {
  id: NavSectionId;
  label: string;
  icon: LucideIcon;
  shortcut: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "feed",
    label: "Feed",
    icon: Activity,
    shortcut: SHORTCUT_CHORDS.feed,
  },
  {
    id: "approvals",
    label: "Approvals",
    icon: ShieldCheck,
    shortcut: SHORTCUT_CHORDS.approvals,
  },
  {
    id: "clients",
    label: "Clients",
    icon: Users,
    shortcut: SHORTCUT_CHORDS.clients,
  },
  {
    id: "audit",
    label: "Audit",
    icon: FileCheck2,
    shortcut: SHORTCUT_CHORDS.audit,
  },
];
