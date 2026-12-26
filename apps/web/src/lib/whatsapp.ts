/** A ten-digit number is one from India. */
function digitsOf(mobile: string) {
  const digits = mobile.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length < 10) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

/** Opens the chat with this number, or lets the sender choose one. */
export const whatsappLink = (mobile: string | null, text: string) =>
  `https://wa.me/${mobile ? digitsOf(mobile) : ""}?text=${encodeURIComponent(text)}`;
