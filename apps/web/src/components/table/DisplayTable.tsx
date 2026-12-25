"use client";

import { Download, LayoutGrid, Plus, Rows3 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import { DataTable, type DataColumn } from "@tutly/ui/data-table";
import {
  EmptyState,
  ErrorState,
  NoResults,
  type EmptyStateProps,
} from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Pagination, PaginationSkeleton } from "@tutly/ui/pagination";
import { SearchField } from "@tutly/ui/search-field";

import { AdvancedCrudDialog } from "./AdvancedCrudDialog";
import BulkImport from "./BulkImport";
import { DeleteConfirmation } from "./DeleteConfirmationDialog";
import { FilterChips, FilterMenu } from "./FilterMenu";
import { RowMenu } from "./RowMenu";
import { queryRows, serializeFilters } from "./table-state";
import type { Column, FilterCondition, IAction } from "./types";
import { useTableUrl } from "./use-table-url";
import ViewModal from "./ViewModal";

export type { Column, FilterCondition, IAction } from "./types";

type Row = Record<string, any>;
type Handler = ((data: any) => Promise<any>) | null;

interface DisplayTableProps {
  /** `undefined` while the first page loads. */
  data: Row[] | undefined;
  columns: Column[];
  actions?: IAction[];
  onEdit?: Handler;
  onDelete?: Handler;
  onCreate?: Handler;
  onView?: Handler;
  onBulkImport?: ((data: any[]) => Promise<any>) | null;
  exportable?: boolean;
  searchable?: boolean;
  searchLabel?: string;
  title?: string;
  description?: ReactNode;
  defaultView?: "table" | "grid";
  filterable?: boolean;
  clientSideProcessing?: boolean;
  totalItems?: number;
  defaultPageSize?: number;
  headerContent?: ReactNode;
  gridViewRender?: (data: Row[]) => ReactNode;
  renderCard?: (row: Row) => ReactNode;
  cardSkeleton?: ReactNode;
  noun?: [one: string, many: string];
  /** Page-specific filters, shown before the search field. */
  facets?: ReactNode;
  facetsActive?: boolean;
  onClearFacets?: () => void;
  fetching?: boolean;
  error?: boolean;
  onRetry?: () => void;
  empty?: Partial<EmptyStateProps>;
}

const messageOf = (error: unknown) =>
  error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const labelOf = (column: Column) => column.label ?? column.name;

