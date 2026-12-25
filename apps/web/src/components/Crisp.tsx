"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import { useLayout } from "@/providers/layout-provider";
import { authClient } from "@/server/auth/client";

interface CrispProps {
  user?: {
    email: string | null;
    name: string;
    image: string | null;
    role: { name: string } | string;
    id: string;
    username: string;
    mobile: string | null;
  };
  organization?: {
    orgCode: string;
  } | null;
}

type CrispCommand = [string, ...unknown[]];

declare global {
  interface Window {
    $crisp: CrispCommand[];
    CRISP_WEBSITE_ID: string;
  }
}

const PHONE = "(max-width: 767px)";
/** The chat waits until the page itself has had the connection. */
const LOAD_DELAY_MS = 4000;

const isPhone = () => window.matchMedia(PHONE).matches;

/** Downloads the chat once. Commands pushed earlier run when it is ready. */
function loadCrisp(onError?: () => void) {
  window.$crisp ??= [];
  window.CRISP_WEBSITE_ID = "b1db5fec-2104-4c63-a771-59dcdcd17215";
  if (document.querySelector("script[data-crisp-loader]")) return false;

  const script = document.createElement("script");
  script.src = "https://client.crisp.chat/l.js";
  script.async = true;
  script.dataset.crispLoader = "true";
  script.onerror = () => {
    script.remove();
    onError?.();
  };
  document.head.appendChild(script);
  return true;
}

export function resetCrispSession() {
  if (typeof window === "undefined") return;
  if (!window.$crisp) return;
  try {
    window.$crisp.push(["do", "session:reset"]);
  } catch {
    // ignore — best effort
  }
}

export function openCrispChat() {
  if (typeof window === "undefined") return;
  const isFirstUse = loadCrisp(() =>
    toast.error("The chat could not be opened. Check your connection."),
  );
  if (isFirstUse) toast("Opening the chat…");
  const isMobile = isPhone();
  if (isMobile) {
    // Temporarily allow Crisp to render so the panel can show.
    document.documentElement.removeAttribute("data-crisp-mobile-hidden");
  }
  window.$crisp.push(["do", "chat:show"]);
  window.$crisp.push(["do", "chat:open"]);
  if (isMobile) {
    // Re-hide once the chat is dismissed.
    window.$crisp.push([
      "on",
      "chat:closed",
      () => {
        document.documentElement.setAttribute(
          "data-crisp-mobile-hidden",
          "true",
        );
      },
    ]);
  }
}

export default function Crisp({ user, organization }: CrispProps) {
  const { hideCrisp } = useLayout();
  const { data: session, isPending } = authClient.useSession();
  const hideOnMobile = Boolean(user);
  const mayBeSignedIn = isPending || Boolean(session?.user);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!document.getElementById("crisp-mobile-hide")) {
      const style = document.createElement("style");
      style.id = "crisp-mobile-hide";
      style.textContent = `html[data-crisp-mobile-hidden="true"] .crisp-client,
html[data-crisp-mobile-hidden="true"] #crisp-chatbox {
  display: none !important;
}`;
      document.head.appendChild(style);
    }
    if (!hideOnMobile) {
      document.documentElement.removeAttribute("data-crisp-mobile-hidden");
      return;
    }
    const apply = () => {
      if (isPhone()) {
        document.documentElement.setAttribute(
          "data-crisp-mobile-hidden",
          "true",
        );
      } else {
        document.documentElement.removeAttribute("data-crisp-mobile-hidden");
      }
    };
    apply();
    const mq = window.matchMedia(PHONE);
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [hideOnMobile]);

  useEffect(() => {
    // Signed in on a phone, the chat opens from the menu and loads then.
    if (mayBeSignedIn && isPhone()) return;
    const timer = setTimeout(() => loadCrisp(), LOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mayBeSignedIn]);

  useEffect(() => {
    if (!user) return;
    window.$crisp ??= [];
    if (user.email) window.$crisp.push(["set", "user:email", user.email]);
    window.$crisp.push(["set", "user:nickname", user.name]);
    if (user.image) window.$crisp.push(["set", "user:avatar", user.image]);
    if (user.mobile) window.$crisp.push(["set", "user:phone", user.mobile]);
    const sessionData: Array<[string, string]> = [
      ["user_id", user.id],
      ["username", user.username],
      ["role", typeof user.role === "string" ? user.role : user.role.name],
    ];
    if (organization) {
      sessionData.push(["organization", organization.orgCode]);
    }
    window.$crisp.push(["set", "session:data", [sessionData]]);
  }, [user, organization]);

  useEffect(() => {
    window.$crisp ??= [];
    window.$crisp.push(["do", hideCrisp ? "chat:hide" : "chat:show"]);
  }, [hideCrisp]);

  return null;
}
