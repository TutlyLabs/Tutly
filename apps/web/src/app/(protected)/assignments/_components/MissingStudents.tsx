"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { RiWhatsappLine } from "react-icons/ri";

import { ListSkeleton } from "@/components/loader/Skeletons";
import { Pagination } from "@/components/table/Pagination";
import { UserLink } from "@/components/UserLink";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";

export function MissingStudents({
  assignmentId,
  mentorUsername,
  search,
  onNotify,
}: {
  assignmentId: string;
  mentorUsername?: string;
  search: string;
  onNotify: () => void;
}) {
  const debounced = useDebounce(search.trim(), 300);
  const filter = [mentorUsername, debounced].join();
  const [view, setView] = useState({ filter, page: 1 });
  const page = view.filter === filter ? view.page : 1;
  const [pageSize, setPageSize] = useState(50);

  const { data, isLoading } = api.assignments.listMissingStudents.useQuery(
    {
      assignmentId,
      mentorUsername,
      search: debounced || undefined,
      page,
      limit: pageSize,
    },
    { placeholderData: keepPreviousData },
  );

  if (isLoading) return <ListSkeleton rows={5} />;
  return (
    <>
      <Table>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className="text-foreground">Sl.no</TableHead>
            <TableHead className="text-foreground">Username</TableHead>
            <TableHead className="text-foreground">Mentor</TableHead>
            <TableHead className="text-foreground">Notify</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.items.map((student, index) => (
            <TableRow key={student.username}>
              <TableCell className="text-foreground">
                {(data.page - 1) * data.limit + index + 1}
              </TableCell>
              <TableCell className="text-foreground">
                <UserLink username={student.username} className="text-primary">
                  {student.username}
                </UserLink>
              </TableCell>
              <TableCell className="text-foreground">
                {student.mentorUsername ? (
                  <UserLink
                    username={student.mentorUsername}
                    className="text-primary"
                  >
                    {student.mentorUsername}
                  </UserLink>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-center">
                <Button variant="ghost" size="icon" onClick={onNotify}>
                  <RiWhatsappLine className="h-5 w-5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {data && data.totalPages > 1 && (
        <div className="border-t p-3">
          <Pagination
            currentPage={page}
            totalPages={data.totalPages}
            pageSize={pageSize}
            onPageChange={(next) => setView({ filter, page: next })}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setView({ filter, page: 1 });
            }}
          />
        </div>
      )}
    </>
  );
}
