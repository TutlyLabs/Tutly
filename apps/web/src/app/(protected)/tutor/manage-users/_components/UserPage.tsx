"use client";

import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  UserX,
  X,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { MdLockReset } from "react-icons/md";

import DisplayTable, { type Column } from "@/components/table/DisplayTable";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { useUserImport } from "@/hooks/use-user-import";
import { api } from "@/trpc/react";
import { profilePath } from "@/lib/profile-path";
import { authClient } from "@/server/auth/client";

interface UserPageProps {
  data: Record<string, any>[];
  totalItems: number;
  userRole?: "INSTRUCTOR" | "MENTOR";
  isAdmin?: boolean;
}

const columns: Column[] = [
  {
    key: "name",
    name: "Name",
    label: "Name",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      regex: /^[A-Za-z0-9\s]{2,50}$/,
      message: "Name must be 2-50 characters, letters and numbers only",
    },
    render: (value: string, row: any) => (
      <div className="flex items-center gap-2">
        {row.disabledAt && (
          <div title="Account Disabled">
            <AlertCircle className="text-destructive h-4 w-4" />
          </div>
        )}
        <Link
          href={profilePath(row.username)}
          prefetch={false}
          className={`hover:underline ${row.disabledAt ? "text-muted-foreground line-through" : ""}`}
        >
          {value}
        </Link>
      </div>
    ),
  },
  {
    key: "username",
    name: "Username",
    label: "Username",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      regex: /^[a-zA-Z0-9_]{3,20}$/,
      message:
        "Username must be 3-20 characters, alphanumeric and underscore only",
    },
  },
  {
    key: "role",
    name: "Role",
    label: "Role",
    type: "select",
    options: [
      { label: "Student", value: "STUDENT" },
      { label: "Mentor", value: "MENTOR" },
    ],
    sortable: true,
    filterable: true,
  },
  {
    key: "email",
    name: "Email",
    label: "Email",
    type: "email",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      regex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: "Must be a valid email address",
    },
  },
  {
    key: "mentorUsername",
    name: "Assigned Mentor",
    label: "Assigned Mentor",
    type: "text",
    sortable: true,
    filterable: true,
  },
  {
    key: "password",
    name: "Password",
    label: "Password",
    type: "password",
    sortable: false,
    filterable: false,
    hideInTable: true,
    hidden: true,
    validation: {
      required: false,
      regex: /^.{6,}$/,
      message: "Password must be at least 6 characters",
    },
  },
  {
    key: "disabledAt",
    name: "Status",
    label: "Status",
    type: "text",
    sortable: true,
    filterable: true,
    render: (value: string) => {
      return (
        <Badge
          variant={value ? "destructive" : "default"}
          className={value ? "bg-red-500" : "bg-green-500"}
        >
          {value ? "Disabled" : "Active"}
        </Badge>
      );
    },
  },
];

const SKIP_REASON = {
  disabled: "This account is disabled.",
  social: "This person signs in with another service.",
  "own-password": "This person already has their own password.",
} as const;

