"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@tutly/ui/button";

import CourseFormModal from "./CourseFormModal";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";

function AddCourse() {
  const router = useRouter();
  const [openModal, setOpenModal] = useState(false);

  const searchParams = useSearchParams();

  useEffect(() => {
    const modal = searchParams.get("modal");
    if (modal === "create") {
      setOpenModal(true);
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.delete("modal");
      router.replace(`/courses?${newSearchParams.toString()}`, {
        scroll: false,
      });
    }
  }, [searchParams, router]);

  return (
    <>
      <Button onClick={() => setOpenModal(true)}>
        <Plus />
        New course
      </Button>

      <CourseFormModal
        open={openModal}
        onOpenChange={setOpenModal}
        mode="add"
      />
    </>
  );
}

export default AddCourse;
