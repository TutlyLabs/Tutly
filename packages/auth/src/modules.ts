/**
 * College feature switches. Each module is something a college can turn on or
 * off. The switch is stored in `Organization.modules`, a JSON map of module
 * name to a boolean. A module missing from the map takes its default below, so
 * an empty map means every module is at its default.
 */
export const MODULE_DEFAULTS = {
  /** AI assistant. Off until a college opts in, since questions carry names, emails and marks to a third party. */
  assistant: false,
  /** Course-outcomes tab in Reports. */
  course_outcomes: false,
  /** Playgrounds in the menu. */
  code: true,
  /** A place for everybody's own files. */
  files: true,
  /** Whether a profile can be seen from outside the college at all. */
  public_profiles: true,
  /** Other services people may sign in with. */
  google_sign_in: true,
  github_sign_in: true,
  /** What instructors may do. The admin of the college always may. */
  instructors_make_courses: true,
  instructors_add_people: true,
  instructors_write_notices: true,
} as const;

export type ModuleName = keyof typeof MODULE_DEFAULTS;
export type InstructorRight = Extract<ModuleName, `instructors_${string}`>;

export const MODULE_NAMES = Object.keys(MODULE_DEFAULTS) as [
  ModuleName,
  ...ModuleName[],
];

/**
 * Whether a college has the given module on. Reads the switch from the
 * organization that already rides on the session, falling back to the module's
 * default. Pure, so both the server (to gate a procedure) and the client (to
 * show or hide a menu entry) read the one answer. Never trust the client copy
 * for access: the procedure must call this too.
 */
export function moduleEnabled(
  organization: { modules?: unknown } | null | undefined,
  module: ModuleName,
): boolean {
  const map =
    organization && typeof organization.modules === "object"
      ? (organization.modules as Record<string, unknown>)
      : null;
  const value = map?.[module];
  return typeof value === "boolean" ? value : MODULE_DEFAULTS[module];
}

/**
 * Whether the college leaves an instructor this right. It only takes away: what
 * a role may do at all is asked separately.
 */
export const keepsRight = (
  {
    role,
    organization,
  }: { role: string; organization?: { modules?: unknown } | null },
  right: InstructorRight,
) => role !== "INSTRUCTOR" || moduleEnabled(organization, right);
