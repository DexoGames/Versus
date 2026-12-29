import { look } from "../../look";
import { Panels } from "./looks/Panels";
import { Strips } from "./looks/Strips";
import { Standoff } from "./looks/Standoff";
import { Select } from "./looks/Select";

export function HubPage() {
  const Hub = [Panels, Strips, Standoff, Select][+look("hub") - 1] ?? Panels;
  return <Hub />;
}
