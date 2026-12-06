"use client";

import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { authClient } from "@/server/auth/client";

const ManagePassword = ({
  initialEmail,
  token,
}: {
  initialEmail?: string;
  token?: string;
}) => {
  const [email, setEmail] = useState(initialEmail ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showPasswordStrength, setShowPasswordStrength] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const router = useRouter();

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

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: email,
        redirectTo: "/reset-password",
      });

      if (result?.data) {
        toast.success("Password reset email sent! Check your inbox.");
        setEmailSent(true);
      } else {
        toast.error(result?.error?.message || "Failed to send reset email");
      }
    } catch (error) {
      console.error("Error sending reset email:", error);
      toast.error("An error occurred while sending reset email");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsResetting(true);
    try {
      if (!token) {
        toast.error("Invalid reset link. Please request a new password reset.");
        return;
      }

      const result = await authClient.resetPassword({
        newPassword: newPassword,
        token: token,
      });

      if (result?.data) {
        toast.success("Password reset successfully!");
        router.push("/sign-in");
      } else {
        toast.error(result?.error?.message || "Failed to reset password");
      }
    } catch (error) {
      console.error("Error resetting password:", error);
      toast.error("An error occurred while resetting password");
    } finally {
      setIsResetting(false);
    }
  };

  const renderEmailStep = () => (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Reset your password
        </h1>
        <p className="text-muted-foreground text-sm">
          Enter your email address and we&apos;ll send you a link to reset your
          password.
        </p>
      </div>

      <form onSubmit={handleEmailSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            className="bg-card h-11 lg:h-10"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isLoading}
          />
        </div>
        <Button
          type="submit"
          className="h-11 w-full lg:h-10"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin" />
              Sending reset link…
            </>
          ) : (
            "Send reset link"
          )}
        </Button>
      </form>
    </div>
  );

  const renderEmailSentStep = () => (
    <div className="space-y-6">
      <div className="bg-success/12 text-success grid size-11 place-items-center rounded-xl">
        <MailCheck className="size-5" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Check your email
        </h1>
        <p className="text-muted-foreground text-sm">
          We&apos;ve sent a password reset link to{" "}
          <span className="text-foreground font-medium break-all">{email}</span>
          . Open it to choose a new password. The link expires in 1 hour.
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => {
          setEmailSent(false);
          setEmail("");
        }}
        className="h-11 w-full lg:h-10"
      >
        Use a different email
      </Button>
    </div>
  );

  const renderPasswordStep = () => (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Set a new password
        </h1>
        <p className="text-muted-foreground text-sm">
          Choose a strong password you don&apos;t use anywhere else.
        </p>
      </div>

      <form onSubmit={handlePasswordSubmit} className="space-y-4">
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
              className="bg-card h-11 pe-10 lg:h-10"
              aria-invalid={newPasswordScore < 4}
              aria-describedby="password-strength"
              required
              disabled={isResetting}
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

              <ul
                className="mt-2 space-y-1.5"
                aria-label="Password requirements"
              >
                {newPasswordStrength.map((req, index) => (
                  <li key={index} className="flex items-center gap-2">
                    {req.met ? (
                      <Check
                        className="text-success size-4"
                        aria-hidden="true"
                      />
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
              className="bg-card h-11 pe-10 lg:h-10"
              required
              disabled={isResetting}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="text-muted-foreground hover:text-foreground absolute inset-y-0 end-0 flex h-full w-10 cursor-pointer items-center justify-center rounded-md transition-colors"
              aria-label={
                showConfirmPassword ? "Hide password" : "Show password"
              }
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
          className="h-11 w-full lg:h-10"
          disabled={
            isResetting ||
            !newPassword ||
            !confirmPassword ||
            newPassword !== confirmPassword ||
            newPasswordScore < 4
          }
        >
          {isResetting ? (
            <>
              <Loader2 className="animate-spin" />
              Resetting password…
            </>
          ) : (
            "Reset password"
          )}
        </Button>
      </form>
    </div>
  );

  return (
    <div className="space-y-6">
      {!emailSent && !token && renderEmailStep()}
      {emailSent && !token && renderEmailSentStep()}
      {token && renderPasswordStep()}
      <Link
        href="/sign-in"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
      >
        <ArrowLeft className="size-4" />
        Back to sign in
      </Link>
    </div>
  );
};

export default ManagePassword;
