import { Drawer, type DrawerProps } from "../ui";

export type InspectionDrawerProps = DrawerProps;

export function InspectionDrawer(props: InspectionDrawerProps) {
  return <Drawer {...props} />;
}
