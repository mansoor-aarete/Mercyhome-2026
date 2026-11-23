import { ArrowRightLeft } from "@/app/lib/lucide-icons";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { getHomeName } from "../../data/mockProjectionsWaitlistData";
import type { TransitioningResident } from "../../lib/projectionsWaitlist";
import { isoToMdy } from "../../lib/dateFormat";

const dash = (v?: string) => v || "—";

// Transitioning Youth (US 17573 AC31): current residents whose status is
// Transitioning. Same section card + table pattern as the Closing List.
export function TransitioningList({
  residents,
  onOpen,
}: {
  /** Already sorted (getTransitioningResidents). */
  residents: TransitioningResident[];
  /** Opens the resident quick edit (read-only for view-only roles). */
  onOpen: (enrollmentId: string) => void;
}) {
  return (
    <Card variant="section" elevation="sm">
      <CardHeader size="sm" separated>
        <div className="flex items-center gap-2">
          <CardTitle className="slds-text-5 font-semibold">
            Transitioning Youth
          </CardTitle>
          <Badge variant="neutral" bordered>
            {residents.length} youth
          </Badge>
        </div>
        <CardDescription className="slds-text-3">
          Current residents in Transitioning status, by Anticipated
          Move-In Date. Select a name to open quick edit.
        </CardDescription>
      </CardHeader>

      {residents.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={ArrowRightLeft}
          title="No youth in Transitioning status"
          description="Residents set to Transitioning appear here."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow hoverable={false}>
              <TableHead variant="slds">Youth Name</TableHead>
              <TableHead variant="slds">DOB</TableHead>
              <TableHead variant="slds">
                Current Program
              </TableHead>
              <TableHead variant="slds">
                Anticipated Program
              </TableHead>
              <TableHead variant="slds">
                Anticipated Move-In Date
              </TableHead>
              <TableHead variant="slds">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {residents.map((r) => (
              <TableRow key={r.enrollmentId}>
                <TableCell>
                  <Button
                    variant="link-info"
                    size="sm"
                    className="px-0"
                    onClick={() => onOpen(r.enrollmentId)}
                  >
                    {r.name}
                  </Button>
                </TableCell>
                <TableCell className="slds-text-3">
                  {dash(isoToMdy(r.dateOfBirth))}
                </TableCell>
                <TableCell className="slds-text-3">
                  {dash(getHomeName(r.homeId))}
                </TableCell>
                <TableCell className="slds-text-3">
                  {dash(getHomeName(r.anticipatedProgram))}
                </TableCell>
                <TableCell className="slds-text-3">
                  {dash(isoToMdy(r.anticipatedMoveInDate))}
                </TableCell>
                <TableCell>
                  <Badge variant="purple">Transitioning</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
