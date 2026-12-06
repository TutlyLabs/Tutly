"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import Link from "next/link";

import { Button } from "@tutly/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@tutly/ui/form";
import { Input } from "@tutly/ui/input";
import { useRouter } from "next/navigation";
import { authClient } from "@/server/auth/client";
import { SocialSignin } from "./SocialSignin";
import { useFeatureFlags } from "./FeatureFlagsProvider";

const signInSchema = z.object({
  email: z.string().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
});

type SignInInput = z.infer<typeof signInSchema>;

export function SignIn() {
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { isGoogleSignInEnabled, isGithubSignInEnabled } = useFeatureFlags();
  const router = useRouter();

  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    const error = url.searchParams.get("error");

    if (error) {
      toast.error(decodeURIComponent(error).replace(/\+/g, " "), {
        duration: 3000,
        position: "top-center",
      });

      url.searchParams.delete("error");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);
  const handleSubmit = async (values: SignInInput) => {
    try {
      setIsLoading(true);

      const isEmail = values.email.includes("@");

      const result = isEmail
        ? await authClient.signIn.email(
            {
              email: values.email,
              password: values.password,
              rememberMe: true,
            },
            {
              onSuccess: (ctx) => {
                const authToken = ctx.response.headers.get("set-auth-token");
                if (authToken) {
                  localStorage.setItem("bearer_token", authToken);
                }
              },
            },
          )
        : await authClient.signIn.username(
            {
              username: values.email,
              password: values.password,
              rememberMe: true,
            },
            {
              onSuccess: (ctx) => {
                const authToken = ctx.response.headers.get("set-auth-token");
                if (authToken) {
                  localStorage.setItem("bearer_token", authToken);
                }
              },
            },
          );
      // Mid OAuth authorization the response redirects back to the client.
      if (result?.data && "redirect" in result.data && result.data.redirect) {
        return;
      }
      if (result?.data?.user) {
        router.push("/dashboard");
        return;
      }
      toast.error(result?.error?.message || "Failed to sign in", {
        position: "top-center",
        duration: 3000,
      });
    } catch (error) {
      toast.error("Unexpected error occurred", {
        position: "top-center",
        duration: 3000,
      });
      console.error("Error during sign in:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Welcome back
        </h1>
        <p className="text-muted-foreground text-sm">
          Sign in with your email or username to continue.
        </p>
      </div>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit(handleSubmit)}>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email or username</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    disabled={isLoading}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="bg-card h-11 lg:h-10"
                  />
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      {...field}
                      disabled={isLoading}
                      autoComplete="current-password"
                      className="bg-card h-11 pr-11 lg:h-10 lg:pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="text-muted-foreground hover:text-foreground absolute top-0 right-0 size-11 hover:bg-transparent active:scale-100 lg:size-10 dark:hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />
          <div className="flex justify-end">
            <Link
              href="/reset-password"
              className="text-primary text-sm font-medium underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Button
            type="submit"
            className="h-11 w-full lg:h-10"
            disabled={isLoading}
          >
            {isLoading && <Loader2 className="animate-spin" />}
            {isLoading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <SocialSignin
          isGoogleSignInEnabled={isGoogleSignInEnabled}
          isGithubSignInEnabled={isGithubSignInEnabled}
          isLoading={isLoading}
        />
      </Form>
    </div>
  );
}
