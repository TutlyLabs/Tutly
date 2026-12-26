/** Where to write when nothing on the page helps. */
export function Office({ email }: { email?: string | null }) {
  return (
    email && (
      <>
        <br />
        <a href={`mailto:${email}`}>{email}</a>
      </>
    )
  );
}
