"use client";

import { useState } from "react";

import { api } from "@/trpc/react";
import { PageHeader } from "@tutly/ui/page-header";
import { UserLink } from "@/components/UserLink";
import CourseSelector from "./CourseSelector";
import { InstructorCards } from "./InstructorCards";
import { MentorCards } from "./MentorCards";
import { StudentCards } from "./StudentCards";

const getGreeting = () => {
  const currentIST = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  );
  const hour = currentIST.getHours();

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

interface Props {
  name: string | null;
  currentUser: { role: string };
}

const Dashboard = ({ name, currentUser }: Props) => {
  const [selectedCourse, setSelectedCourse] = useState<string>("");

  const handleCourseChange = (courseId: string) => {
    setSelectedCourse(courseId);
  };

  const isStudent = currentUser.role === "STUDENT";
  const { data: studentDashboard } =
    api.dashboard.getStudentDashboardData.useQuery(undefined, {
      enabled: isStudent,
    });
  const mentorUsername =
    (isStudent
      ? studentDashboard?.courses.find((c) => c.courseId === selectedCourse)
          ?.mentorUsername
      : null) ?? null;

  const renderCards = () => {
    if (currentUser.role === "STUDENT") {
      return <StudentCards selectedCourse={selectedCourse} />;
    } else if (currentUser.role === "MENTOR") {
      return <MentorCards selectedCourse={selectedCourse} />;
    } else if (currentUser.role === "INSTRUCTOR") {
      return <InstructorCards selectedCourse={selectedCourse} />;
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={name ? `${getGreeting()}, ${name}` : getGreeting()}
        description={
          mentorUsername ? (
            <>
              Mentored by{" "}
              <UserLink
                username={mentorUsername}
                className="text-primary font-medium underline-offset-4 hover:underline"
              >
                @{mentorUsername}
              </UserLink>
            </>
          ) : (
            "Your course at a glance."
          )
        }
        actions={
          <CourseSelector
            selectedCourse={selectedCourse}
            onCourseChange={handleCourseChange}
          />
        }
        className="[&_[data-slot=page-header-actions]]:w-full sm:[&_[data-slot=page-header-actions]]:w-auto"
      />

      {renderCards()}
    </div>
  );
};

export default Dashboard;
