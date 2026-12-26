import type { ModuleName } from "@tutly/auth/modules";
import { toast } from "@tutly/ui/toast";

import { api } from "@/trpc/react";
import { useSettingsSaved } from "./use-settings-saved";

/** A switch works at once, and goes back when it could not be saved. */
export function useSwitch() {
  const utils = api.useUtils();
  const onSaved = useSettingsSaved();
  const change = api.college.setModule.useMutation({
    scope: { id: "college-switches" },
    onMutate: async ({ name, isOn }) => {
      await utils.college.settings.cancel();
      utils.college.settings.setData(
        undefined,
        (now) => now && { ...now, modules: { ...now.modules, [name]: isOn } },
      );
    },
    onError: (error) => toast.failed("change this", error),
    onSettled: onSaved,
  });
  return (name: ModuleName, isOn: boolean) => change.mutate({ name, isOn });
}