const UserPage = ({
  data,
  totalItems,
  userRole = "INSTRUCTOR",
  isAdmin = false,
}: UserPageProps) => {
  const [open, setOpen] = useState(false);
  const [otpReveal, setOtpReveal] = useState<
    | { name: string; username: string; password: string }
    | { reason: "disabled" | "social" | "own-password" }
    | null
  >(null);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordStrength, setShowPasswordStrength] = useState(false);
  const utils = api.useUtils();
  const refreshUsers = () => utils.users.getTutorManageUsersData.invalidate();

  const resetPasswordMutation = api.users.instructor_resetPassword.useMutation({
    onSuccess: () => {
      toast.success("Password reset successfully");
      setOpen(false);
      setNewPassword("");
      setConfirmPassword("");
      setSelectedUser(null);
    },
    onError: (error) => {
      toast.error(error.message || "Failed to reset password");
    },
  });

  const createUserMutation = api.users.createUser.useMutation({
    onSuccess: () => {
      toast.success("User created successfully");
      return refreshUsers();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create user");
    },
  });

  const issueOtpMutation = api.users.issueOneTimePasswords.useMutation({
    onSuccess: (result) => {
      const made = result.issued[0];
      if (made) {
        setOtpReveal({
          name: made.name,
          username: made.username,
          password: made.oneTimePassword,
        });
        void refreshUsers();
      } else {
        setOtpReveal({ reason: result.skipped[0]?.reason ?? "own-password" });
      }
    },
    onError: (error) => {
      toast.error(error.message || "Could not make a one-time password");
    },
  });

  const updateUserMutation = api.users.updateUser.useMutation({
    onSuccess: () => {
      toast.success("User updated successfully");
      return refreshUsers();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update user");
    },
  });

  const deleteUserMutation = api.users.deleteUser.useMutation({
    onSuccess: () => {
      toast.success("User deleted successfully");
      return refreshUsers();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete user");
    },
  });

  const importUsers = useUserImport();

  const disableUserMutation = api.users.disableUser.useMutation();

  const handleImpersonateUser = async (userId: string) => {
    try {
      const result = await authClient.admin.impersonateUser({
        userId: userId,
      });
      if (result.data) {
        toast.success(`Successfully impersonating user`);
        window.location.href = "/dashboard";
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to impersonate user");
    }
  };

  const checkStrength = (pass: string) => {
    const requirements = [
      { regex: /.{8,}/, text: "At least 8 characters" },
      { regex: /[0-9]/, text: "At least 1 number" },
      { regex: /[a-z]/, text: "At least 1 lowercase letter" },
      { regex: /[A-Z]/, text: "At least 1 uppercase letter" },
    ];

    return requirements.map((req) => ({
      met: req.regex.test(pass),
      text: req.text,
    }));
  };

  const newPasswordStrength = checkStrength(newPassword);
  const newPasswordScore = newPasswordStrength.filter((req) => req.met).length;

  const getStrengthColor = (score: number) => {
    if (score === 0) return "bg-border";
    if (score <= 1) return "bg-red-500";
    if (score <= 2) return "bg-orange-500";
    if (score === 3) return "bg-amber-500";
    return "bg-emerald-500";
  };

  const getStrengthText = (score: number) => {
    if (score === 0) return "Enter a password";
    if (score <= 2) return "Weak password";
    if (score === 3) return "Medium password";
    return "Strong password";
  };

  const handleResetPassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (newPasswordScore < 4) {
      toast.error("Password does not meet strength requirements");
      return;
    }

    resetPasswordMutation.mutate({
      email: selectedUser.email,
      newPassword,
    });
  };

  const shouldAllowActions = userRole === "INSTRUCTOR" && !isAdmin;

  return (
    <>
      <DisplayTable
        data={data}
        columns={columns}
        defaultView="table"
        filterable={true}
        clientSideProcessing={false}
        totalItems={totalItems}
        defaultPageSize={10}
        onCreate={
          shouldAllowActions
            ? (data) => createUserMutation.mutateAsync(data)
            : null
        }
        onEdit={
          shouldAllowActions
            ? (data) => updateUserMutation.mutateAsync(data)
            : null
        }
        onDelete={
          shouldAllowActions
            ? (data) => deleteUserMutation.mutateAsync(data)
            : null
        }
        onBulkImport={shouldAllowActions ? importUsers : null}
        title="Users Management"
        actions={
          shouldAllowActions
            ? [
                {
                  label: "Reset Password",
                  icon: <MdLockReset className="mr-2 h-5 w-5 text-red-500" />,
                  onClick: (user: any) => {
                    setSelectedUser(user);
                    setOpen(true);
                  },
                },
                {
                  label: "New one-time password",
                  icon: <KeyRound className="mr-2 h-5 w-5" />,
                  onClick: (user: any) =>
                    issueOtpMutation.mutate({ userIds: [user.id] }),
                },
                {
                  label: "Impersonate User",
                  icon: <UserCheck className="mr-2 h-5 w-5 text-blue-500" />,
                  onClick: (user: any) => {
                    handleImpersonateUser(user.id);
                  },
                },
                {
                  label: "Disable/Enable User",
                  icon: <UserX className="mr-2 h-5 w-5 text-red-500" />,
                  onClick: async (user: any) => {
                    try {
                      const result = await disableUserMutation.mutateAsync({
                        id: user.id,
                      });
                      toast.success(result.message);
                      await refreshUsers();
                    } catch (error) {
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "An error occurred while updating user status",
                      );
                    }
                  },
                },
              ]
            : []
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Reset password for user: {selectedUser?.username}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setShowPasswordStrength(true);
                  }}
                  className="pr-9"
                  aria-invalid={newPasswordScore < 4}
                  aria-describedby="password-strength"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="text-muted-foreground/80 hover:text-foreground absolute inset-y-0 right-0 flex h-full w-9 items-center justify-center"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {showPasswordStrength && (
                <>
                  <div
                    className="bg-border mt-3 mb-4 h-1 w-full overflow-hidden rounded-full"
                    role="progressbar"
                    aria-valuenow={newPasswordScore}
                    aria-valuemin={0}
                    aria-valuemax={4}
                  >
                    <div
                      className={`h-full ${getStrengthColor(newPasswordScore)} transition-all duration-500 ease-out`}
                      style={{ width: `${(newPasswordScore / 4) * 100}%` }}
                    />
                  </div>

                  <p className="text-foreground mb-2 text-sm font-medium">
                    {getStrengthText(newPasswordScore)}. Must contain:
                  </p>

                  <ul className="space-y-1.5">
                    {newPasswordStrength.map((req, index) => (
                      <li key={index} className="flex items-center gap-2">
                        {req.met ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <X className="text-muted-foreground/80 h-4 w-4" />
                        )}
                        <span
                          className={`text-xs ${req.met ? "text-emerald-600" : "text-muted-foreground"}`}
                        >
                          {req.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm Password</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-muted-foreground/80 hover:text-foreground absolute inset-y-0 right-0 flex h-full w-9 items-center justify-center"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {newPassword !== confirmPassword && confirmPassword && (
              <p className="text-destructive text-sm">Passwords do not match</p>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={
                resetPasswordMutation.isPending ||
                !newPassword ||
                !confirmPassword ||
                newPassword !== confirmPassword ||
                newPasswordScore < 4
              }
            >
              {resetPasswordMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Resetting...
                </>
              ) : (
                "Reset Password"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={otpReveal !== null}
        onOpenChange={(isOpen) => !isOpen && setOtpReveal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {otpReveal && "password" in otpReveal
                ? "One-time password"
                : "No password made"}
            </DialogTitle>
            <DialogDescription>
              {otpReveal && "password" in otpReveal
                ? "Shown once and not stored. Copy it and give it to the student — they set their own on the first sign-in."
                : otpReveal
                  ? SKIP_REASON[otpReveal.reason]
                  : null}
            </DialogDescription>
          </DialogHeader>
          {otpReveal && "password" in otpReveal && (
            <div className="bg-muted flex items-center justify-between gap-3 rounded-lg p-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {otpReveal.name}
                </div>
                <div className="text-muted-foreground truncate text-xs">
                  {otpReveal.username}
                </div>
              </div>
              <code className="font-mono text-base">{otpReveal.password}</code>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            {otpReveal && "password" in otpReveal && (
              <Button
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(otpReveal.password);
                  toast.success("Copied");
                }}
              >
                Copy
              </Button>
            )}
            <Button onClick={() => setOtpReveal(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default UserPage;
