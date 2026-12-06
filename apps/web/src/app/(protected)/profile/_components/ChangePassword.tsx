"use client";

import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { PageHeader } from "@tutly/ui/page-header";
import { api } from "@/trpc/react";

const ChangePassword = ({
  isPasswordExists,
  email,
}: {
  isPasswordExists: boolean;
  email: string;
}) => {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showPasswordStrength, setShowPasswordStrength] = useState(false);
  const router = useRouter();

  const { mutate: changePassword } = api.users.changePassword.useMutation({
    onSuccess: (data) => {
      toast.success(data.message || "Password changed successfully");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordStrength(false);
      router.push("/sign-in");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to change password");
    },
  });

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

  const getStrengthScore = (strength: { met: boolean; text: string }[]) => {
    return strength.filter((req) => req.met).length;
  };

  const newPasswordScore = useMemo(
    () => getStrengthScore(newPasswordStrength),
    [newPasswordStrength],
  );

  const getStrengthColor = (score: number) => {
    if (score === 0) return "bg-border";
    if (score <= 1) return "bg-destructive";
    if (score <= 2) return "bg-warning";
    if (score === 3) return "bg-warning";
    return "bg-success";
  };

  const getStrengthText = (score: number) => {
    if (score === 0) return "Enter a password";
    if (score <= 2) return "Weak password";
    if (score === 3) return "Medium password";
    return "Strong password";
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (newPasswordScore < 4) {
      toast.error("Please ensure password meets all requirements");
      return;
    }

    setIsResetting(true);
    const loadingToast = toast.loading(
      isPasswordExists ? "Changing password..." : "Setting password...",
    );

    try {
      changePassword({
        password: newPassword,
        confirmPassword,
        oldPassword: isPasswordExists ? oldPassword : undefined,
      });
    } catch (error) {
      toast.dismiss(loadingToast);
      toast.error(
        error instanceof Error
          ? error.message
          : "An error occurred while changing password",
      );
      console.error("Password change error:", error);
    } finally {
      setIsResetting(false);
    }
  };

  const renderPasswordStep = () => (
    <form onSubmit={handlePasswordSubmit} className="space-y-4">
      {isPasswordExists && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="old-password">Current password</Label>
            <Link
              href={`/reset-password?email=${email}`}
              className="text-primary text-xs font-medium underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="old-password"
              type={showOldPassword ? "text" : "password"}
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              autoComplete="current-password"
              className="h-11 pe-10 sm:h-9"
              required
            />
            <button
              type="button"
              onClick={() => setShowOldPassword(!showOldPassword)}
              className="text-muted-foreground hover:text-foreground absolute inset-y-0 end-0 flex h-full w-10 cursor-pointer items-center justify-center rounded-md transition-colors"
              aria-label={showOldPassword ? "Hide password" : "Show password"}
            >
              {showOldPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="new-password">New password</Label>
        <div className="relative">
          <Input
            id="new-password"
            type={showNewPassword ? "text" : "password"}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setShowPasswordStrength(true);
            }}
            autoComplete="new-password"
            className="h-11 pe-10 sm:h-9"
            aria-invalid={newPasswordScore < 4}
            aria-describedby="password-strength"
            required
          />
          <button
            type="button"
            onClick={() => setShowNewPassword(!showNewPassword)}
            className="text-muted-foreground hover:text-foreground absolute inset-y-0 end-0 flex h-full w-10 cursor-pointer items-center justify-center rounded-md transition-colors"
            aria-label={showNewPassword ? "Hide password" : "Show password"}
          >
            {showNewPassword ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
        </div>

        {showPasswordStrength && (
          <>
            <div
              className="bg-muted mt-3 h-1 w-full overflow-hidden rounded-full"
              role="progressbar"
              aria-valuenow={newPasswordScore}
              aria-valuemin={0}
              aria-valuemax={4}
              aria-label="Password strength"
            >
              <div
                className={`h-full ${getStrengthColor(newPasswordScore)} transition-[width,background-color] duration-300`}
                style={{ width: `${(newPasswordScore / 4) * 100}%` }}
              />
            </div>

            <p
              id="password-strength"
              className="text-foreground mt-3 text-xs font-medium"
            >
              {getStrengthText(newPasswordScore)}. Must contain:
            </p>

            <ul className="mt-2 space-y-1.5" aria-label="Password requirements">
              {newPasswordStrength.map((req, index) => (
                <li key={index} className="flex items-center gap-2">
                  {req.met ? (
                    <Check className="text-success size-4" aria-hidden="true" />
                  ) : (
                    <X
                      className="text-muted-foreground size-4"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`text-xs ${req.met ? "text-success" : "text-muted-foreground"}`}
                  >
                    {req.text}
                    <span className="sr-only">
                      {req.met
                        ? " - Requirement met"
                        : " - Requirement not met"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm-password">Confirm password</Label>
        <div className="relative">
          <Input
            id="confirm-password"
            type={showConfirmPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className="h-11 pe-10 sm:h-9"
            required
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="text-muted-foreground hover:text-foreground absolute inset-y-0 end-0 flex h-full w-10 cursor-pointer items-center justify-center rounded-md transition-colors"
            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
          >
            {showConfirmPassword ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
        </div>
      </div>

      {newPassword !== confirmPassword && confirmPassword && (
        <p className="text-destructive text-xs">Passwords do not match</p>
      )}

      <Button
        type="submit"
        className="h-11 w-full sm:h-9 sm:w-auto"
        disabled={
          isResetting ||
          !newPassword ||
          !confirmPassword ||
          newPassword !== confirmPassword ||
          (isPasswordExists && !oldPassword)
        }
      >
        {isResetting ? (
          <>
            <Loader2 className="animate-spin" />
            {isPasswordExists ? "Changing password…" : "Setting password…"}
          </>
        ) : isPasswordExists ? (
          "Change password"
        ) : (
          "Set password"
        )}
      </Button>
    </form>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isPasswordExists ? "Change password" : "Set password"}
        description={
          isPasswordExists
            ? "Enter your current password and choose a new one."
            : "Choose a strong password for your account."
        }
      />
      <Card className="w-full max-w-xl p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-foreground text-base font-semibold">Password</h2>
          <p className="text-muted-foreground mt-0.5 text-sm">
            You&apos;ll be asked to sign in again after saving.
          </p>
        </div>
        {renderPasswordStep()}
      </Card>
    </div>
  );
};

export default ChangePassword;
