"use client";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatClinicDateTime } from "@/lib/clinic-time";

/** The three order tables a visit holds, which is how an archive is addressed. */
export type OrderRowKind = "lab" | "imaging" | "medication";

/** The name each kind of order is read and archived under. */
export const ORDER_KIND_LABELS: Record<OrderRowKind, string> = {
  lab: "Lab",
  imaging: "Imaging",
  medication: "Medication",
};

/**
 * The columns every order shares, whichever table it came from.
 *
 * The three reads name what was ordered in their own field, so the caller hands a
 * row one name. A medication order has no result; the other two do.
 */
export type OrderRowData = {
  id: string;
  orderedAt: string;
  completedAt: string | null;
  orderStatus: string;
  orderName: string | null;
  result: string | null;
  notes: string | null;
  orderedBy: { name: string } | null;
};

/**
 * One order row, drawn the same way whichever of the three tables it came from.
 *
 * The rows diverged by copy rather than by intent: a column added to one was
 * missed in the others, and the medication copy had drifted until its columns no
 * longer lined up with the header. One row keeps the three kinds in step.
 */
export function OrderRow({
  order,
  kind,
  zone,
  canArchive,
  archiving,
  onArchive,
}: {
  order: OrderRowData;
  kind: OrderRowKind;
  /** The clinic's zone, which every instant on the row is rendered in. */
  zone: string;
  /** Whether this role is offered Archive at all; see ADR 0005. */
  canArchive: boolean;
  /** Whether an archive is in flight, so the menu waits rather than firing twice. */
  archiving: boolean;
  onArchive: (kind: OrderRowKind, orderId: string) => void;
}) {
  const label = ORDER_KIND_LABELS[kind];

  return (
    <TableRow>
      <TableCell>{formatClinicDateTime(order.orderedAt, zone)}</TableCell>
      <TableCell>{order.orderName}</TableCell>
      <TableCell>{label}</TableCell>
      <TableCell>{order.orderStatus}</TableCell>
      <TableCell>
        {order.completedAt && formatClinicDateTime(order.completedAt, zone)}
      </TableCell>
      <TableCell>{order.result}</TableCell>
      <TableCell>{order.notes}</TableCell>
      <TableCell>{order.orderedBy?.name}</TableCell>
      <TableCell>
        {/* The menu's one live item is Archive, which only the roles that may
            archive an order have behind it. */}
        {canArchive && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled>
                Edit
                <span className="ml-2 text-xs text-muted-foreground">
                  {label.toLowerCase()} orders cannot be edited yet
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-red-600"
                disabled={archiving}
                onClick={() => onArchive(kind, order.id)}
              >
                Archive
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TableCell>
    </TableRow>
  );
}
