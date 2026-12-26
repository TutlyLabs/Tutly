const KEY = "assistant_model";
const USUAL = "flash";

export interface AssistantModel {
  name: string;
  displayName: string;
}

/** Chosen in the integrations, beside the key. */
export const assistantModel = {
  get: () => localStorage.getItem(KEY),
  set: (name: string) => localStorage.setItem(KEY, name),
};

/** The chosen one, as long as the key still has it. Otherwise a quick one. */
export function modelToUse(
  models: readonly AssistantModel[],
  chosen: string | null,
) {
  return (
    models.find(({ name }) => name === chosen) ??
    models.find(({ name }) => name.includes(USUAL)) ??
    models[0]
  );
}
