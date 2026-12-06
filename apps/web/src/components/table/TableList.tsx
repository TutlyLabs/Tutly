import React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { ArrowUpDown, Edit2, Eye, MoreVertical, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import type { Column, IAction } from "./DisplayTable";

interface TableListProps {
  columns: Column[];
  data: Record<string, any>[];
  actions: IAction[];
  onEdit?: ((row: Record<string, any>) => Promise<any>) | null;
  onDelete?: ((row: Record<string, any>) => Promise<any>) | null;
  onView?: ((row: Record<string, any>) => Promise<any>) | null;
  onSort: (key: string) => void;
  onEditClick: (row: Record<string, any>) => void;
  onDeleteClick: (row: Record<string, any>) => void;
  handleAction: (action: IAction, row: Record<string, any>) => Promise<void>;
}

const TableList = ({
  columns,
  data,
  actions,
  onEdit,
  onDelete,
  onView,
  onSort,
  onEditClick,
  onDeleteClick,
  handleAction,
}: TableListProps) => {
  const handleView = (row: Record<string, any>) => {
    if (onView) {
      void onView(row);
    }
  };

  const handleSort = (key: string) => {
    onSort(key);
  };

  const visibleColumnCount = columns.filter(
    (column) => !column.hidden && !column.hideInTable,
  ).length;

  return (
    <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            {columns
              .filter((column) => !column.hidden && !column.hideInTable)
              .map((column) => (
                <TableHead
                  key={column.key}
                  className={column.sortable ? "cursor-pointer" : ""}
                  onClick={() => column.sortable && handleSort(column.key)}
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="hover:text-foreground focus-visible:ring-ring/50 -mx-1 inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-1 py-1 transition-colors outline-none focus-visible:ring-[3px]"
                    >
                      <span>{column.label || column.name}</span>
                      <ArrowUpDown aria-hidden className="size-3.5" />
                    </button>
                  ) : (
                    <span>{column.label || column.name}</span>
                  )}
                </TableHead>
              ))}
            {(actions.length > 0 || onEdit || onDelete || onView) && (
              <TableHead className="w-12 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={
                  visibleColumnCount +
                  (actions.length > 0 || onEdit || onDelete || onView ? 1 : 0)
                }
                className="text-muted-foreground h-32 text-center text-sm whitespace-normal"
              >
                No records found.
              </TableCell>
            </TableRow>
          )}
          {data.map((row, index) => (
            <TableRow key={index}>
              {columns
                .filter((column) => !column.hidden && !column.hideInTable)
                .map((column) => (
                  <TableCell key={`${index}-${column.key}`}>
                    {column.render ? (
                      column.render(row[column.key], row)
                    ) : typeof row[column.key] === "boolean" ? (
                      <Badge variant={row[column.key] ? "success" : "muted"}>
                        {row[column.key] ? "Yes" : "No"}
                      </Badge>
                    ) : (
                      row[column.key]
                    )}
                  </TableCell>
                ))}
              {(actions.length > 0 || onEdit || onDelete || onView) && (
                <TableCell className="w-12 py-1.5 text-right">
                  <div className="flex items-center justify-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label="Row actions"
                        >
                          <MoreVertical />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {actions.map((action) => (
                          <DropdownMenuItem
                            key={action.label}
                            onClick={() => void handleAction(action, row)}
                            className={
                              action.variant === "destructive"
                                ? "text-destructive"
                                : ""
                            }
                          >
                            <div className="flex items-center">
                              {action.icon}
                              {action.label}
                            </div>
                          </DropdownMenuItem>
                        ))}
                        {actions.length > 0 &&
                          (onView || onEdit || onDelete) && (
                            <DropdownMenuSeparator />
                          )}
                        {onView && (
                          <DropdownMenuItem onClick={() => handleView(row)}>
                            <div className="flex items-center">
                              <Eye className="mr-2 h-4 w-4" />
                              View
                            </div>
                          </DropdownMenuItem>
                        )}
                        {onEdit && (
                          <DropdownMenuItem onClick={() => onEditClick(row)}>
                            <div className="flex items-center">
                              <Edit2 className="mr-2 h-4 w-4" />
                              Edit
                            </div>
                          </DropdownMenuItem>
                        )}
                        {onDelete && (
                          <DropdownMenuItem
                            onClick={() => onDeleteClick(row)}
                            className="text-destructive"
                          >
                            <div className="flex items-center">
                              <Trash2 className="text-destructive mr-2 h-4 w-4" />
                              Delete
                            </div>
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default TableList;