const csvCell = (value: unknown) => {
  const text =
    value === null || value === undefined
      ? ""
      : value instanceof Date
        ? value.toISOString()
        : String(value);
  // A leading formula character would run when the file opens in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export default function DisplayTable({
  data,
  columns,
  actions = [],
  onEdit,
  onDelete,
  onCreate,
  onView,
  onBulkImport,
  exportable = true,
  searchable = true,
  searchLabel = "Search",
  title,
  description,
  defaultView = "table",
  filterable = true,
  clientSideProcessing = true,
  totalItems = 0,
  defaultPageSize = 10,
  headerContent,
  gridViewRender,
  renderCard,
  cardSkeleton,
  noun = ["item", "items"],
  facets,
  facetsActive = false,
  onClearFacets,
  fetching,
  error,
  onRetry,
  empty,
}: DisplayTableProps) {
  const { state, update, search, setSearch } = useTableUrl({
    limit: defaultPageSize,
    view: defaultView,
  });
  const [dialog, setDialog] = useState<
    { kind: "create" } | { kind: "view" | "edit" | "delete"; row: Row } | null
  >(null);

  const visible = useMemo(
    () => columns.filter((column) => !column.hidden && !column.hideInTable),
    [columns],
  );

  const local = useMemo(
    () =>
      clientSideProcessing && data
        ? queryRows(
            data,
            state,
            columns.filter((column) => !column.hidden).map(({ key }) => key),
          )
        : null,
    [clientSideProcessing, data, state, columns],
  );
  const rows = local?.rows ?? data;
  const total = local?.total ?? totalItems;
  const page = local?.page ?? state.page;
  const narrowed =
    state.search !== "" || state.filters.length > 0 || facetsActive;

  const setFilters = (filters: FilterCondition[]) =>
    update({ filter: serializeFilters(filters) });
  const clear = () => {
    setSearch("");
    update({ search: null, filter: null });
    onClearFacets?.();
  };

  const run = async (work: Promise<unknown>, done: string) => {
    try {
      await work;
      toast.success(done);
      return true;
    } catch (cause) {
      toast.error(messageOf(cause));
      return false;
    }
  };

  const runAction = (action: IAction, row: Row) => {
    void (async () => {
      try {
        await action.onClick(row);
      } catch (cause) {
        toast.error(messageOf(cause));
      }
    })();
  };

  const openView = async (row: Row) => {
    try {
      const result = await onView?.(row);
      if (result?.error) throw new Error(result.error.message);
      setDialog({ kind: "view", row });
    } catch (cause) {
      toast.error(messageOf(cause));
    }
  };

  const exportCsv = () => {
    const exported = columns.filter((column) => !column.hidden);
    const csv = [
      exported.map((column) => csvCell(labelOf(column))).join(","),
      ...(rows ?? []).map((row) =>
        exported.map((column) => csvCell(row[column.key])).join(","),
      ),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(title ?? "export").toLowerCase().replace(/\s+/g, "_")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasMenu = actions.length > 0 || !!onView || !!onEdit || !!onDelete;
  const menu = (row: Row) => (
    <RowMenu
      row={row}
      label={`Actions for ${row[visible[0]?.key ?? ""] ?? noun[0]}`}
      actions={actions}
      onAction={runAction}
      onView={onView ? () => void openView(row) : undefined}
      onEdit={onEdit ? () => setDialog({ kind: "edit", row }) : undefined}
      onDelete={onDelete ? () => setDialog({ kind: "delete", row }) : undefined}
    />
  );
  const cell = (column: Column, row: Row): ReactNode =>
    column.render ? column.render(row[column.key], row) : row[column.key];

  const tableColumns: DataColumn<Row>[] = [
    ...visible.map((column) => ({
      id: column.key,
      header: labelOf(column),
      sortable: column.sortable,
      className: column.className,
      skeleton: column.skeleton,
      cell: (row: Row) => cell(column, row),
    })),
    ...(hasMenu
      ? [
          {
            id: "actions",
            header: "Actions",
            headerHidden: true,
            align: "right" as const,
            className: "w-14",
            skeleton: <span />,
            cell: menu,
          },
        ]
      : []),
  ];

  const card = (row: Row) => (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {renderCard ? (
          renderCard(row)
        ) : (
          <>
            <div className="text-sm font-medium">
              {visible[0] && cell(visible[0], row)}
            </div>
            <dl className="mt-2 space-y-1 text-[13px]">
              {visible.slice(1).map((column) => (
                <div key={column.key} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{labelOf(column)}</dt>
                  <dd className="min-w-0 truncate text-right">
                    {cell(column, row)}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
      {menu(row)}
    </div>
  );

  const emptyNode = narrowed ? (
    <NoResults
      className="py-16"
      title={
        state.search ? `Nothing matches “${state.search}”` : "Nothing matches"
      }
      description={`Check the spelling, or clear the filters to see all ${noun[1]}.`}
      clearLabel="Clear search and filters"
      onClear={clear}
    />
  ) : (
    <EmptyState
      className="py-16"
      illustration="lens"
      title={`No ${noun[1]} yet`}
      description={`${capital(noun[1])} show up here once they are added.`}
      action={
        onCreate && (
          <Button onClick={() => setDialog({ kind: "create" })}>
            <Plus />
            Add {noun[0]}
          </Button>
        )
      }
      {...empty}
    />
  );

  const isGrid = state.view === "grid";

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {onBulkImport && (
              <BulkImport
                columns={columns}
                data={[]}
                onImport={(imported) =>
                  void run(
                    onBulkImport(imported),
                    `${imported.length} ${imported.length === 1 ? noun[0] : noun[1]} imported`,
                  )
                }
              />
            )}
            {exportable && (
              <Button
                variant="outline"
                onClick={exportCsv}
                disabled={!rows?.length}
              >
                <Download />
                Export
              </Button>
            )}
            {onCreate && (
              <Button onClick={() => setDialog({ kind: "create" })}>
                <Plus />
                Add {noun[0]}
              </Button>
            )}
          </>
        }
      />

      {headerContent && <div className="mt-4">{headerContent}</div>}

      <div className="mt-6 flex flex-col gap-3 @3xl/main:flex-row @3xl/main:items-center">
        {facets}
        <div className="flex flex-1 gap-2 @3xl/main:justify-end">
          {searchable && (
            <SearchField
              label={searchLabel}
              value={search}
              onValueChange={setSearch}
              className="min-w-0 flex-1 @3xl/main:max-w-80"
            />
          )}
          {filterable && (
            <FilterMenu
              columns={columns.filter((column) => column.filterable)}
              onAdd={(filter) => setFilters([...state.filters, filter])}
            />
          )}
          <Button
            variant="outline"
            size="icon"
            className="max-md:hidden"
            aria-label={isGrid ? "Show as a table" : "Show as cards"}
            title={isGrid ? "Show as a table" : "Show as cards"}
            onClick={() =>
              update(
                {
                  view: isGrid
                    ? defaultView === "grid"
                      ? "table"
                      : null
                    : "grid",
                },
                true,
              )
            }
          >
            {isGrid ? <Rows3 /> : <LayoutGrid />}
          </Button>
        </div>
      </div>

      {state.filters.length > 0 && (
        <div className="mt-3">
          <FilterChips
            columns={columns}
            filters={state.filters}
            onRemove={(index) =>
              setFilters(state.filters.filter((_, i) => i !== index))
            }
            onClear={() => setFilters([])}
          />
        </div>
      )}

      <div className="mt-4">
        {error && !rows ? (
          <div className="bg-card rounded-2xl border">
            <ErrorState
              className="py-16"
              onRetry={onRetry}
              retrying={fetching}
            />
          </div>
        ) : isGrid && rows && rows.length > 0 ? (
          gridViewRender ? (
            gridViewRender(
              rows.map((row) => ({ ...row, __actions: menu(row) })),
            )
          ) : (
            <ul className="grid grid-cols-1 gap-3 @2xl/main:grid-cols-2 @5xl/main:grid-cols-3">
              {rows.map((row, i) => (
                <li
                  key={row.id ?? i}
                  className="bg-card min-w-0 rounded-2xl border p-4"
                >
                  {card(row)}
                </li>
              ))}
            </ul>
          )
        ) : (
          <DataTable
            label={title ?? capital(noun[1])}
            columns={tableColumns}
            rows={rows}
            rowKey={(row) => String(row.id ?? row[visible[0]?.key ?? ""])}
            renderCard={card}
            cardSkeleton={cardSkeleton}
            sort={state.sort}
            onSort={(id, direction) => update({ sort: id, direction })}
            fetching={fetching}
            skeletonRows={state.limit > 20 ? 20 : state.limit}
            empty={emptyNode}
          />
        )}
      </div>

      <div className="mt-4">
        {!rows ? (
          !error && <PaginationSkeleton />
        ) : (
          <Pagination
            page={page}
            pageSize={state.limit}
            total={total}
            noun={noun}
            onPageChange={(next) =>
              update({ page: next === 1 ? null : String(next) })
            }
            onPageSizeChange={(size) =>
              update({ limit: size === defaultPageSize ? null : String(size) })
            }
          />
        )}
      </div>

      {dialog?.kind === "delete" && (
        <DeleteConfirmation
          open
          noun={noun[0]}
          name={String(dialog.row[visible[0]?.key ?? ""] ?? `this ${noun[0]}`)}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            if (await run(onDelete!(dialog.row), `${capital(noun[0])} deleted`))
              setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "view" && (
        <ViewModal
          open
          title={capital(noun[0])}
          row={dialog.row}
          columns={columns}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <AdvancedCrudDialog
          open
          title={
            dialog.kind === "create" ? `Add ${noun[0]}` : `Edit ${noun[0]}`
          }
          mode={dialog.kind}
          columns={columns}
          initialData={dialog.kind === "edit" ? dialog.row : undefined}
          onClose={() => setDialog(null)}
          onSubmit={async (form) => {
            const saved =
              dialog.kind === "create"
                ? await run(onCreate!(form), `${capital(noun[0])} added`)
                : await run(
                    onEdit!({ id: dialog.row.id, ...form }),
                    `${capital(noun[0])} saved`,
                  );
            if (saved) setDialog(null);
          }}
        />
      )}
    </div>
  );
}
