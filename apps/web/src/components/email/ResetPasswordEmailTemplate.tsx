const INK = "#17181c";
const MUTED = "#6b6d73";
const text = { margin: "0 0 14px" };
const quiet = { ...text, fontSize: "15px", color: MUTED };

/** Always light: mail programs change dark colours in their own way. */
const ResetPasswordEmailTemplate = ({
  resetLink,
  name,
  username,
  college,
}: Readonly<{
  resetLink: string;
  name: string;
  username: string;
  college?: string;
}>) => (
  <div
    style={{
      maxWidth: "560px",
      margin: "0 auto",
      padding: "32px 24px",
      backgroundColor: "#ffffff",
      color: INK,
      fontFamily: "Helvetica, Arial, sans-serif",
      fontSize: "16px",
      lineHeight: "1.55",
    }}
  >
    <h1 style={{ margin: 0, fontSize: "21px", lineHeight: "1.3" }}>
      A new password for Tutly
    </h1>
    {college && (
      <p style={{ margin: "2px 0 0", fontSize: "14px", color: MUTED }}>
        {college}
      </p>
    )}
    <div
      style={{
        marginTop: "18px",
        paddingTop: "24px",
        borderTop: "1px solid #e7e7e5",
      }}
    >
      <p style={text}>Hello {name},</p>
      <p style={text}>
        somebody asked for a new password for <strong>{username}</strong>. If it
        was you, choose it here:
      </p>
      <p style={{ margin: "22px 0 24px" }}>
        <a
          href={resetLink}
          style={{
            display: "inline-block",
            padding: "13px 24px",
            borderRadius: "999px",
            backgroundColor: INK,
            color: "#ffffff",
            fontWeight: "bold",
            textDecoration: "none",
          }}
        >
          Choose a password
        </a>
      </p>
      <p style={quiet}>The link works for one hour and only once.</p>
      <p style={quiet}>
        It was not you? Then do nothing. Your password stays as it is.
      </p>
      <p
        style={{
          margin: "24px 0 0",
          fontFamily: "monospace",
          fontSize: "13px",
          color: MUTED,
          wordBreak: "break-all",
        }}
      >
        {resetLink}
      </p>
    </div>
  </div>
);

export default ResetPasswordEmailTemplate;
